import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { WebSocketServer } from 'ws'
import { PassThrough } from 'node:stream'
import { createCartesiaLab } from '../src/cartesia.mjs'

test('a task may lower the local credit ceiling but never raise it',async()=>{
  assert.throws(()=>createCartesiaLab({apiKey:'fixture',creditLimit:10001}),/credit limit/)
  const lab=createCartesiaLab({apiKey:'fixture',creditLimit:3})
  await assert.rejects(lab.synthesize({text:'four'}),/budget exhausted/)
  assert.deepEqual(lab.usage(),{attempts:0,reservedCredits:0,creditLimit:3})
})

async function fixture(t, handler) {
  const server = new WebSocketServer({ port: 0 })
  await once(server, 'listening')
  t.after(() => {
    for (const socket of server.clients) socket.terminate()
    return new Promise(resolve => server.close(resolve))
  })
  server.on('connection', handler)
  const url = 'ws://127.0.0.1:' + server.address().port
  return createCartesiaLab({ apiKey: 'fixture-only', ttsUrl: url + '/tts', sttUrl: url + '/stt' })
}

test('TTS pins the wire format and returns only chunks for its own context', async t => {
  const lab = await fixture(t, (socket, request) => {
    assert.equal(request.headers['x-api-key'], 'fixture-only')
    assert.match(request.url, /cartesia_version=2026-08-14/)
    socket.on('message', message => {
      const frame = JSON.parse(message)
      assert.equal(frame.model_id, 'sonic-3.6-2026-08-27')
      assert.equal(frame.language, 'es')
      assert.equal(frame.continue, false)
      assert.deepEqual(frame.output_format, { container: 'raw', encoding: 'pcm_mulaw', sample_rate: 8000 })
      socket.send(JSON.stringify({ type: 'chunk', context_id: 'other', data: 'AA==' }))
      socket.send(JSON.stringify({ type: 'chunk', context_id: frame.context_id, data: 'gP8=' }))
      socket.send(JSON.stringify({ type: 'done', context_id: frame.context_id, done: true }))
    })
  })
  const result = await lab.synthesize({ text: 'Reprograma la entrega.', language: 'es' })
  assert.deepEqual([...result.audio], [128, 255])
  assert.ok(result.timing.firstDecodableMs >= result.timing.firstChunkMs)
  assert.equal(lab.usage().reservedCredits, 22)
})

test('aborted TTS sends one cancel and disregards late provider chunks', async t => {
  const controller = new AbortController()
  let canceled
  const cancelSeen = new Promise(resolve => { canceled = resolve })
  const lab = await fixture(t, socket => {
    socket.on('message', message => {
      const frame = JSON.parse(message)
      if (frame.cancel) {
        canceled(frame)
        socket.send(JSON.stringify({ type: 'chunk', context_id: frame.context_id, data: 'AA==' }))
        return
      }
      socket.send(JSON.stringify({ type: 'chunk', context_id: frame.context_id, data: 'gA==' }))
    })
  })
  let chunks = 0
  await assert.rejects(lab.synthesize({
    text: 'Move East.', signal: controller.signal,
    onChunk() { chunks++; controller.abort() }
  }), error => error.code === 'CARTESIA_CANCELED' && error.timing.cancelQueuedMs >= error.timing.cancelRequestedMs)
  assert.equal((await cancelSeen).cancel, true)
  assert.equal(chunks, 1)
})

test('Sonic can slow a readback using only reviewed local speech settings',async t=>{
  let actual
  const lab=await fixture(t,socket=>socket.on('message',raw=>{
    const frame=JSON.parse(raw)
    actual=frame.generation_config
    socket.send(JSON.stringify({type:'chunk',context_id:frame.context_id,data:'gA==',done:true}))
  }))
  await lab.synthesize({text:'One PM.',speed:0.82})
  assert.deepEqual(actual,{speed:0.82})
  await assert.rejects(lab.synthesize({text:'Invalid.',speed:3}),/speed/)
  assert.equal(lab.usage().attempts,1)
})

test('STT sends raw binary and finalizes, collecting finals until flush_done', async t => {
  const lab = await fixture(t, (socket, request) => {
    const query = new URL(request.url, 'http://loopback').searchParams
    assert.equal(query.get('model'), 'ink-whisper-2025-06-04')
    assert.equal(query.get('language'), 'vi')
    assert.equal(query.get('sample_rate'), '8000')
    assert.equal(query.get('encoding'), 'pcm_mulaw')
    let bytes = 0
    socket.on('message', (message, binary) => {
      if (binary) { bytes += message.length; return }
      assert.equal(message.toString(), 'finalize')
      assert.equal(bytes, 480)
      socket.send(JSON.stringify({ type: 'transcript', is_final: false, text: 'old' }))
      socket.send(JSON.stringify({ type: 'transcript', is_final: true, text: 'Giữ West.' }))
      socket.send(JSON.stringify({ type: 'transcript', is_final: true, text: 'Dời East.' }))
      socket.send(JSON.stringify({ type: 'flush_done' }))
    })
  })
  const result = await lab.transcribe({ audio: Buffer.alloc(480), language: 'vi', model: 'ink-whisper-2025-06-04' })
  assert.equal(result.text, 'Giữ West. Dời East.')
  assert.equal(lab.usage().reservedCredits, 1)
  assert.ok(result.timing.flushMs >= result.timing.firstFinalMs)
})

test('rejects unsupported locale, oversize samples, concurrency and exhausted budget locally', async t => {
  const lab = await fixture(t, socket => socket.on('message', message => {
    const { context_id } = JSON.parse(message)
    socket.send(JSON.stringify({ type: 'chunk', context_id, data: 'gA==' }))
    socket.send(JSON.stringify({ type: 'done', context_id, done: true }))
  }))
  await assert.rejects(lab.transcribe({ audio: Buffer.alloc(240001) }), /30 seconds/)
  await assert.rejects(lab.transcribe({ audio: Buffer.alloc(1), language: 'vi' }), /does not support/)
  const current = lab.synthesize({ text: 'A'.repeat(10000) })
  await assert.rejects(lab.synthesize({ text: 'A' }), /single active request/)
  await current
  await assert.rejects(lab.synthesize({ text: 'A' }), /credit budget/)
})

test('sanitizes provider failures and rejects malformed chunks without retry', async t => {
  let sockets = 0
  const lab = await fixture(t, socket => {
    sockets++
    socket.on('message', message => {
      const { context_id } = JSON.parse(message)
      if (sockets === 1) {
        socket.send(JSON.stringify({ type: 'error', context_id, status_code: 401, message: 'sensitive provider response' }))
      } else {
        socket.send(JSON.stringify({ type: 'chunk', context_id, data: '%not audio%' }))
      }
    })
  })
  await assert.rejects(lab.synthesize({ text: 'first' }), error =>
    error.message === 'Cartesia provider error (401)' && !error.message.includes('sensitive'))
  await assert.rejects(lab.synthesize({ text: 'second' }), /invalid audio chunk/)
  assert.equal(sockets, 2)
})

test('caps generated audio, sends cancel and surfaces length failure', async t => {
  let canceled
  const cancelSeen = new Promise(resolve => { canceled = resolve })
  const lab = await fixture(t, socket => {
    socket.on('message', message => {
      const frame = JSON.parse(message)
      if (frame.cancel) { canceled(frame); return }
      const data = Buffer.alloc(240001).toString('base64')
      socket.send(JSON.stringify({ type: 'chunk', context_id: frame.context_id, data }))
    })
  })
  await assert.rejects(lab.synthesize({ text: 'Limit fixture' }), /output exceeds 30 seconds/)
  assert.equal((await cancelSeen).cancel, true)
})

test('fails upgrade authorization with status and no retry', async t => {
  const server = new WebSocketServer({ port: 0, verifyClient: (_, done) => done(false, 403, 'private') })
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const lab = createCartesiaLab({ apiKey: 'fixture-only', ttsUrl: 'ws://127.0.0.1:' + server.address().port })
  await assert.rejects(lab.synthesize({ text: 'auth' }), error => error.message === 'Cartesia provider error (403)')
  assert.equal(lab.usage().attempts, 1)
})

test('live STT delivers frames before endpoint, sends only desk vocabulary and charges actual audio', {timeout:3000}, async t=>{
  const stream = new PassThrough()
  const arrived = Promise.withResolvers()
  const lab = await fixture(t,(socket,request)=>{
    const params = new URL(request.url,'http://localhost').searchParams
    assert.deepEqual(params.getAll('keyterm'),['East','West'])
    assert.equal(params.get('language_hint'),'vi')
    let received=0
    socket.on('message',(chunk,binary)=>{
      if(binary){
        received+=chunk.length
        arrived.resolve()
        return
      }
      assert.equal(chunk.toString(),'finalize')
      assert.equal(received,9600)
      socket.send(JSON.stringify({type:'transcript',is_final:true,text:'East'}))
      socket.send(JSON.stringify({type:'flush_done'}))
    })
  })
  const result=lab.transcribeStream({frames:stream,model:'ink-preview',language:'vi'})
  stream.write(Buffer.alloc(160,0x80))
  await arrived.promise
  stream.end(Buffer.alloc(9440,0xff))
  const out=await result
  assert.equal(out.text,'East')
  assert.equal(out.audioSeconds,1.2)
  assert.equal(lab.usage().reservedCredits,4)
})

test('live STT refuses oversized and empty streams and releases the input on cancellation',async t=>{
  const lab=await fixture(t,()=>{})
  const empty=new PassThrough()
  empty.end()
  await assert.rejects(lab.transcribeStream({frames:empty}),/empty/i)
  const long=new PassThrough()
  long.end(Buffer.alloc(240001))
  await assert.rejects(lab.transcribeStream({frames:long}),/30 seconds/)
  const stream=new PassThrough()
  const abort=new AbortController()
  const task=lab.transcribeStream({frames:stream,signal:abort.signal})
  abort.abort()
  await assert.rejects(task,/canceled/)
  assert.equal(stream.destroyed,true)
})

test('public vocabulary is bounded, ignores unknown text and never leaks custom terms',async t=>{
  const {knowledgeTerms}=await import('../src/recognition-vocabulary.mjs')
  const terms=knowledgeTerms([{question:'Tôi có thể trả hàng ở điểm riêng không?'}],'vi')
  assert.deepEqual(terms,['trả hàng'])
  const lab=await fixture(t,(socket,request)=>{
    const params=new URL(request.url,'http://localhost').searchParams
    assert.deepEqual(params.getAll('keyterm'),['trả hàng'])
    socket.on('message',(_,binary)=>{if(!binary)socket.send(JSON.stringify({type:'flush_done'}))})
  })
  const audio=Buffer.alloc(160,255)
  await assert.rejects(lab.transcribe({audio,terms:['customer supplied']}),/vocabulary/)
  await lab.transcribe({audio,language:'vi',model:'ink-preview',terms})
  assert.equal(lab.usage().attempts,1)
})

test('streaming STT returns distinct acknowledged byte offsets for two checkpoints', {timeout:3000}, async t=>{
  const frames=new PassThrough()
  const first=Promise.withResolvers()
  const second=Promise.withResolvers()
  const boundaries=[]
  const lab=await fixture(t,socket=>{
    let bytes=0
    socket.on('message',(message,binary)=>{
      if(binary){
        bytes+=message.length
        return
      }
      assert.equal(message.toString(),'finalize')
      boundaries.push(bytes)
      socket.send(JSON.stringify({type:'transcript',is_final:true,
        text:boundaries.length===1?'Cho mình':'gặp nhân viên nhé.'}))
      socket.send(JSON.stringify({type:'flush_done'}))
    })
  })
  const checkpoint={
    afterBytes:160,
    onFlushed(text,bytes){(bytes===160?first:second).resolve({text,bytes})}
  }
  const result=lab.transcribeStream({frames,model:'ink-preview',language:'vi',checkpoint})
  frames.write(Buffer.alloc(320))
  assert.deepEqual(await first.promise,{text:'Cho mình',bytes:160})
  checkpoint.afterBytes=640
  frames.write(Buffer.alloc(320))
  assert.deepEqual(await second.promise,{text:'Cho mình gặp nhân viên nhé.',bytes:640})
  frames.end()
  assert.deepEqual(boundaries,[160,640])
  assert.equal((await result).text,'Cho mình gặp nhân viên nhé.')
})
