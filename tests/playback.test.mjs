import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Playback } from '../src/playback.mjs'

test('Twilio raw 8k µ-law playback: clear before cancellation, stale marks cannot approve',()=>{
  const frames=[]
  const player=new Playback('MZ-demo',x=>frames.push(x))
  const first=player.start()
  assert.equal(player.push(first,Buffer.alloc(160,255)),true)
  assert.equal(frames[0].event,'media')
  assert.equal(Buffer.from(frames[0].media.payload,'base64').length,160)
  player.finish(first)
  assert.equal(frames[1].event,'mark')
  const previous=frames[1].mark.name
  player.interrupt()
  assert.ok(first.signal.aborted)
  assert.equal(frames.at(-1).event,'clear')
  const next=player.start()
  assert.equal(player.ack(previous),false)
  assert.equal(player.push(first,Buffer.alloc(160)),false)
  assert.equal(player.finish(first),false)
  assert.equal(player.push(next,Buffer.alloc(320)),true)
  assert.equal(player.finish(next),true)
  assert.equal(player.ack(frames.at(-1).mark.name),true)
  assert.equal(player.ack(frames.at(-1).mark.name),false)
})
test('bound queued audio, force clear on overflow, forbid container headers or empty approval',()=>{
  const frames=[]
  const p=new Playback('MZ-test',msg=>frames.push(msg))
  const turn=p.start()
  assert.equal(p.finish(turn),false)
  assert.equal(p.push(turn,Buffer.from('RIFF....WAVE')),false)
  const next=p.start()
  assert.equal(p.push(next,Buffer.alloc(240001)),false)
  assert.equal(next.signal.aborted,true)
  assert.equal(frames.at(-1).event,'clear')
})
