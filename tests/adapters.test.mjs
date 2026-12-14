import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Engine } from '../src/engine.mjs'
import { JsonAdapter } from '../src/adapters/json.mjs'
import { SqliteAdapter } from '../src/adapters/sqlite.mjs'

const pin = '685041'
const now = () => 1760000000000

for (const Backend of [SqliteAdapter, JsonAdapter]) {
  test(`${Backend.name} enforces the shared contract and recovers by exact revision`, t => {
    const dir = mkdtempSync(join(tmpdir(), 'vte-contract-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const path = join(dir, 'ledger')
    let adapter = new Backend(path)
    let engine = new Engine({ adapter, pin, now })
    try {
      assert.equal(adapter.manifest.version, 1)
      assert.ok(adapter.manifest.capabilities.includes('reconcile'))
      assert.deepEqual(adapter.read('East'), { site: 'East', hour: 11, version: 1, status: 'pending' })
      assert.equal(engine.step({ type: 'status' }).status, 'denied')
      engine.step({ type: 'auth', pin })
      const propose = () => engine.step({ type: 'propose', site: 'East', hour: 13, source: 'Move East to one PM' })
      const rollback = propose()
      assert.equal(engine.step({ type: 'confirm', code: rollback.code, fault: 'afterWrite' }).status, 'failed')
      assert.equal(adapter.read('East').hour, 11)
      assert.equal(adapter.receipt(rollback.revision), undefined)
      const approved = propose()
      assert.equal(engine.step({ type: 'confirm', code: approved.code, fault: 'lostAck' }).status, 'unknown')
      assert.equal(engine.step({ type: 'confirm', code: approved.code }).status, 'invalid')
      assert.equal(adapter.read('East').hour, 13)
      const receipt = adapter.receipt(approved.revision)
      engine.close()
      engine = null
      adapter = new Backend(path)
      engine = new Engine({ adapter, pin, now })
      assert.equal(engine.step({ type: 'status', revision: approved.revision }).status, 'denied')
      engine.step({ type: 'auth', pin })
      assert.deepEqual(engine.step({ type: 'status', revision: approved.revision }), { status: 'verified', receipt })
    } finally {
      engine?.close()
    }
  })
}

test('the JSON test backend requires single owner while open', t => {
  const dir = mkdtempSync(join(tmpdir(), 'vte-owner-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'ledger.json')
  const owner = new JsonAdapter(path)
  try {
    assert.throws(() => new JsonAdapter(path), { code: 'EEXIST' })
  } finally {
    owner.close()
  }
  new JsonAdapter(path).close()
})
