import assert from 'node:assert/strict'
import { on, once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import twilio from 'twilio'
import { WebSocket } from 'ws'
import { Engine } from '../src/engine.mjs'
import { Relay } from '../src/relay.mjs'
import { createGateway } from '../src/server.mjs'

const pin = '719264'
const prompt = voicePrompt => ({ type: 'prompt', last: true, voicePrompt })
const ack = value => ({ type: 'info', name: 'tokensPlayed', value })
const code = message => message.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ', '')

async function enter(relay, sequence) {
  let reply
  for (const digit of sequence) reply = await relay.receive({ type: 'dtmf', digit })
  return reply
}

function desk(t) {
  const directory = mkdtempSync(join(tmpdir(), 'yardline-squad-'))
  const path = join(directory, 'sample.sqlite')
  const engine = new Engine({ path, pin })
  const reader = new DatabaseSync(path, { readOnly: true })
  const calls = []
  const observed = []
  const compiled = []
  function connect (session = engine, options = {}) {
    const relay = new Relay(session, async words => {
      compiled.push(words)
      return { type: 'propose', site: 'East', hour: 13, source: words }
    }, { observe: event => observed.push(event), ...options })
    calls.push(relay)
    return relay
  }
  t.after(() => {
    for (const call of calls) if (!call.ended) call.close()
    reader.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const read = () => ({
    orders: reader.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(row => [row.site, row.hour, row.version]),
    receipts: reader.prepare('SELECT site,new_hour FROM receipts ORDER BY revision').all().map(row => [row.site, row.new_hour])
  })
  return { path, connect, read, compiled, observed }
}

test('lookup handoff needs authentication, bypasses inference and withdraws the in-flight approval', async t => {
  const { connect, read, compiled, observed } = desk(t)
  const relay = connect()
  const start = read()
  const query = 'What time is my East delivery?'
  assert.match(await relay.receive(prompt(query)), /PIN/)
  assert.equal(relay.agent, 'intake')
  await enter(relay, pin)
  const draft = await relay.receive(prompt('Move East to one PM.'))
  assert.equal(relay.agent, 'scheduler')
  await relay.receive(ack(draft))
  await enter(relay, code(draft).slice(0, 2))
  assert.match(await relay.receive(prompt(query)), /East.*11 AM/)
  assert.equal(relay.agent, 'lookup')
  await relay.receive(ack(draft))
  await enter(relay, code(draft))
  assert.deepEqual(compiled, ['Move East to one PM.'])
  assert.deepEqual(read(), start)
  assert.deepEqual(observed.filter(e => e.type === 'agent_routed').map(e => e.agent), ['scheduler', 'lookup'])
})

test('scheduling, reconnect recovery and the next current schedule use distinct roles', async t => {
  const { path, connect, read, compiled } = desk(t)
  const first = connect()
  await enter(first, pin)
  const draft = await first.receive(prompt('Move East to one PM.'))
  const revision = draft.match(/Reference (\d+)/)[1]
  await first.receive(ack(draft))
  await enter(first, code(draft))
  first.close()

  const second = connect(new Engine({ path, pin }))
  const query = 'Check East schedule.'
  assert.match(await second.receive(prompt(query)), /PIN/)
  assert.match(await enter(second, pin), /unverified change/)
  assert.equal(second.agent, 'recovery')
  assert.match(await second.receive(prompt(query)), /reference/)
  assert.match(await enter(second, '*999#'), /reference/)
  const receipt = await enter(second, '*' + revision + '#')
  assert.match(receipt, /Receipt for reference .*East/)
  assert.match(await second.receive(prompt(query)), /reference/)
  const replay = await enter(second, '*' + revision + '#')
  await second.receive(ack(replay))
  assert.match(await second.receive(prompt(query)), /East.*1 PM/)
  assert.equal(second.agent, 'lookup')
  assert.deepEqual(compiled, ['Move East to one PM.'])
  assert.deepEqual(read(), { orders: [['East', 13, 2], ['West', 10, 1]], receipts: [['East',13]] })
})

test('disabling schedule lookup during a call leaves the configured write path available', async t => {
  const { connect, compiled, read } = desk(t)
  let enabled = false
  const relay = connect(undefined, { scheduleLookup: () => enabled })
  await enter(relay, pin)
  const query = 'When is the West pour?'
  assert.match(await relay.receive(prompt(query)), /unavailable/)
  assert.equal(compiled.length, 0)
  enabled = true
  assert.match(await relay.receive(prompt(query)), /West.*10 AM/)
  const draft = await relay.receive(prompt('Move East to one PM.'))
  await relay.receive(ack(draft))
  await enter(relay, code(draft))
  assert.deepEqual(read().receipts, [['East',13]])
})

for (const voiceTransport of ['relay', 'cartesia']) {
  test('signed '+voiceTransport+' voice transport routes schedule lookup without a model request', {timeout: 8000}, async t => {
    const directory = mkdtempSync(join(tmpdir(), 'yardline-squad-gateway-'))
    const path = join(directory, 'sample.sqlite')
    const env = {
      PUBLIC_ORIGIN: 'https://example.invalid',
      TWILIO_ACCOUNT_SID: 'AC' + '1'.repeat(32),
      TWILIO_AUTH_TOKEN: randomBytes(20).toString('hex'),
      DEMO_PIN: pin,
      OPENAI_API_KEY: 'offline-fixture',
      VOICE_TRANSPORT: voiceTransport,
      LEDGER_PATH: path
    }
    const observed = []
    let modelQueries = 0
    let recognized = 0
    let synthesized
    const speech = {
      async transcribe() { recognized++; return { text: 'What time is my West delivery?' } },
      async synthesize({ text, onChunk }) { synthesized = text; onChunk(Buffer.alloc(160, 0x90)) }
    }
    const gateway = createGateway(env, async () => {
      modelQueries++
      throw Error('No model call expected')
    }, event => observed.push(event), speech)
    const remoteClosures = []
    gateway.on('upgrade', (_request, socket) => remoteClosures.push(once(socket, 'close')))
    gateway.listen(0, '127.0.0.1')
    await once(gateway, 'listening')
    const host = '127.0.0.1:' + gateway.address().port
    let phone
    t.after(async () => {
      if (phone && phone.readyState !== WebSocket.CLOSED) {
        const closed = once(phone, 'close')
        phone.terminate()
        await closed
      }
      gateway.stopCalls()
      await Promise.all(remoteClosures)
      await new Promise(resolve => gateway.close(resolve))
      rmSync(directory, { recursive: true, force: true })
    })
    const form = { CallSid: 'CA' + '2'.repeat(32), AccountSid: env.TWILIO_ACCOUNT_SID }
    const signed = (route, fields = {}) => ({
      'X-Twilio-Signature': twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN, env.PUBLIC_ORIGIN + route, fields)
    })
    const response = await fetch('http://' + host + '/voice', {
      method: 'POST',
      body: new URLSearchParams(form),
      headers: signed('/voice', form)
    })
    assert.equal(response.status, 200)
    const route = (await response.text()).match(/wss:\/\/example.invalid(\/relay\/[a-f0-9]+)/)[1]
    phone = new WebSocket('ws://' + host + route, { headers: signed(route) })
    await once(phone, 'open')
    async function hear(...events) {
      const reply = once(phone, 'message')
      for (const event of events) phone.send(JSON.stringify(event))
      return JSON.parse((await reply)[0].toString()).token
    }
    if (voiceTransport === 'relay') {
      assert.match(await hear({ type: 'setup', callSid: form.CallSid, accountSid: form.AccountSid, sessionId: 'VX' + '2'.repeat(32) }), /PIN/)
      assert.match(await hear(prompt('What time is my West delivery?')), /PIN/)
      assert.match(await hear(...[...pin].map(digit => ({ type: 'dtmf', digit }))), /order/)
      assert.match(await hear(prompt('What time is my West delivery?')), /West.*10 AM/)
    } else {
      const streamSid = 'MZ' + '2'.repeat(32)
      let sequence = 0
      const send = frame => phone.send(JSON.stringify({ ...frame, streamSid, sequenceNumber: String(++sequence) }))
      const queue = on(phone, 'message', { signal: AbortSignal.timeout(5000) })
      async function hearAudio() {
        for (;;) {
          const {value:[data]} = await queue.next()
          const frame = JSON.parse(data)
          if (frame.event !== 'mark') continue
          send({ event: 'mark', mark: frame.mark })
          return synthesized
        }
      }
      function speak() {
        const sample = amplitude => ({ event: 'media', media: { track: 'inbound', payload: Buffer.alloc(160, amplitude).toString('base64') } })
        for (let i=0; i<10; i++) send(sample(0x90))
        for (let i=0; i<32; i++) send(sample(0xff))
      }
      try {
        send({ event: 'start', start: { streamSid, accountSid: form.AccountSid, callSid: form.CallSid,
          mediaFormat: { encoding: 'audio/x-mulaw', sampleRate: 8000, channels: 1 } } })
        assert.match(await hearAudio(), /PIN/)
        speak()
        for (const digit of pin) send({ event: 'dtmf', dtmf: {digit} })
        assert.match(await hearAudio(), /order/)
        assert.equal(recognized, 0)
        speak()
        assert.match(await hearAudio(), /West.*10 AM/)
        assert.equal(recognized, 1)
      } finally { await queue.return() }
    }
    assert.equal(modelQueries, 0)
    const roles = observed.filter(event => event.type === 'agent_routed')
    assert.equal(roles.length, 1)
    assert.equal(roles[0].agent, 'lookup')
    assert.equal(roles[0].transport, voiceTransport==='relay' ? 'conversation-relay' : 'media-streams')
    assert.ok(!JSON.stringify(roles).includes('my West delivery'))
    const reader = new DatabaseSync(path, { readOnly: true })
    try { assert.equal(reader.prepare('SELECT COUNT(*) AS n FROM receipts').get().n, 0) }
    finally { reader.close() }
  })
}
