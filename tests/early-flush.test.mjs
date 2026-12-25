import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {PassThrough} from 'node:stream'
import {WebSocketServer} from 'ws'
import {createCartesiaLab} from '../src/cartesia.mjs'

for(const resume of [false,true])test('early flush '+(resume?'retains a resumed correction':'waits for the caller boundary'),{timeout:3000},async t=>{
  const server=new WebSocketServer({host:'127.0.0.1',port:0})
  await once(server,'listening')
  t.after(()=>{for(const socket of server.clients)socket.terminate();server.close()})
  let count=0,bytes=0
  const ack=Promise.withResolvers()
  server.on('connection',socket=>socket.on('message',(chunk,binary)=>{
    if(binary){bytes+=chunk.length;return}
    count++
    socket.send(JSON.stringify({type:'transcript',text:count===1?'Move West to noon.':'Actually, East.',is_final:true}))
    socket.send(JSON.stringify({type:'flush_done'}))
  }))
  const lab=createCartesiaLab({apiKey:'fixture',sttUrl:'ws://127.0.0.1:'+server.address().port})
  const frames=new PassThrough()
  const checkpoint={afterBytes:160,onFlushed:ack.resolve}
  let settled=false
  const result=lab.transcribeStream({frames,checkpoint}).finally(()=>{settled=true})
  frames.write(Buffer.alloc(160,0x90))
  assert.equal(await Promise.race([ack.promise,new Promise(resolve=>setTimeout(()=>resolve('timeout'),900).unref())]),'Move West to noon.')
  assert.equal(settled,false)
  if(resume)frames.write(Buffer.alloc(160,0x90))
  frames.end()
  assert.equal((await result).text,resume?'Move West to noon. Actually, East.':'Move West to noon.')
  assert.equal(count,resume?2:1)
  assert.equal(bytes,resume?320:160)
})
