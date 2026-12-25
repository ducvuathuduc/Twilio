const maxEntries = 60
const maxBytes = 200_000
const paths = {
  file: 'M5 3h8l6 6v12H5zM13 3v6h6m-11 4h8m-8 4h8',
  upload: 'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  copy: 'M8 8h12v12H8zM4 16V4h12',
}
const icon = (name) => '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="' + paths[name] + '"/></svg>'
const filename = (item) => {
  const name = item.name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
  return (name || 'assistant') + '-faq.json'
}
const serialize = (item) => JSON.stringify(item.entries, null, 2) + '\n'
const reference = (item) => 'assistant:' + item.id + '#v' + item.revision
const normalize = (text) => text.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim() || text.trim().toLowerCase()

function parseCsv(text) {
  const rows = []
  let row = []
  let value = ''
  let state = 'plain'
  const field = () => {
    row.push(value)
    value = ''
    state = 'plain'
  }
  const record = () => {
    field()
    if (row.some((entry) => entry.trim())) rows.push(row)
    row = []
  }
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (state === 'quoted') {
      if (char !== '"') value += char
      else if (text[i + 1] === '"') { value += '"'; i++ }
      else state = 'closed'
      continue
    }
    if (char === ',') field()
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++
      record()
    } else if (char === '"' && state === 'plain' && !value) {
      state = 'quoted'
    } else if (state === 'closed' || char === '"') {
      throw Error('Invalid CSV quoting.')
    } else value += char
  }
  if (state === 'quoted') throw Error('A quoted CSV field is not closed.')
  record()
  const header = rows.shift()?.map((value) => value.trim().toLowerCase())
  if (header?.length !== 2 || !header.includes('question') || !header.includes('answer')) {
    throw Error('CSV requires question and answer columns.')
  }
  return rows.map((record, index) => {
    if (record.length !== 2) throw Error('CSV record ' + (index + 2) + ' must contain two fields.')
    return {question: record[header.indexOf('question')], answer: record[header.indexOf('answer')]}
  })
}

function parseFile(name, input) {
  const text = input.replace(/^\uFEFF/u, '')
  let pairs
  if (/\.csv$/i.test(name)) pairs = parseCsv(text)
  else if (/\.json$/i.test(name)) {
    let value
    try { value = JSON.parse(text) }
    catch { throw Error('The JSON file is not valid.') }
    pairs = Array.isArray(value) ? value : value?.entries
  } else throw Error('Choose a JSON or CSV file.')
  if (!Array.isArray(pairs) || !pairs.length || pairs.length > maxEntries) throw Error('Include between 1 and 60 question and answer pairs.')
  const seen = new Set()
  return pairs.map((pair, index) => {
    const question = typeof pair?.question === 'string' ? pair.question.trim() : ''
    const answer = typeof pair?.answer === 'string' ? pair.answer.trim() : ''
    if (!question || question.length > 160 || !answer || answer.length > 350) {
      throw Error('Pair ' + (index + 1) + ' needs a question up to 160 characters and an answer up to 350.')
    }
    const key = normalize(question)
    if (seen.has(key)) throw Error('Pair ' + (index + 1) + ' repeats a question in this file.')
    seen.add(key)
    return {question, answer}
  })
}

function entriesList(entries) {
  return entries.map(({question, answer}) => {
    const item = document.createElement('li')
    const title = document.createElement('strong')
    const body = document.createElement('p')
    title.textContent = question
    body.textContent = answer
    item.append(title, body)
    return item
  })
}

export async function mountFiles(root, api,session={}) {
  const readOnly=session.role==='viewer'
  let {items} = await api('/assistants')
  let selected = items[0]?.id
  let pending
  let busy = false
  let disposed = false
  let importVersion = 0
  root.classList.add('fu-ui')
  root.innerHTML = `
    <header class="fu-header"><h1>${icon('file')} Files</h1>
      <button class="fu-button fu-primary" type="button" data-file="pick">${icon('upload')} Upload FAQ</button>
      <input type="file" data-file="input" accept=".json,.csv,application/json,text/csv" hidden>
    </header>
    <div class="fu-layout">
      <section class="fu-library" aria-label="FAQ files">
        <label class="fu-search">Search files<input type="search" data-file="search" placeholder="Search by file or assistant name"></label>
        <p class="fu-count" data-file="count"></p>
        <div class="fu-table" data-file="table">
          <div class="fu-columns" aria-hidden="true"><span>Name</span><span>Size</span><span>Version</span></div>
          <div data-file="rows"></div>
        </div>
        <p class="fu-empty" data-file="empty"></p>
        <button type="button" class="fu-drop" data-file="drop">${icon('upload')}
          <span><strong>Choose or drop a file</strong><small>JSON or CSV with question and answer pairs</small></span>
        </button>
        <p role="status" data-file="status" class="fu-status"></p>
      </section>
      <section class="fu-inspector" aria-label="File details" data-file="details">
        <header class="fu-panel-head"><h2 data-file="title"></h2>
          <button type="button" class="fu-button fu-icon" aria-label="Download file" data-file="download">${icon('download')}</button>
          <button type="button" class="fu-button fu-icon" aria-label="Copy file reference" data-file="copy">${icon('copy')}</button>
        </header>
        <dl class="fu-meta" data-file="meta"></dl>
        <h3>Knowledge preview</h3>
        <ol class="fu-entries" data-file="entries"></ol>
      </section>
      <section class="fu-inspector fu-review" aria-label="Review import" data-file="review" hidden>
        <header class="fu-panel-head"><div><h2>Review import</h2><p data-file="source"></p></div></header>
        <label class="fu-target">Append to assistant<select data-file="target"></select></label>
        <p class="fu-review-hint">Saving appends these pairs to the current FAQ and creates a new version.</p>
        <ol class="fu-entries" data-file="preview"></ol>
        <div class="fu-review-actions">
          <button class="fu-button" type="button" data-file="cancel">Cancel</button>
          <button class="fu-button fu-primary" type="button" data-file="append">Append and save</button>
        </div>
        <p data-file="review-status" role="status" class="fu-status"></p>
      </section>
    </div>`
  const get = (key) => root.querySelector('[data-file="' + key + '"]')
  const selectedItem = () => items.find(({id}) => id === selected)
  const size = (item) => {
    const bytes = new TextEncoder().encode(serialize(item)).length
    return bytes < 1024 ? bytes + ' B' : (bytes / 1024).toFixed(1) + ' KB'
  }
  function fields(item) {
    const definitions = [['Assistant', item.name], ['Type', 'JSON'], ['Size', size(item)], ['Version', String(item.revision)], ['Reference', reference(item)]]
    get('meta').replaceChildren(...definitions.flatMap(([label, value]) => {
      const term = document.createElement('dt')
      const definition = document.createElement('dd')
      term.textContent = label
      definition.textContent = value
      return [term, definition]
    }))
  }
  function render() {
    const query = get('search').value.trim().toLowerCase()
    const filtered = items.filter((item) => filename(item).includes(query) || item.name.toLowerCase().includes(query))
    get('count').textContent = filtered.length + (filtered.length === 1 ? ' file' : ' files')
    get('table').hidden = !filtered.length
    get('empty').hidden = filtered.length > 0
    get('empty').textContent = items.length ? 'No matching files.' : 'Save an assistant to create its FAQ file.'
    get('pick').disabled = get('drop').disabled = busy || !items.length
    get('pick').hidden = get('drop').hidden = readOnly
    get('rows').replaceChildren(...filtered.map((item) => {
      const row = document.createElement('button')
      row.type = 'button'
      row.className = 'fu-row'
      row.disabled = busy
      row.setAttribute('aria-pressed', String(item.id === selected))
      row.innerHTML = '<span class="fu-filename">' + icon('file') + '<strong></strong></span><span></span><span></span>'
      row.querySelector('strong').textContent = filename(item)
      row.children[1].textContent = size(item)
      row.children[2].textContent = 'v' + item.revision
      row.onclick = () => {
        selected = item.id
        if (pending) get('target').value = item.id
        render()
        get('rows').querySelector('[aria-pressed=true]')?.focus()
      }
      return row
    }))
    const item = selectedItem()
    get('details').hidden = !item || Boolean(pending)
    get('review').hidden = !pending
    if (item) {
      get('title').textContent = filename(item)
      fields(item)
      get('entries').replaceChildren(...entriesList(item.entries))
    }
    if (pending) renderReview()
  }
  function renderReview() {
    const target = items.find(({id}) => id === get('target').value)
    const existing = new Set(target?.entries.map(({question}) => normalize(question)))
    let problem = ''
    if (!target) problem = 'Select a saved assistant.'
    else if (target.entries.length + pending.entries.length > maxEntries) problem = 'This assistant would exceed 60 questions.'
    else if (pending.entries.some(({question}) => existing.has(normalize(question)))) problem = 'The file repeats a question already saved in this assistant.'
    get('append').disabled = busy || Boolean(problem)
    get('cancel').disabled = get('target').disabled = busy
    get('review-status').textContent = problem || pending.entries.length + ' new pairs · ' + (target.entries.length + pending.entries.length) + ' total'
  }
  function report(message, failed = false) {
    get('status').textContent = message
    get('status').classList.toggle('fu-error', failed)
  }
  async function read(file) {
    if (readOnly || busy || !file || !items.length) return
    const version = ++importVersion
    try {
      if (file.size > maxBytes) throw Error('The file exceeds 200 KB.')
      const entries = parseFile(file.name, await file.text())
      if (disposed || version !== importVersion || busy) return
      pending = {entries}
      get('source').textContent = file.name
      get('target').replaceChildren(...items.map(({id, name}) => new Option(name, id)))
      get('target').value = selected
      get('preview').replaceChildren(...entriesList(entries))
      report('')
      render()
      get('target').focus()
    } catch (error) {
      if (!disposed && version === importVersion) report(error.message || 'The file could not be read.', true)
    }
  }

  get('search').oninput = render
  get('pick').onclick = get('drop').onclick = () => get('input').click()
  get('input').onchange = (event) => {
    const file = event.currentTarget.files[0]
    event.currentTarget.value = ''
    read(file)
  }
  root.ondragover = (event) => { event.preventDefault(); root.classList.add('fu-drag') }
  root.ondragleave = (event) => { if (!root.contains(event.relatedTarget)) root.classList.remove('fu-drag') }
  root.ondrop = (event) => {
    event.preventDefault()
    root.classList.remove('fu-drag')
    if (event.dataTransfer.files.length !== 1) return report('Choose one file to review at a time.', true)
    read(event.dataTransfer.files[0])
  }
  get('target').onchange = renderReview
  get('cancel').onclick = () => { pending = null; importVersion++; render(); get('pick').focus() }
  get('append').onclick = async () => {
    const target = items.find(({id}) => id === get('target').value)
    if (!pending || !target || get('append').disabled) return
    const {id, revision, name, voice, greeting, fallback, entries} = target
    busy = true
    render()
    get('review-status').textContent = 'Saving…'
    try {
      const result = await api('/assistants', {id, revision, name, voice, greeting, fallback, entries: entries.concat(pending.entries)})
      if (disposed) return
      items = result.items
      selected = result.selected
      pending = null
      report('FAQ saved. The new version is ready.')
    } catch (error) {
      if (!disposed) report(/conflict|revision|stale/i.test(error.message) ?
        'The assistant changed during review. Reopen Files, then import against the latest version.' :
        'Could not save the FAQ. Check the entries and try again.', true)
    } finally {
      busy = false
      if (!disposed) render()
    }
  }
  get('download').onclick = () => {
    const item = selectedItem()
    if (!item) return
    const url = URL.createObjectURL(new Blob([serialize(item)], {type: 'application/json'}))
    const link = document.createElement('a')
    link.href = url
    link.download = filename(item)
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  get('copy').onclick = async () => {
    const item = selectedItem()
    if (!item) return
    try {
      await navigator.clipboard.writeText(reference(item))
      report('Reference copied.')
    } catch { report('Select the reference in the details to copy it.', true) }
  }
  render()
  return () => {
    disposed = true
    root.ondragover = root.ondragleave = root.ondrop = null
  }
}
