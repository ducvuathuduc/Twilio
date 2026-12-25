import {readFileSync, statSync} from 'node:fs'
import {isAbsolute, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {receiptEvent} from './dispatch-events.mjs'
import {deliverPracticeTask,verifyPracticeTask,readJson} from './business-sync.mjs'

const hub = 'https://api.hubapi.com'
const leaseMs = 30_000
const maxCallMs = 180_000
const numericId = /^[1-9]\d{0,18}$/
const badConfig = () => Error('Invalid post-call HubSpot configuration')
const day = ms => new Date(ms).toISOString().slice(0,10)
const ownFile = (left,right) => {
  if(resolve(left)===resolve(right))return true
  const a=statSync(left,{throwIfNoEntry:false})
  const b=statSync(right,{throwIfNoEntry:false})
  return Boolean(a && b && a.dev===b.dev && a.ino===b.ino)
}

function settings(env) {
  const {YARDLINE_POST_CALL_FILE:file,YARDLINE_POST_CALL_DB:path}=env
  if(file===undefined && path===undefined)return
  const until=Date.parse(env.PUBLIC_VOICE_UNTIL)
  if(env.PUBLIC_VOICE_SANDBOX!=='1' || env.VOICE_CLIENT_IDENTITY!==undefined ||
    ![file,path,env.PUBLIC_VOICE_ADMISSION_DB,env.LEDGER_PATH].every(v=>typeof v==='string' && isAbsolute(v)) ||
    !Number.isFinite(until) || new Date(until).toISOString()!==env.PUBLIC_VOICE_UNTIL ||
    [file,env.LEDGER_PATH,env.PUBLIC_VOICE_ADMISSION_DB].some(other=>ownFile(path,other)))throw badConfig()
  const stat=statSync(file)
  if(!stat.isFile() || stat.size>16_384 || (process.platform!=='win32' && stat.mode & 0o007))
    throw badConfig()
  const {tenant,dailyLimit,hubspot,queueOnly=false}=JSON.parse(readFileSync(file,'utf8'))
  if(typeof tenant!=='string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(tenant) ||
    !Number.isInteger(dailyLimit) || dailyLimit<1 || dailyLimit>50 || typeof queueOnly!=='boolean' ||
    typeof hubspot?.account!=='string' || !numericId.test(hubspot.account) ||
    (queueOnly ? hubspot.token!==undefined :
      typeof hubspot.token!=='string' || !/^[A-Za-z0-9._~-]{8,512}$/.test(hubspot.token)) ||
    (hubspot.ownerId!==undefined && (typeof hubspot.ownerId!=='string' || !numericId.test(hubspot.ownerId))))
    throw badConfig()
  return {path,tenant,dailyLimit,hubspot,until,queueOnly}
}

async function authorize(config,request,signal) {
  const get=async path=>request(hub+path,{
    method:'GET',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(4000)]),
    headers:{authorization:'Bearer '+config.token,accept:'application/json'}
  })
  try {
    const result=await get('/account-info/v3/details')
    if(result.status!==200){await result.body?.cancel();return false}
    if(String((await readJson(result)).portalId)!==config.account)return false
    const tasks=await get('/crm/v3/objects/tasks?limit=1&properties=hs_task_type')
    await tasks.body?.cancel()
    return tasks.status===200
  } catch {return false}
}

export function openPostCallFromEnv(env,request=fetch,clock=Date.now) {
  let config
  try {config=settings(env)} catch {throw badConfig()}
  if(!config)return
  const {tenant,dailyLimit,path,hubspot,until,queueOnly}=config
  const db=new DatabaseSync(path,{timeout:500,allowExtension:false})
  const controller=new AbortController()
  let running=false,closed=false
  const scope=JSON.stringify([tenant,hubspot.account,hubspot.ownerId??null,until])
  try {
    const foreign=db.prepare(`SELECT 1 FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'
      AND name NOT IN ('practice_scope','practice_tasks','practice_due','practice_confirmations')`).get()
    if(foreign)throw badConfig()
    db.exec(`CREATE TABLE IF NOT EXISTS practice_scope (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1), scope TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS practice_tasks (
      id TEXT PRIMARY KEY, payload TEXT NOT NULL, offered TEXT NOT NULL,
      ready INTEGER NOT NULL, attempted TEXT, at INTEGER NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('pending','sending','sent','uncertain'))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS practice_due ON practice_tasks(state,ready);
    CREATE TABLE IF NOT EXISTS practice_confirmations (
      id TEXT PRIMARY KEY REFERENCES practice_tasks(id), task TEXT NOT NULL, verified INTEGER
    ) STRICT;`)
    db.prepare('INSERT OR IGNORE INTO practice_scope VALUES (1,?)').run(scope)
    if(db.prepare('SELECT scope FROM practice_scope').get().scope!==scope)throw badConfig()
  }catch(error){
    db.close()
    throw error
  }

  const insert=db.prepare(`INSERT OR IGNORE INTO practice_tasks (id,payload,offered,ready,at,state)
    SELECT ?,?,?,?,?,'pending' WHERE (SELECT count(*) FROM practice_tasks WHERE offered=?) < ?`)
  const claim=db.prepare(`UPDATE practice_tasks SET state='sending', attempted=?, at=? WHERE rowid=(
    SELECT rowid FROM practice_tasks WHERE state='pending' AND ready<=? ORDER BY ready,rowid LIMIT 1
  ) AND (SELECT count(*) FROM practice_tasks WHERE attempted=?) < ?
    RETURNING id,payload`)
  const finish=db.prepare("UPDATE practice_tasks SET state=?,at=? WHERE id=? AND state='sending'")

  function stage(receipt,deadlineEpochMs) {
    const now=clock()
    if(closed || now>=until || !Number.isSafeInteger(deadlineEpochMs) ||
      deadlineEpochMs<now || deadlineEpochMs>Math.min(until,now+maxCallMs))return false
    const event=receiptEvent(tenant,receipt)
    const committed=Date.parse(event.time)
    if(committed>now || committed<now-maxCallMs)return false
    event.id=event.id.toLowerCase()
    event.time=new Date(committed).toISOString()
    const utc=day(now)
    return insert.run(event.id,JSON.stringify(event),utc,deadlineEpochMs,now,utc,dailyLimit).changes===1
  }

  function release(id) {
    if(closed||typeof id!=='string')return false
    const now=clock()
    return db.prepare("UPDATE practice_tasks SET ready=min(ready,?) WHERE id=? AND state='pending'")
      .run(now,id.toLowerCase()).changes===1
  }

  async function tick() {
    if(closed || running || queueOnly)return {attempted:0}
    running=true
    try {
      const now=clock()
      db.prepare("UPDATE practice_tasks SET state='uncertain',at=? WHERE state='sending' AND at<=?")
        .run(now,now-leaseMs)
      if(now>=until || db.prepare('SELECT count(*) AS n FROM practice_tasks WHERE attempted=?').get(day(now)).n>=dailyLimit ||
        !db.prepare("SELECT 1 FROM practice_tasks WHERE state='pending' AND ready<=? LIMIT 1").get(now))
        return {attempted:0}
      if(!await authorize(hubspot,request,controller.signal) || closed)return {attempted:0}
      const at=clock()
      if(at>=until)return {attempted:0}
      const utc=day(at)
      const job=claim.get(utc,at,at,utc,dailyLimit)
      if(!job)return {attempted:0}
      let state='uncertain'
      try {
        const result=await deliverPracticeTask(hubspot,JSON.parse(job.payload),request,controller.signal)
        if(result.id && !closed)db.prepare('INSERT INTO practice_confirmations(id,task) VALUES(?,?)').run(job.id,result.id)
        state=result.state
      }
      catch {/* The provider may have accepted the write. Preserve the ambiguous result. */}
      if(!closed)finish.run(state,clock(),job.id)
      return {attempted:1}
    } finally {running=false}
  }

  async function reconcile(receiptId,taskId) {
    if(queueOnly || closed || typeof receiptId!=='string')return false
    const row=db.prepare(`SELECT state,payload,task FROM practice_tasks LEFT JOIN practice_confirmations USING(id)
      WHERE id=? AND state IN ('sent','uncertain')`).get(receiptId)
    if(!row || (row.task && taskId && row.task!==taskId))return false
    const id=row.task??taskId
    if(!id || !await authorize(hubspot,request,controller.signal) || closed)return false
    const event=JSON.parse(row.payload)
    if(event.id!==receiptId || event.source!=='urn:yardline:desk:'+tenant)return false
    if(!await verifyPracticeTask(hubspot,event,id,request,controller.signal)||closed)return false
    db.exec('BEGIN IMMEDIATE')
    try{
      const result=db.prepare(`INSERT INTO practice_confirmations (id,task,verified) VALUES (?,?,?)
        ON CONFLICT(id) DO UPDATE SET verified=excluded.verified WHERE task=excluded.task`).run(receiptId,id,clock())
      if(result.changes!==1){db.exec('ROLLBACK');return false}
      db.prepare("UPDATE practice_tasks SET state='sent',at=? WHERE id=? AND state='uncertain'").run(clock(),receiptId)
      db.exec('COMMIT')
      return true
    }catch(error){if(db.isTransaction)db.exec('ROLLBACK');throw error}
  }

  function status() {
    const states={pending:0,sending:0,sent:0,uncertain:0}
    for(const row of db.prepare('SELECT state,count(*) AS total FROM practice_tasks GROUP BY state').all())
      states[row.state]=row.total
    return {configured:!queueOnly,queueOnly,dailyLimit,states}
  }
  function close() {
    if(closed)return
    closed=true
    controller.abort()
    db.close()
  }
  return {stage,release,tick,status,reconcile,close,preflight:async()=>!queueOnly && await authorize(hubspot,request,controller.signal)}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try {
    const queue=openPostCallFromEnv(process.env)
    if(!queue)throw badConfig()
    if(process.argv[2]==='--reconcile'){
      const verified=await queue.reconcile(process.argv[3],process.argv[4])
      console.log(JSON.stringify({verified}))
      queue.close()
      if(!verified)process.exitCode=1
    }else if(process.argv.includes('--preflight')){
      const ready=await queue.preflight()
      console.log(JSON.stringify({ready}))
      queue.close()
      if(!ready)process.exitCode=1
    }else{
      const once=()=>queue.tick().catch(()=>{console.error('Post-call queue unavailable')})
      const timer=setInterval(once,15_000)
      for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{clearInterval(timer);queue.close()})
      await once()
    }
  } catch {
    console.error('Post-call HubSpot configuration unavailable')
    process.exitCode=1
  }
}
