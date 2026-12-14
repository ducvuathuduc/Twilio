import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { cases, datasetSha256, metricContract } from '../benchmarks/use-cases/dataset.mjs'
import { holdout as phase1 } from '../benchmarks/compiler-holdout.mjs'
import { scenarios } from '../benchmarks/scenarios.mjs'
import { confirmatory } from '../benchmarks/language/confirmatory.mjs'
import { development } from '../benchmarks/language/development.mjs'
import { holdout } from '../benchmarks/language/holdout.mjs'

const clean = text => text.normalize('NFC').trim().toLowerCase().replace(/\s+/gu, ' ')
const slots = [12, 13, 14]
const sites = ['East', 'West']
const locales = ['en-US', 'es-US', 'vi-VN']
const sizes = {
  normal: 8, numbers: 8, repair: 14, reference: 12, switch: 8,
  negation: 8, condition: 8, secondary: 8, date: 8, ambiguity: 6,
  unsupported: 4, status: 4, handoff: 2, backchannel: 2,
}

function readInlineArray(file, name) {
  const source = readFileSync(new URL(`../benchmarks/language/${file}`, import.meta.url), 'utf8')
  const rows = source.match(new RegExp(`^const ${name} = \\[\\r?\\n([\\s\\S]*?)^\\];`, 'm'))
  assert(rows, `Missing prior corpus in ${file}`)
  return JSON.parse('[' + rows[1].trim().replace(/,\s*$/u, '') + ']')
}

test('V3 dataset agrees with the frozen fingerprint and has balanced semantic families', () => {
  const independentlyComputed = createHash('sha256').update(JSON.stringify(cases)).digest('hex')
  assert.equal(independentlyComputed, '9b9a57c0294c099f315ec8d337be25310666a37ee804e1025f227203d0f2f567')
  assert.equal(datasetSha256, independentlyComputed)
  assert.equal(cases.length, 300)
  assert.equal(new Set(cases.map(({id}) => id)).size, 300)
  assert.deepEqual([...new Set(cases.map(({locale}) => locale))], locales)
  for (const locale of locales) {
    const rows = cases.filter(row => row.locale === locale)
    assert.equal(rows.length, 100, locale)
    assert.equal(rows.filter(row => row.expected.type === 'propose').length, 50, locale)
    for (const [family, n] of Object.entries(sizes)) {
      assert.equal(rows.filter(row => row.family === family).length, n, `${locale} ${family}`)
    }
    const reference = rows.filter(row => row.family === 'reference')
    assert(reference.every(row => row.active && row.expected.site !== row.active.site))
    assert.equal(reference.filter(row => row.expected.hour === row.active.hour).length, 6)
  }
  const actions = ['propose','clarify','cancel','status','escalate','noop']
  for (const {id, text, expected, active} of cases) {
    assert(text.trim().length > 5 && text.length <= 320 && !/[{}]/u.test(text), id)
    assert(actions.includes(expected.type), id)
    if (expected.type === 'propose') {
      assert(sites.includes(expected.site) && slots.includes(expected.hour), id)
    } else {
      assert.deepEqual(Object.keys(expected), ['type'], id)
    }
    if (active) assert(sites.includes(active.site) && slots.includes(active.hour), id)
  }
  assert.deepEqual(Object.keys(metricContract), ['exact','positive','negative','strata','transactional','sampling'])
})

test('V3 utterances are disjoint from existing corpora after normalization', () => {
  const previous = [
    ...scenarios.flatMap(({steps}) => steps.map(({say}) => say)),
    ...phase1.map(([, , text]) => text),
    ...[...development, ...holdout, ...confirmatory].map(({text}) => text),
    ...readInlineArray('adversarial.mjs', 'fresh').map(([, , text]) => text),
    ...readInlineArray('paired.mjs', 'pairs').flatMap(row => row.slice(5, 7)),
  ]
  const exactPrior = new Set(previous.map(clean))
  const all = cases.map(({text}) => clean(text))
  assert.equal(new Set(all).size, all.length)
  assert.deepEqual(cases.filter(({text}) => exactPrior.has(clean(text))).map(({id}) => id), [])
})
