import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Engine } from '../src/engine.mjs'
import { JsonAdapter } from '../src/adapters/json.mjs'
import { SqliteAdapter } from '../src/adapters/sqlite.mjs'

const pin = '948051'
const sites = ['West', 'East']
const rng = seed => range => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return (seed >>> 8) % range
}
const normalize = ({ code, receipt, ...result }) => receipt
  ? { ...result, receipt: { ...receipt, id: '(unique per backend)' } }
  : result

test('seeded interleavings agree across adapters, preserving effect and recovery invariants', t => {
  const dir = mkdtempSync(join(tmpdir(), 'vte-order-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const outcomes = new Set()
  for (let seed = 1; seed <= 24; seed++) {
    let time = Date.parse('2026-12-14T01:00:00Z')
    const next = rng(seed)
    const backends = [new SqliteAdapter(':memory:'), new JsonAdapter(join(dir, `${seed}.json`))]
    const runs = backends.map(adapter => ({
      adapter, sessions: [0, 1].map(() => new Engine({ adapter, pin, now: () => time })), challenges: [],
    }))
    try {
      for (const run of runs) for (const session of run.sessions) session.step({ type: 'auth', pin })
      for (let i = 0; i < 48; i++) {
        const index = next(2)
        const kind = next(14)
        const site = sites[next(2)]
        const hour = 12 + next(3)
        const nth = next(runs[0].challenges.length + 1)
        if (kind === 13) time += 60000
        const outcomesNow = runs.map(({ adapter, sessions, challenges }) => {
          const session = sessions[index]
          const action = { type: ['propose','propose','confirm','confirm','confirm','confirm','partial',
            'interrupt','clarify','disconnect','auth','status','escalate','status'][kind] }
          if (kind < 2) Object.assign(action, { site, hour, source: `synthetic ${site} ${hour}` })
          if (kind >= 2 && kind <= 5) {
            const candidate = (kind === 2 ? challenges.filter(c => c.index === index).at(-1) : challenges[nth])
              ?? challenges.filter(c => c.index === index).at(-1)
            Object.assign(action, { code: candidate?.code ?? 'invalid', fault: [undefined,'beforeWrite','afterWrite','lostAck'][kind - 2] })
          }
          if (kind === 10) action.pin = pin
          if (kind === 11) action.revision = challenges[nth]?.revision ?? 99999

          const before = sites.map(key => adapter.read(key))
          const countBefore = adapter.receipt()?.revision ?? 0
          const result = session.step(action)
          outcomes.add(result.status)
          if (result.status === 'proposed') challenges.push({ ...result, index })
          const after = sites.map(key => adapter.read(key))
          const recent = adapter.receipt()
          if (result.status === 'committed' || result.status === 'unknown') {
            assert.ok(recent.revision > countBefore, `new receipt at ${seed}/${i}`)
            const oldRow = before.find(row => row.site === recent.site)
            assert.equal(recent.old_hour, oldRow.hour)
            assert.equal(recent.version, oldRow.version + 1)
            assert.deepEqual(after, before.map(row => row.site === recent.site
              ? { ...row, hour: recent.new_hour, version: recent.version } : row))
            assert.equal(adapter.receipt(recent.revision).id, recent.id)
          } else {
            assert.equal(recent?.revision ?? 0, countBefore)
            assert.deepEqual(after, before)
          }
          assert.notEqual(after[0].hour, after[1].hour)
          return { result: normalize(result), after }
        })
        assert.deepEqual(outcomesNow[0], outcomesNow[1], `adapter parity at seed ${seed}, event ${i}`)
      }
    } finally {
      for (const run of runs) run.sessions[0].close()
    }
  }
  for (const required of ['committed', 'denied', 'invalid', 'unknown', 'failed', 'verified', 'conflict']) {
    assert.ok(outcomes.has(required), `covered outcome ${required}`)
  }
})
