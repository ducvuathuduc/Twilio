const roles = {
  intake: {
    category: 'Entry point',
    icon: 'M5 4h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2z',
    context: 'Verified caller session',
    access: 'Authenticates and routes the caller'
  },
  scheduler: {
    category: 'Change request',
    icon: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4m-8 8 3 3 5-5',
    context: 'Jobsite and requested hour',
    access: 'Changes require keypad approval'
  },
  lookup: {
    category: 'Schedule question',
    icon: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0zm9-5v5l3 2',
    context: 'Jobsite',
    access: 'Reads the current delivery time'
  },
  recovery: {
    category: 'Receipt request',
    icon: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3zm3 5h6m-6 4h6',
    context: 'Receipt reference',
    access: 'Reads matching receipt'
  }
}

const icons = {
  route: 'M4 12h7m2 0h7m-8-7v14M4 9v6m16-6v6',
  play: 'm8 5 12 7-12 7z',
  refresh: 'M20 8V4l-3 3a7 7 0 1 0 2.5 9M20 8h-4',
  layers: 'm12 3 9 5-9 5-9-5 9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5'
}

function svg(path, size = 20) {
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg>'
}

export function mountSquad(root, data, {save, refresh, tryRoute} = {}) {
  root.classList.add('squad-ui')
  root.innerHTML = `
    <header class="sq-heading">
      <div class="sq-heading-logo">${svg(icons.layers, 23)}</div>
      <div><h1>Squads</h1><p>Give each part of the dispatch call to the right agent.</p></div>
      <span class="sq-mode"></span>
    </header>
    <div class="sq-layout">
      <section class="sq-card sq-map" aria-label="Routing canvas">
        <header class="sq-panel-heading">
          <div><h2>Ready-mix dispatch</h2><p>Call routing</p></div>
          <span class="sq-count"></span>
        </header>
        <div class="sq-canvas">
          <div class="sq-graph"><div class="sq-entry"></div>
          <div class="sq-wiring" aria-hidden="true">
            <svg viewBox="0 0 600 72" preserveAspectRatio="none">
              <path d="M300 0v72 M300 18v8q0 10-10 10H110q-10 0-10 10v26 M300 18v8q0 10 10 10h180q10 0 10 10v26"/>
              <circle cx="300" cy="36" r="3.5"/>
            </svg>
          </div>
          <div class="sq-branches"></div></div>
          <div class="sq-toolbar" role="group" aria-label="Canvas controls">
            <button type="button" data-scale="out" aria-label="Zoom out">−</button>
            <button type="button" data-scale="reset" aria-label="Reset zoom">100%</button>
            <button type="button" data-scale="in" aria-label="Zoom in">+</button>
            <button type="button" data-expand aria-label="Expand routing canvas" aria-pressed="false">${svg('M4 10V4h6M14 4h6v6m0 4v6h-6M10 20H4v-6',16)}</button>
          </div>
        </div>
        <footer class="sq-map-footer">${svg(icons.route, 16)}<span>Intake verifies the caller before routing the request.</span></footer>
      </section>
      <section class="sq-card sq-inspector" aria-labelledby="sq-agent-title">
        <div class="sq-inspector-main">
          <div class="sq-inspector-icon"></div>
          <div class="sq-category"></div>
          <h2 id="sq-agent-title"></h2>
          <p class="sq-agent-description"></p>
          <dl class="sq-policy">
            <div><dt>Context</dt><dd class="sq-context"></dd></div>
            <div><dt>Scope</dt><dd class="sq-scope"></dd></div>
          </dl>
        </div>
        <div class="sq-settings">
          <h3>Call settings</h3>
          <label class="sq-toggle sq-speed" hidden><span>Fast English requests</span><input type="checkbox" role="switch"></label>
          <small class="sq-profile" hidden></small>
          <label class="sq-toggle sq-lookup"><span>Schedule lookup</span><input type="checkbox" role="switch"></label>
          <label class="sq-select-label">Call voice<select class="sq-voice"></select></label>
          <div class="sq-save-row"><span class="sq-revision"></span><button type="button" class="sq-button sq-primary sq-save">Save changes</button></div>
          <p class="sq-save-status sq-status" role="status"></p>
        </div>
      </section>
      <section class="sq-card sq-test" aria-labelledby="sq-test-title">
        <div class="sq-panel-heading">
          <div><h2 id="sq-test-title">Test a route</h2><p>Choose a sample request from an authenticated caller.</p></div>
        </div>
        <div class="sq-test-content">
          <label class="sq-select-label"><span class="sq-visually-hidden">Sample request</span><select class="sq-phrase"></select></label>
          <button type="button" class="sq-button sq-primary sq-run">${svg(icons.play, 15)} Test routing</button>
        </div>
        <div class="sq-route-result sq-status" role="status"></div>
      </section>
      <section class="sq-card sq-activity" aria-labelledby="sq-activity-title">
        <div class="sq-panel-heading">
          <div><h2 id="sq-activity-title">Routing activity</h2><p>Recent agent selections</p></div>
          <button type="button" class="sq-button sq-refresh" aria-label="Refresh routing activity">${svg(icons.refresh, 17)}</button>
        </div>
        <ul class="sq-activity-list"></ul>
        <p class="sq-empty"></p>
        <p class="sq-refresh-status sq-status" role="status"></p>
      </section>
    </div>`

  const find = (selector) => root.querySelector(selector)
  const graph=find('.sq-graph')
  let zoom=100
  for(const control of root.querySelectorAll('[data-scale]')){
    control.onclick=()=>{
      const step=control.dataset.scale
      zoom=step==='reset'?100:Math.min(150,Math.max(70,zoom+(step==='in'?10:-10)))
      graph.dataset.zoom=String(zoom)
      find('[data-scale=reset]').textContent=zoom+'%'
    }
  }
  const expand=find('[data-expand]')
  expand.onclick=()=>{
    const wide=root.classList.toggle('sq-wide')
    expand.setAttribute('aria-pressed',String(wide))
    expand.setAttribute('aria-label',wide?'Restore routing canvas':'Expand routing canvas')
  }
  root.onkeydown=event=>{if(event.key==='Escape'&&root.classList.contains('sq-wide'))expand.click()}
  const lookup = find('.sq-lookup input')
  const voice = find('.sq-voice')
  const fast = find('.sq-speed input')
  const profile = find('.sq-profile')
  function describeProfile() {
    if (!save) return
    find('.sq-speed').hidden = profile.hidden = false
    profile.textContent = fast.checked
      ? state.directModel+' for direct changes. Corrections use '+state.voiceModel+'.'
      : state.voiceModel+' · Local handset only'
  }
  const phrases = find('.sq-phrase')
  const saveButton = find('.sq-save')
  const refreshButton = find('.sq-refresh')
  const runButton = find('.sq-run')
  const result = find('.sq-route-result')
  const saveStatus = find('.sq-save-status')
  const refreshStatus = find('.sq-refresh-status')
  const nodes = new Map()
  let state = data
  let selected = 'intake'
  let running = false
  let saving = false
  let refreshing = false

  const getAgent = (id) => state.agents.find(agent => agent.id === id)
  const dirty = () => lookup.checked !== state.scheduleLookup || voice.value !== state.voice || fast.checked !== Boolean(state.fastDirect)

  function selectAgent(id) {
    const agent = getAgent(id)
    const role = roles[id]
    if (!agent || !role) return
    selected = id
    for (const [key, node] of nodes) node.setAttribute('aria-pressed', String(key === selected))
    find('.sq-inspector').dataset.agent = id
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      find('.sq-inspector-main').animate([{transform:'translateX(10px)',opacity:.5},{transform:'none',opacity:1}],{duration:180,easing:'ease-out'})
    }
    find('.sq-inspector-icon').innerHTML = svg(role.icon, 22)
    find('.sq-category').textContent = role.category
    find('#sq-agent-title').textContent = agent.name
    find('.sq-agent-description').textContent = agent.description
    find('.sq-context').textContent = role.context
    find('.sq-scope').textContent = id === 'lookup' && !state.scheduleLookup ? 'Schedule lookup disabled' : role.access
  }

  function addNodes() {
    for (const id of Object.keys(roles)) {
      const agent = getAgent(id)
      if (!agent) continue
      const node = document.createElement('button')
      node.className = 'sq-node'
      node.type = 'button'
      node.dataset.agent = id
      node.innerHTML = `<span class="sq-node-icon">${svg(roles[id].icon, 21)}</span><span class="sq-node-label"><strong></strong><small></small></span>`
      node.querySelector('strong').textContent = agent.name
      node.onclick = () => selectAgent(id)
      find(id === 'intake' ? '.sq-entry' : '.sq-branches').append(node)
      nodes.set(id, node)
    }
  }

  function showActivity() {
    const list = find('.sq-activity-list')
    const events = state.events.filter(event => getAgent(event.agent) && Number.isFinite(Date.parse(event.at))).slice(0, 6)
    list.replaceChildren(...events.map(event => {
      const item = document.createElement('li')
      const label = document.createElement('span')
      const time = document.createElement('time')
      label.textContent = getAgent(event.agent).name
      time.dateTime = event.at
      time.textContent = new Date(event.at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit', second: '2-digit'})
      item.append(label, time)
      return item
    }))
    const empty = find('.sq-empty')
    empty.hidden = events.length > 0
    empty.textContent = refresh ? 'Routing events appear here after calls.' : 'Call activity is available in the private console.'
  }

  function updateControls() {
    lookup.disabled = !save || saving || refreshing
    voice.disabled = lookup.disabled
    fast.disabled = lookup.disabled
    describeProfile()
    saveButton.disabled = lookup.disabled || running || !dirty()
    refreshButton.disabled = refreshing || saving || running
    runButton.disabled = running || saving || refreshing || !phrases.options.length
  }

  function populate() {
    lookup.checked = state.scheduleLookup
    voice.replaceChildren(...state.voices.map(name => new Option(name, name)))
    voice.value = state.voice
    fast.checked = Boolean(state.fastDirect)
    const previousPhrase = phrases.value
    phrases.replaceChildren(...state.examples.map(example => new Option(example.text, example.text)))
    if (state.examples.some(example => example.text === previousPhrase)) phrases.value = previousPhrase
    for (const [id, node] of nodes) {
      const isDisabled = id === 'lookup' && !state.scheduleLookup
      node.classList.toggle('sq-agent-disabled', isDisabled)
      node.querySelector('small').textContent = isDisabled ? 'Disabled' : roles[id].category
    }
    find('.sq-revision').textContent = 'Revision ' + state.revision
    selectAgent(selected)
    showActivity()
    updateControls()
  }

  find('.sq-mode').textContent = save ? 'Operator console' : 'Sample workspace'
  refreshButton.hidden = !refresh
  saveButton.hidden = !save
  addNodes()
  find('.sq-count').textContent = nodes.size + ' agents'
  populate()

  fast.onchange = lookup.onchange = voice.onchange = () => {
    saveStatus.textContent = ''
    updateControls()
  }

  saveButton.onclick = async () => {
    if (saveButton.disabled || !save) return
    saving = true
    updateControls()
    saveStatus.textContent = 'Saving…'
    try {
      state = await save({revision: state.revision, scheduleLookup: lookup.checked, voice: voice.value, fastDirect:fast.checked})
      populate()
      result.textContent = ''
      saveStatus.textContent = 'Call settings saved.'
    } catch {
      saveStatus.textContent = 'Settings could not be saved. Refresh to load the current revision.'
    } finally {
      saving = false
      updateControls()
    }
  }

  refreshButton.onclick = async () => {
    if (refreshButton.disabled || !refresh) return
    refreshing = true
    updateControls()
    refreshStatus.textContent = 'Refreshing…'
    try {
      const draft = dirty() ? {scheduleLookup: lookup.checked, voice: voice.value, fastDirect:fast.checked} : null
      const oldRevision = state.revision
      state = await refresh()
      populate()
      if (draft && oldRevision === state.revision) {
        lookup.checked = draft.scheduleLookup
        voice.value = draft.voice
        fast.checked = draft.fastDirect
      } else if (draft) {
        saveStatus.textContent = 'Settings changed elsewhere. The latest revision is shown.'
      }
      if (oldRevision !== state.revision) result.textContent = ''
      refreshStatus.textContent = 'Activity refreshed.'
    } catch {
      refreshStatus.textContent = 'Activity could not be refreshed.'
    } finally {
      refreshing = false
      updateControls()
    }
  }

  phrases.onchange = () => { result.textContent = '' }
  runButton.onclick = async () => {
    const sample = state.examples.find(example => example.text === phrases.value)
    if (runButton.disabled || !sample) return
    running = true
    updateControls()
    result.textContent = 'Testing routing…'
    try {
      const {agent} = tryRoute ? await tryRoute(sample.text) : sample
      if (phrases.value !== sample.text) return
      const destination = getAgent(agent)
      if (!destination) throw Error('Unknown destination')
      selectAgent(agent)
      result.textContent = 'Intake → ' + destination.name
      if (agent === 'intake') result.textContent = 'Handled by ' + destination.name
    } catch {
      if (phrases.value === sample.text) result.textContent = 'The route could not be tested. Try again.'
    } finally {
      running = false
      updateControls()
    }
  }
}

const root = document.getElementById('squads')
const payload = document.getElementById('squad-data')
if (root && payload) mountSquad(root, JSON.parse(payload.textContent))
