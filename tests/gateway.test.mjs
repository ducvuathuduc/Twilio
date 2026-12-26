import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { request as postForm } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { WebSocket } from 'ws'
import twilio from 'twilio'
import { createGateway } from '../src/server.mjs'

const config = {PUBLIC_ORIGIN:'https://example.invalid',TWILIO_ACCOUNT_SID:'AC'+'1'.repeat(32),
  TWILIO_AUTH_TOKEN:randomBytes(20).toString('hex'),DEMO_PIN:'719264',LEDGER_PATH:':memory:'}
const params = {CallSid:'CA'+'1'.repeat(32),AccountSid:config.TWILIO_ACCOUNT_SID}
test('opt-in Cartesia transport checks signed start and rejects stream replays', {timeout:7000},async t=>{
  assert.throws(()=>createGateway({...config,VOICE_TRANSPORT:'cartesia'}))
  const lab={async synthesize({onChunk}){onChunk(Buffer.alloc(160,255))}}
  const server=createGateway({...config,VOICE_TRANSPORT:'cartesia'},fetch,()=>{},lab)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.stopCalls();server.close()})
  const host='127.0.0.1:'+server.address().port
  const xml=await (await fetch('http://'+host+'/voice',{method:'POST',headers:signed('/voice',params),body:new URLSearchParams(params)})).text()
  assert.match(xml,/<Connect><Stream /)
  const path=xml.match(/wss:\/\/example.invalid(\/relay\/[a-f0-9]+)/)[1]
  const socket=new WebSocket('ws://'+host+path,{headers:signed(path)})
  await once(socket,'open')
  const streamSid='MZ'+'1'.repeat(32)
  const start={event:'start',streamSid,sequenceNumber:'1',start:{streamSid,accountSid:params.AccountSid,callSid:params.CallSid,
    mediaFormat:{encoding:'audio/x-mulaw',channels:1,sampleRate:8000}}}
  const frame=once(socket,'message')
  socket.send(JSON.stringify(start))
  assert.equal(JSON.parse((await frame)[0]).event,'media')
  const closed=once(socket,'close')
  socket.send(JSON.stringify(start))
  assert.equal((await closed)[0],1008)
})
const signed = (path,body={}) => ({
  'X-Twilio-Signature':twilio.getExpectedTwilioSignature(config.TWILIO_AUTH_TOKEN,config.PUBLIC_ORIGIN+path,body)
})

test('signed stream status is bounded telemetry only, independent of order, duplicates and playback',async t=>{
  const events=[]
  const env={...config,VOICE_TRANSPORT:'cartesia',VOICE_METRICS:'1'}
  const service=createGateway(env,async()=>{throw Error('No inference expected')},e=>events.push(e),
    {async synthesize({onChunk}){onChunk(Buffer.alloc(160,255))}})
  service.listen(0,'127.0.0.1')
  await once(service,'listening')
  t.after(()=>{service.stopCalls();service.close()})
  const local='http://127.0.0.1:'+service.address().port
  const post=(path,form,signAs=path)=>fetch(local+path,{method:'POST',body:new URLSearchParams(form),headers:signed(signAs,form)})
  const path='/stream-status'
  const privateError=randomBytes(16).toString('hex')
  const form={...params,StreamSid:'MZ'+randomBytes(16).toString('hex'),StreamEvent:'stream-started',
    Timestamp:new Date().toISOString(),StreamError:privateError,ExtraProviderField:'ignored'}
  assert.equal((await post(path,form)).status,204)
  assert.equal(events.length,0)
  const xml=await (await post('/voice',params)).text()
  assert.match(xml,/statusCallback="https:\/\/example.invalid\/stream-status" statusCallbackMethod="POST"/)
  assert.equal((await post(path,form,'/voice')).status,403)
  assert.equal((await post(path,{...form,AccountSid:'AC'+'9'.repeat(32)})).status,403)
  assert.equal((await post(path,{...form,StreamEvent:'playback_ack'})).status,400)
  assert.equal((await post(path,{...form,StreamSid:'invalid'})).status,400)
  assert.equal(events.length,0)
  for(const type of ['stream-stopped','stream-started','stream-stopped','stream-error','stream-error']){
    assert.equal((await post(path,{...form,StreamEvent:type})).status,204)
  }
  assert.equal((await post(path,{...form,StreamSid:'MZ'+'5'.repeat(32)})).status,403)
  assert.deepEqual(events.map(e=>e.type),['stream_stopped','stream_started','stream_error'])
  assert.ok(events.every(e=>e.transport==='media-streams'))
  assert.equal(new Set(events.map(e=>e.callId)).size,1)
  for(const value of [privateError,form.StreamSid,form.CallSid,form.AccountSid])
    assert.ok(!JSON.stringify(events).includes(value))
  assert.equal((await (await post('/voice',params)).text()),xml)
})

test('configuration rejects missing credentials and proxy-supplied origins',()=>{
  assert.throws(()=>createGateway({...config,TWILIO_AUTH_TOKEN:''}),/configuration/)
  assert.throws(()=>createGateway({...config,PUBLIC_ORIGIN:'http://example.invalid'}),/configuration/)
  const missing=join(tmpdir(),randomBytes(16).toString('hex'),'lost.sqlite')
  assert.throws(()=>createGateway({...config,LEDGER_PATH:missing}),/database/i)
})

test('an in-progress signed POST cannot allocate a lease after emergency stop',async t=>{
  const server=createGateway(config)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const req=postForm({hostname:'127.0.0.1',port:server.address().port,path:'/voice',
    method:'POST',headers:signed('/voice',params)})
  const admission=once(server,'request')
  const response=once(req,'response')
  req.flushHeaders()
  await admission
  server.stopCalls()
  req.end(new URLSearchParams(params).toString())
  const [reply]=await response
  reply.resume()
  assert.equal(reply.statusCode,503)
})

test('signed loopback call corrects West, confirms East, then recovers the receipt by reference', {timeout:10000},async t=>{
  const dir=mkdtempSync(join(tmpdir(),'pourshift-transport-'))
  const path=join(dir,'sample.sqlite')
  const server=createGateway({...config,LEDGER_PATH:path,OPENAI_API_KEY:'offline'},async (_url,{body})=>{
    const {input}=JSON.parse(body)
    const text=JSON.stringify(input==='Move West to noon.' ? {type:'propose',site:'West',hour:12}
      : {type:'propose',site:'East',hour:13})
    return {ok:true,json:async()=>({status:'completed',
      output:[{type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text}]}]})}
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const host='127.0.0.1:'+server.address().port
  const reader=new DatabaseSync(path,{readOnly:true})
  const sockets=[]
  const remoteClosures=[]
  server.on('upgrade',(_req,socket)=>remoteClosures.push(once(socket,'close')))
  t.after(async()=>{
    for (const socket of sockets) socket.terminate()
    await Promise.all(remoteClosures)
    await new Promise(resolve=>server.close(resolve))
    reader.close()
    rmSync(dir,{recursive:true})
  })
  async function connect(number) {
    const form={...params,CallSid:'CA'+String(number).repeat(32)}
    const xml=await (await fetch('http://'+host+'/voice',{method:'POST',headers:signed('/voice',form),
      body:new URLSearchParams(form)})).text()
    const route=xml.match(/wss:\/\/example.invalid(\/relay\/[a-f0-9]+)/)[1]
    const socket=new WebSocket('ws://'+host+route,{headers:signed(route)})
    sockets.push(socket)
    await once(socket,'open')
    const send=msg=>socket.send(JSON.stringify(msg))
    const keys=digits=>{ for (const digit of digits) send({type:'dtmf',digit}) }
    const hear=async()=>JSON.parse((await once(socket,'message'))[0].toString()).token
    send({type:'setup',callSid:form.CallSid,accountSid:form.AccountSid,sessionId:'VX'+String(number).repeat(32)})
    assert.match(await hear(),/PIN/)
    keys(config.DEMO_PIN)
    assert.match(await hear(),/order/)
    return {send,hear,keys,socket}
  }
  const call=await connect(3)
  call.send({type:'prompt',voicePrompt:'Move West to noon.',last:true})
  assert.match(await call.hear(),/West.*noon/)
  call.send({type:'interrupt'})
  call.send({type:'prompt',voicePrompt:'Keep West. Move East to one PM.',last:true})
  const next=await call.hear()
  assert.match(next,/Reference 2.*East.*1 PM/)
  call.send({type:'info',name:'tokensPlayed',value:next})
  call.keys(next.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ',''))
  const receipt=await call.hear()
  assert.match(receipt,/Verified.*East/)
  call.send({type:'info',name:'tokensPlayed',value:receipt})
  call.socket.close()
  await once(call.socket,'close')
  const redial=await connect(4)
  redial.keys('*')
  assert.match(await redial.hear(),/reference/)
  redial.keys('2#')
  assert.match(await redial.hear(),/Receipt for reference 2.*East/)
  redial.socket.close()
  await once(redial.socket,'close')
  assert.deepEqual(reader.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(Object.values),
    [['East',13,2],['West',10,1]])
  assert.equal(reader.prepare('SELECT count(*) n FROM receipts').get().n,1)
})

test('signed voice entry, idempotent webhook and upgrade, re-auth after reconnect', {timeout:8000}, async t=>{
  const server=createGateway(config)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const host='127.0.0.1:'+server.address().port
  t.after(()=>server.close())
  assert.equal((await fetch('http://'+host+'/ready')).status,503)
  const post = (headers,body=params) => fetch('http://'+host+'/voice',{
    method:'POST',headers,body:new URLSearchParams(body)
  })
  assert.equal((await post({})).status,403)
  const headers=signed('/voice',params)
  assert.equal((await post(headers,{...params,From:'Spoof'})).status,403)
  const res=await post(headers)
  assert.equal(res.status,200)
  const xml=await res.text()
  assert.match(xml,/ConversationRelay.*tokens-played/)
  assert.match(xml,/Language code="es-US".*Language code="vi-VN"/)
  assert.equal(await (await post(headers)).text(),xml)
  const path = xml.match(/wss:\/\/example.invalid(\/relay\/[a-f0-9]+)/)[1]
  const rejected=new WebSocket('ws://'+host+path)
  const [error] = await once(rejected,'error')
  assert.match(error.message,/403/)
  const setup={type:'setup',accountSid:params.AccountSid,callSid:params.CallSid,sessionId:'VX'+'2'.repeat(32)}
  for (const connectionType of ['initial','reconnect']) {
    const client = new WebSocket('ws://'+host+path,{headers:signed(path)})
    t.after(()=>client.terminate())
    await once(client,'open')
    const receive=async()=>JSON.parse((await once(client,'message'))[0].toString()).token
    const acceptLanguage=()=>new Promise(resolve=>client.once('message',message=>resolve(JSON.parse(message))))
    const restoredLanguage=connectionType==='reconnect' ? acceptLanguage() : null
    const receiveIntro=connectionType==='reconnect' ? new Promise(resolve=>{
      const listener=message=>{
        const {type,token}=JSON.parse(message)
        if(type==='text') { client.off('message',listener); resolve(token) }
      }
      client.on('message',listener)
    }) : receive()
    client.send(JSON.stringify({...setup,connectionType}))
    if(restoredLanguage) assert.equal((await restoredLanguage).ttsLanguage,'es-US')
    const introduction=await receiveIntro
    assert.match(introduction,/PIN/)
    if (connectionType==='reconnect') {
      for (const digit of config.DEMO_PIN) client.send(JSON.stringify({type:'dtmf',digit}))
      client.send(JSON.stringify({type:'info',name:'tokensPlayed',value:introduction}))
    }
    client.send(JSON.stringify({type:'prompt',voicePrompt:'status',last:true}))
    assert.match(await receive(),/PIN/)
    const keys=connectionType==='reconnect'
      ? '#'+introduction.match(/código de reconexión (\d \d \d \d)/)[1].replaceAll(' ','')+config.DEMO_PIN
      : config.DEMO_PIN
    for (const digit of keys) client.send(JSON.stringify({type:'dtmf',digit}))
    if(connectionType==='reconnect') {
      assert.match(await receive(),/pedido/)
      const switched=acceptLanguage()
      const welcome=new Promise(resolve=>{
        const listener=raw=>{
          const message=JSON.parse(raw)
          if(message.type==='text') { client.off('message',listener); resolve(message.token) }
        }
        client.on('message',listener)
      })
      client.send(JSON.stringify({type:'prompt',voicePrompt:'English',last:true}))
      assert.equal((await switched).ttsLanguage,'en-US')
      assert.match(await welcome,/order/)
    } else assert.match(await receive(),/order/)
    client.send(JSON.stringify({type:'prompt',voicePrompt:'status',last:true}))
    assert.match(await receive(),/no completed/)
    const messages=[]
    client.on('message',data=>messages.push(JSON.parse(data)))
    const translated=new Promise(resolve=>client.on('message',data=>{
      if(JSON.parse(data).type==='text')resolve()
    }))
    client.send(JSON.stringify({type:'prompt',voicePrompt:'Spanish',last:true}))
    await translated
    assert.deepEqual(messages[0],{type:'language',ttsLanguage:'es-US',transcriptionLanguage:'es-US'})
    assert.match(messages[1].token,/pedido/)
    if(connectionType==='initial') client.terminate()
    else client.close(1000)
    await once(client,'close')
  }
  server.stopCalls()
  assert.equal((await post(headers)).status,503)
})

test('read-only SDK practice requires signed SDK mode, an approved locale and safe assistant configuration',()=>{
  const assistant={voice:'Savannah',name:'Service',greeting:'Hello',fallback:'Try again',entries:[{question:'Hours?',answer:'Nine.'}]}
  const env={...config,VOICE_TRANSPORT:'cartesia',VOICE_CLIENT_IDENTITY:'local_test_12345'}
  assert.throws(()=>createGateway(config,fetch,()=>{},{},undefined,{assistant,locale:'vi-VN'}),/Invalid SDK/)
  assert.throws(()=>createGateway(env,fetch,()=>{},{},undefined,{assistant,locale:'unknown'}),/Invalid SDK/)
  assert.throws(()=>createGateway(env,fetch,()=>{},{},undefined,{assistant:{...assistant,voice:'unknown'},locale:'vi-VN'}),/invalid_configuration/)
})
