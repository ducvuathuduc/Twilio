import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CARTESIA_VERSION, createCartesiaLab, INK_MODELS, LAB_LIMITS, SONIC_MODEL, STOCK_VOICES } from '../src/cartesia.mjs'

const samples = [
  { id: 'en-repair', language: 'en', text: 'Keep West unchanged. Move East to one PM.', slots: [/\bkeep west\b/, /\b(?:move|change) east\b/, /\b(?:one|1) pm\b/] },
  { id: 'es-repair', language: 'es', text: 'No cambies West. Mueve East a la una de la tarde.', slots: [/\bno cambies west\b/, /\bmueve east\b/, /\b(?:una de la tarde|1 p m)\b/] },
  { id: 'vi-repair', language: 'vi', text: 'Giữ nguyên đơn West. Dời đơn East sang một giờ chiều.', slots: [/\bgiu nguyen don west\b/, /\bdoi don east\b/, /\b(?:mot|1) gio chieu\b/] }
]

function normalize(text, accents = true) {
  const normalized = accents ? text.normalize('NFC') : text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
  return normalized.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function wordErrors(reference, output) {
  const words = text => normalize(text).split(/ +/).filter(Boolean)
  const expected = words(reference)
  const actual = words(output)
  let prior = Array.from({ length: actual.length + 1 }, (_, i) => i)
  for (const [i, word] of expected.entries()) {
    const row = [i + 1]
    for (const [j, actualWord] of actual.entries()) {
      row.push(Math.min(prior[j + 1] + 1, row[j] + 1, prior[j] + Number(word !== actualWord)))
    }
    prior = row
  }
  return { errors: prior[actual.length], referenceWords: expected.length, wer: prior[actual.length] / expected.length }
}

function summarize(sample, model, voice, tts, stt) {
  const text = normalize(stt.text, false)
  const slots = sample.slots.map(pattern => pattern.test(text))
  return {
    sample: sample.id, model, voice, codec: 'raw pcm_mulaw 8000 mono',
    wordErrors: wordErrors(sample.text, stt.text), criticalSlots: { correct: slots.filter(Boolean).length, total: slots.length, all: slots.every(Boolean) },
    tts: { audioSeconds: tts.audioSeconds, chunks: tts.chunks, ...tts.timing },
    stt: { audioSeconds: stt.audioSeconds, ...stt.timing }
  }
}

function options(args) {
  if (args.length === 0) return { live: false }
  if (args.length === 1 && args[0] === '--live') return { live: true }
  if (args.length === 3 && args[0] === '--live' && args[1] === '--output' && args[2] && !args[2].startsWith('--')) {
    return { live: true, output: args[2] }
  }
  throw new Error('Usage: node benchmarks/cartesia.mjs [--live [--output NEW_DIRECTORY]]')
}

async function main() {
  const { live, output } = options(process.argv.slice(2))
  const report = {
    status: 'NOT RUN', provenance: 'Provider-generated speech of synthetic text; no PSTN or human listening',
    apiVersion: CARTESIA_VERSION, ttsModel: SONIC_MODEL, models: INK_MODELS, voices: STOCK_VOICES,
    hardLimits: { ...LAB_LIMITS, concurrent: 1, retries: 0 }, observations: []
  }
  if (!live) {
    console.log(JSON.stringify(report, null, 2))
    return
  }
  const lab = createCartesiaLab({ apiKey: process.env.CARTESIA_API_KEY })
  if (output) await mkdir(output, { mode: 0o700 })
  try {
    for (const sample of samples) {
      for (const voice of Object.values(STOCK_VOICES)) {
        const tts = await lab.synthesize({ text: sample.text, language: sample.language, voice })
        if (output) await writeFile(join(output, sample.id + '-' + voice + '.mulaw'), tts.audio, { mode: 0o600, flag: 'wx' })
        const stable = sample.language === 'vi' ? INK_MODELS.older : INK_MODELS.stable
        for (const model of [stable, INK_MODELS.preview]) {
          const stt = await lab.transcribe({ audio: tts.audio, language: sample.language, model })
          report.observations.push(summarize(sample, model, voice, tts, stt))
        }
      }
    }
    const interruption = new AbortController()
    try {
      await lab.synthesize({
        text: samples[0].text, signal: interruption.signal,
        onChunk: () => interruption.abort()
      })
      throw new Error('Cartesia cancellation fixture received no audio chunk')
    } catch (error) {
      if (error.code !== 'CARTESIA_CANCELED') throw error
      report.interruption = { scope: 'Client received first chunk, enqueued cancel and closed the socket', ...error.timing }
    }
    report.status = 'LIVE PROVIDER ONLY'
  } catch (error) {
    const known = /^(?:Cartesia|Ink 2|STT requires) /.test(error.message)
    report.status = 'STOPPED'
    report.reason = known ? error.message : 'Lab stopped before completing the plan'
    process.exitCode = 1
  }
  report.estimatedUsage = lab.usage()
  const summary = JSON.stringify(report, null, 2)
  if (output) await writeFile(join(output, 'summary.json'), summary, { mode: 0o600, flag: 'wx' })
  console.log(summary)
}

main().catch(error => {
  const safe = /^(?:Cartesia credential|Usage:)/.test(error.message)
  console.error(safe ? error.message : 'Cartesia lab could not start or save its report')
  process.exitCode = 1
})
