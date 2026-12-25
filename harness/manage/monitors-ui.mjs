const metrics = {
  latencyMs: {label:'Reply latency',unit:'ms',placeholder:'1500'},
  durationMs: {label:'Call duration',unit:'ms',placeholder:'90000'},
  failedCalls: {label:'Failed call',unit:'',placeholder:'1'}
}
const views = {
  monitors:{title:'Monitors',summary:'Set the thresholds that open issues in this workspace.'},
  issues:{title:'Issues',summary:'Review the calls and replies that crossed a threshold.'},
  notifiers:{title:'Notifiers',summary:'See in-app alerts from your active monitors.'}
}
const fmt = new Intl.NumberFormat()
const clock = new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'})
const valueText = (metric,value) => metric==='failedCalls'
  ? fmt.format(value)+(value===1?' failure':' failures')
  : fmt.format(value)+' ms'

function element(tag,cls,text){
  const node=document.createElement(tag)
  if(cls)node.className=cls
  if(text!==undefined)node.textContent=text
  return node
}
function button(text,action,cls=''){
  const node=element('button','mo-button '+cls,text)
  node.type='button'
  node.onclick=action
  return node
}
function link(text,tab){
  const node=element('a','mo-button',text)
  node.href='#'+tab
  return node
}
function chip(text,style=''){
  return element('span','mo-chip '+style,text)
}
function field(text,control){
  const label=element('label','mo-field')
  label.append(element('span','',text),control)
  return label
}
function select(choices,selected=''){
  const node=element('select','')
  for(const [value,label] of choices)node.append(new Option(label,value))
  node.value=selected
  return node
}
function timeLabel(value){
  const date=new Date(value)
  return Number.isFinite(date.valueOf())?clock.format(date):'Unknown date'
}
function metricLabel(metric){
  return Object.hasOwn(metrics,metric)?metrics[metric].label:'Unknown metric'
}

export async function mountMonitors(root,api,session={}){
  const view=Object.hasOwn(views,session.monitorTab)?session.monitorTab:'monitors'
  const writable=session.role!=='viewer'
  const rulesView=view==='monitors'
  const inboxView=view==='notifiers'
  let data=null, disposed=false, busy=false
  let displayedDialog=null
  root.classList.add('monitors-workspace')
  const page=element('section','mo-page')
  const title=element('div','mo-heading-copy')
  title.append(element('h1','',views[view].title),element('p','mo-muted',views[view].summary))
  const refresh=button('Refresh',load)
  const primary=rulesView
    ? button('Add monitor',()=>editRule(),'mo-primary') : link('Manage monitors','monitors')
  primary.hidden=rulesView&&!writable
  if(rulesView)primary.disabled=true
  const actions=element('div','mo-actions')
  actions.append(refresh,primary)
  const head=element('header','mo-header')
  head.append(title,actions)
  const nav=element('nav','mo-tabs')
  nav.setAttribute('aria-label','Monitoring')
  for(const [tab,description] of Object.entries(views)){
    const item=link(description.title,tab)
    if(tab===view)item.setAttribute('aria-current','page')
    nav.append(item)
  }
  const summaries=element('div','mo-summary')
  const query=element('input','mo-search')
  query.type='search'
  query.placeholder=rulesView?'Search monitors':'Search alerts'
  query.setAttribute('aria-label',query.placeholder)
  query.oninput=render
  const status=rulesView
    ? select([['','All states'],['active','Enabled'],['paused','Paused']])
    : select([['','All alerts'],['open',inboxView?'Unread':'Open'],['done',inboxView?'Read':'Acknowledged']],inboxView?'open':'')
  status.setAttribute('aria-label','Filter by status')
  status.onchange=render
  const resultCount=element('p','mo-muted mo-count')
  const toolbar=element('div','mo-toolbar')
  toolbar.append(query,status,resultCount)
  const items=element('div','mo-list')
  const feedback=element('p','mo-feedback')
  feedback.setAttribute('role','status')
  const content=element('div','mo-content')
  content.append(summaries,toolbar,feedback,items)
  const dialog=element('dialog','mo-dialog')
  dialog.setAttribute('aria-label','Monitoring details')
  dialog.oncancel=event=>{if(busy)event.preventDefault()}
  dialog.onclose=()=>{
    displayedDialog?.focus()
    displayedDialog=null
    dialog.replaceChildren()
  }
  page.append(head,nav,content,dialog)
  root.replaceChildren(page)

  function markBusy(active){
    busy=active
    refresh.disabled=active
    if(rulesView)primary.disabled=active||!data
    for(const control of dialog.querySelectorAll('button,input,select')){
      if(control.dataset.locked!=='true')control.disabled=active
    }
  }

  async function load(){
    if(busy)return
    markBusy(true)
    feedback.textContent='Loading workspace monitoring…'
    try{
      const result=await api('/monitoring')
      if(disposed)return
      data=result
      feedback.textContent=''
      render()
    }catch{
      if(!disposed)feedback.textContent='Could not load monitoring. Try Refresh.'
    }finally{if(!disposed)markBusy(false)}
  }

  function summary(label,value){
    const tile=element('div','mo-summary-tile')
    tile.append(element('span','mo-muted',label),element('strong','',fmt.format(value)))
    return tile
  }

  function empty(title,message){
    const card=element('section','mo-empty')
    card.append(element('h2','',title),element('p','mo-muted',message))
    if(rulesView&&writable&&!data.rules.length)card.append(button('Add monitor',()=>editRule(),'mo-primary'))
    items.append(card)
  }

  function render(){
    if(!data)return
    const unresolved=data.issues.filter(issue=>!issue.acknowledged).length
    summaries.replaceChildren(
      summary('Enabled monitors',data.rules.filter(rule=>rule.enabled).length),
      summary('Open issues',unresolved),
      summary('Unread alerts',data.unread??unresolved)
    )
    const words=query.value.trim().toLowerCase()
    items.replaceChildren()
    if(rulesView){
      const matches=data.rules.filter(rule=>{
        const text=rule.name+' '+metricLabel(rule.metric)
        return text.toLowerCase().includes(words)&&(!status.value||(rule.enabled?'active':'paused')===status.value)
      })
      resultCount.textContent=matches.length+' rules'
      if(!matches.length){
        empty(data.rules.length?'No matching monitors':'No monitors yet',data.rules.length?'Adjust the search or status filter.':'Add a rule to track response time, call duration or failures.')
      }
      for(const rule of matches){
        const row=element('article','mo-row')
        const name=element('div','mo-row-content')
        name.append(element('h2','',rule.name),element('p','mo-muted',metricLabel(rule.metric)+' · '+valueText(rule.metric,rule.threshold)))
        const right=element('div','mo-actions')
        right.append(chip(rule.enabled?'Enabled':'Paused',rule.enabled?'mo-green':''),button(writable?'Edit':'Details',event=>editRule(rule,event.currentTarget)))
        row.append(name,right)
        items.append(row)
      }
      return
    }
    const matches=[...data.issues].filter(issue=>{
      const text=issue.ruleName+' '+(issue.agent??'')+' '+metricLabel(issue.metric)
      return text.toLowerCase().includes(words)&&(!status.value||(issue.acknowledged?'done':'open')===status.value)
    }).sort((a,b)=>new Date(b.at)-new Date(a.at))
    resultCount.textContent=matches.length+' '+(inboxView?'alerts':'issues')
    if(!matches.length){
      const message=data.issues.length?'Adjust the search or status filter.':'Alerts appear here when an enabled monitor triggers.'
      empty(data.issues.length?(inboxView&&status.value==='open'&&!unresolved?'All caught up':'No matching results'):(inboxView?'No notifications yet':'No issues yet'),message)
    }
    for(const issue of matches){
      const row=element('article','mo-row '+(!issue.acknowledged?'mo-unread':''))
      const name=element('div','mo-row-content')
      name.append(element('h2','',issue.ruleName),element('p','mo-muted',(issue.agent??'Unknown assistant')+' · '+timeLabel(issue.at)))
      const right=element('div','mo-actions')
      right.append(chip(issue.acknowledged?(inboxView?'Read':'Acknowledged'):(inboxView?'Unread':'Open'),issue.acknowledged?'':'mo-amber'),
        button('Details',event=>issueDetails(issue,event.currentTarget)))
      row.append(name,right)
      items.append(row)
    }
  }

  function openDialog(title,opener){
    const body=element('div','mo-dialog-body')
    const heading=element('h2','',title)
    const error=element('p','mo-feedback')
    error.setAttribute('role','status')
    body.append(heading,error)
    displayedDialog=opener
    dialog.setAttribute('aria-label',title)
    dialog.replaceChildren(body)
    dialog.showModal()
    return {body,error}
  }

  async function save(path,body,error){
    markBusy(true)
    try{
      const updated=await api(path,body)
      if(disposed)return
      data=updated
      feedback.textContent=''
      render()
      dialog.close()
    }catch(errorValue){
      if(disposed)return
      error.textContent=String(errorValue?.message).includes('stale')
        ? 'Rules changed. Close this dialog and refresh before editing.'
        : 'Could not save the change. Try again.'
    }finally{if(!disposed)markBusy(false)}
  }

  function editRule(rule,opener){
    if(busy||!data||(!writable&&!rule))return
    const revision=data.revision
    const {body,error}=openDialog(rule?(writable?'Edit monitor':'Monitor details'):'Add monitor',opener)
    const form=element('form','mo-form')
    const name=element('input','')
    name.value=rule?.name??''
    name.required=true
    name.maxLength=80
    const metric=select(Object.entries(metrics).map(([id,m])=>[id,m.label]),rule?.metric??'latencyMs')
    const threshold=element('input','')
    threshold.type='number'
    threshold.required=true
    threshold.step='1'
    threshold.min='1'
    threshold.max='86400000'
    threshold.value=String(rule?.threshold??'')
    const thresholdField=field('Threshold (ms)',threshold)
    const enabled=element('input','')
    enabled.type='checkbox'
    enabled.checked=rule?.enabled??true
    for(const control of [name,metric,threshold,enabled]){
      if(!writable){
        control.disabled=true
        control.dataset.locked='true'
      }
    }
    function toggleThreshold(){
      const failure=metric.value==='failedCalls'
      thresholdField.hidden=failure
      threshold.required=!failure
      threshold.placeholder=metrics[metric.value].placeholder
      if(failure)threshold.value='1'
    }
    metric.onchange=toggleThreshold
    toggleThreshold()
    form.append(field('Name',name),field('Metric',metric),thresholdField,field('Enabled',enabled))
    const controls=element('footer','mo-actions mo-dialog-actions')
    controls.append(button(writable?'Cancel':'Close',()=>dialog.close()))
    if(writable){
      if(rule){
        const remove=button('Delete',()=>{
          remove.hidden=true
          const proceed=button('Confirm delete',()=>save('/monitors',{revision,rules:data.rules.filter(item=>item.id!==rule.id)},error),'mo-danger')
          controls.prepend(proceed)
          proceed.focus()
        },'mo-danger')
        controls.prepend(remove)
      }
      const submit=button('Save monitor',null,'mo-primary')
      submit.type='submit'
      controls.append(submit)
      form.onsubmit=event=>{
        event.preventDefault()
        if(busy)return
        if(!name.value.trim()){
          error.textContent='Enter a monitor name.'
          name.focus()
          return
        }
        const next={name:name.value.trim(),metric:metric.value,threshold:Number(threshold.value),enabled:enabled.checked}
        const rules=rule?data.rules.map(item=>item.id===rule.id?{...next,id:rule.id}:item):[...data.rules,next]
        void save('/monitors',{revision,rules},error)
      }
    }
    form.append(controls)
    body.append(form)
  }

  function issueDetails(issue,opener){
    if(busy)return
    const {body,error}=openDialog(issue.ruleName,opener)
    const detail=element('dl','mo-detail')
    for(const [name,value] of [
      ['Assistant',issue.agent??'Unknown assistant'],
      ['Metric',metricLabel(issue.metric)],
      ['Observed',valueText(issue.metric,issue.value)],
      ['Threshold',valueText(issue.metric,issue.threshold)],
      ['Opened',timeLabel(issue.at)],
      ['Status',issue.acknowledged?'Acknowledged':'Open']
    ])detail.append(element('dt','',name),element('dd','',value))
    const controls=element('footer','mo-actions mo-dialog-actions')
    controls.append(button('Close',()=>dialog.close()))
    if(writable&&!issue.acknowledged){
      controls.append(button(inboxView?'Mark as read':'Acknowledge',()=>save('/acknowledge',{id:issue.id},error),'mo-primary'))
    }
    body.append(detail,controls)
  }

  await load()
  return ()=>{
    disposed=true
    dialog.onclose=null
    if(dialog.open)dialog.close()
    dialog.replaceChildren()
  }
}
