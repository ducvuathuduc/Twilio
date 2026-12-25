import { mountDesk, message } from './desk.mjs'

const get = id => document.getElementById(id)
let session = 0
let token = ''

async function api(resource, signal) {
  const path = resource === 'health' ? '/health' : '/api/' + resource
  const response = await fetch(path, { signal, headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error?.code ?? 'request_failed')
  return body
}

function lock(reason = '') {
  session++
  token = ''
  desk.clear()
  get('access').hidden = false
  get('access-error').textContent = reason
  get('access-token').focus()
}

const rejected = 'The operator token was not accepted.'
const desk = mountDesk(api, () => lock(rejected))

get('sign-in').addEventListener('submit', async event => {
  event.preventDefault()
  const generation = ++session
  token = get('access-token').value
  get('access-token').value = ''
  get('access-error').textContent = ''
  try {
    await api('health')
    if (generation !== session) return
    get('access').hidden = true
    desk.open()
  } catch (error) {
    if (generation !== session) return
    token = ''
    get('access-error').textContent = error.message === 'unauthorized' ? rejected : message(error)
  }
})
get('lock').addEventListener('click', () => lock())
get('refresh').addEventListener('click', desk.refresh)
setInterval(() => {
  if (token && document.visibilityState === 'visible' && !get('workspace').hidden) desk.refresh()
}, 10000)
