import { DatabaseSync } from 'node:sqlite'
import { performance } from 'node:perf_hooks'
import { runServiceEval, serviceEvalFixture } from '../service-eval.mjs'

const retention = 20

function unavailable(code) {
  return Object.assign(new Error('Evaluation store unavailable'), {code})
}

// Workspace routing selects the path. The evaluator always uses built-in
// fixtures and an offline model stub, so the client submits no evaluation data.
export function createEvals(path, {clock = Date.now} = {}) {
  const db = new DatabaseSync(path, {allowExtension: false, timeout: 250})
  let closed = false
  let running = false
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS workspace_evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      createdAt INTEGER NOT NULL,
      report TEXT NOT NULL
    ) STRICT`)
  } catch (error) {
    db.close()
    throw error
  }
  const latest = db.prepare('SELECT id, createdAt, report FROM workspace_evaluations ORDER BY id DESC LIMIT ?')
  const insert = db.prepare('INSERT INTO workspace_evaluations(createdAt, report) VALUES (?, ?)')
  const trim = db.prepare(`DELETE FROM workspace_evaluations WHERE id IN
      (SELECT id FROM workspace_evaluations ORDER BY id DESC LIMIT -1 OFFSET ?)`)
  function list() {
    if (closed) throw unavailable('store_unavailable')
    return {
      fixture:serviceEvalFixture,
      runs:latest.all(retention).map(({id, createdAt, report})=>({id, createdAt, ...JSON.parse(report)}))
    }
  }
  async function run() {
    if (closed) throw unavailable('store_unavailable')
    if (running) throw unavailable('store_busy')
    running = true
    try {
      const started = performance.now()
      const {fixture, summary, rows} = await runServiceEval()
      const report = JSON.stringify({
        fixture: fixture.fingerprint,
        durationMs: Math.round(performance.now() - started),
        total: rows.length,
        summary
      })
      if (closed) throw unavailable('store_unavailable')
      db.exec('BEGIN IMMEDIATE')
      try {
        insert.run(clock(), report)
        trim.run(retention)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
      return list()
    } finally {
      running = false
    }
  }
  return {list, run, close() {
    if (closed) return
    closed = true
    db.close()
  }}
}
