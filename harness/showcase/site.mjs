const menu = document.getElementById('menu')
const links = document.getElementById('links')
const groups = [...links.querySelectorAll('details')]
function closeGroups(except) {
  for (const group of groups) if (group !== except) group.open = false
}
function close() {
  menu.setAttribute('aria-expanded','false')
  closeGroups()
}
menu.onclick = () => {
  if (menu.getAttribute('aria-expanded') === 'true') close()
  else menu.setAttribute('aria-expanded','true')
}
for (const group of groups) {
  group.addEventListener('toggle', () => { if(group.open) closeGroups(group) })
}
document.addEventListener('click', e => {
  if (!e.target.closest('details')) closeGroups()
  if (!e.target.closest('.site-header') || e.target.closest('a')) close()
})
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return
  const active = groups.find(group=>group.open)
  if (menu.getAttribute('aria-expanded')==='true') menu.focus()
  else active?.querySelector('summary').focus()
  close()
})
const header = document.querySelector('.site-header')
new IntersectionObserver(([entry]) => header.classList.toggle('floating', !entry.isIntersecting))
  .observe(document.querySelector('.announcement'))
const choices = document.getElementById('choices')
document.getElementById('privacy').onclick = () => choices.showModal()
document.getElementById('done').onclick = () => choices.close()
document.getElementById('clear-drafts').onclick = () => {
  const status = choices.querySelector('[role=status]')
  try {
    sessionStorage.removeItem('yardline.drafts')
    sessionStorage.removeItem('yardline.sampleChats')
    status.textContent = 'Drafts and saved chats cleared.'
  } catch { status.textContent = 'Storage unavailable.' }
}
const motion = document.querySelector('.motion-control')
if (motion) motion.onclick = () => {
  const paused = document.body.classList.toggle('still')
  motion.title = paused ? 'Resume background motion' : 'Pause background motion'
  motion.setAttribute('aria-label',motion.title)
}
if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      entry.target.classList.add('entered')
      observer.unobserve(entry.target)
    }
  },{threshold:.08})
  document.querySelectorAll('.headline,.scene,.product-row,.controls,.outcomes,.case-study,.proof,.results,.transcript').forEach(el=>observer.observe(el))
}
function listen(audio) {
  const play = document.getElementById('play')
  const range = document.getElementById('seek')
  const elapsed = document.getElementById('elapsed')
  const error = document.getElementById('audio-error')
  const cues = [...document.querySelectorAll('[data-cue]')]
  const bars = [...document.querySelectorAll('.seek rect')]
  const clock = n => Math.floor(n / 60) + ':' + String(Math.floor(n%60)).padStart(2,'0')
  function update() {
    const duration = audio.duration || 37.18
    range.max = duration
    range.value = audio.currentTime
    elapsed.textContent = clock(audio.currentTime) + ' / ' + clock(duration)
    range.setAttribute('aria-valuetext',elapsed.textContent)
    play.setAttribute('aria-label', audio.paused ? 'Play sample call' : 'Pause sample call')
    play.classList.toggle('playing', !audio.paused)
    bars.forEach((bar,i) => bar.classList.toggle('played',i/bars.length < audio.currentTime/duration))
    const selected = cues.findLast(c => Number(c.dataset.cue) <= audio.currentTime + .02)
    for (const cue of cues) {
      if (cue === selected) cue.setAttribute('aria-current','true')
      else cue.removeAttribute('aria-current')
    }
  }
  const failed = () => { error.textContent = 'Audio unavailable. Read the transcript instead.' }
  function start() {
    error.textContent = ''
    audio.parentElement.classList.add('started')
    audio.play().catch(e => { if (e.name !== 'AbortError') failed() })
  }
  const chapter = document.getElementById('chapter')
  if (chapter) chapter.onchange = () => {
    const vietnamese=chapter.value==='vi'
    const dispatch=Number.isFinite(Number(chapter.value))
    const wave=JSON.parse(document.getElementById('call-waves').textContent)[vietnamese?'vi':dispatch?'dispatch':chapter.value]
    bars.forEach((bar,i)=>{
      bar.setAttribute('height',wave[i])
      bar.setAttribute('y',18-wave[i]/2)
    })
    const path=vietnamese?'/voice-vi.m4a':dispatch?'/dispatch.m4a':'/care-'+chapter.value+'.m4a'
    if(audio.getAttribute('src')!==path){
      audio.pause()
      audio.src=path
    }
    const transcript=audio.parentElement.querySelector('.transcript-link')
    transcript.href=vietnamese?'/assistants#voice=vi':dispatch?'/calls':'/businesses#sample-'+chapter.value
    transcript.textContent=vietnamese?'Tiếng Việt · Use this voice':dispatch?'Simulated call · 37 seconds':'Simulated call · Read transcript'
    audio.currentTime=dispatch?Number(chapter.value):0
    update()
    start()
  }
  range.oninput = () => { audio.currentTime = Number(range.value); update() }
  play.onclick = () => audio.paused ? start() : audio.pause()
  for (const cue of cues) cue.onclick = () => { audio.currentTime = Number(cue.dataset.cue); start() }
  for (const name of ['timeupdate','play','pause','ended','loadedmetadata','seeked']) audio.addEventListener(name,update)
  audio.onerror = failed
  if (audio.error) failed()
  update()
}
const audio = document.querySelector('.player audio')
if (audio) listen(audio)
