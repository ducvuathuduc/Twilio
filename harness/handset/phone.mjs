import { decode } from './codec.mjs'

const elements = Object.fromEntries(
  [...document.querySelectorAll('[id]')].map(element => [element.id, element])
)
const keys = [...document.querySelectorAll('[data-digit]')]
const silence = new Uint8Array(160).fill(0xff)
let call = null

const messages = {
  connecting: ['Connecting…', 'Allow the microphone in your browser to continue.'],
  pin: ['Enter demo PIN', 'Use the keypad to enter your six-digit PIN.'],
  denied: ['PIN required', 'Check your PIN and re-enter all six digits.'],
  ready: ['Ready for your request', 'Say a site and the new delivery time.'],
  listening: ['Listening', 'Tell the agent what you want to change.'],
  thinking: ['Checking the request', 'The desk is reviewing the site and delivery slot.'],
  speaking: ['Agent speaking', 'Listen to the readback. Speak to correct the request.'],
  approval: ['Ready for approval', 'Enter the approval code you heard to confirm the change.'],
  receipt: ['Receipt verified', 'The desk has confirmed this receipt.'],
  invalidated: ['Readback cancelled', 'Wait for a fresh proposal before approving.'],
  rejected: ['Approval declined', 'Follow the spoken prompt before trying again.'],
  conflict: ['Slot unavailable', 'Listen for the latest schedule before requesting a different slot.'],
  unknown: ['Change status uncertain', 'Look up the exact reference before requesting another change.'],
  failed: ['Request incomplete', 'Listen for the next step from the agent.'],
  keypad: ['Use the keypad', 'Speech recognition is unavailable. Press # to change an order or * for a receipt.'],
  retry: ['Please repeat the request', 'Say one site and its desired delivery time.'],
  ended: ['Call ended', 'Start a new call and enter your PIN to look up a receipt.'],
  disconnected: ['Disconnected', 'Reconnect with a new call. Look up the exact reference for an uncertain change.'],
  unavailable: ['Call unavailable', 'Check that the local rehearsal desk is running and try again.'],
  microphone: ['Microphone unavailable', 'Check your browser microphone permission and start a new call.']
}

function show(state) {
  const [title, detail] = messages[state]
  elements['call-display'].dataset.state = state === 'speaking' || state === 'listening' ? 'live' : state
  elements['call-title'].textContent = title
  elements['call-detail'].textContent = detail
}

function updateControls() {
  const connected = call?.socket?.readyState === WebSocket.OPEN
  elements.connection.textContent = connected ? 'Connected' : call ? 'Connecting' : 'Offline'
  elements['connection-dot'].classList.toggle('live', connected)
  elements.language.disabled = Boolean(call)
  elements['consent-row'].hidden = Boolean(call)
  elements.call.disabled = !call && !elements.consent.checked
  elements.call.querySelector('span').textContent = call ? 'Hang up' : 'Start call'
  elements.call.classList.toggle('ended', Boolean(call))
  elements.mute.hidden = !call?.authenticated
  elements['keypad-help'].hidden = !call?.authenticated
  elements.mute.setAttribute('aria-pressed', String(Boolean(call?.muted)))
  elements.mute.setAttribute('aria-label', call?.muted ? 'Unmute microphone' : 'Mute microphone')
  elements.mute.querySelector('span').textContent = call?.muted ? 'Unmute' : 'Mute'
  for (const key of keys) key.disabled = !connected
}

function hourLabel(hour) {
  return (hour % 12 || 12) + (hour < 12 ? ' AM' : ' PM')
}

function updateDesk(orders) {
  elements['desk-status'].hidden = Boolean(orders)
  const slots = elements['desk-orders']
  slots.hidden = !orders
  slots.replaceChildren()
  for (const { site, hour, status, version } of orders ?? []) {
    const card = document.createElement('article')
    card.className = 'order'
    const title = document.createElement('h3')
    title.textContent = site + ' delivery'
    const time = document.createElement('time')
    time.dateTime = String(hour).padStart(2, '0') + ':00'
    time.textContent = hourLabel(hour)
    const label = document.createElement('p')
    label.textContent = (status === 'pending' ? 'Pending' : status) + ' · Revision ' + version
    card.append(title, time, label)
    slots.append(card)
  }
}

function change(state, title, info, details) {
  elements.change.dataset.state = state
  elements['change-status'].querySelector('span').textContent = title
  elements['change-info'].textContent = info
  elements['change-times'].hidden = !details
  elements['old-slot'].textContent = details ? hourLabel(details.oldHour) : ''
  elements['new-slot'].textContent = details ? hourLabel(details.newHour) : ''
}

function send(session, data) {
  if (session !== call || session.socket?.readyState !== WebSocket.OPEN) return false
  if (session.socket.bufferedAmount > 16_000) {
    endCall(session, 'disconnected')
    return false
  }
  session.socket.send(data)
  return true
}

function acknowledge(session) {
  while (session.marks.length) {
    const { name, through } = session.marks[0]
    if ([...session.sources.values()].some(position => position <= through)) return
    session.marks.shift()
    if (!send(session, JSON.stringify({ event: 'mark', mark: { name } }))) return

    if (session.proposal && !session.sources.size && !session.marks.length) show('approval')
  }
}

function clearPlayback(session) {
  session.marks.length = 0
  session.lastMarked = session.position
  for (const source of session.sources.keys()) {
    source.onended = null
    source.stop()
    source.disconnect()
  }
  session.sources.clear()
  session.nextSample = 0
}

function play(session, payload) {
  const bytes = atob(payload)
  if (!bytes.length) return
  const buffer = session.context.createBuffer(1, bytes.length, 8000)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < bytes.length; i++) samples[i] = decode(bytes.charCodeAt(i)) / 32768

  const source = session.context.createBufferSource()
  source.buffer = buffer
  source.connect(session.context.destination)
  source.onended = () => {
    source.disconnect()
    if (!session.sources.delete(source) || session !== call) return
    acknowledge(session)
    if (!session.sources.size && elements['call-display'].dataset.state === 'live' &&
        elements['call-title'].textContent === messages.speaking[0]) {
      show(session.turnState)
    }
  }

  const now = session.context.currentTime
  const startAt = session.nextSample > now ? session.nextSample : now + .04
  session.nextSample = startAt + buffer.duration
  session.sources.set(source, ++session.position)
  source.start(startAt)
  if (session.authenticated) show('speaking')
}

function startCapture(session) {
  session.input = session.context.createMediaStreamSource(session.stream)
  session.capture = new AudioWorkletNode(session.context, 'handset-capture', {
    channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1]
  })
  session.capture.port.onmessage = ({ data }) => {
    if (session.authenticated && data.byteLength === 160) send(session, session.muted ? silence : data)
  }
  session.capture.onprocessorerror = () => endCall(session, 'microphone')
  session.input.connect(session.capture)
  // The worklet output stays silent. Its graph connection keeps processing active.
  session.capture.connect(session.context.destination)
}

function receive(session, raw) {
  if (session !== call || typeof raw !== 'string') return
  const data = JSON.parse(raw)
  switch (data.event) {
    case 'media':
      return play(session, data.media.payload)
    case 'clear':
      return clearPlayback(session)
    case 'mark':
      // Ignore a mark without new audio and never acknowledge a cancelled source.
      if (session.position > session.lastMarked) {
        session.lastMarked = session.position
        session.marks.push({ name: data.mark.name, through: session.position })
        acknowledge(session)
      }
      return
    case 'desk':
      if (!session.authenticated) {
        session.authenticated = true
        session.turnState = 'ready'
        if(!session.capture)startCapture(session)
        show('ready')
        updateControls()
      }
      return updateDesk(data.orders)
    case 'locked':
      session.authenticated = false
      session.proposal = null
      change('idle', 'Sign in again', 'Use your PIN, then check the exact receipt before trying another change.')
      updateDesk(null)
      updateControls()
      show('pin')
      return
    case 'pin':
    case 'denied':
      if (!session.authenticated) show(data.event)
      return
  }

  if (!session.authenticated) {
    if (data.event === 'retry') show('denied')
    return
  }

  switch (data.event) {
    case 'proposal':
      session.proposal = data
      change('proposal', 'Proposed change', data.site + ' delivery · Reference ' + data.revision, data)
      break
    case 'receipt':
      session.proposal = null
      change('receipt', 'Verified receipt', data.site + ' delivery · Reference ' + data.revision, data)
      session.turnState = 'receipt'
      show('receipt')
      break
    case 'invalidated':
    case 'rejected':
    case 'conflict':
    case 'unknown':
    case 'failed':
    case 'retry': {
      const reference = data.revision ?? session.proposal?.revision
      session.proposal = null
      const info = data.event === 'unknown' && reference !== undefined
        ? 'Look up reference ' + reference + ' before requesting another change.'
        : messages[data.event][1]
      change(data.event, messages[data.event][0], info)
      session.turnState = data.event
      show(data.event)
      break
    }
    case 'ready':
    case 'keypad':
    case 'listening':
    case 'thinking':
      session.turnState = data.event
      show(data.event)
      break
  }
}

function endCall(session, reason = 'ended') {
  if (session !== call) return
  call = null

  clearPlayback(session)
  if (session.capture) {
    session.capture.port.close()
    session.capture.disconnect()
  }
  session.input?.disconnect()
  session.stream?.getTracks().forEach(track => track.stop())
  session.socket?.close()
  if (session.context?.state !== 'closed') session.context?.close().catch(() => {})

  updateDesk(null)
  change('idle', 'Waiting for a request', 'Proposal and receipt details will appear here during the call.')
  updateControls()
  show(reason)
  if (reason === 'ended') elements.call.focus()
}

async function startCall() {
  if (call || !elements.consent.checked) return
  const locale = elements.language.value
  const session = {
    sources: new Map(), marks: [], nextSample: 0, position: 0, lastMarked: 0,
    muted: false, authenticated: false, proposal: null, turnState: 'ready'
  }
  call = session
  show('connecting')
  updateControls()

  try {
    session.context = new AudioContext({ latencyHint: 'interactive' })
    await session.context.resume()
    if (session !== call) return
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    })
    if (session !== call) {
      stream.getTracks().forEach(track => track.stop())
      return
    }

    session.stream = stream
    for (const track of stream.getTracks()) {
      track.onended = () => endCall(session, 'microphone')
    }
    await session.context.audioWorklet.addModule('./capture.mjs')
  } catch {
    return endCall(session, 'microphone')
  }

  if (session !== call) return
  try {
    const url = new URL('/call', location.href)
    url.protocol = 'ws:'
    if (locale !== 'en') url.searchParams.set('language', locale)
    const socket = new WebSocket(url)
    session.socket = socket
    socket.onopen = () => {
      if (session !== call) return
      updateControls()
      show('pin')
    }
    socket.onerror = () => endCall(session, 'unavailable')
    socket.onclose = () => endCall(session, 'disconnected')
    socket.onmessage = ({ data }) => {
      try {
        receive(session, data)
      } catch {
        endCall(session, 'unavailable')
      }
    }
  } catch {
    endCall(session, 'unavailable')
  }
}

function dial(digit) {
  if (call) send(call, JSON.stringify({ event: 'dtmf', digit }))
}

for (const key of keys) key.addEventListener('click', () => dial(key.dataset.digit))
document.addEventListener('keydown', event => {
  if (!call || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
    !/^[0-9*#]$/.test(event.key)) return
  event.preventDefault()
  dial(event.key)
})
elements.consent.addEventListener('change', updateControls)
elements.call.addEventListener('click', () => call ? endCall(call) : startCall())
elements.mute.addEventListener('click', () => {
  if (!call?.authenticated) return
  call.muted = !call.muted
  for (const track of call.stream.getAudioTracks()) track.enabled = !call.muted
  updateControls()
})
addEventListener('pagehide', () => { if (call) endCall(call) })
