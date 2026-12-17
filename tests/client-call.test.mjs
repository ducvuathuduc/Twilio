import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomInt} from 'node:crypto'
import {once} from 'node:events'
import twilio from 'twilio'
import WebSocket from 'ws'
import {createGateway} from '../src/server.mjs'
const config=()=>{
  const random=()=>randomBytes(16).toString('hex')
  return {TWILIO_ACCOUNT_SID:'AC'+random(),TWILIO_AUTH_TOKEN:random(),DEMO_PIN:String(randomInt(100000,1000000)),
    VOICE_CLIENT_IDENTITY:'test_'+random(),VOICE_TRANSPORT:'cartesia',LEDGER_PATH:':memory:',PUBLIC_ORIGIN:'https://example.invalid'}
}
test('Voice SDK listener is mutually exclusive with the inbound phone trial and relay mode',()=>{
  const c=config()
  for(const override of [{VOICE_TRANSPORT:'relay'},{VOICE_CLIENT_IDENTITY:'bad'},{STAGING_CALL_LIMIT:'4'}])
    assert.throws(()=>createGateway({...c,...override},fetch,()=>{},{}),/client/i)
})

test('a one-call SDK listener requires the signed client identity and has no phone dialing path',async t=>{
  const c=config()
  const service=createGateway(c,fetch,()=>{},{async synthesize({onChunk}){onChunk(Buffer.alloc(160,255))}})
  service.listen(0,'127.0.0.1')
  await once(service,'listening')
  t.after(async()=>{service.stopCalls();service.close();await once(service,'close')})
  const authority='127.0.0.1:'+service.address().port
  const sign=(path,params={})=>({'X-Twilio-Signature':twilio.getExpectedTwilioSignature(c.TWILIO_AUTH_TOKEN,c.PUBLIC_ORIGIN+path,params)})
  const post=async (override={},path='/sdk/voice',signed=true)=>{
    const params={AccountSid:c.TWILIO_ACCOUNT_SID,From:'client:'+c.VOICE_CLIENT_IDENTITY,
      CallSid:'CA'+randomBytes(16).toString('hex'),Direction:'inbound',...override}
    const response=await fetch('http://'+authority+path,{method:'POST',headers:signed?sign(path,params):{},body:new URLSearchParams(params)})
    return {status:response.status,xml:await response.text(),sid:params.CallSid}
  }
  assert.equal((await post({},'/voice')).status,404)
  assert.equal((await post({},'/sdk/voice',false)).status,403)
  assert.equal((await post({From:'client:other'})).status,403)
  assert.equal((await post({To:'+1202555'+'0184'})).status,403)
  const answer=await post()
  assert.equal(answer.status,200)
  assert.doesNotMatch(answer.xml,/Dial|Number|Record/)
  const route=answer.xml.match(/wss:\/\/example.invalid(\/sdk\/relay\/[0-9a-f]{40})/)[1]
  assert.equal((await post({CallSid:answer.sid})).xml,answer.xml)
  assert.match((await post()).xml,/<Reject/)
  const ws=new WebSocket('ws://'+authority+route,{headers:sign(route)})
  await once(ws,'open')
  const streamSid='MZ'+randomBytes(16).toString('hex')
  const hello=once(ws,'message')
  ws.send(JSON.stringify({event:'start',sequenceNumber:'1',streamSid,start:{streamSid,accountSid:c.TWILIO_ACCOUNT_SID,callSid:answer.sid,
    mediaFormat:{encoding:'audio/x-mulaw',sampleRate:8000,channels:1}}}))
  assert.equal(JSON.parse((await hello)[0]).event,'media')
  ws.close()
  await once(ws,'close')
  assert.match((await post()).xml,/<Reject/)
})
