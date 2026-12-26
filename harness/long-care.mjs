import assert from 'node:assert/strict'
import {createHash, randomInt} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {catalog} from './manage/catalog.mjs'
import {MediaCall} from '../src/media-call.mjs'
import {KnowledgeSession} from '../src/knowledge-session.mjs'
import {createLookup} from '../src/knowledge.mjs'

const frameMs = 20
const frameBytes = 160
const silence = Buffer.alloc(frameBytes, 0xff).toString('base64')
const locales = {en: 'en-US', vi: 'vi-VN', es: 'es-US'}
// Pin the original corpus so timing and outcomes remain comparable across runs.
const replayIndustries = ['retail', 'logistics', 'hotel', 'bike', 'automotive', 'telecom', 'education', 'home-services']
const specialRequests = {
  en: {
    complaint: 'I want to file a complaint about how this was handled.',
    'private-account': 'Please show me my account balance.',
    feedback: 'I want to leave feedback.',
    human: 'Can I talk to a representative?',
    unsupported: 'Can you guarantee a lifetime warranty on every service?'
  },
  vi: {
    complaint: 'Tôi muốn gửi khiếu nại về lịch hẹn vừa rồi.',
    'private-account': 'Cho tôi biết số dư tài khoản được không?',
    feedback: 'Mình có góp ý về dịch vụ.',
    human: 'Cho mình gặp nhân viên nhé.',
    unsupported: 'Bên mình bảo hành trọn đời tất cả dịch vụ được không?'
  },
  es: {
    complaint: 'Quiero presentar una queja por la cita.',
    'private-account': 'Quiero consultar mi saldo.',
    feedback: 'Quiero dejar comentarios sobre el servicio.',
    human: '¿Puedo hablar con un representante?',
    unsupported: '¿Garantizan de por vida todos los servicios?'
  }
}

function framesFrom(audio) {
  const padded = Buffer.concat([audio, Buffer.alloc((frameBytes - audio.length % frameBytes) % frameBytes, 0xff)])
  return Array.from({length: padded.length / frameBytes}, (_, i) =>
    padded.subarray(i * frameBytes, (i + 1) * frameBytes).toString('base64'))
}

// The tracked clips are synthetic Yardline dialogue. Only their signal is used
// to exercise frame delivery. The scripted recognizer supplies case transcripts.
export function recordedSpeech(industry) {
  if (!catalog.some(template => template.industry === industry)) throw Error('Unsupported speech fixture')
  const source = fileURLToPath(new URL('./showcase/care-' + industry + '.m4a', import.meta.url))
  const format = ['-ac', '1', '-ar', '8000', '-f', 'mulaw', 'pipe:1']
  const audio = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', source, '-t', '1.2', ...format],
    {maxBuffer: 16_000, windowsHide: true})
  if (audio.length !== 9_600) throw Error('Unexpected fixture length')
  return audio
}

export async function replayCare(template, audio, durationMinutes = 0, {turnLimit} = {}) {
  if (![0, 22].includes(durationMinutes)) throw Error('Unsupported scenario duration')
  const {industry, language, entries} = template
  const first = entries[0]
  const second = entries.find(entry => entry.answer !== first.answer)
  assert.ok(second, 'Two distinct approved responses are required')
  const requests = specialRequests[language]
  const fallback = 'Fictional service desk fallback'
  const lookup = createLookup({fastPhrasing: true})
  const profile = {name: 'Sample ' + industry, greeting: 'Call connected.', fallback, entries}
  const pin = String(randomInt(100_000, 1_000_000))
  const streamSid = 'offline-care'
  let pending, input, recognitions = 0, clears = 0, audioMs = 0, lastMark, spoken
  let correct = 0, fallbacks = 0, staleSuppressed = 0
  const guidance = {complaint: 0, 'private-account': 0, feedback: 0, human: 0}
  let recentGuidance
  const endpoints = []
  const playout = framesFrom(audio)
  const session = new KnowledgeSession({pin, assistant: profile, locale: locales[language], customerCare: 'browser',
    observe: event => { if (event.type === 'service_guidance') recentGuidance = event },
    lookup: (selected, question, signal) => {
      if (input?.hold && question === first.question) {
        pending = {reply: Promise.withResolvers(), signal}
        return pending.reply.promise
      }
      return lookup(selected, question, signal)
    }})
  const media = new MediaCall(streamSid, session, {
    async transcribeStream({frames, language: observedLanguage}) {
      assert.equal(observedLanguage, language)
      recognitions++
      const turn = input
      let bytes = 0
      for await (const chunk of frames) bytes += chunk.length
      assert.ok(bytes > 0)
      return {text: turn.question}
    },
    async synthesize({text, onChunk}) {
      spoken = text
      onChunk(Buffer.from(playout[0], 'base64'))
    }
  }, frame => {
    if (frame.event === 'mark') lastMark = frame.mark.name
    if (frame.event === 'clear') clears++
  }, event => {
    if (event.stage === 'voice_turn') endpoints.push(event.endpointAudioMs)
  }, undefined, {turnLimit})

  function packet(payload) {
    audioMs += frameMs
    return media.receive({event: 'media', streamSid, media: {track: 'inbound', payload}})
  }
  async function advance(target) {
    while (audioMs < target) await packet(silence)
  }
  async function acknowledge() {
    await media.receive({event: 'mark', streamSid, mark: {name: lastMark}})
  }
  async function turn(question, hold = false) {
    input = {question, hold}
    spoken = undefined
    const started = recognitions
    for (const frame of playout) await packet(frame)
    // Delimit the turn even when the excerpt itself contains a brief pause.
    // The first silence packet that reaches the endpoint can wait on a lookup.
    for (let i = 0; i < 36; i++) {
      const processing = packet(silence)
      if (hold) {
        const state = await Promise.race([processing.then(() => 'done'), new Promise(resolve =>
          setImmediate(() => resolve(pending ? 'waiting' : 'done')))])
        if (state === 'waiting') {
          assert.equal(recognitions, started + 1)
          // Keep the processing promise as a value rather than adopting it.
          return {processing, request: pending}
        }
      }
      await processing
    }
    assert.equal(recognitions, started + 1, 'Expected one recognition start per utterance')
    return {spoken}
  }
  async function guidedTurn(intent) {
    recentGuidance = undefined
    const {spoken: reply} = await turn(requests[intent])
    assert.ok(reply && reply !== fallback, 'Expected localized guidance')
    assert.deepEqual(recentGuidance, {type: 'service_guidance', intent,
      reason: intent === 'complaint' ? 'complaint' : 'other', locale: locales[language]})
    guidance[intent]++
  }

  try {
    for (const frame of playout) await packet(frame)
    assert.equal(recognitions, 0)
    for (const digit of pin) await media.receive({event: 'dtmf', streamSid, dtmf: {digit}})
    assert.equal(spoken, profile.greeting)
    await acknowledge()
    const rounds = durationMinutes ? 8 : 1
    const roundMs = durationMinutes ? durationMinutes * 60_000 / rounds : 35_000
    for (let round = 0; round < rounds; round++) {
      const start = round * roundMs
      await advance(start + 3_000)
      assert.equal((await turn(first.question)).spoken, first.answer)
      correct++
      const before = clears
      await guidedTurn('complaint')
      assert.equal(clears, before + 1, 'Caller interrupted a queued reply')
      await acknowledge()
      await advance(start + (durationMinutes ? 35_000 : 12_000))
      const abandoned = await turn(first.question, true)
      assert.ok(abandoned.request, 'Expected a pending answer to correct')
      try {
        assert.equal((await turn(second.question)).spoken, second.answer)
        correct++
        assert.equal(abandoned.request.signal.aborted, true)
        abandoned.request.reply.resolve({...first, matched: true})
        await abandoned.processing
        assert.equal(spoken, second.answer)
        staleSuppressed++
      } finally {
        abandoned.request.reply.resolve({matched: false})
        await abandoned.processing
        pending = undefined
      }
      await acknowledge()
      await advance(start + (durationMinutes ? 90_000 : 23_000))
      for (const intent of ['private-account', 'feedback', 'human']) {
        await guidedTurn(intent)
        await acknowledge()
      }
      recentGuidance = undefined
      assert.equal((await turn(requests.unsupported)).spoken, fallback)
      assert.equal(recentGuidance, undefined)
      fallbacks++
      await acknowledge()
      await advance(start + roundMs)
    }
    return {industry, language, durationMs: audioMs, recognitions, correct, guidance, fallbacks, staleSuppressed,
      playbackClears: clears, endpointAudioMs: [...new Set(endpoints)].sort((a, b) => a - b)}
  } finally {
    pending?.reply.resolve({matched: false})
    media.close()
  }
}

export async function runLongCare(speechFor = recordedSpeech) {
  const industryAudio = new Map(replayIndustries
    .map(industry => [industry, speechFor(industry)]))
  const short = []
  for (const template of catalog) {
    if (industryAudio.has(template.industry)) short.push(await replayCare(template, industryAudio.get(template.industry)))
  }
  const long = []
  for (const [industry, language] of [['telecom', 'en'], ['retail', 'vi'], ['home-services', 'es']]) {
    const template = catalog.find(entry => entry.industry === industry && entry.language === language)
    long.push(await replayCare(template, industryAudio.get(industry), 22, {turnLimit: 64}))
  }
  return {
    scope: 'Local MediaCall and KnowledgeSession using virtual G.711 packet time, scripted STT and stub TTS',
    input: 'A 1.2-second excerpt from each tracked English Yardline sample',
    fixtureDigests: Object.fromEntries([...industryAudio].map(([industry, audio]) =>
      [industry, createHash('sha256').update(audio).digest('hex')])),
    short,
    long
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await runLongCare(), null, 2))
}
