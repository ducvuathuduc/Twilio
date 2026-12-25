import { readFileSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { receiptEvent } from './dispatch-events.mjs'
import { openReceiptReader } from './receipt-store.mjs'

const providers = ['hubspot', 'odoo']
const names = {hubspot:'HubSpot', odoo:'Odoo'}
const tenantPattern = /^[a-zA-Z0-9_-]{1,64}$/
const timeoutMs = 4000
const orphanMs = 30_000

function settingsError() {
  return Error('Business sync configuration is invalid')
}

function isRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
}

function validateProvider(name, config) {
  if (!isRecord(config) || typeof config.token !== 'string' ||
      !/^[A-Za-z0-9._~-]{8,512}$/.test(config.token)) throw settingsError()
  if (name === 'hubspot') {
    if (!tenantPattern.test(config.account ?? '') || config.objectType!==undefined ||
        (config.ownerId!==undefined && !/^[1-9]\d{0,18}$/.test(config.ownerId))) {
      throw settingsError()
    }
    return {
      token:config.token,
      endpoint:'https://api.hubapi.com/crm/v3/objects/tasks',
      ownerId:config.ownerId,
      binding:JSON.stringify([config.account,'tasks',config.ownerId??null])
    }
  }
  const origin = new URL(config.origin)
  if (origin.protocol !== 'https:' || origin.origin !== config.origin ||
      origin.port || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(origin.hostname) ||
      !tenantPattern.test(config.database ?? '') ||
      !/^x_[a-z][a-z0-9_]{0,60}(?:\.[a-z][a-z0-9_]{0,60})*$/.test(config.model ?? '')) {
    throw settingsError()
  }
  return {
    token:config.token, database:config.database,
    endpoint:origin.origin + '/json/2/' + config.model + '/',
    binding:JSON.stringify([origin.origin,config.database,config.model])
  }
}

function destinationMap(config) {
  if (!isRecord(config) || !Object.keys(config).length) throw settingsError()
  return new Map(Object.entries(config).map(([tenant, targets]) => {
    if (!tenantPattern.test(tenant) || !isRecord(targets) || !Object.keys(targets).length ||
        Object.keys(targets).some(name => !providers.includes(name))) throw settingsError()
    return [tenant,new Map(Object.entries(targets).map(([name,target]) => [name,validateProvider(name,target)]))]
  }))
}

function fields(event) {
  const tenant = event.source.slice('urn:yardline:desk:'.length)
  const {site,revision,version,oldHour,newHour} = event.data
  return {
    name:'Yardline receipt ' + event.id,
    event_key:tenant + ':' + event.id,
    site,
    revision:String(revision),
    version:String(version),
    old_hour:String(oldHour),
    new_hour:String(newHour),
    committed_at:event.time
  }
}

function prefixFields(prefix, data) {
  return Object.fromEntries(Object.entries(data).map(([key,value]) => [prefix + key,value]))
}

export async function readJson(response) {
  const chunks = []
  let size = 0
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength
    if (size > 64_000) throw Error('Response exceeds limit')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function postJson(request, config, signal) {
  return async (endpoint, data) => {
    const headers = {
      authorization:'Bearer ' + config.token,
      'content-type':'application/json',
      accept:'application/json'
    }
    if (config.database) headers['x-odoo-database'] = config.database
    const response = await request(endpoint, {
      method:'POST', redirect:'error', signal:AbortSignal.any([signal,AbortSignal.timeout(timeoutMs)]),
      headers, body:JSON.stringify(data)
    })
    if (![200,201].includes(response.status)) {
      await response.body?.cancel()
      throw Error('Provider response unavailable')
    }
    return readJson(response)
  }
}

function matches(expected, actual) {
  return Boolean(actual && Object.entries(expected).every(([key,value]) => actual[key] === value))
}

function taskProperties(config,data) {
  return {
    hs_timestamp:data.committed_at,
    hs_task_subject:'Confirm '+data.site+' delivery at '+data.new_hour+':00 with the crew',
    hs_task_body:'Delivery changed from '+data.old_hour+':00 to '+data.new_hour+':00. Reference '+
      data.revision+'. Order version '+data.version+'. Yardline receipt '+data.event_key,
    hs_task_status:'NOT_STARTED', hs_task_type:'TODO',
    ...(config.ownerId ? {hubspot_owner_id:String(config.ownerId)} : {})
  }
}

function matchesTask(task,expected) {
  if (task?.archived===true || !/^[1-9]\d*$/.test(task?.id ?? '')) return false
  const {hs_timestamp,hs_task_status,...immutable} = expected
  const actual=task.properties
  return matches(immutable,actual) && Date.parse(actual.hs_timestamp)===Date.parse(hs_timestamp) &&
    [hs_task_status,'COMPLETED'].includes(actual.hs_task_status)
}

async function deliver(name, config, event, request, signal) {
  const post = postJson(request, config, signal)
  const data = fields(event)
  if (name === 'hubspot') {
    // Standard CRM tasks require no custom object or custom properties.
    const properties = taskProperties(config,data)
    const body=await post(config.endpoint,{properties})
    return matchesTask(body,properties) ? 'sent' : 'uncertain'
  }
  const expected = prefixFields('x_',data)
  const search = () => post(config.endpoint + 'search_read', {
    domain:[['x_event_key','=',data.event_key]], fields:Object.keys(expected), limit:2
  })
  let existing
  try { existing = await search() } catch { return 'blocked' }
  if (!Array.isArray(existing)) return 'blocked'
  if (existing.length) return existing.length === 1 && matches(expected, existing[0]) ? 'sent' : 'blocked'
  await post(config.endpoint + 'create', {vals_list:[expected]})
  const saved = await search()
  return saved?.length === 1 && matches(expected,saved[0]) ? 'sent' : 'uncertain'
}

function practiceProperties(config,event) {
  const properties=taskProperties(config,fields(event))
  properties.hs_task_subject='[Yardline test] '+properties.hs_task_subject
  properties.hs_task_body='Synthetic call. '+properties.hs_task_body
  return properties
}

export async function deliverPracticeTask(config,event,request,signal) {
  const properties=practiceProperties(config,event)
  const post=postJson(request,config,signal)
  const task=await post('https://api.hubapi.com/crm/v3/objects/tasks',{properties})
  if(!/^[1-9]\d{0,18}$/.test(task?.id??''))return {state:'uncertain'}
  return {id:String(task.id),state:matchesTask(task,properties)?'sent':'uncertain'}
}

export async function verifyPracticeTask(config,event,id,request,signal) {
  if(typeof id!=='string'||!/^[1-9]\d{0,18}$/.test(id))return false
  const properties=practiceProperties(config,event)
  const url=new URL('https://api.hubapi.com/crm/v3/objects/tasks/'+id)
  url.searchParams.set('properties',Object.keys(properties).join(','))
  const response=await request(url.href,{
    method:'GET',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(timeoutMs)]),
    headers:{authorization:'Bearer '+config.token,accept:'application/json'}
  })
  if(response.status!==200){await response.body?.cancel();return false}
  const task=await readJson(response)
  return task?.id===id && task.archived===false && matchesTask(task,properties)
}

function transact(db, run) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = run()
    db.exec('COMMIT')
    return result
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  }
}

function init(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS business_outbox (
      sequence INTEGER PRIMARY KEY,
      tenant TEXT NOT NULL,
      provider TEXT NOT NULL,
      event_id TEXT NOT NULL,
      configuration TEXT NOT NULL,
      payload TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','sent','uncertain','blocked')),
      updated INTEGER NOT NULL,
      UNIQUE(tenant,provider,event_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS business_pending ON business_outbox(state,sequence);
    CREATE TABLE IF NOT EXISTS business_feed (
      id INTEGER PRIMARY KEY CHECK(id=1),
      scope TEXT NOT NULL,
      cursor INTEGER NOT NULL
    ) STRICT;
  `)
}

function listRows(db,tenant) {
  return db.prepare(`SELECT sequence,provider,state,updated FROM business_outbox
     WHERE tenant=? ORDER BY sequence DESC LIMIT 40`).all(tenant).map(item => ({
    id:String(item.sequence), provider:item.provider,
    status:item.state === 'sending' ? 'pending' : item.state,
    at:new Date(item.updated).toISOString()
  }))
}

export function openBusinessSync({path,destinations,request=fetch,feed}) {
  if (typeof path !== 'string' || !isAbsolute(path) || typeof request !== 'function') throw settingsError()
  const targets = destinationMap(destinations)
  const db = new DatabaseSync(path,{timeout:500,allowExtension:false})
  const controller = new AbortController()
  let closed = false
  let running = false
  try {
    init(db)
    if (feed) transact(db,() => {
      db.prepare('INSERT OR IGNORE INTO business_feed VALUES (1,?,?)').run(feed.scope,feed.start)
      if (db.prepare('SELECT scope FROM business_feed').get().scope !== feed.scope) throw settingsError()
    })
  } catch (error) {
    db.close()
    throw error
  }
  const insert = db.prepare(`INSERT OR IGNORE INTO business_outbox
    (tenant,provider,event_id,configuration,payload,updated) VALUES (?,?,?,?,?,?)`)
  const priorEvent = db.prepare(`SELECT payload FROM business_outbox WHERE tenant=? AND event_id=? LIMIT 1`)
  const claim = db.prepare(`UPDATE business_outbox SET state='sending',updated=? WHERE sequence=(
    SELECT min(sequence) FROM business_outbox WHERE state='pending'
  ) RETURNING sequence,tenant,provider,configuration,payload`)
  const finish = db.prepare(`UPDATE business_outbox SET state=?,updated=? WHERE sequence=? AND state='sending'`)
  const orphaned = db.prepare(`UPDATE business_outbox SET state='uncertain',updated=? WHERE state='sending' AND updated<?`)

  function queue(tenant,receipt) {
    if (!tenantPattern.test(tenant ?? '')) throw settingsError()
    const selections = targets.get(tenant)
    if (!selections) return 0
    const event = receiptEvent(tenant,receipt)
    event.id = event.id.toLowerCase()
    event.time = new Date(event.time).toISOString()
    const payload = JSON.stringify(event)
    const prior = priorEvent.get(tenant,event.id)
    if (prior && prior.payload !== payload) throw Error('Business sync rejected a conflicting receipt')
    let inserted = 0
    for (const [name,target] of selections) {
      inserted += insert.run(tenant,name,event.id,target.binding,payload,Date.now()).changes
    }
    return inserted
  }

  async function drain({limit=10}={}) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw RangeError('Invalid delivery limit')
    if (closed || running) return 0
    running = true
    let attempted = 0
    try {
      orphaned.run(Date.now(), Date.now() - orphanMs)
      while (!closed && attempted < limit) {
        const row = claim.get(Date.now())
        if (!row) break
        const target = targets.get(row.tenant)?.get(row.provider)
        let state = 'blocked'
        if (target?.binding === row.configuration) {
          try {
            state = await deliver(row.provider,target,JSON.parse(row.payload),request,controller.signal)
          } catch { state = 'uncertain' }
        }
        if (closed) break
        finish.run(state,Date.now(),row.sequence)
        attempted++
      }
    } finally { running = false }
    return attempted
  }

  return {
    enqueue:(tenant,receipt) => transact(db,() => queue(tenant,receipt)),
    list:(tenant) => targets.has(tenant) ? listRows(db,tenant) : [],
    drain,
    async tick() {
      if (closed || running) return {queued:0,attempted:0}
      const queued = feed ? transact(db,() => {
        let count = 0
        const {cursor} = db.prepare('SELECT cursor FROM business_feed').get()
        const receipts = feed.reader.after(cursor,100)
        for (const receipt of receipts) count += queue(feed.tenant,receipt)
        if (receipts.length) db.prepare('UPDATE business_feed SET cursor=?').run(receipts.at(-1).revision)
        return count
      }) : 0
      return {queued,attempted:await drain()}
    },
    close() {
      if (closed) return
      closed = true
      controller.abort()
      feed?.reader.close()
      db.close()
    }
  }
}

function envSettings(env) {
  const {YARDLINE_BUSINESS_SYNC_FILE:file,YARDLINE_BUSINESS_SYNC_DB:path,LEDGER_PATH:ledger} = env
  if (file === undefined && path === undefined) return
  if (env.PUBLIC_VOICE_SANDBOX === '1' || env.VOICE_CLIENT_IDENTITY !== undefined ||
      ![file,path,ledger].every(item => typeof item === 'string' && isAbsolute(item))) throw settingsError()
  const source = realpathSync(ledger)
  const outbox = statSync(path,{throwIfNoEntry:false})
  const db=statSync(source)
  if (source === resolve(path) || (outbox && db.dev===outbox.dev && db.ino===outbox.ino)) throw settingsError()
  const size = statSync(file).size
  if (size < 2 || size > 16_384) throw settingsError()
  const {tenant,sites,destinations,startAfterRevision=0} = JSON.parse(readFileSync(file,'utf8'))
  if (!tenantPattern.test(tenant ?? '') || !Array.isArray(sites) || !sites.length || sites.length>2 ||
      new Set(sites).size!==sites.length || sites.some(site=>site!=='East' && site!=='West') ||
      !Number.isSafeInteger(startAfterRevision) || startAfterRevision < 0) throw settingsError()
  destinationMap({[tenant]:destinations})
  return {path,source,tenant,sites,destinations,startAfterRevision}
}

export function openBusinessSyncFromEnv(env,request=fetch) {
  let config
  try { config = envSettings(env) } catch { throw settingsError() }
  if (!config) return
  const {path,source,tenant,sites,destinations,startAfterRevision} = config
  const reader = openReceiptReader({path:source,tenant,sites,principal:'business-sync'})
  try {
    return openBusinessSync({path,destinations:{[tenant]:destinations},request,feed:{
      reader, tenant, start:startAfterRevision,
      scope:JSON.stringify([source,tenant,sites.slice().sort(),startAfterRevision])
    }})
  } catch (error) {
    reader.close()
    throw error
  }
}

export function businessSyncStatus(env) {
  const info = (destinations={},detail='Configuration required') => providers.map(id=>({
    id,name:names[id],configured:Object.hasOwn(destinations,id),
    detail:Object.hasOwn(destinations,id) ? (id==='hubspot'?'Follow-up tasks for approved changes':'Committed receipt events') : detail
  }))
  let config
  try { config = envSettings(env) }
  catch { return {providers:info({},'Check server configuration'),sync:[]} }
  if (!config) return {providers:info(),sync:[]}
  let db
  let sync = []
  try {
    db = new DatabaseSync(config.path,{readOnly:true,timeout:200,allowExtension:false})
    sync = listRows(db,config.tenant)
  } catch {/* Outbox is created only by a configured supervisor. */}
  finally { db?.close() }
  return {providers:info(config.destinations),sync}
}

// An operator supplies the ID of an existing task. This path can only read
// HubSpot and confirm one matching local row, never send a new CRM write.
export async function reconcileHubSpot(env,input,request=fetch) {
  const valid=value=>typeof value==='string' && /^[1-9]\d{0,18}$/.test(value)
  if(!valid(input?.sequence)||!valid(input?.taskId)) return {verified:false}
  const config=envSettings(env)
  if(!config?.destinations?.hubspot || !statSync(config.path,{throwIfNoEntry:false})) return {verified:false}
  const target=validateProvider('hubspot',config.destinations.hubspot)
  const db=new DatabaseSync(config.path,{allowExtension:false,timeout:300})
  try {
    const keys=[input.sequence,config.tenant,target.binding]
    const row=db.prepare(`SELECT payload,event_id FROM business_outbox WHERE sequence=? AND tenant=?
      AND configuration=? AND provider='hubspot' AND state='uncertain'`).get(...keys)
    if(!row) return {verified:false}
    const event=JSON.parse(row.payload)
    if(event.id!==row.event_id || event.source!=='urn:yardline:desk:'+config.tenant ||
      !config.sites.includes(event.data.site))return {verified:false}
    const expected=taskProperties(target,fields(event))
    const url=new URL(target.endpoint+'/'+input.taskId)
    url.searchParams.set('properties',Object.keys(expected).join(','))
    const response=await request(url.href,{
      method:'GET',redirect:'error',signal:AbortSignal.timeout(timeoutMs),
      headers:{authorization:'Bearer '+target.token,accept:'application/json'}
    })
    if(response.status!==200) {
      await response.body?.cancel()
      return {verified:false}
    }
    const task=await readJson(response)
    if(task?.id!==input.taskId || task.archived!==false || !matchesTask(task,expected))return {verified:false}
    const change=db.prepare(`UPDATE business_outbox SET state='sent',updated=?
      WHERE sequence=? AND tenant=? AND configuration=? AND provider='hubspot'
      AND state='uncertain' AND payload=?`).run(Date.now(),...keys,row.payload)
    return {verified:change.changes===1}
  } finally {db.close()}
}
