import { studioTranslator } from './studio-language.mjs'

const voiceVi = Object.freeze({
  "Voice library": "Thư viện giọng nói",
  "Choose a voice for your assistant.": "Nghe thử và chọn giọng cho trợ lý.",
  "Available voices": "Giọng nói có sẵn",
  "Search voices": "Tìm giọng nói",
  "Search by name": "Tìm theo tên",
  "Selected voice": "Giọng đã chọn",
  "Cartesia · English": "Cartesia · Tiếng Anh",
  "Play sample": "Nghe mẫu",
  "Pause sample": "Tạm dừng",
  "Assistant": "Trợ lý",
  "Review change": "Xem thay đổi",
  "Change assistant voice?": "Đổi giọng của trợ lý?",
  "Cancel": "Hủy",
  "Save new version": "Lưu phiên bản mới",
  "Voice already assigned": "Trợ lý đang dùng giọng này",
  "No voices match your search.": "Không tìm thấy giọng nói phù hợp.",
  "No voices are available in this workspace.": "Không gian làm việc này chưa có giọng nói.",
  "Create an assistant to assign a voice.": "Tạo một trợ lý để gán giọng nói.",
  "Editors can assign a voice to an assistant.": "Cần quyền chỉnh sửa để gán giọng nói.",
  "Could not play the sample. Try again.": "Không phát được mẫu. Hãy thử lại.",
  "Audio preview is unavailable.": "Không có bản nghe thử.",
  "The assistant changed. Review the current version before saving.": "Trợ lý đã thay đổi. Hãy kiểm tra phiên bản hiện tại trước khi lưu.",
  "Close this dialog and reopen Voice library to load the current version.": "Đóng cửa sổ này và mở lại Thư viện giọng nói để tải phiên bản hiện tại.",
  "Could not save this change. Try again.": "Không lưu được thay đổi. Hãy thử lại."
})

const vietnamese = 'Tiếng Việt'
function assigned(snapshot,assistant){
  const locale=snapshot.settings?.[assistant.id]?.locale??'en-US'
  return locale==='vi-VN'?vietnamese:locale==='en-US'?assistant.voice:null
}
const supported = new Set(['Savannah', 'Jameson', 'Cathy', 'Jo', 'Dorothy', 'Henry', 'Kira', 'Jordan'])
const canEdit = new Set(['owner', 'admin', 'editor'])

export function libraryVoices(voices, query = '') {
  const search = query.trim().toLowerCase()
  return [...new Set([...voices,vietnamese])]
    .filter(name => name===vietnamese ? 'tiếng việt tieng viet vietnamese vi-vn cartesia'.includes(search) : supported.has(name) && (name + ' Cartesia English').toLowerCase().includes(search))
    .sort((a, b) => a.localeCompare(b, 'en'))
}

export function voiceChange(snapshot, assistantId, voice) {
  const assistant = snapshot.items.find(item => item.id === assistantId)
  if (!assistant || assigned(snapshot,assistant) === voice || !libraryVoices(snapshot.voices).includes(voice))
    throw Error('invalid_voice_change')
  const { id, revision, name, greeting, fallback, entries } = assistant
  const settings=snapshot.settings?.[id]
  const locale=voice===vietnamese?'vi-VN':'en-US'
  const update={id, revision, name, greeting, fallback, entries, voice:voice===vietnamese?assistant.voice:voice}
  if(locale!==(settings?.locale??'en-US'))update.settings={locale,industry:settings?.industry??'general'}
  return update
}

export async function mountVoiceLibrary(root, api, session) {
  const t = studioTranslator(session?.locale, voiceVi)
  const editable = canEdit.has(session?.role)
  let snapshot = await api('/assistants')
  let selected = libraryVoices(snapshot.voices)[0]
  let pending
  let saving = false
  let disposed = false
  root.classList.add('voice-library')
  root.innerHTML = `
    <header class="vl-header">
      <h1>${t("Voice library")}</h1>
      <p>${t("Choose a voice for your assistant.")}</p>
    </header>
    <div class="vl-content">
      <section aria-label="${t("Available voices")}">
        <label class="vl-search">${t("Search voices")}
          <input type="search" placeholder="${t("Search by name")}" autocomplete="off">
        </label>
        <ul class="vl-grid"></ul>
        <p class="vl-empty" hidden></p>
      </section>
      <section class="vl-selection" aria-label="${t("Selected voice")}" hidden>
        <h2 tabindex="-1"></h2>
        <p>${t("Cartesia · English")}</p>
        <button class="vl-preview" type="button">${t("Play sample")}</button>
        <audio preload="none" controls hidden></audio>
        <div class="vl-assignment" hidden>
          <label>Assistant <select></select></label>
          <button class="vl-primary vl-review" type="button">${t("Review change")}</button>
        </div>
        <p class="vl-access-note" hidden></p>
        <p class="vl-status" role="status"></p>
      </section>
    </div>
    <dialog class="vl-dialog" aria-labelledby="vl-dialog-heading">
      <h2 id="vl-dialog-heading">${t("Change assistant voice?")}</h2>
      <p class="vl-changes"></p>
      <p class="vl-error" role="alert"></p>
      <div class="vl-dialog-actions">
        <button type="button" class="vl-cancel">${t("Cancel")}</button>
        <button type="button" class="vl-primary vl-save">${t("Save new version")}</button>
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
    review.disabled = !assistant || assigned(snapshot,assistant) === selected || saving
    review.textContent = assistant && assigned(snapshot,assistant) === selected ? t("Voice already assigned") : t("Review change")
  }

  function render() {
    const list = libraryVoices(snapshot.voices, search.value)
    if(!list.includes(selected)){
      stopSample()
      selected=list[0]
    }
    grid.replaceChildren()
    empty.hidden = list.length > 0
    empty.textContent = search.value.trim() ? t("No voices match your search.") : t("No voices are available in this workspace.")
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
    selection.querySelector('p').textContent=selected===vietnamese?'Cartesia · vi-VN':t("Cartesia · English")
    const previous = assistants.value
    assistants.replaceChildren(...snapshot.items.map(item =>
      new Option(item.name + ' · v' + item.revision, item.id)))
    if (snapshot.items.some(item => item.id === previous)) assistants.value = previous
    assignment.hidden = !editable || !snapshot.items.length
    accessNote.hidden = !assignment.hidden
    accessNote.textContent = editable ? t("Create an assistant to assign a voice.") : t("Editors can assign a voice to an assistant.")
    updateAssignment()
  }

  search.oninput = render
  assistants.onchange = updateAssignment
  preview.onclick = async () => {
    const voice = selected
    if (!voice) return
    status.textContent = ''
    if (audio.hidden) {
      audio.src = voice===vietnamese?'/voice-vi.m4a':'/voice-' + voice.toLowerCase() + '.m4a'
      audio.hidden = false
    }
    if (!audio.paused) return audio.pause()
    try {
      await audio.play()
    } catch {
      if (!disposed && voice === selected) status.textContent = t("Could not play the sample. Try again.")
    }
  }
  function syncPlayback() {
    preview.textContent = audio.paused || audio.ended ? t("Play sample") : t("Pause sample")
  }
  for (const event of ['play', 'pause', 'ended', 'emptied']) audio.addEventListener(event, syncPlayback)
  audio.onerror = () => { status.textContent = t("Audio preview is unavailable.") }

  review.onclick = () => {
    if (!editable || saving || review.disabled) return
    pending = voiceChange(snapshot, assistants.value, selected)
    find('.vl-changes').textContent = pending.name + ' · v' + pending.revision + ' → v' +
      (pending.revision + 1) + ' · ' + selected
    if(pending.settings)find('.vl-changes').textContent+=session.locale==='vi'
      ? ' · Đổi ngôn ngữ thoại. Giữ nguyên lời chào và nội dung đã lưu.'
      : ' · Changes speech language. Saved greeting and answers stay unchanged.'
    dialogError.textContent = ''
    dialog.showModal()
  }
  cancel.onclick = () => dialog.close()
  dialog.oncancel = event => { if (saving) event.preventDefault() }
  dialog.onclose = () => { pending = undefined }
  save.onclick = async () => {
    if (!editable || !pending || saving) return
    const update = pending, label=selected
    saving = save.disabled = cancel.disabled = true
    dialogError.textContent = ''
    try {
      const next = await api('/assistants', update)
      if (disposed) return
      snapshot = next
      dialog.close()
      render()
      status.textContent = session?.locale === 'vi'
        ? update.name + ' hiện dùng giọng ' + label + '.'
        : label + ' is now assigned to ' + update.name + '.'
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
          status.textContent = t("The assistant changed. Review the current version before saving.")
        } catch {
          if (!disposed) dialogError.textContent = t("Close this dialog and reopen Voice library to load the current version.")
        }
      } else dialogError.textContent = t("Could not save this change. Try again.")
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
