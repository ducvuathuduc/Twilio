import { decode } from './codec.mjs'
import { createReplyTiming, replyPlaybackLead } from './capture.mjs'

const elements = Object.fromEntries(
  [...document.querySelectorAll('[id]')].map(element => [element.id, element])
)
const keys = [...document.querySelectorAll('[data-digit]')]
const silence = new Uint8Array(160).fill(0xff)
let call = null
const voiceChoice = elements['voice-choice']
let grant = new URLSearchParams(location.hash.slice(1)).get('launch')
const business = grant!==null
if (business) history.replaceState(null,'',location.pathname)
const selectedVoice = new URLSearchParams(location.hash.slice(1)).get('voice')
if ([...voiceChoice.options].some(o=>o.value===selectedVoice)) voiceChoice.value=selectedVoice
elements.language.addEventListener('change',updateControls)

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

function prepareAssistant() {
  document.querySelector('.intro h1').textContent='Talk to your assistant'
  document.querySelector('.intro p').textContent='Ask a question about the business.'
  document.querySelector('.language').hidden=true
  document.querySelector('.guide').hidden=true
  document.querySelector('#desk-heading + p').textContent='Suggested questions'
  elements['desk-heading'].textContent='Business knowledge'
  elements['desk-status'].querySelector('strong').textContent='Assistant locked'
  elements['desk-status'].querySelector('p').textContent='Enter the temporary code shown in your assistant editor.'
  elements['change-heading'].textContent='Latest answer'
  elements['audio-note'].querySelector('p').textContent='Use public information only. Cartesia processes speech. OpenAI can match approved vocabulary to saved questions.'
  change('idle','Waiting for a question','Answers come from the saved version of this assistant.')
  Object.assign(messages,{
    pin:['Enter call code','Use the six digits shown in the assistant editor.'],
    ready:['Ready for questions','Ask a question. Press #3 for longer pauses or #4 for slower speech.'],
    listening:['Listening','Speak naturally.'],
    thinking:['Looking it up','Checking saved answers.'],
    speaking:['Assistant speaking','Speak to interrupt.'],
    ended:['Call ended','Open the assistant editor for a new call code.'],
    disconnected:['Disconnected','Check that the assistant is still available.'],
    keypad:['Speech unavailable','End this call and try again.']
  })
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
  voiceChoice.disabled = Boolean(call) || elements.language.value !== 'en'
  elements['consent-row'].hidden = Boolean(call)
  elements.call.disabled = !call && (!elements.consent.checked || (business && !grant))
  if (!call && business && !grant) elements['consent-row'].hidden=true
  elements.call.querySelector('span').textContent = call ? 'Hang up' : 'Start call'
  elements.call.classList.toggle('ended', Boolean(call))
  elements['case-form'].hidden=!business||!call?.authenticated
  elements.mute.hidden = !call?.authenticated
  elements['keypad-help'].hidden = business || !call?.authenticated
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

function measurePlayback(session) {
  const position = session.context?.getOutputTimestamp?.()
  if (!position || !Number.isFinite(position.performanceTime) || position.performanceTime <= 0) return
  const elapsed = session.timing.poll(position.contextTime)
  if (elapsed !== null) {
    clearInterval(session.timingTimer)
    session.timingTimer = undefined
    const label = elements['reply-timing']
    label.textContent = `Estimated browser reply delay · ${elapsed} ms`
    label.hidden = false
  }
}

function clearPlayback(session) {
  if (session === call) measurePlayback(session)
  clearInterval(session.timingTimer)
  session.timingTimer = undefined
  session.timing.cancel()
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
  let firstSignal = -1
  for (let i = 0; i < bytes.length; i++) {
    samples[i] = decode(bytes.charCodeAt(i)) / 32768
    if (firstSignal < 0 && Math.abs(samples[i]) > .01) firstSignal = i
  }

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
  const lead = replyPlaybackLead(session.sources.size, session.context.baseLatency)
  const startAt = session.nextSample > now ? session.nextSample : now + lead
  session.nextSample = startAt + buffer.duration
  session.sources.set(source, ++session.position)
  source.start(startAt)
  if (firstSignal >= 0 && typeof session.context.getOutputTimestamp === 'function') {
    const first = startAt + firstSignal / 8000
    if (session.timing.schedule(first)) {
      clearInterval(session.timingTimer)
      // The audio clock can stop while the device is suspended. Bound polling
      // with a wall-clock deadline so it ends even when output stops moving.
      const deadline = performance.now() + Math.max(0, first - now) * 1000 + 1000
      session.timingTimer = setInterval(() => {
        measurePlayback(session)
        if (performance.now() >= deadline) {
          clearInterval(session.timingTimer)
          session.timingTimer = undefined
          session.timing.cancel()
        }
      }, 20)
    }
  }
  if (session.authenticated) show('speaking')
}

function startCapture(session) {
  session.input = session.context.createMediaStreamSource(session.stream)
  session.capture = new AudioWorkletNode(session.context, 'handset-capture', {
    channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1]
  })
  session.capture.port.onmessage = ({ data }) => {
    if (!session.authenticated || data.frame?.byteLength !== 160) return
    if (send(session, session.muted ? silence : data.frame) && !session.muted) {
      session.timing.capture(data.voice, data.end)
    }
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
    case 'assistant':
    case 'desk':
      if (!session.authenticated) {
        session.authenticated = true
        session.turnState = 'ready'
        if(!session.capture)startCapture(session)
        show('ready')
        updateControls()
      }
      if (business) {
        const copy={
          'vi-VN':['Bạn cần nhân viên hỗ trợ?','Gửi yêu cầu','Chọn đúng nội dung trước khi gửi. Không nhập thông tin riêng tư.','Lịch hẹn','Tình trạng đơn','Hóa đơn','Hỗ trợ kỹ thuật','Trả hàng','Khiếu nại','Góp ý','Gặp nhân viên','Khác'],
          'es-US':['¿Necesitas ayuda?','Enviar solicitud','Revisa el motivo antes de enviar. No compartas datos privados.','Cita','Estado del pedido','Facturación','Soporte técnico','Devolución','Queja','Comentarios','Hablar con el equipo','Otro']
        }[data.locale]
        if(copy){
          elements['case-form'].querySelector('label').textContent=copy[0]
          elements['case-send'].textContent=copy[1]
          session.review=elements['case-message'].textContent=copy[2]
          Array.from(elements['case-reason'].options).forEach((option,index)=>option.textContent=copy[index+3])
        }
        document.querySelector('.intro h1').textContent=data.name
        const languageLabel = { 'vi-VN':'Tiếng Việt', 'es-US':'Español' }[data.locale]
        document.querySelector('.intro p').textContent=(data.voice ?? languageLabel)+' · Version '+data.revision
        elements['desk-status'].hidden=true
        const prompts=elements['desk-orders']
        prompts.classList.add('suggestions')
        prompts.hidden=false
        prompts.replaceChildren(...data.examples.map((example,index)=>{
          const p=document.createElement('button')
          p.type='button'
          p.onclick=()=>{
            session.timing.reset()
            send(session,JSON.stringify({event:'select-topic',index}))
          }
          p.textContent=example
          return p
        }))
        return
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
    case 'service-guidance':
      if(business&&!elements['case-reason'].disabled){
        if(!session.manualCategory)elements['case-reason'].value=data.suggestedReason
        elements['case-message'].textContent=session.review??'Review the request type and choose Open service case to send it.'
        change('idle','Team support','No case has been submitted. Keep account details private.')
      }
      break
    case 'topic-busy':
      change('idle','Please wait','Select a question once the current reply has finished.')
      break
    case 'case-created':
      elements['case-message'].textContent='Case #'+data.reference+' is in the team queue.'
      elements['case-reason'].disabled=true
      elements['case-send'].disabled=true
      break
    case 'case-unavailable':
      elements['case-message'].textContent='Could not confirm the case. Check the queue before trying again.'
      elements['case-send'].disabled=false
      break
    case 'clarification':
      if(business)change('idle','Confirm the topic',data.question)
      break
    case 'answer':
      if (business) {
        session.turnState='ready'
        if(!session.manualCategory && !data.matched && data.suggestedReason && !elements['case-reason'].disabled){
          elements['case-reason'].value=data.suggestedReason
          elements['case-message'].textContent=session.review??'Check the category before you open a case. No request has been sent.'
        }
        change('idle',data.matched ? data.question : 'No matching answer',data.answer)
      }
      break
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
      if (data.event === 'thinking') {
        elements['reply-timing'].hidden = true
        session.timing.arm(session.context.currentTime)
      }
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
  if (business) prepareAssistant()
  updateControls()
  show(reason)
  elements['reply-timing'].hidden = true
  if (reason === 'ended') elements.call.focus()
}

async function startCall() {
  if (call || !elements.consent.checked) return
  const locale = elements.language.value
  const session = {
    sources: new Map(), marks: [], nextSample: 0, position: 0, lastMarked: 0,
    timing: createReplyTiming(),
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
    if (business) url.pathname='/assistant'
    else if (locale !== 'en') url.searchParams.set('language', locale)
    else url.searchParams.set('voice',voiceChoice.value)
    if (business && !grant) return endCall(session,'unavailable')
    const socket = business ? new WebSocket(url,grant) : new WebSocket(url)
    grant=null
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

elements['case-reason'].onchange=()=>{if(call)call.manualCategory=true}
elements['case-form'].onsubmit=event=>{
  event.preventDefault()
  if(!business||!call?.authenticated||elements['case-send'].disabled)return
  elements['case-send'].disabled=true
  elements['case-message'].textContent='Saving…'
  send(call,JSON.stringify({event:'request-service',reason:elements['case-reason'].value}))
}

function dial(digit) {
  if (call) {
    call.timing.reset()
    send(call, JSON.stringify({ event: 'dtmf', digit }))
  }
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
  call.timing.reset()
  for (const track of call.stream.getAudioTracks()) track.enabled = !call.muted
  updateControls()
})
addEventListener('pagehide', () => { if (call) endCall(call) })
if (business) prepareAssistant()
