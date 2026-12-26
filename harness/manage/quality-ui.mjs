import {summarizeBoard} from './boards-ui.mjs'

const number = new Intl.NumberFormat()
const day = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',timeZone:'UTC'})
const outcomes = new Map([
  ['correct','Correct'], ['safe-fallback','Expected refusal'], ['fallback','Needs an answer'],
  ['incorrect','Wrong answer'], ['stale-reply','Stale reply']
])
const states = [['open','Open'],['claimed','In review'],['resolved','Resolved']]
const scenarios = new Map([
  ['saved-question','Saved questions'],['paraphrase','New wording'],['out-of-policy','Outside policy'],
  ['other-business','Other businesses'],['caller-correction','Caller corrections']
])

export function qualitySnapshot({calls=[],cases=[],run},{now=Date.now(),days=7,assistant='',industry=''}={}){
  const board=summarizeBoard(calls,{now,days,assistant})
  const selected=cases.filter(item=>!industry || item.industry===industry)
  const countedCases=states.map(([id,label])=>({id,label,count:selected.filter(item=>item.status===id).length}))
  const scenariosByMode=[]
  for(const mode of run?.summary??[]){
    for(const row of mode.scenarios)scenariosByMode.push({mode:mode.mode,scenario:row.scenario,total:row.total,
      outcomes:[...outcomes].filter(([id])=>row.outcomes[id]>0).map(([id,label])=>({id,label,count:row.outcomes[id]}))})
  }
  return {board,countedCases,scenariosByMode}
}

function el(tag,text='',className=''){
  const node=document.createElement(tag)
  node.className=className
  if(text)node.textContent=text
  return node
}
function metric(label,value,copy){
  const card=el('article','','quality-card')
  card.append(el('span',label),el('strong',value),el('small',copy))
  return card
}
function barList(rows,total){
  const list=el('ul','','quality-bars')
  for(const {label,count} of rows){
    const row=el('li')
    const meter=document.createElement('meter')
    meter.min=0
    meter.max=Math.max(1,total)
    meter.value=count
    meter.setAttribute('aria-label',label)
    row.append(el('span',label),el('strong',number.format(count)),meter)
    list.append(row)
  }
  return list
}

export async function mountQuality(root,api){
  root.className='quality'
  root.innerHTML=`<header class="quality-header"><div><h1>Quality Analytics</h1><p>Track call outcomes, evaluation results, and requests that need review.</p></div>
    <button type="button" data-refresh>Refresh</button></header>
    <p class="quality-status" role="status"></p>
    <section class="quality-section"><header><div><h2>Call quality</h2><p>Latest browser sessions in this workspace</p></div>
      <div class="quality-controls"><select aria-label="Date range"><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select>
      <select aria-label="Assistant"><option value="">All assistants</option></select></div></header>
      <div class="quality-cards"></div><div class="quality-charts"></div></section>
    <section class="quality-section"><header><div><h2>Evaluation results</h2><p>Offline checks</p></div>
      <div class="quality-controls"><select aria-label="Evaluation run"><option value="">No saved runs</option></select><a href="#evals">Open Evals ↗</a></div></header>
      <div class="quality-evaluations"></div></section>
    <section class="quality-section"><header><div><h2>Service requests</h2><p>Latest 200 cases in the workspace</p></div>
      <div class="quality-controls"><select aria-label="Industry"><option value="">All industries</option></select><a href="#cases">Open cases ↗</a></div></header>
      <div class="quality-cases"></div></section>`
  const find=selector=>root.querySelector(selector)
  const [range,assistant,history,industry]=root.querySelectorAll('select')
  const status=find('[role=status]')
  const refresh=find('[data-refresh]')
  let data,disposed=false
  const select=(control,items)=>{
    const value=control.value
    control.replaceChildren(...items.map(([key,text])=>new Option(text,key)))
    if(items.some(([key])=>key===value))control.value=value
  }

  function render(){
    if(!data)return
    const run=data.runs.find(row=>String(row.id)===history.value)
    const {board,countedCases,scenariosByMode}=qualitySnapshot({...data,run},{
      days:Number(range.value),assistant:assistant.value,industry:industry.value
    })
    find('.quality-cards').replaceChildren(
      metric('Calls',number.format(board.total),'Browser sessions started'),
      metric('Completed',number.format(board.completed),'Sessions ended normally'),
      metric('Call minutes',number.format(Math.round(board.minutes*10)/10),'Ended sessions only'),
      metric('Median response',board.p50===null?'—':number.format(board.p50)+' ms',number.format(board.observations)+' timed '+(board.observations===1?'turn':'turns')+' to queue')
    )
    const chart=el('article','','quality-panel')
    chart.append(el('h3','Activity by day'))
    const graph=el('div','','quality-graph')
    const max=Math.max(1,...board.daily.map(item=>item.calls))
    for(const {at,calls} of board.daily){
      const bar=el('div','','quality-column')
      bar.title=day.format(at)+' · '+calls+' calls'
      const fill=el('span')
      fill.style.height=Math.round(calls/max*100)+'%'
      bar.append(fill)
      graph.append(bar)
    }
    graph.setAttribute('aria-hidden','true')
    chart.append(graph,el('p',day.format(board.daily[0].at)+' → '+day.format(board.daily.at(-1).at)+' · UTC'))
    const calls=el('article','','quality-panel')
    calls.append(el('h3','Call outcomes'))
    calls.append(board.total?barList(board.outcomes.map(item=>({...item,count:item.calls})),board.total):el('p','No calls in this range.'))
    find('.quality-charts').replaceChildren(chart,calls)
    const evaluations=find('.quality-evaluations')
    evaluations.replaceChildren()
    if(!scenariosByMode.length)evaluations.append(el('p','Run an evaluation to compare saved results.'))
    for(const row of scenariosByMode){
      const panel=el('article','','quality-panel')
      panel.append(el('h3',scenarios.get(row.scenario)??row.scenario),el('p',row.mode==='local-phrasing'?'Local phrasing · '+row.total+' checks':'Exact match · '+row.total+' checks'),barList(row.outcomes,row.total))
      evaluations.append(panel)
    }
    find('.quality-cases').replaceChildren(barList(countedCases,countedCases.reduce((sum,row)=>sum+row.count,0)))
  }

  async function load(){
    if(refresh.disabled)return
    refresh.disabled=true
    status.textContent='Loading workspace metrics…'
    try{
      const [activity,evaluations,cases]=await Promise.all([api('/activity'),api('/evals'),api('/cases')])
      if(disposed)return
      data={calls:activity.calls,runs:evaluations.runs,cases:cases.items}
      const {board}=qualitySnapshot(data)
      select(assistant,[['','All assistants'],...board.assistants.map(name=>[name,name])])
      select(history,evaluations.runs.length?evaluations.runs.map(run=>[String(run.id),'Run '+run.id+' · '+new Date(run.createdAt).toLocaleString()]):[['','No saved runs']])
      select(industry,[['','All industries'],...cases.industries.map(id=>[id,id.replaceAll('-',' ')])])
      render()
      status.textContent=''
    }catch{if(!disposed)status.textContent=data?'Refresh failed. Showing the last loaded results.':'Unable to load analytics. Try refreshing.'}
    finally{refresh.disabled=false}
  }

  for(const control of [range,assistant,history,industry])control.onchange=render
  refresh.onclick=load
  await load()
  return ()=>{disposed=true}
}
