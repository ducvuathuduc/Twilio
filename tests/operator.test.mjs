import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Engine } from '../src/engine.mjs'
import { createOperator } from '../src/operator/server.mjs'

const secret = () => randomBytes(24).toString('hex')

async function serve(t, initialize = true, intake, delivery) {
  const directory = mkdtempSync(join(tmpdir(), 'pourshift-operator-'))
  const path = join(directory, 'test.sqlite')
  const pin = String(810000 + 912)
  const engine = initialize ? new Engine({ path, pin }) : null
  const token = secret()
  const audit = []
  const server = createOperator({ path, token, intake, delivery, log: item => audit.push(item) })
  server.listen(0)
  await once(server, 'listening')
  const { address, port } = server.address()
  assert.equal(address, '127.0.0.1')
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    engine?.close()
    rmSync(directory, { force: true, recursive: true })
  })
  async function read(url, { authorized = true, headers = {}, method = 'GET' } = {}) {
    return new Promise((resolve, reject) => {
      const req = request({ host: address, port, path: url, method, headers: {
        ...(authorized && { authorization: 'Bearer ' + token }), ...headers
      } }, response => {
        let body = ''
        response.setEncoding('utf8')
        response.on('data', chunk => { body += chunk })
        response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body,
          json: () => JSON.parse(body) }))
      })
      req.on('error', reject)
      req.end()
    })
  }
  return { server, read, engine, pin, token, audit }
}

test('only authenticated operators see sanitized delivery counts, with no HubSpot data',async t=>{
  const states={pending:3,sending:0,sent:1,uncertain:1}
  let queue=null
  const {read}=await serve(t,false,null,()=>({queue,deliveryErrors:0}))
  assert.equal((await read('/api/delivery',{authorized:false})).status,401)
  assert.deepEqual((await read('/api/delivery')).json(),{configured:false,deliveryErrors:0})
  queue={states:{...states,privateField:'credential'},account:'not for export'}
  assert.deepEqual((await read('/api/delivery')).json(),{configured:true,states,deliveryErrors:0})
  queue.states.sent=-1
  assert.equal((await read('/api/delivery')).status,503)
})

test('operator serves the five-view shell and protects all operational endpoints', async t => {
  const { read, token, server, audit } = await serve(t)
  assert.throws(() => server.listen(12345, '0.0.0.0'), /loopback/)
  assert.throws(() => server.listen({ port: 12345, host: '0.0.0.0' }), /loopback/)
  assert.throws(() => createOperator({ path: 'placeholder.sqlite', token: 'too-short' }), /operator token/i)
  const page = await read('/', { authorized: false })
  assert.equal(page.status, 200)
  assert.match(page.body, /Operator access/)
  for (const label of ['Overview', 'Orders', 'Transactions', 'Call activity', 'Audit']) assert.ok(page.body.includes(label))
  assert.ok(!page.body.includes(token))
  assert.match(page.headers['content-security-policy'], /frame-ancestors 'none'/)
  assert.equal(page.headers['cache-control'], 'no-store')
  assert.equal((await read('/app.mjs', { authorized: false })).status, 200)
  assert.equal((await read('/desk.mjs', { authorized: false })).status, 200)
  assert.equal((await read('/styles.css', { authorized: false })).status, 200)
  for (const route of ['/health', '/ready', '/api/overview', '/api/orders', '/api/transactions', '/api/calls', '/api/audit', '/api/orders/East', '/api/transactions/1', '/api/receipts/1']) {
    assert.equal((await read(route, { authorized: false })).status, 401, route)
  }
  assert.equal((await read('/api/orders', { headers: { host: 'unrelated.example' } })).status, 403)
  assert.equal((await read('/api/orders', { headers: { origin: 'https://other.example' } })).status, 403)
  assert.equal((await read('/api/orders', { method: 'POST' })).status, 405)
  assert.equal((await read('/api/orders?statement=query')).status, 400)
  assert.equal((await read('/api/orders/Unknown')).status, 404)
  assert.equal((await read('/api/transactions/1e0')).status, 400)
  assert.equal((await read('/api/receipts/99')).status, 404)
  assert.equal((await read('/health')).json().status, 'ok')
  assert.equal((await read('/ready')).json().status, 'ready')
  assert.ok(audit.length > 0)
  assert.ok(!JSON.stringify(audit).includes(token))
  assert.ok(!JSON.stringify(audit).includes('statement'))
})

test('committed history, receipt lookup and audit come from the ledger', async t => {
  const { read, engine, pin } = await serve(t)
  assert.equal((await read('/api/orders/East')).json().order.hour, 11)
  assert.equal(engine.step({ type: 'auth', pin }).status, 'ready')
  const proposed = engine.step({ type: 'propose', site: 'East', hour: 13, source: 'synthetic request' })
  const { receipt } = engine.step({ type: 'confirm', code: proposed.code })
  assert.equal(receipt.new_hour, 13)
  const orders = (await read('/api/orders')).json().orders
  const { overview } = (await read('/api/overview')).json()
  assert.deepEqual(overview.orders, orders)
  assert.equal(overview.recentTransactions[0].newHour, overview.orders.find(order => order.site === 'East').hour)
  assert.deepEqual(orders.find(o => o.site === 'East').availableSlots, [12, 14])
  assert.equal(orders.find(o => o.site === 'East').hour, 13)
  assert.equal(orders.find(o => o.site === 'West').hour, 10)
  const result = (await read('/api/receipts/' + proposed.revision)).json().receipt
  assert.equal(result.id, receipt.id)
  assert.ok(!('sourceHash' in result))
  const transaction = (await read('/api/transactions/' + proposed.revision)).json().transaction
  assert.equal(transaction.status, 'committed')
  assert.equal(transaction.confirmation, 'approved')
  assert.equal(transaction.execution, 'committed')
  assert.equal(transaction.receipt.id, receipt.id)
  const audit = (await read('/api/audit')).json()
  assert.equal(audit.receipts[0].oldHour, 11)
  assert.equal(audit.receipts[0].newHour, 13)
  assert.equal(engine.db.prepare('SELECT count(*) n FROM receipts').get().n, 1)
})

test('sanitized transient events feed live views without becoming durable receipts', async t => {
  const { read, server } = await serve(t)
  const callId = randomBytes(12).toString('hex')
  const privateText = randomBytes(20).toString('hex')
  assert.equal(server.record({ type: 'connected', callId, locale: 'en-US', transcript: privateText }), true)
  assert.equal(server.record({ type:'agent_routed', callId, agent:'lookup' }),true)
  assert.equal(server.record({ type:'agent_routed', callId, agent:privateText }),false)
  assert.equal(server.record({ type: 'turn', callId, locale: 'vi-VN', reason: 'correction', text: privateText }), true)
  assert.equal(server.record({ type: 'awaiting_approval', callId, site: 'East', oldHour: 11, newHour: 13, revision: 27 }), true)
  assert.equal(server.record({ type: 'turn', callId, reason: privateText }), false)
  assert.equal(server.record({ type: 'connected', callId: 'CA' + '1'.repeat(32) }), false)
  const { overview } = (await read('/api/overview')).json()
  assert.equal(overview.activeCalls, 1)
  assert.equal(overview.ordersRequiringAttention, 1)
  const transaction = (await read('/api/transactions/27')).json().transaction
  assert.equal(transaction.status, 'awaiting_approval')
  assert.equal(transaction.confirmation, 'awaiting_approval')
  assert.equal(transaction.execution, 'not_started')
  assert.equal(transaction.receipt, null)
  assert.equal((await read('/api/receipts/27')).status, 404)
  server.record({ type: 'approved', callId, revision: 27 })
  server.record({ type: 'unknown', callId, revision: 27, reason: 'timeout' })
  const unverified = (await read('/api/transactions/27')).json().transaction
  assert.equal(unverified.confirmation, 'approved')
  assert.equal(unverified.execution, 'unknown')
  const calls = (await read('/api/calls')).json().calls
  assert.equal(calls[0].locale, 'vi-VN')
  assert.equal(calls[0].agent,'lookup')
  assert.ok(calls[0].turns.some(turn => turn.reason === 'correction'))
  assert.ok(!JSON.stringify(calls).includes(privateText))
  server.record({ type: 'error', callId, reason: 'transport' })
  server.record({ type: 'handoff', callId, reason: 'unknown' })
  server.record({ type: 'disconnected', callId })
  const ending = (await read('/api/calls')).json().calls[0]
  assert.equal(ending.status, 'disconnected')
  assert.equal(ending.error, 'transport')
  assert.equal(ending.escalated, true)
  assert.equal((await read('/api/overview')).json().overview.activeCalls, 0)
  assert.ok((await read('/api/audit')).json().events.some(event => event.type === 'handoff'))
})

test('reports unavailable ledger and limits unauthenticated requests', async t => {
  const { read } = await serve(t, false)
  assert.equal((await read('/health')).status, 200)
  assert.equal((await read('/ready')).status, 503)
  assert.deepEqual((await read('/api/orders')).json(), { error: { code: 'ledger_unavailable' } })
  for (let i = 0; i < 20; i++) assert.equal((await read('/api/orders', { authorized: false })).status, 401)
  const blocked = await read('/api/orders', { authorized: false })
  assert.equal(blocked.status, 429)
  assert.ok(Number(blocked.headers['retry-after']) > 0)
  assert.equal((await read('/health')).status, 200)
})

test('an expired offer stops showing as actionable even if the caller stays silent',async t=>{
  const {server,read}=await serve(t)
  const callId=randomBytes(12).toString('hex')
  server.record({type:'awaiting_approval',callId,revision:4,site:'West'})
  t.mock.timers.enable({apis:['Date'],now:Date.now()+61000})
  assert.equal((await read('/api/transactions/4')).json().transaction.status,'expired')
  assert.equal((await read('/api/overview')).json().overview.ordersRequiringAttention,0)
})

test('operator separates an expired line, a committed change and an unheard receipt',async t=>{
  const privateValue=secret()
  const until=new Date(Date.now()-8000).toISOString()
  const {engine,pin,read}=await serve(t,true,()=>({transport:'media-streams',state:'expired',until,remaining:1,privateValue}))
  engine.step({type:'auth',voice:true,pin})
  const draft=engine.step({type:'propose',voice:true,site:'East',hour:13,source:'synthetic order'})
  const result=engine.step({type:'confirm',voice:true,code:draft.code})
  assert.equal(result.status,'committed')
  const overview=async()=>(await read('/api/overview')).json().overview
  const state=await overview()
  assert.equal(state.service,'ready')
  assert.deepEqual(state.intake,{transport:'media-streams',state:'expired',remaining:1,until})
  assert.equal(state.recovery.revision,draft.revision)
  assert.equal(state.recovery.receiptFound,true)
  assert.equal(state.ordersRequiringAttention,1)
  assert.equal(state.recentTransactions[0].execution,'committed')
  assert.ok(!JSON.stringify(state).includes(privateValue))
  engine.receiptPlayed(draft.revision)
  assert.equal((await overview()).recovery,null)
  assert.equal((await overview()).ordersRequiringAttention,0)
})

test('operator voice trace accepts only bounded stage metrics and never a transcript or digits',async t=>{
  const {server,read}=await serve(t)
  const callId=randomBytes(12).toString('hex')
  const privateText=secret()
  const timing={endpointMs:600,sttTailMs:150,decisionMs:1800,ttsFirstMs:530,lastVoicedToEnqueueMs:3080}
  server.record({callId,type:'connected',transport:'media-streams',locale:'en-US'})
  for(const type of ['clear_sent','playback_ack','receipt_playback_ack'])
    assert.equal(server.record({callId,type,digit:privateText}),true)
  assert.equal(server.record({callId,type:'voice_turn',...timing,transcript:privateText}),true)
  for(const invalid of [-1,500000,NaN,privateText,23.5]){
    assert.equal(server.record({callId,type:'voice_turn',...timing,endpointMs:invalid}),false)
  }
  assert.equal(server.record({callId,type:'connected',transport:privateText}),false)
  const row=(await read('/api/calls')).json().calls[0]
  assert.equal(row.transport,'media-streams')
  assert.deepEqual(row.timeline.map(x=>x.type),['connected','clear_sent','playback_ack','receipt_playback_ack','voice_turn'])
  assert.deepEqual(row.timeline.at(-1).timing,timing)
  assert.ok(!JSON.stringify(row).includes(privateText))
  assert.ok(!(await read('/api/audit')).body.includes(privateText))
})

test('Twilio status callbacks cannot create a connected session or reopen an ended one',async t=>{
  const {server,read}=await serve(t)
  const callId=randomBytes(12).toString('hex')
  const observe=type=>server.record({callId,type,transport:'media-streams'})
  const overview=async()=>(await read('/api/overview')).json().overview
  observe('stream_started')
  assert.equal((await overview()).activeCalls,0)
  observe('connected')
  assert.equal((await overview()).activeCalls,1)
  observe('ended')
  observe('stream_stopped')
  observe('stream_error')
  assert.equal((await overview()).activeCalls,0)
  assert.equal((await overview()).alerts[0].type,'stream_error')
  assert.equal((await read('/api/calls')).json().calls[0].status,'ended')
})
