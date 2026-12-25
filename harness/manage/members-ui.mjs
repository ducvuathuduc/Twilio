const roles = {
  owner: 'Manage workspace access, members and configuration.',
  admin: 'Manage editors and viewers, and configure assistants.',
  editor: 'Work with assistants and files.',
  viewer: 'View workspace resources.'
}
const titles = {
  organization_created: 'Workspace created',
  owner_provisioned: 'Owner access issued',
  member_provisioned: 'Access issued',
  member_revoked: 'Access revoked'
}
const errors = {
  forbidden: 'Your role does not allow this change.',
  forbidden_role: 'Your role cannot manage this member.',
  invalid_input: 'Check the name, role and expiration.',
  invalid_label: 'Enter a valid name.',
  invalid_expiry: 'Choose a valid expiration.',
  member_not_found: 'This member is no longer available.'
}
const format = new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'})
function date(value, fallback='—') {
  return typeof value==='string' && Number.isFinite(Date.parse(value)) ? format.format(new Date(value)) : fallback
}
function node(tag,className,label) {
  const item=document.createElement(tag)
  if(className)item.className=className
  if(label!==undefined)item.textContent=label
  return item
}
const roleLabel=role=>roles[role]?role[0].toUpperCase()+role.slice(1):'Unknown'
function button(label,action,extra='') {
  const btn=node('button','ym-button '+extra,label)
  btn.type='button'
  btn.onclick=action
  return btn
}
function field(label,input) {
  const wrapper=node('label','ym-field')
  wrapper.append(node('span','',label),input)
  return wrapper
}

export async function mountMembers(root,api,session) {
  const organization=session.memberTab==='organization'
  const manage=['owner','admin'].includes(session.role)
  const isOwner=session.role==='owner'
  root.classList.add('ym')
  const page=node('section','ym-page')
  const heading=node('header','ym-header')
  const lead=node('div','')
  lead.append(node('h1','',organization?'Organization':'Members'),
    node('p','ym-muted',organization?'View your workspace and access.':'Manage the people who can use this workspace.'))
  const actions=node('div','ym-actions')
  heading.append(lead,actions)
  const nav=node('nav','ym-nav')
  nav.setAttribute('aria-label','Workspace settings')
  for(const [hash,label] of [['organization','Overview'],['members','Members']]){
    if(!manage && hash==='members')continue
    const link=node('a','',label)
    link.href='#'+hash
    if(hash===session.memberTab)link.setAttribute('aria-current','page')
    nav.append(link)
  }
  const content=node('div','ym-content')
  const main=node('div','')
  const status=node('p','ym-status')
  status.setAttribute('role','status')
  const dialog=node('dialog','ym-dialog')
  const titleId='yardline-members-title'
  dialog.setAttribute('aria-labelledby',titleId)
  content.append(status,main)
  page.append(heading,nav,content,dialog)
  root.replaceChildren(page)
  let disposed=false, busy=false, loadGeneration=0
  let data={organization:{id:session.organizationId,name:session.organizationName},members:[],audit:[]}

  const scrub=()=>{
    for(const input of dialog.querySelectorAll('input'))input.value=''
    dialog.replaceChildren()
  }
  const close=()=>{scrub();if(dialog.open)dialog.close()}
  dialog.onclose=()=>{if(!dialog.open)scrub()}
  dialog.oncancel=event=>{if(busy)event.preventDefault()}
  function modal(title,description){
    close()
    const heading=node('h2','',title)
    heading.id=titleId
    const body=node('section','ym-dialog-body')
    body.append(heading,node('p','ym-muted',description))
    dialog.append(body)
    dialog.showModal()
    return body
  }
  function switchWorkspace(){
    close()
    document.getElementById('lock')?.click()
  }
  function reveal(label,value){
    const body=modal('Copy access token',label+' can use this token to unlock the workspace. This is the only time it is shown.')
    const secret=node('input','ym-secret')
    secret.type='text'
    secret.autocomplete='off'
    secret.spellcheck=false
    secret.readOnly=true
    secret.value=value
    secret.setAttribute('aria-label','New access token')
    const notice=node('p','ym-status')
    notice.setAttribute('role','status')
    body.append(secret,notice,footer(
      button('Done',close),
      button('Copy token',async()=>{
        try {
          await navigator.clipboard.writeText(secret.value)
          if(secret.isConnected)notice.textContent='Copied.'
        } catch {
          if(secret.isConnected)secret.select()
        }
      },'ym-primary')
    ))
    secret.focus()
    secret.select()
  }
  function footer(...controls){
    const end=node('div','ym-actions ym-dialog-actions')
    end.append(...controls)
    return end
  }
  async function change(body,operation,onSuccess){
    if(busy)return
    busy=true
    const notice=body.querySelector('.ym-status')
    const inputs=[...body.querySelectorAll('button,input,select')]
    for(const input of inputs)input.disabled=true
    notice.textContent='Saving…'
    try{
      const result=await operation()
      if(disposed)return
      if(dialog.open&&body.isConnected)onSuccess(result)
      await refresh(false)
    } catch(error){
      if(!disposed && body.isConnected)notice.textContent=errors[error.message]??'Could not save the change. Try again.'
    } finally{
      busy=false
      for(const input of inputs)input.disabled=false
    }
  }
  function issue(creating){
    if(busy)return
    const body=modal(creating?'Create workspace':'Add member',
      creating?'The new workspace starts with its own owner token. Lock this session and unlock with that token to switch.':'Give a person a token for this workspace.')
    const form=node('form','ym-form')
    const name=node('input','')
    name.required=true
    name.maxLength=60
    name.autocomplete='off'
    name.placeholder=creating?'Workspace name':'Display label'
    form.append(field(creating?'Name':'Member label',name))
    const role=node('select','')
    const expiry=node('select','')
    if(!creating){
      for(const candidate of isOwner?['viewer','editor','admin']:['viewer','editor']){
        role.add(new Option(roleLabel(candidate),candidate))
      }
      for(const [value,label] of [['30','30 days'],['1','24 hours'],['7','7 days'],['60','60 days']]){
        expiry.add(new Option(label,value))
      }
      const roleDetail=node('p','ym-muted',roles[role.value])
      role.onchange=()=>{roleDetail.textContent=roles[role.value]}
      form.append(field('Role',role),roleDetail,field('Expires',expiry))
    }
    const message=node('p','ym-status')
    message.setAttribute('role','status')
    const submit=button(creating?'Create workspace':'Issue token',null,'ym-primary')
    submit.type='submit'
    form.append(message,footer(button('Cancel',close),submit))
    body.append(form)
    form.onsubmit=event=>{
      event.preventDefault()
      const label=name.value.trim()
      if(!label){name.focus();return}
      const payload=creating?{name:label}:{label,role:role.value}
      if(!creating&&expiry.value)payload.expiresAt=new Date(Date.now()+Number(expiry.value)*86400000).toISOString()
      void change(body,()=>api(creating?'/organization':'/members',payload),result=>{
        if(typeof result.token!=='string'||!result.token)throw Error('invalid_input')
        reveal(creating?result.organization.name:result.member.label,result.token)
      })
    }
    name.focus()
  }
  function revoke(member){
    if(busy)return
    const body=modal('Revoke access?',member.label+' will no longer be able to use this token.')
    const message=node('p','ym-status')
    message.setAttribute('role','status')
    body.append(message,footer(button('Cancel',close),button('Revoke access',()=>void change(body,
      ()=>api('/members/revoke',{id:member.id}),close),'ym-danger')))
  }
  function overview(){
    const section=node('section','ym-card')
    const desc=node('dl','ym-definitions')
    for(const [label,value] of [
      ['Workspace',data.organization.name??'Workspace'],
      ['Workspace ID',data.organization.id??'—'],
      ['Your role',roleLabel(session.role)]
    ]){
      const row=node('div','')
      row.append(node('dt','',label),node('dd','',value))
      desc.append(row)
    }
    section.append(node('h2','','Workspace details'),desc)
    return section
  }
  function members(){
    const section=node('section','ym-card ym-members')
    const bar=node('div','ym-listbar')
    const search=node('input','ym-search')
    search.type='search'
    search.placeholder='Search members'
    search.setAttribute('aria-label','Search members')
    const count=node('p','ym-muted')
    const list=node('div','ym-list')
    bar.append(search,count)
    section.append(bar,list)
    function render(){
      list.replaceChildren()
      const filter=search.value.trim().toLowerCase()
      const shown=data.members.filter(member=>[member.label,member.role].some(s=>String(s).toLowerCase().includes(filter)))
      count.textContent=shown.length+(shown.length===1?' member':' members')
      if(!shown.length){
        list.append(node('p','ym-empty',filter?'No matching members.':'No members to display.'))
        return
      }
      const head=node('div','ym-grid ym-columns')
      head.setAttribute('aria-hidden','true')
      for(const label of ['Member','Role','Status','Expires',''])head.append(node('span','',label))
      list.append(head)
      for(const member of shown){
        const row=node('div','ym-grid ym-row')
        const identity=node('div','ym-identity')
        const avatar=node('span','ym-avatar',String(member.label).slice(0,1).toUpperCase())
        avatar.setAttribute('aria-hidden','true')
        const label=node('strong','',member.label)
        if(member.id===session.memberId)label.append(node('small','ym-muted','You'))
        const expired=member.expiresAt && Date.parse(member.expiresAt)<=Date.now()
        const state=member.revokedAt?'Revoked':expired?'Expired':'Active'
        identity.append(avatar,label)
        row.append(identity,node('span','ym-role',roleLabel(member.role)),
          node('span','ym-state'+(state==='Active'?' ym-active':''),state),
          node('span','ym-expiry',date(member.expiresAt,'No expiration')))
        const controls=node('div','ym-row-actions')
        if(state!=='Revoked'&&member.role!=='owner'&&member.id!==session.memberId&&(isOwner||member.role!=='admin')){
          const action=button('Revoke',()=>revoke(member),'ym-plain')
          action.setAttribute('aria-label','Revoke access for '+member.label)
          controls.append(action)
        }
        row.append(controls)
        list.append(row)
      }
    }
    search.oninput=render
    render()
    return section
  }
  function audit(){
    const section=node('section','ym-card ym-audit')
    section.append(node('h2','','Access activity'))
    if(!data.audit.length)section.append(node('p','ym-muted','No access changes yet.'))
    for(const event of data.audit){
      const row=node('div','ym-event')
      const actor=data.members.find(member=>member.id===event.actorId)
      const target=data.members.find(member=>member.id===event.targetId)
      const detail=node('div','')
      detail.append(node('strong','',titles[event.action]??'Access changed'),
        node('p','ym-muted',[actor?.label,target?.label].filter(Boolean).join(' · ')))
      row.append(detail,node('time','ym-muted',date(event.at)))
      section.append(row)
    }
    return section
  }
  async function refresh(showLoading=true) {
    const generation=++loadGeneration
    if(manage){
      if(showLoading)status.textContent='Loading workspace…'
      try{
        const state=await api('/members')
        if(disposed||generation!==loadGeneration)return
        data=state
      }catch{
        if(disposed||generation!==loadGeneration)return
        status.textContent='Unable to load workspace access.'
        return
      }
    }
    status.textContent=''
    if(organization)main.replaceChildren(overview(),...(manage?[audit()]:[]))
    else if(manage)main.replaceChildren(members(),audit())
    else main.replaceChildren(node('p','ym-empty','Ask your workspace owner or administrator to manage member access.'))
  }
  if(organization)actions.append(button('Switch workspace',switchWorkspace))
  if(organization&&isOwner)actions.append(button('New workspace',()=>issue(true),'ym-primary'))
  if(!organization&&manage)actions.append(button('Add member',()=>issue(false),'ym-primary'))
  await refresh()
  return ()=>{
    disposed=true
    loadGeneration++
    close()
    root.replaceChildren()
  }
}
