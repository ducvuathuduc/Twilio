import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import twilio from 'twilio'
import { WebSocket } from 'ws'
import { createGateway } from '../src/server.mjs'

const dir=mkdtempSync(join(tmpdir(),'pourshift-stop-'))
const pin='735821'
const config={PUBLIC_ORIGIN:'https://localhost.invalid',TWILIO_ACCOUNT_SID:'AC'+'1'.repeat(32),
  TWILIO_AUTH_TOKEN:randomBytes(20).toString('hex'),DEMO_PIN:pin,LEDGER_PATH:join(dir,'ledger.sqlite'),
  OPENAI_API_KEY:'offline-stub'}
const fixture=async()=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',
  status:'completed',role:'assistant',content:[{type:'output_text',text:'{"type":"propose","site":"East","hour":13}'}]}]})})
const app=createGateway(config,fixture)
const headers=(path,body={})=>({'x-twilio-signature':twilio.getExpectedTwilioSignature(
  config.TWILIO_AUTH_TOKEN,config.PUBLIC_ORIGIN+path,body)})
app.listen(0,'127.0.0.1')
await once(app,'listening')
const host='127.0.0.1:'+app.address().port
const get=async path=>(await fetch('http://'+host+path,{signal:AbortSignal.timeout(5000)})).status
let socket
try {
  assert.equal(await get('/health'),200)
  assert.equal(await get('/ready'),200)
  const locker=new DatabaseSync(config.LEDGER_PATH)
  locker.exec('BEGIN IMMEDIATE')
  try {
    assert.equal(await get('/health'),200)
    assert.equal(await get('/ready'),503)
  } finally { locker.exec('ROLLBACK'); locker.close() }
  assert.equal(await get('/ready'),200)

  const body={AccountSid:config.TWILIO_ACCOUNT_SID,CallSid:'CA'+'1'.repeat(32)}
  const post=()=>fetch('http://'+host+'/voice',{method:'POST',headers:headers('/voice',body),
    body:new URLSearchParams(body),signal:AbortSignal.timeout(5000)})
  const voice=await post()
  assert.equal(voice.status,200)
  const route=(await voice.text()).match(/\/relay\/[a-f0-9]+/)[0]
  socket=new WebSocket('ws://'+host+route,{headers:headers(route),handshakeTimeout:5000})
  await once(socket,'open',{signal:AbortSignal.timeout(5000)})
  const send=event=>socket.send(JSON.stringify(event))
  const receive=async()=>JSON.parse((await once(socket,'message',{signal:AbortSignal.timeout(5000)}))[0]).token
  let reply=receive()
  send({type:'setup',accountSid:body.AccountSid,callSid:body.CallSid,sessionId:'VX'+'2'.repeat(32)})
  assert.match(await reply,/PIN/)
  reply=receive()
  for (const digit of pin) send({type:'dtmf',digit})
  assert.match(await reply,/order/)
  reply=receive()
  send({type:'prompt',voicePrompt:'Move East to one PM.',last:true})
  const readback=await reply
  assert.match(readback,/Move East .* 1 PM/)
  send({type:'info',name:'tokensPlayed',value:readback})
  const closed=once(socket,'close',{signal:AbortSignal.timeout(5000)})
  app.stopCalls()
  await closed
  assert.equal(await get('/health'),200)
  assert.equal(await get('/ready'),503)
  const refused=await post()
  assert.equal(refused.status,503)
  await refused.text()

  const ledger=new DatabaseSync(config.LEDGER_PATH,{readOnly:true})
  try {
    assert.equal(ledger.prepare('SELECT count(*) n FROM receipts').get().n,0)
    assert.equal(ledger.prepare("SELECT hour FROM orders WHERE site='East'").get().hour,11)
  } finally { ledger.close() }
  console.log('offline gate: disk lock fails readiness only, stop closes pending approval, blocks new voice, zero writes')
} finally {
  socket?.terminate()
  await new Promise((resolve,reject)=>app.close(error=>error ? reject(error) : resolve()))
  rmSync(dir,{recursive:true,force:true})
}
