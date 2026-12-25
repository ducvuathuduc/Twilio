import assert from 'node:assert/strict'
import { on, once } from 'node:events'
import { randomBytes, randomInt } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import twilio from 'twilio'
import { WebSocket } from 'ws'
import { publicAdmission } from '../src/public-admission.mjs'
import { createGateway } from '../src/server.mjs'

const sid = (n, prefix='CA') => prefix+n.toString(16).padStart(32,'0')
const e164 = '+12025550110'

function fixture() {
  const dir = mkdtempSync(join(tmpdir(),'yardline-public-'))
  const env = {
    PUBLIC_ORIGIN:'https://example.invalid',
    TWILIO_ACCOUNT_SID:sid(1,'AC'),
    TWILIO_AUTH_TOKEN:randomBytes(20).toString('hex'),
    OPENAI_API_KEY:'offline-fixture',
    DEMO_PIN:String(randomInt(100_000,1_000_000)),
    LEDGER_PATH:join(dir,'private.sqlite'),
    PUBLIC_VOICE_SANDBOX:'1',
    PUBLIC_VOICE_DESTINATION:e164,
    PUBLIC_VOICE_DAILY_LIMIT:'100',
    PUBLIC_VOICE_CONCURRENCY:'4',
    PUBLIC_VOICE_UNTIL:new Date(Date.now()+300_000).toISOString(),
    PUBLIC_VOICE_ADMISSION_DB:join(dir,'sandbox.sqlite')
  }
  return {dir,env}
}

const inbound = n => ({ CallSid:sid(n), To:e164, Direction:'inbound' })

test('public sandbox claims cap the UTC day and simultaneous leases across process instances', t=>{
  const {dir,env} = fixture()
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  let now = Date.parse('2027-02-12T23:51:00.000Z')
  env.PUBLIC_VOICE_UNTIL='2027-02-17T01:00:00.000Z'
  const first = publicAdmission(env,env.LEDGER_PATH,()=>now)
  const second = publicAdmission(env,env.LEDGER_PATH,()=>now)
  assert.equal(first.admit({...inbound(1), Direction:'outbound-api'}),undefined)
  assert.equal(first.admit({...inbound(1), To:'+12025550111'}),undefined)
  const ringing=Array.from({length:4},(_,i)=>first.admit(inbound(i+1)))
  assert.ok(ringing.every(claim=>claim.deadline===now+180_000))
  assert.equal(second.admit(inbound(5)),undefined)
  assert.equal(second.status().state,'busy')
  second.release(ringing[0].digest)
  assert.equal(second.admit(inbound(1)),undefined)
  assert.ok(second.admit(inbound(5)))
  now+=180_000
  for (let n=6; n<=100; n++) {
    const claim=first.admit(inbound(n))
    assert.ok(claim)
    second.release(claim.digest)
  }
  assert.equal(second.admit(inbound(101)),undefined)
  assert.equal(second.status().state,'exhausted')
  now=Date.parse('2027-02-13T00:00:00.000Z')
  assert.ok(second.admit(inbound(101)))
  assert.equal(first.admit(inbound(1)),undefined)
  now=Date.parse(env.PUBLIC_VOICE_UNTIL)-500
  assert.equal(first.admit(inbound(102)).deadline,Date.parse(env.PUBLIC_VOICE_UNTIL))
  now+=500
  assert.equal(first.status().state,'expired')
  assert.equal(first.admit(inbound(103)),undefined)
  const db=new DatabaseSync(env.PUBLIC_VOICE_ADMISSION_DB,{readOnly:true})
  try {
    const columns=db.prepare('PRAGMA table_info(public_voice_admissions)').all().map(column=>column.name)
    assert.deepEqual(columns,['digest','day','deadline'])
    assert.ok(db.prepare('SELECT digest FROM public_voice_admissions').all().every(row=>/^[a-f0-9]{64}$/.test(row.digest)))
  } finally { db.close() }
  assert.equal(existsSync(env.LEDGER_PATH),false)
})

test('sandbox config fails closed above authorized limits, on mixed modes or on a shared ledger', t=>{
  const {dir,env}=fixture()
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const overrides of [{PUBLIC_VOICE_SANDBOX:'0'},{PUBLIC_VOICE_DESTINATION:'client:someone'},
    {PUBLIC_VOICE_DAILY_LIMIT:'101'},{PUBLIC_VOICE_CONCURRENCY:'5'},{PUBLIC_VOICE_UNTIL:undefined},
    {PUBLIC_VOICE_ADMISSION_DB:env.LEDGER_PATH},{PUBLIC_VOICE_ADMISSION_DB:'relative.sqlite'},
    {VOICE_CLIENT_IDENTITY:'local-identity'},{STAGING_DESTINATION:e164}]) {
    assert.throws(()=>publicAdmission({...env,...overrides},env.LEDGER_PATH),/sandbox configuration/)
  }
  const db=new DatabaseSync(env.LEDGER_PATH)
  db.exec('CREATE TABLE private_orders (site TEXT)')
  db.close()
  assert.throws(()=>publicAdmission({...env,PUBLIC_VOICE_ADMISSION_DB:env.LEDGER_PATH},join(dir,'other.sqlite')),/dedicated/)
})

test('four signed Media Streams calls use independent providers, practice PINs and ledgers', {timeout:10000}, async t=>{
  const {dir,env}=fixture()
  env.VOICE_TRANSPORT='cartesia'
  // Even if monitoring is enabled privately, the sandbox cannot emit caller events or callbacks.
  env.VOICE_METRICS='1'
  const modelInputs=[]
  const seen=[]
  const speech=[]
  const app=createGateway(env,async (_url,{body})=>{
    modelInputs.push(JSON.parse(body).input)
    const text=JSON.stringify({
      type:'propose',site:'East',hour:13,order:'East',date:'same_day',ambiguity:false,missing:[],reason:null,scope:'single'
    })
    return {ok:true,json:async()=>({status:'completed',output:[{type:'message',status:'completed',role:'assistant',
      content:[{type:'output_text',text}]}]})}
  },event=>seen.push(event),()=>{
    const fixture={async synthesize({text,onChunk}) { fixture.spoken=text; onChunk(Buffer.alloc(160,0x90)) },
      async transcribe() { return {text:fixture.utterance} }}
    speech.push(fixture)
    return fixture
  })
  const remotes=[]
  const clients=[]
  app.on('upgrade',(_request,socket)=>remotes.push(once(socket,'close')))
  app.listen(0,'127.0.0.1')
  await once(app,'listening')
  t.after(async()=>{
    app.stopCalls()
    const closed=new Promise(resolve=>app.close(resolve))
    for(const client of clients)client.terminate()
    await Promise.all([closed,...remotes])
    rmSync(dir,{recursive:true,force:true})
  })
  const local='127.0.0.1:'+app.address().port
  const sign=(path,form={})=>({
    'X-Twilio-Signature':twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN,env.PUBLIC_ORIGIN+path,form)
  })
  const hook=async(n,{overrides={},path='/voice',signed=true}={})=>{
    const form={AccountSid:env.TWILIO_ACCOUNT_SID,...inbound(n),...overrides}
    const response=await fetch('http://'+local+path,{method:'POST',body:new URLSearchParams(form),
      headers:signed?sign(path,form):{}})
    return {status:response.status,xml:await response.text()}
  }
  const pending=await hook(1)
  assert.match(pending.xml,/<Connect><Stream url=/)
  assert.match(pending.xml,/<\/Connect><Hangup\/>/)
  assert.doesNotMatch(pending.xml,/statusCallback|<Dial|<Number|<Record/)
  assert.deepEqual(await hook(1),pending)
  assert.equal((await hook(2,{signed:false})).status,403)
  assert.equal((await hook(2,{path:'/stream-status'})).status,404)
  assert.match((await hook(2,{overrides:{Direction:'outbound-api'}})).xml,/<Reject/)
  assert.match((await hook(2,{overrides:{To:'+12025550111'}})).xml,/<Reject/)

  async function connect(n,xml) {
    const path=xml.match(/(\/relay\/[a-f0-9]+)/)[1]
    const socket=new WebSocket('ws://'+local+path,{headers:sign(path)})
    clients.push(socket)
    await once(socket,'open')
    const outputs=on(socket,'message',{signal:AbortSignal.timeout(8000)})
    const streamSid=sid(n,'MZ')
    let index=0
    const send=frame=>socket.send(JSON.stringify({...frame,streamSid,sequenceNumber:String(++index)}))
    const hear=async()=>{
      for(;;) {
        const {value:[data]}=await outputs.next()
        const frame=JSON.parse(data)
        if(frame.event!=='mark')continue
        send({event:'mark',mark:frame.mark})
        return speech[n-1].spoken
      }
    }
    send({event:'start',start:{streamSid,callSid:sid(n),accountSid:env.TWILIO_ACCOUNT_SID,
      mediaFormat:{encoding:'audio/x-mulaw',channels:1,sampleRate:8000}}})
    const greeting=await hear()
    assert.match(greeting,/AI dispatcher.*practice schedule/)
    assert.match(greeting,/Speech is processed by Cartesia\. Use sample details only\./)
    const [_,first,second]=greeting.match(/key in (\d(?:, \d){5})\. Again, (\d(?:, \d){5})\./)
    assert.equal(first,second)
    const pin=first.replaceAll(', ','')
    assert.notEqual(pin,env.DEMO_PIN)
    const keys=code=>{for(const digit of code)send({event:'dtmf',dtmf:{digit}})}
    const speak=async utterance=>{
      speech[n-1].utterance=utterance
      const sample=byte=>({event:'media',media:{track:'inbound',payload:Buffer.alloc(160,byte).toString('base64')}})
      for(let i=0;i<10;i++)send(sample(0x90))
      for(let i=0;i<32;i++)send(sample(0xff))
      return hear()
    }
    const end=async()=>{
      await outputs.return()
      const closed=once(socket,'close')
      send({event:'stop'})
      await closed
    }
    return {pin,keys,speak,hear,end}
  }

  const sessions=[await connect(1,pending.xml)]
  for(let n=2;n<=4;n++)sessions.push(await connect(n,(await hook(n)).xml))
  assert.equal(new Set(speech).size,4)
  assert.equal(app.intakeStatus().state,'busy')
  assert.match((await hook(5)).xml,/<Reject/)
  assert.match((await hook(1)).xml,/<Reject/)
  const [first,second]=sessions
  first.keys(env.DEMO_PIN)
  assert.match(await first.hear(),/PIN/i)
  first.keys(first.pin)
  second.keys(second.pin)
  await Promise.all([first.hear(),second.hear()])
  const draft=await first.speak('Please move East to 1 PM today.')
  assert.match(draft,/East.*1 PM/)
  first.keys(draft.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ',''))
  assert.match(await first.hear(),/Verified.*East/)
  assert.match(await first.speak('East schedule.'),/East.*1 PM/)
  assert.match(await second.speak('East schedule.'),/East.*11 AM/)
  assert.deepEqual(modelInputs,['Move East to one PM.'])
  assert.deepEqual(seen,[])
  assert.equal(existsSync(env.LEDGER_PATH),false)
  await Promise.all(sessions.map(session=>session.end()))
  await Promise.all(remotes)
  assert.match((await hook(1)).xml,/<Reject/)
  assert.match((await hook(5)).xml,/<Stream /)
  assert.equal(app.intakeStatus().remaining,95)
})

test('a public session cannot stay connected past cutoff, and its SID cannot restart after rollout', {timeout:8000}, async t=>{
  const {dir,env}=fixture()
  t.mock.timers.enable({apis:['Date','setTimeout'],now:Date.parse('2027-02-17T00:59:58.000Z')})
  env.PUBLIC_VOICE_UNTIL='2027-02-17T01:00:00.000Z'
  let app
  let socket
  const remotes=[]
  async function start() {
    app=createGateway(env,()=>{throw Error('No model expected')})
    app.on('upgrade',(_request,peer)=>remotes.push(once(peer,'close')))
    app.listen(0,'127.0.0.1')
    await once(app,'listening')
  }
  async function stop() {
    if(!app) return
    app.stopCalls()
    await Promise.all([new Promise(resolve=>app.close(resolve)),...remotes])
    app=undefined
  }
  t.after(async()=>{
    socket?.terminate()
    await stop()
    rmSync(dir,{recursive:true,force:true})
  })
  const address=()=>'127.0.0.1:'+app.address().port
  const form={AccountSid:env.TWILIO_ACCOUNT_SID,...inbound(40)}
  const sign=(path,data={})=>({
    'X-Twilio-Signature':twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN,env.PUBLIC_ORIGIN+path,data)
  })
  const webhook=async()=>await (await fetch('http://'+address()+'/voice',{
    method:'POST',headers:sign('/voice',form),body:new URLSearchParams(form)
  })).text()
  await start()
  const twiml=await webhook()
  assert.match(twiml,/applicationReconnect="false"/)
  const path=twiml.match(/(\/relay\/[a-f0-9]+)/)[1]
  socket=new WebSocket('ws://'+address()+path,{headers:sign(path)})
  await once(socket,'open')
  const intro=once(socket,'message')
  socket.send(JSON.stringify({type:'setup',callSid:form.CallSid,accountSid:form.AccountSid,sessionId:sid(40,'VX')}))
  assert.match(JSON.parse((await intro)[0].toString()).token,/practice schedule/)
  const disconnected=once(socket,'close')
  t.mock.timers.tick(2001)
  await disconnected
  assert.equal(app.intakeStatus().state,'expired')
  await stop()
  env.PUBLIC_VOICE_UNTIL='2027-02-18T01:00:00.000Z'
  await start()
  assert.equal(app.intakeStatus().state,'available')
  assert.match(await webhook(),/<Reject/)
})
