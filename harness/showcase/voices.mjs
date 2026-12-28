const audio = new Audio()
const notice = document.querySelector('.voice-note')
let current
function reset() {
  audio.pause()
  if (current) {
    current.querySelector('.disc').textContent = '▶'
    current.setAttribute('aria-label','Play '+current.dataset.voice)
  }
  current = null
}
audio.onended = reset
for (const button of document.querySelectorAll('.sample')) {
  button.onclick = async () => {
    const stop = button === current
    reset()
    notice.textContent = ''
    if (stop) return
    current = button
    const name = button.dataset.voice
    audio.src = '/voice-'+name.toLowerCase()+'.m4a'
    button.querySelector('.disc').textContent = 'Ⅱ'
    button.setAttribute('aria-label','Pause '+name)
    try { await audio.play() } catch (e) {
      if (current===button && e.name!=='AbortError') {
        reset()
        notice.textContent = 'Unable to play this voice.'
      }
    }
  }
}
const filter = document.getElementById('filter-voices')
if (filter) filter.oninput = () => {
  reset()
  const cards = [...document.querySelectorAll('[data-name]')]
  for (const card of cards) card.hidden = !card.dataset.name.toLowerCase().includes(filter.value.trim().toLowerCase())
  document.querySelector('.no-voice').hidden = cards.some(card=>!card.hidden)
}
const select = document.getElementById('voice-select')
if (select) {
  const get = id => document.getElementById(id)
  const catalog=JSON.parse(get('vi-catalog').textContent)
  const industry=get('vi-industry'),question=get('vi-question')
  industry.replaceChildren(...catalog.map(({name})=>new Option(name)))
  function refreshQuestions(){
    reset()
    get('vi-reply').textContent=''
    const entries=catalog[industry.selectedIndex].entries
    question.replaceChildren(...entries.map(({question})=>new Option(question)))
  }
  industry.onchange=refreshQuestions
  question.onchange=()=>{reset();get('vi-reply').textContent=''}
  get('vi-play').onclick=async()=>{
    reset()
    const {answer,clip}=catalog[industry.selectedIndex].entries[question.selectedIndex]
    get('vi-reply').textContent=answer
    audio.src=clip
    try{await audio.play()}catch(error){if(error.name!=='AbortError')notice.textContent='Unable to play this response.'}
  }
  refreshQuestions()
  const profiles = [
    {name:'Dispatch assistant',voice:'Savannah'},
    {name:'East dispatch',voice:'Jameson'},
    {name:'West dispatch',voice:'Cathy'}
  ]
  let active = 0
  const key = 'yardline.drafts'
  const status = get('profile-status')
  const valid = voice => [...select.options].some(option=>option.value===voice)
  try {
    const saved = JSON.parse(sessionStorage.getItem(key))
    if (Array.isArray(saved) && saved.length && saved.every(p=>typeof p.name==='string' && p.name.length<=42 && valid(p.voice))) {
      profiles.splice(0,profiles.length,...saved)
    }
  } catch { status.textContent = 'Drafts are only available on this page.' }

  function renderProfiles() {
    const container = get('profiles')
    const query = get('find-assistant').value.trim().toLowerCase()
    container.replaceChildren()
    profiles.forEach(({name,voice},index)=>{
      if (!name.toLowerCase().includes(query)) return
      const button = document.createElement('button')
      button.className = 'assistant-name'
      button.textContent = name
      const detail = document.createElement('small')
      const providers = document.createElement('span')
      providers.textContent = ' · Cartesia · OpenAI'
      detail.append(voice==='vi'?'Tiếng Việt':voice,providers)
      button.append(detail)
      button.setAttribute('aria-pressed',String(index===active))
      button.onclick = () => choose(index)
      container.append(button)
    })
    if (!container.childElementCount) container.textContent = 'No matching assistants.'
  }
  function choose(index) {
    active = index
    get('assistant-title').textContent = profiles[index].name
    get('profile-key').textContent = 'yardline-'+String(index+1).padStart(3,'0')+' · Sample'
    select.value = profiles[index].voice
    select.onchange()
    renderProfiles()
  }
  function save() {
    profiles[active].voice = select.value
    try {
      sessionStorage.setItem(key,JSON.stringify(profiles))
      status.textContent = 'Saved in this tab.'
    } catch { status.textContent = 'Storage unavailable. Kept on this page.' }
    renderProfiles()
  }
  get('find-assistant').oninput = renderProfiles
  get('save-profile').onclick = save
  get('fold-model').onclick = event => {
    const content = get('model-content')
    content.hidden = !content.hidden
    event.currentTarget.setAttribute('aria-expanded',String(!content.hidden))
  }
  const dialog = get('assistant-dialog')
  const name = get('draft-name')
  function openDialog(create) {
    get('dialog-title').textContent = create ? 'Create Assistant' : 'Voice preset'
    get('draft-output').hidden = create
    get('draft-entry').hidden = !create
    get('copy-config').textContent = 'Copy JSON'
    get('config-text').textContent = JSON.stringify({...profiles[active],voice:select.value,provider:'Cartesia',model:'Sonic 3.6'},null,2)
    name.value = ''
    dialog.showModal()
  }
  get('new-assistant').onclick = () => openDialog(true)
  get('config').onclick = () => openDialog(false)
  get('close-dialog').onclick = () => dialog.close()
  get('copy-config').onclick = async () => {
    try {
      await navigator.clipboard.writeText(get('config-text').textContent)
      get('copy-config').textContent = 'Copied'
    } catch { get('copy-config').textContent = 'Select the JSON to copy it manually' }
  }
  name.oninput = () => name.setCustomValidity('')
  name.onkeydown = event => { if (event.key==='Enter') get('create-profile').click() }
  get('create-profile').onclick = () => {
    const title = name.value.trim()
    if (!title || profiles.some(p=>p.name.toLowerCase()===title.toLowerCase())) {
      name.setCustomValidity('Enter a unique sample name.')
      name.reportValidity()
      return
    }
    profiles.push({name:title,voice:select.value})
    get('find-assistant').value = ''
    choose(profiles.length-1)
    save()
    dialog.close()
    activate('1')
  }
  const activate = id => {
    get('section-name').textContent = document.querySelector('[data-tab="'+id+'"]').textContent
    reset()
    for(const tab of document.querySelectorAll('[data-tab]')) tab.setAttribute('aria-pressed',String(tab.dataset.tab===id))
    for(const pane of document.querySelectorAll('[data-pane]')) pane.hidden = pane.dataset.pane!==id
  }
  for (const tab of document.querySelectorAll('[data-tab]')) tab.onclick = () => activate(tab.dataset.tab)
  const requested = new URLSearchParams(location.hash.slice(1)).get('voice')
  if (valid(requested)) activate('1')
  select.onchange = () => {
    reset()
    status.textContent = profiles[active].voice===select.value ? '' : 'Unsaved voice selection'
    const voice = select.value
    get('vi-test').hidden=voice!=='vi'
    document.getElementById('active-voice').textContent = select.selectedOptions[0].textContent
    const preview = document.getElementById('preview-voice')
    preview.dataset.voice = voice
    preview.setAttribute('aria-label','Play '+voice)
    const link = document.querySelector('.speak-link')
    if(!link.dataset.original)link.dataset.original=link.href
    link.href=link.dataset.original
    link.onclick=null
    if(link.dataset.live==='true') link.hash='voice='+voice
    if(voice==='vi'){
      link.onclick=e=>{e.preventDefault();activate('1');industry.focus()}
      link.href='#vi-test'
      link.textContent='Try a question'
    }else link.textContent=link.dataset.live==='true'?'Talk to assistant':'Guided call'
    history.replaceState(null,'','#voice='+voice)
  }
  choose(0)
  if (valid(requested)) {
    select.value = requested
    select.onchange()
  }
}
