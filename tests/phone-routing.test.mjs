import assert from 'node:assert/strict'
import {once,on} from 'node:events'
import {randomBytes,randomInt,randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {test} from 'node:test'
import {WebSocket} from 'ws'
import twilio from 'twilio'
import {createGateway} from '../src/server.mjs'
import {loadPhoneRoutes} from '../src/phone-routes.mjs'
import {examples} from '../harness/manage/examples.mjs'
import {createAssistantStore} from '../harness/manage/assistants-store.mjs'
import {numberRoutes} from '../harness/manage/number-routes.mjs'
import {openPostCallFromEnv} from '../src/post-call.mjs'
import {setTimeout as wait} from 'node:timers/promises'

const sid=type=>type+randomBytes(16).toString('hex')
const phone='+12025550110'
const direct='+12025550111'
const employee='+12025550112'
const targets=examples.map((a,i)=>({digit:String(i+2),assistant:{...a,id:randomUUID(),revision:1}}))

function config(t,transfer=false) {
  const dir=mkdtempSync(join(tmpdir(),'yardline-routes-'))
  const env={PUBLIC_ORIGIN:'https://example.invalid',VOICE_TRANSPORT:'cartesia',PUBLIC_VOICE_SANDBOX:'1',
    PUBLIC_VOICE_DESTINATION:phone,PUBLIC_VOICE_DESTINATIONS:direct,
    TWILIO_ACCOUNT_SID:sid('AC'),TWILIO_AUTH_TOKEN:randomBytes(24).toString('hex'),
    DEMO_PIN:randomInt(100000,1000000).toString(),OPENAI_API_KEY:'fixture',
    LEDGER_PATH:join(dir,'private.sqlite'),PUBLIC_VOICE_ROUTES:join(dir,'routes.json'),
    PUBLIC_VOICE_ADMISSION_DB:join(dir,'limits.sqlite'),PUBLIC_VOICE_DAILY_LIMIT:'100',PUBLIC_VOICE_CONCURRENCY:'4',
    PUBLIC_VOICE_UNTIL:new Date(Date.now()+3600000).toISOString()}
  if(transfer)env.PUBLIC_VOICE_TRANSFER_TO=employee
  const routes=[{number:phone,mode:'menu',targets,transfer},{number:direct,mode:'assistant',transfer,
    targets:[{digit:'1',assistant:targets[1].assistant}]}]
  writeFileSync(env.PUBLIC_VOICE_ROUTES,JSON.stringify({revision:1,routes}))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return {dir,env}
}

async function gateway(t,transfer=false,{withDelivery=false,staffRoutes,staffClients}={}){
  let queue
  t.after(()=>queue?.close())
  const {env,dir}=config(t,transfer)
  if(staffRoutes) env.PUBLIC_VOICE_TRANSFER_ROUTES=JSON.stringify(staffRoutes)
  if(staffClients){
    delete env.PUBLIC_VOICE_TRANSFER_TO
    env.PUBLIC_VOICE_TRANSFER_CLIENTS=staffClients
  }
  const tasks=[]
  const model=async(_url,{body})=>{
    if(!withDelivery)throw Error('Unexpected model request')
    const input=JSON.parse(body).input
    const match=/^Move (East|West) to (one|two) PM\.$/.exec(input)
    assert.ok(match,'only canonical sample requests reach inference')
    const [,site,slot]=match
    const text=JSON.stringify({type:'propose',site,hour:slot==='one'?13:14,order:site,
      date:'same_day',ambiguity:false,missing:[],reason:null,scope:'single'})
    return {ok:true,json:async()=>({status:'completed',output:[{type:'message',status:'completed',role:'assistant',
      content:[{type:'output_text',text}]}]})}
  }
  if(withDelivery){
    env.YARDLINE_POST_CALL_FILE=join(dir,'destination.json')
    env.YARDLINE_POST_CALL_DB=join(dir,'post-call.sqlite')
    writeFileSync(env.YARDLINE_POST_CALL_FILE,JSON.stringify({tenant:'test',dailyLimit:2,
      hubspot:{account:'42',token:randomUUID()}}),{mode:0o600})
    queue=openPostCallFromEnv(env,async(url,options)=>{
      if(url.endsWith('/account-info/v3/details'))return Response.json({portalId:42})
      if(options.method==='GET')return Response.json({results:[]})
      assert.equal(url,'https://api.hubapi.com/crm/v3/objects/tasks')
      const {properties}=JSON.parse(options.body)
      tasks.push(properties)
      return Response.json({id:'12',properties},{status:201})
    })
  }
  const speech=[]
  const app=createGateway(env,model,()=>{},()=>{
    const fixture={async synthesize({text,onChunk}){fixture.last=text;onChunk(Buffer.alloc(160,0x90))},
      async transcribe(){return {text:fixture.input}}}
    speech.push(fixture)
    return fixture
  },queue)
  app.listen(0,'127.0.0.1')
  await once(app,'listening')
  const local='127.0.0.1:'+app.address().port
  const sign=(path,form={})=>({'X-Twilio-Signature':twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN,env.PUBLIC_ORIGIN+path,form)})
  t.after(async()=>{app.stopCalls();await new Promise(done=>app.close(done))})
  const hook=async(callId,path='/voice',body={},signed=true)=>{
    const form={AccountSid:env.TWILIO_ACCOUNT_SID,CallSid:callId,Direction:'inbound',To:phone,...body}
    const response=await fetch('http://'+local+path,{method:'POST',body:new URLSearchParams(form),headers:signed?sign(path,form):{}})
    return {status:response.status,xml:await response.text()}
  }
  async function connect(callSid,xml) {
    const path=xml.match(/(\/relay\/[a-f0-9]+)/)[1]
    const socket=new WebSocket('ws://'+local+path,{headers:sign(path)})
    await once(socket,'open')
    const out=on(socket,'message',{signal:AbortSignal.timeout(6000),close:['close']})
    const streamSid=sid('MZ')
    let sequence=0
    const send=frame=>socket.send(JSON.stringify({...frame,streamSid,sequenceNumber:String(++sequence)}))
    const hear=async(ack=true)=>{
      for(;;){
        const item=await out.next()
        assert.equal(item.done,false)
        const frame=JSON.parse(item.value[0])
        if(frame.event!=='mark')continue
        if(ack)send({event:'mark',mark:frame.mark})
        return speech.at(-1).last
      }
    }
    send({event:'start',start:{callSid,accountSid:env.TWILIO_ACCOUNT_SID,streamSid,
      mediaFormat:{encoding:'audio/x-mulaw',channels:1,sampleRate:8000}}})
    const keys=digits=>{for(const digit of digits)send({event:'dtmf',dtmf:{digit}})}
    const greeting=await hear()
    const pin=greeting.match(/(?:key in|bấm mã|marca) (\d(?:, \d){5})/i)[1].replaceAll(', ','')
    keys(pin)
    const welcome=await hear()
    return {socket,keys,hear,welcome,speak:async text=>{
      speech.at(-1).input=text
      for(let i=0;i<45;i++)send({event:'media',media:{track:'inbound',payload:Buffer.alloc(160,i<10?0x90:255).toString('base64')}})
      return hear()
    }}
  }
  return {hook,connect,queue,tasks}
}

test('signed menu pins two assistant versions and defaults to dispatch on empty input',async t=>{
  const {hook,connect}=await gateway(t)
  for(const digit of ['2','3','1','']){
    const id=sid('CA')
    const menu=(await hook(id)).xml
    assert.match(menu,/Gather.*Dispatch|Gather.*dispatch/)
    const path=menu.match(/\/voice\?menu=[a-f0-9]+/)[0]
    assert.equal((await hook(id,path,{Digits:digit},false)).status,403)
    assert.match((await hook(id,path,{To:direct,Digits:digit})).xml,/Reject/)
    const {xml}=await hook(id,path,{Digits:digit})
    assert.doesNotMatch(xml,/Dial|Redirect/)
    assert.match((await hook(id,path,{Digits:'3'})).xml,/Reject/)
    const session=await connect(id,xml)
    const agent=targets.find(row=>row.digit===digit)?.assistant
    if(agent){
      assert.equal(session.welcome,agent.greeting)
      assert.equal(await session.speak(agent.entries[0].question),agent.entries[0].answer)
      assert.equal(await session.speak('East schedule'),agent.fallback)
    }else assert.match(await session.speak('East schedule'),/11 AM/)
    session.socket.close()
    await once(session.socket,'close')
  }
})

test('invalid selection retries once, and only explicitly approved numbers get a route',async t=>{
  const {hook,connect}=await gateway(t)
  const id=sid('CA')
  const path=xml=>xml.match(/\/voice\?menu=[a-f0-9]+/)[0]
  const first=path((await hook(id)).xml)
  const second=path((await hook(id,first,{Digits:'9'})).xml)
  assert.notEqual(first,second)
  assert.match((await hook(id,second,{Digits:'9'})).xml,/Hangup/)
  assert.match((await hook(sid('CA'),'/voice',{To:employee})).xml,/Reject/)
  const directId=sid('CA')
  const routed=(await hook(directId,'/voice',{To:direct})).xml
  assert.doesNotMatch(routed,/Gather/)
  const session=await connect(directId,routed)
  assert.equal(session.welcome,examples[1].greeting)
  session.socket.close()
})

test('employee handoff requires fresh playback and confirmation, signed callbacks and single use',async t=>{
  const {hook,connect}=await gateway(t,true)
  const id=sid('CA')
  const {xml}=await hook(id,'/voice',{To:direct})
  const transfer=xml.match(/\/voice\?transfer=[a-f0-9]+/)[0]
  const session=await connect(id,xml)
  assert.match(await session.hear(),/employee/)
  const call=()=>hook(id,transfer,{To:direct})
  assert.doesNotMatch((await call()).xml,/Dial/)
  session.keys('0')
  await session.hear(false)
  session.keys('1')
  assert.doesNotMatch((await call()).xml,/Dial/)
  session.socket.close()
  await once(session.socket,'close')
  const newId=sid('CA')
  const next=(await hook(newId,'/voice',{To:direct})).xml
  const path=next.match(/\/voice\?transfer=[a-f0-9]+/)[0]
  const caller=await connect(newId,next)
  await caller.hear()
  caller.keys('0')
  assert.match(await caller.hear(),/Press one/i)
  const closed=once(caller.socket,'close',{signal:AbortSignal.timeout(2500)})
  caller.keys('1')
  await closed
  assert.equal((await hook(newId,path,{To:direct},false)).status,403)
  const dial=(await hook(newId,path,{To:direct})).xml
  assert.ok(dial.includes('<Number>'+employee+'</Number>'))
  assert.doesNotMatch((await hook(newId,path,{To:direct})).xml,/Dial/)
  const action=dial.match(/\/voice\?result=[a-f0-9]+/)[0]
  assert.match((await hook(newId,action,{To:direct,DialCallStatus:'busy'})).xml,/unavailable|No one/)
})

test('signed inbound calls pin staff to the chosen assistant version and speak the result in its locale', async t=>{
  const sameAssistant=targets[1].assistant
  const {id,revision}=sameAssistant
  const directStaff='+12025550118'
  const menuStaff='+12025550119'
  const staffRoutes=[
    {number:direct,assistantId:id,revision,destination:directStaff,locale:'vi-VN'},
    {number:phone,assistantId:id,revision,destination:menuStaff,locale:'es-US'}
  ]
  const {hook,connect}=await gateway(t,true,{staffRoutes})

  const blocked=sid('CA')
  const {xml:menu}=await hook(blocked)
  const menuPattern=/\/voice\?menu=[a-f0-9]+/
  assert.doesNotMatch((await hook(blocked,menu.match(menuPattern)[0],{Digits:'2'})).xml,/transfer=/)

  for (const row of staffRoutes) {
    const call=sid('CA')
    let {xml}=await hook(call,'/voice',{To:row.number})
    if(row.number===phone) ({xml}=await hook(call,xml.match(menuPattern)[0],{Digits:'3'}))
    const transfer=xml.match(/\/voice\?transfer=[a-f0-9]+/)[0]
    const caller=await connect(call,xml)
    const vi=row.locale==='vi-VN'
    assert.match(await caller.hear(),vi?/bấm phím không/:/Pulsa cero/)
    caller.keys('0')
    assert.match(await caller.hear(),vi?/bấm phím một/:/pulsa uno/)
    caller.keys('2')
    assert.match(await caller.hear(),vi?/Đã hủy/:/Cancelé/)
    caller.keys('0')
    await caller.hear()
    const closed=once(caller.socket,'close',{signal:AbortSignal.timeout(2500)})
    caller.keys('1')
    await closed
    const other=staffRoutes.find(r=>r!==row)
    assert.doesNotMatch((await hook(call,transfer,{To:other.number})).xml,/<Dial/)
    const dial=(await hook(call,transfer,{To:row.number})).xml
    assert.ok(dial.includes('<Number>'+row.destination+'</Number>'))
    assert.ok(!dial.includes(other.destination))
    const action=dial.match(/\/voice\?result=[a-f0-9]+/)[0]
    const result=(await hook(call,action,{To:row.number,DialCallStatus:vi?'no-answer':'busy'})).xml
    assert.ok(result.includes('language="'+row.locale+'"'))
    assert.match(result,vi?/chưa bắt máy/:/equipo está ocupado/)
  }
})

test('a scoped browser-only transfer dials an approved employee login, never the inbound number', async t=>{
  const {id:assistantId,revision}=targets[1].assistant
  const client='yardline_staff_fixture'
  const staffRoutes=[
    {number:phone,client,locale:'en-US'},
    {number:phone,assistantId,revision,client,locale:'en-US'},
    {number:direct,assistantId,revision,client,locale:'es-US'}
  ]
  const {hook,connect}=await gateway(t,true,{staffRoutes,staffClients:client})
  const id=sid('CA')
  const {xml}=await hook(id,'/voice',{To:direct})
  const route=xml.match(/\/voice\?transfer=[a-f0-9]+/)[0]
  const caller=await connect(id,xml)
  await caller.hear()
  caller.keys('0')
  await caller.hear()
  const closed=once(caller.socket,'close',{signal:AbortSignal.timeout(2500)})
  caller.keys('1')
  await closed
  const dial=(await hook(id,route,{To:direct,Client:'unapproved_staff'})).xml
  assert.match(dial,/<Client><Identity>yardline_staff_fixture<\/Identity><\/Client>/)
  assert.doesNotMatch(dial,/<Number>|unapproved_staff/)
  const action=dial.match(/\/voice\?result=[a-f0-9]+/)[0]
  assert.match((await hook(id,action,{To:direct,DialCallStatus:'no-answer'})).xml,/Nadie contestó/)
})
test('saved routes reject unowned numbers, stale revisions, duplicate keys, and unconfigured transfers',async t=>{
  const {dir,env}=config(t)
  const db=createAssistantStore(':memory:')
  t.after(()=>db.close())
  const pn=sid('PN')
  const provider={listNumbers:async()=>({account:{status:'active'},numbers:[{assigned:true,sid:pn,phoneNumber:phone}]})}
  const router=numberRoutes({provider,assistants:db,file:join(dir,'profile.json')})
  const item=db.list().items[0]
  const request={sid:pn,revision:0,mode:'menu',targets:[{id:item.id,digit:'2',revision:item.revision}],transfer:false}
  await assert.rejects(router.save({...request,sid:sid('PN')}))
  await assert.rejects(router.save({...request,transfer:true}))
  await assert.rejects(router.save({...request,targets:[...request.targets,...request.targets]}))
  assert.equal((await router.save(request)).revision,1)
  await assert.rejects(router.save(request))
  assert.equal((await router.manifest()).routes[0].targets[0].assistant.name,item.name)
  assert.throws(()=>loadPhoneRoutes({...env,PUBLIC_VOICE_DESTINATIONS:'+12025550145'}))
})

test('signed practice calls send only the first confirmed dispatch receipt after hangup',async t=>{
  const {hook,connect,queue,tasks}=await gateway(t,false,{withDelivery:true})
  const caller='+12025550118'
  const digits=prompt=>prompt.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')
  const choose=async digit=>{
    const id=sid('CA')
    const menu=(await hook(id,'/voice',{From:caller})).xml
    const path=menu.match(/\/voice\?menu=[a-f0-9]+/)[0]
    const {xml}=await hook(id,path,{Digits:digit,From:caller})
    return {id,path,...await connect(id,xml)}
  }
  const disconnect=async session=>{
    const closed=once(session.socket,'close',{signal:AbortSignal.timeout(2500)})
    session.socket.close()
    await closed
  }
  const lookup=await choose('1')
  assert.match(await lookup.speak('East schedule'),/11 AM/)
  await disconnect(lookup)
  const cancelled=await choose('1')
  assert.match(await cancelled.speak('Move East to one PM.'),/East.*1 PM/)
  assert.match(await cancelled.speak('Cancel that.'),/cleared/i)
  await disconnect(cancelled)
  const knowledge=await choose('2')
  assert.equal(await knowledge.speak(targets[0].assistant.entries[0].question),targets[0].assistant.entries[0].answer)
  await disconnect(knowledge)
  assert.equal(queue.status().states.pending,0)
  assert.equal((await queue.tick()).attempted,0)
  assert.equal(tasks.length,0)
  const dispatch=await choose('1')
  dispatch.keys(digits(await dispatch.speak('Move East to one PM.')))
  assert.match(await dispatch.hear(),/Verified.*East/)
  assert.equal(queue.status().states.pending,1)
  assert.equal((await queue.tick()).attempted,0)
  dispatch.keys(digits(await dispatch.speak('Move West to two PM.')))
  assert.match(await dispatch.hear(),/Verified.*West/)
  assert.equal(queue.status().states.pending,1)
  assert.equal(tasks.length,0)
  await disconnect(dispatch)
  for(let i=0;i<30 && queue.status().states.sent===0;i++) await wait(10)
  assert.equal(queue.status().states.sent,1)
  assert.equal(tasks.length,1)
  assert.match(tasks[0].hs_task_subject,/^\[Yardline test\].*East/)
  assert.doesNotMatch(JSON.stringify(tasks),new RegExp(caller.slice(1)))
  assert.match((await hook(dispatch.id,dispatch.path,{Digits:'1',From:caller})).xml,/Reject/)
  assert.match((await hook(dispatch.id,'/voice',{From:caller})).xml,/Reject/)
  assert.equal((await queue.tick()).attempted,0)
  assert.equal(tasks.length,1)
})
