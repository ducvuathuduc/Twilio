import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { WebSocket } from 'ws'
import twilio from 'twilio'
import { createGateway } from '../src/server.mjs'

const origin = 'https://example.invalid'
const account = 'AC' + '1'.repeat(32)
const pin = '971405'
const sdkToken = randomBytes(20).toString('hex')
const signature = (path, body = {}) => ({
  'X-Twilio-Signature': twilio.getExpectedTwilioSignature(sdkToken, origin + path, body),
})

async function gateway(t) {
  const dir = mkdtempSync(join(tmpdir(), 'pourshift-recovery-'))
  const path = join(dir, 'desk.sqlite')
  const calls = [], sockets = []
  const peerClosures = []
  const events = []
  const server = createGateway({ PUBLIC_ORIGIN: origin, TWILIO_ACCOUNT_SID: account,
    TWILIO_AUTH_TOKEN: sdkToken, DEMO_PIN: pin, LEDGER_PATH: path, OPENAI_API_KEY: 'offline' },
  async (_url, { body }) => {
    const { input } = JSON.parse(body)
    calls.push(input)
    const candidate = input.includes('West') ? { type: 'propose', site: 'West', hour: 12 }
      : { type: 'propose', site: 'East', hour: 13 }
    return { ok: true, json: async () => ({ status: 'completed', output: [{ type: 'message', role: 'assistant',
      status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(candidate) }] }] }) }
  }, event => events.push(event))
  server.listen(0, '127.0.0.1')
  // A dropped TCP connection may emit error before close on Windows. Wait for
  // the actual close so a reset cannot reject teardown and leave HTTP listening.
  server.on('upgrade', (_req,socket)=>{
    peerClosures.push(new Promise(resolve=>socket.once('close',resolve)))
  })
  await once(server, 'listening')
  const host = '127.0.0.1:' + server.address().port
  const reader = new DatabaseSync(path, { readOnly: true })
  t.after(async () => {
    const shutdown = new Promise(resolve => server.close(resolve))
    server.stopCalls()
    for (const socket of sockets) socket.terminate()
    server.closeAllConnections()
    await Promise.all([shutdown,...peerClosures])
    reader.close()
    rmSync(dir, { recursive: true, force: true })
  })
  async function connect(call, type = 'initial') {
    const form = { CallSid: 'CA' + String(call).repeat(32), AccountSid: account }
    const res = await fetch('http://' + host + '/voice', { method: 'POST', headers: signature('/voice', form),
      body: new URLSearchParams(form) })
    const route = (await res.text()).match(/(\/relay\/[a-f0-9]+)/)[1]
    const socket = new WebSocket('ws://' + host + route, { headers: signature(route) })
    sockets.push(socket)
    const queue = [], listeners = []
    socket.on('message', raw => {
      const { token } = JSON.parse(raw)
      if (typeof token !== 'string') return
      if (listeners.length) listeners.shift()(token)
      else queue.push(token)
    })
    await once(socket, 'open')
    const peerClosed = peerClosures.at(-1)
    const send = message => socket.send(JSON.stringify(message))
    const hear = () => queue.length ? Promise.resolve(queue.shift()) : new Promise(resolve => listeners.push(resolve))
    send({ type: 'setup', accountSid: account, callSid: form.CallSid,
      sessionId: 'VX' + String(call).repeat(32), connectionType: type, ...(type === 'reconnect' && { reconnectAttempt: 1 }) })
    return { hear, send, keys: digits => { for (const digit of digits) send({ type: 'dtmf', digit }) },
      say: voicePrompt => send({ type: 'prompt', voicePrompt, last: true }),
      played: value => send({ type: 'info', name: 'tokensPlayed', value }),
      end: async () => {
        const closed = once(socket, 'close')
        socket.terminate()
        await Promise.all([closed,peerClosed])
      } }
  }
  return { connect, calls, events,
    orders: () => reader.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(Object.values),
    receipts: () => reader.prepare('SELECT site,revision FROM receipts ORDER BY revision').all().map(Object.values) }
}

const approval = message => message.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ', '')
const reference = message => message.match(/Reference (\d+)/)[1]
const recoveryKeys = message => '#' + message.match(/reconnect code (\d \d \d \d)/i)[1].replaceAll(' ', '') + pin

test('signed reconnect discards and reports buffered speech, and bare digits after intro cannot authenticate', { timeout: 7000 }, async t => {
  const desk = await gateway(t)
  const first = await desk.connect(1)
  assert.match(await first.hear(), /PIN/)
  first.keys(pin)
  assert.match(await first.hear(), /order/)
  first.say('Move West to noon.')
  const pending = await first.hear()
  await first.end()

  const restored = await desk.connect(1, 'reconnect')
  const intro = await restored.hear()
  restored.say('Move East to one PM.')
  restored.keys(approval(pending))
  restored.keys(pin)
  restored.played(intro)
  restored.keys(pin)
  restored.say('status')
  const reply = await restored.hear()
  assert.match(reply, /repeat|restate/i, 'buffered speech needs explicit repeat guidance')
  assert.match(reply, /reference/i)
  assert.match(intro, /reconnect code/i)
  assert.deepEqual(desk.calls, ['Move West to noon.'])
  assert.deepEqual(desk.orders(), [['East', 11, 1], ['West', 10, 1]])

  restored.keys(recoveryKeys(intro))
  assert.match(await restored.hear(), /order.*reference/i)
  restored.keys('*' + reference(pending) + '#')
  assert.match(await restored.hear(), /enter your reference/i)
  assert.match(await restored.hear(), /No verified receipt for that reference/)
  assert.deepEqual(desk.receipts(), [])
  assert.ok(desk.events.some(event => event.type === 'reconnected'))
  assert.doesNotMatch(JSON.stringify(desk.events), /Move West|Move East|CA1{32}|VX1{32}/)
})

test('call loss after approval recovers the exact committed receipt even when another order changes', { timeout: 7000 }, async t => {
  const desk = await gateway(t)
  const first = await desk.connect(3)
  await first.hear()
  first.keys(pin)
  await first.hear()
  first.say('Move East to one PM.')
  const proposal = await first.hear()
  first.played(proposal)
  first.keys(approval(proposal))
  // Ignore the result frame. Observe the commit independently before dropping the socket.
  const end = Date.now() + 1500
  while (!desk.receipts().length && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 10))
  assert.deepEqual(desk.receipts(), [['East', Number(reference(proposal))]])
  await first.end()

  const second = await desk.connect(4)
  await second.hear()
  second.keys(pin)
  assert.match(await second.hear(),/unverified change first/)
  second.say('Move West to noon.')
  assert.match(await second.hear(),/unverified change first/)
  second.keys('*'+reference(proposal)+'#')
  assert.match(await second.hear(),/enter your reference/i)
  const recovered=await second.hear()
  assert.match(recovered,/Receipt for reference .*East/)
  second.played(recovered)
  assert.deepEqual(desk.receipts(), [['East',Number(reference(proposal))]])
  second.say('Move West to noon.')
  const west = await second.hear()
  second.played(west)
  second.keys(approval(west))
  const westReceipt=await second.hear()
  assert.match(westReceipt, /Verified.*West/)
  second.played(westReceipt)
  await second.end()

  const restored = await desk.connect(3, 'reconnect')
  const intro = await restored.hear()
  assert.match(intro, new RegExp(`reference ${reference(proposal)}`, 'i'))
  restored.keys(approval(proposal))
  restored.played(intro)
  restored.keys(recoveryKeys(intro))
  assert.match(await restored.hear(), /order/)
  restored.keys('*' + reference(proposal) + '#')
  assert.match(await restored.hear(), /enter your reference/i)
  assert.match(await restored.hear(), /Receipt for reference \d+.*East/)
  assert.deepEqual(desk.orders(), [['East', 13, 2], ['West', 12, 2]])
  assert.deepEqual(desk.receipts(), [['East', Number(reference(proposal))], ['West', Number(reference(west))]])
})
