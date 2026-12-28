import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomInt,randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once,on} from 'node:events'
import {WebSocket} from 'ws'
import {createManagement} from '../harness/manage/server.mjs'
import {createSquad} from '../harness/manage/routing.mjs'
import {createAssistantStore} from '../harness/manage/assistants-store.mjs'
import {createActivity} from '../harness/manage/activity.mjs'
import {createLookup} from '../src/knowledge.mjs'
import {createHandset} from '../harness/handset/server.mjs'
import {createAccess} from '../harness/manage/access.mjs'
import {createWorkspaces} from '../harness/manage/workspaces.mjs'
import {catalog} from '../harness/manage/catalog.mjs'
import {localizedVoices} from '../src/cartesia.mjs'
import {englishVoices} from '../src/voice-catalog.mjs'

async function fixture(t) {
  const directory=mkdtempSync(join(tmpdir(),'yardline-org-'))
  const token=randomBytes(32).toString('base64url')
  const assistants=createAssistantStore(':memory:')
  const log=[]
  const transcripts=[],recognition=[],speech=[]
  const provider={listNumbers:async()=>{log.push('numbers');return {numbers:[]}}}
  const management=createManagement({token,squad:createSquad(),provider,assistants,lookup:createLookup(),
    activity:createActivity({}),accessPath:join(directory,'access.sqlite'),workspaceDirectory:directory})
  await new Promise(done=>management.listen(0,done))
  const base='http://127.0.0.1:'+management.address().port
  const handset=createHandset({pin:String(randomInt(100000,1000000)),path:':memory:',
    redeem:key=>management.redeem(key),lab:{
      async synthesize({text,language,voice,onChunk}) {
        speech.push({text,language,voice})
        onChunk(Buffer.alloc(160,0x80))
      },
      async transcribeStream({frames,language}) {
        recognition.push(language)
        for await(const frame of frames)assert.equal(frame.length % 160,0)
        return {text:transcripts.shift()}
      }
    }})
  await new Promise(done=>handset.listen(0,'127.0.0.1',done))
  const host='127.0.0.1:'+handset.address().port
  const socket=(key,path='/assistant')=>new WebSocket('ws://'+host+path,key,{origin:'http://'+host})
  t.after(async()=>{
    const stopped=once(handset,'close')
    handset.shutdown()
    await stopped
    await new Promise(done=>management.close(done))
    assistants.close()
    rmSync(directory,{recursive:true,force:true})
  })
  const as=credential=>async(path,body,expected=200)=>{
    const res=await fetch(base+path,{method:body?'POST':'GET',headers:{
      authorization:'Bearer '+credential,origin:base,'content-type':'application/json'
    },body:body?JSON.stringify(body):undefined})
    assert.equal(res.status,expected,path)
    return res.json()
  }
  const root=as(token)
  const tenant=await root('/organization',{name:'Hotel'})
  const owner=as(tenant.token)
  const editor=await owner('/members',{role:'editor',label:'Front desk'})
  const viewer=await owner('/members',{role:'viewer',label:'Auditor'})
  return {as,root,owner,editor:as(editor.token),editorId:editor.member.id,viewer:as(viewer.token),
    log,socket,transcripts,recognition,speech}
}

test('organization isolation applies to assistant content, restores, tests, phone routing and provider credentials',async t=>{
  const {root,owner,editor,viewer,log}=await fixture(t)
  const first=(await root('/assistants')).items[0]
  assert.deepEqual((await owner('/assistants')).items,[])
  const {history,id,...draft}=first
  const saved=await editor('/assistants',{...draft,revision:0,name:'Local hotel'})
  assert.equal((await viewer('/assistants')).items[0].id,saved.selected)
  await viewer('/assistants',{...draft,revision:0},403)
  await viewer('/launch',{id:saved.selected,revision:1},403)
  await editor('/members',null,403)
  await owner('/restore',{id,revision:1,target:1},409)
  await editor('/history',{id},409)
  await root('/launch',{id:saved.selected,revision:1},409)
  await root('/ask',{id:saved.selected,question:'Hours?'},409)
  for(const api of [owner,editor,viewer]){
    for(const url of ['/numbers','/routes','/keys'])await api(url,null,403)
    for(const url of ['/reconcile','/bind','/revoke','/create','/routes'])await api(url,{},403)
    assert.deepEqual((await api('/activity')).providers,[])
  }
  assert.deepEqual(log,[])
  const origin=await root('/squad')
  const rules=[{metric:'failedCalls',threshold:1,name:'Internal test',enabled:true}]
  await viewer('/monitors',{revision:0,rules},403)
  await viewer('/acknowledge',{id:'not-visible'},403)
  await editor('/monitors',{revision:0,rules})
  assert.equal((await owner('/monitoring')).rules.length,1)
  assert.equal((await root('/monitoring')).rules.length,0)
  await editor('/squad',{revision:1,voice:'Cathy',scheduleLookup:false})
  assert.deepEqual(await root('/squad'),origin)
  assert.equal((await root('/assistants')).items.length,2)
})

test('one-use voice grants pin the requested revision and revocation closes active sessions',async t=>{
  const {root,owner,editor,editorId,socket}=await fixture(t)
  const {id:original,history,...profile}=(await root('/assistants')).items[0]
  const {selected:id}=await editor('/assistants',{...profile,revision:0,name:'One'})
  const {grant,challenge}=await editor('/launch',{id,revision:1})
  await editor('/assistants',{...profile,id,revision:1,name:'Two'})
  const forged=socket(undefined,'/call?assistant='+original)
  assert.match((await once(forged,'error'))[0].message,/403/)
  const ws=socket(grant)
  const messages=on(ws,'message',{signal:AbortSignal.timeout(3500)})
  await once(ws,'open')
  for(const digit of challenge)ws.send(JSON.stringify({event:'dtmf',digit}))
  const response=JSON.parse((await messages.next()).value[0])
  assert.equal(response.name,'One')
  assert.equal(response.revision,1)
  const closing=once(ws,'close',{signal:AbortSignal.timeout(3000)})
  const waiting=await editor('/launch',{id,revision:2})
  await owner('/members/revoke',{id:editorId})
  await closing
  await editor('/assistants',null,401)
  for(const key of [grant,waiting.grant])assert.match((await once(socket(key),'error'))[0].message,/403/)
  assert.equal((await owner('/activity')).calls.length,1)
  assert.equal((await root('/activity')).calls.length,0)
})

test('grants reject replay, supersession and expiry, without a bearer token in the grant response',()=>{
  let now=5000
  const token=randomBytes(32).toString('base64url')
  const access=createAccess({rootToken:token,path:':memory:'})
  const assistants=createAssistantStore(':memory:')
  const spaces=createWorkspaces({access,primary:{assistants},clock:()=>now})
  try{
    const owner=access.authenticate(token)
    const profile=assistants.list().items[0]
    const first=spaces.launch(owner,profile)
    const next=spaces.launch(owner,profile)
    assert.ok(!JSON.stringify(next).includes(token))
    assert.equal(spaces.redeem(first.grant),null)
    const selected=spaces.redeem(next.grant)
    assert.equal(selected.assistant.id,profile.id)
    assert.equal(selected.locale,'en-US')
    assert.equal(spaces.redeem(next.grant),null)
    const expired=spaces.launch(owner,profile)
    now+=90001
    assert.equal(spaces.redeem(expired.grant),null)
  }finally{spaces.close();assistants.close();access.close()}
})

test('a private launch pins locale through the voice grant, recognition, saved replies and localized failure',async t=>{
  const {owner,editor,socket,transcripts,recognition,speech}=await fixture(t)
  for (const [locale,greeting,fallback,recognitionError] of [
    ['en-US','Welcome to the sample hotel.','Please ask at the front desk.',/Speech recognition is unavailable/],
    ['vi-VN','Chào bạn đến với khách sạn mẫu.','Vui lòng hỏi quầy lễ tân.',/nhận dạng giọng nói đang gián đoạn.*gọi lại/iu],
    ['es-US','Bienvenido al hotel de ejemplo.','Consulta en recepción.',/El reconocimiento de voz no está disponible/]
  ]) {
    const language=locale.slice(0,2)
    const {entries}=catalog.find(template=>template.industry==='hotel' && template.language===language)
    const {selected:id}=await editor('/assistants',{
      revision:0, name:`Sample hotel ${locale}`, voice:'Jameson', greeting, fallback, entries
    })
    const {grant,challenge}=await editor('/launch',{id,revision:1,locale})
    await editor('/launch',{id,revision:1,locale:'invalid'},409)
    const forged=socket(grant,'/assistant?locale=fr-FR')
    assert.match((await once(forged,'error'))[0].message,/403/)
    const ws=socket(grant)
    const messages=on(ws,'message',{signal:AbortSignal.timeout(4000)})
    await once(ws,'open')
    const until=async event=>{
      for (;;) {
        const frame=JSON.parse((await messages.next()).value[0])
        if(frame.event===event)return frame
      }
    }
    const talk=text=>{
      transcripts.push(text)
      for(let index=0;index<42;index++)ws.send(Buffer.alloc(160,index<10?0x90:255))
    }
    const read=async(answer,voice)=>{
      const {mark}=await until('mark')
      ws.send(JSON.stringify({event:'mark',mark}))
      assert.deepEqual(speech.at(-1),{text:answer,language,voice})
    }
    const voice=language==='en'?englishVoices.Jameson:localizedVoices[language]
    const recognizedBefore=recognition.length
    const spokenBefore=speech.length
    ws.send(Buffer.alloc(160,0x90))
    for(const digit of challenge)ws.send(JSON.stringify({event:'dtmf',digit}))
    const session=await until('assistant')
    assert.equal(session.locale,locale)
    await read(greeting,voice)
    assert.equal(speech.length,spokenBefore+1)
    assert.equal(recognition.length,recognizedBefore)

    talk(entries[0].question)
    assert.equal((await until('answer')).matched,true)
    await read(entries[0].answer,voice)
    talk('???')
    assert.equal((await until('answer')).matched,false)
    await read(fallback,voice)
    assert.ok(session.examples.includes(entries[0].question))
    ws.send(JSON.stringify({event:'select-topic',index:session.examples.indexOf(entries[0].question)}))
    assert.equal((await until('answer')).answer,entries[0].answer)
    await read(entries[0].answer,voice)
    const requestHelp={
      'en-US':'I want to give feedback',
      'vi-VN':'Mình muốn góp ý',
      'es-US':'Quiero dejar comentarios'
    }
    talk(requestHelp[locale])
    const hint=await until('service-guidance')
    assert.equal(hint.suggestedReason,'feedback')
    assert.ok(!JSON.stringify(hint).includes(requestHelp[locale]))
    const playback=await until('mark')
    ws.send(JSON.stringify({event:'mark',mark:playback.mark}))
    assert.equal((await owner('/cases')).items.length,0)
    talk(undefined)
    await until('keypad')
    await until('mark')
    assert.match(speech.at(-1).text,recognitionError)
    assert.deepEqual(recognition.slice(recognizedBefore),[language,language,language,language])
    const closed=once(ws,'close')
    ws.close()
    await closed
  }
})

test('case routes bind the assistant and case to the authenticated tenant and claimant',async t=>{
  const {root,owner,editor,editorId,viewer}=await fixture(t)
  const {id:rootAssistant,history,...profile}=(await root('/assistants')).items[0]
  const {selected:assistantId}=await editor('/assistants',{...profile,revision:0,name:'Sample repairs'})
  const payload={assistantId,requestId:randomUUID(),industry:'automotive',kind:'callback',reason:'appointment'}
  await viewer('/cases',payload,403)
  await root('/cases',payload,409)
  await editor('/cases',{...payload,assistantId:rootAssistant},409)
  await editor('/cases',{...payload,transcript:'sample private field'},409)
  const open=await editor('/cases',payload)
  assert.deepEqual(await editor('/cases',payload),open)
  await editor('/cases',{...payload,reason:'complaint'},409)
  assert.equal(open.status,'open')
  assert.equal(open.revision,1)
  assert.deepEqual((await viewer('/cases')).items,[open])
  assert.deepEqual((await root('/cases')).items,[])
  const input={id:open.id,revision:open.revision}
  await viewer('/cases/claim',input,403)
  await root('/cases/claim',input,409)
  await editor('/cases/resolve',input,409)
  const claimed=await editor('/cases/claim',{...input,memberId:'root'})
  assert.equal(claimed.status,'claimed')
  assert.equal(claimed.memberId,editorId)
  assert.deepEqual(await editor('/cases/claim',input),claimed)
  await editor('/cases/resolve',input,409)
  const request={id:claimed.id,revision:claimed.revision}
  await owner('/cases/resolve',request,409)
  await viewer('/cases/resolve',request,403)
  const resolved=await editor('/cases/resolve',request)
  assert.equal(resolved.status,'resolved')
  assert.equal(resolved.revision,3)
  assert.deepEqual(await editor('/cases/resolve',request),resolved)
  assert.deepEqual((await owner('/cases')).items,[resolved])
})

test('assistant requests require an authenticated, scoped grant and deduplicate service retries',async t=>{
  const {root,owner,editor,editorId,viewer,socket}=await fixture(t)
  const {id:rootAssistant,history,...profile}=(await root('/assistants')).items[0]
  const {selected:id}=await editor('/assistants',{...profile,revision:0,name:'Sample delivery support'})
  const input={id,revision:1,industry:'logistics'}
  await viewer('/launch',input,403)
  await root('/launch',input,409)
  await editor('/launch',{...input,id:rootAssistant},409)
  await editor('/launch',{...input,industry:'unapproved'},409)
  const unauthorized=await editor('/launch',input)
  const prePin=socket(unauthorized.grant)
  await once(prePin,'open')
  const rejected=once(prePin,'close',{signal:AbortSignal.timeout(2500)})
  prePin.send(JSON.stringify({event:'request-service',reason:'order-status'}))
  assert.equal((await rejected)[0],1008)
  assert.deepEqual((await owner('/cases')).items,[])

  const {grant,challenge}=await editor('/launch',input)
  const ws=socket(grant)
  const messages=on(ws,'message',{signal:AbortSignal.timeout(4000)})
  t.after(()=>ws.terminate())
  await once(ws,'open')
  const until=async (...events)=>{
    for (;;) {
      const {done,value}=await messages.next()
      if(done)throw Error('Socket closed before receiving '+events.join(' or '))
      const frame=JSON.parse(value[0])
      if(events.includes(frame.event))return frame
    }
  }
  for(const digit of challenge)ws.send(JSON.stringify({event:'dtmf',digit}))
  assert.equal((await until('assistant')).name,'Sample delivery support')
  const send=reason=>ws.send(JSON.stringify({event:'request-service',reason}))
  send({phone:'sample private field'})
  assert.deepEqual(await until('case-created','case-unavailable'),{event:'case-unavailable'})
  send('order-status')
  const first=await until('case-created','case-unavailable')
  assert.equal(first.event,'case-created')
  assert.match(first.reference,/^[a-f0-9]{8}$/)
  send('order-status')
  assert.deepEqual(await until('case-created','case-unavailable'),first)
  send('billing')
  assert.deepEqual(await until('case-created','case-unavailable'),{event:'case-unavailable'})
  const [item,...additional]=(await owner('/cases')).items
  assert.deepEqual(additional,[])
  assert.equal(item.id.slice(0,8),first.reference)
  assert.equal(item.assistantId,id)
  assert.equal(item.industry,'logistics')
  assert.equal(item.kind,'service')
  assert.equal(item.reason,'order-status')
  const waiting=await editor('/launch',input)
  const closing=once(ws,'close',{signal:AbortSignal.timeout(3000)})
  await owner('/members/revoke',{id:editorId})
  if(ws.readyState===WebSocket.OPEN)send('order-status')
  await closing
  await editor('/cases',null,401)
  assert.match((await once(socket(waiting.grant),'error'))[0].message,/403/)
  assert.deepEqual((await viewer('/cases')).items,[item])
  assert.deepEqual((await root('/cases')).items,[])
})

test('all 33 service templates can hand a caller request to an isolated staff queue',async t=>{
  const reasons={
    retail:'returns',logistics:'order-status',hotel:'appointment',bike:'technical-support',
    automotive:'appointment',telecom:'technical-support',education:'billing','home-services':'appointment',
    restaurant:'appointment','electronics-repair':'order-status',hvac:'appointment'
  }
  const locales={en:'en-US',vi:'vi-VN',es:'es-US'}
  assert.equal(catalog.length,33)
  for(const [industry,templates] of Object.entries(Object.groupBy(catalog,item=>item.industry))){
    await t.test(industry,async t=>{
      const {root,owner,editor,socket}=await fixture(t)
      const expected=new Map()
      for(const {language,entries} of templates){
        const locale=locales[language]
        const {selected:id}=await editor('/assistants',{name:industry+' '+language,revision:0,voice:'Savannah',
          greeting:'Welcome.',fallback:'Contact the team.',entries,settings:{locale,industry}})
        const {grant,challenge}=await editor('/launch',{id,revision:1,locale,industry})
        const ws=socket(grant)
        const messages=on(ws,'message',{signal:AbortSignal.timeout(6000)})
        try{
          await once(ws,'open')
          for(const digit of challenge)ws.send(JSON.stringify({event:'dtmf',digit}))
          ws.send(JSON.stringify({event:'request-service',reason:reasons[industry]}))
          for(;;){
            const {value}=await messages.next()
            const event=JSON.parse(value[0])
            if(event.event!=='case-created')continue
            expected.set(id,{industry,reason:reasons[industry],reference:event.reference})
            break
          }
        }finally{
          await messages.return()
          ws.terminate()
        }
      }
      const {items}=await owner('/cases')
      assert.equal(items.length,3)
      for(const row of items){
        assert.equal(row.status,'open')
        assert.deepEqual(expected.get(row.assistantId),{industry:row.industry,reason:row.reason,reference:row.id.slice(0,8)})
      }
      assert.equal((await root('/cases')).items.length,0)
    })
  }
})

test('service operations require ownership, approval, tenant scope and a current readback',async t=>{
  const {owner,viewer,editor,root}=await fixture(t)
  const {history,id,revision,...sample}=(await root('/assistants')).items[0]
  const {selected:assistantId}=await owner('/assistants',{...sample,revision:0})
  const industry='automotive'
  const opened=await owner('/cases',{kind:'service',reason:'appointment',industry,assistantId,requestId:randomUUID()})
  const caseId=opened.id
  const claimed=await owner('/cases/claim',{id:caseId,revision:opened.revision})
  const slot=i=>({industry,startsAt:new Date(Date.now()+i*86400000).toISOString(),capacity:1})
  await viewer('/service/slot',slot(1),403)
  const a=await owner('/service/slot',slot(1))
  const b=await owner('/service/slot',slot(2))
  const order=await owner('/service/order',{caseId,slotId:a.id,currency:'USD',paidMinor:5000})
  const input={caseId,orderId:order.id,revision:order.revision,type:'reschedule',slotId:b.id,requestId:randomUUID()}
  await editor('/service/propose',input,409)
  const draft=await owner('/service/propose',input)
  await root('/service/readback',{id:draft.id},409)
  const read=await owner('/service/readback',{id:draft.id})
  assert.ok(read.summary.includes(a.startsAt)&&read.summary.includes(b.startsAt))
  await owner('/cases/resolve',{id:caseId,revision:claimed.revision},409)
  const updated=await owner('/service/approve',{...read,approved:true})
  assert.equal(updated.order.slotId,b.id)
  assert.equal((await owner('/service')).orders.length,1)
  assert.equal((await root('/service')).orders.length,0)
  assert.equal((await viewer('/service')).proposals[0].readbackId,undefined)
  await viewer('/service/approve',{...read,approved:true},403)
  assert.equal((await owner('/capabilities')).industries.length,11)
})

test('all service sectors support local bookings, reschedule and pending refund records without provider payouts',async()=>{
  const {serviceCommands}=await import('../harness/manage/service-commands.mjs')
  const {createServiceOrderStore}=await import('../harness/manage/service-orders.mjs')
  const {createCaseStore,caseIndustries}=await import('../harness/manage/cases.mjs')
  const orders=createServiceOrderStore(':memory:'),cases=createCaseStore(':memory:')
  const reviews=[]
  const commands=serviceCommands({cases:()=>cases,service:()=>({orders,sync:{stageRefund:r=>reviews.push(r)}})})
  const actor={memberId:'root',role:'owner'}
  const invoke=(method,args)=>commands['POST /service/'+method][1](actor,args)
  try{
    for(const industry of caseIndustries.filter(v=>v!=='general')){
      const item=cases.create({kind:'service',industry,assistantId:randomUUID(),requestId:randomUUID(),reason:'appointment'})
      cases.claim({id:item.id,revision:1,memberId:actor.memberId})
      const slots=[1,2].map(day=>invoke('slot',{industry,startsAt:new Date(Date.now()+day*86400000).toISOString(),capacity:1}))
      let order=invoke('order',{caseId:item.id,slotId:slots[0].id,currency:'USD',paidMinor:1200})
      for(const change of [{type:'reschedule',slotId:slots[1].id},{type:'refund',amountMinor:350}]){
        const proposal=invoke('propose',{caseId:item.id,orderId:order.id,revision:order.revision,requestId:randomUUID(),...change})
        const check=invoke('readback',{id:proposal.id})
        assert.throws(()=>invoke('approve',{...check,approved:false}),{code:'approval_required'})
        const receipt=invoke('approve',{...check,approved:true})
        order=receipt.order
        assert.equal(order.slotId,slots[1].id)
        if(receipt.refund)assert.equal(receipt.refund.status,'pending')
      }
    }
    assert.equal(reviews.length,11)
    assert.equal(orders.list().refunds.length,11)
  }finally{cases.close();orders.close()}
})

test('Composer returns approved help and stores no caller content across workspaces',async t=>{
  const {root,owner,editor,viewer}=await fixture(t)
  const {id:foreign,history,...draft}=(await root('/assistants')).items[0]
  const {selected:id}=await owner('/assistants',{...draft,revision:0,settings:{locale:'vi-VN',industry:'hotel'}})
  const question='Kiểm tra số dư tài khoản của tôi'
  await viewer('/compose',{id,question},403)
  await root('/compose',{id,question},409)
  await editor('/compose',{id:foreign,question},409)
  const guidance=await editor('/compose',{id,question})
  assert.equal(guidance.intent,'private-account')
  assert.match(guidance.answer,/bảo mật/)
  const answer=await editor('/compose',{id,question:draft.entries[0].question})
  assert.equal(answer.answer,draft.entries[0].answer)
  const {items}=await viewer('/chats')
  assert.equal(items.length,2)
  assert.equal(items[1].guided,true)
  assert.ok(!JSON.stringify(items).includes(question))
  assert.deepEqual((await root('/chats')).items,[])
  assert.equal((await viewer('/cases')).items.length,0)
})

test('privacy settings isolate organizations and suppress new Composer history across editors',async t=>{
  const {owner,editor,viewer,root}=await fixture(t)
  const {id:original,history,...draft}=(await root('/assistants')).items[0]
  const {selected:id}=await owner('/assistants',{...draft,revision:0})
  const query={id,question:draft.entries[0].question}
  await editor('/compose',query)
  assert.equal((await owner('/chats')).items.length,1)
  const policy=await owner('/privacy')
  const update={...policy,storeChatMetadata:false,localMatching:true}
  for(const token of [editor,viewer])await token('/privacy',update,403)
  await owner('/privacy',{...update,organizationId:'default'},409)
  const saved=await owner('/privacy',update)
  assert.equal(saved.revision,policy.revision+1)
  assert.equal((await viewer('/privacy')).storeChatMetadata,false)
  assert.equal((await root('/privacy')).storeChatMetadata,true)
  await owner('/privacy',update,409)
  assert.equal((await editor('/compose',query)).matched,true)
  assert.deepEqual((await viewer('/chats')).items,[])
  assert.equal((await editor('/ask',query)).matched,true)
})

test('local launch requires the root credential and consumes a single short-lived grant',async t=>{
  const {root,as,owner}=await fixture(t)
  await owner('/local-launch',{},403)
  const {code}=await root('/local-launch',{})
  await as(code)('/session',undefined,401)
  const {key}=await as(code)('/local-session',{})
  await as(code)('/local-session',{},401)
  const browser=as(key)
  assert.equal((await browser('/session')).memberId,'root')
  await browser('/local-launch',{},403)
  await browser('/local-lock',{})
  await browser('/session',undefined,401)
})
