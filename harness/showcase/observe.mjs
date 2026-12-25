const get = id => document.getElementById(id)
const create = (tag, text, className='') => {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = className
  return node
}
const payload = JSON.parse(get('observations').textContent)
const eventLabel = {
  connected:'Connected', authenticated:'Caller authenticated', awaiting_approval:'Awaiting approval',
  invalidated:'Approval revoked', turn:'Caller correction', approved:'Approved on the keypad',
  committed:'Delivery moved', disconnected:'Line dropped', receipt_playback_ack:'Receipt recovered', ended:'Call ended'
}
const title = item => eventLabel[item.type] ?? item.type
const reference = item => item.revision ? ' · #' + item.revision : ''
const describe = item => title(item) + (item.site ? ' · ' + item.site : '') + reference(item)

function logs() {
  const filter = get('log-search')
  const records = payload.map(call=>({
    id:call.callId.slice(-8), state:call.status,
    label:call.status==='disconnected'?'Reschedule':'Receipt lookup',
    events:call.timeline.map(describe)
  }))
  let state = 'all'
  let visible
  function render(){
    visible = records.filter(row=>(state==='all'||row.state===state) &&
      [row.id,row.label,...row.events].join(' ').toLowerCase().includes(filter.value.trim().toLowerCase()))
    get('log-rows').replaceChildren(...visible.map(row=>{
      const details = document.createElement('details')
      const summary = document.createElement('summary')
      for(const cell of [row.id,row.label,row.state==='disconnected'?'Dropped':'Ended',row.events.length+' events']) {
        summary.append(create('span',cell))
      }
      const list = document.createElement('ol')
      for(const line of row.events) list.append(create('li',line))
      details.append(summary,list)
      return details
    }))
    get('log-count').textContent = visible.length ? visible.length+' of '+records.length+' sessions' : 'No matching calls'
    get('export').disabled = !visible.length
  }
  filter.oninput = render
  const toggles = [...document.querySelectorAll('[data-filter]')]
  for(const button of toggles)button.onclick=()=>{
    state = button.dataset.filter
    for(const other of toggles)other.setAttribute('aria-pressed',String(other===button))
    render()
  }
  get('export').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(visible,null,2)],{type:'application/json'}))
    const link = document.createElement('a')
    link.href=url
    link.download='yardline-sample-calls.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  render()
}

function workflow(){
  const stages = payload.slice().reverse().flatMap(call=>call.timeline).filter(item=>item.type!=='turn')
  const notes = {
    connected:'A new connection starts without permission to change orders.',
    authenticated:'The caller entered the demo PIN. A new change still requires an approval.',
    awaiting_approval:'Read back the jobsite and time. Only a matching, fully played readback can be approved.',
    invalidated:'The caller interrupted. The old approval code no longer works.',
    approved:'Recheck the version, delivery status and capacity before writing.',
    committed:'The new time and receipt were saved together. Playback is still outstanding.',
    disconnected:'The line dropped. The desk keeps the receipt on hold across calls.',
    receipt_playback_ack:'The caller requested the exact reference. Playback completed and released the hold.',
    ended:'Both calls are over. Only East changed.'
  }
  let selected=0
  const nodes=stages.map((item,i)=>{
    const button=create('button',describe(item),'flow-node')
    button.onclick=()=>select(i)
    return button
  })
  get('nodes').append(...nodes)
  function select(index){
    selected=index
    nodes.forEach((node,i)=>node.setAttribute('aria-pressed',String(i===selected)))
    get('node-label').textContent=describe(stages[index])
    get('node-info').textContent=notes[stages[index].type]
    get('node-index').textContent='Step '+(index+1)+' of '+stages.length
    get('previous').disabled = index===0
    get('next').textContent=index===stages.length-1?'Restart':'Next step'
    const column = get('nodes')
    const top=nodes[index].offsetTop
    column.scrollTo({top:Math.max(0,top-column.clientHeight/3),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})
  }
  get('previous').onclick=()=>select(Math.max(0,selected-1))
  get('next').onclick=()=>select((selected+1)%stages.length)
  select(0)
}
if(get('nodes')) workflow()
else logs()
