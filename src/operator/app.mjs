const get = id => document.getElementById(id)
const views = { overview: 'Overview', orders: 'Orders', transactions: 'Transactions', calls: 'Call activity', audit: 'Audit' }
const labels = {
  not_started: 'Not started',
  awaiting_approval: 'Awaiting approval', pending: 'Pending', approved: 'Approved',
  invalidated: 'Superseded', committed: 'Committed', verified: 'Verified', unknown: 'Unverified',
  conflict: 'Conflict', failed: 'Failed', rejected: 'Rejected', error: 'Error',
  handoff: 'Escalated', ended: 'Ended', expired: 'Expired', authenticated: 'Authenticated',
  'media-streams':'Twilio Media Streams', 'voice-sdk':'Twilio Voice SDK', 'conversation-relay':'Twilio Conversation Relay',
  'lookup-only':'Receipt lookup only', available:'Open', stopped:'Intake paused', exhausted:'Trial limit reached',
  unavailable:'Unavailable', busy:'Busy', voice_turn:'Response queued', clear_sent:'Clear sent',
  mark_sent:'Mark sent', playback_ack:'Playback acknowledged', receipt_playback_ack:'Receipt playback confirmed',
  stream_started:'Twilio stream started',stream_stopped:'Twilio stream stopped',stream_error:'Twilio stream error',observed:'Callback only',
  interrupt:'New speech', final:'Final transcript', turn:'Speech', unauthorized:'Access denied',
  recognition_failed:'Speech unavailable',playback_failed:'Playback unavailable',
  connected: 'Connected', disconnected: 'Disconnected', reconnected: 'Reconnected', ready: 'Ready', locked: 'Sign in again'
}
const display = value => labels[value] ?? value ?? '—'
const time = hour => Number.isInteger(hour) ? `${String(hour).padStart(2, '0')}:00` : '—'
const stamp = value => value ? value.replace('T', ' ').replace(/\.\d+Z$/, ' UTC') : '—'
const ref = value => value ? '#' + value : '—'
const eventId = value => value ? value.slice(-8) : '—'
let token = ''
let selected = 'overview'
let pendingRefresh
let pendingLookup
let session = 0

function node(tag, className, text) {
  const value = document.createElement(tag)
  if (className) value.className = className
  if (text !== undefined) value.textContent = String(text)
  return value
}

function badge(status) {
  const style = ['committed', 'verified', 'ready', 'authenticated','available','receipt_playback_ack'].includes(status) ? ' good'
    : ['unknown', 'conflict', 'failed', 'rejected', 'error', 'handoff','expired','exhausted','stopped','unavailable','lookup-only','invalidated','stream_error'].includes(status) ? ' attention' : ''
  return node('span', 'badge' + style, display(status))
}

function panel(title) {
  const section = node('section', 'panel')
  section.append(node('h2', '', title))
  return section
}

function table(section, columns, rows, empty) {
  if (!rows.length) {
    section.append(node('p', 'empty', empty))
    return
  }
  const scroller = node('div', 'scroll')
  const grid = node('table')
  const header = grid.createTHead().insertRow()
  for (const title of columns) {
    const heading = node('th', '', title)
    heading.scope = 'col'
    header.append(heading)
  }
  const body = grid.createTBody()
  for (const values of rows) {
    const line = body.insertRow()
    for (const value of values) line.insertCell().append(value ?? '—')
  }
  scroller.append(grid)
  section.append(scroller)
}

function changes(title, records) {
  const section = panel(title)
  table(section, ['Reference', 'Order', 'Before', 'After', 'Confirmation', 'Execution', 'Receipt'], records.map(row => [
    ref(row.revision), row.site ?? '—', time(row.oldHour), time(row.newHour),
    display(row.confirmation), badge(row.execution), node('span', 'mono', row.receipt?.id ?? '—')
  ]), 'No transactions recorded.')
  return section
}

const render = {
  overview({ overview: summary }) {
    const metrics = node('div', 'metrics')
    for (const [label, value] of [['Ledger connection', display(summary.service)], ['Active calls', summary.activeCalls], ['Orders requiring attention', summary.ordersRequiringAttention]]) {
      const tile = node('div', 'metric')
      tile.append(node('p', '', label), node('strong', '', value))
      metrics.append(tile)
    }
    const alerts = panel('Failure alerts')
    table(alerts, ['Time', 'Session', 'Event', 'Reason'], summary.alerts.map(event => [
      stamp(event.timestamp), eventId(event.callId), badge(event.type), display(event.reason)
    ]), 'No recent failure alerts.')
    const content=[metrics]
    if(summary.intake){
      const {transport,state,remaining,until}=summary.intake
      const row=node('section','intake')
      row.append(node('strong','',display(transport)),badge(state))
      if(remaining!==undefined){
        row.append(node('span','',remaining+' trial '+(remaining===1?'slot':'slots')+' left'),
          node('span','', 'Cutoff '+stamp(until)))
      }
      content.push(row)
    }
    if(summary.recovery){
      const {revision,receiptFound}=summary.recovery
      const warning=node('section','recovery')
      warning.append(node('strong','','Check reference '+ref(revision)),node('p','',receiptFound
        ?'The change was saved. Receipt playback is unconfirmed. If the call ended, sign in again and check this reference before making another change.'
        :'No receipt has been verified. Keep the desk on hold and reconcile with dispatch before retrying.'))
      content.push(warning)
    }
    return [...content,changes('Recent transactions', summary.recentTransactions), alerts]
  },
  orders({ orders }) {
    const section = panel('Current schedule')
    table(section, ['Order', 'Delivery location', 'Current time', 'Status', 'Version', 'Available slots'], orders.map(order => [
      order.site, order.location, time(order.hour), badge(order.status), String(order.version),
      order.availableSlots.map(time).join(' · ') || '—'
    ]), 'No synthetic orders found.')
    return [section]
  },
  transactions({ transactions }) {
    return [changes('Transaction history', transactions)]
  },
  calls({ calls }) {
    const section = panel('Sessions')
    table(section, ['Session', 'Voice path', 'Status', 'Language', 'Last event', 'Error', 'Escalation'], calls.map(call => [
      eventId(call.callId),display(call.transport), badge(call.status), display(call.locale), stamp(call.timestamp),
      display(call.error), call.escalated ? 'Requested' : '—'
    ]), 'No call sessions have been observed.')
    for (const call of calls.filter(call => call.timeline?.length)) {
      const details = node('details')
      const heading = node('summary', '', `Session ${eventId(call.callId)} · voice events`)
      details.append(heading)
      const timings=call.timeline.filter(event=>event.timing)
      if(timings.length){
        details.append(node('p','detail','Server time from the last detected speech to the first queued response. The caller’s speaker and carrier delay are outside this measurement.'))
        table(details,['Event time','Pause','Transcription','Decision','First voice packet','Total'],timings.map(({timestamp,timing})=>[
          stamp(timestamp),...['endpointMs','sttTailMs','decisionMs','ttsFirstMs','lastVoicedToEnqueueMs'].map(key=>timing[key]+' ms')
        ]),'')
      }
      table(details, ['Time', 'Event', 'Reference', 'Order', 'Reason'],call.timeline.map(event=>[
        event.timestamp.slice(11,23)+' UTC',badge(event.type),ref(event.revision),event.site??'—',display(event.reason)
      ]),'')
      section.append(details)
    }
    return [section]
  },
  audit({ receipts, events }) {
    const ledger = panel('Ledger evidence')
    table(ledger, ['Time', 'Authorized action', 'Order', 'Before', 'After', 'Version', 'Verification'], receipts.map(receipt => [
      stamp(receipt.timestamp), 'Reschedule', receipt.site, time(receipt.oldHour), time(receipt.newHour),
      String(receipt.version), node('span', 'mono', `${ref(receipt.revision)} · ${receipt.id}`)
    ]), 'No changes have been committed.')
    const activity = panel('Session audit events')
    table(activity, ['Observed at', 'Session', 'Event', 'Reference', 'Reason'], events.map(event => [
      stamp(event.timestamp), eventId(event.callId), badge(event.type), ref(event.revision), display(event.reason)
    ]), 'No recent activity.')
    return [ledger, activity]
  }
}

async function api(path, signal) {
  const response = await fetch(path, { signal, headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error?.code ?? 'request_failed')
  return body
}

const errors = {
  unauthorized: 'The operator token was not accepted.',
  rate_limited: 'The request limit was reached. Wait one minute and try again.',
  ledger_unavailable: 'The ledger is unavailable. Check the service before retrying.',
  transaction_not_found: 'No transaction found for that reference.',
  invalid_reference: 'Enter a positive recovery reference.'
}
const message = error => errors[error.message] ?? 'The console could not reach the service.'

function lock(reason = '') {
  session++
  token = ''
  pendingRefresh?.abort()
  pendingLookup?.abort()
  get('workspace').hidden = true
  get('content').replaceChildren()
  get('lookup-result').replaceChildren()
  get('reference').value = ''
  get('updated').textContent = ''
  get('updated').removeAttribute('datetime')
  get('access').hidden = false
  get('access-error').textContent = reason
  get('access-token').focus()
}

async function refresh() {
  if (!token) return
  pendingRefresh?.abort()
  const request = new AbortController()
  pendingRefresh = request
  const currentView = selected
  try {
    const data = await api('/api/' + currentView, request.signal)
    if (request.signal.aborted) return
    if (currentView === 'calls') {
      const open = new Set([...get('content').querySelectorAll('details[open] > summary')].map(summary => summary.textContent))
      const [section] = render.calls(data)
      for (const detail of section.querySelectorAll('details')) detail.open = open.has(detail.firstElementChild.textContent)
      get('content').replaceChildren(section)
    } else get('content').replaceChildren(...render[currentView](data))
    get('feedback').textContent = ''
    get('connection').textContent = 'Console connected'
    get('updated').dateTime = new Date().toISOString()
    get('updated').textContent = 'Updated ' + new Date().toLocaleTimeString()
  } catch (error) {
    if (request.signal.aborted) return
    if (error.message === 'unauthorized') return lock(message(error))
    get('connection').textContent = 'Last refresh failed'
    get('feedback').textContent = message(error)
  }
}

function select(view) {
  selected = view
  for (const button of document.querySelectorAll('[data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  }
  get('crumb').textContent = views[view]
  get('page-title').textContent = views[view]
  get('lookup').hidden = view !== 'transactions'
  get('content').replaceChildren()
  get('feedback').textContent = ''
  get('connection').textContent = 'Refreshing'
  refresh()
}

get('sign-in').addEventListener('submit', async event => {
  event.preventDefault()
  const generation = ++session
  token = get('access-token').value
  get('access-token').value = ''
  get('access-error').textContent = ''
  try {
    await api('/health')
    if (generation !== session) return
    get('access').hidden = true
    get('workspace').hidden = false
    select('overview')
    document.querySelector('[data-view="overview"]').focus()
  } catch (error) {
    if (generation !== session) return
    token = ''
    get('access-error').textContent = message(error)
  }
})
for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click', () => select(button.dataset.view))
get('refresh').addEventListener('click', refresh)
get('lock').addEventListener('click', () => lock())
get('clear-lookup').addEventListener('click', () => {
  pendingLookup?.abort()
  get('lookup-result').replaceChildren()
  get('reference').value = ''
})
get('lookup-form').addEventListener('submit', async event => {
  event.preventDefault()
  pendingLookup?.abort()
  const lookup = new AbortController()
  pendingLookup = lookup
  const value = get('reference').value
  try {
    const { transaction } = await api('/api/transactions/' + encodeURIComponent(value), lookup.signal)
    if (!lookup.signal.aborted) get('lookup-result').replaceChildren(changes('Recovery lookup', [transaction]))
  } catch (error) {
    if (lookup.signal.aborted) return
    if (error.message === 'unauthorized') lock(message(error))
    else get('lookup-result').replaceChildren(node('p', 'feedback', message(error)))
  }
})
setInterval(() => {
  if (document.visibilityState === 'visible' && !get('workspace').hidden) refresh()
}, 10000)
