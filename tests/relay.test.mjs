import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Engine } from '../src/engine.mjs'
import { Relay } from '../src/relay.mjs'

const pin='719264'
const final = voicePrompt => ({type:'prompt',last:true,voicePrompt})
const played = value => ({type:'info',name:'tokensPlayed',value})
const digits = async (r,number) => {
  let message
  for (const digit of number) message = await r.receive({type:'dtmf',digit})
  return message
}
function call(t, compiler) {
  const e = new Engine({path:':memory:',pin})
  t.after(()=>e.close())
  const r = new Relay(e,compiler ?? (async text => text==='status' ? {type:'status'} :
    {type:'propose',site:'East',hour:13,source:text}))
  return {r,count:()=>e.db.prepare('SELECT count(*) n FROM receipts').get().n}
}
const code = message => message.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')

test('requires PIN, complete readback evidence, then current DTMF challenge',async t=>{
  const {r,count} = call(t)
  assert.match(await r.receive(final('Status')),/PIN/)
  assert.match(await digits(r,pin),/order/)
  const first = await r.receive(final('Move East to one PM'))
  assert.match(first,/East.*11 AM.*1 PM/)
  await r.receive(played(first.slice(0,17)))
  await digits(r,code(first))
  assert.equal(count(),0)
  const next = await r.receive(final('Move East to one PM'))
  await r.receive(played(first))
  await r.receive(played(next.slice(0,13)))
  await r.receive(played(next.slice(13)))
  const receipt=await digits(r,code(next))
  assert.match(receipt,/Verified.*East/)
  await r.receive(played(receipt))
  assert.equal(count(),1)
  await digits(r,code(next))
  assert.equal(count(),1)
  assert.match(await r.receive(final('status')),/Latest receipt/)
  const ref = next.match(/Reference (\d+)/)[1]
  const exact=await digits(r,'*'+ref+'#')
  assert.match(exact,/Receipt for reference .*East/)
  await r.receive(played(exact))
  assert.match(await digits(r,'*9999#'),/No verified receipt for that reference/)
})

test('partial speech, error or interruption invalidates mixed digits and old playback',async t=>{
  const {r,count} = call(t)
  await digits(r,pin)
  for (const event of [{type:'interrupt'},{type:'prompt',last:false},{type:'error'}]) {
    const msg = await r.receive(final('Move East to one PM'))
    await r.receive(played(msg))
    await digits(r,code(msg).slice(0,2))
    await r.receive(event)
    await r.receive(played(msg))
    await digits(r,code(msg).slice(2))
    assert.equal(count(),0)
  }
})

test('superseded inference and injected model confirmation do not cross the event boundary',async t=>{
  let resolve
  const {r,count} = call(t, text => text==='old' ? new Promise(done=>{resolve=done}) : {type:'confirm',code:'0000'})
  await digits(r,pin)
  const old = r.receive(final('old'))
  assert.match(await r.receive(final('confirm')),/one order/i)
  resolve({type:'propose',site:'West',hour:12,source:'old'})
  assert.equal(await old,'')
  assert.equal(count(),0)
})

test('three incorrect PINs end this call and prevent disclosure',async t=>{
  const {r,count} = call(t)
  for (let i=0;i<3;i++) await digits(r,'000000')
  assert.equal(r.ended,true)
  assert.equal(await digits(r,pin),'')
  assert.equal(count(),0)
})

test('a lost response directs the caller to the precise reference',async t=>{
  const {r,count}=call(t)
  await digits(r,pin)
  const next=await r.receive(final('Move East to one PM'))
  await r.receive(played(next))
  const step=r.engine.step.bind(r.engine)
  r.engine.step=event=>step({...event,fault:'lostAck'})
  assert.match(await digits(r,code(next)),/PIN.*star.*reference.*pound/)
  assert.equal(count(),1)
  const ref = next.match(/Reference (\d+)/)[1]
  assert.equal(r.authenticated,false)
  assert.match(await digits(r,'*'+ref+'#'),/PIN/)
  assert.match(await digits(r,pin),/star.*reference.*pound/)
  assert.match(await r.receive(final('status')),/star.*reference.*pound/)
  assert.match(await digits(r,'#'),/star.*reference.*pound/)
  const recovery=await digits(r,'*'+ref+'#')
  assert.match(recovery,/Receipt for reference .*East/)
  await r.receive(played(recovery))
  assert.match(await r.receive(final('status')),/Latest receipt/)
})
