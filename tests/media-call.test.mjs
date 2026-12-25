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
  const packets=[], spoken=[], metrics=[], inputs=['Move West to noon','Keep West. Move East to one PM']
  const relay=new Relay(engine,async source=>source.includes('East')?
    {type:'propose',site:'East',hour:13,source}:{type:'propose',site:'West',hour:12,source})
  const call=new MediaCall(streamSid,relay,{
    async synthesize({text,onChunk}){spoken.push(text);onChunk(speech)},
    async transcribe(){return {text:inputs.shift()}}
  },frame=>packets.push(frame),event=>metrics.push(event))
  t.after(()=>call.close())
  const send=frame=>call.receive({streamSid,...frame})
  const digits=async s=>{for(const digit of s)await send({event:'dtmf',dtmf:{digit}})}
  const talk=async()=>{
    for(let i=0;i<50;i++)await send({event:'media',media:{track:'inbound',payload:(i<12?speech:silence).toString('base64')}})
  }
  const approve=()=>spoken.at(-1).match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')
  return {send,call,engine,packets,spoken,talk,digits,approve,metrics}
}

test('Cartesia transport interrupts old audio and only the matching played mark permits approval',async t=>{
  const {call,send,engine,packets,spoken,talk,digits,approve,metrics}=setup(t)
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
  const turns=metrics.filter(entry=>entry.stage==='voice_turn')
  assert.equal(turns.length,2)
  assert.ok(turns.every(m=>m.lastVoicedToEnqueueMs>=0 && m.ttsFirstMs>=0))
  assert.ok(!JSON.stringify(metrics).match(/Move|East|West|123456|MZ/))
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

test('audio starts streaming while the caller speaks and earlier STT cannot supersede a correction',async t=>{
  const {digits,call,send,spoken,engine}=setup(t)
  const active=[]
  const first=Promise.withResolvers()
  call.lab.transcribeStream=async({frames,signal})=>{
    const n=active.push(signal)
    for await(const bytes of frames) assert.ok(bytes.length)
    if(n===1)await first.promise
    return {text:n===1?'Move West to noon':'Keep West. Move East to one PM'}
  }
  await digits('123456')
  const frame=audio=>send({event:'media',media:{track:'inbound',payload:audio.toString('base64')}})
  await frame(speech)
  assert.equal(active.length,1)
  for(let i=0;i<29;i++)await frame(silence)
  const pending=frame(silence)
  await frame(speech)
  assert.ok(active[0].aborted)
  first.resolve()
  await pending
  for(let i=0;i<30;i++)await frame(silence)
  assert.equal(active.length,2)
  assert.match(spoken.at(-1),/East.*1 PM/)
  assert.equal(engine.db.prepare('SELECT count(*) n FROM challenges').get().n,1)
})

test('a long-pause turn tolerates a gap, and the keypad can take over even with continuous noise',async t=>{
  const {digits,call,send,spoken,engine}=setup(t)
  const streams=[]
  call.lab.transcribeStream=async({frames,signal})=>{
    streams.push(signal)
    for await(const data of frames)assert.ok(data.length>0)
    return {text:'Move West to noon'}
  }
  await digits('123456#3')
  const feed=bytes=>send({event:'media',media:{track:'inbound',payload:bytes.toString('base64')}})
  await feed(speech)
  for(let i=0;i<55;i++)await feed(silence)
  assert.equal(engine.db.prepare('SELECT count(*) n FROM challenges').get().n,0)
  await feed(speech)
  for(let i=0;i<75;i++)await feed(silence)
  assert.match(spoken.at(-1),/Move West/)
  await feed(speech)
  await digits('#')
  assert.ok(streams.at(-1).aborted)
  for(let i=0;i<65;i++)await feed(speech)
  assert.equal(streams.length,2)
  await digits('22')
  assert.match(spoken.at(-1),/Move East.*1 PM/)
  assert.equal(engine.db.prepare('SELECT count(*) n FROM receipts').get().n,0)
})

test('retain a bounded quiet consonant lead-in without retaining audio from before login or across keypad input',async t=>{
  const {call,digits,send}=setup(t)
  const captured=[]
  call.lab.transcribeStream=async({frames})=>{
    for await(const frame of frames)captured.push(frame)
    return {text:'Move West to noon'}
  }
  const frame=byte=>send({event:'media',media:{track:'inbound',payload:Buffer.alloc(160,byte).toString('base64')}})
  await frame(0xd5)
  await digits('123456')
  await frame(0xe0)
  await digits('#0')
  for(let i=0;i<18;i++)await frame(0xf0)
  await frame(0xd8)
  await frame(0x90)
  for(let i=0;i<30;i++)await frame(0xff)
  const input=Buffer.concat(captured)
  assert.ok(input.indexOf(0x90)<=1920)
  assert.ok(input.indexOf(0x90)>=160)
  assert.equal(input[input.indexOf(0x90)-1],0xd8)
  assert.ok(!input.includes(0xd5)&&!input.includes(0xe0))
})

test('continuous stationary noise can end a phrase but immediately cancels a pending approval',async t=>{
  const {digits,call,send,engine,packets,approve}=setup(t)
  const {condition}=await import('../benchmarks/use-cases/endpoints.mjs')
  const input=condition(Buffer.alloc(8000,0xa0),'noise-10dB',24)
  const emit=bytes=>send({event:'media',media:{track:'inbound',payload:bytes.toString('base64')}})
  await digits('123456')
  for(let i=0;i<16000;i+=160)await emit(input.subarray(i,i+160))
  assert.equal(engine.db.prepare('SELECT count(*) n FROM challenges').get().n,0)
  for(let i=16000;i<28800;i+=160)await emit(input.subarray(i,i+160))
  assert.equal(call.relay.awaitingApproval,true)
  const old=approve()
  await send(packets.at(-1))
  await emit(input.subarray(28800,28960))
  assert.equal(call.relay.awaitingApproval,false)
  await digits(old)
  assert.equal(engine.db.prepare('SELECT count(*) n FROM receipts').get().n,0)
})

test('a failed recognizer cancels prior permission and leaves a verified keypad path without retry',async t=>{
  const {digits,call,send,engine,packets,approve,spoken,talk}=setup(t)
  await digits('123456')
  await talk()
  const previous=approve()
  await send(packets.at(-1))
  let attempts=0
  call.lab.transcribeStream=async({frames})=>{
    attempts++
    for await(const frame of frames)assert.ok(frame.length)
    throw Error('private detail')
  }
  await talk()
  assert.equal(call.relay.awaitingApproval,false)
  assert.match(spoken.at(-1),/speech.*pound/i)
  assert.doesNotMatch(spoken.at(-1),/private detail/)
  await digits(previous)
  await talk()
  assert.equal(attempts,1)
  assert.equal(engine.db.prepare('SELECT count(*) n FROM receipts').get().n,0)
  await digits('#22')
  const code=approve()
  assert.notEqual(code,previous)
  await send(packets.at(-1))
  await digits(code)
  assert.equal(engine.db.prepare('SELECT site FROM receipts').get().site,'East')
})

test('early stream failure allows no voice replay, even if speech immediately interrupts a keypad proposal',async t=>{
  const {digits,call,send,engine,packets,approve,talk,spoken}=setup(t)
  await digits('123456')
  let attempts=0
  call.lab.transcribeStream=async({frames})=>{attempts++;frames.destroy();throw Error('unavailable')}
  await talk()
  assert.match(spoken.at(-1),/speech.*pound/i)
  await digits('#11')
  const old=approve()
  await send(packets.at(-1))
  await talk()
  await digits(old)
  assert.equal(attempts,1)
  assert.equal(call.relay.awaitingApproval,false)
  assert.equal(engine.db.prepare('SELECT count(*) n FROM receipts').get().n,0)
})

test('a failed synthesis clears pending approval synchronously, before socket shutdown',async t=>{
  const {digits,call,engine,talk}=setup(t)
  await digits('123456')
  call.lab.synthesize=async()=>{throw Error('fixture offline')}
  await assert.rejects(talk(),/playback unavailable/i)
  assert.equal(call.relay.awaitingApproval,false)
  assert.equal(engine.db.prepare('SELECT count(*) n FROM receipts').get().n,0)
})

test('speech interrupts a committed or recovered receipt in keypad fallback without restarting recognition',async t=>{
  const {digits,call,send,engine,packets,approve,talk,spoken}=setup(t)
  let attempts=0
  call.lab.transcribe=async()=>{attempts++;throw Error('offline fixture')}
  await digits('123456')
  await talk()
  await digits('#22')
  await send(packets.at(-1))
  await digits(approve())
  assert.match(spoken.at(-1),/Verified.*East/)
  const pending=()=>engine.db.prepare('SELECT revision FROM voice_recovery').get()?.revision
  const interrupt=async()=>{
    const mark=packets.at(-1)
    assert.equal(mark.event,'mark')
    const n=packets.length
    await send({event:'media',media:{payload:speech.toString('base64'),track:'inbound'}})
    assert.equal(packets[n].event,'clear')
    await send(mark)
    assert.equal(pending(),1)
  }
  await interrupt()
  assert.equal(call.relay.authenticated,false)
  assert.match(spoken.at(-1),/PIN/)
  await digits('123456*1#')
  assert.match(spoken.at(-1),/Receipt for reference .*East/)
  await interrupt()
  await digits('*1#')
  await send(packets.at(-1))
  assert.equal(pending(),undefined)
  assert.equal(attempts,1)
  assert.equal(engine.db.prepare('SELECT count(*) n FROM receipts').get().n,1)
})

test('overlong speech never authorizes its tail and the next complete turn is usable',async t=>{
  const {send,spoken,engine,digits,metrics,talk}=setup(t)
  await digits('123456')
  const frame=chunk=>send({event:'media',media:{track:'inbound',payload:chunk.toString('base64')}})
  for(let i=0;i<670;i++)await frame(speech)
  assert.equal(metrics.filter(m=>m.stage==='input_too_long').length,1)
  await digits('1234')
  assert.equal(spoken.length,1)
  for(let i=0;i<30;i++)await frame(silence)
  assert.match(spoken.at(-1),/shorter/)
  assert.equal(engine.db.prepare('SELECT COUNT(*) n FROM receipts').get().n,0)
  await talk()
  assert.match(spoken.at(-1),/West.*noon/)
})

test('suspected rumble revokes old authority immediately without clearing playback',async t=>{
  const {encode}=await import('../harness/handset/codec.mjs')
  const {digits,talk,packets,send,engine,call,approve}=setup(t)
  await digits('123456')
  await talk()
  const old=approve()
  const marker=packets.at(-1)
  const length=packets.length
  assert.equal(call.relay.awaitingApproval,true)
  const noise=Buffer.from(Array.from({length:160},(_,i)=>encode(1400*Math.sin(i*2*Math.PI*57/8000))))
  await send({event:'media',media:{track:'inbound',payload:noise.toString('base64')}})
  assert.equal(call.relay.awaitingApproval,false)
  assert.equal(packets.length,length)
  await send(marker)
  await digits(old)
  assert.equal(engine.db.prepare('SELECT count(*) n FROM receipts').get().n,0)
})
