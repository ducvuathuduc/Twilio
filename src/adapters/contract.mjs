/** @typedef {{site: 'West'|'East', hour: number, version: number, status: string}} Order */
/** @typedef {{id:string, site:string, old_hour:number, new_hour:number, version:number, revision:number, committed_at:string, source_hash:string}} Receipt */
/** @typedef {{before:Order, hour:number, id:string, revision:number, sourceHash:string, until:number}} Approved */
/** @typedef {{now:()=>number, fault?:'beforeWrite'|'afterWrite'|'lostAck', disable?:'freshness'|'version'|null}} ExecutionOptions */
/** @typedef {{status:'invalid'|'failed'|'conflict'|'unknown'}|{status:'committed',receipt:Receipt}} Outcome */
/** @typedef {{version:1, name:string, ownership:string, capabilities:readonly string[]}} Manifest */
/**
 * Trusted in-process adapter. The Engine owns approval and calls execute only after accepting a code.
 * The adapter atomically checks revision, deadline and business constraints and records a verified receipt.
 * The voice recovery claim must be durable before beginVoiceRecovery returns true.
 * Clearing a claim must compare its revision so a later claim cannot be removed accidentally.
 * @typedef {{manifest:Manifest, close:()=>void, read:(site:string)=>Order|undefined,
 * available:(hour:number)=>boolean, reserve:(digest:string,options?:{voice?:boolean})=>number|undefined,
 * voiceRecovery:()=>number|undefined, beginVoiceRecovery:(revision:number)=>boolean,
 * clearVoiceRecovery:(revision:number)=>void,
 * execute:(change:Approved,options:ExecutionOptions)=>Outcome, receipt:(revision?:number)=>Receipt|undefined}} Adapter
 */

export const capabilities = Object.freeze(['discover', 'read', 'preview', 'execute', 'verify', 'reconcile'])

export function manifest(name, ownership) {
  return Object.freeze({ version: 1, name, ownership, capabilities })
}

export function makeReceipt(change, version, now) {
  return {
    id: change.id, site: change.before.site, old_hour: change.before.hour,
    new_hour: change.hour, version, revision: change.revision,
    committed_at: new Date(now()).toISOString(), source_hash: change.sourceHash,
  }
}

// Matching only the revision can turn a misrouted adapter response into a
// false confirmation. History may describe an older version of the order.
export function matchesReceipt(receipt, revision, change) {
  if (!receipt || typeof receipt.id !== 'string' || !receipt.id ||
      !['East', 'West'].includes(receipt.site) ||
      !Number.isSafeInteger(receipt.revision) || receipt.revision <= 0 ||
      (revision !== undefined && receipt.revision !== revision) ||
      !Number.isInteger(receipt.old_hour) || receipt.old_hour < 0 || receipt.old_hour > 23 ||
      ![12, 13, 14].includes(receipt.new_hour) || receipt.new_hour === receipt.old_hour ||
      !Number.isSafeInteger(receipt.version) || receipt.version < 2) return false
  return !change || (change.id === receipt.id && change.before.site === receipt.site &&
    change.before.hour === receipt.old_hour && change.hour === receipt.new_hour &&
    change.before.version + 1 === receipt.version && change.sourceHash === receipt.source_hash)
}
