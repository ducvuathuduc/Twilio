import assert from 'node:assert/strict'
import {test} from 'node:test'
import {catalog} from '../harness/manage/catalog.mjs'
import {replayCare} from '../harness/long-care.mjs'
import {MediaCall} from '../src/media-call.mjs'

// Deterministic G.711 packets exercise timing without FFmpeg in the test environment.
const voiceFrame = Buffer.alloc(9_600, 0x90)
const profile = catalog.find(entry => entry.industry === 'telecom' && entry.language === 'vi')

test('35-second call uses the workspace’s replies, rejects unsupported requests and cancels stale answers', async () => {
  const result = await replayCare(profile, voiceFrame)
  assert.deepEqual(result, {
    industry: 'telecom', language: 'vi', durationMs: 35_000, recognitions: 8,
    correct: 2, guidance: {complaint: 1, 'private-account': 1, feedback: 1, human: 1},
    fallbacks: 1, staleSuppressed: 1, playbackClears: 1, endpointAudioMs: [600]
  })
})

test('22-minute replay permits 64 turns with explicit bounded allowance', async () => {
  const result = await replayCare(profile, voiceFrame, 22, {turnLimit: 64})
  assert.equal(result.durationMs, 1_320_000)
  assert.equal(result.recognitions, 64)
  assert.equal(result.correct, 16)
  assert.deepEqual(result.guidance, {complaint: 8, 'private-account': 8, feedback: 8, human: 8})
  assert.equal(result.fallbacks, 8)
  assert.equal(result.staleSuppressed, 8)
  assert.equal(result.playbackClears, 8)
})

test('the ordinary turn limit is retained and the replay budget is capped', async () => {
  await assert.rejects(replayCare(profile, voiceFrame, 22), /Turn limit/)
  for (const turnLimit of [0, 65, Infinity, 3.5]) {
    assert.throws(() => new MediaCall('sample', {}, {}, () => {}, undefined, undefined, {turnLimit}), /Invalid turn limit/)
  }
})
