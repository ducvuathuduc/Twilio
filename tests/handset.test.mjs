import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomInt,randomUUID} from 'node:crypto'
import {once,on} from 'node:events'
import {WebSocket} from 'ws'
import {DatabaseSync} from 'node:sqlite'
import {createHandset} from '../harness/handset/server.mjs'
import {encode,decode} from '../harness/handset/codec.mjs'
import {englishVoices} from '../src/voice-catalog.mjs'

test('G.711 voice codec preserves sign, level and digital silence',()=>{
  assert.equal(encode(0),255)
  assert.equal(decode(0xff),0)
  assert.equal(encode(32124),128)
  for(const input of [-32767,-2300,-150,0,150,2300,32767]){
    assert.ok(Math.abs(decode(encode(input))-input)<=Math.max(5,Math.abs(input)*0.04))
  }
})

async function fixture(t) {
  const path='file:'+randomUUID()+'?mode=memory&cache=shared'
  const reader=new DatabaseSync(path,{readOnly:false})
  const pin=String(randomInt(100000,1000000))
  const speech=[],voices=[],commands=['Move West to noon','Keep West. Move East to one PM']
  const server=createHandset({pin,path,lab:{
    async synthesize({text,voice,onChunk}){voices.push(voice);speech.push(text);onChunk(Buffer.alloc(160,0x80))},
    async transcribeStream({frames}){
      let n=0
      for await(const frame of frames)n+=frame.length
      assert.ok(n>160)
      return {text:commands.shift()}
    }
  },interpret:async text=>text.startsWith('Move West')?{type:'propose',site:'West',hour:12,source:text}
    :{type:'propose',site:'East',hour:13,source:text}})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const host='127.0.0.1:'+server.address().port
  const origin='http://'+host
  const url='ws://'+host+'/call'
  t.after(async()=>{
    server.shutdown()
    await once(server,'close')
    reader.close()
  })
  async function connect(suffix=''){
    const ws=new WebSocket(url+suffix,{origin})
    const frames=on(ws,'message',{signal:AbortSignal.timeout(4000)})
    await once(ws,'open')
    const until=async type=>{
      for(;;){
        const {value:[raw]}=await frames.next()
        const frame=JSON.parse(raw)
        if(frame.event===type)return frame
      }
    }
    const send=frame=>ws.send(JSON.stringify(frame))
    const keys=digits=>{for(const digit of digits)send({event:'dtmf',digit})}
    const talk=()=>{
      for(let i=0;i<42;i++)ws.send(Buffer.alloc(160,i<10?0x90:255))
    }
    const played=frame=>send({event:'mark',mark:frame.mark})
    const end=async()=>{const done=once(ws,'close');ws.close();await done}
    return {ws,until,send,keys,talk,played,end}
  }
  return {reader,pin,connect,origin,url,speech,server,voices}
}

test('only approved voice choices reach synthesis and the choice expires with its call',async t=>{
  const {origin,url,connect,voices,pin}=await fixture(t)
  for (const suffix of ['?voice=not-approved','?voice=Jo&voice=Jameson','?voice=Jo&language=vi']) {
    const ws=new WebSocket(url+suffix,{origin})
    assert.match((await once(ws,'error'))[0].message,/403/)
  }
  for (const [suffix,voice] of [['?voice=Jameson','Jameson'],['?voice=Jo','Jo'],['','Savannah']]) {
    const session=await connect(suffix)
    const before=voices.length
    session.keys(pin)
    await session.until('mark')
    assert.equal(voices.length,before+1)
    assert.equal(voices.at(-1),englishVoices[voice])
    await session.end()
  }
})

test('loopback rehearsal blocks cross-origin upgrades, concurrent calls and provider spend before PIN',async t=>{
  const {url,origin,connect,speech}=await fixture(t)
  assert.equal((await fetch(origin+'/')).status,200)
  assert.equal((await fetch(origin+'/api/orders')).status,404)
  const bad=new WebSocket(url,{origin:'https://example.invalid'})
  assert.match((await once(bad,'error'))[0].message,/403/)
  const call=await connect()
  const other=new WebSocket(url,{origin})
  assert.match((await once(other,'error'))[0].message,/409/)
  const closed=once(call.ws,'close')
  call.keys('000000'.repeat(3))
  await closed
  assert.deepEqual(speech,[])
})

test('an authenticated caller can interrupt West, approve East and recover from a fresh session',async t=>{
  const {pin,connect,speech,reader}=await fixture(t)
  const a=await connect()
  a.keys(pin)
  const desk=await a.until('desk')
  assert.equal(desk.orders.length,2)
  await a.until('mark')
  a.talk()
  const old=await a.until('mark')
  assert.match(speech.at(-1),/Move West/)
  a.talk()
  await a.until('clear')
  const fresh=await a.until('mark')
  const code=speech.at(-1).match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')
  a.played(old)
  a.played(fresh)
  a.keys(code)
  const receipt=await a.until('receipt')
  assert.equal(receipt.revision,2)
  assert.equal(receipt.site,'East')
  await a.end()
  const b=await connect()
  b.keys(pin)
  await b.until('desk')
  await b.until('mark')
  b.keys('*2#')
  const recovered=await b.until('receipt')
  assert.deepEqual(recovered,receipt)
  assert.equal(reader.prepare('SELECT count(*) n FROM receipts').get().n,1)
  assert.deepEqual(reader.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(Object.values),
    [['East',13,2],['West',10,1]])
  await b.end()
})
