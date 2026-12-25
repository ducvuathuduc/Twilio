import assert from 'node:assert/strict'
import {test} from 'node:test'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {createCaseSync} from '../harness/manage/case-sync.mjs'

const date = Date.UTC(2026,11,25,0,0)
const hubspot = {account:'1234',token:'fixture-key',dailyLimit:2}
const odoo = {origin:'https://odoo.example.com',database:'sandbox',model:'x_care_case',token:'fixture-erp',dailyLimit:2}
const response = (data,status=200) => Response.json(data,{status})
const row = (update={}) => ({
  id:randomUUID(),status:'resolved',revision:3,updatedAt:date,
  kind:'service',industry:'telecom',reason:'technical-support', ...update
})

function crm() {
  let properties
  let account = Number(hubspot.account)
  let dropped = false
  let wrongReadback = false
  const requests = []
  const request = async (url, options) => {
    const {origin,pathname} = new URL(url)
    assert.equal(origin,'https://api.hubapi.com')
    assert.equal(options.redirect,'error')
    assert.equal(options.headers.authorization,'Bearer '+hubspot.token)
    requests.push([pathname,options.method])
    if (pathname === '/account-info/v3/details') return response({portalId:account})
    if (pathname.endsWith('/tasks')) {
      if (options.method === 'GET') return response({results:[]})
      properties = JSON.parse(options.body).properties
      if (dropped) throw Error('Lost response')
      return response({id:'123'},201)
    }
    assert.equal(pathname,'/crm/v3/objects/tasks/123')
    return response({id:'123',archived:false,properties:wrongReadback?{...properties,hs_task_subject:'wrong'}:properties})
  }
  return {request,requests,properties:()=>properties,drop:()=>{dropped=true},
    alternate:()=>{account+=1}, wrong:(value)=>{wrongReadback=value}}
}

test('provider opt-in, scoped case payload and verified HubSpot readback', async t => {
  const provider = crm()
  const worker = createCaseSync({path:':memory:',organizationId:'default',
    destinations:{hubspot},request:provider.request,clock:()=>date})
  t.after(()=>worker.close())
  assert.throws(()=>worker.stage(row({status:'claimed'})),/resolved/)
  const item = row({memberId:'do-not-copy',transcript:'redacted',assistantId:randomUUID()})
  assert.deepEqual(worker.stage(item),{staged:1})
  assert.deepEqual(worker.stage(item),{staged:0})
  assert.throws(()=>worker.stage({...item,reason:'other'}),/changed/)
  assert.deepEqual(await worker.tick(),{attempted:1,preflightFailed:[]})
  const {rows:[job]} = worker.status()
  assert.equal(job.state,'sent')
  assert.equal(job.remoteId,'123')
  assert.doesNotMatch(JSON.stringify(provider.properties()),/do-not-copy|redacted|fixture-key/)
  assert.match(provider.properties().hs_task_body,new RegExp(item.id))
  assert.deepEqual(provider.requests.map(([_,method])=>method),['GET','GET','POST','GET'])
  assert.equal((await worker.tick()).attempted,0)
})

test('a provider account mismatch blocks creation while retaining pending status', async t => {
  const provider = crm()
  provider.alternate()
  const workers = [
    createCaseSync({path:':memory:',organizationId:'default',request:provider.request,clock:()=>date}),
    createCaseSync({path:':memory:',organizationId:'default',destinations:{hubspot},request:provider.request,clock:()=>date})
  ]
  t.after(()=>workers.forEach(worker=>worker.close()))
  const [disabled,worker] = workers
  assert.deepEqual(disabled.stage(row()),{staged:0})
  assert.deepEqual(disabled.status(),{configured:false,destinations:[],rows:[]})
  worker.stage(row())
  assert.deepEqual(await worker.tick(),{attempted:0,preflightFailed:['hubspot']})
  assert.equal(worker.status().rows[0].state,'pending')
  assert.equal(provider.requests.length,1)
})

test('approved pending refunds create a single staff review task and preserve the amount', async t => {
  let now = date
  const provider = crm()
  const worker = createCaseSync({path:':memory:',organizationId:'default',
    destinations:{hubspot,odoo},request:provider.request,clock:()=>now})
  t.after(()=>worker.close())
  const item = {id:randomUUID(),caseId:randomUUID(),industry:'retail',amountMinor:1050,currency:'USD',status:'pending'}
  assert.throws(()=>worker.stageRefund({...item,status:'confirmed'}),/pending refund/)
  assert.throws(()=>worker.stageRefund({...item,amountMinor:2.5}),/pending refund/)
  assert.deepEqual(worker.stageRefund(item),{staged:1})
  now+=500
  assert.deepEqual(worker.stageRefund(item),{staged:0})
  assert.throws(()=>worker.stageRefund({...item,amountMinor:12}),/changed/)
  assert.deepEqual(await worker.tick(),{attempted:1,preflightFailed:[]})
  const [job] = worker.status().rows
  assert.equal(job.caseId,item.caseId)
  assert.equal(job.eventId,item.id)
  assert.equal(job.kind,'refund-review')
  assert.equal(job.destination,'hubspot')
  assert.equal(job.state,'sent')
  assert.equal(provider.properties().hs_task_status,'NOT_STARTED')
  assert.match(provider.properties().hs_task_body,/1050 minor units \(USD\)/)
  assert.match(provider.properties().hs_task_body,/Check current approval and payment status in Yardline/)
})

test('case delivery persists ambiguity and reconciles with read-only verification', async t => {
  const folder = mkdtempSync(join(tmpdir(),'yardline-case-sync-'))
  const path = join(folder,'outbox.sqlite')
  const organizationId = randomUUID()
  const provider = crm()
  provider.drop()
  const settings = {path,organizationId,destinations:{hubspot},request:provider.request,clock:()=>date}
  let worker = createCaseSync(settings)
  t.after(()=>{worker.close();rmSync(folder,{recursive:true,force:true})})
  const item = row()
  worker.stage(item)
  await worker.tick()
  worker.close()
  worker = createCaseSync(settings)
  assert.throws(()=>createCaseSync({...settings,organizationId:randomUUID()}),/workspace changed/)
  assert.throws(()=>createCaseSync({...settings,destinations:{hubspot:{...hubspot,account:'987'}}}),/destination changed/)
  assert.deepEqual(worker.stage(item),{staged:0})
  assert.equal((await worker.tick()).attempted,0)
  assert.equal(worker.status().rows[0].state,'uncertain')
  provider.wrong(true)
  assert.equal(await worker.reconcile({caseId:item.id,destination:'hubspot',remoteId:'123'}),false)
  provider.wrong(false)
  assert.equal(await worker.reconcile({caseId:item.id,destination:'hubspot',remoteId:'123'}),true)
  assert.equal(worker.status().rows[0].state,'sent')
  assert.equal(provider.requests.filter(([_,method])=>method==='POST').length,1)
  const observer = new DatabaseSync(path,{readOnly:true})
  try {
    const [stored] = observer.prepare('SELECT event,remoteId FROM case_sync_outbox').all()
    assert.equal(stored.remoteId,'123')
    assert.doesNotMatch(stored.event,/fixture-key/)
  } finally {observer.close()}
})

test('per-provider daily budget and shared claim survive competing SQLite workers',async t=>{
  const folder = mkdtempSync(join(tmpdir(),'yardline-case-cap-'))
  let now = date
  let written = 0
  const settings = {
    path:join(folder,'outbox.sqlite'), organizationId:'default', clock:()=>now,
    destinations:{hubspot:{...hubspot,dailyLimit:1}},
    async request(url,{method}) {
      if (url.endsWith('/details')) return response({portalId:1234})
      if (method === 'POST') {written++; return response({id:'invalid'})}
      return response({results:[]})
    }
  }
  const one = createCaseSync(settings)
  const two = createCaseSync(settings)
  t.after(()=>{one.close();two.close();rmSync(folder,{recursive:true,force:true})})
  one.stage(row())
  one.stage(row())
  await Promise.all([one.tick(),two.tick()])
  assert.equal(written,1)
  assert.equal(one.status().rows.filter(job=>job.state==='pending').length,1)
  now+=86_400_000
  await two.tick()
  assert.equal(written,2)
})

test('Odoo preflight reads the approved model and verifies the existing case key before creating',async t=>{
  const calls = []
  let stored = null
  const request = async(url,options) => {
    assert.ok(url.startsWith(odoo.origin+'/json/2/'+odoo.model+'/'))
    assert.equal(options.headers['x-odoo-database'],odoo.database)
    assert.equal(options.headers.authorization,'Bearer '+odoo.token)
    assert.equal(options.redirect,'error')
    const method = url.split('/').at(-1)
    const body = JSON.parse(options.body)
    calls.push(method)
    if (method === 'create') {
      assert.equal(body.vals_list.length,1)
      stored = {id:23,...body.vals_list[0]}
      return response([23])
    }
    const [field,,key] = body.domain[0]
    if (field === 'id') return response([])
    assert.equal(field,'x_event_key')
    return response(stored?.x_event_key === key?[stored]:[])
  }
  const worker = createCaseSync({path:':memory:',organizationId:'default',destinations:{odoo},request,clock:()=>date})
  t.after(()=>worker.close())
  const item = row()
  worker.stage(item)
  await worker.tick()
  assert.deepEqual(calls,['search_read','search_read','create','search_read'])
  assert.equal(stored.x_event_key,'default:'+item.id)
  assert.equal(worker.status().rows[0].remoteId,'23')
  assert.equal(worker.status().rows[0].state,'sent')
  const second = createCaseSync({path:':memory:',organizationId:'default',destinations:{odoo},request,clock:()=>date})
  t.after(()=>second.close())
  second.stage(item)
  await second.tick()
  assert.equal(calls.filter(name=>name==='create').length,1)
  assert.equal(second.status().rows[0].state,'sent')
})

test('closing an active worker leaves its claim verifiable and never creates a second task',async t=>{
  const folder = mkdtempSync(join(tmpdir(),'yardline-case-close-'))
  const path = join(folder,'outbox.sqlite')
  let now = date
  let writes = 0
  const started = Promise.withResolvers()
  const settings = {
    path,organizationId:'default',clock:()=>now,destinations:{hubspot},
    async request(url,options) {
      if (url.endsWith('/details')) return response({portalId:1234})
      if (options.method==='GET') return response({results:[]})
      writes++
      started.resolve()
      return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(Error('Closed')),{once:true}))
    }
  }
  const first = createCaseSync(settings)
  const second = createCaseSync(settings)
  t.after(()=>{first.close();second.close();rmSync(folder,{recursive:true,force:true})})
  first.stage(row())
  const pending = first.tick()
  await started.promise
  first.close()
  assert.equal((await pending).attempted,1)
  assert.equal(second.status().rows[0].state,'sending')
  now+=30_001
  assert.equal((await second.tick()).attempted,0)
  assert.equal(second.status().rows[0].state,'uncertain')
  assert.equal(writes,1)
})
