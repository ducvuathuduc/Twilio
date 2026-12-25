import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocketServer } from 'ws'
import { createCartesiaLab } from '../src/cartesia.mjs'

async function setup(t,onMessage) {
  const server = new WebSocketServer({port:0,host:'127.0.0.1'})
  await once(server,'listening')
  let connections = 0
  server.on('connection', socket => {
    const current = ++connections
    socket.on('message', raw => onMessage(socket,JSON.parse(raw),current))
  })
  t.after(async () => {
    for(const client of server.clients) client.terminate()
    await new Promise(resolve=>server.close(resolve))
  })
  return {lab:createCartesiaLab({apiKey:'fixture',ttsUrl:'ws://127.0.0.1:'+server.address().port+'/tts'}),
    count:()=>connections}
}

const send = (socket,context_id,data='gA==') =>
  socket.send(JSON.stringify({type:'chunk',context_id,data,done:true}))

test('voice preconnect overlaps input, sends no synthesis and retires on release', async t => {
  const {lab,count}=await setup(t,(socket,event)=>send(socket,event.context_id))
  const line=lab.openVoice()
  t.after(()=>line.release())
  assert.equal(line.preconnect(),true)
  assert.equal(line.preconnect(),false)
  assert.equal(lab.usage().attempts,0)
  const first=await line.synthesize({text:'One question.'})
  assert.equal(count(),1)
  assert.equal(lab.usage().attempts,1)
  assert.equal(line.preconnect(),false)
  assert.ok(first.audio.length)
  line.release()
  assert.equal(line.preconnect(),false)
})

test('successive replies reuse the wire only within the same call and never reuse a context', async t => {
  let previous
  const {lab,count} = await setup(t,(socket,event) => {
    if (previous) {
      assert.notEqual(event.context_id, previous)
      send(socket,previous,'AQ==')
    }
    send(socket,event.context_id)
    previous = event.context_id
  })
  const first = lab.openVoice()
  for(let i=0;i<15;i++){
    const sample = await first.synthesize({text:'Next.'})
    assert.deepEqual([...sample.audio],[128])
    assert.equal(sample.timing.reused,i>0)
  }
  first.release()
  assert.equal(count(),1)
  const second = lab.openVoice()
  const sample = await second.synthesize({text:'New call.'})
  second.release()
  assert.equal(sample.timing.reused,false)
  assert.equal(count(),2)
  assert.equal(lab.usage().attempts,16)
  await assert.rejects(first.synthesize({text:'Stale call.'}),/closed/)
  assert.equal(lab.usage().attempts,16)
})

test('a cancelled generation discards the connection and cannot produce late playback',async t=>{
  let canceled = 0, chunks = 0
  const {lab,count}=await setup(t,(socket,event,connection) => {
    if(event.cancel){ canceled++; return }
    if(connection===1) {
      socket.send(JSON.stringify({type:'chunk',context_id:event.context_id,data:'AA=='}))
      send(socket,event.context_id)
    } else send(socket,event.context_id)
  })
  const line = lab.openVoice()
  const stop = new AbortController()
  await assert.rejects(line.synthesize({text:'West.',signal:stop.signal,onChunk(){chunks++;stop.abort()}}),/canceled/)
  await line.synthesize({text:'East.'})
  line.release()
  assert.equal(chunks,1)
  assert.equal(canceled,1)
  assert.equal(count(),2)
})

test('a provider error consumes only one request, retires the socket and is never retried automatically',async t=>{
  let turn=0
  const {lab,count} = await setup(t,(socket,event) => {
    if (++turn===2) socket.send(JSON.stringify({type:'error',context_id:event.context_id,status_code:500}))
    else send(socket,event.context_id)
  })
  const line=lab.openVoice()
  await line.synthesize({text:'West.'})
  await assert.rejects(line.synthesize({text:'East.'}), /provider error/)
  assert.equal(lab.usage().attempts,2)
  assert.equal(count(),1)
  await line.synthesize({text:'New response.'})
  line.release()
  assert.equal(count(),2)
})
