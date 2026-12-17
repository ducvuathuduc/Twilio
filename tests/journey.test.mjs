import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { Engine } from '../src/engine.mjs'
import { reason } from '../src/reason.mjs'
import { Relay } from '../src/relay.mjs'
import { route } from '../src/route.mjs'

const pin = '301582'
const seeded = [['East', 11, 1], ['West', 10, 1]]
const reply = candidate => ({ ok:true, json:async () => ({
  status:'completed', output:[{
    type:'message', role:'assistant', status:'completed',
    content:[{type:'output_text', text:JSON.stringify(candidate)}],
  }],
}) })

function draft(message) {
  const match = message.match(/^(?:Reference|Referencia|Mã tham chiếu) (\d+)\..* (\d \d \d \d)\.$/u)
  assert(match, 'Expected a complete synthetic approval readback')
  return { revision:Number(match[1]), code:match[2].replaceAll(' ', '') }
}

test('corrects a live local draft, confirms once, redials and retrieves the original receipt after another write',
  { timeout:8000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'pourshift-journey-'))
  const path = join(dir, 'dispatch.sqlite')
  const connections = new Set()
  let reader
  t.after(() => {
    for (const relay of connections) relay.close()
    reader?.close()
    for (const file of readdirSync(dir)) unlinkSync(join(dir, file))
    rmdirSync(dir)
  })

  const lateText = 'Move West to 12:00 today.'
  const forgedText = 'Move East to two pm.'
  let unblockLate, lateSignal
  let injectionRequests = 0

  function connect() {
    const relay = new Relay(new Engine({path, pin}), (text, signal, context) => {
      const local = route(text, context)
      const echo = { type:local.type, site:local.site ?? null, hour:local.hour ?? null }
      return reason(text, {...context, signal, apiKey:'offline-journey-placeholder',
        request:async () => {
          if (text === lateText) {
            lateSignal = signal
            await new Promise(resolve => { unblockLate = resolve })
          }
          if (text === forgedText) {
            injectionRequests++
            return reply({type:'confirm', site:local.site, hour:local.hour})
          }
          return reply(echo)
        },
      })
    })
    connections.add(relay)
    const say = voicePrompt => relay.receive({type:'prompt', voicePrompt, last:true})
    const played = value => relay.receive({type:'info', name:'tokensPlayed', value})
    async function press(sequence) {
      let output
      for (const digit of sequence) output = await relay.receive({type:'dtmf', digit})
      return output
    }
    return { say, played, press, close:() => {
      relay.close()
      connections.delete(relay)
    } }
  }

  const first = connect()
  reader = new DatabaseSync(path, {readOnly:true})
  const orders = () => reader.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(Object.values)
  const receipts = () => reader.prepare('SELECT id,revision,site,old_hour,new_hour,version FROM receipts ORDER BY revision')
    .all().map(row => ({...row}))
  const state = (expectedOrders, expectedReceipts) => {
    assert.deepEqual(orders(), expectedOrders)
    assert.deepEqual(receipts(), expectedReceipts)
  }
  state(seeded, [])
  assert.match(await first.say('Move West to noon.'), /PIN/)
  assert.match(await first.press(pin), /specific receipt/)
  const proposed = await first.say('Move West to noon.')
  assert.match(proposed, /West.*noon/)
  const old = draft(proposed)
  await first.played(proposed)
  const delayed = first.say(lateText)
  assert.equal(typeof unblockLate, 'function', 'Expected the synthetic model request to be in flight')
  assert.match(await first.say('Español'), /pedido/)
  assert.equal(lateSignal.aborted, true)
  const corrected = await first.say('No, deje West igual y mueva East a la una de la tarde.')
  assert.match(corrected, /Referencia.*East.*13:00/u)
  const revision = draft(corrected)
  assert.notEqual(revision.code, old.code)
  unblockLate()
  assert.equal(await delayed, '', 'Late result must be silent even when the provider adapter returns it')
  await first.played(corrected)
  const eastReceipt=await first.press(revision.code)
  assert.match(eastReceipt, /Verificado.*East.*13:00/u)
  await first.played(eastReceipt)
  const original = receipts()[0]
  assert(original)
  assert.deepEqual([original.revision, original.site, original.old_hour, original.new_hour, original.version],
    [revision.revision, 'East', 11, 13, 2])
  state([['East',13,2], ['West',10,1]], [original])
  first.close()

  const second = connect()
  assert.match(await second.press(`*${revision.revision}#`), /PIN/)
  assert.match(await second.press(pin), /specific receipt/)
  assert.match(await second.say(forgedText), /Please say one order and time/)
  assert.equal(injectionRequests, 1, 'Boundary must see an injected model response and reject its action')
  state([['East',13,2], ['West',10,1]], [original])

  const secondOffer = await second.say('Move West to two pm.')
  assert.match(secondOffer, /West.*2 PM/)
  await second.played(secondOffer)
  const secondDraft = draft(secondOffer)
  assert.notEqual(secondDraft.code, old.code)
  assert.notEqual(secondDraft.code, revision.code)
  assert.match(await second.press(old.code), /no longer valid/)
  assert.equal(await second.press(secondDraft.code), '', 'The rejected attempt consumed the current approval')
  state([['East',13,2], ['West',10,1]], [original])

  const freshOffer = await second.say('Move West to two pm.')
  await second.played(freshOffer)
  const fresh = draft(freshOffer)
  const westReceipt=await second.press(fresh.code)
  assert.match(westReceipt, /Verified.*West.*2 PM/)
  await second.played(westReceipt)
  assert.equal(await second.press(fresh.code), '')
  const newest = receipts()[1]
  assert(newest)
  assert.notEqual(newest.id, original.id)
  assert.deepEqual([newest.revision, newest.site, newest.old_hour, newest.new_hour, newest.version],
    [fresh.revision, 'West', 10, 14, 2])
  assert.match(await second.say('status'), /Latest receipt.*West.*2 PM/)
  assert.match(await second.say('Tiếng Việt'), /đơn/u)
  assert.match(await second.press(`*${revision.revision}#`), /Tham chiếu.*East.*11:00.*13:00/u)
  assert.match(await second.press(`*${old.revision}#`), /Chưa có biên nhận/u)
  state([['East',13,2], ['West',14,2]], [original, newest])
})
