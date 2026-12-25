import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkVoice } from '../harness/voice-check.mjs'
import { STOCK_VOICES } from '../src/cartesia.mjs'

test('the signed media rehearsal consumes speech, revokes the first proposal and retrieves one exact receipt', { timeout:10000 }, async () => {
  const phrases = ['Hey, uh, can you push the West pour back to noon?', 'Wait, wait. Sorry, I meant East. Can we do one this afternoon?']
  const speech = {
    async synthesize({voice,onChunk}) {
      assert.equal(voice, STOCK_VOICES.savannah)
      onChunk(Buffer.alloc(160,0x80))
    },
    async transcribeStream({frames}) {
      let size = 0
      for await (const frame of frames) size += frame.length
      assert.ok(size >= 1600)
      return { text:phrases.shift() }
    }
  }
  const report = await checkVoice({speech,clips:[Buffer.alloc(1600,0x90),Buffer.alloc(2400,0x90)],paced:false})
  assert.equal(report.receipts,1)
  assert.equal(report.redial,true)
  assert.equal(report.cleared,true)
  assert.deepEqual(report.orders,[['East',13,2],['West',10,1]])
  assert.doesNotMatch(JSON.stringify(report),/code|token|transcript|caller|\d{6}/i)
})
