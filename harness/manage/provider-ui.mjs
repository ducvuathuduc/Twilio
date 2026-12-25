const messages = {
  unauthorized: 'Reconnect to the operator console to continue.',
  busy_or_rate_limited: 'An account change is pending or the request limit has been reached. Refresh before retrying.',
  rate_limited: 'Wait a moment before sending another request.',
  twilio_credentials_unconfigured: 'Set Twilio credentials on the operator server, then refresh.',
  twilio_credentials_rejected: 'Twilio declined the configured credentials. Check the account SID and Auth Token.',
  twilio_rate_limited: 'Twilio limited these requests. Wait a moment and refresh.',
  twilio_resource_not_found: 'This resource is no longer available in the configured account.',
  twilio_account_inactive: 'Twilio reports that this account is inactive.',
  twilio_mutation_uncertain: 'Twilio may have applied the change. Refresh the inventory before trying again.',
  gateway_origin_unconfigured: 'Set the public origin of your signed Yardline gateway on the operator server.',
  routing_changed: 'The number’s routing changed. Refresh and review it before trying again.',
  routing_not_applied: 'Twilio did not verify the new route. Refresh the number to review it.',
  routing_override: 'This number’s application, trunk or receive mode controls its voice route.',
  stale_revision: 'Routing changed since you started editing. Reload the saved route before making changes.',
  invalid_configuration: 'Check the selected assistants and versions, then try again.',
  phone_number_out_of_scope: 'This number is outside the operator’s configured routing scope.',
  key_out_of_scope: 'This key is managed separately in Twilio.',
  invalid_key_name: 'Enter a descriptive name using 1 to 54 characters.',
}

function node(tag, className = '', text = '') {
  const element = document.createElement(tag)
  element.className = className
  element.textContent = text
  return element
}

function button(label, className = '', action = () => {}) {
  const control = node('button', 'pv-button ' + className, label)
  control.type = 'button'
  control.addEventListener('click', action)
  return control
}

function roleText(className = '') {
  const element = node('p', 'pv-status ' + className)
  element.setAttribute('role', 'status')
  return element
}

function newSearch(label) {
  const input = node('input', 'pv-search')
  input.type = 'search'
  input.placeholder = label
  input.setAttribute('aria-label', label)
  return input
}

function field(label, control) {
  const wrapper = node('label', 'pv-field')
  wrapper.append(node('span', '', label), control)
  return wrapper
}

function friendly(error) {
  return Object.hasOwn(messages, error?.message) ? messages[error.message] : 'The request could not be completed. Refresh and try again.'
}

function status(text, kind = '') {
  return node('span', 'pv-tag ' + kind, text)
}

function external(label, url) {
  const link = node('a', 'pv-external', label)
  link.href = url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  return link
}

function copyButton(label, value, notice) {
  return button(label, 'pv-small', async () => {
    try {
      await navigator.clipboard.writeText(typeof value === 'function' ? value() : value)
      notice.textContent = label === 'Copy secret' ? 'Secret copied.' : 'SID copied.'
    } catch {
      notice.textContent = 'Clipboard unavailable. Select the value and copy it manually.'
    }
  })
}

function newShell(root, title, eyebrow) {
  const shell = node('section', 'pv-shell')
  const head = node('header', 'pv-header')
  const brand = node('div')
  brand.append(node('p', 'pv-eyebrow', eyebrow), node('h1', '', title))
  const tools = node('div', 'pv-actions')
  head.append(brand, tools)
  const message = roleText('pv-banner')
  const content = node('div')
  const dialog = node('dialog', 'pv-dialog')
  shell.append(head, message, content, dialog)
  root.replaceChildren(shell)
  function wipeDialog() {
    for (const sensitive of dialog.querySelectorAll('input,textarea')) sensitive.value = ''
    dialog.replaceChildren()
  }
  dialog.addEventListener('close', () => { if (!dialog.open) wipeDialog() })
  dialog.addEventListener('cancel', event => {
    event.preventDefault()
    closeModal()
  })
  function modal(title, body) {
    wipeDialog()
    const heading = node('h2', '', title)
    heading.id = 'pv-modal-title'
    dialog.setAttribute('aria-labelledby', heading.id)
    dialog.append(heading, body)
    if (!dialog.open) dialog.showModal()
  }
  function dispose() {
    closeModal()
    shell.remove()
  }
  function closeModal() {
    wipeDialog()
    if (dialog.open) dialog.close()
  }
  return { shell, tools, message, content, dialog, modal, closeModal, dispose }
}

function confirmDialog(view, { title, subject, description, sid, action, execute, onChange }) {
  const form = node('form', 'pv-form')
  const input = node('input', 'pv-input pv-mono')
  input.type = 'text'
  input.autocomplete = 'off'
  input.spellcheck = false
  input.required = true
  input.maxLength = sid.length
  const error = roleText('pv-error')
  const actions = node('div', 'pv-actions pv-footer')
  const submit = button(action, action === 'Revoke key' ? 'pv-danger' : 'pv-primary')
  submit.type = 'submit'
  submit.disabled = true
  let busy = false
  input.addEventListener('input', () => { submit.disabled = input.value !== sid || busy })
  actions.append(button('Cancel', '', view.closeModal), submit)
  form.append(node('p', '', description), node('strong', '', subject), node('code', 'pv-code', sid),
    field('Type the exact SID to confirm', input), error, actions)
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (input.value !== sid || busy) return
    busy = true
    submit.disabled = true
    input.readOnly = true
    error.textContent = ''
    try {
      await execute(input.value)
      if (form.isConnected) view.closeModal()
      if (view.shell.isConnected) await onChange()
    } catch (cause) {
      if (form.isConnected) error.textContent = friendly(cause)
      else if (view.shell.isConnected) view.message.textContent = friendly(cause)
    } finally {
      busy = false
      input.readOnly = false
      submit.disabled = input.value !== sid
    }
  })
  view.modal(title, form)
  input.focus()
}

const routing = {
  webhook: 'Voice webhook',
  application: 'TwiML Application',
  trunk: 'SIP trunk',
  none: 'No inbound handler',
  fax: 'Fax receive mode'
}

function infoGrid(rows) {
  const grid = node('dl', 'pv-facts')
  for (const [label, value] of rows) {
    const item = node('div')
    item.append(node('dt', '', label), node('dd', value?.startsWith('https:') ? 'pv-mono' : '', value || '—'))
    grid.append(item)
  }
  return grid
}

const routeModes = [
  ['dispatch', 'Dispatch'],
  ['assistant', 'One assistant'],
  ['menu', 'Keypad menu']
]
const menuDigits = ['2', '3', '4', '5', '6', '7', '8']

function selectControl(options) {
  const control = node('select', 'pv-input')
  for (const [value, label] of options) control.add(new Option(label, value))
  return control
}

function routeSnapshot(route) {
  return {
    mode: route?.mode ?? 'dispatch',
    targets: (route?.targets ?? []).map(({ digit, id, revision }) => ({ digit: String(digit), id, revision }))
      .sort((a, b) => a.digit.localeCompare(b.digit)),
    transfer: Boolean(route?.transfer)
  }
}

function routingPanel(settings, draft, profiles, save, discard, reconcile) {
  const panel = node('section', 'pv-panel pv-routing')
  const heading = node('div', 'pv-panel-heading')
  heading.append(node('h3', '', 'Call destination'), status(settings.live ? 'Gateway configured' : 'Staged configuration'))

  const form = node('form', 'pv-route-form')
  const details = node('fieldset', 'pv-route-fields')
  const targetList = node('div', 'pv-route-targets')
  const mode = selectControl(routeModes)
  mode.value = draft.mode
  const transfer = node('input')
  transfer.type = 'checkbox'
  transfer.checked = draft.transfer
  const transferText = node('div')
  transferText.append(node('strong', '', 'Allow transfer to an employee'),
    node('small', 'pv-muted', settings.employeeConfigured
      ? 'The caller confirms before connecting to the configured destination.'
      : 'Configure an employee destination on the gateway to enable transfers.'))
  const transferLabel = node('label', 'pv-transfer')
  transferLabel.append(transfer, transferText)

  const message = roleText()
  const actions = node('div', 'pv-panel-actions pv-route-actions')
  const submit = button('Save route', 'pv-primary')
  submit.type = 'submit'
  const reset = button('Reload saved route', '', discard)
  actions.append(message, reset, submit)
  details.append(field('Incoming calls', mode), targetList, transferLabel)
  form.append(details, actions)
  panel.append(heading, form)

  function profile(id) {
    return profiles.find(item => item.id === id)
  }

  function valid() {
    const count = draft.targets.length
    const expectedCount = draft.mode === 'assistant' ? count === 1 : draft.mode === 'menu' ? count > 0 : count === 0
    return expectedCount && draft.targets.every(target => profile(target.id)?.history.includes(target.revision))
      && (!draft.transfer || settings.employeeConfigured)
  }

  function update() {
    const changed = JSON.stringify(routeSnapshot(draft)) !== JSON.stringify(draft.saved)
    const stale = settings.revision !== draft.revision
    submit.disabled = !changed || !valid() || draft.busy || stale || draft.reloadRequired
    details.disabled = draft.busy
    transfer.disabled = !settings.employeeConfigured && !draft.transfer
    reset.hidden = !changed && !stale && !draft.reloadRequired
    reset.disabled = draft.busy
    message.textContent = draft.message || (stale
      ? 'A newer routing configuration is available. Reload the saved route.'
      : changed ? 'Unsaved changes.' : settings.live
        ? 'This revision was deployed to the gateway.'
        : 'Deploy the saved configuration to use it on calls.')
  }

  function renderTargets() {
    targetList.replaceChildren()
    if (draft.mode === 'dispatch') {
      targetList.append(node('p', 'pv-muted', 'Send callers to the dispatch assistant.'))
      return
    }
    if (draft.mode === 'menu') {
      const fixed = node('div', 'pv-keypad-fixed')
      fixed.append(node('kbd', '', '1'), node('span', '', 'Dispatch'))
      targetList.append(fixed)
    }
    for (const target of draft.targets) {
      const row = node('div', 'pv-route-target')
      const available = profiles.map(item => [item.id, item.name])
      const assistant = selectControl([
        ['', 'Select an assistant'],
        ...available
      ])
      if (target.id && !profile(target.id)) assistant.add(new Option('Unavailable assistant', target.id))
      assistant.value = target.id
      const current = profile(target.id)
      const versions = current?.history ?? []
      const revision = selectControl(versions.map(value => [value, 'Version ' + value]))
      if (target.revision && !versions.includes(target.revision)) {
        revision.add(new Option('Version ' + target.revision + ' unavailable', target.revision))
      }
      revision.value = target.revision ? String(target.revision) : ''
      revision.disabled = !current
      assistant.addEventListener('change', () => {
        target.id = assistant.value
        target.revision = profile(target.id)?.revision ?? 0
        draft.message = ''
        renderTargets()
        update()
        targetList.querySelectorAll('.pv-route-target select.pv-assistant-choice')[
          draft.targets.indexOf(target)
        ]?.focus()
      })
      assistant.classList.add('pv-assistant-choice')
      revision.addEventListener('change', () => {
        target.revision = Number(revision.value)
        draft.message = ''
        update()
      })
      row.append(field(draft.mode === 'menu' ? 'Assistant for key ' + target.digit : 'Assistant', assistant),
        field('Pinned version', revision))
      if (draft.mode === 'menu') {
        const remove = button('Remove', 'pv-small', () => {
          draft.targets = draft.targets.filter(entry => entry !== target)
          draft.message = ''
          renderTargets()
          update()
          targetList.querySelector('.pv-add-key')?.focus()
        })
        remove.setAttribute('aria-label', 'Remove keypad option ' + target.digit)
        row.append(remove)
      }
      targetList.append(row)
    }
    if (!profiles.length) targetList.append(node('p', 'pv-muted', 'Save an assistant before assigning it to a number.'))
    if (draft.mode === 'menu') {
      const digit = menuDigits.find(value => !draft.targets.some(target => target.digit === value))
      const add = button('Add keypad option', 'pv-small pv-add-key', () => {
        draft.targets.push({ digit, id: '', revision: 0 })
        draft.targets.sort((a, b) => a.digit.localeCompare(b.digit))
        draft.message = ''
        renderTargets()
        update()
        targetList.querySelectorAll('.pv-assistant-choice')[draft.targets.findIndex(target => target.digit === digit)]?.focus()
      })
      add.disabled = !digit || !profiles.length
      targetList.append(add)
    }
  }

  mode.addEventListener('change', () => {
    draft.mode = mode.value
    draft.targets = draft.mode === 'assistant' ? [{ digit: '1', id: '', revision: 0 }] : []
    draft.message = ''
    renderTargets()
    update()
  })
  transfer.addEventListener('change', () => {
    draft.transfer = transfer.checked
    draft.message = ''
    update()
  })
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (submit.disabled) return
    draft.busy = true
    draft.message = 'Saving route…'
    update()
    try {
      await save(draft)
    } catch (error) {
      draft.reloadRequired = ['stale_revision', 'routing_changed', 'route_conflict'].includes(error?.message)
      draft.message = draft.reloadRequired ? messages.stale_revision : friendly(error)
    } finally {
      draft.busy = false
      update()
      if (!panel.isConnected) reconcile()
    }
  })
  renderTargets()
  update()
  return panel
}

export async function mountNumbers(root, api) {
  const view = newShell(root, 'Phone Numbers', 'Voice setup')
  const split = node('div', 'pv-split')
  const side = node('aside', 'pv-number-list')
  const search = newSearch('Search numbers')
  const count = roleText('pv-count')
  const list = node('div', 'pv-list')
  const detail = node('section', 'pv-detail')
  const refresh = button('Refresh', '', () => load())
  side.append(search, count, list, external('Manage numbers in Twilio ↗', 'https://console.twilio.com/us1/develop/phone-numbers/manage/incoming'))
  split.append(side, detail)
  view.tools.append(refresh)
  view.content.append(split)
  let data
  let selected
  let settings
  let profiles
  let configurationError
  const drafts = new Map()

  function editRoute(number) {
    if (!settings || !profiles) {
      const panel = node('section', 'pv-panel')
      panel.append(node('h3', 'pv-panel-heading', 'Call destination'),
        node('p', 'pv-empty', configurationError || 'Loading saved routes…'))
      return panel
    }
    if (!drafts.has(number.sid)) {
      const saved = routeSnapshot(settings.items.find(item => item.sid === number.sid))
      drafts.set(number.sid, { ...routeSnapshot(saved), saved, revision: settings.revision })
    }
    return routingPanel(settings, drafts.get(number.sid), profiles, async draft => {
      const next = await api('/routes', { sid: number.sid, revision: draft.revision, ...routeSnapshot(draft) })
      if (!view.shell.isConnected) return
      settings = next
      drafts.delete(number.sid)
      render()
      view.message.textContent = next.live ? 'Call route saved.' : 'Call route saved for deployment.'
    }, () => {
      drafts.delete(number.sid)
      return load()
    }, () => {
      if (view.shell.isConnected && selected === number.sid && drafts.has(number.sid)) render()
    })
  }

  function render() {
    const query = search.value.trim().toLowerCase()
    const digits = query.replace(/\D/g, '')
    const all = data?.numbers ?? []
    const matches = all.filter(number => {
      if ([number.phoneNumber, number.friendlyName, number.sid].join(' ').toLowerCase().includes(query)) return true
      return Boolean(digits && /^[+() .\d-]+$/.test(query) && number.phoneNumber.replace(/\D/g, '').includes(digits))
    })
    if (!matches.some(number => number.sid === selected)) selected = matches[0]?.sid
    count.textContent = data ? matches.length + (matches.length === 1 ? ' number' : ' numbers') : ''
    list.replaceChildren()
    for (const number of matches) {
      const active = number.sid === selected
      const control = button('', 'pv-row', () => {
        selected = number.sid
        render()
        list.querySelector('[aria-pressed="true"]')?.focus()
      })
      control.setAttribute('aria-pressed', String(active))
      const label = node('span', 'pv-row-text')
      label.append(node('strong', '', number.phoneNumber), node('small', '', number.friendlyName || 'Twilio Voice'))
      control.append(node('span', 'pv-dot' + (number.assigned ? ' online' : '')), label)
      list.append(control)
    }
    detail.replaceChildren()
    const number = matches.find(row => row.sid === selected)
    if (!number) {
      if (data) detail.append(node('h2', '', all.length ? 'No matching numbers' : 'No voice numbers'),
        node('p', 'pv-muted', all.length ? 'Try a phone number, friendly name or SID.' : 'Add a Voice-capable number in Twilio Console, then refresh this list.'))
      return
    }
    const top = node('div', 'pv-detail-header')
    const identity = node('div')
    identity.append(node('p', 'pv-eyebrow', 'Inbound number'), node('h2', '', number.phoneNumber),
      node('p', 'pv-muted', number.friendlyName || 'Twilio Voice'))
    top.append(identity, status(number.assigned ? 'Yardline connected' : routing[number.route] ?? 'Check routing', number.assigned ? 'online' : ''))
    const resource = node('div', 'pv-resource')
    resource.append(node('code', 'pv-code', number.sid), copyButton('Copy SID', number.sid, view.message))

    const inbound = node('section', 'pv-panel')
    const heading = node('div', 'pv-panel-heading')
    heading.append(node('span', 'pv-panel-icon', '↳'), node('h3', '', 'Inbound routing'))
    inbound.append(heading, infoGrid([
      ['Current route', routing[number.route] ?? 'Unavailable'],
      ['Current callback', number.voiceUrl],
      ['HTTP method', number.voiceMethod],
      ['Yardline destination', data.gatewayUrl || 'Configure the signed gateway’s public origin']
    ]))
    if (number.canBind) {
      const bind = button('Bind to Yardline', 'pv-primary', () => confirmDialog(view, {
        title: 'Bind this phone number?',
        subject: number.phoneNumber,
        description: 'Incoming voice calls will use POST at ' + data.gatewayUrl + '.',
        sid: number.sid,
        action: 'Bind number',
        execute: confirm => api('/bind', { sid: number.sid, confirm, expectedRoute: number.routingVersion }),
        onChange: () => load('Yardline routing verified.')
      }))
      const actions = node('div', 'pv-panel-actions')
      actions.append(bind)
      inbound.append(actions)
    }
    const account = node('section', 'pv-panel')
    account.append(node('h3', 'pv-panel-heading', 'Twilio account'), infoGrid([
      ['Provider', 'Twilio'], ['Account type', data.account?.type], ['Account status', data.account?.status]
    ]))
    detail.append(top, resource, editRoute(number), inbound, account)
  }

  async function load(announcement) {
    refresh.disabled = true
    view.message.textContent = 'Loading Twilio numbers…'
    try {
      const [inventory, routes, assistants] = await Promise.allSettled([api('/numbers'), api('/routes'), api('/assistants')])
      if (!view.shell.isConnected) return
      if (inventory.status === 'rejected') throw inventory.reason
      data = inventory.value
      settings = routes.status === 'fulfilled' ? routes.value : undefined
      profiles = assistants.status === 'fulfilled' ? assistants.value.items : undefined
      configurationError = settings && profiles ? '' : 'Saved routes or assistants are unavailable. Refresh to try again.'
      render()
      view.message.textContent = data.truncated ? 'Twilio returned part of the inventory.' : announcement || ''
    } catch (error) {
      data = undefined
      render()
      view.message.textContent = friendly(error)
    } finally {
      refresh.disabled = false
    }
  }
  search.addEventListener('input', render)
  await load()
  return view.dispose
}

function safeKeyDate(value) {
  return value ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—'
}

export async function mountKeys(root, api) {
  const view = newShell(root, 'API Keys', 'Credentials')
  const column = node('div', 'pv-key-column')
  const toolbar = node('div', 'pv-key-toolbar')
  const copy = node('div')
  copy.append(node('h2', '', 'Twilio credentials'), node('p', 'pv-muted', 'Create a Standard key for a server integration. Store its secret in your secret manager.'))
  const search = newSearch('Search keys')
  toolbar.append(copy, search)
  const list = node('div', 'pv-panel pv-key-list')
  const refresh = button('Refresh', '', () => load())
  const create = button('Create API key', 'pv-primary', createDialog)
  view.tools.append(refresh, create)
  const footer = node('p', 'pv-muted pv-key-footer')
  footer.append(external('Manage credentials in Twilio ↗', 'https://console.twilio.com/us1/account/keys-credentials/api-keys'))
  column.append(toolbar, list, footer)
  view.content.append(column)
  let data
  let loading = false
  let creating = false

  function render() {
    const query = search.value.trim().toLowerCase()
    const rows = (data?.keys ?? []).filter(key => [key.friendlyName, key.sid, key.keyType].join(' ').toLowerCase().includes(query))
    list.replaceChildren()
    if (!rows.length) {
      const caption = loading ? 'Loading keys…' : data ? query ? 'No matching keys.' : 'No Twilio keys.' : 'Key inventory unavailable.'
      list.append(node('p', 'pv-empty', caption))
      return
    }
    list.append(node('div', 'pv-key-row pv-key-heading', 'Key name and SID'))
    for (const key of rows) {
      const row = node('div', 'pv-key-row')
      const label = node('div', 'pv-key-label')
      label.append(node('strong', '', key.friendlyName || 'Unnamed key'), node('code', 'pv-code', key.sid))
      const meta = node('div', 'pv-key-meta')
      const type = key.keyType ? key.keyType[0].toUpperCase() + key.keyType.slice(1) : 'Twilio'
      meta.append(status(type, key.canRevoke ? 'online' : ''), node('small', 'pv-muted', safeKeyDate(key.createdAt)))
      const actions = node('div', 'pv-actions')
      actions.append(copyButton('Copy SID', key.sid, view.message))
      if (key.canRevoke) actions.append(button('Revoke', 'pv-small pv-danger-text', () => confirmDialog(view, {
        title: 'Revoke this API key?',
        subject: key.friendlyName || 'Unnamed key',
        description: 'Twilio will stop accepting this key and invalidate its issued Access Tokens.',
        sid: key.sid,
        action: 'Revoke key',
        execute: confirm => api('/revoke', { sid: key.sid, confirm }),
        onChange: () => load('API key revoked.')
      })))
      row.append(label, meta, actions)
      list.append(row)
    }
  }

  function showCreated(key, secret) {
    const body = node('div', 'pv-form')
    const value = node('input', 'pv-input pv-mono')
    value.type = 'text'
    value.autocomplete = 'off'
    value.readOnly = true
    value.spellcheck = false
    value.value = secret
    const notice = roleText()
    const keySid = node('input', 'pv-input pv-mono')
    keySid.readOnly = true
    keySid.value = key.sid
    const actions = node('div', 'pv-actions pv-footer')
    actions.append(copyButton('Copy SID', key.sid, notice), copyButton('Copy secret', () => value.value, notice),
      button('Done', 'pv-primary', view.closeModal))
    body.append(node('p', '', 'Copy the secret now. It will be cleared when this window closes.'),
      field('Key SID', keySid), field('Secret', value), notice, actions)
    view.modal('API key created', body)
    value.focus()
    value.select()
  }

  function createDialog() {
    if (creating) return
    const form = node('form', 'pv-form')
    const name = node('input', 'pv-input')
    name.required = true
    name.maxLength = 54
    name.placeholder = 'Dispatch integration'
    name.autocomplete = 'off'
    const notice = roleText('pv-error')
    const actions = node('div', 'pv-actions pv-footer')
    const submit = button('Create Standard key', 'pv-primary')
    submit.type = 'submit'
    actions.append(button('Cancel', '', view.closeModal), submit)
    form.append(node('p', '', 'This is a Twilio Standard server credential.'), field('Key name', name), notice, actions)
    form.addEventListener('submit', async event => {
      event.preventDefault()
      if (creating || !name.value.trim()) return
      creating = true
      submit.disabled = create.disabled = true
      name.readOnly = true
      notice.textContent = ''
      try {
        const result = await api('/create', { friendlyName: name.value.trim() })
        const shown = view.dialog.open && form.isConnected
        if (shown) showCreated(result.key, result.secret)
        if (view.shell.isConnected) await load(shown ? '' : 'Key created. The secret dialog was closed.')
      } catch (error) {
        if (form.isConnected) notice.textContent = friendly(error)
        else if (view.shell.isConnected) view.message.textContent = friendly(error)
      } finally {
        creating = false
        submit.disabled = false
        create.disabled = !data || loading
        name.readOnly = false
      }
    })
    view.modal('Create API key', form)
    name.focus()
  }

  async function load(announcement) {
    if (loading) return
    loading = true
    refresh.disabled = create.disabled = true
    view.message.textContent = 'Loading Twilio keys…'
    render()
    try {
      const next = await api('/keys')
      if (!view.shell.isConnected) return
      data = next
      view.message.textContent = data.truncated ? 'Twilio returned part of the inventory.' : announcement || ''
    } catch (error) {
      data = undefined
      view.message.textContent = friendly(error)
    } finally {
      loading = false
      refresh.disabled = false
      create.disabled = creating || !data
      if (view.shell.isConnected) render()
    }
  }
  search.addEventListener('input', render)
  await load()
  return view.dispose
}
