const messages = {
  offline: 'Your browser is offline for calls.',
  connecting: 'Connecting to Twilio…',
  ready: 'Ready to receive calls.',
  ringing: 'Incoming call',
  answering: 'Connecting the caller…',
  active: 'Call in progress',
  reconnecting: 'Restoring the connection…',
  ended: 'Call ended. Waiting for the next caller.',
  missed: 'The caller disconnected. Waiting for the next caller.',
  permission: 'Enable microphone access and go online again.',
  expired: 'Staff session expired. Unlock the workspace again.',
  unavailable: 'Unable to connect. Check the workspace phone configuration and try again.',
  unsupported: 'Use a browser that supports WebRTC and microphone access.'
}

let sdkLoad
function loadDevice() {
  if (globalThis.Twilio?.Device) return Promise.resolve(Twilio.Device)
  if (!sdkLoad) {
    sdkLoad = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = '/twilio-voice.min.js'
      script.onload = () => {
        if (globalThis.Twilio?.Device) resolve(Twilio.Device)
        else reject(Error('Staff SDK unavailable'))
      }
      script.onerror = () => reject(Error('Staff SDK unavailable'))
      document.head.append(script)
    }).catch(error => {
      sdkLoad = undefined
      throw error
    })
  }
  return sdkLoad
}

export function createStaffPhone({ getToken, getDevice = loadDevice, render, supported }) {
  let device, active, disposed = false, epoch = 0, refreshing = false, muted = false
  let state = 'offline'
  function publish(next) {
    state = next
    if (!disposed) render({ state, muted })
  }
  function stop(next = 'offline') {
    epoch++
    const old = device
    device = active = undefined
    refreshing = muted = false
    old?.destroy()
    publish(next)
  }
  function incoming(call) {
    if (active || disposed) {
      call.ignore()
      return
    }
    active = call
    muted = false
    function ifCurrent(callback) {
      return (...args) => { if (active === call) callback(...args) }
    }
    const end = next => {
      active = undefined
      muted = false
      publish(next)
    }
    call.on('accept', ifCurrent(() => publish('active')))
    call.on('cancel', ifCurrent(() => end('missed')))
    call.on('disconnect', ifCurrent(() => end('ended')))
    call.on('reject', ifCurrent(() => end('ready')))
    call.on('error', ifCurrent(error => stop(error?.code === 31208 ? 'permission' : 'unavailable')))
    call.on('reconnecting', ifCurrent(() => publish('reconnecting')))
    call.on('reconnected', ifCurrent(() => publish('active')))
    call.on('mute', ifCurrent(value => { muted = Boolean(value); publish(state) }))
    publish('ringing')
  }

  return {
    async online() {
      if (disposed || device || state === 'connecting') return
      if (!supported()) return publish('unsupported')
      const serial = ++epoch
      publish('connecting')
      const isCurrent = () => !disposed && serial === epoch
      try {
        const Device = await getDevice()
        if (!isCurrent()) return
        if (Device.isSupported === false) return publish('unsupported')
        const { token } = await getToken()
        if (!isCurrent()) return
        const registeredDevice = new Device(token, { allowIncomingWhileBusy: false, logLevel: 'silent' })
        device = registeredDevice
        registeredDevice.on('registered', () => {
          if (isCurrent() && !active) publish('ready')
        })
        registeredDevice.on('unregistered', () => {
          if (isCurrent() && !active) publish('connecting')
        })
        registeredDevice.on('incoming', call => {
          if (isCurrent()) incoming(call)
          else call.ignore()
        })
        registeredDevice.on('error', error => {
          if (isCurrent()) stop(error?.code === 31208 ? 'permission' : 'unavailable')
        })
        registeredDevice.on('tokenWillExpire', async () => {
          if (!isCurrent() || refreshing) return
          refreshing = true
          try {
            const { token } = await getToken()
            if (isCurrent()) registeredDevice.updateToken(token)
          } catch {
            if (isCurrent()) stop('expired')
          } finally {
            if (isCurrent()) refreshing = false
          }
        })
        await registeredDevice.register()
      } catch {
        if (isCurrent()) stop('unavailable')
      }
    },
    answer() {
      if (state !== 'ringing' || !active) return
      publish('answering')
      try { active.accept() } catch { stop('unavailable') }
    },
    dismiss() {
      if (state !== 'ringing' || !active) return
      const incomingCall = active
      active = undefined
      incomingCall.ignore()
      publish('ready')
    },
    hangup() {
      if (active && state !== 'ringing') active.disconnect()
    },
    mute() {
      if (active && state === 'active') active.mute(!muted)
    },
    offline: () => stop(),
    dispose() {
      if (disposed) return
      disposed = true
      stop()
    }
  }
}

export function mountStaff(target, api, session) {
  target.className = 'staff-workspace'
  target.innerHTML = `
    <header><h1>Staff phone</h1></header>
    <section class="staff-panel" aria-label="Inbound calls">
      <div class="staff-indicator" aria-hidden="true"></div>
      <h2 data-status role="status"></h2>
      <p>Go online to receive calls transferred to your team. Keep this screen open while available.</p>
      <div class="staff-actions">
        <button type="button" data-action="online">Go online</button>
        <button type="button" data-action="offline" hidden>Go offline</button>
        <button type="button" data-action="answer" hidden>Answer</button>
        <button type="button" data-action="dismiss" hidden>Dismiss</button>
        <button type="button" data-action="mute" aria-pressed="false" hidden>Mute</button>
        <button type="button" data-action="hangup" hidden>Hang up</button>
      </div>
    </section>`
  const status = target.querySelector('[data-status]')
  const buttons = Object.fromEntries(
    [...target.querySelectorAll('[data-action]')].map(button => [button.dataset.action, button])
  )
  if (session.staffReady !== true) {
    status.textContent = 'No staff phone is assigned to this workspace.'
    buttons.online.hidden = true
    return () => {}
  }
  function render({ state, muted }) {
    target.dataset.state = state
    status.textContent = messages[state]
    const onDuty = ['connecting', 'ready', 'ringing', 'answering', 'active', 'reconnecting', 'ended', 'missed'].includes(state)
    buttons.online.hidden = onDuty || state === 'unsupported'
    buttons.offline.hidden = !onDuty
    buttons.answer.hidden = buttons.dismiss.hidden = state !== 'ringing'
    buttons.mute.hidden = state !== 'active'
    buttons.mute.textContent = muted ? 'Unmute' : 'Mute'
    buttons.mute.setAttribute('aria-pressed', String(muted))
    buttons.hangup.hidden = !['active', 'answering', 'reconnecting'].includes(state)
  }
  const phone = createStaffPhone({
    getToken: () => api('/staff/token', {}),
    supported: () => Boolean(globalThis.isSecureContext && navigator.mediaDevices?.getUserMedia && globalThis.RTCPeerConnection),
    render
  })
  for (const [action, button] of Object.entries(buttons)) button.onclick = phone[action]
  const offlineOnClose = () => phone.dispose()
  addEventListener('pagehide', offlineOnClose)
  render({ state: 'offline', muted: false })
  return () => {
    removeEventListener('pagehide', offlineOnClose)
    phone.dispose()
  }
}
