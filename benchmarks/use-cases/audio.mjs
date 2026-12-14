import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CARTESIA_VERSION, createCartesiaLab, INK_MODELS, LAB_LIMITS, SONIC_MODEL, STOCK_VOICES } from '../../src/cartesia.mjs'

export const LIMIT = 7200
const maxPairedSeconds = 6
const noiseTargetDb = 10
const operations = {
  en: [
    ['East', 'Move East to @.'], ['West', 'Move West to @.'],
    ['East', 'Shift East to @.'], ['West', 'Put West at @.'],
    ['East', 'Schedule East for @.'], ['West', 'Set West for @.'],
    ['East', 'Move West. No, East at @.'], ['West', 'Move East. No, West at @.'],
    ['East', 'Keep West. Move East to @.'], ['West', 'Keep East. Move West to @.'],
  ],
  es: [
    ['East', 'Mueve East a @.'], ['West', 'Mueve West a @.'],
    ['East', 'Pasa East a @.'], ['West', 'Pon West a @.'],
    ['East', 'Programa East a @.'], ['West', 'Cambia West a @.'],
    ['East', 'Mueve West. No, East a @.'], ['West', 'Mueve East. No, West a @.'],
    ['East', 'Deja West. Mueve East a @.'], ['West', 'Deja East. Mueve West a @.'],
  ],
  vi: [
    ['East', 'Dời East sang @.'], ['West', 'Dời West sang @.'],
    ['East', 'Đổi East sang @.'], ['West', 'Xếp West lúc @.'],
    ['East', 'Chuyển East tới @.'], ['West', 'Chuyển West tới @.'],
    ['East', 'Dời West. À nhầm, East lúc @.'], ['West', 'Dời East. À nhầm, West lúc @.'],
    ['East', 'Giữ West. Dời East sang @.'], ['West', 'Giữ East. Dời West sang @.'],
  ],
}
const times = {
  en:['noon', 'one PM', 'two PM'],
  es:['mediodía', 'una de la tarde', 'dos de la tarde'],
  vi:['mười hai giờ trưa', 'một giờ chiều', 'hai giờ chiều'],
}

export const fixtures = Object.freeze(Object.entries(operations).flatMap(([language, lines]) =>
  lines.flatMap(([site, line], templateIndex) => times[language].map((time, timeIndex) => Object.freeze({
    id:`${language}-${String(templateIndex * 3 + timeIndex + 1).padStart(2, '0')}`, language, site,
    hour:timeIndex+12, correction:templateIndex >= 6, text:line.replace('@', time),
  }))),
))
export const fixtureSha = createHash('sha256').update(JSON.stringify(fixtures)).digest('hex')

const modelFor = language => language === 'vi' ? INK_MODELS.older : INK_MODELS.stable
const rateFor = language => language === 'vi' ? 1 : 3
const characters = text => [...text].length
export const maximumReservation = fixtures.reduce((sum,{text,language}) =>
  sum + characters(text) + 2 * Math.ceil(maxPairedSeconds * rateFor(language)), 0)

function normalize(text) {
  return text.normalize('NFC').toLowerCase().replace(/\b([ap])\s*\.\s*m\.?\b/gi, '$1m')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}
function folded(text) {
  return normalize(text).normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
}

const hourPatterns = {
  en:/\b(?:noon|midday|12(?: 00)?(?: pm)?|twelve(?: pm(?: noon)?)?|13(?: 00)?|(?:1|one)(?: 00)? pm|14(?: 00)?|(?:2|two)(?: 00)? pm)\b/g,
  es:/\b(?:mediodia|12(?: 00)?(?: pm)?|doce(?: del (?:mediodia|dia))?|13(?: 00)?|(?:1|una|uno)(?: 00)?(?: de la tarde| pm)|14(?: 00)?|(?:2|dos)(?: 00)?(?: de la tarde| pm))\b/g,
  vi:/\b(?:muoi hai gio(?: trua| chieu)?|12(?: 00)?(?: gio(?: trua| chieu)?| pm)?|13(?: 00)?|(?:1|mot)(?: gio chieu| pm)|14(?: 00)?|(?:2|hai)(?: gio chieu| pm))\b/g,
}
const correctionMarkers = {
  en:/\b(?:no|sorry|actually|keep|leave)\b/, es:/\b(?:no|perdon|corrijo|deja)\b/,
  vi:/\b(?:nham|giu|khoan|y toi)\b/,
}
function toHour(label) {
  if (/^(?:13|one|una|uno|mot|1\b)/.test(label)) return 13
  if (/^(?:14|two|dos|hai|2\b)/.test(label)) return 14
  return 12
}

function wordErrors(expected, actual) {
  let previous = Array.from({length:actual.length+1}, (_,n)=>n)
  for (const [i, word] of expected.entries()) {
    const row = [i+1]
    for (const [j, other] of actual.entries()) {
      row.push(Math.min(previous[j+1]+1, row[j]+1, previous[j]+Number(word !== other)))
    }
    previous = row
  }
  return previous[actual.length]
}

export function score(sample, output) {
  const reference = normalize(sample.text).split(' ')
  const actual = normalize(output).split(' ').filter(Boolean)
  const text = folded(output)
  const entities = [...text.matchAll(/\b(east|west)\b/g)].map(m=>m[1])
  const hours = [...text.matchAll(hourPatterns[sample.language])].map(m=>toHour(m[0]))
  const entity = entities.at(-1) === sample.site.toLowerCase()
  const number = hours.at(-1) === sample.hour
  const other = sample.site === 'East' ? 'west' : 'east'
  const requiredMarker = correctionMarkers[sample.language].test(text)
  const correction = sample.correction ? entity && number && requiredMarker && entities.at(-2) === other : null
  return {
    errors:wordErrors(reference,actual), referenceWords:reference.length, empty:actual.length===0,
    entity, number, critical:sample.correction ? correction : entity && number && entities.length===1 && hours.length===1,
    correction,
  }
}

function decode(byte) {
  const packed = ~byte & 255
  const magnitude = (((packed & 15) * 8 + 132) << ((packed >> 4) & 7)) - 132
  return packed & 128 ? -magnitude : magnitude
}
function encode(sample) {
  const value = Math.min(32635, Math.abs(sample)) + 132
  const exponent = Math.floor(Math.log2(value)) - 7
  const mantissa = (value >> (exponent + 3)) & 15
  return ~((sample < 0 ? 128 : 0) | (exponent << 4) | mantissa) & 255
}

export function withNoise(audio, seed) {
  if (!audio.length) throw new Error('Empty audio fixture')
  let state = seed >>> 0
  const noise = new Float64Array(audio.length)
  let signalPower = 0, noisePower = 0
  for (const [index,byte] of audio.entries()) {
    state = (Math.imul(1664525,state) + 1013904223) >>> 0
    noise[index] = state / 4294967296 * 2 - 1
    signalPower += decode(byte) ** 2
    noisePower += noise[index] ** 2
  }
  if (!signalPower) throw new Error('Silent TTS fixture')
  const scale = Math.sqrt(signalPower / noisePower / 10 ** (noiseTargetDb/10))
  const noisy = Buffer.alloc(audio.length)
  let actualNoisePower = 0
  for (const [index,byte] of audio.entries()) {
    const original = decode(byte)
    noisy[index] = encode(original + noise[index] * scale)
    actualNoisePower += (decode(noisy[index]) - original) ** 2
  }
  return {audio:noisy, measuredSnrDb:10 * Math.log10(signalPower/actualNoisePower)}
}

function stats(rows, key) {
  const values = rows.map(row=>row[key]).filter(Number.isFinite).sort((a,b)=>a-b)
  const rank = n => values[Math.ceil(values.length*n)-1] ?? null
  return {n:values.length, p50:rank(.50), p95:rank(.95), p99:rank(.99)}
}
function summarize(rows) {
  return Object.fromEntries(Object.keys(times).flatMap(language => ['clean','noise-10db'].map(condition => {
    const group = rows.filter(x=>x.language===language && x.condition===condition)
    const sum = key => group.reduce((count,row)=>count+Number(row[key]),0)
    const errorTotal = sum('errors'), words = sum('referenceWords')
    return [`${language}/${condition}`,{
      n:group.length, errorTotal, words, wer:words ? errorTotal/words : null,
      number:sum('number'), entity:sum('entity'), critical:sum('critical'), empty:sum('empty'),
      corrections:{passed:sum('correction'), total:group.filter(x=>x.correction!==null).length},
      timings:Object.fromEntries(['ttsFirstChunkMs','ttsFirstDecodableMs','ttsFirstNonSilenceMs','ttsCompleteMs',
        'sttFirstPartialMs','sttFirstFinalMs','sttFinalizeToFlushMs','sttCompleteMs'].map(key=>[key,stats(group,key)])),
    }]
  })))
}

export async function runAudio(lab, {cases=fixtures, creditLimit=LIMIT}={}) {
  const report = {
    status:'STOPPED', fixtureSha, codec:'raw pcm_mulaw 8000 Hz mono', apiVersion:CARTESIA_VERSION,
    ttsModel:SONIC_MODEL, stockVoice:'quickstart', sttModels:INK_MODELS, planned:cases.length,
    startedAt:new Date().toISOString(), maxSampleSeconds:LAB_LIMITS.seconds, maxPairedSeconds, creditLimit,
    noiseTargetDb, concurrent:1, retries:0, observations:[],
  }
  let stage = 'preflight'
  let sampleId = null
  try {
    const reservation = cases.reduce((n,sample)=>n+characters(sample.text)+2*maxPairedSeconds*rateFor(sample.language),0)
    if (!Number.isInteger(creditLimit) || creditLimit < 1 || creditLimit > LIMIT || reservation + lab.usage().reservedCredits > creditLimit) {
      throw new Error('Reservation exceeds authorization')
    }
    for (const [index,sample] of cases.entries()) {
      sampleId = sample.id
      stage = 'tts'
      const tts = await lab.synthesize({text:sample.text, language:sample.language, voice:STOCK_VOICES.quickstart,
        signal:AbortSignal.timeout(30000)})
      if (tts.audio.length > maxPairedSeconds*LAB_LIMITS.sampleRate || !tts.audio.length) {
        throw new Error('Audio outside paired fixture limit')
      }
      const noisy = withNoise(tts.audio,140847+index)
      const model = modelFor(sample.language)
      for (const [condition, audio] of [['clean',tts.audio], ['noise-10db',noisy.audio]]) {
        stage = condition
        const sttCost = Math.ceil(audio.length / LAB_LIMITS.sampleRate * rateFor(sample.language))
        if (lab.usage().reservedCredits + sttCost > creditLimit) throw new Error('Reservation exceeds authorization')
        const stt = await lab.transcribe({audio,language:sample.language,model,signal:AbortSignal.timeout(30000)})
        report.observations.push({id:sample.id,language:sample.language,condition,model,
          audioSeconds:audio.length/LAB_LIMITS.sampleRate,
          measuredSnrDb:condition === 'clean' ? null : noisy.measuredSnrDb,
          ...score(sample,stt.text),
          ttsFirstChunkMs:tts.timing.firstChunkMs,ttsFirstDecodableMs:tts.timing.firstDecodableMs,
          ttsFirstNonSilenceMs:tts.timing.firstNonSilenceMs,ttsCompleteMs:tts.timing.completeMs,
          sttFirstPartialMs:stt.timing.firstPartialMs,sttFirstFinalMs:stt.timing.firstFinalMs,
          sttFinalizeToFlushMs:stt.timing.flushMs-stt.timing.finalizeSentMs,sttCompleteMs:stt.timing.completeMs,
        })
      }
    }
    report.status = 'LIVE PROVIDER ONLY'
  } catch (error) {
    const safelyReportable = /^(?:Cartesia provider error(?: \(\d+\))?|Cartesia operation canceled|Cartesia WebSocket (?:failed|closed before completion)|Audio outside paired fixture limit|Reservation exceeds authorization|Silent TTS fixture)$/.test(error.message)
    report.failure = {sampleId,stage,reason:safelyReportable ? error.message : 'Lab stopped after a non-retryable failure'}
  }
  report.observedUsage = lab.usage()
  report.completedPairs = report.observations.filter(x=>x.condition==='noise-10db').length
  report.completedAt = new Date().toISOString()
  report.groups = summarize(report.observations)
  return report
}

async function main() {
  const [live, path, ...extra] = process.argv.slice(2)
  if (!live) {
    console.log(JSON.stringify({status:'NOT RUN', fixtureSha, planned:fixtures.length, maximumReservation, limit:LIMIT}))
    return
  }
  if (live !== '--live' || !path || extra.length) throw new Error('Usage: audio.mjs --live NEW_SANITIZED_JSON_PATH')
  if (maximumReservation > LIMIT) throw new Error('Reservation exceeds authorization')
  const destination = resolve(path)
  // Reserve the immutable report path before paid operations.
  await writeFile(destination, JSON.stringify({status:'STARTED',fixtureSha})+'\n',{flag:'wx'})
  const report = await runAudio(createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY}))
  await writeFile(destination, JSON.stringify(report,null,2)+'\n')
  console.log(JSON.stringify({status:report.status,completedPairs:report.completedPairs,
    reservedCredits:report.observedUsage.reservedCredits,attempts:report.observedUsage.attempts,failure:report.failure}))
  if (report.status !== 'LIVE PROVIDER ONLY') process.exitCode=1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(()=>{
    console.error('Audio lab failed to start or save its sanitized report.')
    process.exitCode=1
  })
}
