import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkRelease, scanSecrets } from './gates.mjs'
import { execFileSync } from 'node:child_process'

test('only an ignored, untracked local environment stays outside the publication scan', t => {
  const root = mkdtempSync(join(tmpdir(), 'pourshift-ignore-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  const git = (...args) => execFileSync('git', args, {cwd:root, stdio:'pipe'})
  git('init', '--quiet', '--template=')
  writeFileSync(join(root, '.env.local'), 'TEST=synthetic')
  assert.equal(scanSecrets(root).length, 1)
  writeFileSync(join(root, '.gitignore'), '.env.local\n')
  assert.deepEqual(scanSecrets(root), [])
  git('add', '--force', '--', '.env.local')
  assert.equal(scanSecrets(root)[0].kind, 'environment file')
})

test('example config rejects populated provider fields without exposing their values', t => {
  const root = mkdtempSync(join(tmpdir(), 'pourshift-example-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  writeFileSync(join(root, '.env.example'), 'PORT=8080\nSTOP_CALLS=1\nTWILIO_ACCOUNT_SID=\n')
  assert.deepEqual(scanSecrets(root), [])
  writeFileSync(join(root, '.env.example'), 'CARTESIA_API_KEY=synthetic-value\n')
  const matches=scanSecrets(root)
  assert.equal(matches.length,1)
  assert.ok(!JSON.stringify(matches).includes('synthetic-value'))
})

test('secret scan reports location and kind without returning values', t => {
  const root = mkdtempSync(join(tmpdir(), 'pourshift-gates-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  mkdirSync(join(root, 'node_modules'))
  mkdirSync(join(root, 'tests'))
  writeFileSync(join(root, 'node_modules', '.env'), 'ignored')
  writeFileSync(join(root, '.env.example'), 'OPENAI_API_KEY=\nDEMO_PIN=\n')
  const syntheticPin = '123' + '456'
  writeFileSync(join(root, 'tests', 'gateway.test.mjs'),
    "TWILIO_AUTH_TOKEN:randomBytes(20).toString('hex'),DEMO_PIN:'" + syntheticPin + "'")
  assert.deepEqual(scanSecrets(root), [])
  const sentinel = 'a'.repeat(32)
  writeFileSync(join(root, 'config.json'), '{\n  "TWILIO_AUTH_TOKEN": "' + sentinel + '"\n}')
  const cartesia = ['sk', 'car', 'a'.repeat(24)].join('_')
  writeFileSync(join(root, 'notes.md'), 'Token: ' + cartesia)
  writeFileSync(join(root, '.env.local'), 'TEST=local')
  writeFileSync(join(root, 'settings.toml'), 'DEMO_PIN="' + syntheticPin + '"')
  const findings = scanSecrets(root)
  assert.deepEqual(findings.map(({ kind }) => kind).sort(), ['Cartesia key', 'credential assignment', 'demo PIN assignment', 'environment file'])
  assert.ok(findings.some(item => item.file === 'config.json' && item.line === 2))
  assert.ok(!JSON.stringify(findings).includes(sentinel))
  assert.ok(!JSON.stringify(findings).includes(cartesia))
})

test('release blocks pending, missing, malformed and extra evidence and allows reviewed artifacts', () => {
  const pending = JSON.parse(readFileSync(new URL('./release-evidence.json', import.meta.url)))
  const all = Object.fromEntries(Object.keys(pending).map(key => [key, {
    status: 'PASS', artifact: 'verified evidence ID', reviewer: 'Release operator'
  }]))
  assert.deepEqual(checkRelease(all), [])
  assert.equal(checkRelease(pending).length, Object.keys(all).length)
  const [first, second] = Object.keys(all)
  delete all[first]
  all[second].artifact = ' '
  all.unknown = { status: 'PASS' }
  assert.deepEqual(checkRelease(all).sort(), [first, second, 'unknown'].sort())
  assert.ok(checkRelease(null).length > 0)
})
