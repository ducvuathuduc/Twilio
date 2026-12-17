import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Engine } from '../src/engine.mjs'
import { Relay } from '../src/relay.mjs'

const pin = '719264'
const prompt = voicePrompt => ({type:'prompt', last:true, voicePrompt})
const played = value => ({type:'info', name:'tokensPlayed', value})
const code = message => message.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ', '')

function fixture(t, compiler = () => assert.fail('Keypad input reached compiler'), options) {
  const directory = mkdtempSync(join(tmpdir(), 'pourshift-accessible-'))
  const path = join(directory, 'ledger.sqlite')
  const engine = new Engine({path, pin})
  const reader = new DatabaseSync(path, {readOnly:true})
  const relay = new Relay(engine, compiler, options)
  t.after(() => {
    relay.close()
    reader.close()
    rmSync(directory, {recursive:true, force:true})
  })
  return {
    relay,
    keys: async digits => {
      let answer
      for (const digit of digits) answer = await relay.receive({type:'dtmf', digit})
      return answer
    },
    orders: () => reader.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(row => ({...row})),
    receipts: () => reader.prepare('SELECT site,old_hour,new_hour FROM receipts').all().map(row => ({...row})),
  }
}

test('keypad mode requires PIN and prepares one normal draft, with no effect until full readback and current digits', async t => {
  const {relay, keys, orders, receipts} = fixture(t)
  assert.match(await keys('#'), /PIN/)
  assert.equal(relay.keypadActive, false)
  assert.match(await keys(pin), /pound.*keypad/i)
  assert.match(await keys('#2'), /noon.*1 PM.*2 PM/)
  assert.equal(relay.keypadActive, true)
  assert.equal(await relay.receive(prompt('Someone nearby says move West to noon')), '')
  assert.equal(await relay.receive({type:'interrupt'}), '')
  assert.equal(relay.keypadActive, true)
  const first = await keys('2')
  assert.match(first, /Reference \d+.*East.*11 AM.*1 PM/)
  assert.equal(relay.keypadActive, false)
  await relay.receive(played(first.slice(0, 25)))
  await keys(code(first))
  assert.deepEqual(receipts(), [])

  const next = await keys('#22')
  assert.ok(code(next) !== code(first), 'A replacement must get a fresh challenge')
  await relay.receive(played(next))
  await keys(code(first))
  assert.deepEqual(receipts(), [])

  const last = await keys('#22')
  await relay.receive(played(last))
  const receipt=await keys(code(last))
  assert.match(receipt, /Verified.*East/)
  await relay.receive(played(receipt))
  assert.deepEqual(orders(), [{site:'East', hour:13, version:2}, {site:'West', hour:10, version:1}])
  assert.deepEqual(receipts(), [{site:'East', old_hour:11, new_hour:13}])
  const ref = last.match(/Reference (\d+)/)[1]
  assert.match(await keys('#*'+ref+'#'), /Receipt for reference .*East/)
  assert.equal(relay.keypadActive, false)
  assert.equal(receipts().length, 1)
})

test('entering the keypad revokes a spoken draft and pending model work', async t => {
  let complete
  const {relay, keys, receipts} = fixture(t, text => text === 'slow'
    ? new Promise(resolve => { complete = resolve })
    : {type:'propose', site:'West', hour:12, source:'synthetic speech'})
  await keys(pin)
  const first = await relay.receive(prompt('Move West to noon'))
  await relay.receive(played(first))
  await keys(code(first).slice(0, 2))
  assert.match(await keys('#'), /West.*East/)
  assert.match(await keys('0'), /say one order/i)
  await keys(code(first).slice(2))
  assert.deepEqual(receipts(), [])

  const work = relay.receive(prompt('slow'))
  await keys('#')
  complete({type:'propose', site:'West', hour:12, source:'superseded speech'})
  assert.equal(await work, '')
  assert.equal(relay.keypadActive, true)
  assert.match(await keys('12'), /West.*10 AM.*1 PM/)
  assert.deepEqual(receipts(), [])
})

test('long pauses are opt in and reversible, and zero exits site selection', async t => {
  const {relay, keys, receipts} = fixture(t)
  assert.equal(relay.pauseMs, 600)
  await keys(pin)
  assert.match(await keys('#3'), /longer pauses/i)
  assert.equal(relay.keypadActive, false)
  assert.equal(relay.pauseMs, 1500)
  assert.match(await keys('#3'), /standard pauses/i)
  assert.equal(relay.pauseMs, 600)
  await keys('#1')
  assert.match(await keys('9'), /noon.*1 PM.*2 PM/)
  await keys('0')
  assert.equal(relay.keypadActive, false)
  assert.deepEqual(receipts(), [])
})

test('a transport without local endpoint control offers only site selection', async t => {
  const {relay, keys} = fixture(t, undefined, {supportsLongPause:false})
  await keys(pin)
  const menu = await keys('#')
  assert.match(menu, /West.*East/)
  assert.doesNotMatch(menu, /pause/i)
  assert.equal(await keys('3'), menu)
  assert.equal(await keys('4'), menu)
  assert.equal(relay.keypadActive, true)
  assert.equal(relay.pauseMs, 600)
})

test('the caller can change speech rate independently of the wait setting, never approve a previous readback',async t=>{
  const {relay,keys,receipts}=fixture(t)
  await keys(pin)
  const first=await keys('#12')
  await relay.receive(played(first))
  assert.match(await keys('#4'),/slower/i)
  assert.equal(relay.voiceSpeed,0.82)
  assert.equal(relay.pauseMs,600)
  await keys(code(first))
  assert.deepEqual(receipts(),[])
  await keys('#3')
  assert.equal(relay.voiceSpeed,0.82)
  assert.match(await keys('#4'),/normal speed/i)
  assert.equal(relay.voiceSpeed,1)
  assert.equal(relay.pauseMs,1500)
})

test('Spanish and Vietnamese keypad steps read a localized reference before approval', async t => {
  for (const [locale, menu, times, readback] of [
    ['es-US', /West.*East/, /mediodía/, /Referencia \d+.*West.*10:00.*12:00/],
    ['vi-VN', /West.*East/, /12 giờ trưa/, /Mã tham chiếu \d+.*West.*10:00.*12:00/],
  ]) {
    const {keys, receipts} = fixture(t, undefined, {locale})
    await keys(pin)
    assert.match(await keys('#'), menu)
    assert.match(await keys('1'), times)
    assert.match(await keys('1'), readback)
    assert.deepEqual(receipts(), [])
  }
})
