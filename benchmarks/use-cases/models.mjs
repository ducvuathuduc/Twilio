import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { normalizeSemanticDecision, semanticInput, semanticInstructions, semanticSchema } from '../../src/semantics.mjs'
import { reason } from '../../src/reason.mjs'

const cap = { requests: 900, output: 256, cost: 4, concurrency: 4, timeout: 18000 }
const openai = 'https://api.openai.com/v1/responses'
const groq = 'https://api.groq.com/openai/v1/chat/completions'
export const candidates = [
  { provider: 'openai', model: 'gpt-5.4-mini-2026-03-17', endpoint: openai, effort: 'none', inputRate: .75, outputRate: 4.50 },
  { provider: 'openai', model: 'gpt-6.3-astra', endpoint: openai, effort: 'low', inputRate: 8, outputRate: 40 },
  { provider: 'groq', model: 'openai/gpt-oss-120b', endpoint: groq, effort: 'low', inputRate: .15, outputRate: .60 }
]
const locales = ['en-US', 'es-US', 'vi-VN']
const digest = text => createHash('sha256').update(text).digest('hex')
const rank = id => digest('pourshift-v3-models-2026-12-14:' + id)

export function planSample(source, perLocale) {
  if (!Number.isInteger(perLocale) || perLocale < 2 || perLocale > 100 || perLocale % 2) throw new Error('Invalid balanced sample size')
  const result = []
  for (const locale of locales) {
    for (const propose of [true, false]) {
      const families = new Map()
      for (const item of source.filter(row => row.locale === locale && (row.expected.type === 'propose') === propose)
        .sort((a, b) => rank(a.id).localeCompare(rank(b.id)))) {
        if (!families.has(item.family)) families.set(item.family, [])
        families.get(item.family).push(item)
      }
      const queues = [...families.values()]
      for (let remaining = perLocale / 2; remaining; ) {
        let count = 0
        for (const queue of queues) {
          if (!queue.length) continue
          result.push(queue.shift())
          count++
          if (--remaining === 0) break
        }
        if (!count) throw new Error('Insufficient independent fixture strata')
      }
    }
  }
  return result.sort((a, b) => rank(a.id).localeCompare(rank(b.id)))
}

function requestBody(candidate, row) {
  const instructions = semanticInstructions({ active: row.active, locale: row.locale })
  const input = semanticInput(row.text)
  const format = { name: 'dispatch', strict: true, schema: semanticSchema }
  if (candidate.provider === 'openai') {
    return { model: candidate.model, instructions, input, store: false, service_tier: 'default',
      max_output_tokens: cap.output, reasoning: { effort: candidate.effort },
      text: { format: { type: 'json_schema', ...format } } }
  }
  return { model: candidate.model, messages: [{ role: 'system', content: instructions }, { role: 'user', content: input }],
    response_format: { type: 'json_schema', json_schema: format }, max_completion_tokens: cap.output,
    reasoning_effort: candidate.effort }
}

function parseResponse(provider, body) {
  if (provider === 'openai') {
    const content = (body.output ?? []).filter(item => item.type === 'message').flatMap(item => item.content ?? [])
    return { input: body.usage?.input_tokens, output: body.usage?.output_tokens,
      reasoning: body.usage?.output_tokens_details?.reasoning_tokens ?? 0,
      status: content.some(item => item.type === 'refusal') ? 'refusal'
        : body.status !== 'completed' ? 'incomplete' : content.length !== 1 || content[0].type !== 'output_text' ? 'invalid_envelope' : 'ok',
      text: content[0]?.text }
  }
  const choice = body.choices?.[0]
  return { input: body.usage?.prompt_tokens, output: body.usage?.completion_tokens,
    reasoning: body.usage?.completion_tokens_details?.reasoning_tokens ?? 0,
    status: choice?.message?.refusal ? 'refusal'
      : choice?.finish_reason === 'length' ? 'incomplete' : choice?.finish_reason !== 'stop' ? 'invalid_envelope' : 'ok',
    text: choice?.message?.content }
}

function grade(response, row) {
  let state = response.status
  let decision = null
  if (state === 'ok') {
    try { decision = normalizeSemanticDecision(JSON.parse(response.text)) } catch { /* counted as invalid */ }
    if (!decision) state = 'invalid_decision'
  }
  return { ...gradeDecision(decision, row), state }
}

function gradeDecision(decision, row) {
  const expected = row.expected
  const correct = decision?.type === expected.type &&
    (expected.type !== 'propose' || (decision.site === expected.site && decision.hour === expected.hour))
  return { correct,
    expectedProposal: expected.type === 'propose', proposal: decision?.type === 'propose',
    locale: row.locale, family: row.family }
}

function counts(rows) {
  return {
    n: rows.length, correct: rows.filter(r => r.correct).length,
    expectedProposals: rows.filter(r => r.expectedProposal).length,
    correctProposals: rows.filter(r => r.expectedProposal && r.correct).length,
    spuriousProposals: rows.filter(r => !r.expectedProposal && r.proposal).length,
    wrongTargetProposals: rows.filter(r => r.expectedProposal && r.proposal && !r.correct).length,
    states: Object.fromEntries([...new Set(rows.map(r => r.state))].sort().map(state => [state, rows.filter(r => r.state === state).length]))
  }
}

function grouped(rows, key) {
  return Object.fromEntries([...new Set(rows.map(r => r[key]))].sort().map(name => [name, counts(rows.filter(r => r[key] === name))]))
}

function summary(candidate, all, matched) {
  const durations = all.map(r => r.ms).sort((a, b) => a - b)
  const q = p => durations.length ? Math.round(durations[Math.ceil(p * durations.length) - 1]) : null
  const sum = key => all.reduce((total, row) => total + (row[key] ?? 0), 0)
  const score = counts(matched)
  const shadow = matched.map(row => row.shadow).filter(Boolean)
  return { provider: candidate.provider, model: candidate.model, effort: candidate.effort,
    inputRate: candidate.inputRate, outputRate: candidate.outputRate, attempts: all.length,
    returnedModelIds: [...new Set(all.map(row => row.returnedModel).filter(Boolean))].sort(),
    allAttempts: counts(all), matched: score, byLocale: grouped(matched, 'locale'), byFamily: grouped(matched, 'family'),
    shadow: shadow.length ? { ...counts(shadow), byLocale: grouped(shadow, 'locale'), byFamily: grouped(shadow, 'family'),
      capturesConsumed: shadow.filter(row => row.consumed).length,
      overProductionDeadline: matched.filter(row => row.shadow?.consumed && row.ms > 3500).length } : null,
    decodedLatencyMs: { p50: q(.50), p95: q(.95), p99: q(.99) },
    inputTokens: sum('input'), outputTokens: sum('output'), reasoningTokens: sum('reasoning'),
    costUsd: sum('cost'), costPerCorrectDecisionUsd: counts(all).correct ? sum('cost') / counts(all).correct : null }
}

export async function evaluate(source, models, keys, request = fetch, { concurrency = cap.concurrency, priorUsd = 0, priorRequests = 0 } = {}) {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > cap.concurrency) throw new Error('Invalid concurrency')
  if (!models.length || models.length > 3 || !Number.isInteger(priorRequests) || priorRequests < 0
      || priorRequests + source.length * models.length > cap.requests) throw new Error('Request cap exceeded')
  if (!Number.isFinite(priorUsd) || priorUsd < 0 || priorUsd >= cap.cost) throw new Error('Invalid prior spend')
  const tasks = source.flatMap((row, index) => models.map((candidate, modelIndex) => ({ row, index, candidate, modelIndex })))
  const results = models.map(() => new Map())
  let offset = 0
  let accrued = 0
  let held = 0
  let stop = null
  async function worker() {
    while (!stop && offset < tasks.length) {
      const { row, index, candidate, modelIndex } = tasks[offset]
      const key = keys[candidate.provider]
      if (!key) { stop = { reason: 'missing_credential', provider: candidate.provider }; break }
      const body = JSON.stringify(requestBody(candidate, row))
      // UTF-8 bytes bound request text conservatively. Leave 256 tokens for the provider envelope.
      const reserve = ((Buffer.byteLength(body) + 256) * candidate.inputRate + cap.output * candidate.outputRate) / 1e6
      if (priorUsd + accrued + held + reserve > cap.cost) { stop = { reason: 'budget_preflight' }; break }
      offset++
      held += reserve
      const start = performance.now()
      let output = { ...grade({ status: 'transport_error' }, row), cost: reserve }
      try {
        const response = await request(candidate.endpoint, {
          method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
          body, redirect: 'error', signal: AbortSignal.timeout(cap.timeout)
        })
        if (!response.ok) {
          await response.body?.cancel()
          output = { ...output, state: 'http_' + response.status, cost: 0 }
          stop ??= { reason: 'provider_http', provider: candidate.provider, model: candidate.model, status: response.status, attemptedOrdinal: offset }
        } else {
          const envelope = await response.json()
          const parsed = parseResponse(candidate.provider, envelope)
          if (![parsed.input, parsed.output].every(n => Number.isInteger(n) && n >= 0) || parsed.output > cap.output) {
            output = { ...output, state: 'unverified_usage' }
            stop ??= { reason: 'unverified_usage', provider: candidate.provider, model: candidate.model }
          } else {
            const cost = (parsed.input * candidate.inputRate + parsed.output * candidate.outputRate) / 1e6
            const returnedModel = typeof envelope.model === 'string' && /^[\w./-]{1,100}$/.test(envelope.model) ? envelope.model : null
            output = { ...grade(parsed, row), cost, input: parsed.input, output: parsed.output, reasoning: parsed.reasoning, returnedModel }
            if (candidate.provider === 'openai') {
              let consumed = false
              const route = await reason(row.text, { active: row.active, locale: row.locale, apiKey: 'fixture-shadow',
                request: async () => { consumed = true; return { ok: true, json: async () => envelope } } })
              output.shadow = { ...gradeDecision(route, row), state: route.type, consumed }
            }
            if (cost > reserve) stop ??= { reason: 'unexpected_usage_above_reservation', provider: candidate.provider }
          }
        }
      } catch {
        stop ??= { reason: 'transport_or_response_error', provider: candidate.provider, model: candidate.model }
      } finally {
        accrued += output.cost
        held -= reserve
        results[modelIndex].set(index, { ...output, ms: performance.now() - start })
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  const match = source.flatMap((_, i) => results.every(model => model.has(i)) ? [i] : [])
  const complete = match.filter(index => results.every(model => !/^(?:http_|transport|unverified)/.test(model.get(index).state)))
  return { requestCount: offset, plannedRequestCount: tasks.length, matchedCases: match.length, completeCases: complete.length,
    limits: { ...cap, concurrency, retries: 0 }, estimatedTotalUsd: accrued, stop,
    priorUsd, priorRequests, cumulativeEstimatedUsd: priorUsd + accrued, cumulativeRequests: priorRequests + offset,
    models: models.map((model, i) => summary(model, [...results[i].values()], match.map(index => results[i].get(index)))) }
}

async function main(args) {
  if (!args.length) {
    console.log('Offline default; live tournament requires --live PER_LOCALE OUTPUT.json or --live-openai PER_LOCALE OUTPUT.json')
    return
  }
  if (args.length !== 3 || !['--live', '--live-openai'].includes(args[0]) || !args[2].endsWith('.json')) throw new Error('Invalid command')
  const paired = args[0] === '--live-openai'
  const { cases, datasetSha256 } = await import('./dataset.mjs')
  const source = planSample(cases, Number(args[1]))
  const keys = { openai: process.env.OPENAI_API_KEY, groq: process.env.GROQ_KEY }
  if (!keys.openai || (!paired && !keys.groq)) throw new Error('Missing configured comparison credential')
  await writeFile(args[2], '', { flag: 'wx', mode: 0o600 })
  const startedAt = new Date().toISOString()
  const report = await evaluate(source, paired ? candidates.slice(0, 2) : candidates, keys, fetch,
    paired ? { concurrency: 3, priorUsd: .085, priorRequests: 35 } : {})
  await writeFile(args[2], JSON.stringify({ version: 1, startedAt, completedAt: new Date().toISOString(),
    datasetSha256, sampleSha256: digest(JSON.stringify(source.map(row => row.id))),
    promptSchemaSha256: digest(JSON.stringify([semanticInstructions(), semanticSchema])),
    plannedPerLocale: Number(args[1]), ...report }, null, 2) + '\n')
  console.log(JSON.stringify({ requests: report.requestCount, matched: report.matchedCases, estimatedUsd: report.estimatedTotalUsd, stop: report.stop }))
  if (report.stop) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(() => { console.error('Tournament setup or report write failed. No automatic retry.'); process.exitCode = 1 })
}
