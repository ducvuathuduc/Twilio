import { pathToFileURL } from 'node:url'
import { openReceiptReader } from './receipt-store.mjs'
import { receiptEvent } from './dispatch-events.mjs'

// The receipt is recorded with the change. Revision gaps are expected.
// Consumers advance their own cursor only after durably handling the batch.
export function readBatch(scope, after = 0, limit = 25) {
  const reader = openReceiptReader(scope)
  try {
    const rows = reader.after(after,limit)
    return { next:rows.at(-1)?.revision ?? after, events:rows.map(row=>receiptEvent(scope.tenant,row)) }
  } finally { reader.close() }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const [cursor='0',limit='25',...extra] = process.argv.slice(2)
    if (extra.length || !/^(0|[1-9]\d*)$/.test(cursor) || !/^[1-9]\d*$/.test(limit)) throw Error()
    const { LEDGER_PATH:path, VTE_MCP_TENANT:tenant, VTE_MCP_PRINCIPAL:principal, VTE_MCP_SITES } = process.env
    const scope = {path,tenant,principal,sites:VTE_MCP_SITES?.split(','),audit:item=>console.error(JSON.stringify(item))}
    console.log(JSON.stringify(readBatch(scope,Number(cursor),Number(limit))))
  } catch {
    console.error('Receipt export failed. Check the local ledger, read scope, cursor and limit.')
    process.exitCode=1
  }
}
