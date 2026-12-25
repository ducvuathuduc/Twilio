const dayMs = 86_400_000
const labels = new Map([
  ['active','In progress'], ['completed','Completed'], ['failed','Failed'],
  ['transferred','Transferred'], ['rejected','Rejected'], ['busy','Busy'],
  ['abandoned','Abandoned'], ['unknown','Unknown']
])
const fmt = new Intl.NumberFormat()
const clock = new Intl.DateTimeFormat(undefined, {month:'short', day:'numeric', timeZone:'UTC'})
const agentName = value => typeof value === 'string' && value.trim() ? value.trim().slice(0,160) : 'Unassigned'
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null

export function summarizeBoard(list, {now=Date.now(), days=7, assistant=''}={}) {
  const end = Math.floor(now/dayMs)*dayMs+dayMs
  const size = days === 30 ? 30 : 7
  const start = end-size*dayMs
  const daily = Array.from({length:size},(_,index)=>({at:start+index*dayMs,calls:0}))
  const assistants = new Set()
  const groups = new Map()
  const outcomes = new Map()
  const latency = []
  const calls = Array.isArray(list) ? list : []
  let total = 0
  let minutesMs = 0
  for(const call of calls) {
    if(!call || typeof call.startedAt !== 'string') continue
    const at = Date.parse(call.startedAt)
    if(!Number.isFinite(at) || at > now) continue
    const agent = agentName(call.agent)
    assistants.add(agent)
    if(at < start || (assistant && agent !== assistant)) continue
    const state = labels.has(call.status) ? call.status : 'unknown'
    total++
    daily[Math.floor((at-start)/dayMs)].calls++
    outcomes.set(state,(outcomes.get(state) ?? 0)+1)
    const group = groups.get(agent) ?? {agent,calls:0,completed:0,failed:0}
    group.calls++
    if(state === 'completed') group.completed++
    if(state === 'failed') group.failed++
    groups.set(agent,group)
    if(state !== 'active') minutesMs += count(call.elapsedMs) ?? 0
    if(Array.isArray(call.timings)) {
      for(const turn of call.timings) {
        const value = count(turn?.lastVoicedToEnqueueMs)
        if(value !== null) latency.push(value)
      }
    }
  }
  latency.sort((a,b)=>a-b)
  return {
    total, minutes:minutesMs/60_000, daily,
    assistants:[...assistants].sort((a,b)=>a.localeCompare(b)),
    outcomes:[...labels].flatMap(([id,label])=>outcomes.has(id) ? [{id,label,calls:outcomes.get(id)}] : []),
    groups:[...groups.values()].sort((a,b)=>b.calls-a.calls || a.agent.localeCompare(b.agent)),
    completed:outcomes.get('completed') ?? 0,
    p50:latency.length ? latency[Math.ceil(latency.length*0.5)-1] : null,
    observations:latency.length
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag)
  if(className) node.className = className
  if(text !== undefined) node.textContent = text
  return node
}

function filter(label, values) {
  const field = element('label','boards-filter')
  const select = element('select')
  select.replaceChildren(...values.map(([title,value])=>new Option(title,value)))
  field.append(element('span','',label),select)
  return {field,select}
}

function card(title, value, detail) {
  const panel = element('article','boards-stat')
  panel.append(element('h2','',title),element('strong','',value),element('p','boards-muted',detail))
  return panel
}

function volumeChart(daily) {
  const panel = element('section','boards-panel')
  panel.append(element('h2','','Call volume'))
  const peak = Math.max(1,...daily.map(day=>day.calls))
  const chart = element('div','boards-plot')
  const rows = element('ol','boards-sr-only')
  chart.setAttribute('aria-hidden','true')
  for(const day of daily) {
    const caption = clock.format(day.at)
    const bar = element('span','boards-bar')
    bar.title = caption+' · '+day.calls+' calls'
    bar.style.setProperty('--height',Math.round(day.calls/peak*100)+'%')
    chart.append(bar)
    rows.append(element('li','',bar.title))
  }
  const scale = element('div','boards-axis')
  scale.append(element('span','',clock.format(daily[0].at)),element('span','',clock.format(daily.at(-1).at)))
  panel.append(chart,scale,rows)
  return panel
}

function outcomesChart(outcomes, total) {
  const panel = element('section','boards-panel')
  panel.append(element('h2','','Call outcomes'))
  const list = element('ul','boards-outcomes')
  for(const {id,label,calls} of outcomes) {
    const row = element('li')
    const bar = element('span','boards-outcome-bar')
    bar.dataset.status = id
    bar.style.setProperty('--width',Math.round(calls/total*100)+'%')
    bar.setAttribute('aria-hidden','true')
    row.append(element('span','',label),element('strong','',fmt.format(calls)),bar)
    list.append(row)
  }
  panel.append(list)
  return panel
}

function assistantTable(groups) {
  const panel = element('section','boards-panel')
  panel.append(element('h2','','Assistant breakdown'))
  const table = element('table','boards-table')
  const header = table.createTHead().insertRow()
  for(const label of ['Assistant','Calls','Completed','Failed']) {
    const cell = element('th','',label)
    cell.scope = 'col'
    header.append(cell)
  }
  const body = table.createTBody()
  for(const group of groups) {
    const row = body.insertRow()
    const name = element('th','',group.agent)
    name.scope = 'row'
    row.append(name)
    for(const key of ['calls','completed','failed']) row.insertCell().textContent = fmt.format(group[key])
  }
  panel.append(table)
  return panel
}

export async function mountBoards(target, api) {
  const root = element('div','boards')
  const header = element('header','boards-header')
  const heading = element('div')
  heading.append(element('h1','','Boards'),
    element('p','boards-muted','Activity from the latest 100 browser sessions retained for this workspace.'))
  const toolbar = element('div','boards-toolbar')
  const period = filter('Date range',[['Last 7 days','7'],['Last 30 days','30']])
  const assistant = filter('Assistant',[['All assistants','']])
  const refresh = element('button','boards-refresh','Refresh')
  refresh.type = 'button'
  toolbar.append(period.field,assistant.field,refresh)
  header.append(heading,toolbar)
  const status = element('p','boards-status')
  status.setAttribute('role','status')
  const content = element('div','boards-content')
  root.append(header,status,content)
  target.replaceChildren(root)
  let calls = []
  let disposed = false

  function render() {
    const board = summarizeBoard(calls,{days:Number(period.select.value),assistant:assistant.select.value})
    const metrics = element('div','boards-stats')
    const charts = element('div','boards-charts')
    metrics.append(
      card('Calls',fmt.format(board.total),'Sessions started in this range'),
      card('Completed',fmt.format(board.completed),'Sessions that finished normally'),
      card('Call minutes',fmt.format(Math.round(board.minutes*10)/10),'Total duration of ended sessions'),
      card('Reply latency',board.p50===null?'—':fmt.format(board.p50)+' ms',
        'Median to audio enqueue · '+fmt.format(board.observations)+' timed turns')
    )
    if(board.total) {
      charts.append(volumeChart(board.daily),outcomesChart(board.outcomes,board.total))
      content.replaceChildren(metrics,charts,assistantTable(board.groups))
    } else {
      const empty = element('section','boards-panel boards-empty')
      const link = element('a','boards-refresh','Open call logs')
      link.href = '#calls'
      empty.append(element('h2','','No calls in this range'),
        element('p','boards-muted','Try another filter or run a browser call from Assistants.'),link)
      content.replaceChildren(metrics,empty)
    }
  }

  async function load() {
    refresh.disabled = true
    status.textContent = 'Loading activity…'
    content.setAttribute('aria-busy','true')
    try {
      const data = await api('/activity')
      if(disposed) return
      calls = data.calls
      const selected = assistant.select.value
      const {assistants} = summarizeBoard(calls)
      assistant.select.replaceChildren(new Option('All assistants',''),...assistants.map(name=>new Option(name,name)))
      if(assistants.includes(selected)) assistant.select.value = selected
      assistant.select.disabled = false
      period.select.disabled = false
      render()
      status.textContent = ''
    } catch {
      if(!disposed) status.textContent = 'Could not load activity. Refresh to try again.'
    } finally {
      if(!disposed) {
        refresh.disabled = false
        content.removeAttribute('aria-busy')
      }
    }
  }

  assistant.select.disabled = true
  period.select.disabled = true
  assistant.select.onchange = period.select.onchange = render
  refresh.onclick = load
  await load()
  return ()=>{disposed = true}
}
