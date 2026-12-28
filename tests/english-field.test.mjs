import {test} from 'node:test'
import assert from 'node:assert/strict'
import {englishFieldCases, englishFieldProfile, runEnglishField} from '../harness/english-field.mjs'

test('English field cases cover 11 industries with distinct caller prompts and fixed labels', () => {
  assert.equal(englishFieldCases.length, 132)
  assert.equal(new Set(englishFieldCases.map(row => row.id)).size, 132)
  assert.equal(new Set(englishFieldCases.map(row => row.text)).size, 132)
  const groups = Object.groupBy(englishFieldCases, row => row.industry)
  assert.equal(Object.keys(groups).length, 11)
  for (const [industry, rows] of Object.entries(groups)) {
    assert.equal(rows.length, 12, industry)
    assert.equal(rows.filter(row => row.prior).length, 2, industry)
    assert.equal(rows.filter(row => row.expected.type === 'fallback').length, 2, industry)
    const entries = englishFieldProfile(industry).entries
    for (const row of rows.filter(row => row.expected.type === 'answer')) {
      assert.ok(entries.some(entry => entry.question === row.expected.question), row.id)
    }
    for (const row of rows.filter(row => row.prior)) {
      const prior = entries.find(entry => entry.question === row.prior)
      assert.ok(prior, row.id)
      assert.notEqual(prior.answer, entries.find(entry => entry.question === row.expected.question)?.answer, row.id)
    }
  }
})

test('English field audit reports misses and rejects incorrect policies or stale replies', async t => {
  const report = await runEnglishField()
  assert.equal(report.rows.length, 132)
  for (const row of report.rows) {
    assert.notEqual(row.outcome, 'incorrect', row.id)
    assert.notEqual(row.outcome, 'stale-reply', row.id)
  }
  assert.equal(report.rows.filter(row => row.staleSuppressed === true).length, 22)
  assert.equal(report.rows.filter(row => row.outcome === 'safe-fallback').length, 22)
  for (const stage of report.summary) t.diagnostic(stage.scenario + ' ' + JSON.stringify(stage.outcomes))
})
