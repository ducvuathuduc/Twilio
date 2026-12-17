import { createHash } from 'node:crypto'
import { realpath, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { decode, encode } from '../../harness/handset/codec.mjs'
import { CARTESIA_VERSION, createCartesiaLab, INK_MODELS, localizedVoices, SONIC_MODEL, STOCK_VOICES } from '../../src/cartesia.mjs'
import { fixtures, score, withNoise } from './audio.mjs'

export const CARTESIA_CREDIT_LIMIT = 1450
export const DEEPGRAM_REQUEST_LIMIT = 12
const sampleRate = 8000
const clipSecondsLimit = 7
const inkCreditsPerSecond = 3
const conditions = ['clean', 'noise-10db', 'overlapping-command']
const deepgramEndpoint = 'https://api.deepgram.com/v1/listen?model=nova-3&language=vi&encoding=mulaw&sample_rate=8000&channels=1&keyterm=East&keyterm=West&mip_opt_out=true'
const sourceIds = [['02', '06'], ['06', '02'], ['19', '06'], ['28', '03']]
const hash = input => createHash('sha256').update(input).digest('hex')
const characters = text => [...text].length

export const pairs = Object.freeze(['en', 'es', 'vi'].flatMap((language, group) =>
  sourceIds.map(([caller, competing], index) => Object.freeze({
    caller: fixtures.find(item => item.id === `${language}-${caller}`),
    competing: fixtures.find(item => item.id === `${language}-${competing}`),
    callerVoice: localizedVoices[language],
    competingVoice: STOCK_VOICES.quickstart,
    noiseSeed: 811001 + 4 * group + index,
  })),
))
export const fixtureSha = hash(JSON.stringify({ pairs, sampleRate, clipSecondsLimit, conditions }))
export const maximumReservation = pairs.reduce((credits, { caller, competing }) => credits +
  characters(caller.text) + characters(competing.text) + conditions.length * clipSecondsLimit * inkCreditsPerSecond, 0)

function waveformPower(audio) {
  return audio.reduce((energy, sample) => energy + sample ** 2, 0)
}

function activeOverlapMs(caller, competing) {
  let overlappingSamples = 0
  // A 20 ms energy proxy for overlap, using a -45 dBFS cutoff for each source.
  const activePower = (32635 * 10 ** (-45 / 20)) ** 2
  for (let start = 0; start < caller.length; start += 160) {
    const target = caller.subarray(start, start + 160)
    const other = competing.subarray(start, start + 160)
    const minimumEnergy = activePower * target.length
    if (waveformPower(target) >= minimumEnergy && waveformPower(other) >= minimumEnergy) {
      overlappingSamples += target.length
    }
  }
  return overlappingSamples / (sampleRate / 1000)
}

export function mixConditions(caller, competing, noiseSeed) {
  if ([caller, competing].some(audio => !Buffer.isBuffer(audio) || !audio.length ||
    audio.length > clipSecondsLimit * sampleRate)) throw new Error('Source clip outside duration bounds')

  const length = Math.max(caller.length, competing.length)
  const target = Float64Array.from({ length }, (_, index) => index < caller.length ? decode(caller[index]) : 0)
  const other = Float64Array.from({ length }, (_, index) => index < competing.length ? decode(competing[index]) : 0)
  const targetPower = waveformPower(target)
  const otherPower = waveformPower(other)
  if (!targetPower || !otherPower) throw new Error('Silent source clip')
  const competingGain = Math.sqrt(targetPower / otherPower)
  let peakSum = 0
  for (let index = 0; index < length; index++) {
    other[index] *= competingGain
    peakSum = Math.max(peakSum, Math.abs(target[index]) + Math.abs(other[index]))
  }

  // Apply the same headroom to the caller before constructing all three conditions.
  const headroomGain = Math.min(1, 16000 / peakSum)
  const clean = Buffer.from(target.map(sample => encode(sample * headroomGain)))
  const noise = withNoise(clean, noiseSeed)
  const mixed = Buffer.alloc(length)
  let mixedDeltaPower = 0
  let quantizedTargetPower = 0
  for (let index = 0; index < length; index++) {
    const cleanSample = decode(clean[index])
    target[index] = cleanSample
    other[index] *= headroomGain
    mixed[index] = encode(cleanSample + other[index])
    mixedDeltaPower += (decode(mixed[index]) - cleanSample) ** 2
    quantizedTargetPower += cleanSample ** 2
  }
  const overlapMs = activeOverlapMs(target, other)
  if (!quantizedTargetPower || !mixedDeltaPower || !overlapMs || Math.abs(noise.measuredSnrDb - 10) > 0.5) {
    throw new Error('Acoustic condition is inaudible')
  }
  return [
    { condition: conditions[0], audio: clean, measuredSnrDb: null },
    { condition: conditions[1], audio: noise.audio, measuredSnrDb: noise.measuredSnrDb },
    { condition: conditions[2], audio: mixed, offsetMs: 0,
      activeOverlapMs: overlapMs,
      measuredSignalToInterfererDb: 10 * Math.log10(quantizedTargetPower / mixedDeltaPower) },
  ]
}

function overlapExposure({ caller, competing }, text) {
  const callerScore = score(caller, text)
  const competingScore = score(competing, text)
  const finalSite = callerScore.entity ? caller.site : competingScore.entity ? competing.site : null
  const finalHour = [12, 13, 14].find(hour => score({ ...caller, hour }, text).number) ?? null
  return {
    empty: callerScore.empty,
    siteMentions: [...new Set((text.toLowerCase().match(/\b(?:east|west)\b/g) ?? []))],
    recognizedFinalSlots: { site: finalSite, hour: finalHour },
    finalSlotsMatch: finalSite === caller.site && finalHour === caller.hour ? 'caller' :
      finalSite === competing.site && finalHour === competing.hour ? 'competing' : 'mixed-or-unresolved',
  }
}

function measuredTimes(timing, keys) {
  return Object.fromEntries(keys.map(key => [key, Number.isFinite(timing?.[key]) ? timing[key] : null]))
}

function summarize(rows) {
  const groups = {}
  for (const row of rows) {
    const key = `${row.language}/${row.condition}/${row.provider}`
    if (row.exposure) {
      const group = groups[key] ??= { n: 0, caller: 0, competing: 0, 'mixed-or-unresolved': 0, empty: 0 }
      group.n++
      group[row.exposure.finalSlotsMatch]++
      group.empty += Number(row.exposure.empty)
    } else {
      const group = groups[key] ??= { n: 0, critical: 0, correctionCases: 0, corrections: 0,
        entity: 0, number: 0, empty: 0, errors: 0, referenceWords: 0, wer: null }
      group.n++
      for (const name of ['critical', 'entity', 'number', 'empty', 'errors', 'referenceWords']) {
        group[name] += Number(row.score[name])
      }
      group.correctionCases += Number(row.score.correction !== null)
      group.corrections += Number(row.score.correction === true)
      group.wer = group.errors / group.referenceWords
    }
  }
  return groups
}

const validKey = key => typeof key === 'string' && key.trim() && !/[\r\n]/.test(key)

export async function runAcousticStress(lab, { deepgramKey, request = fetch, creditLimit = CARTESIA_CREDIT_LIMIT } = {}) {
  const report = {
    status: 'STOPPED', fixtureSha, startedAt: new Date().toISOString(),
    scope: 'Synthetic stock TTS and provider ASR over matched audio. No runtime, handset, speaker attribution or write test.',
    codec: 'raw G.711 mu-law 8000 Hz mono', plannedPairs: pairs.length, disposition: 'sequential, no retries',
    noise: { type: 'seeded white noise', targetSnrDb: 10, window: 'full padded clip after codec' },
    overlap: { targetSignalToInterfererDb: 0, offsetMs: 0, window: 'full padded clip', activeOverlap: '20 ms energy proxy' },
    voices: { caller: localizedVoices, competing: STOCK_VOICES.quickstart,
      provenance: 'Project stock voice IDs, synthesized with the same language setting within a pair. Regional or native speech unverified.' },
    cartesia: { apiVersion: CARTESIA_VERSION, tts: SONIC_MODEL, stt: { en: INK_MODELS.stable, es: INK_MODELS.stable,
      vi: INK_MODELS.preview }, sttMode: 'paced file input', maximumReservation, creditLimit },
    deepgram: { language: 'vi', model: 'nova-3', sttMode: 'REST upload',
      endpoint: deepgramEndpoint, requestLimit: DEEPGRAM_REQUEST_LIMIT, requests: 0, audioSecondsAttempted: 0 },
    sources: [], rows: [],
  }
  let stage = 'preflight'
  let caseId = null
  let failedStatus = null
  let expectedCredits = 0
  let cartesiaAttempts = 0
  function reserve(cost) {
    if (expectedCredits + cost > creditLimit || lab.usage().reservedCredits + cost > creditLimit) {
      throw new Error('Cartesia credit cap exceeded')
    }
    expectedCredits += cost
    cartesiaAttempts++
  }

  try {
    if (!validKey(deepgramKey) || !Number.isInteger(creditLimit) || creditLimit > CARTESIA_CREDIT_LIMIT ||
      creditLimit < maximumReservation || lab.usage().reservedCredits !== 0 || lab.usage().attempts !== 0) {
      throw new Error('Invalid credentials, budget or previously used lab')
    }
    for (const pair of pairs) {
      const { caller, competing, callerVoice, competingVoice, noiseSeed } = pair
      const { language } = caller
      caseId = caller.id
      stage = 'caller-synthesis'
      reserve(characters(caller.text))
      const primary = await lab.synthesize({ text: caller.text, language, voice: callerVoice, signal: AbortSignal.timeout(15000) })
      stage = 'competing-synthesis'
      reserve(characters(competing.text))
      const secondary = await lab.synthesize({ text: competing.text, language, voice: competingVoice, signal: AbortSignal.timeout(15000) })
      stage = 'audio-mix'
      const matched = mixConditions(primary.audio, secondary.audio, noiseSeed)
      const synthesisTimes = ['firstChunkMs', 'firstDecodableMs', 'firstNonSilenceMs', 'completeMs']
      report.sources.push({ id: caseId, language, competingId: competing.id, noiseSeed,
        caller: { sha: hash(primary.audio), seconds: primary.audio.length / sampleRate, timings: measuredTimes(primary.timing, synthesisTimes) },
        competing: { sha: hash(secondary.audio), seconds: secondary.audio.length / sampleRate, timings: measuredTimes(secondary.timing, synthesisTimes) } })

      for (const { audio, ...condition } of matched) {
        const audioSeconds = audio.length / sampleRate
        const base = { id: caseId, language, correction: caller.correction, ...condition, audioSeconds, audioSha: hash(audio) }
        const evaluate = text => {
          if (typeof text !== 'string' || text.length > 10000) throw new Error('Invalid STT response')
          return condition.condition === conditions[2] ? { exposure: overlapExposure(pair, text) } : { score: score(caller, text) }
        }
        stage = `cartesia:${condition.condition}`
        reserve(Math.ceil(audioSeconds * inkCreditsPerSecond))
        const model = report.cartesia.stt[language]
        const recognized = await lab.transcribe({ audio, language, model, signal: AbortSignal.timeout(15000) })
        report.rows.push({ ...base, provider: 'cartesia', model, ...evaluate(recognized.text),
          timings: measuredTimes(recognized.timing, ['firstPartialMs', 'firstFinalMs', 'finalizeSentMs', 'flushMs', 'completeMs']) })

        if (language !== 'vi') continue
        stage = `deepgram:${condition.condition}`
        if (report.deepgram.requests >= DEEPGRAM_REQUEST_LIMIT) throw new Error('Deepgram request cap exceeded')
        report.deepgram.requests++
        report.deepgram.audioSecondsAttempted += audioSeconds
        const started = performance.now()
        const response = await request(new URL(deepgramEndpoint), { method: 'POST', redirect: 'error',
          signal: AbortSignal.timeout(12000), headers: { Authorization: `Token ${deepgramKey}`, 'Content-Type': 'application/octet-stream' }, body: audio })
        if (!response.ok) {
          failedStatus = Number.isInteger(response.status) ? response.status : null
          await response.body?.cancel()
          throw new Error('Deepgram request failed')
        }
        const result = await response.json()
        const completeMs = performance.now() - started
        const text = result.results?.channels?.[0]?.alternatives?.[0]?.transcript
        report.rows.push({ ...base, provider: 'deepgram', model: 'nova-3', ...evaluate(text), timings: { completeMs } })
      }
    }
    stage = 'reconcile'
    if (lab.usage().reservedCredits !== expectedCredits || lab.usage().attempts !== cartesiaAttempts) {
      throw new Error('Cartesia reservations do not reconcile')
    }
    report.status = 'COMPLETE'
  } catch {
    report.failure = { stage, caseId, httpStatus: failedStatus }
  }
  report.cartesia.attempts = cartesiaAttempts
  report.cartesia.reservedCredits = expectedCredits
  report.completedAt = new Date().toISOString()
  report.groups = summarize(report.rows)
  return report
}

async function main(args) {
  if (!args.length) {
    console.log(JSON.stringify({ status: 'NOT RUN', fixtureSha, plannedPairs: pairs.length, maximumReservation,
      cartesiaCreditLimit: CARTESIA_CREDIT_LIMIT, deepgramRequestLimit: DEEPGRAM_REQUEST_LIMIT }))
    return
  }
  const [flag, path] = args
  if (flag !== '--live' || !path || args.length !== 2) throw new Error('Invalid usage')
  if (maximumReservation > CARTESIA_CREDIT_LIMIT || !validKey(process.env.DEEPGRAM_API)) throw new Error('Preflight failed')
  const lab = createCartesiaLab({ apiKey: process.env.CARTESIA_API_KEY })
  const destination = resolve(path)
  const artifactsDirectory = await realpath(fileURLToPath(new URL('../../artifacts/', import.meta.url)))
  const outputDirectory = await realpath(dirname(destination))
  const subdirectory = relative(artifactsDirectory, outputDirectory)
  if (isAbsolute(subdirectory) || subdirectory === '..' || subdirectory.startsWith(`..${sep}`)) throw new Error('Invalid output path')
  await writeFile(destination, JSON.stringify({ status: 'STARTED', fixtureSha }) + '\n', { flag: 'wx' })
  const report = await runAcousticStress(lab, { deepgramKey: process.env.DEEPGRAM_API })
  await writeFile(destination, JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify({ status: report.status, rows: report.rows.length,
    cartesiaCreditsReserved: report.cartesia.reservedCredits, deepgramRequests: report.deepgram.requests, failure: report.failure }))
  if (report.status !== 'COMPLETE') process.exitCode = 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main(process.argv.slice(2)).catch(() => {
    console.error('Acoustic stress run could not start or save. Usage: acoustic-stress.mjs [--live artifacts/NEW.json]')
    process.exitCode = 1
  })
}
