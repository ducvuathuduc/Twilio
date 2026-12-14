import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

const protocolVersion = '2025-11-25'
const maxFrame = 8192
const maxRequests = 1024
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const tool = {
  name: 'get_receipt',
  description: 'Read a committed PourShift receipt by exact revision within the operator-configured scope.',
  inputSchema: {
    type: 'object', properties: { revision: { type: 'integer', minimum: 1 } },
    required: ['revision'], additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
}

export function openReceiptReader({ path, tenant, principal, sites, audit = () => {} }) {
  if (typeof path !== 'string' || !path || !/^[\w-]{1,64}$/.test(tenant ?? '')
    || !/^[\w-]{1,64}$/.test(principal ?? '') || !Array.isArray(sites) || !sites.length
    || sites.some(site => site !== 'West' && site !== 'East')) {
    throw Error('The local ledger, tenant, principal and site allowlist must be configured by the operator')
  }
  const db = new DatabaseSync(path, { readOnly: true, timeout: 500 })
  let select
  try {
    select = db.prepare(`SELECT id,site,old_hour AS oldHour,new_hour AS newHour,version,revision,
      committed_at AS committedAt FROM receipts WHERE revision=?`)
  } catch (error) {
    db.close()
    throw error
  }
  const allowed = new Set(sites)
  return {
    close: () => db.close(),
    get(revision) {
      if (!Number.isSafeInteger(revision) || revision <= 0) throw RangeError('Expected a positive revision')
      const row = select.get(revision)
      const result = row && allowed.has(row.site) ? { status: 'committed', ...row } : { status: 'unavailable' }
      audit({ principal, tenant, operation: 'get_receipt', result: result.status })
      return result
    },
  }
}

function runStdio() {
  const { stdin, stdout, stderr, env } = process
  const reader = openReceiptReader({
    path: env.LEDGER_PATH, tenant: env.VTE_MCP_TENANT, principal: env.VTE_MCP_PRINCIPAL,
    sites: env.VTE_MCP_SITES?.split(','), audit: row => stderr.write(`${JSON.stringify(row)}\n`),
  })
  let phase = 'initial'
  let frame = ''
  let handled = 0
  let closed = false
  function close() {
    if (closed) return
    closed = true
    reader.close()
    stdin.destroy()
  }
  const reply = (id, body) => stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, ...body })}\n`)
  const error = (id, code, message) => reply(id, { error: { code, message } })
  function receive(line) {
    let request
    try { request = JSON.parse(line) } catch { return error(null, -32700, 'Parse error') }
    if (!isObject(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string') {
      return error(null, -32600, 'Invalid request')
    }
    const { id, method, params } = request
    if (id === undefined) {
      if (phase === 'initialized' && method === 'notifications/initialized') phase = 'ready'
      return
    }
    if (typeof id !== 'string' && !Number.isSafeInteger(id)) return error(null, -32600, 'Invalid request ID')
    if (method === 'ping') return reply(id, { result: {} })
    if (phase === 'initial' && method === 'initialize') {
      if (typeof params?.protocolVersion !== 'string' || !isObject(params.capabilities)
        || typeof params.clientInfo?.name !== 'string' || typeof params.clientInfo?.version !== 'string') {
        return error(id, -32602, 'Invalid initialize parameters')
      }
      phase = 'initialized'
      return reply(id, { result: { protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'pourshift-read', version: '2.0.0' } } })
    }
    if (phase !== 'ready') return error(id, -32600, 'Initialize the MCP connection first')
    if (method === 'tools/list') return reply(id, { result: { tools: [tool] } })
    if (method !== 'tools/call') return error(id, -32601, 'Method not found')
    const args = params?.arguments
    if (params?.name !== tool.name || !isObject(args) || Object.keys(args).length !== 1
      || !Number.isSafeInteger(args.revision) || args.revision <= 0) {
      return error(id, -32602, 'Specify get_receipt and one positive revision')
    }
    try {
      const result = reader.get(args.revision)
      reply(id, { result: { structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] } })
    } catch {
      reply(id, { result: { isError: true, content: [{ type: 'text', text: 'Receipt lookup unavailable' }] } })
    }
  }
  stdin.setEncoding('utf8')
  stdin.on('data', data => {
    const lines = data.split('\n')
    lines[0] = frame + lines[0]
    frame = lines.pop()
    if (Buffer.byteLength(frame) > maxFrame) return close()
    for (const line of lines) {
      if (Buffer.byteLength(line) > maxFrame || ++handled > maxRequests) return close()
      receive(line)
    }
  })
  stdin.on('end', close)
  stdin.on('error', close)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { runStdio() } catch {
    process.stderr.write('PourShift MCP could not open the configured local read-only scope.\n')
    process.exitCode = 1
  }
}
