const supported = new Set(['Savannah', 'Jameson', 'Cathy', 'Jo', 'Dorothy', 'Henry', 'Kira', 'Jordan'])
const canEdit = new Set(['owner', 'admin', 'editor'])

export function libraryVoices(voices, query = '') {
  const search = query.trim().toLowerCase()
  return [...new Set(voices)]
    .filter(name => supported.has(name) && (name + ' Cartesia English').toLowerCase().includes(search))
    .sort((a, b) => a.localeCompare(b, 'en'))
}

export function voiceChange(snapshot, assistantId, voice) {
  const assistant = snapshot.items.find(item => item.id === assistantId)
  if (!assistant || assistant.voice === voice || !libraryVoices(snapshot.voices).includes(voice))
    throw Error('invalid_voice_change')
  const { id, revision, name, greeting, fallback, entries } = assistant
  // The store preserves the existing launch settings if omitted.
  return { id, revision, name, greeting, fallback, entries, voice }
}

export async function mountVoiceLibrary(root, api, session) {
  const editable = canEdit.has(session?.role)
  let snapshot = await api('/assistants')
  let selected = libraryVoices(snapshot.voices)[0]
  let pending
  let saving = false
  let disposed = false
  root.classList.add('voice-library')
  root.innerHTML = `
    <header class="vl-header">
      <h1>Voice library</h1>
      <p>Listen to Cartesia voices and choose one for an English assistant.</p>
    </header>
    <div class="vl-content">
      <section aria-label="Available voices">
        <label class="vl-search">Search voices
          <input type="search" placeholder="Search by name" autocomplete="off">
        </label>
        <ul class="vl-grid"></ul>
        <p class="vl-empty" hidden></p>
      </section>
      <section class="vl-selection" aria-label="Selected voice" hidden>
        <h2 tabindex="-1"></h2>
        <p>Cartesia · English</p>
        <button class="vl-preview" type="button">Play sample</button>
        <audio preload="none" controls hidden></audio>
        <div class="vl-assignment" hidden>
          <label>Assistant <select></select></label>
          <button class="vl-primary vl-review" type="button">Review change</button>
        </div>
        <p class="vl-access-note" hidden></p>
        <p class="vl-status" role="status"></p>
      </section>
    </div>
    <dialog class="vl-dialog" aria-labelledby="vl-dialog-heading">
      <h2 id="vl-dialog-heading">Change assistant voice?</h2>
      <p class="vl-changes"></p>
      <p class="vl-error" role="alert"></p>
      <div class="vl-dialog-actions">
        <button type="button" class="vl-cancel">Cancel</button>
        <button type="button" class="vl-primary vl-save">Save new version</button>
      </div>
    </dialog>`

  const find = selector => root.querySelector(selector)
  const search = find('input')
  const grid = find('.vl-grid')
  const empty = find('.vl-empty')
  const selection = find('.vl-selection')
  const preview = find('.vl-preview')
  const audio = find('audio')
  const assistants = find('select')
  const assignment = find('.vl-assignment')
  const review = find('.vl-review')
  const accessNote = find('.vl-access-note')
  const dialog = find('dialog')
  const dialogError = find('.vl-error')
  const cancel = find('.vl-cancel')
  const save = find('.vl-save')
  const status = find('.vl-status')

  function stopSample() {
    audio.pause()
    audio.removeAttribute('src')
    audio.hidden = true
    audio.load()
  }

  function updateAssignment() {
    const assistant = snapshot.items.find(item => item.id === assistants.value)
    review.disabled = !assistant || assistant.voice === selected || saving
    review.textContent = assistant?.voice === selected ? 'Voice already assigned' : 'Review change'
  }

  function render() {
    const list = libraryVoices(snapshot.voices, search.value)
    grid.replaceChildren()
    empty.hidden = list.length > 0
    empty.textContent = search.value.trim() ? 'No voices match your search.' : 'No voices are available in this workspace.'
    selection.hidden = !selected
    for (const name of list) {
      const li = document.createElement('li')
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('aria-pressed', String(name === selected))
      const initials = document.createElement('span')
      initials.className = 'vl-initial'
      initials.setAttribute('aria-hidden', 'true')
      initials.textContent = name[0]
      const title = document.createElement('strong')
      title.textContent = name
      button.append(initials, title)
      button.onclick = () => {
        if (selected === name) return
        selected = name
        status.textContent = ''
        stopSample()
        render()
        if (matchMedia('(max-width: 790px)').matches) {
          selection.querySelector('h2').focus({preventScroll:true})
          selection.scrollIntoView({block:'nearest'})
        } else {
          grid.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true})
        }
      }
      li.append(button)
      grid.append(li)
    }
    if (!selected) return
    selection.querySelector('h2').textContent = selected
    const previous = assistants.value
    assistants.replaceChildren(...snapshot.items.map(item =>
      new Option(item.name + ' · v' + item.revision, item.id)))
    if (snapshot.items.some(item => item.id === previous)) assistants.value = previous
    assignment.hidden = !editable || !snapshot.items.length
    accessNote.hidden = !assignment.hidden
    accessNote.textContent = editable ? 'Create an assistant to assign a voice.' : 'Editors can assign a voice to an assistant.'
    updateAssignment()
  }

  search.oninput = render
  assistants.onchange = updateAssignment
  preview.onclick = async () => {
    const voice = selected
    if (!voice) return
    status.textContent = ''
    if (audio.hidden) {
      audio.src = '/voice-' + voice.toLowerCase() + '.m4a'
      audio.hidden = false
    }
    if (!audio.paused) return audio.pause()
    try {
      await audio.play()
    } catch {
      if (!disposed && voice === selected) status.textContent = 'Could not play the sample. Try again.'
    }
  }
  function syncPlayback() {
    preview.textContent = audio.paused || audio.ended ? 'Play sample' : 'Pause sample'
  }
  for (const event of ['play', 'pause', 'ended', 'emptied']) audio.addEventListener(event, syncPlayback)
  audio.onerror = () => { status.textContent = 'Audio preview is unavailable.' }

  review.onclick = () => {
    if (!editable || saving || review.disabled) return
    pending = voiceChange(snapshot, assistants.value, selected)
    find('.vl-changes').textContent = pending.name + ' · v' + pending.revision + ' → v' +
      (pending.revision + 1) + ' with ' + pending.voice + '.'
    dialogError.textContent = ''
    dialog.showModal()
  }
  cancel.onclick = () => dialog.close()
  dialog.oncancel = event => { if (saving) event.preventDefault() }
  dialog.onclose = () => { pending = undefined }
  save.onclick = async () => {
    if (!editable || !pending || saving) return
    const update = pending
    saving = save.disabled = cancel.disabled = true
    dialogError.textContent = ''
    try {
      const next = await api('/assistants', update)
      if (disposed) return
      snapshot = next
      dialog.close()
      render()
      status.textContent = update.voice + ' is now assigned to ' + update.name + '.'
    } catch (error) {
      if (disposed) return
      if (error.message === 'stale_revision') {
        pending = undefined
        try {
          const latest = await api('/assistants')
          if (disposed) return
          snapshot = latest
          dialog.close()
          render()
          status.textContent = 'The assistant changed. Review the current version before saving.'
        } catch {
          if (!disposed) dialogError.textContent = 'Close this dialog and reopen Voice library to load the current version.'
        }
      } else dialogError.textContent = 'Could not save this change. Try again.'
    } finally {
      saving = cancel.disabled = false
      save.disabled = !pending && dialog.open
      if (!disposed) updateAssignment()
    }
  }
  render()

  return () => {
    disposed = true
    stopSample()
    dialog.close()
  }
}
