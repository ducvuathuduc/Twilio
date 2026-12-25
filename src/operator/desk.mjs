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
const time = hour => {
  if (!Number.isInteger(hour)) return '—'
  if (clock === '12') return (hour % 12 || 12) + (hour >= 12 ? ' PM' : ' AM')
  return String(hour).padStart(2, '0') + ':00'
}
const stamp = value => value ? value.replace('T', ' ').replace(/\.\d+Z$/, ' UTC') : '—'
const ref = value => value ? '#' + value : '—'
const eventId = value => value ? value.slice(-8) : '—'
let clock = '24'
let selected = 'overview'
let tab = 'Schedule'
let cached
let pendingRefresh
let pendingLookup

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
    values.forEach((value, index) => {
      const cell = line.insertCell()
      cell.dataset.label = columns[index]
      cell.append(value ?? '—')
    })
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


function control(label, action, value, style = '') {
  const button = node('button', style, label)
  button.dataset[action] = value
  return button
}

function schedule(orders) {
  const section = node('section', 'schedule')
  const summary = node('div', 'section-title')
  summary.append(node('h2', '', 'Delivery schedule'), control('View orders ↗', 'go', 'orders', 'link'))
  section.append(summary)
  const slots = new Set(orders.flatMap(order => order.availableSlots))
  const hours = orders.map(order => order.hour).concat([...slots]).filter(Number.isInteger)
  if (!hours.length) {
    section.append(node('p', 'empty', 'No synthetic orders found.'))
    return section
  }
  const rail = node('div', 'rail')
  const first = Math.min(...hours)
  const last = Math.max(...hours)
  for (let hour = first; hour <= last; hour++) {
    const current = orders.filter(order => order.hour === hour)
    const cell = node('div', 'slot')
    const title = node('span', 'hour', time(hour))
    cell.append(title)
    for (const order of current) {
      const orderBlock = node('div', 'stop ' + order.site.toLowerCase())
      orderBlock.append(node('strong', '', order.location), node('span', '', display(order.status) + ' · v' + order.version))
      cell.append(orderBlock)
    }
    if (!current.length) cell.append(slots.has(hour)
      ? node('div', 'vacant', 'Open slot') : node('div', 'unavailable', 'Unavailable'))
    rail.append(cell)
  }
  const legend = node('div', 'legend')
  legend.append(node('span', '', 'Scheduled'), node('span', '', 'Open for rescheduling'))
  section.append(rail, legend)
  return section
}

function dashboard(summary, alerts) {
  const { orders, recentTransactions } = summary
  const nav = node('div', 'subnav')
  const bar = node('div', 'toolbar')
  for (const name of ['Schedule', 'Transactions', 'Failure alerts']) {
    const button = control(name, 'tab', name)
    button.setAttribute('aria-pressed', String(tab === name))
    nav.append(button)
  }
  bar.append(node('span', 'timezone', 'Plant local time'))
  for (const mode of ['12', '24']) {
    const button = control(mode + 'h', 'clock', mode)
    button.setAttribute('aria-pressed', String(clock === mode))
    bar.append(button)
  }
  const main = node('section', 'dashboard')
  const metrics = node('div', 'metrics')
  const slots = new Set(orders.flatMap(order => order.availableSlots))
  const indicators = [
    ['Orders', orders.length], ['Open slots', slots.size],
    ['Needs attention', summary.ordersRequiringAttention], ['Recent alerts', summary.alerts.length],
    summary.sampleSessions == null ? ['Ledger connection', display(summary.service)] : ['Ledger', 'Snapshot']
  ]
  for (const [label, value] of indicators) {
    const tile = node('div', 'metric')
    tile.append(node('p', '', label), node('strong', '', value))
    metrics.append(tile)
  }
  const changesPanel = changes('Recent transactions', recentTransactions)
  main.append(metrics)
  if (tab === 'Schedule') main.append(schedule(orders))
  if (tab === 'Transactions') main.append(changesPanel)
  if (tab === 'Failure alerts') main.append(alerts)
  const content = [nav, bar, main]
  if (tab === 'Schedule') {
    const below = node('div', 'below')
    const recent = panel('Latest transaction')
    const last = recentTransactions[0]
    if (last) {
      const row = node('div', 'latest')
      row.append(node('strong', '', ref(last.revision) + ' · ' + (last.site ?? '—')),
        node('span', '', time(last.oldHour) + ' → ' + time(last.newHour)), badge(last.status))
      recent.append(row)
    } else recent.append(node('p', 'empty', 'No transactions recorded.'))
    recent.append(control('All transactions →', 'go', 'transactions', 'link'))
    const alarm = panel('Failure alerts')
    if (summary.alerts.length) {
      const alert = summary.alerts[0]
      const row = node('div', 'latest')
      row.append(badge(alert.type), node('span', '', stamp(alert.timestamp)))
      alarm.append(row)
      alarm.append(control('Review alerts →', 'tab', 'Failure alerts', 'link'))
    } else alarm.append(node('p', 'empty', 'No recent failure alerts.'))
    below.append(recent, alarm)
    content.push(below)
  }
  return content
}

const render = {
  overview({ overview: summary }) {
    const status = node('div', 'status-row')
    const callsLabel = summary.sampleSessions == null
      ? 'Active calls: ' + summary.activeCalls : 'Simulated calls: ' + summary.sampleSessions
    status.append(control(callsLabel, 'go', 'calls', 'active-calls'))
    if (summary.intake) {
      const { transport, state, remaining, until } = summary.intake
      const row = node('div', 'intake')
      row.append(node('span', '', display(transport)), badge(state))
      if (remaining !== undefined) row.append(node('span', '', remaining + ' trial ' + (remaining === 1 ? 'slot' : 'slots') + ' left'))
      if (until) row.append(node('span', '', 'Cutoff ' + stamp(until)))
      status.append(row)
    } else if (summary.sampleSessions == null) status.append(node('span', 'muted', 'Intake status unavailable'))

    const content = [status]
    if (summary.recovery) {
      const { revision, receiptFound } = summary.recovery
      const warning = node('section', 'recovery')
      warning.setAttribute('role', 'alert')
      warning.append(node('strong', '', 'Check reference ' + ref(revision)), node('p', '', receiptFound
        ? 'The change was saved. Receipt playback is unconfirmed. If the call ended, sign in again and check this reference before making another change.'
        : 'No receipt has been verified. Keep the desk on hold and reconcile with dispatch before retrying.'))
      content.push(warning)
    }
    const alerts = panel('Failure alerts')
    table(alerts, ['Time', 'Session', 'Event', 'Reason'], summary.alerts.map(event => [
      stamp(event.timestamp), eventId(event.callId), badge(event.type), display(event.reason)
    ]), 'No recent failure alerts.')
    return [...content, ...dashboard(summary, alerts)]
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

const errors = {
  rate_limited: 'The request limit was reached. Wait one minute and try again.',
  ledger_unavailable: 'The ledger is unavailable. Check the service before retrying.',
  transaction_not_found: 'No transaction found for that reference.',
  invalid_reference: 'Enter a positive recovery reference.'
}
export const message = error => errors[error.message] ?? 'The console could not reach the service.'


function redraw() {
  const content = get('content')
  const focused = document.activeElement
  const open = new Set([...content.querySelectorAll('details[open] > summary')].map(item => item.textContent))
  const nodes = render[selected](cached)
  for (const section of nodes) {
    for (const detail of section.querySelectorAll('details')) detail.open = open.has(detail.firstElementChild.textContent)
  }
  content.replaceChildren(...nodes)
  if (focused.matches('button, summary') && !focused.isConnected) {
    const replacement = [...content.querySelectorAll('button, summary')].find(item => item.textContent === focused.textContent)
    replacement?.focus({ preventScroll: true })
  }
}

// The private client provides authenticated reads. The standalone tour only supplies its own snapshot.
export function mountDesk(read, onUnauthorized) {
  const sample = !onUnauthorized
  const content = get('content')
  const connection = get('connection')

  function resetLookup() {
    pendingLookup?.abort()
    get('lookup-result').replaceChildren()
    get('reference').value = ''
  }

  function clear() {
    pendingRefresh?.abort()
    resetLookup()
    cached = undefined
    get('workspace').hidden = true
    content.replaceChildren()
    get('feedback').textContent = ''
    get('updated').textContent = ''
    get('updated').removeAttribute('datetime')
    connection.textContent = ''
    clock = '24'
  }

  async function refresh() {
    pendingRefresh?.abort()
    const request = new AbortController()
    pendingRefresh = request
    try {
      const data = await read(selected, request.signal)
      if (request.signal.aborted) return
      cached = data
      redraw()
      get('feedback').textContent = ''
      connection.textContent = sample ? 'Sample data' : 'Console connected'
      connection.dataset.state = sample ? 'sample' : 'connected'
      if (!sample) {
        const now = new Date()
        get('updated').dateTime = now.toISOString()
        get('updated').textContent = 'Updated ' + now.toLocaleTimeString()
      }
    } catch (error) {
      if (request.signal.aborted) return
      if (error.message === 'unauthorized' && onUnauthorized) return onUnauthorized()
      connection.textContent = 'Last refresh failed'
      connection.dataset.state = 'failed'
      get('feedback').textContent = message(error)
    }
  }

  function select(view) {
    selected = view
    cached = undefined
    tab = 'Schedule'
    resetLookup()
    for (const button of document.querySelectorAll('[data-view]')) {
      if (button.dataset.view === view) button.setAttribute('aria-current', 'page')
      else button.removeAttribute('aria-current')
    }
    get('crumb').textContent = views[view]
    get('page-title').textContent = view === 'overview' ? 'Dispatch overview' : views[view]
    get('workspace').dataset.page = view
    get('lookup').hidden = view !== 'transactions'
    content.replaceChildren()
    get('feedback').textContent = ''
    connection.textContent = 'Refreshing'
    connection.dataset.state = 'loading'
    window.scrollTo(0, 0)
    refresh()
  }

  for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click', () => select(button.dataset.view))
  get('collapse').addEventListener('click', event => {
    const hidden = get('workspace').classList.toggle('compact')
    event.currentTarget.setAttribute('aria-expanded', String(!hidden))
  })
  content.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    const { tab: next, clock: mode, go } = button.dataset
    if (go) {
      select(go)
      get('page-title').focus()
      return
    }
    if (next) tab = next
    if (mode) clock = mode
    redraw()
    if (button.classList.contains('link')) content.querySelector('[aria-pressed="true"]').focus()
  })

  get('clear-lookup').addEventListener('click', () => {
    resetLookup()
    get('reference').focus()
  })
  get('reference').addEventListener('input', () => {
    pendingLookup?.abort()
    get('lookup-result').replaceChildren()
  })
  get('lookup-form').addEventListener('submit', async event => {
    event.preventDefault()
    pendingLookup?.abort()
    const lookup = new AbortController()
    pendingLookup = lookup
    const value = get('reference').value
    try {
      const { transaction } = await read('transactions/' + encodeURIComponent(value), lookup.signal)
      if (!lookup.signal.aborted) get('lookup-result').replaceChildren(changes('Recovery lookup', [transaction]))
    } catch (error) {
      if (lookup.signal.aborted) return
      if (error.message === 'unauthorized' && onUnauthorized) onUnauthorized()
      else get('lookup-result').replaceChildren(node('p', 'feedback', message(error)))
    }
  })
  return {
    clear, refresh,
    open() {
      get('workspace').hidden = false
      select('overview')
      if (!sample) document.querySelector('[data-view="overview"]').focus()
    }
  }
}
