import {DatabaseSync} from 'node:sqlite'
import {readJson} from '../../src/business-sync.mjs'
import {caseIndustries,caseKinds,caseReasons} from './cases.mjs'

const hubspotOrigin = 'https://api.hubapi.com'
const taskPath = '/crm/v3/objects/tasks'
const timeoutMs = 4000
const leaseMs = 30_000
const providers = ['hubspot', 'odoo']
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const remoteIdPattern = /^[1-9][0-9]{0,18}$/

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function configuration(destinations) {
  if (!record(destinations) || Object.keys(destinations).some(name => !providers.includes(name))) throw Error('Invalid case destinations')
  return new Map(Object.entries(destinations).map(([name, settings]) => {
    if (!record(settings) || typeof settings.token !== 'string' || !/^[A-Za-z0-9._~-]{8,512}$/.test(settings.token) ||
        !Number.isInteger(settings.dailyLimit) || settings.dailyLimit < 1 || settings.dailyLimit > 50) throw Error('Invalid case destination')
    if (name === 'hubspot') {
      if (typeof settings.account !== 'string' || !remoteIdPattern.test(settings.account)) throw Error('Invalid HubSpot account')
      const {account, token, dailyLimit} = settings
      return [name, {account, token, dailyLimit, identity: account}]
    }
    const {origin, database, model, token, dailyLimit} = settings
    const url = new URL(origin)
    if (url.protocol !== 'https:' || url.origin !== origin || url.port ||
        !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) ||
        typeof database !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(database) ||
        typeof model !== 'string' || !/^x_[a-z][a-z0-9_]{0,60}(?:\.[a-z][a-z0-9_]{0,60})*$/.test(model)) throw Error('Invalid Odoo database or case model')
    return [name, {database, token, dailyLimit, endpoint: origin + '/json/2/' + model + '/',
      identity: JSON.stringify([origin,database,model])}]
  }))
}

function matches(expected, actual) {
  return record(actual) && Object.entries(expected).every(([key,value]) => actual[key] === value)
}

function taskProperties(event) {
  if (event.kind === 'refund-review') return {
    hs_timestamp: event.resolvedAt,
    hs_task_subject: 'Review Yardline refund request ' + event.refundId,
    hs_task_body: 'Request ' + event.key + ' for case ' + event.caseId + '. ' + event.industry + '. ' +
      event.amountMinor + ' minor units (' + event.currency + '). Check current approval and payment status in Yardline.',
    hs_task_type: 'TODO',
    hs_task_status: 'NOT_STARTED'
  }
  return {
    hs_timestamp: event.resolvedAt,
    hs_task_subject: 'Yardline service case ' + event.caseId,
    hs_task_body: 'Case ' + event.key + '. ' + event.industry + ' / ' + event.kind + ' / ' + event.reason + '. Status: resolved.',
    hs_task_type: 'TODO',
    hs_task_status: 'NOT_STARTED'
  }
}

function odooFields(event) {
  return {
    x_name: 'Yardline service case ' + event.caseId,
    x_event_key: event.key,
    x_industry: event.industry,
    x_kind: event.kind,
    x_reason: event.reason,
    x_status: 'resolved',
    x_resolved_at: event.resolvedAt
  }
}

function transact(db, run) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const value = run()
    db.exec('COMMIT')
    return value
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  }
}

// The caller supplies a private database path and server-configured destinations.
// Stage only a resolved record returned from the authenticated workspace store.
export function createCaseSync({path,organizationId,destinations={},request=fetch,clock=Date.now}) {
  if (typeof path !== 'string' || !path || typeof organizationId !== 'string' ||
      (organizationId !== 'default' && !uuid.test(organizationId))) throw Error('Invalid case sync workspace')
  const config = configuration(destinations)
  const db = new DatabaseSync(path, {timeout:500,allowExtension:false})
  const controller = new AbortController()
  let closed = false
  let running = false
  try {
    transact(db, () => {
      if (db.prepare(`SELECT 1 FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'
        AND name NOT IN ('case_sync_scope','case_sync_targets','case_sync_outbox','case_sync_pending','case_sync_attempts')`).get()) throw Error('Expected a dedicated case sync database')
      db.exec(`
        CREATE TABLE IF NOT EXISTS case_sync_scope (
          singleton INTEGER PRIMARY KEY CHECK(singleton=1), organization TEXT NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS case_sync_targets (
          destination TEXT PRIMARY KEY, identity TEXT NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS case_sync_outbox (
          caseId TEXT NOT NULL, destination TEXT NOT NULL REFERENCES case_sync_targets(destination),
          event TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('pending','sending','sent','uncertain')),
          remoteId TEXT, updatedAt INTEGER NOT NULL, attemptedDay TEXT,
          PRIMARY KEY (caseId,destination), UNIQUE (destination,remoteId)
        ) STRICT;
        CREATE INDEX IF NOT EXISTS case_sync_pending ON case_sync_outbox(destination,state,updatedAt,caseId);
        CREATE INDEX IF NOT EXISTS case_sync_attempts ON case_sync_outbox(destination,attemptedDay);
      `)
      db.prepare('INSERT OR IGNORE INTO case_sync_scope VALUES (1,?)').run(organizationId)
      if (db.prepare('SELECT organization FROM case_sync_scope').get().organization !== organizationId) throw Error('Case sync workspace changed')
      for (const [destination,target] of config) {
        db.prepare('INSERT OR IGNORE INTO case_sync_targets VALUES (?,?)').run(destination,target.identity)
        if (db.prepare('SELECT identity FROM case_sync_targets WHERE destination=?').get(destination).identity !== target.identity) throw Error('Case sync destination changed')
      }
    })
  } catch (error) {
    db.close()
    throw error
  }

  const insert = db.prepare(`INSERT INTO case_sync_outbox (caseId,destination,event,state,updatedAt)
    VALUES (?,?,?,'pending',?) ON CONFLICT(caseId,destination) DO NOTHING`)
  const find = db.prepare('SELECT event,state,remoteId FROM case_sync_outbox WHERE caseId=? AND destination=?')
  const quantity = db.prepare('SELECT count(*) n FROM case_sync_outbox WHERE destination=? AND attemptedDay=?')
  const next = db.prepare(`SELECT caseId,event FROM case_sync_outbox WHERE destination=? AND state='pending'
    ORDER BY updatedAt,caseId LIMIT 1`)
  const claim = db.prepare(`UPDATE case_sync_outbox SET state='sending',attemptedDay=?,updatedAt=?
    WHERE caseId=? AND destination=? AND state='pending'`)
  const finish = db.prepare(`UPDATE case_sync_outbox SET state=?,remoteId=?,updatedAt=?
    WHERE caseId=? AND destination=? AND state='sending'`)
  const setRemoteId = db.prepare(`UPDATE case_sync_outbox SET remoteId=?
    WHERE caseId=? AND destination=? AND state='sending'`)

  async function call(url, config, data) {
    if (closed) throw Error('Case sync closed')
    const headers = {authorization:'Bearer '+config.token, accept:'application/json'}
    if (config.database) headers['x-odoo-database'] = config.database
    if (data !== undefined) headers['content-type'] = 'application/json'
    const response = await request(url, {method:data===undefined?'GET':'POST', headers, body:JSON.stringify(data),
      redirect:'error', signal:AbortSignal.any([controller.signal,AbortSignal.timeout(timeoutMs)])})
    if (![200,201].includes(response.status)) {
      await response.body?.cancel()
      throw Error('Case sync provider unavailable')
    }
    return readJson(response)
  }

  async function preflight(destination) {
    const target = config.get(destination)
    if (!target || closed) return false
    try {
      if (destination === 'hubspot') {
        const details = await call(hubspotOrigin+'/account-info/v3/details',target)
        if (String(details?.portalId) !== target.account) return false
        const tasks = await call(hubspotOrigin+taskPath+'?limit=1&properties=hs_task_type',target)
        return Array.isArray(tasks?.results)
      }
      const result = await call(target.endpoint+'search_read',target,{
        domain:[['id','=',0]], fields:Object.keys(odooFields({})).concat('id'), limit:1
      })
      return Array.isArray(result) && result.length===0
    } catch {
      return false
    }
  }

  async function verifyHubspot(event, target, id) {
    const expected = taskProperties(event)
    const {hs_timestamp,hs_task_status,...immutable} = expected
    const query = new URLSearchParams({properties:Object.keys(expected).join(',')})
    const actual = await call(hubspotOrigin+taskPath+'/'+id+'?'+query,target)
    return actual?.id === id && actual.archived === false && matches(immutable,actual.properties) &&
      Date.parse(actual.properties.hs_timestamp) === Date.parse(hs_timestamp) &&
      [hs_task_status,'COMPLETED'].includes(actual.properties.hs_task_status)
  }

  async function findOdoo(event,target) {
    const expected = odooFields(event)
    const result = await call(target.endpoint+'search_read',target,{
      domain:[['x_event_key','=',event.key]], fields:Object.keys(expected).concat('id'), limit:2
    })
    if (!Array.isArray(result)) throw Error('Unexpected Odoo case search')
    if (!result.length) return null
    if (result.length !== 1 || !matches(expected,result[0]) ||
        !Number.isSafeInteger(result[0]?.id) || result[0].id < 1) throw Error('Odoo case does not match')
    return String(result[0].id)
  }

  function stage(item) {
    if (closed) throw Error('Case sync closed')
    if (!record(item) || typeof item.id !== 'string' || !uuid.test(item.id) || item.status !== 'resolved' || item.revision !== 3 ||
        !caseKinds.includes(item.kind) || !caseIndustries.includes(item.industry) || !caseReasons.includes(item.reason) ||
        !Number.isSafeInteger(item.updatedAt) || item.updatedAt < 0 || item.updatedAt > clock()) throw Error('Expected a resolved service case')
    const event = JSON.stringify({caseId:item.id,key:organizationId+':'+item.id,kind:item.kind,
      industry:item.industry,reason:item.reason,resolvedAt:new Date(item.updatedAt).toISOString()})
    return transact(db, () => {
      let staged = 0
      for (const destination of config.keys()) {
        const current = find.get(item.id,destination)
        if (current && current.event !== event) throw Error('Case sync payload changed')
        staged += insert.run(item.id,destination,event,clock()).changes
      }
      return {staged}
    })
  }

  // A pending financial request becomes a review task for staff.
  function stageRefund(item) {
    if (closed) throw Error('Case sync closed')
    if (!record(item) || ![item.id,item.caseId].every(value=>typeof value==='string' && uuid.test(value)) ||
        item.id === item.caseId || item.status !== 'pending' || !caseIndustries.includes(item.industry) ||
        !Number.isSafeInteger(item.amountMinor) || item.amountMinor < 1 || item.amountMinor > 100_000_000 ||
        typeof item.currency !== 'string' || !/^[A-Z]{3}$/.test(item.currency)) throw Error('Expected a pending refund request')
    if (!config.has('hubspot')) return {staged:0}
    return transact(db, () => {
      const now = clock()
      const current = find.get(item.id,'hubspot')
      const resolvedAt = current ? JSON.parse(current.event).resolvedAt : new Date(now).toISOString()
      const event = JSON.stringify({caseId:item.caseId,refundId:item.id,key:organizationId+':refund:'+item.id,
        kind:'refund-review',industry:item.industry,amountMinor:item.amountMinor,currency:item.currency,resolvedAt})
      if (current && current.event !== event) throw Error('Refund review payload changed')
      return {staged:insert.run(item.id,'hubspot',event,now).changes}
    })
  }

  async function tick() {
    const summary = {attempted:0,preflightFailed:[]}
    if (closed || running) return summary
    running = true
    try {
      db.prepare(`UPDATE case_sync_outbox SET state='uncertain',updatedAt=? WHERE state='sending' AND updatedAt<=?`)
        .run(clock(),clock()-leaseMs)
      for (const [destination,target] of config) {
        if (closed || !next.get(destination)) continue
        if (quantity.get(destination,new Date(clock()).toISOString().slice(0,10)).n >= target.dailyLimit) continue
        if (!await preflight(destination)) {
          summary.preflightFailed.push(destination)
          continue
        }
        if (closed) break
        const job = transact(db, () => {
          const now = clock()
          const day = new Date(now).toISOString().slice(0,10)
          if (quantity.get(destination,day).n >= target.dailyLimit) return null
          const row = next.get(destination)
          if (row) claim.run(day,now,row.caseId,destination)
          return row
        })
        if (!job) continue
        summary.attempted++
        const event = JSON.parse(job.event)
        let state = 'uncertain'
        let remoteId = null
        try {
          if (destination === 'hubspot') {
            const task = await call(hubspotOrigin+taskPath,target,{properties:taskProperties(event)})
            if (typeof task?.id === 'string' && remoteIdPattern.test(task.id) && !closed) {
              // Persist the returned ID before asking the provider to confirm its contents.
              if (setRemoteId.run(task.id,job.caseId,destination).changes === 1) {
                remoteId = task.id
                if (await verifyHubspot(event,target,remoteId)) state = 'sent'
              }
            }
          } else {
            remoteId = await findOdoo(event,target)
            if (!remoteId) {
              await call(target.endpoint+'create',target,{vals_list:[odooFields(event)]})
              remoteId = await findOdoo(event,target)
            }
            if (remoteId) state = 'sent'
          }
        } catch {
          // The provider may have committed the write. Leave it for read-only reconciliation.
        }
        if (!closed) {
          try {
            finish.run(state,remoteId,clock(),job.caseId,destination)
          } catch (error) {
            if (error.errcode !== 2067) throw error
            finish.run('uncertain',null,clock(),job.caseId,destination)
          }
        }
      }
      return summary
    } finally {
      running = false
    }
  }

  async function reconcile({caseId,eventId=caseId,destination,remoteId}={}) {
    if (closed || typeof eventId !== 'string' || !uuid.test(eventId) || !config.has(destination)) return false
    if (remoteId !== undefined && (typeof remoteId !== 'string' || !remoteIdPattern.test(remoteId))) return false
    const row = find.get(eventId,destination)
    if (!row || row.state !== 'uncertain' || (row.remoteId && remoteId && row.remoteId !== remoteId)) return false
    const target = config.get(destination)
    const event = JSON.parse(row.event)
    try {
      if (!await preflight(destination) || closed) return false
      const id = row.remoteId ?? remoteId
      const verified = destination === 'hubspot'
        ? id && await verifyHubspot(event,target,id) && id
        : await findOdoo(event,target)
      if (closed || !verified || (id && id !== verified)) return false
      return db.prepare(`UPDATE case_sync_outbox SET state='sent',remoteId=?,updatedAt=?
        WHERE caseId=? AND destination=? AND state='uncertain' AND (remoteId IS NULL OR remoteId=?)`)
        .run(verified,clock(),eventId,destination,verified).changes === 1
    } catch {
      return false
    }
  }

  return {
    stage,stageRefund,tick,reconcile,preflight,
    status() {
      const rows = db.prepare(`SELECT caseId,event,destination,state,remoteId,updatedAt FROM case_sync_outbox
        ORDER BY updatedAt DESC,caseId,destination LIMIT 200`).all().map(({event,...row})=>{
        const item = JSON.parse(event)
        return item.kind === 'refund-review' ? {...row,eventId:row.caseId,caseId:item.caseId,kind:item.kind} : row
      })
      return {configured:config.size>0,destinations:[...config.keys()],rows}
    },
    close() {
      if (closed) return
      closed = true
      controller.abort()
      db.close()
    }
  }
}
