const sections = [
  ['Speech & recognition', [
    ['cartesia', 'Cartesia', 'CA', 'Text to speech and speech recognition'],
  ]],
  ['Models', [
    ['openai', 'OpenAI', 'OA', 'Intent interpretation and FAQ selection'],
  ]],
  ['Phone', [
    ['twilio', 'Twilio', 'TW', 'Signed incoming calls and browser handoff'],
  ]],
  ['Business systems', [
    ['hubspot', 'HubSpot', 'HS', 'Service case and refund review tasks'],
    ['odoo', 'Odoo', 'OD', 'Optional ERP receipt delivery'],
  ]]
]

export function connectionGroups(activity, capabilities, root) {
  const installed = new Map((Array.isArray(activity?.providers) ? activity.providers : [])
    .map(provider => [provider?.id, provider?.configured === true]))
  const delivery = Array.isArray(capabilities?.tools) && capabilities.tools.find(tool => tool?.id === 'hubspot')
  return sections.map(([name, providers]) => ({
    name,
    entries: providers.filter(([id]) => root || id === 'hubspot').map(([id, name, mark, detail]) => ({
      id, name, mark, detail,
      configured: root && installed.get(id) === true,
      visible: root && installed.has(id),
      caseDelivery: id === 'hubspot' ? (delivery?.enabled ? 'Enabled' : 'Off') : null
    }))
  })).filter(group => group.entries.length)
}

const element = (tag, text, className = '') => {
  const value = document.createElement(tag)
  if (text) value.textContent = text
  if (className) value.className = className
  return value
}

export async function mountConnections(root, api, session) {
  const operator = session?.memberId === 'root'
  const canVerify = ['owner', 'admin'].includes(session?.role)
  root.className = 'connection-view'
  root.innerHTML = `
    <header class="connection-top">
      <div><h1>Connections</h1><p>Inspect the providers available to this workspace.</p></div>
      <button type="button" data-refresh>Refresh</button>
    </header>
    <section class="connection-main">
      <div class="connection-controls">
        <input type="search" placeholder="Search providers" aria-label="Search providers">
        <a href="#integrations" data-history>Delivery history ↗</a>
      </div>
      <p role="status" class="connection-status"></p>
      <div data-sections></div>
      <dialog>
        <div class="connection-dialog-header"><h2></h2><button type="button" data-close aria-label="Close">×</button></div>
        <div data-detail></div>
      </dialog>
    </section>`
  const find = selector => root.querySelector(selector)
  const holder = find('[data-sections]')
  const refresh = find('[data-refresh]')
  const search = find('input')
  const status = find('[role=status]')
  const dialog = find('dialog')
  const detail = find('[data-detail]')
  find('[data-history]').hidden = !operator
  find('[data-close]').onclick = () => dialog.close()

  let groups = []
  let pending = false
  let disposed = false
  let loaded = false
  let selection = 0
  const collapsed = new Set()

  function open(provider) {
    const generation = ++selection
    dialog.querySelector('h2').textContent = provider.name
    detail.replaceChildren(element('p', provider.detail))
    if (provider.visible) {
      detail.append(element('p', provider.configured ? 'Server credentials are configured.' : 'Server credentials have not been configured.'))
    }
    if (provider.caseDelivery) {
      detail.append(element('p', 'Case task delivery · ' + provider.caseDelivery))
    }
    if (provider.id === 'hubspot' && canVerify) {
      const check = element('button', 'Verify HubSpot access')
      check.type = 'button'
      const feedback = element('p', 'Checks portal and task read access.', 'connection-status')
      feedback.setAttribute('role', 'status')
      check.onclick = async () => {
        check.disabled = true
        feedback.textContent = 'Checking access…'
        try {
          const result = await api('/service/check-hubspot', {})
          if (!disposed && generation === selection) feedback.textContent = result?.verified === true
            ? 'HubSpot portal and task read access verified.'
            : 'HubSpot access could not be verified. Check the server configuration.'
        } catch {
          if (!disposed && generation === selection) feedback.textContent = 'Verification unavailable. Try again.'
        } finally {
          check.disabled = false
        }
      }
      detail.append(check, feedback)
    }
    dialog.showModal()
  }

  function draw() {
    holder.replaceChildren()
    const query = search.value.trim().toLowerCase()
    let visible = 0
    for (const group of groups) {
      const entries = group.entries.filter(p => [p.name, p.detail, group.name].join(' ').toLowerCase().includes(query))
      if (!entries.length) continue
      visible += entries.length
      const section = element('details', '', 'connection-group')
      section.open = Boolean(query) || !collapsed.has(group.name)
      section.ontoggle = () => {
        if (query || !section.isConnected) return
        if (section.open) collapsed.delete(group.name)
        else collapsed.add(group.name)
      }
      const grid = element('div', '', 'connection-grid')
      for (const provider of entries) {
        const card = element('button', '', 'connection-provider')
        card.type = 'button'
        const badge = element('span', provider.mark, 'connection-mark')
        badge.setAttribute('aria-hidden', 'true')
        card.append(badge, element('strong', provider.name), element('span', provider.detail, 'connection-detail'))
        if (provider.visible) card.append(element('span', provider.configured ? 'Configured' : 'Setup required',
          'connection-pill' + (provider.configured ? ' configured' : '')))
        if (provider.caseDelivery) card.append(element('span', 'Case delivery · ' + provider.caseDelivery, 'connection-pill'))
        card.onclick = () => open(provider)
        grid.append(card)
      }
      section.append(element('summary', group.name), grid)
      holder.append(section)
    }
    if (!visible && loaded) holder.append(element('p', query ? 'No providers match this search.' : 'No provider status is available.'))
  }

  async function load() {
    if (disposed || pending) return
    pending = true
    refresh.disabled = true
    status.textContent = 'Loading connections…'
    try {
      const [activity, capabilities] = await Promise.all([operator ? api('/activity') : null, api('/capabilities')])
      if (disposed) return
      groups = connectionGroups(activity, capabilities, operator)
      loaded = true
      draw()
      status.textContent = ''
    } catch {
      if (!disposed) status.textContent = loaded ? 'Refresh failed. Showing the last loaded status.' : 'Connections could not be loaded. Try refreshing.'
    } finally {
      pending = false
      refresh.disabled = false
    }
  }
  refresh.onclick = load
  search.oninput = draw
  dialog.onclose = () => { selection++ }
  await load()
  return () => {
    disposed = true
    dialog.close()
  }
}
