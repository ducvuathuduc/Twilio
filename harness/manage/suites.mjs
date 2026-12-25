const labels={passed:'Passed',missing:'Missing',changed:'Changed',added:'Added'}
const element=(tag,text)=>{
  const el=document.createElement(tag)
  el.textContent=text
  return el
}

export async function mountSuites(root,api){
  const {items}=await api('/assistants')
  root.className='suites'
  root.innerHTML=`
    <aside><h1>Test Suites</h1><a href="#assistants">＋ New assistant</a><div class="suite-picker"></div></aside>
    <section>
      <header><div><h2></h2><small>Knowledge regression · Offline</small></div><button class="run-tests">▷ Run tests</button></header>
      <div class="suite-main">
        <div class="suite-tabs"><button aria-pressed="true">Configure tests</button><button aria-pressed="false">Runs</button></div>
        <div class="suite-config">
          <label>Reference version<small>Use these questions and expected answers.</small><select class="base"></select></label>
          <span aria-hidden="true">→</span>
          <label>Target version<small>Check exact answers in this saved version.</small><select class="target"></select></label>
        </div>
        <div class="suite-history" hidden></div>
        <div class="suite-toolbar"><h3>Test cases</h3>
          <select class="filter" aria-label="Filter results"><option value="">All results</option></select>
          <button class="export">Export JSON</button>
        </div>
        <p class="suite-status" role="status"></p>
        <div class="suite-results"></div>
      </div>
    </section>`
  const find=selector=>root.querySelector(selector)
  const [config,history]=root.querySelectorAll('.suite-tabs button')
  const [base,target,filter]=root.querySelectorAll('select')
  const notice=find('.suite-status')
  const run=find('.run-tests')
  const list=find('.suite-history')
  const results=find('.suite-results')
  const download=find('.export')
  let active,report,generation=0
  for(const [value,label] of Object.entries(labels))filter.add(new Option(label,value))
  function showHistory(visible){
    config.setAttribute('aria-pressed',String(!visible))
    history.setAttribute('aria-pressed',String(visible))
    find('.suite-config').hidden=visible
    list.hidden=!visible
  }
  config.onclick=()=>showHistory(false)
  function draw(){
    results.replaceChildren()
    filter.disabled=download.disabled=!report
    if(!report){
      notice.textContent='Run an exact check for every saved question. No calls or model requests are made.'
      return
    }
    const {counts,rows,baseline,target:version,settings}=report
    notice.textContent='v'+baseline+' → v'+version+' · '+Object.entries(counts).map(([key,total])=>total+' '+key).join(' · ')
    for (const setting of settings) {
      const line=element('p',setting.field+' · '+setting.expected+' → '+setting.actual)
      line.className='suite-setting'
      results.append(line)
    }
    const visible=rows.filter(row=>!filter.value||row.state===filter.value)
    if(!visible.length)results.append(element('p','No questions match this filter.'))
    for(const row of visible){
      const detail=document.createElement('details')
      const summary=element('summary',row.question)
      const badge=element('span',labels[row.state])
      badge.className='verdict '+row.state
      summary.append(badge)
      detail.append(summary,element('p','Expected · '+(row.expected??'New question')),element('p','Observed · '+(row.actual??'No exact answer')))
      results.append(detail)
    }
  }
  function choose(item) {
    generation++
    active=item
    for(const [i,button] of [...find('.suite-picker').children].entries())button.setAttribute('aria-pressed',String(items[i]===item))
    find('h2').textContent=item.name
    for(const select of [base,target]){
      select.replaceChildren(...item.history.map(value=>new Option('Version '+value,value)))
    }
    base.value=String(item.history[1]??item.revision)
    target.value=String(item.revision)
    filter.value=''
    list.replaceChildren()
    report=null
    run.disabled=history.disabled=false
    showHistory(false)
    draw()
  }
  for (const item of items) {
    const button=element('button',item.name)
    button.append(element('small',item.entries.length+' questions · v'+item.revision))
    button.onclick=()=>choose(item)
    find('.suite-picker').append(button)
  }
  history.onclick=async()=>{
    const request=++generation
    showHistory(true)
    list.textContent='Loading runs…'
    try{
      const {runs}=await api('/history',{id:active.id})
      if(request!==generation)return
      list.replaceChildren()
      if(!runs.length)list.textContent='No runs yet. Choose the versions and run a check.'
      for(const record of runs){
        const button=element('button','Run '+record.run+' · v'+record.baseline+' → v'+record.target)
        button.append(element('small',new Date(record.at).toLocaleString()))
        button.onclick=()=>{
          base.value=record.baseline
          target.value=record.target
          report=record
          filter.value=''
          for(const entry of list.children)entry.setAttribute('aria-pressed',String(entry===button))
          draw()
        }
        list.append(button)
      }
      if(runs.length)list.firstElementChild.click()
    }catch {if(request===generation)list.textContent='Unable to read the saved runs.'}
  }
  run.onclick=async()=>{
    if(+base.value>+target.value){
      notice.textContent='Select a target at or after the reference version.'
      return
    }
    const request=++generation
    run.disabled=history.disabled=true
    showHistory(false)
    notice.textContent='Checking answers…'
    try{
      const next=await api('/compare',{id:active.id,baseline:+base.value,target:+target.value})
      if(request!==generation)return
      report=next
      filter.value=''
      draw()
    }catch {if(request===generation)notice.textContent='Check unavailable. Reload the workspace and try again.'}
    finally{if(request===generation)run.disabled=history.disabled=false}
  }
  filter.onchange=draw
  base.onchange=target.onchange=()=>{
    generation++
    report=null
    run.disabled=history.disabled=false
    draw()
  }
  download.onclick=()=>{
    if(!report)return
    const link=document.createElement('a')
    link.download='yardline-run-'+report.run+'.json'
    link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  if(items.length)choose(items[0])
  else {find('section').hidden=true;find('.suite-picker').textContent='Save an assistant to begin.'}
  return ()=>{generation++}
}
