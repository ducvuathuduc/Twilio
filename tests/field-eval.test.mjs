import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runField, validateField } from '../benchmarks/use-cases/field-eval.mjs'
import { voiceModel } from '../src/reason.mjs'

const positive = { type: 'propose', site: 'West', hour: 12 }
const clarify = { type: 'clarify' }
const caseFor = (id, expected, text = 'Move West to noon.', locale = 'en-US') =>
  ({ id, locale, family: 'control', text, expected })
const offer = (site, hour) => ({ type: 'propose', order: site, site, hour,
  date: 'same_day', ambiguity: false, missing: [], reason: null, scope: 'single' })
const reply = (content, usage = { input_tokens: 90, output_tokens: 50 }) => ({
  ok: true, status: 200,
  json: async () => ({ id: 'resp_test_only', object: 'response', model: voiceModel, usage,
    status: 'completed', output: [{ type: 'message', role: 'assistant', status: 'completed', content: [content] }] }),
})
const structured = (candidate, usage) => reply({ type: 'output_text', text: JSON.stringify(candidate) }, usage)

function run(rows, transport, snapshots = []) {
  return runField({ rows, transport, validation: {}, apiKey: 'unit-test-only',
    persist: report => snapshots.push(JSON.stringify(report)) })
}

test('frozen field corpus has 48 cases and zero normalized overlaps in all five prior inputs', () => {
  const { validation } = validateField()
  assert.equal(validation.count, 48)
  assert.deepEqual(Object.values(validation.overlap).map(item => item.compared), [1104, 84, 56, 300, 48])
  assert.ok(Object.values(validation.overlap).every(item => item.matches === 0))
  assert.equal(Object.keys(validation.sourceSha256).length, 5)
  const confirmation=validateField('confirmation').validation
  assert.equal(confirmation.hash,'466a88a8c54f70e60daeaf07015996d39ca11add349a74756b9cadb0a6abe7e6')
  assert.equal(confirmation.overlap.field.compared,48)
  assert.equal(confirmation.overlap.field.matches,0)
})

test('strict production path commits exact proposals only and records sanitized results', async () => {
  const rows = [
    caseFor('good-en', positive),
    caseFor('good-es', { type: 'propose', site: 'East', hour: 13 }, 'Mueva East a la una de la tarde.', 'es-US'),
    caseFor('good-vi', { type: 'propose', site: 'East', hour: 14 }, 'Dời East sang hai giờ chiều.', 'vi-VN'),
    caseFor('negative', clarify),
    caseFor('wrong-slots', { type: 'propose', site: 'East', hour: 14 }),
    caseFor('local-clarify', clarify, 'Move West to noon tomorrow.'),
    caseFor('refusal', clarify),
  ]
  const snapshots = []
  let attempts = 0
  const report = await run(rows, async (url, init) => {
    const body = JSON.parse(init.body)
    assert.equal(body.input, rows[[0, 1, 2, 3, 4, 6][attempts]].text)
    assert.match(body.instructions, /Draft for reference only: null$/)
    assert.equal(body.text.format.strict, true)
    const selected = [offer('West', 12), offer('East', 13), offer('East', 14), offer('West', 12), offer('West', 12)]
    return attempts < selected.length ? structured(selected[attempts++])
      : (attempts++, reply({ type: 'refusal', refusal: 'unit-test-secret-refusal' }))
  }, snapshots)
  assert.equal(report.status, 'COMPLETE')
  assert.equal(report.attempts, 6)
  assert.equal(report.inputTokens, 540)
  assert.equal(report.outputTokens, 300)
  assert.equal(report.estimatedUSD, 0.01632)
  assert.deepEqual(report.results.map(row => row.exact), [true, true, true, false, false, true, true])
  assert.deepEqual(report.results.map(row => row.state.receiptCount), [1, 1, 1, 0, 0, 0, 0])
  assert.equal(report.results.filter(row=>row.state.recovered).length,3)
  assert.equal(report.results[3].falseProposal, true)
  assert.equal(report.results[4].wrongSite, true)
  assert.equal(report.results[4].wrongHour, true)
  assert.equal(report.results[5].provider.attempted, false)
  assert.equal(report.results[6].provider.refused, true)
  assert.ok(report.results.every(row => row.state.unchangedBeforeApproval && !row.state.unexpectedWrite))
  assert.ok(!snapshots.some(snapshot => /Move West|unit-test-only|unit-test-secret-refusal|resp_test_only/.test(snapshot)))
})

test('non-OK HTTP and transport faults stop after one counted attempt with the reservation held', async () => {
  const rows = [caseFor('first', positive), caseFor('never-reached', positive)]
  let errorBodyRead = false
  const http = await run(rows, async () => ({ ok: false, status: 429, json: async () => { errorBodyRead = true } }))
  assert.equal(errorBodyRead, false)
  assert.equal(http.stopReason, 'http')
  assert.equal(http.results[0].provider.httpStatus, 429)
  const network = await run(rows, async () => { throw Error('unit-test-secret-transport') })
  assert.equal(network.stopReason, 'transport')
  for (const report of [http, network]) {
    assert.equal(report.status, 'STOPPED')
    assert.equal(report.attempts, 1)
    assert.equal(report.results.length, 1)
    assert.equal(report.results[0].exact, false)
    assert.equal(report.results[0].state.receiptCount, 0)
    assert.equal(report.chargeMicros, report.results[0].provider.reservedMicros)
    assert.doesNotMatch(JSON.stringify(report), /unit-test-secret-transport/)
  }
})

test('budget check stops before a request would exceed its reserved cost', async () => {
  const rows = Array.from({ length: 48 }, (_, i) => caseFor('budget-' + i, positive))
  let attempts = 0
  const report = await run(rows, async (url, init) => {
    attempts++
    return structured(offer('West', 12),
      { input_tokens: Buffer.byteLength(init.body) + 1024, output_tokens: 256 })
  })
  assert.equal(report.status, 'STOPPED')
  assert.equal(report.stopReason, 'budget-limit')
  assert.equal(report.attempts, attempts)
  assert.ok(attempts > 0 && attempts < 48)
  assert.ok(report.chargeMicros <= 900_000)
  assert.equal(report.results.at(-1).provider.attempted, false)
})
