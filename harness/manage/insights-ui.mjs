const node=(tag,text,cls='')=>{
  const el=document.createElement(tag)
  el.textContent=text
  el.className=cls
  return el
}
const time=value=>new Date(value).toLocaleString()
function exportFile(rows){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}))
  link.download='yardline-output.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

export async function mountComposer(root,api){
  const {items}=await api('/assistants')
  root.className='insight composer'
  root.innerHTML=`<aside><header><h1>Threads</h1><button type="button">＋ New</button></header>
    <select aria-label="Assistant"></select><div class="threads"></div></aside>
    <section><div class="conversation" role="log" aria-live="polite"></div>
    <form><div><input required maxlength="320" placeholder="Ask a sample customer question" aria-label="Question"><button aria-label="Send">↑</button></div>
    <small>Local rehearsal · Use sample details only · Threads clear when you leave</small></form></section>`
  const select=root.querySelector('select'),log=root.querySelector('[role=log]'),input=root.querySelector('input')
  const form=root.querySelector('form'),threads=root.querySelector('.threads')
  if(!items.length){
    const link=node('a','Create your first assistant')
    link.href='#assistants'
    log.append(link)
    form.hidden=true
    select.hidden=true
    root.querySelector('aside button').disabled=true
    return
  }
  for(const item of items)select.add(new Option(item.name,item.id))
  let active
  const records=[]
  function switchTo(thread){
    active=thread
    select.value=thread.id
    const profile=items.find(item=>item.id===thread.id)
    threads.replaceChildren()
    for(const entry of records){
      const link=node('button',entry.title)
      link.setAttribute('aria-pressed',String(entry===active))
      link.onclick=()=>switchTo(entry)
      threads.append(link)
    }
    log.replaceChildren()
    if(!thread.messages.length){
      const intro=node('div','','composer-intro')
      intro.append(node('span','✳'),node('h2','What would you like to test?'),node('p',profile.name+' · Version '+profile.revision))
      for(const entry of profile.entries.slice(0,3)){
        const button=node('button',entry.question)
        button.onclick=()=>{input.value=entry.question;form.requestSubmit()}
        intro.append(button)
      }
      log.append(intro)
    }
    for(const {text,role} of thread.messages)log.append(node('p',text,role))
    log.scrollTop=log.scrollHeight
    input.value=thread.draft
    form.querySelector('button').disabled=thread.pending
  }
  function fresh(){
    const entry={id:select.value,title:'New thread',messages:[],draft:'',pending:false}
    records.unshift(entry)
    if(records.length>20)records.pop()
    switchTo(entry)
  }
  input.oninput=()=>{active.draft=input.value}
  select.onchange=fresh
  root.querySelector('aside button').onclick=fresh
  form.onsubmit=async e=>{
    e.preventDefault()
    const question=input.value.trim(),thread=active
    if(!question||thread.pending)return
    thread.pending=true
    thread.draft=''
    if(!thread.messages.length)thread.title=items.find(item=>item.id===thread.id).name+' · '+time(new Date())
    thread.messages.push({role:'customer',text:question})
    switchTo(thread)
    try{
      const result=await api('/compose',{id:thread.id,question})
      thread.messages.push({role:'reply',text:result.answer})
    }catch{thread.messages.push({role:'reply',text:'Could not retrieve a reply. Check your session.'})}
    thread.pending=false
    if(thread.messages.length>60)thread.messages.splice(0,2)
    if(active===thread)switchTo(thread)
  }
  fresh()
  return ()=>{active=null;records.length=0;log.replaceChildren()}
}

export async function mountRecords(root,api,{activityTab}){
  const chat=activityTab==='chats'
  root.className='insight records'
  root.innerHTML=`<header><h1>${chat?'Chat Logs':'Session Logs'}</h1><button>Refresh</button></header>
    <div class="record-content"><input type="search" placeholder="Filter assistant or status" aria-label="Filter logs">
    <p>Latest 100 ${chat?'Composer checks':'browser calls'} in this workspace. No transcript or caller details are stored.</p>
    <div class="record-list"></div></div>`
  const list=root.querySelector('.record-list'),search=root.querySelector('input'),refresh=root.querySelector('button')
  let rows=[]
  function draw(){
    list.replaceChildren()
    const labels=chat?['Assistant','Version','Outcome','Time']:['Assistant','Turns','Status','Started']
    const header=node('div','','record-heading')
    labels.forEach(label=>header.append(node('strong',label)))
    list.append(header)
    const visible=rows.filter(r=>r.join(' ').toLowerCase().includes(search.value.trim().toLowerCase()))
    for(const values of visible){
      const row=node('div','')
      values.forEach(value=>row.append(node('span',value)))
      list.append(row)
    }
    if(!visible.length)list.append(node('p',rows.length?'No matching records.':'No sessions recorded yet.'))
  }
  async function load(){
    refresh.disabled=true
    try{
      const result=await api(chat?'/chats':'/activity')
      rows=chat?result.items.map(r=>[r.assistant,'v'+r.revision,r.guided?'Guidance':r.matched?'Answered':'Fallback',time(r.at)]):
        result.calls.map(r=>[r.agent,r.turns,r.status,time(r.startedAt)])
      draw()
    }catch{list.textContent='Could not load records. Try refreshing.'}
    finally{refresh.disabled=false}
  }
  refresh.onclick=load
  search.oninput=draw
  await load()
}

export async function mountOutputs(root,api){
  root.className='insight records outputs'
  root.innerHTML=`<header><h1>Structured Outputs</h1><button>＋ Create Structured Output</button></header>
    <div class="record-content"><p>Choose fields from recent service cases to create a JSON export.</p><div class="output-list"></div></div>
    <dialog><form><header><h2>Create Structured Output</h2><button type="button" aria-label="Close">×</button></header>
    <fieldset><legend>Schema</legend><label>Name<input name="name" required maxlength="48" pattern="[a-zA-Z][a-zA-Z0-9_]{0,47}" value="service_summary"></label>
    <p>Include fields</p><div class="fields"></div></fieldset><h3>Test output</h3><pre></pre>
    <button type="submit">Export JSON</button></form></dialog>`
  const dialog=root.querySelector('dialog'),form=root.querySelector('form'),fields=root.querySelector('.fields')
  const {items}=await api('/cases')
  const allowed=['industry','kind','reason','status','revision','createdAt','updatedAt']
  for(const field of allowed){
    const input=document.createElement('input')
    input.type='checkbox'
    input.value=field
    input.checked=allowed.indexOf(field)<4
    const label=node('label','')
    label.append(input,document.createTextNode(field))
    fields.append(label)
  }
  function preview(){
    const keys=[...fields.querySelectorAll(':checked')].map(el=>el.value).filter(key=>allowed.includes(key))
    const rows=items.map(item=>Object.fromEntries(keys.map(key=>[key,item[key]])))
    form.querySelector('pre').textContent=rows.length?JSON.stringify(rows[0],null,2):'No cases yet.'
    form.querySelector('[type=submit]').disabled=!rows.length||!keys.length
    return rows
  }
  root.querySelector('header button').onclick=()=>{preview();dialog.showModal()}
  form.querySelector('button').onclick=()=>dialog.close()
  form.oninput=preview
  form.onsubmit=e=>{
    e.preventDefault()
    const rows=preview()
    if(!rows.length||!Object.keys(rows[0]).length)return
    exportFile({name:form.elements.name.value,rows})
    root.querySelector('.output-list').prepend(node('p',form.elements.name.value+' · '+rows.length+' records exported'))
    dialog.close()
  }
  return ()=>dialog.close()
}
