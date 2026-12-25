import {openService} from './service-ui.mjs'
const label=value=>value.replaceAll('-',' ').replace(/^./,c=>c.toUpperCase())
const option=(value,text=label(value))=>new Option(text,value)
const date=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'})

export async function mountCases(root,api,session){
  root.className='care'
  root.innerHTML=`
    <header><h1>Service cases</h1><button data-refresh>Refresh</button><button class="action" data-add>+ New case</button></header>
    <section class="care-counts"></section>
    <section class="care-controls"><input type="search" placeholder="Search cases" aria-label="Search cases">
      <select aria-label="Status"><option value="">All statuses</option><option value="open">Open</option><option value="claimed">Claimed</option><option value="resolved">Resolved</option></select>
      <select aria-label="Industry"><option value="">All industries</option></select></section>
    <p role="status"></p><section class="care-items"></section>
    <dialog><form><h2>New case</h2><p>Record a request for your team. No outbound call is placed.</p>
    <label>Assistant<select name="assistantId" required></select></label>
    <label>Industry<select name="industry"></select></label>
    <label>Request<select name="kind"></select></label>
    <label>Reason<select name="reason"></select></label>
    <p role="alert"></p><footer><button type="button">Cancel</button><button class="action">Create case</button></footer></form></dialog>`
  const find=s=>root.querySelector(s)
  const form=find('form'), dialog=find('dialog'),status=find('[role=status]')
  const [state,industry]=root.querySelectorAll('.care-controls select')
  const search=find('input'),edit=session.role!=='viewer'
  let data=await api('/cases'),busy=false,requestId
  const add=find('[data-add]')
  add.hidden=!edit
  for(const key of data.industries)industry.add(option(key))
  for(const [field,values] of [['industry',data.industries],['reason',data.reasons],['kind',data.kinds]]){
    for(const value of values)form.elements[field].add(option(value))
  }
  function draw(){
    const names=new Map(data.assistants.map(a=>[a.id,a.name]))
    add.disabled=!names.size
    const list=find('.care-items')
    list.replaceChildren()
    const q=search.value.toLowerCase().trim()
    const rows=data.items.filter(r=>(!industry.value||industry.value===r.industry)&&
      [r.id,names.get(r.assistantId),label(r.reason),label(r.industry),r.kind].join(' ').toLowerCase().includes(q))
    const counts=find('.care-counts')
    counts.replaceChildren()
    for(const key of ['open','claimed','resolved']){
      const btn=document.createElement('button')
      btn.innerHTML='<span>'+label(key)+'</span><strong>'+rows.filter(r=>r.status===key).length+'</strong>'
      btn.setAttribute('aria-pressed',String(key===state.value))
      btn.onclick=()=>{state.value=state.value===key?'':key;draw()}
      counts.append(btn)
    }
    const visible=rows.filter(r=>!state.value||state.value===r.status)
    status.textContent=data.items.length===200?'Showing matches in the latest 200 cases.':''
    if(!visible.length){
      list.innerHTML='<div class="care-empty"><h2></h2><p></p></div>'
      list.querySelector('h2').textContent=data.items.length?'No matching cases':'No service cases yet'
      list.querySelector('p').textContent=data.items.length?'Try a different filter.':names.size?'Start a private assistant call and request help, or create a case here.':'Create an assistant to get started.'
    }
    for(const item of visible){
      const row=document.createElement('article')
      row.innerHTML='<div><strong></strong><small></small></div><div><span></span><small></small></div><div><b></b><small></small></div><button></button>'
      const [ref,when,who]=row.querySelectorAll('small')
      row.querySelector('strong').textContent=label(item.reason)
      ref.textContent='#'+item.id.slice(0,8)+' · '+label(item.kind)
      row.querySelector('span').textContent=(names.get(item.assistantId)??'Unavailable')+' · '+label(item.industry)
      when.textContent=date.format(item.createdAt)
      const badge=row.querySelector('b')
      badge.className=item.status
      badge.textContent=label(item.status)
      who.textContent=!item.memberId?'Unassigned':item.memberId===session.memberId?'Assigned to you':'Assigned to teammate'
      const button=row.querySelector('button')
      const claim=item.status==='open'
      button.hidden=!edit||(!claim&&(item.status!=='claimed'||item.memberId!==session.memberId))
      button.textContent=claim?'Claim':'Resolve'
      button.onclick=()=>update('/cases/'+(claim?'claim':'resolve'),{id:item.id,revision:item.revision})
      if(item.status==='resolved'||item.status==='claimed'&&item.memberId===session.memberId){
        const actions=document.createElement('div')
        actions.className='case-actions'
        const detail=document.createElement('button')
        detail.textContent=item.status==='claimed'?'Manage':'Details'
        detail.onclick=()=>openService(root,item,session,api).catch(()=>{status.textContent='Unable to load the service record.'})
        button.replaceWith(actions)
        actions.append(detail,button)
      }
      list.append(row)
    }
  }
  async function update(path,body){
    if(busy)return
    busy=true
    root.setAttribute('aria-busy','true')
    let saved=false
    try{
      if(path){await api(path,body);saved=true}
      if(dialog.open)dialog.close()
      data=await api('/cases')
      if(path==='/cases'){industry.value=state.value=search.value=''}
      draw()
    }catch(error){
      const el=dialog.open?find('[role=alert]'):status
      el.textContent=saved?'Saved. Refresh to see the latest cases.':error.message==='case_conflict'?'This case has changed. Refresh the list.':'Could not complete the request. Please retry.'
    }finally{busy=false;root.removeAttribute('aria-busy')}
  }
  add.onclick=()=>{
    form.elements.assistantId.replaceChildren(...data.assistants.map(a=>option(a.id,a.name)))
    form.reset()
    form.elements.kind.value='service'
    find('[role=alert]').textContent=''
    requestId=crypto.randomUUID()
    dialog.showModal()
  }
  form.onsubmit=event=>{event.preventDefault();update('/cases',{...Object.fromEntries(new FormData(form)),requestId})}
  find('footer button').onclick=()=>dialog.close()
  find('[data-refresh]').onclick=()=>update()
  search.oninput=state.onchange=industry.onchange=draw
  draw()
  return ()=>dialog.close()
}
