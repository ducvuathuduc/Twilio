const dayMs=86400000
const count=value=>Number.isSafeInteger(value)&&value>=0?value:null
const states=new Map([
  ['completed','Completed'],['transferred','Transferred'],['failed','Failed'],
  ['rejected','Rejected'],['abandoned','Abandoned'],['busy','Busy'],['unknown','Unknown']
])
const day=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',timeZone:'UTC'})
const minutes=new Intl.NumberFormat(undefined,{maximumFractionDigits:2})
const number=new Intl.NumberFormat()
const median=rows=>rows.length?[...rows].sort((a,b)=>a-b)[Math.ceil(rows.length/2)-1]:null
const valueAt=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeZone:'UTC'})

function totals(calls){
  const ended=calls.filter(call=>call.status!=='active')
  const observed=ended.flatMap(call=>call.duration===null?[]:[call.duration])
  const time=observed.reduce((sum,ms)=>sum+ms,0)
  const turns=calls.flatMap(call=>call.reply)
  return {
    minutes:time/60000,calls:calls.length,p50:median(turns),measured:turns.length,
    durationMs:observed.length?time/observed.length:null
  }
}

export function summarizeMetrics(payload,{now=Date.now(),days=30,assistant=''}={}){
  const end=Math.floor(now/dayMs)*dayMs+dayMs
  const length=[7,30,90].includes(days)?days:30
  const start=end-length*dayMs
  const groupDays=length===90?7:1
  const periods=Array.from({length:Math.ceil(length/groupDays)},(_,index)=>
    ({at:start+index*groupDays*dayMs,calls:[]}))
  const assistants=new Set()
  const all=[]
  const outcomes=new Map()
  const groups=new Map()
  const calls=Array.isArray(payload?.calls)?payload.calls.slice(0,100):[]
  for(const row of calls){
    const at=typeof row?.startedAt==='string'?Date.parse(row.startedAt):NaN
    if(!Number.isFinite(at)||at>now)continue
    const agent=typeof row.agent==='string'&&row.agent.trim()?row.agent.trim().slice(0,160):'Unassigned'
    assistants.add(agent)
    if(at<start||(assistant&&agent!==assistant))continue
    const status=row.status==='active'||states.has(row.status)?row.status:'unknown'
    const reply=Array.isArray(row.timings)?row.timings.slice(0,16).flatMap(turn=>{
      const elapsed=count(turn?.lastVoicedToEnqueueMs)
      return elapsed!==null&&elapsed<=240000?[elapsed]:[]
    }):[]
    const call={status,reply,duration:count(row.elapsedMs)}
    all.push(call)
    periods[Math.floor((at-start)/(groupDays*dayMs))].calls.push(call)
    if(status==='active')continue
    outcomes.set(status,(outcomes.get(status)??0)+1)
    if(!groups.has(agent))groups.set(agent,[])
    groups.get(agent).push(call)
  }
  return {
    start,end,groupDays,...totals(all),
    periods:periods.map(({at,calls:bucket})=>({at,...totals(bucket)})),
    assistants:[...assistants].sort((a,b)=>a.localeCompare(b)),
    outcomes:[...states].flatMap(([id,label])=>outcomes.has(id)?[{label,value:outcomes.get(id)}]:[]),
    groups:[...groups].flatMap(([label,calls])=>{
      const {durationMs}=totals(calls)
      return durationMs===null?[]:[{label,value:durationMs/1000}]
    }).sort((a,b)=>b.value-a.value||a.label.localeCompare(b.label))
  }
}

function el(tag,cls,text){
  const node=document.createElement(tag)
  if(cls)node.className=cls
  if(text!==undefined)node.textContent=text
  return node
}
function svg(tag,attrs={}){
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value)
  return node
}

const cards=[
  ['minutes','Total Call Minutes',value=>minutes.format(value),'Ended browser sessions'],
  ['calls','Number of Calls',value=>number.format(value),'Browser sessions in this range'],
  ['p50','Median Reply Latency',value=>number.format(value)+' ms','Speech end to audio enqueue'],
  ['durationMs','Average Call Duration',value=>minutes.format(value/1000)+' s','Ended sessions with duration']
]

function sparkline(periods,key,format){
  const graph=el('div','metrics-spark')
  const art=svg('svg',{viewBox:'0 0 320 84',preserveAspectRatio:'none','aria-hidden':'true'})
  const amounts=periods.map(p=>p[key])
  const peak=Math.max(1,...amounts)
  const y=value=>78-72*(value??0)/peak
  const width=320/Math.max(periods.length-1,1)
  for(const row of [6,30,54,78])art.append(svg('line',{x1:0,y1:row,x2:320,y2:row,class:'metrics-gridline'}))
  const coords=amounts.map((v,i)=>[i*width,y(v)])
  if(amounts.some(v=>v!==null)){
    const points=coords.map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join(' ')
    if(amounts.every(v=>v!==null)){
      art.append(svg('polygon',{points:'0,78 '+points+' 320,78',class:'metrics-area'}))
      art.append(svg('polyline',{points,class:'metrics-line'}))
    }
    else for(const [i,v] of amounts.entries()){
      if(v===null)continue
      const [x,cy]=coords[i]
      if(i&&amounts[i-1]!==null)art.append(svg('line',{
        x1:coords[i-1][0],y1:coords[i-1][1],x2:x,y2:cy,class:'metrics-line'
      }))
      art.append(svg('circle',{cx:x,cy,r:2,class:'metrics-dot'}))
    }
  }
  const range=el('input','metrics-scrub')
  range.type='range'
  range.min='0'
  range.max=String(periods.length-1)
  range.value=String(periods.length-1)
  range.setAttribute('aria-label','Read chart values by date')
  const tooltip=el('span','metrics-tip')
  tooltip.hidden=true
  function show(index){
    const point=periods[index]
    const v=amounts[index]
    const text=day.format(point.at)+' · '+(v===null?'No samples':format(v))
    tooltip.textContent=text
    tooltip.hidden=false
    range.setAttribute('aria-valuetext',text)
    tooltip.style.left=(10+80*index/Math.max(periods.length-1,1))+'%'
  }
  range.oninput=()=>show(Number(range.value))
  range.onfocus=range.oninput
  graph.onpointermove=event=>{
    const rect=graph.getBoundingClientRect()
    const position=Math.max(0,Math.min(1,(event.clientX-rect.left)/Math.max(rect.width,1)))
    const index=Math.round(position*(periods.length-1))
    range.value=String(index)
    show(index)
  }
  graph.onpointerleave=()=>{if(document.activeElement!==range)tooltip.hidden=true}
  range.onblur=()=>{tooltip.hidden=true}
  graph.append(art,range,tooltip)
  return graph
}

function metricCard([key,title,format,detail],report){
  const card=el('article','metrics-card')
  card.dataset.metric=key
  const value=report[key]
  card.append(el('h2',null,title),el('strong',null,value===null?'—':format(value)),
    el('p','metrics-sub',key==='p50'?detail+' · '+number.format(report.measured)+' turns':detail),
    sparkline(report.periods,key,format))
  const axis=el('div','metrics-axis')
  axis.append(el('span',null,day.format(report.start)),el('span',null,day.format(report.end-dayMs)))
  card.append(axis)
  return card
}

function barChart(title,rows,format,empty){
  const panel=el('section','metrics-panel')
  panel.append(el('h3',null,title))
  if(!rows.length){panel.append(el('p','metrics-empty',empty));return panel}
  const list=el('div','metrics-bars')
  const peak=Math.max(1,...rows.map(r=>r.value))
  for(const row of rows){
    const item=el('div','metrics-bar')
    // Native progress supplies a readable accessible equivalent to the visual bar.
    const meter=document.createElement('meter')
    meter.min=0
    meter.max=peak
    meter.value=row.value
    meter.setAttribute('aria-label',row.label+' · '+format(row.value))
    meter.title=row.label+' · '+format(row.value)
    item.append(el('span','metrics-bar-label',row.label),meter,el('strong',null,format(row.value)))
    list.append(item)
  }
  panel.append(list)
  return panel
}

export async function mountMetrics(root,api){
  root.className='studio-metrics'
  root.innerHTML=`<header class="metrics-head"><h1>Metrics</h1><div class="metrics-filters">
    <label><span>Date range</span><select data-field="range">
      <option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option><option value="90">Last 90 days</option>
    </select></label>
    <label><span>Assistant</span><select data-field="assistant"><option value="">All assistants</option></select></label>
    <button type="button" data-refresh>Refresh</button>
  </div></header>
  <div class="metrics-content">
    <p class="metrics-scope">Latest 100 browser sessions retained for this workspace. Dates are in UTC.</p>
    <p class="metrics-status" role="status" hidden></p>
    <section class="metrics-grid" aria-label="Call totals and trends"></section>
    <h2 class="metrics-analysis-title">Call Analysis</h2>
    <div class="metrics-analysis"></div>
  </div>`
  const find=selector=>root.querySelector(selector)
  const range=find('[data-field=range]'),assistant=find('[data-field=assistant]')
  const status=find('.metrics-status'),refresh=find('[data-refresh]')
  let payload,loading=false,disposed=false,loadedAt
  function draw(){
    if(!payload||disposed)return
    const report=summarizeMetrics(payload,{now:loadedAt,days:Number(range.value),assistant:assistant.value})
    find('.metrics-grid').replaceChildren(...cards.map(card=>metricCard(card,report)))
    find('.metrics-analysis').replaceChildren(
      barChart('Call Outcomes',report.outcomes,v=>number.format(v),'No ended calls in this range.'),
      barChart('Average Duration by Assistant',report.groups,v=>minutes.format(v)+' s','No measured durations in this range.'))
    find('.metrics-scope').textContent='Latest 100 browser sessions retained for this workspace. '+valueAt.format(report.start)+' – '+valueAt.format(report.end-dayMs)+' UTC. Charts grouped by '+(report.groupDays===1?'day':'seven days')+'.'
  }
  async function load(){
    if(loading||disposed)return
    loading=true
    refresh.disabled=true
    status.hidden=false
    status.textContent='Loading metrics…'
    try{
      const next=await api('/activity')
      if(disposed)return
      if(!Array.isArray(next?.calls))throw Error('Invalid activity')
      payload=next
      loadedAt=Date.now()
      const selected=assistant.value
      const report=summarizeMetrics(payload,{now:loadedAt})
      assistant.replaceChildren(new Option('All assistants',''),...report.assistants.map(name=>new Option(name,name)))
      assistant.value=report.assistants.includes(selected)?selected:''
      draw()
      status.textContent=''
      status.hidden=true
    }catch{
      if(!disposed)status.textContent=payload?'Refresh failed. Showing the last loaded metrics.':'Unable to load metrics. Try refreshing.'
    }finally{
      loading=false
      refresh.disabled=false
    }
  }
  range.onchange=assistant.onchange=draw
  refresh.onclick=load
  await load()
  return ()=>{disposed=true}
}
