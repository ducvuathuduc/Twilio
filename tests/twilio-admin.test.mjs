import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTwilioAdmin } from '../src/operator/twilio-admin.mjs'

const accountSid = 'AC' + 'a'.repeat(32)
const numberSid = 'PN' + 'b'.repeat(32)
const keySid = 'SK' + 'c'.repeat(32)
const otherSid = 'SK' + 'd'.repeat(32)
const authToken = 'f'.repeat(32)
const publicOrigin = 'https://yardline.example'
const account = { sid: accountSid, type: 'Full', status: 'active', auth_token: authToken }
const alreadyBound = {
  sid: numberSid, account_sid: accountSid, phone_number: '+12025550121',
  friendly_name: 'Dispatch demo', capabilities: { voice: true },
  voice_url: publicOrigin + '/voice', voice_method: 'POST', voice_receive_mode: 'voice'
}
const oldHook = 'https://user:secret@old.example/private-route?token=sentinel'
const unbound = { ...alreadyBound, voice_url: oldHook, voice_method: 'GET' }
const managedKey = { sid: keySid, friendly_name: 'Yardline: Voice runner', date_created: '2026-12-24T00:00:00Z' }
const unmanagedKey = { sid: otherSid, friendly_name: 'Existing app', date_created: '2026-12-24T00:00:00Z' }

function mock(respond, options = {}) {
  const seen = []
  const admin = createTwilioAdmin({
    accountSid, authToken, publicOrigin, ...options,
    fetchImpl: async (url, init) => {
      assert.equal(init.redirect, 'error')
      assert.equal(init.headers.authorization, 'Basic ' + Buffer.from(accountSid + ':' + authToken).toString('base64'))
      const entry = { url: new URL(url), method: init.method, form: Object.fromEntries(init.body ?? []) }
      seen.push(entry)
      if (entry.url.pathname === '/2010-04-01/Accounts/' + accountSid + '.json') return Response.json(account)
      return respond(entry)
    }
  })
  return { admin, seen }
}

test('Twilio inventory reads only account-owned voice routes and redacts callback secrets', async () => {
  const numbers = [unbound, { ...alreadyBound, sid: 'PN' + 'd'.repeat(32), capabilities: { voice: false } }]
  const { admin, seen } = mock(({ url }) => {
    assert.equal(url.hostname, 'api.twilio.com')
    assert.equal(url.searchParams.get('PageSize'), '1000')
    return Response.json({ incoming_phone_numbers: numbers })
  }, { publicOrigin: '' })
  const result = await admin.listNumbers()
  assert.deepEqual(result.account, { type: 'Full', status: 'active' })
  assert.equal(result.gatewayUrl, null)
  assert.equal(result.numbers.length, 1)
  assert.equal(result.numbers[0].voiceUrl, 'https://old.example/…')
  assert.equal(result.numbers[0].route, 'webhook')
  assert.equal(result.numbers[0].canBind, false)
  assert.doesNotMatch(JSON.stringify(result), /secret|sentinel|private-route/)
  await assert.rejects(admin.bindNumber(numberSid, { confirm: numberSid, expectedRoute: result.numbers[0].routingVersion }), { code: 'gateway_origin_unconfigured' })
  assert.equal(seen.length, 2)
})

test('voice binding confirms the exact SID and routing snapshot then verifies the effective webhook', async () => {
  let current = unbound
  const { admin, seen } = mock(({ url, method, form }) => {
    if (url.pathname.endsWith('/IncomingPhoneNumbers.json')) return Response.json({ incoming_phone_numbers: [current] })
    if (method === 'POST') {
      assert.equal(url.pathname, '/2010-04-01/Accounts/' + accountSid + '/IncomingPhoneNumbers/' + numberSid + '.json')
      assert.deepEqual(form, { VoiceMethod: 'POST', VoiceUrl: publicOrigin + '/voice' })
      current = alreadyBound
    }
    return Response.json(current)
  }, { allowedPhoneNumberSid: numberSid })
  const [number] = (await admin.listNumbers()).numbers
  assert.equal(number.canBind, true)
  await assert.rejects(admin.bindNumber(numberSid, { confirm: 'other', expectedRoute: number.routingVersion }), { code: 'confirmation_required' })
  await assert.rejects(admin.bindNumber(numberSid, { confirm: numberSid, expectedRoute: '0'.repeat(64) }), { code: 'routing_changed' })
  const result = await admin.bindNumber(numberSid, { confirm: numberSid, expectedRoute: number.routingVersion })
  assert.equal(result.number.assigned, true)
  assert.equal(result.number.canBind, false)
  assert.equal(result.number.voiceMethod, 'POST')
  assert.equal(seen.filter(entry => entry.method === 'POST').length, 1)
  assert.equal(seen.at(-1).method, 'GET')
})

test('voice binding leaves TwiML Application and trunk precedence intact', async () => {
  for (const override of [{ voice_application_sid: 'AP' + 'a'.repeat(32) }, { trunk_sid: 'TK' + 'b'.repeat(32) }]) {
    const current = { ...alreadyBound, ...override }
    const { admin, seen } = mock(({ url }) => Response.json(url.pathname.endsWith('/IncomingPhoneNumbers.json')
      ? { incoming_phone_numbers: [current] } : current))
    const [item] = (await admin.listNumbers()).numbers
    assert.equal(item.assigned, false)
    await assert.rejects(admin.bindNumber(item.sid, { confirm: item.sid, expectedRoute: item.routingVersion }), { code: 'routing_override' })
    assert(seen.every(entry => entry.method === 'GET'))
  }
})

test('key management creates a standard key and reveals its secret only in the create response', async () => {
  const { admin, seen } = mock(({ url, method, form }) => {
    assert.equal(url.origin, 'https://iam.twilio.com')
    if (method === 'POST') {
      assert.equal(url.pathname, '/v1/Keys')
      assert.deepEqual(form, { AccountSid: accountSid, FriendlyName: 'Yardline: Voice runner' })
      return Response.json({ ...managedKey, secret: 'provider-secret' }, { status: 201 })
    }
    if (method === 'DELETE') {
      assert.equal(url.pathname, '/v1/Keys/' + keySid)
      return new Response(null, { status: 204 })
    }
    assert.equal(url.searchParams.get('AccountSid'), accountSid)
    return Response.json({ keys: [{ ...managedKey, secret: 'unexpected-secret' }, unmanagedKey] })
  })
  const listed = await admin.listKeys()
  assert.equal(listed.keys[0].friendlyName, 'Voice runner')
  assert.equal(listed.keys[0].canRevoke, true)
  assert.equal(listed.keys[1].canRevoke, false)
  assert.doesNotMatch(JSON.stringify(listed), /secret/)
  await assert.rejects(admin.createKey({ friendlyName: ' ' }), { code: 'invalid_key_name' })
  const result = await admin.createKey({ friendlyName: 'Voice runner' })
  assert.equal(result.secret, 'provider-secret')
  assert.equal(result.key.keyType, 'standard')
  await assert.rejects(admin.revokeKey(keySid, { confirm: otherSid }), { code: 'confirmation_required' })
  await assert.rejects(admin.revokeKey(otherSid, { confirm: otherSid }), { code: 'key_out_of_scope' })
  assert.deepEqual(await admin.revokeKey(keySid, { confirm: keySid }), { sid: keySid, revoked: true })
  assert.equal(seen.filter(entry => entry.method === 'DELETE').length, 1)
})

test('pagination confines requests carrying credentials to the same Twilio resource and account', async () => {
  const { admin, seen } = mock(({ url }) => Response.json(url.searchParams.has('PageToken')
    ? { keys: [unmanagedKey] }
    : { keys: [managedKey], meta: { next_page_url: 'https://iam.twilio.com/v1/Keys?AccountSid=' + accountSid + '&PageToken=cursor' } }))
  assert.equal((await admin.listKeys()).keys.length, 2)
  assert.equal(seen.length, 2)

  for (const next_page_url of ['https://wrong.example/v1/Keys', 'https://iam.twilio.com/v1/Keys?AccountSid=other']) {
    const { admin: rejected, seen: requests } = mock(() => Response.json({ keys: [], meta: { next_page_url } }))
    await assert.rejects(rejected.listKeys(), { code: 'invalid_twilio_response' })
    assert.equal(requests.length, 1)
  }
})

test('provider errors omit Twilio response data and failed mutations never retry automatically', async () => {
  const { admin } = mock(() => new Response('private error value', { status: 401 }))
  await assert.rejects(admin.listKeys(), { status: 503, code: 'twilio_credentials_rejected', message: 'twilio_credentials_rejected' })
  const { admin: unavailable, seen } = mock(() => { throw Error('contains upstream details') })
  await assert.rejects(unavailable.createKey({ friendlyName: 'Integration' }), { code: 'twilio_mutation_uncertain' })
  assert.equal(seen.filter(entry => entry.method === 'POST').length, 1)
})
