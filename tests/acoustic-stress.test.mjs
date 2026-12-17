import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { encode } from '../harness/handset/codec.mjs'
import { score } from '../benchmarks/use-cases/audio.mjs'
import { samples } from '../benchmarks/use-cases/stream-comparison.mjs'
import { CARTESIA_CREDIT_LIMIT, DEEPGRAM_REQUEST_LIMIT, fixtureSha, maximumReservation, mixConditions, pairs,
  runAcousticStress } from '../benchmarks/use-cases/acoustic-stress.mjs'

function clip(frequency, duration = 0.1) {
  return Buffer.from(Array.from({ length: Math.round(8000 * duration) }, (_, index) =>
    encode(Math.sin(2 * Math.PI * frequency * index / 8000) * 14000)))
}

test('acoustic inputs are independent from the stream probe, balanced, contrasting and bounded', () => {
  assert.match(fixtureSha, /^[\da-f]{64}$/)
  assert.equal(pairs.length, 12)
  for (const language of ['en', 'es', 'vi']) {
    const group = pairs.filter(({ caller }) => caller.language === language)
    assert.equal(group.length, 4)
    assert.equal(group.filter(({ caller }) => caller.correction).length, 2)
    for (const { caller, competing, callerVoice, competingVoice } of group) {
      assert.ok(!samples.some(sample => sample.id === caller.id || sample.id === competing.id))
      assert.equal(competing.language, caller.language)
      assert.notEqual(caller.site, competing.site)
      assert.notEqual(caller.hour, competing.hour)
      assert.notEqual(callerVoice, competingVoice)
    }
  }
  assert.ok(maximumReservation <= CARTESIA_CREDIT_LIMIT)
  assert.equal(DEEPGRAM_REQUEST_LIMIT, 12)
})

test('mixes use the same duration, repeat deterministically and record the measured conditions', () => {
  const caller = clip(440, 0.1)
  const other = clip(260, 0.14)
  const [clean, noise, overlap] = mixConditions(caller, other, 167)
  assert.equal(clean.audio.length, other.length)
  assert.equal(noise.audio.length, clean.audio.length)
  assert.equal(overlap.audio.length, clean.audio.length)
  assert.ok(clean.audio.subarray(caller.length).every(byte => byte === 255))
  assert.deepEqual(mixConditions(caller, other, 167), [clean, noise, overlap])
  assert.notDeepEqual(mixConditions(caller, other, 168)[1].audio, noise.audio)
  assert.ok(Math.abs(noise.measuredSnrDb - 10) < 0.5)
  assert.equal(overlap.offsetMs, 0)
  assert.equal(overlap.activeOverlapMs, 100)
  assert.ok(Math.abs(overlap.measuredSignalToInterfererDb) < 0.5)
  assert.throws(() => mixConditions(Buffer.alloc(56001, 144), other, 1), /duration bounds/)
  assert.throws(() => mixConditions(Buffer.alloc(400, 255), other, 1), /Silent source/)
})

function fakeLab() {
  let attempts = 0
  let reservedCredits = 0
  let transcriptions = 0
  let syntheses = 0
  let lastAudio
  const lab = {
    usage: () => ({ attempts, reservedCredits }),
    async synthesize({ text, voice, language }) {
      const { caller, competing, callerVoice, competingVoice } = pairs[Math.floor(syntheses / 2)]
      const primary = syntheses % 2 === 0
      assert.equal(text, primary ? caller.text : competing.text)
      assert.equal(voice, primary ? callerVoice : competingVoice)
      assert.equal(language, caller.language)
      attempts++
      syntheses++
      reservedCredits += [...text].length
      return { audio: clip(primary ? 440 : 260, primary ? 0.1 : 0.14), timing: { firstChunkMs: 19, completeMs: 45 } }
    },
    async transcribe({ audio, language, model }) {
      const pair = pairs[Math.floor(transcriptions / 3)]
      const condition = transcriptions % 3
      assert.equal(language, pair.caller.language)
      assert.equal(model, language === 'vi' ? 'ink-preview' : 'ink-2')
      attempts++
      transcriptions++
      reservedCredits += Math.ceil(audio.length * 3 / 8000)
      lastAudio = audio
      return { text: condition === 2 ? pair.competing.text : pair.caller.text,
        timing: { finalizeSentMs: 140, flushMs: 165, completeMs: 170, private: 'private timing value' } }
    },
  }
  return { lab, lastRequest: () => ({ lastAudio, transcriptions }) }
}

test('one sequential run sends identical bytes to both VI recognizers and publishes only allowed observations', async () => {
  const { lab, lastRequest } = fakeLab()
  const secret = 'private-test-credential'
  let requests = 0
  const report = await runAcousticStress(lab, { deepgramKey: secret, request: async (url, options) => {
    const { lastAudio, transcriptions } = lastRequest()
    const pair = pairs[Math.floor((transcriptions - 1) / 3)]
    assert.equal(options.body, lastAudio)
    assert.equal(options.headers.Authorization, `Token ${secret}`)
    assert.equal(options.redirect, 'error')
    assert.equal(url.origin, 'https://api.deepgram.com')
    assert.equal(url.pathname, '/v1/listen')
    assert.deepEqual(Object.fromEntries(url.searchParams), { model: 'nova-3', language: 'vi', encoding: 'mulaw',
      sample_rate: '8000', channels: '1', keyterm: 'West', mip_opt_out: 'true' })
    assert.deepEqual(url.searchParams.getAll('keyterm'), ['East', 'West'])
    assert.equal(pair.caller.language, 'vi')
    const text = requests++ % 3 === 2 ? pair.caller.text : pair.competing.text
    return { ok: true, json: async () => ({ results: { channels: [{ alternatives: [{ transcript: text }] }] } }) }
  } })
  assert.equal(report.status, 'COMPLETE')
  assert.equal(report.sources.length, 12)
  assert.equal(report.rows.length, 48)
  assert.equal(report.cartesia.attempts, 60)
  assert.equal(report.cartesia.reservedCredits, lab.usage().reservedCredits)
  assert.ok(report.cartesia.reservedCredits <= maximumReservation)
  assert.equal(report.deepgram.requests, requests)
  assert.equal(requests, DEEPGRAM_REQUEST_LIMIT)
  assert.ok(Math.abs(report.deepgram.audioSecondsAttempted - 1.68) < 0.000001)
  for (const { caller, competing, noiseSeed } of pairs) {
    const rows = report.rows.filter(row => row.id === caller.id)
    const clean = rows.find(row => row.provider === 'cartesia' && row.condition === 'clean')
    const noisy = rows.find(row => row.provider === 'cartesia' && row.condition === 'noise-10db')
    const mix = mixConditions(clip(440), clip(260, 0.14), noiseSeed)
    const expectedSha = createHash('sha256').update(mix[0].audio).digest('hex')
    assert.equal(clean.audioSha, expectedSha)
    assert.deepEqual(clean.score, score(caller, caller.text))
    assert.deepEqual(noisy.score, score(caller, caller.text))
    const overlap = rows.find(row => row.provider === 'cartesia' && row.condition === 'overlapping-command')
    assert.equal(overlap.score, undefined)
    assert.equal(overlap.exposure.finalSlotsMatch, 'competing')
    assert.deepEqual(overlap.exposure.recognizedFinalSlots, { site: competing.site, hour: competing.hour })
    for (const row of rows.filter(item => item.provider === 'deepgram')) {
      assert.equal(row.audioSha, rows.find(other => other.provider === 'cartesia' && other.condition === row.condition).audioSha)
    }
  }
  const serialized = JSON.stringify(report)
  assert.ok(!serialized.includes(secret))
  assert.ok(!serialized.includes('private timing value'))
  for (const { caller, competing } of pairs) {
    assert.ok(!serialized.includes(caller.text))
    assert.ok(!serialized.includes(competing.text))
  }
})

test('insufficient reservation or missing credentials fails before calling either provider', async () => {
  for (const options of [{ creditLimit: maximumReservation - 1, deepgramKey: 'test-key' },
    { creditLimit: CARTESIA_CREDIT_LIMIT + 1, deepgramKey: 'test-key' }, { deepgramKey: '' }]) {
    const { lab } = fakeLab()
    const report = await runAcousticStress(lab, options)
    assert.equal(report.status, 'STOPPED')
    assert.equal(report.failure.stage, 'preflight')
    assert.equal(lab.usage().attempts, 0)
    assert.equal(report.deepgram.requests, 0)
  }
})

test('provider refusal stops all future requests, including retries, and saves only a safe status', async () => {
  const { lab } = fakeLab()
  let cancellations = 0
  const report = await runAcousticStress(lab, { deepgramKey: 'test-key', request: async () => ({
    ok: false, status: 429, body: { cancel() { cancellations++ } },
  }) })
  assert.equal(report.status, 'STOPPED')
  assert.equal(report.deepgram.requests, 1)
  assert.equal(report.cartesia.attempts, 43)
  assert.equal(report.rows.length, 25)
  assert.equal(cancellations, 1)
  assert.deepEqual(report.failure, { stage: 'deepgram:clean', caseId: 'vi-02', httpStatus: 429 })
})
