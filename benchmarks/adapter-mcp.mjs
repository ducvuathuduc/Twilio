import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { performance } from 'node:perf_hooks'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { Engine } from '../src/engine.mjs'
import { JsonAdapter } from '../src/adapters/json.mjs'
import { SqliteAdapter } from '../src/adapters/sqlite.mjs'
import { openReceiptReader } from '../src/mcp.mjs'

const sampleCount = 128
const byteCount = value => Buffer.byteLength(JSON.stringify(value))
const elapsed = start => performance.now() - start
const millis = number => Number(number.toFixed(4))
const stats = samples => {
  const sorted = [...samples].sort((a, b) => a - b)
  const percentile = p => millis(sorted[Math.ceil(p * sorted.length) - 1])
  return { p50Ms: percentile(.5), p95Ms: percentile(.95), maxMs: millis(sorted.at(-1)) }
}

function onboard(construct, path) {
  const start = performance.now()
  const adapter = construct(path)
  const pin = '683907'
  const engine = new Engine({ adapter, pin, now: () => Date.parse('2026-12-14T00:00:00.000Z') })
  try {
    assert.equal(engine.step({ type: 'auth', pin }).status, 'ready')
    const proposal = engine.step({ type: 'propose', site: 'East', hour: 13, source: 'Move East to one PM' })
    const result = engine.step({ type: 'confirm', code: proposal.code })
    assert.equal(result.status, 'committed')
    return { revision: result.receipt.revision, setupAndFirstCommitMs: millis(elapsed(start)) }
  } finally {
    engine.close()
  }
}

const dir = mkdtempSync(join(tmpdir(), 'vte-mcp-measure-'))
let child, childExit
try {
  const path = join(dir, 'ledger.sqlite')
  const sqlite = onboard(file => new SqliteAdapter(file), path)
  const json = onboard(file => new JsonAdapter(file), join(dir, 'ledger.json'))
  const scope = { path, tenant: 'synthetic-desk', principal: 'local-evaluation', sites: ['East'] }
  const direct = openReceiptReader(scope)
  try {
    const start = performance.now()
    child = spawn(process.execPath, [fileURLToPath(new URL('../src/mcp.mjs', import.meta.url))], {
      stdio: ['pipe', 'pipe', 'ignore'], env: {
        ...process.env, LEDGER_PATH: scope.path, VTE_MCP_TENANT: scope.tenant,
        VTE_MCP_PRINCIPAL: scope.principal, VTE_MCP_SITES: scope.sites.join(','),
      },
    })
    childExit = new Promise(resolve => child.once('close', resolve))
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
    let id = 0
    const message = body => JSON.stringify({ jsonrpc: '2.0', ...body }) + '\n'
    const request = async (method, params) => {
      const key = ++id
      const sent = message({ id: key, method, params })
      child.stdin.write(sent)
      const line = await lines.next()
      assert.equal(line.done, false)
      const received = JSON.parse(line.value)
      assert.equal(received.id, key)
      assert.ok(received.result, JSON.stringify(received.error))
      return { result: received.result, wireBytes: Buffer.byteLength(sent) + Buffer.byteLength(line.value) + 1 }
    }
    await request('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'bench', version: '1' } })
    child.stdin.write(message({ method: 'notifications/initialized' }))
    const discovery = await request('tools/list')
    const coldMs = millis(elapsed(start))
    const args = { name: 'get_receipt', arguments: { revision: sqlite.revision } }
    const verified = direct.get(sqlite.revision)
    for (let i = 0; i < 12; i++) await request('tools/call', args)
    const directMs = [], mcpMs = []
    let bytes, mcpResult
    for (let i = 0; i < sampleCount; i++) {
      const directStart = performance.now()
      const receipt = direct.get(sqlite.revision)
      directMs.push(elapsed(directStart))
      const mcpStart = performance.now()
      const response = await request('tools/call', args)
      mcpMs.push(elapsed(mcpStart))
      assert.deepEqual(receipt, verified)
      assert.deepEqual(response.result.structuredContent, verified)
      bytes = response.wireBytes
      mcpResult = response.result
    }
    console.log(JSON.stringify({
      sampleCount, sequential: true, transport: 'local stdio, no network or model',
      onboarding: { sqlite, json }, mcpSpawnInitializeDiscoveryMs: coldMs,
      direct: { ...stats(directMs), catalogBytes: 0, returnedReceiptBytes: byteCount(verified), wireBytes: 0 },
      mcp: { ...stats(mcpMs), catalogBytes: byteCount(discovery.result.tools),
        returnedReceiptBytes: byteCount(mcpResult.structuredContent), toolResultBytes: byteCount(mcpResult),
        lastCallWireBytes: bytes },
    }, null, 2))
  } finally {
    direct.close()
  }
} finally {
  if (child) { child.stdin.end(); await childExit }
  rmSync(dir, { recursive: true, force: true })
}
