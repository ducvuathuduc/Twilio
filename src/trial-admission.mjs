import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {isAbsolute} from 'node:path'

// This limits spend on an explicitly configured synthetic trial. It never authenticates a caller.
// Reserve before issuing TwiML. A dropped or unanswered admission still consumes a slot.
export function trialAdmission(env,path){
  const {STAGING_DESTINATION:destination,STAGING_CALL_LIMIT:limit,STAGING_UNTIL:until}=env
  if([destination,limit,until].every(item=>item===undefined))return
  const expires=Date.parse(until)
  if(!isAbsolute(path)||!/^\+1[2-9]\d{9}$/.test(destination)||!/^[2-6]$/.test(limit)||
      !Number.isFinite(expires)||new Date(expires).toISOString()!==until||expires>Date.now()+86400000){
    throw Error('Invalid staging configuration')
  }
  const db=new DatabaseSync(path)
  try {
    db.exec('CREATE TABLE IF NOT EXISTS trial_admissions (digest TEXT PRIMARY KEY) STRICT')
  } finally { db.close() }
  const admit=(form,existing)=>{
    if(Date.now()>=expires || form.Direction!=='inbound' || form.To!==destination)return false
    if(existing)return existing.ended?false:{lookupOnly:existing.lookupOnly}
    const handle=new DatabaseSync(path)
    try {
      const digest=createHash('sha256').update(form.CallSid).digest('hex')
      const claim=handle.prepare(`INSERT OR IGNORE INTO trial_admissions (digest)
        SELECT ? WHERE (SELECT count(*) FROM trial_admissions) < ?`).run(digest,Number(limit))
      return claim.changes===1?{lookupOnly:claim.lastInsertRowid===Number(limit)}:false
    } finally { handle.close() }
  }
  admit.status=()=>{
    const reader=new DatabaseSync(path,{readOnly:true,timeout:100})
    try {
      const used=reader.prepare('SELECT count(*) AS n FROM trial_admissions').get().n
      const remaining=Math.max(0,Number(limit)-used)
      const state=Date.now()>=expires?'expired':!remaining?'exhausted':remaining===1?'lookup-only':'available'
      return {state,remaining,until}
    } finally {reader.close()}
  }
  return admit
}
