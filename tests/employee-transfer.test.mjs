import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { createEmployeeTransfer, employeeTransferRoute, transferRouting } from '../src/employee-transfer.mjs'

const origin = 'https://yardline.invalid'
const outbound = '+12025550111'
const inbound = '+12025550112'
const otherInbound = '+12025550113'
const hangup = '<Response><Hangup/></Response>'
const callSid = () => 'CA' + randomBytes(16).toString('hex')
const nonceFrom = xml => employeeTransferRoute(xml.match(/\/voice\?transfer=[^<]+/)?.[0])?.nonce

function fixture() {
  const start = 1_000_000
  let now = start
  const sid = callSid()
  const transfer = createEmployeeTransfer({origin,allowedNumbers:[outbound],now:()=>now})
  const nonce = nonceFrom(transfer.continuation(sid))
  const offer = {sid,destination:outbound,callerId:inbound,deadline:start+180_000}
  return {sid,transfer,offer,nonce,advance:ms=>{now+=ms}}
}

test('only exact callback queries are interpreted and transfers are opt-in', () => {
  for (const path of [undefined, '/voice', '/voice?transfer=1234', '/voice?result=00000000000000000000000000000000&go=yes',
    '/voice?result=ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ', '/voice?transfer=00000000000000000000000000000000\n']) {
    assert.equal(employeeTransferRoute(path),null)
  }
  const disabled = createEmployeeTransfer({origin})
  assert.equal(disabled.continuation(callSid()),'<Hangup/>')
  assert.equal(disabled.redirect(callSid(),inbound,randomBytes(16).toString('hex')).xml,hangup)
  assert.throws(()=>createEmployeeTransfer({origin,allowedNumbers:[outbound+'"']}))
  assert.throws(()=>createEmployeeTransfer({origin,allowedNumbers:outbound}))
  assert.throws(()=>createEmployeeTransfer({origin:origin+'/dashboard',allowedNumbers:[outbound]}))
})

test('requires confirmation, the same assigned caller ID and the call-specific nonce', () => {
  const {transfer,sid,offer,nonce}=fixture()
  assert.equal(nonceFrom(transfer.continuation(sid)),nonce)
  assert.notEqual(nonceFrom(transfer.continuation(callSid())),nonce)
  assert.equal(transfer.redirect(sid,inbound,nonce).xml,hangup)
  assert.equal(transfer.confirm({...offer,destination:otherInbound}),false)
  assert.equal(transfer.confirm({...offer,callerId:outbound}),false)
  assert.equal(transfer.confirm({...offer,callerId:'anonymous'}),false)
  assert.equal(transfer.confirm(offer),true)
  assert.equal(transfer.confirm(offer),false)
  assert.equal(transfer.retain(sid),true)
  assert.equal(transfer.redirect(callSid(),inbound,nonce).xml,hangup)
  assert.equal(transfer.redirect(sid,otherInbound,nonce).xml,hangup)
  assert.equal(transfer.redirect(sid,inbound,randomBytes(16).toString('hex')).xml,hangup)
  const authorized=transfer.redirect(sid,inbound,nonce)
  assert.equal(authorized.released,false)
  assert.match(authorized.xml,/<Dial callerId="\+12025550112"/)
  assert.ok(authorized.xml.includes('action="'+origin+'/voice?result='+nonce+'"'))
  assert.ok(authorized.xml.includes('<Number>'+outbound+'</Number>'))
  assert.match(authorized.xml,/record="do-not-record" timeout="12" timeLimit="156"/)
  assert.equal(transfer.redirect(sid,inbound,nonce).xml,hangup)
  assert.equal(transfer.confirm(offer),false)
  assert.equal(transfer.retain(sid),true)
})

test('Dial status gives bounded fallback and cannot release another call', () => {
  for(const DialCallStatus of ['completed','no-answer','busy','failed','canceled']) {
    const {transfer,sid,offer,nonce}=fixture()
    const form={To:inbound,DialCallStatus}
    assert.equal(transfer.result(sid,form,nonce).released,false)
    transfer.confirm(offer)
    transfer.redirect(sid,inbound,nonce)
    assert.equal(transfer.result(sid,{...form,To:otherInbound},nonce).released,false)
    assert.equal(transfer.result(sid,{...form,DialCallStatus:'ringing'},nonce).released,false)
    assert.equal(transfer.result(sid,form,randomBytes(16).toString('hex')).released,false)
    const outcome = transfer.result(sid,form,nonce)
    assert.equal(outcome.outcome,DialCallStatus)
    assert.equal(outcome.released,true)
    if (DialCallStatus === 'completed') assert.equal(outcome.xml,hangup)
    else assert.match(outcome.xml,/<Say>No one is available/)
    assert.equal(transfer.result(sid,form,nonce).released,false)
    assert.equal(transfer.retain(sid),false)
  }
})

test('expiry consumes the transfer and Dial duration accounts for elapsed time', () => {
  const {sid,transfer,offer,nonce,advance}=fixture()
  advance(151_000)
  assert.equal(transfer.confirm(offer),true)
  advance(2_000)
  assert.match(transfer.redirect(sid,inbound,nonce).xml,/timeLimit="3"/)
  advance(25_000)
  assert.equal(transfer.result(sid,{To:inbound,DialCallStatus:'busy'},nonce).xml,hangup)
  transfer.forget(sid)
  assert.equal(transfer.redirect(sid,inbound,nonce).xml,hangup)

  const late=fixture()
  assert.equal(late.transfer.confirm(late.offer),true)
  late.advance(9_000)
  const expired=late.transfer.redirect(late.sid,inbound,late.nonce)
  assert.equal(expired.outcome,'expired')
  assert.equal(expired.released,true)
  assert.doesNotMatch(expired.xml,/<Dial\b/)

  const deadline=fixture()
  deadline.advance(155_000)
  assert.equal(deadline.transfer.confirm(deadline.offer),false)
})

test('scoped routing rejects a stale version, route mismatches, loops and duplicate selections', () => {
  const assistant={id:'pinned-assistant',revision:2}
  const routes=new Map([
    [inbound,{mode:'assistant',transfer:true,targets:[{assistant}]}],
    [otherInbound,{mode:'dispatch',transfer:false,targets:[]}]
  ])
  const row={number:inbound,assistantId:assistant.id,revision:2,destination:outbound,locale:'vi-VN'}
  const build=(...rows)=>transferRouting(outbound,JSON.stringify(rows),routes)
  const routing=build(row)
  assert.deepEqual(routing.destinations,[outbound])
  assert.deepEqual(routing.select(inbound,assistant),{destination:outbound,locale:'vi-VN'})
  assert.equal(routing.select(inbound,{...assistant,revision:1}),undefined)
  assert.equal(routing.select(inbound),undefined)
  assert.equal(routing.select(otherInbound,assistant),undefined)
  for(const bad of [
    {...row,number:otherInbound},{...row,destination:otherInbound},{...row,revision:1},
    {...row,assistantId:undefined,revision:undefined},{...row,locale:'fr-FR'}
  ])assert.throws(()=>build(bad),/Invalid employee transfer routing/)
  assert.throws(()=>build(row,row),/Invalid employee transfer routing/)
  const client={number:inbound,assistantId:assistant.id,revision:2,client:'private_staff',locale:'es-US'}
  assert.throws(()=>build(client),/Invalid employee transfer routing/)
  assert.throws(()=>transferRouting(undefined,JSON.stringify([{...client,destination:outbound}]),routes,['private_staff']),
    /Invalid employee transfer routing/)
  assert.throws(()=>createEmployeeTransfer({origin,allowedClients:['staff</Identity>']}))
})

test('an unanswered transfer or disconnect uses the language and the status of the confirmed leg', () => {
  for(const [DialCallStatus,DialBridged,expected] of [
    ['no-answer',undefined,/chưa bắt máy/],['busy',undefined,/đang bận/],['canceled',undefined,/bị ngắt/],
    ['completed','false',/Chưa kết nối được/]
  ]){
    const {sid,transfer,offer,nonce}=fixture()
    assert.equal(transfer.confirm({...offer,locale:'vi-VN'}),true)
    transfer.redirect(sid,inbound,nonce)
    const {xml}=transfer.result(sid,{To:inbound,DialCallStatus,DialBridged},nonce)
    assert.match(xml,/language="vi-VN" voice="Google.vi-VN-Standard-A"/)
    assert.match(xml,expected)
    assert.match(xml,/<Hangup\/>/)
  }
})
