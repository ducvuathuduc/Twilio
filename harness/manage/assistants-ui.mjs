import { catalog } from './catalog.mjs'

const labels = {name: 'Assistant name', greeting: 'Greeting', fallback: 'Fallback reply'}
const limits = {name: 60, greeting: 240, fallback: 240, question: 160, answer: 350, count: 60}
const svg = {
  assistant: 'M15 8a3 3 0 1 0-6 0 3 3 0 0 0 6 0ZM5 21v-2a7 7 0 0 1 14 0v2',
  add: 'M12 5v14M5 12h14',
  chevron: 'm10 7 5 5-5 5',
  voice:'M4 10v4m4-9v14m4-17v20m4-17v14m4-9v4',
  call: 'M5 3h4l2 5-3 2q2 5 6 6l2-3 5 2v4q0 3-5 2Q3 17 3 6q0-3 2-3z',
  message: 'M4 4h16v12h-9l-6 4v-4H4zM7 8h10M7 12h6',
  knowledge: 'M4 5h7v15H4zm7 0h9v15h-9m3-11h3m-3 4h3',
  upload: 'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
  close: 'm6 6 12 12m0-12L6 18'
}

const icon = (name) => '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="' + svg[name] + '"/></svg>'
const button = (name, content, className = 'as-button') => '<button type="button" data-as="' + name + '" class="' + className + '">' + content + '</button>'
const cloneEntries = (entries) => entries.map(({question, answer}) => ({question, answer}))
const industries = {
  retail: 'Retail',
  logistics: 'Logistics',
  hotel: 'Hospitality',
  bike: 'Bicycle repair',
  automotive: 'Automotive',
  telecom: 'Telecommunications',
  education: 'Education',
  'home-services': 'Home services',
  restaurant: 'Restaurants',
  'electronics-repair': 'Electronics repair',
  hvac: 'Heating & cooling'
}
const languages = {
  en: {
    label: 'English', locale: 'en-US', suffix: 'sample assistant',
    greeting: 'Hi, I’m the AI assistant for this sample business. How can I help?',
    fallback: 'I don’t have that information. Please check with the service team.'
  },
  vi: {
    label: 'Tiếng Việt', locale: 'vi-VN', suffix: 'trợ lý mẫu',
    greeting: 'Xin chào, mình là trợ lý AI của doanh nghiệp mẫu này. Bạn cần hỗ trợ gì ạ?',
    fallback: 'Mình chưa có thông tin đó. Bạn liên hệ bộ phận hỗ trợ để được giải đáp nhé.'
  },
  es: {
    label: 'Español', locale: 'es-US', suffix: 'asistente de ejemplo',
    greeting: 'Hola, soy el asistente de IA de este negocio de ejemplo. ¿En qué puedo ayudarte?',
    fallback: 'No tengo esa información. Consulta con el equipo de atención.'
  }
}

function importEntries(text) {
  const parsed = JSON.parse(text)
  const entries = Array.isArray(parsed) ? parsed : parsed?.entries
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > limits.count) throw Error('entries')
  return entries.map((entry) => {
    if (!entry || typeof entry.question !== 'string' || typeof entry.answer !== 'string') throw Error('entry')
    const question = entry.question.trim()
    const answer = entry.answer.trim()
    if (!question || question.length > limits.question || !answer || answer.length > limits.answer) throw Error('entry')
    return {question, answer}
  })
}

export async function mountAssistants(root, api, session) {
  let state = await api('/assistants')
  const readOnly=session.role==='viewer'
  let current
  let busy = false
  let disposed = false
  const drafts = new Map()
  const callSettings = new Map(Object.entries(state.settings??{}))
  root.classList.add('as-ui')
  root.innerHTML = `
    <div class="as-layout">
      <aside class="as-list" aria-label="Assistants">
        <div class="as-list-head"><h1>Assistants</h1>${button('create', 'Create Assistant ' + icon('add'), 'as-button as-primary')}</div>
        <button type="button" class="as-picker-toggle" aria-expanded="false" aria-controls="as-picker">Choose assistant</button>
        <div id="as-picker" class="as-picker">
        <label class="as-search"><span>Search assistants</span><input type="search" data-as="search" placeholder="Search by name"></label>
        <div class="as-items" data-as="items"></div>
        <p class="as-empty" data-as="empty"></p>
        </div>
      </aside>
      <section class="as-editor" aria-label="Assistant editor">
        <header class="as-editor-head">
          <div class="as-avatar">${icon('assistant')}</div>
          <div><h2 data-as="name-display"></h2><p data-as="revision"></p></div>
          <div class="as-editor-actions">
            <button type="button" data-as="call" class="as-button" hidden>${icon('call')} Talk to assistant</button>
            ${button('save', 'Save assistant', 'as-button as-primary')}
          </div>
        </header>
        <nav class="as-sections" aria-label="Assistant sections">
          <button data-section="name" aria-current="true">${icon('assistant')} General</button>
          <button data-section="voice">${icon('voice')} Voice</button>
          <button data-section="entries">${icon('knowledge')} Knowledge</button>
          <button data-section="ask-question">${icon('message')} Test</button>
          <button data-section="history-controls">${icon('restore')} History</button>
          <a class="as-compliance" href="#privacy" hidden>${icon('knowledge')} Compliance</a>
        </nav>
        <div class="as-main">
          <section class="as-panel">
            <div class="as-panel-head"><h3>Call settings</h3></div>
            <div class="as-panel-body as-fields">
              <label>${labels.name}<input data-as="name" maxlength="${limits.name}" required autocomplete="off"></label>
              <label>Service case industry<select data-as="call-industry"></select>
                <small>Used to categorize any requests saved during this private call.</small></label>
              <label class="as-wide">${labels.greeting}<textarea data-as="greeting" maxlength="${limits.greeting}" rows="2" required></textarea></label>
              <label class="as-wide">${labels.fallback}<textarea data-as="fallback" maxlength="${limits.fallback}" rows="2" required></textarea></label>
            </div>
          </section>
          <section class="as-panel">
            <div class="as-panel-head"><div><h3>${icon('voice')} Voice</h3><p>Configure the voice and language for the private handset.</p></div></div>
            <div class="as-panel-body as-fields">
              <label>English voice<select data-as="voice"></select></label>
              <label>Private call language<select data-as="call-language">
                <option value="en-US">English</option>
                <option value="vi-VN">Tiếng Việt</option>
                <option value="es-US">Español</option>
              </select><small>Choose the language used by the saved greeting and replies.</small></label>
            </div>
          </section>
          <section class="as-panel">
            <div class="as-panel-head as-knowledge-head">
              <div><h3>${icon('knowledge')} Knowledge</h3><p>Use public business information or sample data.</p></div>
              ${button('import', icon('upload') + ' Import JSON')}
              <input data-as="file" type="file" accept="application/json,.json" hidden>
            </div>
            <div class="as-panel-body">
              <div data-as="entries" class="as-entries"></div>
              <div class="as-entry-actions">${button('add-entry', icon('add') + ' Add question')}<small data-as="count"></small></div>
            </div>
          </section>
          <div class="as-secondary">
            <section class="as-panel">
              <div class="as-panel-head"><h3>${icon('message')} Test a saved assistant</h3></div>
              <div class="as-panel-body">
                <label>Question<input data-as="ask-question" maxlength="${limits.question}" autocomplete="off" placeholder="What are your opening hours?"></label>
                ${button('ask', 'Ask')}
                <div class="as-answer" data-as="answer" role="status" hidden></div>
              </div>
            </section>
            <section class="as-panel">
              <div class="as-panel-head"><h3>Version history</h3></div>
              <div class="as-panel-body" data-as="history-controls">
                <label>Restore version<select data-as="history"></select></label>
                ${button('restore', 'Restore')}
                <p data-as="history-empty" class="as-hint">Previous versions appear after a saved change.</p>
              </div>
            </section>
          </div>
          <p class="as-status" data-as="status" role="status"></p>
        </div>
      </section>
    </div>`

  if(state.unavailable){
    const notice=document.createElement('p')
    notice.className='as-hint'
    notice.textContent=state.unavailable+' profiles hidden pending configuration review.'
    root.querySelector('.as-list').append(notice)
  }
  const find = (key) => root.querySelector('[data-as="' + key + '"]')
  const privacyLink=root.ownerDocument.querySelector('#rail a[href="#privacy"]:not([hidden])')
  root.querySelector('.as-compliance').hidden=!privacyLink
  const picker=root.querySelector('.as-picker-toggle')
  picker.onclick=()=>{
    const open=picker.getAttribute('aria-expanded')!=='true'
    picker.setAttribute('aria-expanded',String(open))
    if(open)find('search').focus()
  }
  const sections=root.querySelectorAll('[data-section]')
  for(const tab of sections){
    const target=find(tab.dataset.section)
    if(readOnly && target.closest('.as-secondary'))tab.hidden=true
    tab.onclick=()=>{
      for(const other of sections)other.removeAttribute('aria-current')
      tab.setAttribute('aria-current','true')
      target.closest('section').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
      const field=target.matches('input,select')?target:target.querySelector('input,select')
      field?.focus({preventScroll:true})
    }
  }
  const dialog=document.createElement('dialog')
  dialog.className='launch-card'
  dialog.innerHTML='<h2>Start a private call</h2><p>Enter this code on the handset. This link works once and expires in 90 seconds.</p><strong></strong><a class="as-button as-primary" target="_blank" rel="noopener">Open handset ↗</a><button type="button">Close</button>'
  root.append(dialog)
  const templateDialog = document.createElement('dialog')
  templateDialog.className = 'as-template-dialog'
  templateDialog.setAttribute('aria-labelledby', 'as-template-title')
  templateDialog.innerHTML = `
    <header><h2 id="as-template-title">New assistant</h2>
      <button type="button" class="as-button" data-as="cancel-template" aria-label="Close">${icon('close')}</button></header>
    <p>Choose a starting point. Review the sample policies before saving.</p>
    <div class="as-template-fields">
      <label>Industry<select data-as="template-industry" autofocus></select></label>
      <label>Language<select data-as="template-language"></select></label>
    </div>
    <p data-as="template-info" class="as-hint" role="status"></p>
    <footer>${button('blank', 'Start blank')}${button('use-template', 'Use template', 'as-button as-primary')}</footer>`
  root.append(templateDialog)
  let expires
  const clearGrant=()=>{
    clearTimeout(expires)
    dialog.querySelector('strong').textContent=''
    dialog.querySelector('a').removeAttribute('href')
  }
  dialog.onclose=clearGrant
  dialog.querySelector('button').onclick=()=>dialog.close()
  find('call').onclick=async()=>{
    const item=selectedItem()
    if(!item||readOnly||busy||dialog.open)return
    find('call').disabled=true
    try {
      const launch=await api('/launch',{
        id:item.id, revision:item.revision, locale:find('call-language').value, industry:find('call-industry').value
      })
      if(disposed||selectedItem()!==item)return
      const url=new URL(session.handset)
      url.hash=new URLSearchParams({launch:launch.grant}).toString()
      dialog.querySelector('a').href=url.href
      dialog.querySelector('strong').textContent=launch.challenge
      expires=setTimeout(()=>dialog.close(),Math.max(0,Date.parse(launch.expiresAt)-Date.now()))
      dialog.showModal()
    } catch {if(!disposed)status('Could not prepare a call. Reload the saved assistant.',true)}
    finally {if(!disposed)update()}
  }
  const status = (message, error = false) => {
    find('status').textContent = message
    find('status').classList.toggle('as-error', error)
  }
  const setAnswer = (display, content = '') => {
    const result = find('answer')
    result.textContent = content
    result.hidden = !display
  }
  const key = (id) => id ?? ''
  const selectedItem = () => state.items.find((item) => item.id === current?.id)
  const blankEntry = () => ({question: '', answer: ''})
  const empty = () => ({name: '', voice: state.voices[0] ?? '', greeting: '', fallback: '', entries: [blankEntry()], revision: 0})
  const isEditedDraft = (item) => item && (item.name.trim() || item.greeting.trim() ||
    item.fallback.trim() || item.voice !== empty().voice || item.entries.length > 1 ||
    item.entries.some(({ question, answer }) => question.trim() || answer.trim()))
  const payload = (item) => ({
    ...(item.id ? {id: item.id} : {}),
    revision: item.revision,
    name: item.name.trim(),
    voice: item.voice,
    greeting: item.greeting.trim(),
    fallback: item.fallback.trim(),
    entries: item.entries.map(({question, answer}) => ({question: question.trim(), answer: answer.trim()}))
  })
  const changed = () => {
    const saved = selectedItem()
    const defaults={locale:'en-US',industry:'general'}
    const prefsChanged=saved && JSON.stringify(state.settings?.[saved.id]??defaults)!==JSON.stringify(callSettings.get(saved.id)??defaults)
    return prefsChanged || !saved || JSON.stringify(payload(saved)) !== JSON.stringify(payload(current))
  }

  function renderList() {
    const search = find('search').value.trim().toLowerCase()
    const items = state.items.filter(({name}) => name.toLowerCase().includes(search))
    find('items').replaceChildren(...items.map((item) => {
      const row = document.createElement('button')
      row.type = 'button'
      row.className = 'as-item'
      row.setAttribute('aria-pressed', String(current.id === item.id))
      row.disabled = busy
      row.innerHTML = '<span class="as-item-icon">' + icon('assistant') + '</span><span><strong></strong><small></small></span>' + icon('chevron')
      row.querySelector('strong').textContent = item.name
      row.querySelector('small').textContent = item.voice + ' · v' + item.revision
      row.onclick = () => {
        choose(item.id)
        if(matchMedia('(max-width:710px)').matches){
          picker.setAttribute('aria-expanded','false')
          const heading=find('name-display')
          heading.tabIndex=-1
          heading.focus({preventScroll:true})
        }
      }
      return row
    }))
    find('empty').hidden = items.length > 0
    find('empty').textContent = search ? 'No assistants found.' : 'Create an assistant to add business knowledge.'
  }

  function renderEntries() {
    const list = find('entries')
    list.replaceChildren(...current.entries.map((entry, index) => {
      const row = document.createElement('section')
      row.className = 'as-entry'
      row.innerHTML = `<div class="as-entry-head"><h4>Question ${index + 1}</h4>${button('remove', icon('close'), 'as-button as-remove')}</div>
        <label>Question<input maxlength="${limits.question}" autocomplete="off" required></label>
        <label>Answer<textarea maxlength="${limits.answer}" rows="2" required></textarea></label>`
      const question = row.querySelector('input')
      const answer = row.querySelector('textarea')
      question.value = entry.question
      answer.value = entry.answer
      question.oninput = () => { entry.question = question.value; update() }
      answer.oninput = () => { entry.answer = answer.value; update() }
      const remove = row.querySelector('button')
      remove.setAttribute('aria-label', 'Remove question ' + (index + 1))
      remove.onclick = () => {
        current.entries.splice(index, 1)
        renderEntries()
        update()
        const inputs = list.querySelectorAll('input')
        inputs[Math.min(index, inputs.length - 1)]?.focus()
      }
      return row
    }))
    find('count').textContent = current.entries.length + ' of ' + limits.count
  }

  function update() {
    const saved = selectedItem()
    const dirty = changed()
    const canTest = Boolean(saved)
    find('name-display').textContent = current.name.trim() || 'New assistant'
    picker.textContent = current.name.trim() || 'Choose assistant'
    find('revision').textContent = saved ? 'Version ' + saved.revision + (dirty ? ' · Unsaved changes' : '') : 'Draft'
    find('save').disabled = busy || !dirty
    for (const field of ['name', 'voice', 'call-language', 'call-industry', 'greeting', 'fallback', 'import', 'create']) find(field).disabled = busy
    for (const field of ['call-language', 'call-industry']) find(field).closest('label').hidden = !session?.handset || readOnly
    find('add-entry').disabled = busy || current.entries.length >= limits.count
    for (const control of find('entries').querySelectorAll('input, textarea, button')) {
      control.disabled = busy || (control.tagName === 'BUTTON' && current.entries.length === 1)
    }
    find('ask').disabled = busy || !canTest
    find('ask-question').disabled = busy || !canTest
    find('restore').disabled = busy || !find('history').value
    find('history').disabled = busy || !find('history').value
    find('call').hidden = !canTest || !session?.handset || readOnly
    find('call').disabled=busy||dirty
    if(readOnly) {
      for(const key of ['create','import','save','add-entry'])find(key).hidden=true
      root.querySelector('.as-secondary').hidden=true
      for(const el of root.querySelectorAll('.as-main input,.as-main textarea,.as-main select,.as-main button')) el.disabled=true
      find('revision').textContent=saved?'Version '+saved.revision+' · Read only':'No saved assistants'
      if(!saved) root.querySelector('.as-main').hidden=true
    }
  }

  function choose(id) {
    const saved = state.items.find((item) => item.id === id)
    if (current && (current.id ? changed() : isEditedDraft(current))) drafts.set(key(current.id), current)
    else if (current) drafts.delete(key(current.id))
    current = drafts.get(key(id)) ?? (saved ? {...saved, entries: cloneEntries(saved.entries)} : empty())
    for (const field of ['name', 'voice', 'greeting', 'fallback']) find(field).value = current[field]
    find('call-language').value = callSettings.get(key(id))?.locale ?? 'en-US'
    find('call-industry').value = callSettings.get(key(id))?.industry ?? 'general'
    find('ask-question').value = ''
    setAnswer(false)
    const history = saved?.history.filter((revision) => revision !== saved.revision).toSorted((a, b) => b - a) ?? []
    find('history').replaceChildren(...history.map((revision) => new Option('Version ' + revision, String(revision))))
    find('history-empty').hidden = history.length > 0
    status('')
    renderList()
    renderEntries()
    update()
  }

  function validDraft() {
    const fields = ['name', 'voice', 'greeting', 'fallback'].map(find)
    const requiredInputs = [...fields, ...find('entries').querySelectorAll('input, textarea')]
    for (const input of requiredInputs) {
      input.value = input.value.trim()
      if (!input.reportValidity()) return false
    }
    return true
  }

  async function mutate(path, body, success) {
    if (busy) return
    busy = true
    update()
    renderList()
    status(path === '/restore' ? 'Restoring…' : 'Saving…')
    try {
      if(path==='/assistants' && callSettings.has(key(current.id)))body.settings=callSettings.get(key(current.id))
      const next = await api(path, body)
      if(path==='/restore'){
        callSettings.delete(next.selected)
        if(next.settings?.[next.selected])callSettings.set(next.selected,next.settings[next.selected])
      }
      if (disposed) return
      drafts.delete(key(current.id))
      const settings = callSettings.get(key(current.id))
      if (settings && current.id !== next.selected) {
        callSettings.delete(key(current.id))
        callSettings.set(key(next.selected), settings)
      }
      current = null
      state = next
      choose(next.selected)
      status(success)
    } catch (error) {
      if (!disposed) {
        status(/conflict|revision|stale/i.test(error.message) ?
          'This assistant changed since you opened it. Reopen the view, then apply your changes to the latest version.' :
          'Could not save this version. Check the fields and try again.', true)
      }
    } finally {
      if (!disposed) {
        busy = false
        renderList()
        update()
      }
    }
  }

  find('voice').required = true
  const industryOptions = () => Object.entries(industries).map(([id, name]) => new Option(name, id))
  find('call-industry').replaceChildren(new Option('General', 'general'), ...industryOptions())
  find('template-industry').replaceChildren(...industryOptions())
  find('template-language').replaceChildren(
    ...Object.entries(languages).map(([id, language]) => new Option(language.label, id))
  )
  find('voice').replaceChildren(...state.voices.map((voice) => new Option(voice, voice)))
  for (const field of ['name', 'voice', 'greeting', 'fallback']) {
    find(field).oninput = (event) => {
      current[field] = event.currentTarget.value
      update()
    }
  }
  find('search').oninput = renderList
  for (const field of ['call-language', 'call-industry']) find(field).onchange = () => {
    callSettings.set(key(current.id), {locale:find('call-language').value, industry:find('call-industry').value})
    update()
  }
  const selectedTemplate = () => catalog.find(({industry, language}) =>
    industry === find('template-industry').value && language === find('template-language').value)
  const syncTemplate = () => {
    const template = selectedTemplate()
    find('use-template').disabled = !template
    find('template-info').textContent = template
      ? `${template.entries.length} sample questions and answers`
      : 'No template available for this language.'
  }
  for (const field of ['template-industry', 'template-language']) find(field).onchange = syncTemplate
  find('cancel-template').onclick = () => templateDialog.close()
  find('create').onclick = () => {
    if ((current.id ? drafts.get('') : isEditedDraft(current))) {
      choose(undefined)
      status('Unsaved draft resumed.')
      find('name').focus()
      return
    }
    syncTemplate()
    templateDialog.showModal()
  }
  find('blank').onclick = () => {
    callSettings.delete('')
    templateDialog.close()
    choose(undefined)
    find('name').focus()
  }
  find('use-template').onclick = () => {
    const template = selectedTemplate()
    if (!template) return
    const {locale, suffix, greeting, fallback} = languages[template.language]
    if (current.id && changed()) drafts.set(current.id, current)
    drafts.set('', {
      ...empty(), name: industries[template.industry] + ' · ' + suffix,
      greeting, fallback, entries:cloneEntries(template.entries)
    })
    callSettings.set('', {locale, industry:template.industry})
    current = null
    templateDialog.close()
    choose(undefined)
    find('name').focus()
  }
  find('add-entry').onclick = () => {
    current.entries.push(blankEntry())
    renderEntries()
    update()
    find('entries').lastElementChild.querySelector('input').focus()
  }
  find('import').onclick = () => find('file').click()
  find('file').onchange = async (event) => {
    const file = event.currentTarget.files[0]
    event.currentTarget.value = ''
    if (!file) return
    const draft = current
    try {
      if (file.size > 200_000) throw Error('size')
      const imported = importEntries(await file.text())
      if (disposed || busy || draft !== current) return
      const existing = current.entries.filter((entry) => entry.question.trim() || entry.answer.trim())
      if (existing.length + imported.length > limits.count) {
        status('An assistant can have up to 60 questions. Remove some before importing.', true)
        return
      }
      current.entries = existing.concat(imported)
      renderEntries()
      update()
      status('Added ' + imported.length + (imported.length === 1 ? ' question.' : ' questions.'))
    } catch {
      if (!disposed && draft === current) status('Import a JSON array of question and answer pairs. Questions can have up to 160 characters and answers up to 350.', true)
    }
  }
  find('save').onclick = () => {
    if (validDraft()) mutate('/assistants', payload(current), 'Assistant saved.')
  }
  find('restore').onclick = () => {
    mutate('/restore', {id: current.id, revision: current.revision, target: Number(find('history').value)}, 'Version restored and saved.')
  }
  find('ask').onclick = async () => {
    const input = find('ask-question')
    const question = input.value.trim()
    if (!question) {
      input.focus()
      setAnswer(true, 'Enter a question.')
      return
    }
    const draft = current
    busy = true
    update()
    renderList()
    setAnswer(true, 'Checking saved knowledge…')
    try {
      const response = await api('/ask', {id: current.id, question})
      if (disposed || current !== draft) return
      setAnswer(true, response.answer)
      const source = document.createElement('small')
      source.textContent = response.matched && response.question ? 'Matched question: ' + response.question : 'Fallback reply'
      find('answer').append(source)
    } catch {
      if (!disposed) setAnswer(true, 'Could not test this assistant. Try again.')
    } finally {
      if (!disposed) {
        busy = false
        renderList()
        update()
      }
    }
  }
  find('ask-question').onkeydown = (event) => {
    if (event.key === 'Enter') find('ask').click()
  }

  choose(state.items[0]?.id)
  return () => {
    disposed = true
    clearGrant()
    dialog.close()
    templateDialog.close()
    drafts.clear()
    callSettings.clear()
  }
}
