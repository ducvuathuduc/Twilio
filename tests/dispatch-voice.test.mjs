import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Engine } from '../src/engine.mjs'
import { SqliteAdapter } from '../src/adapters/sqlite.mjs'
import { Relay } from '../src/relay.mjs'
import { reason } from '../src/reason.mjs'
import { route } from '../src/route.mjs'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'yardline-voice-'))
  const path = join(dir, 'sample.sqlite')
  const pin = String(randomInt(100000, 1000000))
  const adapter = new SqliteAdapter(path)
  const engine = new Engine({ adapter, pin })
  const reader = new DatabaseSync(path, { readOnly: true })
  let elapsed = 0
  let compiled = 0
  const call = new Relay(engine, (text, signal, ctx) => {
    compiled++
    const decision = route(text, ctx)
    if (decision.type === 'propose') return { ...decision, source: text }
    return reason(text, { ...ctx, signal })
  }, { clock: () => elapsed })
  t.after(() => {
    call.close()
    reader.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const say = voicePrompt => call.receive({ type: 'prompt', last: true, voicePrompt })
  const play = value => call.receive({ type: 'info', name: 'tokensPlayed', value })
  const keys = async digits => {
    let result
    for (const digit of digits) result = await call.receive({ type: 'dtmf', digit })
    return result
  }
  const approve = async message => {
    await play(message)
    return keys(message.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ', ''))
  }
  const rows = () => reader.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(Object.values)
  const count = () => reader.prepare('SELECT COUNT(*) n FROM receipts').get().n
  return { call, adapter, say, play, keys, approve, rows, count, auth: () => keys(pin),
    advance: ms => { elapsed += ms }, compiled: () => compiled }
}

test('a spoken reference selects only that transaction even after another site changes', async t => {
  const f = fixture(t)
  assert.match(await f.say('Check receipt number one'), /PIN/)
  await f.auth()
  await f.play(await f.approve(await f.keys('#22')))
  await f.play(await f.approve(await f.keys('#13')))
  assert.equal(f.count(), 2)
  assert.match(await f.say('Check receipt number one'), /Receipt for reference 1.*East.*1 PM/)
  assert.match(await f.say('Look up reference 2.'), /Receipt for reference 2.*West.*2 PM/)
  assert.match(await f.say('Receipt for reference nine'), /No verified receipt/)
  for (const phrase of ['reference 1 or 2', 'Check receipt 1 and move East to noon', 'Receipt number zero',
    'Check receipt #0001', 'Check reference twelve tomorrow', 'Read receipt one two three four']) {
    assert.match(await f.say(phrase), /star.*reference.*pound/i)
  }
  assert.equal(f.compiled(), 0)
  assert.match(await f.say('status'), /Latest receipt.*West/)
  assert.deepEqual(f.rows(), [['East',13,2],['West',14,2]])
})

test('speech never clears an interrupted receipt, even when the reference is right', async t => {
  const f = fixture(t)
  await f.auth()
  await f.approve(await f.keys('#22'))
  await f.call.receive({ type:'interrupt' })
  assert.match(await f.say('Check reference one'), /PIN/)
  assert.match(await f.auth(), /unverified change first/)
  assert.match(await f.say('Check reference one'), /star.*1.*pound/i)
  assert.equal(f.compiled(), 0)
  assert.equal(f.adapter.voiceRecovery(), 1)
  await f.play(await f.keys('*1#'))
  assert.equal(f.adapter.voiceRecovery(), undefined)
  assert.equal(f.count(), 1)
})

test('correction identifies the retained job from the desk and requires full fresh playback', async t => {
  const f = fixture(t)
  await f.auth()
  await f.say('Move West to noon.')
  await f.call.receive({type:'interrupt'})
  const draft = await f.say('Wait, hang on. Keep West and move East to one this afternoon.')
  assert.match(draft, /^Reference 2\. Move East from 11 AM to 1 PM.*West stays at 10 AM.*approve/)
  assert.equal(f.count(), 0)
  await f.play(draft.slice(0, draft.indexOf('West')))
  await f.keys(draft.slice(-8).replaceAll(' ', '').replace('.', ''))
  assert.equal(f.count(), 0)
  assert.deepEqual(f.rows(), [['East',11,1],['West',10,1]])
})

test('a conflict offers only free times, binds the reply to the right job and expires the question', async t => {
  const f = fixture(t)
  await f.auth()
  await f.play(await f.approve(await f.keys('#22')))
  const unavailable = await f.say('Move West to one PM.')
  assert.match(unavailable, /1 PM.*taken.*West.*noon.*2 PM/i)
  assert.equal(f.count(), 1)
  f.advance(31000)
  await f.say('Two PM, please.')
  assert.equal(f.call.awaitingApproval, false)
  await f.say('Move West to one PM.')
  const replacement = await f.say('Two PM, please.')
  assert.match(replacement, /Move West from 10 AM to 2 PM/)
  assert.equal(f.count(), 1)
  await f.play(await f.approve(replacement))
  assert.deepEqual(f.rows(), [['East',13,2],['West',14,2]])
  assert.equal(f.count(), 2)
})

test('a repeated readback cannot use an expired draft, even with an injected clock', async t => {
  const f = fixture(t)
  await f.auth()
  await f.say('Move West to noon.')
  f.advance(60001)
  await f.say('Say that again.')
  assert.equal(f.call.awaitingApproval, false)
  assert.equal(f.count(), 0)
})

test('a mismatched receipt from an adapter is uncertain and cannot be announced as a verified change', async t => {
  for (const field of ['site', 'old_hour', 'new_hour', 'id', 'version', 'revision']) {
    const f = fixture(t)
    const original = f.adapter.execute.bind(f.adapter)
    f.adapter.execute = (...args) => {
      const result = original(...args)
      return { ...result, receipt: { ...result.receipt, [field]: null } }
    }
    await f.auth()
    const response = await f.approve(await f.keys('#22'))
    assert.match(response, /unverified.*PIN/i, field)
    assert.equal(f.call.authenticated, false)
    assert.equal(f.adapter.voiceRecovery(), 1)
    assert.equal(f.count(), 1)
    await f.auth()
    await f.play(await f.keys('*1#'))
    assert.equal(f.adapter.voiceRecovery(), undefined)
    assert.deepEqual(f.rows(), [['East',13,2],['West',10,1]])
  }
})
