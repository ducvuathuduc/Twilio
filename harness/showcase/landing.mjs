const guide = document.getElementById('call-guide')
if (guide) {
  const band = document.querySelector('.call-band')
  const shortcut = document.querySelector('[data-open-line]')
  const text = band.querySelector('b').lastChild
  const available = () => Date.now()<Date.parse(band.dataset.until)
  const update = () => {
    if (!available() && guide.open) guide.close()
    shortcut.hidden=!available()
    shortcut.parentElement.hidden=!available()
    text.textContent = available() ? ' '+band.dataset.dial : ' Play the call'
    band.href = available() ? '#call-guide' : '/calls'
  }
  update()
  setInterval(update,30000)
  shortcut.onclick = () => { if(available())guide.showModal() }
  if (location.hash==='#call-guide' && available())guide.showModal()
  guide.addEventListener('close',()=>{
    if(location.hash==='#call-guide')history.replaceState(null,'',location.pathname+location.search)
  })
  band.onclick = event => {
    update()
    if (!available()) return
    event.preventDefault()
    guide.showModal()
  }
  document.getElementById('dismiss-call').onclick = () => guide.close()
}

const stages = [
  ['request', 'A request for noon', 'The crew asks for a later delivery. Both times stay put until someone approves.',
    'Can you push the West pour back to noon?', 'West? Yeah, I’ve got you down for ten…', 'Awaiting keypad approval'],
  ['interrupt', 'West stays put', 'The caller cuts in. The first approval code stops working.',
    'Wait, wait. Sorry, I meant East.', 'West request withdrawn', 'First approval cancelled'],
  ['correct', 'East gets a new time', 'Yardline reads back the new time and confirms that West stays at ten.',
    'Can we do one this afternoon?', 'We’ll leave West at ten and move East from eleven to one.', 'Awaiting keypad approval'],
  ['approve', 'The line drops', 'The schedule changed. The caller missed the receipt.',
    'Approved on the keypad', 'Call disconnected', 'Receipt playback unconfirmed'],
  ['recover', 'The original receipt', 'The caller signs back in and enters reference two. The desk still shows one change.',
    'Hey, I lost you there. Are we good for one?', 'Yep, it went through. East is on for one.', 'One receipt verified']
]
const steps = [...document.querySelectorAll('[data-step]')]
const put = (id, text) => { document.getElementById(id).textContent = text }

function show(index) {
  const [stage,title,detail,caller,agent,status] = stages[index]
  document.querySelector('.scene').dataset.stage = stage
  put('reference', 'Reference #' + (index < 2 ? 1 : 2))
  put('story-title', title)
  put('story-detail', detail)
  put('east-time', index < 3 ? '11:00 AM' : '1:00 PM')
  put('call-detail', index === 4 ? 'Second call' : 'First call')
  put('caller', caller)
  put('agent', agent)
  put('call-status', status)
  put('step-announcement', title + '. ' + detail)
  steps.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)))
}

steps.forEach((button,index) => {
  button.addEventListener('click', () => show(index))
  button.addEventListener('keydown', event => {
    const n = steps.length
    const next = {ArrowLeft:(index+n-1)%n, ArrowRight:(index+1)%n, Home:0, End:n-1}[event.key]
    if (!Number.isInteger(next)) return
    event.preventDefault()
    steps[next].focus()
    show(next)
  })
})
