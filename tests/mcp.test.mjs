import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Engine } from '../src/engine.mjs'

const program = fileURLToPath(new URL('../src/mcp.mjs', import.meta.url))
const pin = '865203'

function seed(path) {
  const engine = new Engine({ path, pin })
  try {
    engine.step({ type: 'auth', pin })
    return ['West', 'East'].map((site, i) => {
      const p = engine.step({ type: 'propose', site, hour: 12 + i, source: 'private command' })
      return engine.step({ type: 'confirm', code: p.code }).receipt
    })
  } finally {
    engine.close()
  }
}

test('stdio MCP discovers only exact-revision reads and denies data outside its operator scope', { timeout: 6000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'vte-mcp-'))
  const ledger = join(dir, 'ledger.sqlite')
  const [west, east] = seed(ledger)
  const before = readFileSync(ledger)
  const child = spawn(process.execPath, [program], { stdio: ['pipe', 'pipe', 'pipe'], env: {
    ...process.env, LEDGER_PATH: ledger, VTE_MCP_TENANT: 'synthetic-desk', VTE_MCP_PRINCIPAL: 'judge', VTE_MCP_SITES: 'East',
  } })
  const exit = new Promise(resolve => child.once('close', resolve))
  t.after(async () => { child.stdin.end(); await exit; rmSync(dir, { recursive: true, force: true }) })
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const send = body => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...body })}\n`)
  let id = 0
  const request = async (method, params) => {
    const key = ++id
    send({ id: key, method, params })
    const next = await lines.next()
    assert.equal(next.done, false)
    const response = JSON.parse(next.value)
    assert.equal(response.id, key)
    return response
  }
  let audit = ''
  child.stderr.on('data', chunk => { audit += chunk })
  const protocolVersion = '2025-11-25'
  assert.equal((await request('tools/list')).error.code, -32600)
  const hello = await request('initialize', { protocolVersion, capabilities: {}, clientInfo: { name: 'test', version: '1' } })
  assert.equal(hello.result.protocolVersion, protocolVersion)
  assert.deepEqual(hello.result.capabilities, { tools: {} })
  send({ method: 'notifications/initialized' })
  assert.deepEqual((await request('ping')).result, {})
  const tools = (await request('tools/list')).result.tools
  assert.deepEqual(tools.map(tool => tool.name), ['get_receipt'])
  assert.equal(tools[0].annotations.readOnlyHint, true)

  const get = args => request('tools/call', { name: 'get_receipt', arguments: args })
  const authorized = await get({ revision: east.revision })
  assert.deepEqual(authorized.result.structuredContent, {
    status: 'committed', id: east.id, site: 'East', oldHour: 11, newHour: 13,
    version: 2, revision: east.revision, committedAt: east.committed_at,
  })
  assert.doesNotMatch(JSON.stringify(authorized), /source_hash|private command/)
  assert.deepEqual((await get({ revision: west.revision })).result, (await get({ revision: 99999 })).result)
  assert.equal((await get({ revision: west.revision, tenant: 'synthetic-desk' })).error.code, -32602)
  assert.equal((await request('tools/call', { name: 'execute', arguments: {} })).error.code, -32602)
  child.stdin.end()
  assert.equal(await exit, 0)
  assert.match(audit, /"operation":"get_receipt".*"result":"committed"/)
  assert.doesNotMatch(audit, /private command|source_hash/)
  assert.deepEqual(readFileSync(ledger), before)
})
