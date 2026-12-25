import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { randomBytes, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createStaffPhone } from '../harness/manage/staff-ui.mjs'
import { createStaffTokenIssuer } from '../harness/manage/staff-token.mjs'
import { createManagement } from '../harness/manage/server.mjs'
import { createSquad } from '../harness/manage/routing.mjs'

const organizationId = randomUUID()
const actor = { organizationId, role: 'admin' }
const config = {
  TWILIO_ACCOUNT_SID: 'AC' + randomBytes(16).toString('hex'),
  YARDLINE_STAFF_API_KEY_SID: 'SK' + randomBytes(16).toString('hex'),
  YARDLINE_STAFF_API_KEY_SECRET: randomBytes(16).toString('hex'),
  YARDLINE_STAFF_CLIENT_ROUTES: JSON.stringify({ [organizationId]: 'yardline_staff_org' })
}

test('staff token is scoped to the mapped organization and receives calls only', () => {
  const issue = createStaffTokenIssuer(config)
  assert.equal(issue.available(actor), true)
  const result = issue(actor)
  const payload = JSON.parse(Buffer.from(result.token.split('.')[1], 'base64url'))
  assert.deepEqual(payload.grants, {
    identity: 'yardline_staff_org', voice: { incoming: { allow: true } }
  })
  assert.equal(payload.sub, config.TWILIO_ACCOUNT_SID)
  assert.equal(payload.iss, config.YARDLINE_STAFF_API_KEY_SID)
  assert.equal(payload.exp - payload.iat, 180)
  for (const blocked of [{ ...actor, role: 'editor' }, { ...actor, organizationId: randomUUID() }]) {
    assert.equal(issue.available(blocked), false)
    assert.throws(() => issue(blocked), { code: 'staff_unavailable' })
  }
})

test('staff routing rejects ambiguous identities and invalid configuration', () => {
  for (const override of [
    { YARDLINE_STAFF_API_KEY_SECRET: '' },
    { YARDLINE_STAFF_CLIENT_ROUTES: '[1]' },
    { YARDLINE_STAFF_CLIENT_ROUTES: JSON.stringify({ [organizationId]: 'client:bad' }) },
    { YARDLINE_STAFF_CLIENT_ROUTES: JSON.stringify({ [organizationId]: 'shared', [randomUUID()]: 'shared' }) }
  ]) {
    assert.equal(createStaffTokenIssuer({ ...config, ...override }).available(actor), false)
  }
})

test('management mints tokens only for the signed-in private workspace', async t => {
  const token = randomBytes(32).toString('base64url')
  const server = createManagement({
    token, squad: createSquad(), staffEnv: {
      ...config, YARDLINE_STAFF_CLIENT_ROUTES: '{"default":"yardline_staff_default"}'
    }
  })
  await new Promise(done => server.listen(0, done))
  t.after(() => new Promise(done => server.close(done)))
  const origin = 'http://127.0.0.1:' + server.address().port
  const auth = { authorization: 'Bearer ' + token }
  const session = await fetch(origin + '/session', { headers: auth })
  assert.equal((await session.json()).staffReady, true)
  const request = (body, headers = {}) => fetch(origin + '/staff/token', {
    method: 'POST', body: JSON.stringify(body),
    headers: { origin, 'content-type': 'application/json', ...headers }
  })
  assert.equal((await request({})).status, 401)
  assert.equal((await request({ identity: 'someone_else' }, auth)).status, 409)
  const result = await request({}, auth)
  assert.equal(result.status, 200)
  assert.equal(result.headers.get('cache-control'), 'no-store')
  const { token: jwt, identity } = await result.json()
  assert.equal(identity, 'yardline_staff_default')
  assert.equal(JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url')).grants.identity, identity)
  const script = await fetch(origin + '/twilio-voice.min.js')
  assert.equal(script.status, 200)
  assert.match(script.headers.get('content-type'), /^text\/javascript/)
  await script.body.cancel()
})

function fixture(getToken = async () => ({ token: 'fixture' })) {
  let device
  const views = []
  class Device extends EventEmitter {
    constructor(token) {
      super()
      this.token = token
      device = this
    }
    register() { this.emit('registered') }
    updateToken(token) { this.token = token }
    destroy() { this.destroyed = true; this.emit('unregistered') }
  }
  class Call extends EventEmitter {
    accept() { this.emit('accept') }
    ignore() { this.ignored = true }
    disconnect() { this.emit('disconnect') }
    mute(value) { this.emit('mute', value) }
  }
  const phone = createStaffPhone({ getToken, getDevice: async () => Device, render: view => views.push(view), supported: () => true })
  return { phone, get device() { return device }, current: () => views.at(-1), Call }
}

test('staff control answers, mutes, disconnects and dismisses locally', async () => {
  const f = fixture()
  await f.phone.online()
  assert.equal(f.current().state, 'ready')
  const call = new f.Call()
  f.device.emit('incoming', call)
  assert.equal(f.current().state, 'ringing')
  f.phone.answer()
  assert.equal(f.current().state, 'active')
  f.phone.mute()
  assert.deepEqual(f.current(), { state: 'active', muted: true })
  f.phone.hangup()
  assert.equal(f.current().state, 'ended')
  const alternate = new f.Call()
  f.device.emit('incoming', alternate)
  f.phone.dismiss()
  assert.equal(alternate.ignored, true)
  assert.equal(f.current().state, 'ready')
  f.phone.dispose()
  assert.equal(f.device.destroyed, true)
})

test('closing a staff view prevents a late token response from bringing it online', async () => {
  const requested = Promise.withResolvers()
  const reply = Promise.withResolvers()
  const f = fixture(() => { requested.resolve(); return reply.promise })
  const connecting = f.phone.online()
  await requested.promise
  f.phone.offline()
  reply.resolve({ token: 'late fixture' })
  await connecting
  assert.equal(f.device, undefined)
  assert.equal(f.current().state, 'offline')
})

test('revoked staff credentials close the device on refresh', async () => {
  let attempts = 0
  const f = fixture(async () => {
    if (attempts++) throw Error('Session expired')
    return { token: 'first fixture' }
  })
  await f.phone.online()
  f.device.emit('tokenWillExpire')
  await Promise.resolve()
  assert.equal(f.device.destroyed, true)
  assert.equal(f.current().state, 'expired')
})
