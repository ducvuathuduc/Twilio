const get = id => document.getElementById(id)
const data = id => JSON.parse(get(id).textContent)

if (get('fields')) {
  const event = data('event-data')
  const checkboxes = Object.keys(event).map(name => {
    const label = document.createElement('label')
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.checked = true
    input.value = name
    label.append(input,name)
    get('fields').append(label)
    return input
  })
  function update() {
    const entries = checkboxes.filter(box=>box.checked).map(box=>[box.value,event[box.value]])
    get('payload').textContent = JSON.stringify(Object.fromEntries(entries),null,2)
    get('export-fields').disabled = !entries.length
  }
  get('fields').onchange = update
  update()
  get('export-fields').onclick = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([get('payload').textContent],{type:'application/json'}))
    link.download = 'yardline-selection.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
}

if (get('timings')) {
  const samples = data('timings')
  function monitor() {
    const threshold = get('threshold')
    const body = get('alert-rows')
    body.replaceChildren()
    if (!threshold.validity.valid || !threshold.value) {
      get('alert-summary').textContent = 'Choose a whole number between 1 and 60,000 ms.'
      return
    }
    let count = 0
    for (const sample of samples) {
      const ms = sample[get('connection').value]
      const alert = ms > threshold.valueAsNumber
      if (alert) count++
      if (!alert && get('alerts-only').checked) continue
      const row = body.insertRow()
      row.insertCell().textContent = sample.id
      row.insertCell().textContent = ms+' ms'
      row.insertCell().textContent = alert ? 'Above limit' : 'Within limit'
      row.classList.toggle('slow',alert)
    }
    get('alert-summary').textContent = count+' of '+samples.length+' above limit'
  }
  for (const id of ['threshold','connection','alerts-only']) get(id).oninput = monitor
  monitor()
}

const chatKey = 'yardline.sampleChats'
function chatIds(scenarios) {
  const ids = JSON.parse(sessionStorage.getItem(chatKey) ?? '[]')
  return Array.isArray(ids) ? ids.filter(id=>Number.isInteger(id) && scenarios[id]).slice(0,50) : []
}
function resultLine({snapshots,site}) {
  const end = snapshots.at(-1)
  return site+' is scheduled for '+end[site]+':00. '+(end.receipts?'One receipt issued.':'No receipt issued.')
}
const replyLabels = {approve:'Approve',interrupt:'Interrupt',expired:'Approval expires',capacity:'Slot fills up',dropped:'Approve and lose the line'}
const clock = hour => hour===12?'Noon':(hour-12)+' PM'
const confirmTime = (site,hour) => 'Move '+site+' from '+(site==='East'?'11':'10')+' AM to '+clock(hour)+'?'
function exchange(row) {
  return ['Which delivery do you want to move?',row.site,'What time works for '+row.site+'?',clock(row.hour),
    confirmTime(row.site,row.hour),replyLabels[row.path],
    ...(row.path==='dropped'?['Call disconnected.','Call back and check the reference']:[]),resultLine(row)]
}

if (get('chat-data')) {
  const scenarios = data('chat-data')
  function say(message,caller=false) {
    const line = document.createElement('p')
    line.classList.toggle('mine',caller)
    line.textContent = message
    get('messages').append(line)
  }
  function ask(message,options,next) {
    say(message)
    get('replies').replaceChildren(...options.map(([text,value])=>{
      const button = document.createElement('button')
      button.textContent = text
      button.onclick = () => {
        get('replies').replaceChildren()
        say(text,true)
        next(value)
        get('restart').scrollIntoView({block:'nearest'})
      }
      return button
    }))
  }
  function finish(row) {
    say(resultLine(row))
    const save = get('save-chat')
    save.hidden = false
    save.disabled = false
    save.textContent = 'Save chat'
    save.onclick = () => {
      try {
        // Only a fixture index is saved, never a transcript or user input.
        const ids = [scenarios.indexOf(row),...chatIds(scenarios)].slice(0,50)
        sessionStorage.setItem(chatKey,JSON.stringify(ids))
        save.textContent = 'Saved'
      } catch { save.textContent = 'Storage unavailable' }
      save.disabled = true
    }
  }
  function start() {
    get('save-chat').hidden = true
    get('messages').replaceChildren()
    ask('Which delivery do you want to move?', [['East','East'],['West','West']], site=>{
      ask('What time works for '+site+'?', [['Noon',12],['1 PM',13],['2 PM',14]],hour=>{
        ask(confirmTime(site,hour), Object.entries(replyLabels).map(([key,label])=>[label,key]),path=>{
          const row = scenarios.find(s=>s.site===site && s.hour===hour && s.path===path)
          if (path==='dropped') ask('Call disconnected.',[['Call back and check the reference',true]],()=>finish(row))
          else finish(row)
        })
      })
    })
  }
  get('restart').onclick = start
  start()
}

if (get('history-list')) {
  const scenarios = data('run-list')
  const view = document.body.dataset.app
  const site = get('site-select')
  const path = get('path-select')
  const labels = {approve:'Approval',interrupt:'Interruption',expired:'Expired approval',capacity:'Slot conflict',dropped:'Dropped call'}
  const chats = view==='chat-logs'
  let records = scenarios
  let storageError = false
  if (chats) {
    try { records = chatIds(scenarios).map(id=>scenarios[id]) }
    catch { records = []; storageError = true }
  }
  if (view==='issues') records = records.filter(row=>row.path!=='approve')
  for (const key of new Set(records.map(row=>row.path))) path.add(new Option(labels[key],key))
  function record(row) {
    const details = document.createElement('details')
    const head = document.createElement('summary')
    const end = row.snapshots.at(-1)
    for (const value of [row.site,labels[row.path],clock(row.hour),end.receipts?'Changed':'Unchanged']) {
      const span = document.createElement('span')
      span.textContent = value
      head.append(span)
    }
    const list = document.createElement('ol')
    const items = chats ? exchange(row) : row.snapshots.map(step=>
      step.step+' · East '+step.East+':00 · West '+step.West+':00 · Receipts '+step.receipts+(step.locked?' · Pending recovery':''))
    for (const [i,line] of items.entries()) {
      const item = document.createElement('li')
      item.textContent = (chats?(i%2?'Caller · ':'Yardline · '):'')+line
      list.append(item)
    }
    details.append(head,list)
    return details
  }
  function draw() {
    const visible = records.filter(row=>(!site.value||row.site===site.value)&&(!path.value||row.path===path.value))
    get('list-total').textContent = storageError?'Storage unavailable':visible.length+' of '+records.length+' shown'
    get('log-rows').replaceChildren(...visible.map(record))
    const board = get('board-counts')
    if (board) {
      const changed = visible.filter(row=>row.snapshots.at(-1).receipts===1).length
      const recovered = visible.filter(row=>row.snapshots.some(s=>s.locked)&&!row.snapshots.at(-1).locked).length
      const counts = [['Sessions',visible.length],['Changed',changed],['Unchanged',visible.length-changed],['Recovered',recovered]]
      board.replaceChildren(...counts.map(([label,count])=>{
        const card = document.createElement('article')
        const heading = document.createElement('h2')
        heading.textContent = label
        const number = document.createElement('strong')
        number.textContent = count
        card.append(heading,number)
        return card
      }))
    }
    get('download-list').disabled = !visible.length
    get('download-list').onclick = () => {
      const output = chats ? visible.map(exchange) : visible
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:'application/json'}))
      link.download = 'yardline-'+view+'.json'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),1000)
    }
  }
  site.onchange = path.onchange = draw
  draw()
}
