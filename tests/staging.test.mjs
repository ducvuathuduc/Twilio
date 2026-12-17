import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once,on} from 'node:events'
import WebSocket from 'ws'
import {randomBytes,randomInt} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import twilio from 'twilio'
import {createGateway} from '../src/server.mjs'
import {trialAdmission} from '../src/trial-admission.mjs'

const settings=()=>({
  TWILIO_ACCOUNT_SID:'AC'+randomBytes(16).toString('hex'),TWILIO_AUTH_TOKEN:randomBytes(24).toString('hex'),
  DEMO_PIN:String(randomInt(100000,1000000)),PUBLIC_ORIGIN:'https://example.invalid',
  STAGING_DESTINATION:'+1202555'+'0110',STAGING_CALL_LIMIT:'2',STAGING_UNTIL:new Date(Date.now()+60000).toISOString(),
  VOICE_TRANSPORT:'cartesia'
})
const id=()=>'CA'+randomBytes(16).toString('hex')
async function start(env,speech={}) {
  const events=[]
  const server=createGateway(env,async()=>{throw Error('Unexpected model request')},event=>events.push(event),speech)
  const peers=[]
  server.on('upgrade',(_request,socket)=>peers.push(new Promise(resolve=>socket.once('close',resolve))))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const post=async(sid,{number=env.STAGING_DESTINATION,sign=true}={})=>{
    const fields={AccountSid:env.TWILIO_ACCOUNT_SID,CallSid:sid,To:number,Direction:'inbound'}
    const headers=sign ? {'X-Twilio-Signature':twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN,env.PUBLIC_ORIGIN+'/voice',fields)} : {}
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/voice',{method:'POST',headers,body:new URLSearchParams(fields)})
    return {status:r.status,xml:await r.text()}
  }
  const stop=async()=>{server.stopCalls();server.close();await Promise.all([once(server,'close'),...peers])}
  const host='127.0.0.1:'+server.address().port
  return {post,stop,host,events,peerClosed:()=>peers.at(-1),info:()=>server.intakeStatus(),ready:async()=>(await fetch('http://'+host+'/ready')).status}
}

test('staging signed admissions are bounded, restart safe and cost no reservation for rejected calls',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'pourshift-intake-'))
  const env={...settings(),LEDGER_PATH:join(dir,'stage.sqlite')}
  let active
  t.after(async()=>{if(active)await active.stop();rmSync(dir,{recursive:true,force:true})})
  active=await start(env)
  assert.equal((await active.ready()),200)
  assert.deepEqual(active.info(),{state:'available',remaining:2,until:env.STAGING_UNTIL,transport:'media-streams'})
  assert.equal((await active.post(id(),{sign:false})).status,403)
  assert.match((await active.post(id(),{number:'+1202555'+'0111'})).xml,/<Reject/)
  const first=id()
  const accepted=await active.post(first)
  assert.equal(active.info().state,'busy')
  assert.equal(await active.ready(),503)
  assert.match(accepted.xml,/<Stream /)
  assert.deepEqual(await active.post(first),accepted)
  // The first webhook already reserved the only media session, before its WebSocket exists.
  assert.match((await active.post(id())).xml,/<Reject/)
  await active.stop()
  active=await start(env)
  assert.equal(active.info().state,'lookup-only')
  assert.equal(await active.ready(),200)
  assert.match((await active.post(first)).xml,/<Reject/)
  assert.match((await active.post(id())).xml,/<Stream /)
  await active.stop()
  active=await start(env)
  assert.equal(active.info().state,'exhausted')
  assert.equal(await active.ready(),503)
  assert.match((await active.post(id())).xml,/<Reject/)
  const db=new DatabaseSync(env.LEDGER_PATH,{readOnly:true})
  try {
    const claims=db.prepare('SELECT * FROM trial_admissions').all()
    assert.equal(claims.length,2)
    assert.ok(!JSON.stringify(claims).includes(first))
    assert.ok(!JSON.stringify(claims).includes(env.STAGING_DESTINATION))
  }finally{db.close()}
  env.STAGING_UNTIL=new Date(Date.now()-1000).toISOString()
  env.STAGING_CALL_LIMIT='3'
  await active.stop()
  active=await start(env)
  assert.equal(active.info().state,'expired')
  assert.equal(await active.ready(),503)
  assert.match((await active.post(id())).xml,/<Reject/)
})
test('an incomplete, volatile or oversized staging configuration fails closed',t=>{
  const dir=mkdtempSync(join(tmpdir(),'pourshift-config-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const override of [{STAGING_DESTINATION:''},{STAGING_UNTIL:'not a date'},{STAGING_CALL_LIMIT:'10'},
    {STAGING_CALL_LIMIT:'0'},{STAGING_CALL_LIMIT:'1'},{LEDGER_PATH:':memory:'}]){
    assert.throws(()=>createGateway({...settings(),LEDGER_PATH:join(dir,'test.sqlite'),...override},fetch,()=>{},{}),/staging/i)
  }
})

test('the last admission is always held for receipt lookup, including after a restart',t=>{
  const dir=mkdtempSync(join(tmpdir(),'pourshift-redial-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const env=settings(), path=join(dir,'stage.sqlite')
  const request=()=>({CallSid:id(),To:env.STAGING_DESTINATION,Direction:'inbound'})
  assert.deepEqual(trialAdmission(env,path)(request()),{lookupOnly:false})
  assert.deepEqual(trialAdmission(env,path)(request()),{lookupOnly:true})
  assert.equal(trialAdmission(env,path)(request()),false)
})

test('dropping a signed socket before start releases the pending media capacity without restoring its lease',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'pourshift-drop-'))
  const env={...settings(),LEDGER_PATH:join(dir,'stage.sqlite')}
  const app=await start(env)
  t.after(async()=>{await app.stop();rmSync(dir,{recursive:true,force:true})})
  const first=id()
  const path=(await app.post(first)).xml.match(/(\/relay\/[a-f0-9]+)/)[1]
  const signature=twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN,env.PUBLIC_ORIGIN+path,{})
  const socket=new WebSocket('ws://'+app.host+path,{headers:{'X-Twilio-Signature':signature}})
  await once(socket,'open')
  const closed=once(socket,'close')
  socket.close()
  await Promise.all([closed,app.peerClosed()])
  assert.match((await app.post(first)).xml,/<Reject/)
  assert.match((await app.post(id())).xml,/<Stream /)
})

for(const dropBeforePlayback of [false,true]){
test(dropBeforePlayback ?
  'signed Media Streams restarts before the receipt mark and blocks a write-capable redial until exact playback' :
  'a signed redial can read its exact receipt on the final slot but cannot make another draft', {timeout:10000},async t=>{
  const dir=mkdtempSync(join(tmpdir(),'pourshift-final-'))
  const env={...settings(),LEDGER_PATH:join(dir,'test.sqlite'),STAGING_CALL_LIMIT:dropBeforePlayback?'4':'2'}
  let spoken
  const speech={async synthesize({text,onChunk}){spoken=text;onChunk(Buffer.alloc(160,0x90))}}
  let active=await start(env,speech)
  const clients=[]
  t.after(async()=>{
    for(const ws of clients)ws.terminate()
    await active.stop()
    rmSync(dir,{recursive:true,force:true})
  })
  const dial=async()=>{
    const callSid=id()
    const {xml}=await active.post(callSid)
    const path=xml.match(/(\/relay\/[a-f0-9]+)/)[1]
    const signature=twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN,env.PUBLIC_ORIGIN+path,{})
    const ws=new WebSocket('ws://'+active.host+path,{headers:{'X-Twilio-Signature':signature}})
    clients.push(ws)
    const queue=on(ws,'message',{signal:AbortSignal.timeout(5000)})
    await once(ws,'open')
    const streamSid='MZ'+randomBytes(16).toString('hex')
    let sequence=0
    const send=data=>ws.send(JSON.stringify({...data,streamSid,sequenceNumber:String(++sequence)}))
    const hear=async(ack=true)=>{
      for(;;){
        const {value:[data]}=await queue.next()
        const frame=JSON.parse(data)
        if(frame.event==='mark'){
          if(ack)send({event:'mark',mark:frame.mark})
          return spoken
        }
      }
    }
    send({event:'start',start:{streamSid,accountSid:env.TWILIO_ACCOUNT_SID,callSid,
      mediaFormat:{encoding:'audio/x-mulaw',sampleRate:8000,channels:1}}})
    assert.match(await hear(),/PIN/)
    const enter=async (digits,ack=true)=>{
      for(const digit of digits)send({event:'dtmf',dtmf:{digit}})
      return hear(ack)
    }
    const end=async()=>{const done=once(ws,'close');ws.close();await Promise.all([done,active.peerClosed()])}
    return {enter,end}
  }
  const first=await dial()
  assert.match(await first.enter(env.DEMO_PIN),/order/)
  assert.match((await active.post(id())).xml,/<Reject/)
  await first.enter('#')
  await first.enter('2')
  const readback=await first.enter('2')
  const ref=readback.match(/Reference (\d+)/)[1]
  const approval=readback.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')
  assert.match(await first.enter(approval,!dropBeforePlayback),/Verified.*East/)
  await first.end()
  await active.stop()
  assert.ok(active.events.every(e=>e.transport==='media-streams'))
  assert.ok(active.events.some(e=>e.type==='mark_sent'))
  assert.ok(active.events.some(e=>e.type==='playback_ack'))
  assert.equal(active.events.some(e=>e.type==='receipt_playback_ack' && e.revision===Number(ref)),!dropBeforePlayback)
  const evidence=JSON.stringify(active.events)
  assert.ok(!evidence.includes(env.TWILIO_ACCOUNT_SID)&&!evidence.includes(env.STAGING_DESTINATION))
  assert.ok(!active.events.some(e=>'digit' in e||'mark' in e||'media' in e||'payload' in e||'code' in e))
  active=await start(env,speech)
  if(dropBeforePlayback){
    const read=new DatabaseSync(env.LEDGER_PATH,{readOnly:true})
    try{
      const pending=()=>read.prepare('SELECT revision FROM voice_recovery').get()?.revision
      assert.equal(active.info().state,'available')
      assert.equal(pending(),Number(ref))
      const recovery=await dial()
      assert.match(await recovery.enter(env.DEMO_PIN),/unverified change first/)
      assert.match(await recovery.enter('#'),/unverified change first/)
      await recovery.enter('*')
      assert.match(await recovery.enter('99#'),/unverified change first/)
      assert.equal(pending(),Number(ref))
      await recovery.enter('*')
      assert.match(await recovery.enter(ref+'#',false),/Receipt for reference .*East/)
      assert.equal(pending(),Number(ref))
      await recovery.end()
      const retry=await dial()
      assert.match(await retry.enter(env.DEMO_PIN),/unverified change first/)
      await retry.enter('*')
      assert.match(await retry.enter(ref+'#'),/Receipt for reference .*East/)
      assert.match(await retry.enter('#'),/West.*East/)
      assert.equal(pending(),undefined)
      assert.equal(read.prepare('SELECT count(*) n FROM receipts').get().n,1)
      await retry.end()
    } finally{read.close()}
  }
  const final=await dial()
  assert.match(await final.enter(env.DEMO_PIN),/receipt lookup/)
  assert.match(await final.enter('#'),/receipt lookup/)
  await final.enter('*')
  assert.match(await final.enter(ref+'#'),/Receipt for reference.*East.*1 PM/)
  await final.end()
  assert.match((await active.post(id())).xml,/<Reject/)
  const read=new DatabaseSync(env.LEDGER_PATH,{readOnly:true})
  try{
    assert.deepEqual(read.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(Object.values),
      [['East',13,2],['West',10,1]])
    assert.equal(read.prepare('SELECT count(*) n FROM receipts').get().n,1)
    assert.equal(read.prepare('SELECT count(*) n FROM challenges').get().n,1)
  }finally{read.close()}
})
}
