import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Engine} from '../src/engine.mjs'
import {Relay} from '../src/relay.mjs'
import {MediaCall} from '../src/media-call.mjs'

const streamSid='MZ'+'1'.repeat(32)
const speech=Buffer.alloc(160,0x90)
const silence=Buffer.alloc(160,0xff)
function setup(t){
  const engine=new Engine({path:':memory:',pin:'123456'})
  const packets=[], spoken=[], inputs=['Move West to noon','Keep West. Move East to one PM']
  const relay=new Relay(engine,async source=>source.includes('East')?
    {type:'propose',site:'East',hour:13,source}:{type:'propose',site:'West',hour:12,source})
  const call=new MediaCall(streamSid,relay,{
    async synthesize({text,onChunk}){spoken.push(text);onChunk(speech)},
    async transcribe(){return {text:inputs.shift()}}
  },frame=>packets.push(frame))
  t.after(()=>call.close())
  const send=frame=>call.receive({streamSid,...frame})
  const digits=async s=>{for(const digit of s)await send({event:'dtmf',dtmf:{digit}})}
  const talk=async()=>{
    for(let i=0;i<50;i++)await send({event:'media',media:{track:'inbound',payload:(i<12?speech:silence).toString('base64')}})
  }
  const approve=()=>spoken.at(-1).match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')
  return {send,call,engine,packets,spoken,talk,digits,approve}
}

test('Cartesia transport interrupts old audio and only the matching played mark permits approval',async t=>{
  const {call,send,engine,packets,spoken,talk,digits,approve}=setup(t)
  await call.greet()
  await digits('123456')
  await talk()
  assert.match(spoken.at(-1),/West.*noon/)
  const old=packets.at(-1).mark
  await talk()
  assert.match(spoken.at(-1),/East.*1 PM/)
  assert.ok(packets.some(p=>p.event==='clear'))
  const fresh=packets.at(-1).mark
  await send({event:'mark',mark:old})
  await send({event:'mark',mark:fresh})
  await digits(approve())
  assert.match(spoken.at(-1),/Verified.*East/)
  assert.deepEqual(engine.db.prepare('SELECT site,hour FROM orders ORDER BY site').all().map(Object.values),[['East',13],['West',10]])
  assert.equal(engine.db.prepare('SELECT count(*) n FROM receipts').get().n,1)
})
test('no recognition before authentication; reject wrong stream and missing playback',async t=>{
  const {send,engine,spoken,talk,digits,approve}=setup(t)
  await talk()
  assert.equal(spoken.length,0)
  await assert.rejects(send({streamSid:'other',event:'media'}))
  await digits('123456')
  await talk()
  await digits(approve())
  assert.equal(engine.db.prepare('SELECT count(*) n FROM receipts').get().n,0)
})

test('localized readbacks use reviewed stock voice IDs and stay on the same desk',async t=>{
  const {call,digits}=setup(t)
  const voices=[]
  call.lab.synthesize=async({voice,onChunk})=>{voices.push(voice);onChunk(speech)}
  await digits('123456')
  for(const lang of ['Spanish','Vietnamese']){
    call.lab.transcribe=async()=>({text:lang})
    for(let i=0;i<48;i++)await call.receive({event:'media',streamSid,
      media:{track:'inbound',payload:(i<12?speech:silence).toString('base64')}})
  }
  assert.equal(new Set(voices).size,3)
  assert.ok(voices.every(v=>typeof v==='string'&&v.length===36))
})
