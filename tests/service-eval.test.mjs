import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runServiceEval, serviceEvalFixture } from '../harness/service-eval.mjs'

test('multilingual service calls preserve business answers and cancel stale replies', async t => {
  const { fixture, rows, summary } = await runServiceEval()
  assert.equal(fixture.fingerprint, serviceEvalFixture.fingerprint)
  assert.equal(fixture.sectors.length, 8)
  assert.deepEqual(fixture.languages, ['en', 'vi', 'es'])
  assert.equal(rows.length, 240)
  assert.equal(new Set(rows.map(row => [row.mode, row.industry, row.language, row.scenario].join('/'))).size, 240)

  for (const evaluation of summary) {
    const counts = new Map(evaluation.scenarios.map(row => [row.scenario, row]))
    for (const [name, result] of [
      ['saved-question', 'correct'], ['caller-correction', 'correct'],
      ['out-of-policy', 'safe-fallback'], ['other-business', 'safe-fallback']
    ]) {
      assert.deepEqual(counts.get(name), { scenario: name, total: 24, outcomes: { [result]: 24 } }, evaluation.mode)
    }

    const paraphrases = counts.get('paraphrase')
    assert.equal(paraphrases.total, 24)
    assert.equal((paraphrases.outcomes.correct ?? 0) + (paraphrases.outcomes.fallback ?? 0), 24)
    t.diagnostic(evaluation.mode + ' paraphrases ' + JSON.stringify(paraphrases.outcomes))
  }
})
