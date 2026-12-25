import { DatabaseSync } from 'node:sqlite'
import { matchesReceipt } from './adapters/contract.mjs'

function scopeId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value)
}

// A trusted operator selects the file and the allowlist. Neither the caller
// nor the MCP client can widen that scope or provide SQL.
export function openReceiptReader({ path, tenant, principal, sites, audit = () => {} }) {
  if (typeof path !== 'string' || !path || !scopeId(tenant) || !scopeId(principal)
      || !Array.isArray(sites) || !sites.length || sites.length > 2 ||
      sites.some(site => site !== 'West' && site !== 'East')) {
    throw Error('The local ledger, tenant, principal and site allowlist must be configured by the operator')
  }
  const allowed = new Set(sites)
  const db = new DatabaseSync(path, {readOnly:true, timeout:500, allowExtension:false})
  try {
    const columns = 'id,site,old_hour,new_hour,version,revision,committed_at'
    const byId = db.prepare('SELECT ' + columns + ' FROM receipts WHERE revision=?')
    const batch = db.prepare('SELECT ' + columns + ' FROM receipts WHERE revision>? AND site IN (?,?) ORDER BY revision LIMIT ?')
    function project(row) {
      if (!matchesReceipt(row, row.revision) || !allowed.has(row.site) ||
          !Number.isFinite(Date.parse(row.committed_at))) throw Error('Invalid committed receipt')
      return { status:'committed', id:row.id, site:row.site, oldHour:row.old_hour, newHour:row.new_hour,
        version:row.version, revision:row.revision, committedAt:row.committed_at }
    }
    return {
      close:() => db.close(),
      get(revision) {
        if (!Number.isSafeInteger(revision) || revision <= 0) throw RangeError('Expected a positive revision')
        const row = byId.get(revision)
        const result = row && allowed.has(row.site) ? project(row) : { status:'unavailable' }
        audit({principal,tenant,operation:'get_receipt',result:result.status})
        return result
      },
      after(cursor, limit) {
        if (!Number.isSafeInteger(cursor) || cursor < 0) throw RangeError('Invalid receipt cursor')
        if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw RangeError('Batch size must be 1 to 100')
        const [a,b=a] = allowed
        const rows = batch.all(cursor,a,b,limit).map(project)
        audit({principal,tenant,operation:'read_batch',count:rows.length})
        return rows
      }
    }
  } catch (error) {
    db.close()
    throw error
  }
}
