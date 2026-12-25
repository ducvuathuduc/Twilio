const element = id => document.getElementById(id)
const frames = JSON.parse(element('tour-data').textContent)
const steps = [...document.querySelectorAll('.guide li')]
const controls = element('tour-controls')
const back = element('tour-back')
const next = element('tour-next')
const hourLabel = hour => (hour % 12 || 12) + ':00 ' + (hour < 12 ? 'AM' : 'PM')
const initial = frames[0]
const approved = frames[3]

const stages = {
  draft: {
    title: '“Move West to noon.”',
    call: 'Call 1 · Yardline reads back the West proposal.',
    status: 'Awaiting approval',
    state: 'proposal',
    detail: 'West delivery · The schedule has not changed.',
    hours: [initial.west[0], 12],
    action: 'Interrupt the readback'
  },
  interrupt: {
    title: '“Wait, leave West alone.”',
    call: 'Call 1 · The caller interrupts the readback.',
    status: 'Approval cancelled',
    state: 'invalidated',
    detail: 'The first approval has been revoked. Both slots are unchanged.',
    action: 'Request 1:00 PM for East'
  },
  replace: {
    title: '“Move East to one PM.”',
    call: 'Call 1 · Yardline reads back the new proposal for East.',
    status: 'New approval required',
    state: 'proposal',
    detail: 'East delivery · The earlier approval cannot authorize this move.',
    hours: [initial.east[0], approved.east[0]],
    action: 'Simulate approval for East'
  },
  commit: {
    title: 'The call drops',
    call: 'Call 1 · The caller approved after the full readback.',
    status: 'Receipt playback unconfirmed',
    state: 'unknown',
    detail: 'East moved and the ledger saved one receipt. The line dropped before it played.',
    hours: [initial.east[0], approved.east[0]],
    action: 'Simulate redial and lookup'
  },
  recover: {
    title: 'Receipt recovered',
    call: 'Call 2 · An authenticated caller checks the exact reference.',
    status: 'Verified receipt',
    state: 'receipt',
    detail: 'East moved. West kept its slot. The lookup recovered the existing receipt.',
    hours: [initial.east[0], approved.east[0]],
    action: 'Restart walkthrough'
  }
}

let index = 0

function show(position) {
  const frame = frames[position]
  const stage = stages[frame.event]
  index = position
  element('tour-progress').textContent = 'Step ' + (position + 1) + ' of ' + frames.length
  element('call-title').textContent = stage.title
  element('call-detail').textContent = stage.call
  element('call-display').dataset.state = stage.state
  element('change').dataset.state = stage.state
  element('change-status').textContent = stage.status
  const suffix = frame.event === 'recover' && frame.suffix ? ' · Receipt …' + frame.suffix : ''
  element('change-info').textContent = 'Reference ' + frame.revision + suffix + '. ' + stage.detail
  element('change-times').hidden = !stage.hours
  if (stage.hours) {
    element('old-slot').textContent = hourLabel(stage.hours[0])
    element('new-slot').textContent = hourLabel(stage.hours[1])
  }
  for (const site of ['west', 'east']) {
    const [hour, version] = frame[site]
    const order = element('tour-' + site)
    const time = order.querySelector('time')
    time.dateTime = String(hour).padStart(2, '0') + ':00'
    time.textContent = hourLabel(hour)
    order.querySelector('p').textContent = 'Version ' + version
  }
  steps.forEach((step, i) => {
    if (i === position) step.setAttribute('aria-current', 'step')
    else step.removeAttribute('aria-current')
  })
  back.hidden = position === 0
  next.textContent = stage.action
}

back.addEventListener('click', () => {
  show(index - 1)
  if (back.hidden) next.focus()
})
next.addEventListener('click', () => show((index + 1) % frames.length))
show(0)
controls.hidden = false
