import { studioLocale, studioRoutesVi, studioTranslator } from './studio-language.mjs'

// Only registered views may load a module. The URL never supplies an import path.
const views=new Map([
  ['#analytics',['quality-ui','quality','mountQuality']],
  ['#workflows',['workflows-ui','workflows','mountWorkflows']],
  ['#voices',['voice-library','voice-library','mountVoiceLibrary']],
  ['#evals',['evals-ui','evals','mountEvals']],
  ['#composer',['insights-ui','insights','mountComposer']],
  ['#sessions',['insights-ui','insights','mountRecords']],
  ['#chats',['insights-ui','insights','mountRecords']],
  ['#outputs',['insights-ui','insights','mountOutputs']],
  ['#assistants',['assistants-ui','assistants','mountAssistants']],
  ['#tools',['tools-ui','tools','mountTools']],
  ['#files',['files','files','mountFiles']],
  ['#squads',['showcase/squads','squads','mountSquad']],
  ['#staff',['staff-ui','staff','mountStaff']],
  ['#numbers',['provider-ui','provider','mountNumbers']],
  ['#keys',['provider-ui','provider','mountKeys']],
  ['#suites',['suites','suites','mountSuites']],
  ['#boards',['boards-ui','boards','mountBoards']],
  ['#cases',['cases-ui','cases','mountCases']],
  ['#organization',['members-ui','members','mountMembers']],
  ['#members',['members-ui','members','mountMembers']],
  ['#issues',['monitors-ui','monitors','mountMonitors']],
  ['#monitors',['monitors-ui','monitors','mountMonitors']],
  ['#notifiers',['monitors-ui','monitors','mountMonitors']],
  ['#calls',['activity-ui','activity','mountActivity']],
  ['#integrations',['activity-ui','activity','mountActivity']],
  ['#metrics',['metrics-ui','metrics','mountMetrics']],
  ['#connections',['connections-ui','connections','mountConnections']],
  ['#privacy',['privacy-ui','privacy','mountPrivacy']]
])
const styles=new Map()
async function loadView(tab){
  const [module,style,handler]=views.get(tab)
  if(!styles.has(style)){
    const link=document.createElement('link')
    link.rel='stylesheet'
    link.href='/'+style+'.css'
    styles.set(style,new Promise((resolve,reject)=>{
      link.onload=resolve
      link.onerror=()=>{link.remove();styles.delete(style);reject(Error('Style unavailable'))}
    }))
    document.head.append(link)
  }
  const [exports]=await Promise.all([import('/'+module+'.mjs'),styles.get(style)])
  return exports[handler]
}
const get = id => document.getElementById(id)
let token, cleanup, generation = 0, expiry, session
const languageKey = 'yardline-studio-language'
let locale = 'en'
try { locale = studioLocale(localStorage.getItem(languageKey)) } catch { /* Storage can be disabled. */ }
let t = studioTranslator(locale)
function clearView() {
  generation++
  cleanup?.()
  cleanup = null
  get('view').replaceChildren()
}
let launched=false
function lock() {
  if(launched && token){
    void fetch('/local-lock',{method:'POST',headers:{Authorization:'Bearer '+token},keepalive:true,redirect:'error'}).catch(()=>{})
    launched=false
  }
  token = null
  session = null
  clearTimeout(expiry)
  clearView()
  get('workspace').hidden = true
  get('org-name').textContent=''
  get('role').textContent=''
  for(const id of ['studio','talk'])get(id).removeAttribute('href')
  get('unlock').hidden = false
  get('access').focus()
}
async function api(path,body) {
  if (!token) throw Error('locked')
  const credential=token
  const headers = {Authorization:'Bearer '+credential}
  if (body) headers['Content-Type']='application/json'
  const response = await fetch(path,{method:body?'POST':'GET',headers,body:JSON.stringify(body),redirect:'error',cache:'no-store'})
  const data = await response.json()
  if (token!==credential) throw Error('locked')
  if (response.status===401) lock()
  if (!response.ok) throw Error(data.error)
  return data
}
async function render() {
  clearView()
  get('rail-toggle').setAttribute('aria-expanded','false')
  if (!token) return
  const version=generation
  const mount=document.createElement('div')
  get('view').append(mount)
  if (!session) return
  const links=[...document.querySelectorAll('#rail a[href^="#"]')]
  const tab=links.some(link=>!link.hidden && link.hash===location.hash)?location.hash:'#assistants'
  const localizedView=['#assistants','#calls','#integrations','#voices'].includes(tab)
  if (locale==='vi' && !localizedView) mount.lang='en'
  document.title = links.find(link=>link.hash===tab).title + ' · Yardline'
  for (const link of links) {
    if (link.hash===tab) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
  const loading=document.createElement('p')
  loading.setAttribute('role','status')
  loading.className='view-loading'
  loading.textContent=t('Loading…')
  mount.before(loading)
  const scopedApi=(path,body)=>{
    if(version!==generation)throw Error('View closed')
    return api(path,body)
  }
  try {
    const screen=await loadView(tab)
    if(version!==generation)return
    if (tab==='#squads') {
      mount.id='squads'
      const data=await api('/squad')
      if (version!==generation) return
      screen(mount,data,{save:session.role==='viewer'?undefined:body=>scopedApi('/squad',body),
        refresh:()=>scopedApi('/squad'),tryRoute:text=>scopedApi('/route',{text})})
    } else {
      const current=tab.slice(1)
      const dispose=await screen(mount,scopedApi,{...session,activityTab:current,memberTab:current,monitorTab:current,locale})
      if (generation===version) cleanup=dispose
      else dispose?.()
    }
    if (generation===version && locale==='vi') {
      const heading=mount.querySelector('h1')
      if (heading && !localizedView) {
        const text = studioRoutesVi[tab]
        for (const child of heading.childNodes) if (child.nodeType===Node.TEXT_NODE) child.remove()
        heading.append(text)
        heading.lang='vi'
      }
    }
  } catch {
    if(version!==generation)return
    mount.className='note'
    mount.lang=locale
    mount.textContent=t('Unable to open this view. Check your connection and unlock the workspace again.')
  } finally { loading.remove() }
}
async function login(value) {
  get('error').textContent=''
  get('access').value=''
  get('file').value=''
  token=value.trim()
  try {
    const intended=views.has(location.hash)?location.hash:'#assistants'
    void loadView(intended).catch(()=>{})
    session=await api('/session')
    const root=session.memberId==='root'
    get('org-name').textContent=session.organizationName
    get('role').textContent=t(session.role)
    for(const link of document.querySelectorAll('#rail a[href^="#"]')){
      link.hidden=(!root && ['#numbers','#keys','#integrations'].includes(link.hash))
        ||(!['admin','owner'].includes(session.role) && ['#members','#staff'].includes(link.hash))
        ||(session.role==='viewer' && ['#suites','#composer'].includes(link.hash))
    }
    for (const [id,url] of [['talk',root&&session.handset],['studio',root&&session.studio]]) {
      get(id).hidden=!url
      if(url)get(id).href=url+(id==='studio'?'assistants':'')
    }
    get('unlock').hidden=true
    get('nav-query').value=''
    filterRail()
    get('workspace').hidden=false
    clearTimeout(expiry)
    expiry=setTimeout(lock,15*60*1000)
    await render()
  } catch {
    lock()
    get('error').textContent=t('Unable to unlock. Check the studio token and try again.')
  }
}
get('rail-toggle').onclick=event=>{
  const button=event.currentTarget
  button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'))
}
get('lock').onclick=lock
get('login').onclick=()=>login(get('access').value)
get('access').onkeydown=e=>{if(e.key==='Enter')login(get('access').value)}
get('file').onchange=async e=>{
  const file=e.target.files[0]
  if(file && file.size<=256) await login(await file.text())
  else get('error').textContent=t('Select the small token file created by this studio.')
}
window.addEventListener('hashchange',render)
window.addEventListener('pagehide',lock)

const query=get('nav-query')
const links=[...document.querySelectorAll('#rail-nav a')]
const words=[...document.querySelectorAll('#unlock h1,#unlock p:not(#error),#unlock label,#login,#rail-nav small,#rail-nav a,#rail-toggle,#lock')]
  .map(element=>({element,text:[...element.childNodes].find(child=>child.nodeType===Node.TEXT_NODE && child.textContent.trim())}))
  .filter(({text})=>text)
  .map(({element,text})=>({element,text,english:text.textContent.trim()}))
const languageSelectors=[...document.querySelectorAll('.studio-language')]

function applyLanguage() {
  t=studioTranslator(locale)
  document.documentElement.lang=locale
  document.title=t('Yardline · Management')
  for(const {element,text,english} of words){
    const translated=locale==='vi' && element.hash && studioRoutesVi[element.hash]
    text.textContent=translated || t(english)
  }
  for(const link of links)link.title=link.textContent.trim()
  for(const select of languageSelectors){
    select.value=locale
    select.setAttribute('aria-label',t('Display language'))
  }
  get('rail-nav').setAttribute('aria-label',t('Manage'))
  query.setAttribute('aria-label',t('Search navigation'))
  query.placeholder=t('Search')
  get('role').textContent=session ? t(session.role) : ''
  collapse(get('workspace').classList.contains('compact'))
  filterRail()
}
for(const link of links){
  link.addEventListener('click',()=>{get('rail-toggle').setAttribute('aria-expanded','false')})
}
for(const select of languageSelectors)select.onchange=()=>{
  if(get('view').querySelector('[data-unsaved="true"]') && !window.confirm(t('Switching language will discard this unsaved assistant draft. Continue?'))){
    select.value=locale
    return
  }
  locale=studioLocale(select.value)
  try { localStorage.setItem(languageKey,locale) } catch { /* The current page can still switch. */ }
  get('error').textContent=''
  applyLanguage()
  if(session)void render()
}
const searchable=value=>value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d')
function filterRail(){
  const search=searchable(query.value.trim())
  for(const link of links)link.classList.toggle('filtered',!searchable(link.title).includes(search))
}
query.oninput=filterRail
query.onkeydown=e=>{
  if(e.key==='Escape'){query.value='';filterRail()}
  if(e.key==='Enter')links.find(a=>!a.hidden&&!a.classList.contains('filtered'))?.click()
}
function collapse(value){
  get('workspace').classList.toggle('compact',value)
  const label=t(value?'Expand sidebar':'Collapse sidebar')
  get('collapse').setAttribute('aria-label',label)
  get('collapse').title=label
}
get('collapse').onclick=()=>collapse(!get('workspace').classList.contains('compact'))
applyLanguage()
document.addEventListener('keydown',event=>{
  if(!token || !(event.ctrlKey||event.metaKey)||event.key.toLowerCase()!=='k'||document.querySelector('dialog[open]'))return
  event.preventDefault()
  collapse(false)
  get('rail-toggle').setAttribute('aria-expanded','true')
  query.focus()
})

async function openLocalStudio(){
  const match=/^#open=([a-zA-Z0-9_-]{43})$/.exec(location.hash)
  if(!match)return
  history.replaceState(null,'','#assistants')
  try{
    const response=await fetch('/local-session',{method:'POST',headers:{Authorization:'Bearer '+match[1]},cache:'no-store',redirect:'error'})
    if(!response.ok)throw Error('expired')
    const {key}=await response.json()
    launched=true
    await login(key)
  }catch{lock()}
}
void openLocalStudio()
