import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PassThrough} from 'node:stream'
import {createDeskSpeech} from '../src/speech.mjs'

const credentials={CARTESIA_API_KEY:'fixture',DEEPGRAM_API:'offline',VI_STT:'deepgram'}
const stream=data=>new PassThrough().end(Buffer.from(data))
test('Vietnamese speech is opt-in, fixed-host, bounded and separately metered',async()=>{
  assert.throws(()=>createDeskSpeech({CARTESIA_API_KEY:'fixture',VI_STT:'unknown'}))
  assert.throws(()=>createDeskSpeech({CARTESIA_API_KEY:'fixture',VI_STT:'deepgram'}))
  const audio=Buffer.alloc(8000,0x90)
  const service=createDeskSpeech(credentials,async (url,req)=>{
    assert.equal(url.origin,'https://api.deepgram.com')
    assert.equal(url.pathname,'/v1/listen')
    assert.equal(url.searchParams.get('model'),'nova-3')
    assert.equal(url.searchParams.get('language'),'vi')
    assert.equal(url.searchParams.get('mip_opt_out'),'true')
    assert.deepEqual(url.searchParams.getAll('keyterm'),['East','West'])
    assert.equal(req.headers.Authorization,'Token offline')
    assert.equal(req.redirect,'error')
    assert.deepEqual(req.body,audio)
    return Response.json({results:{channels:[{alternatives:[{transcript:'Dời East sang một giờ chiều.'}]}]}})
  })
  const result=await service.transcribeStream({language:'vi',frames:stream(audio)})
  assert.equal(result.text,'Dời East sang một giờ chiều.')
  assert.equal(service.usage().attempts,0)
  assert.equal(service.usage().viRequests,1)
  assert.equal(service.usage().viSeconds,1)
  assert.ok(!JSON.stringify(service.usage()).includes('offline'))
})

test('VI drops a canceled, invalid or oversized turn and never replays an errored request',async()=>{
  let calls=0
  const service=createDeskSpeech(credentials,async()=>{
    calls++
    return new Response('sensitive provider text',{status:429})
  })
  const voice=frames=>service.transcribeStream({language:'vi',frames})
  await assert.rejects(voice(stream(Buffer.alloc(96001))),/limit/)
  await assert.rejects(voice(stream([])),/empty/)
  const control=new AbortController()
  const frames=new PassThrough()
  const wait=service.transcribeStream({language:'vi',frames,signal:control.signal})
  control.abort()
  await assert.rejects(wait)
  assert.ok(frames.destroyed)
  assert.equal(calls,0)
  await assert.rejects(voice(stream([160])),/^Error: Vietnamese recognition unavailable$/)
  assert.equal(calls,1)
  assert.equal(service.usage().attempts,0)
})
