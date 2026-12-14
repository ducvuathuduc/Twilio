import assert from 'node:assert/strict'
import { test } from 'node:test'
import { evaluate, planSample, candidates } from '../benchmarks/use-cases/models.mjs'

const testCase = (id = 'qa-DO-NOT-SEND') => ({
  id, locale: 'en-US', family: 'normal-DO-NOT-SEND', text: 'Move East to one PM.',
  expected: { type: 'propose', site: 'East', hour: 13 }
})
const decision = {
  type: 'propose', site: 'East', hour: 13, order: 'East', date: 'same_day',
  ambiguity: false, missing: [], reason: null, scope: 'single'
}

test('selects deterministic locale-balanced cases and keeps oracle metadata off the wire', async () => {
  const source = ['en-US', 'es-US', 'vi-VN'].flatMap(locale => Array.from({ length: 10 }, (_, i) => ({
    ...testCase(locale + i), locale, family: i % 2 ? 'normal' : 'boundary',
    expected: i % 3 ? decision : { type: 'clarify' }
  })))
  const subset = planSample(source, 4)
  assert.deepEqual(subset, planSample([...source].reverse(), 4))
  assert.deepEqual(['en-US', 'es-US', 'vi-VN'].map(locale => subset.filter(c => c.locale === locale).length), [4, 4, 4])
  const seen = []
  const outcome = await evaluate([testCase()], candidates, { openai: 'fixture', groq: 'fixture' }, async (url, req) => {
    const payload = JSON.parse(req.body)
    assert.doesNotMatch(req.body, /DO-NOT-SEND|expected/)
    const structure = payload.text?.format ?? payload.response_format?.json_schema
    assert.equal(structure.strict, true)
    assert.equal(payload.max_output_tokens ?? payload.max_completion_tokens, 256)
    seen.push(structure.schema)
    const base = { model: payload.model }
    return new Response(JSON.stringify(url.includes('groq') ? {
      ...base, choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(decision) } }],
      usage: { prompt_tokens: 100, completion_tokens: 60 }
    } : {
      ...base, status: 'completed',
      output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(decision) }] }],
      usage: { input_tokens: 100, output_tokens: 60 }
    }))
  })
  assert.equal(seen.length, 3)
  assert.deepEqual(seen[0], seen[1])
  assert.deepEqual(seen[0], seen[2])
  assert.equal(outcome.requestCount, 3)
  assert.equal(outcome.models.length, 3)
  assert.equal(outcome.models[0].matched.correct, 1)
  assert.equal(outcome.models[0].shadow.correct, 1)
  assert.equal(outcome.models[0].shadow.capturesConsumed, 1)
  assert.equal(outcome.models[1].shadow.correct, 1)
  assert.equal(outcome.models[2].shadow, null)
})

test('stops on billing limit and does not expose provider error contents', async () => {
  let count = 0
  const outcome = await evaluate(Array.from({ length: 8 }, (_, i) => testCase('x' + i)), [candidates[0]], { openai: 'fixture' }, async () => {
    count++
    return new Response('sensitive response', { status: 429 })
  }, { concurrency: 1 })
  assert.equal(count, 1)
  assert.equal(outcome.stop.status, 429)
  assert.doesNotMatch(JSON.stringify(outcome), /sensitive response/)
})

test('declines new calls when earlier usage or reserved costs exhaust the ceilings', async () => {
  const never = () => assert.fail('should not start a request')
  const outcome = await evaluate([testCase()], [candidates[1]], { openai: 'fixture' }, never,
    { concurrency: 1, priorRequests: 35, priorUsd: 3.999 })
  assert.equal(outcome.requestCount, 0)
  assert.equal(outcome.stop.reason, 'budget_preflight')
  await assert.rejects(evaluate([testCase()], [candidates[0]], { openai: 'fixture' }, never,
    { priorRequests: 900 }), /Request cap/)
})
