import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Engine } from '../src/engine.mjs'

const command = fileURLToPath(new URL('../src/inspect.mjs', import.meta.url))
const fixedTime = Date.parse('2026-12-13T09:25:03.000Z')
const pin = '807204'

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'pourshift-inspect-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  return cwd
}

function inspect(cwd, { path, html } = {}) {
  const { LEDGER_PATH: _inherited, ...env } = process.env
  if (path) env.LEDGER_PATH = path
  const result = spawnSync(process.execPath, [command, ...(html ? ['--html'] : [])], {
    cwd, env, encoding: 'utf8', timeout: 5000,
  })
  assert.equal(result.status, 0, result.stderr || result.error?.message)
  return result.stdout
}

function writeReceipt(ledger, changeReceipt = () => {}) {
  const engine = new Engine({ path: ledger, pin, now: () => fixedTime })
  try {
    assert.equal(engine.step({ type: 'auth', pin }).status, 'ready')
    const proposal = engine.step({ type: 'propose', site: 'East', hour: 13, source: 'private source' })
    const result = engine.step({ type: 'confirm', code: proposal.code })
    assert.equal(result.status, 'committed')
    changeReceipt(engine)
    return result.receipt
  } finally {
    engine.close()
  }
}

test('the default inspector shows the real slots and receipt and leaves the ledger unchanged', t => {
  const cwd = fixture(t)
  const ledger = join(cwd, 'pourshift.sqlite')
  const receipt = writeReceipt(ledger)
  const before = readFileSync(ledger)
  const output = inspect(cwd)
  assert.match(output, /West.*10:00.*pending.*1/)
  assert.match(output, /East.*13:00.*pending.*2/)
  assert.match(output, /East.*11:00.*13:00.*2.*2026-12-13T09:25:03\.000Z/)
  assert.ok(output.includes(receipt.id))
  assert.ok(!output.includes(receipt.source_hash))
  assert.doesNotMatch(output, /private source/)
  assert.deepEqual(readFileSync(ledger), before)
})

test('HTML mode uses the configured ledger and escapes receipt data', t => {
  const cwd = fixture(t)
  const ledger = join(cwd, 'alternate ledger.sqlite')
  const input = '<script>alert("untrusted")</script>&'
  writeReceipt(ledger, engine => engine.db.prepare('UPDATE receipts SET id = ?').run(input))
  const output = inspect(cwd, { path: ledger, html: true })
  assert.match(output, /^<!doctype html>/i)
  assert.match(output, /Synthetic dispatch/)
  assert.match(output, /11:00[\s\S]*13:00/)
  assert.match(output, /<td>2<\/td><td>1<\/td>\s*<td><time>2026-12-13T09:25:03\.000Z<\/time>/)
  assert.match(output, /&lt;script&gt;alert\(&quot;untrusted&quot;\)&lt;\/script&gt;&amp;/)
  assert.doesNotMatch(output, /<script|https?:\/\/|source_hash|private source/i)
  assert.ok(!existsSync(join(cwd, 'pourshift.sqlite')))
})

test('a missing or empty ledger displays a useful message without creating or seeding a database', t => {
  const cwd = fixture(t)
  const ledger = join(cwd, 'pourshift.sqlite')
  assert.match(inspect(cwd), /No ledger file found/)
  assert.ok(!existsSync(ledger))
  writeFileSync(ledger, '')
  assert.match(inspect(cwd, { html: true }), /No orders recorded/)
  assert.equal(readFileSync(ledger).length, 0)
})
