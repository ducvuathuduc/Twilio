import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createReplyTiming,replyPlaybackLead} from '../harness/handset/capture.mjs'

test('each drained turn uses the low-latency lead when the device can keep up', () => {
  assert.equal(replyPlaybackLead(0,.01),.02)
  assert.equal(replyPlaybackLead(1,.01),.04)
  assert.equal(replyPlaybackLead(0,.01),.02)
  assert.equal(replyPlaybackLead(0,.021),.04)
  assert.equal(replyPlaybackLead(0,undefined),.04)
})

function say(clock, end) {
  for (let i = 2; i >= 0; i--) clock.capture(true, end - i * .02)
  clock.capture(false, end + .02)
}

test('reports from the captured speech boundary only after output device reaches audible signal', () => {
  const timing = createReplyTiming()
  say(timing, 1)
  timing.arm(1.3)
  assert.equal(timing.schedule(1.47), true)
  assert.equal(timing.schedule(1.5), undefined)
  assert.equal(timing.poll(1.46), null)
  assert.equal(timing.poll(1.49), 470)
  assert.equal(timing.poll(1.6), null)
})

test('discarding a queued reply retains the new caller turn', () => {
  const timing = createReplyTiming()
  say(timing, 1)
  timing.arm(1.3)
  timing.schedule(1.49)
  say(timing, 1.44)
  timing.cancel()
  assert.equal(timing.poll(1.6), null)
  timing.arm(1.8)
  timing.schedule(1.88)
  assert.equal(timing.poll(1.89), 440)
})

test('requires consecutive voice activity and ignores greetings, keypad and muted audio', () => {
  const timing = createReplyTiming()
  timing.arm(.5)
  assert.equal(timing.schedule(.8), undefined)
  timing.capture(true, 1)
  timing.capture(false, 1.02)
  timing.arm(1.3)
  assert.equal(timing.schedule(1.6), undefined)
  say(timing, 2)
  timing.reset()
  timing.arm(2.2)
  assert.equal(timing.schedule(2.5), undefined)
})

test('does not erase a new utterance when a previous reply has reached the output device', () => {
  const timing = createReplyTiming()
  say(timing, 1)
  timing.arm(1.3)
  timing.schedule(1.4)
  say(timing, 1.6)
  assert.equal(timing.poll(1.61), 400)
  timing.arm(1.9)
  timing.schedule(2)
  assert.equal(timing.poll(2.04), 400)
})

test('resumed speech disarms an in-flight inference until the next final input', () => {
  const timing = createReplyTiming()
  say(timing, 1)
  timing.arm(1.3)
  say(timing, 1.5)
  assert.equal(timing.schedule(1.7), undefined)
  timing.arm(1.75)
  assert.equal(timing.schedule(1.85), true)
  assert.equal(timing.poll(1.86), 350)
})
