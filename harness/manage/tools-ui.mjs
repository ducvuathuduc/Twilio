const industryNames = {
  retail: 'Retail',
  logistics: 'Logistics',
  hotel: 'Hospitality',
  bike: 'Bike repair',
  automotive: 'Automotive service',
  telecom: 'Telecom',
  education: 'Education',
  'home-services': 'Home services',
  restaurant: 'Restaurants',
  'electronics-repair': 'Electronics repair',
  hvac: 'Heating & cooling',
  general: 'General support'
}
const destinations = {
  '#staff': 'Open staff phone',
  '#cases': 'Open service cases',
  '#numbers': 'Open phone numbers',
  '#integrations': 'Open integrations'
}
const categories = {
  reschedule: ['Service actions', 'Schedule'],
  refund: ['Service actions', 'Returns'],
  hubspot: ['Integrations', 'CRM'],
  odoo: ['Integrations', 'ERP'],
  transfer: ['Voice routing', 'Phone']
}

function requiredText(value) {
  if (typeof value !== 'string' || !value.trim()) throw Error('Invalid tool capability')
  return value.trim()
}

export function readCapabilities(payload) {
  if (!Array.isArray(payload?.tools) || !Array.isArray(payload.industries)) {
    throw Error('Invalid tool capabilities')
  }
  const industries = [...new Set(payload.industries.map(requiredText))]
    .map(id => Object.hasOwn(industryNames,id) ? industryNames[id] : id)
  const seen = new Set()
  const tools = payload.tools.map(tool => {
    const id = requiredText(tool?.id)
    if (seen.has(id) || typeof tool.enabled !== 'boolean' || !Array.isArray(tool.requirements)) {
      throw Error('Invalid tool capability')
    }
    seen.add(id)
    const [category, tag] = Object.hasOwn(categories,id) ? categories[id] : ['Other', 'Tool']
    const path = typeof tool.path === 'string' && Object.hasOwn(destinations,tool.path) ? tool.path : ''
    return {
      id, category, tag, path,
      name: requiredText(tool.name),
      description: requiredText(tool.description),
      scope: requiredText(tool.scope),
      enabled: tool.enabled,
      requirements: tool.requirements.map(requiredText)
    }
  })
  return {industries, tools}
}

export function filterTools(tools, search, filter) {
  const query = search.trim().toLowerCase()
  return tools.filter(tool => {
    if (filter === 'enabled' && !tool.enabled) return false
    if (filter === 'disabled' && tool.enabled) return false
    return [tool.name, tool.category, tool.scope, tool.description]
      .some(field => field.toLowerCase().includes(query))
  })
}

function element(tag, className, label) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (label !== undefined) node.textContent = label
  return node
}

const icons={
  reschedule:'M4 5h16v16H4zM8 3v5m8-5v5M4 11h16m-11 5 2 2 5-5',
  refund:'M4 7h16v12H4zM4 11h16M7 15h4',
  hubspot:'M6 4l7 6m2-6v5M5 20l7-5m8-2a5 5 0 1 1-10 0 5 5 0 0 1 10 0M7 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  transfer:'M3 4h5l2 5-3 2q2 4 6 6l2-3 5 2v5q-14 1-17-17M14 4h7v7m0-7-8 8'
}
function toolIcon(id){
  const icon=element('span','tool-glyph')
  const path=Object.hasOwn(icons,id)?icons[id]:'M4 6h16v12H4z'
  icon.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7" aria-hidden="true"><path d="'+path+'"/></svg>'
  return icon
}

function badge(tool) {
  return element('span', tool.enabled ? 'action-state is-enabled' : 'action-state',
    tool.enabled ? 'Available' : 'Unavailable')
}

function fillDetails(panel, tool) {
  panel.replaceChildren()
  if (!tool) return
  const header = element('header', 'action-detail-header')
  const heading = element('div')
  heading.append(element('span', 'action-tag', tool.tag), element('h2', '', tool.name))
  header.append(heading, badge(tool))
  const scope = element('section', 'action-panel')
  scope.append(element('h3', '', 'Action scope'), element('p', '', tool.scope))
  panel.append(header,element('p', 'action-description', tool.description),scope)
  if (tool.requirements.length) {
    const section = element('section', 'action-panel')
    const list = element('ul')
    for (const item of tool.requirements) list.append(element('li', '', item))
    section.append(element('h3', '', 'Requirements'), list)
    panel.append(section)
  }
}

export async function mountTools(target, api) {
  const view = element('section','action-tools')
  view.setAttribute('aria-label','Tools')
  view.innerHTML = `
    <header class="action-top">
      <div><h1>Tools</h1><p>Configured actions and integrations</p></div>
      <button type="button" data-refresh>Refresh</button>
    </header>
    <p class="action-status" role="status" hidden></p>
    <div class="action-layout" hidden>
      <aside class="action-list" aria-label="Tool catalog">
        <div class="action-filters">
          <label>Search tools<input type="search" placeholder="Search name or scope"></label>
          <label>Availability<select><option value="">All tools</option><option value="enabled">Available</option><option value="disabled">Unavailable</option></select></label>
        </div>
        <div class="action-results"></div>
      </aside>
      <div class="action-inspect" aria-label="Tool details">
        <button type="button" class="action-back">← All tools</button>
        <div class="action-detail"></div>
        <section class="action-panel action-industries" hidden><h3>Workspace industries</h3><ul></ul></section>
      </div>
    </div>
  `
  target.append(view)
  const find = selector => view.querySelector(selector)
  const status = find('[role=status]')
  const layout = find('.action-layout')
  const search = find('input')
  const filter = find('select')
  const results = find('.action-results')
  const details = find('.action-detail')
  const industries = find('.action-industries')
  const refresh = find('[data-refresh]')
  const back = find('.action-back')
  let data
  let selected = ''
  let closed = false
  let pending = false

  function render(focusId) {
    const visible = filterTools(data.tools, search.value, filter.value)
    const tool = visible.find(item => item.id === selected) ?? visible[0]
    selected = tool?.id ?? ''
    results.replaceChildren()
    for (const category of new Set(visible.map(item => item.category))) {
      const section = element('section','action-group')
      const heading = element('h2','',category)
      section.append(heading)
      for (const item of visible.filter(entry => entry.category === category)) {
        const button = element('button','action-row')
        button.type = 'button'
        button.dataset.id = item.id
        button.setAttribute('aria-pressed',String(item.id === selected))
        button.append(toolIcon(item.id),element('span','',item.name),badge(item))
        button.onclick = () => {
          selected = item.id
          view.classList.add('action-show-detail')
          render(item.id)
        }
        section.append(button)
      }
      results.append(section)
    }
    if (!visible.length) {
      const empty = element('div','action-empty')
      empty.append(element('p','',data.tools.length ? 'No tools match these filters.' : 'No tools configured.'))
      if(data.tools.length){
        const reset=element('button','action-reset','Clear filters')
        reset.type='button'
        reset.onclick=()=>{
          search.value=''
          filter.value=''
          render()
          search.focus()
        }
        empty.append(reset)
      }
      results.append(empty)
    }
    fillDetails(details,tool)
    view.classList.toggle('action-no-selection',!tool)
    if(focusId && !matchMedia('(prefers-reduced-motion: reduce)').matches)details.animate([{opacity:.45,transform:'translateX(4px)'},{opacity:1,transform:'none'}],{duration:155,easing:'ease-out'})
    if (tool?.path && target.ownerDocument.querySelector(`#rail a[href="${tool.path}"]:not([hidden])`)) {
      const link = element('a','action-destination',destinations[tool.path])
      link.href = tool.path
      details.append(link)
    }
    industries.hidden = data.industries.length === 0
    industries.querySelector('ul').replaceChildren(...data.industries.map(name => element('li','',name)))
    if (focusId) {
      if(matchMedia('(max-width:670px)').matches){
        back.focus({preventScroll:true})
        back.scrollIntoView({block:'nearest'})
      }else{
        [...results.querySelectorAll('button')].find(button => button.dataset.id === focusId)?.focus()
      }
    }
  }

  function announce(message) {
    status.textContent = message
    status.hidden = !message
  }

  async function load() {
    if (pending) return
    pending = true
    refresh.disabled = true
    announce('Checking tool availability…')
    try {
      const next = readCapabilities(await api('/capabilities'))
      if (closed) return
      data = next
      layout.hidden = false
      render()
      announce('')
    } catch {
      if (!closed) announce(data ? 'Refresh failed. Showing the last loaded status.' : 'Unable to load tools. Try refreshing.')
    } finally {
      pending = false
      refresh.disabled = false
    }
  }

  back.onclick=()=>{
    view.classList.remove('action-show-detail')
    const row=[...results.querySelectorAll('button')].find(button=>button.dataset.id===selected)
    ;(row??search).focus({preventScroll:true})
  }
  search.oninput = filter.onchange = () => {
    if(data)render()
  }
  refresh.onclick = load
  await load()
  return () => { closed = true }
}
