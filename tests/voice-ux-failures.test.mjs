import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { Engine } from '../src/engine.mjs'
import { reason } from '../src/reason.mjs'
import { Relay } from '../src/relay.mjs'
import { route } from '../src/route.mjs'

function modelReply(site, hour) {
  const decision = {
    type: 'propose', site, hour, order: site, date: 'same_day', ambiguity: false,
    missing: [], reason: null, scope: 'single'
  }
  return {
    ok: true,
    json: async () => ({
      status: 'completed',
      output: [{
        type: 'message', role: 'assistant', status: 'completed',
        content: [{ type: 'output_text', text: JSON.stringify(decision) }]
      }]
    })
  }
}

function call(t, { locale = 'en-US', request } = {}) {
  const path = 'file:' + randomUUID() + '?mode=memory&cache=shared'
  const pin = String(randomInt(100000, 1000000))
  const engine = new Engine({ path, pin })
  const reader = new DatabaseSync(path)
  const relay = new Relay(engine, (text, signal, context) => reason(text, {
    ...context, signal, directRequests: true,
    ...(request && { apiKey: 'offline-fixture', request })
  }), { locale, phoneReadback: true })
  t.after(() => { reader.close(); relay.close() })

  const keys = async digits => {
    let response
    for (const digit of digits) response = await relay.receive({ type: 'dtmf', digit })
    return response
  }
  return {
    relay, keys,
    authenticate: () => keys(pin),
    say: voicePrompt => relay.receive({ type: 'prompt', last: true, voicePrompt }),
    play: value => relay.receive({ type: 'info', name: 'tokensPlayed', value }),
    rows: () => reader.prepare('SELECT site, hour, version FROM orders ORDER BY site').all().map(Object.values),
    receipts: () => reader.prepare('SELECT COUNT(*) AS count FROM receipts').get().count
  }
}

function challenge(readback) {
  const match = readback.match(/(\d \d \d \d)\.$/)
  assert.ok(match, 'readback contains an approval challenge')
  return match[1].replaceAll(' ', '')
}

test('unfinished Vietnamese self-repair cannot attach the earlier hour to the corrected site', async t => {
  const unfinished = 'Đổi lịch East sang một giờ chiều… à nhầm, West hai giờ.'
  let modelCalls = 0
  const f = call(t, {
    locale: 'vi-VN',
    request: async () => {
      modelCalls++
      return modelReply('West', 13)
    }
  })
  const before = f.rows()
  await f.authenticate()

  assert.deepEqual(route(unfinished, { locale: 'vi-VN' }), { type: 'clarify' })
  await f.say(unfinished)
  assert.equal(modelCalls, 1)
  assert.equal(f.relay.awaitingApproval, false)
  assert.deepEqual(f.rows(), before)
  assert.equal(f.receipts(), 0)

  const corrected = call(t, { locale: 'vi-VN', request: async () => modelReply('West', 14) })
  await corrected.authenticate()
  const readback = await corrected.say('Đổi lịch East sang một giờ chiều… à nhầm, West hai giờ chiều.')
  assert.equal(corrected.relay.awaitingApproval, true)
  await corrected.play(readback)
  await corrected.keys(challenge(readback))
  assert.deepEqual(corrected.rows(), [['East', 11, 1], ['West', 14, 2]])
  assert.equal(corrected.receipts(), 1)
})

test('locale switch revokes a fully played challenge and ignores the old playback arriving late', async t => {
  const f = call(t)
  const before = f.rows()
  await f.authenticate()
  const oldReadback = await f.say('Move East to noon.')
  await f.play(oldReadback)
  const oldCode = challenge(oldReadback)
  await f.keys(oldCode.slice(0, 2))

  await f.say('Nói tiếng Việt')
  assert.equal(f.relay.locale, 'vi-VN')
  assert.equal(f.relay.awaitingApproval, false)
  await f.play(oldReadback)
  await f.keys(oldCode.slice(2))
  assert.deepEqual(f.rows(), before)
  assert.equal(f.receipts(), 0)

  await f.say('Speak English')
  const newReadback = await f.say('Move West to two PM.')
  assert.notEqual(newReadback, oldReadback)
  await f.play(newReadback)
  await f.keys(challenge(newReadback))
  assert.deepEqual(f.rows(), [['East', 11, 1], ['West', 14, 2]])
  assert.equal(f.receipts(), 1)
})

test('English and Vietnamese spoken acknowledgments need fresh playback and keypad approval', async t => {
  for (const fixture of [
    { locale: 'en-US', move: 'Move East to noon.', acknowledgment: 'Uh-huh, I hear you.' },
    {
      locale: 'vi-VN', move: 'Đổi lịch East sang 12 giờ trưa.', acknowledgment: 'Ừ, tôi đang nghe đây.',
      request: async () => modelReply('East', 12)
    }
  ]) {
    const f = call(t, fixture)
    const before = f.rows()
    await f.authenticate()
    const readback = await f.say(fixture.move)
    await f.play(readback)

    const repeated = await f.say(fixture.acknowledgment)
    assert.match(repeated, /East/)
    assert.notEqual(repeated, readback)
    assert.equal(f.relay.awaitingApproval, true)
    await f.play(readback)
    await f.keys(challenge(repeated))
    assert.deepEqual(f.rows(), before)
    assert.equal(f.receipts(), 0)
  }
})

test('asking to speak to a person clears approval and returns the dispatch fallback', async t => {
  const f = call(t)
  const before = f.rows()
  await f.authenticate()
  const readback = await f.say('Move East to noon.')
  await f.play(readback)

  assert.match(await f.say('Could I speak to a person?'), /contact your dispatcher directly/i)
  assert.equal(f.relay.awaitingApproval, false)
  await f.play(readback)
  await f.keys(challenge(readback))
  assert.deepEqual(f.rows(), before)
  assert.equal(f.receipts(), 0)
})
