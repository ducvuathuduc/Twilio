import assert from 'node:assert/strict'
import {test} from 'node:test'
import {PassThrough} from 'node:stream'
import {createDeskSpeech} from '../src/speech.mjs'
import {suppressNoise,withNoiseSuppression} from '../src/noise-suppression.mjs'

async function collect(iterator){
  const output=[]
  for await(const chunk of iterator)output.push(chunk)
  return Buffer.concat(output)
}

test('Speex preserves μ-law byte counts across partial and coalesced frames',async()=>{
  const input=Buffer.alloc(663,0x9a)
  const output=await collect(suppressNoise([input.subarray(0,57),input.subarray(57,542),input.subarray(542)]))
  assert.equal(output.length,input.length)
  assert.notDeepEqual(output.subarray(0,640),input.subarray(0,640))
  assert.deepEqual(output.subarray(640),input.subarray(640))
  assert.ok(input.equals(Buffer.alloc(663,0x9a)))
})

test('missing or interrupted filter stays single-pass with exact input accounting',async()=>{
  const input=[Buffer.alloc(160,1),Buffer.alloc(240,2)]
  const expected=Buffer.concat(input)
  const absent=await collect(suppressNoise(input,undefined,{filter:async()=>{throw Error()}}))
  assert.deepEqual(absent,expected)
  let count=0,closed=0
  const failing=await collect(suppressNoise(input,undefined,{filter:async()=>({
    close(){closed++},
    oneFrame(frame){if(count++)throw Error();return Buffer.alloc(frame.length,0)}
  })}))
  assert.deepEqual(failing,Buffer.concat([Buffer.alloc(160,0),input[1]]))
  assert.equal(closed,1)
})

test('off is byte-exact and opt-in filters the existing bounded Deepgram stream',async()=>{
  const env={CARTESIA_API_KEY:'fixture',DEEPGRAM_API:'offline',VI_STT:'deepgram'}
  const sample=Buffer.alloc(1600,0x90)
  const sent=[]
  const request=async(url,options)=>{
    assert.equal(url.hostname,'api.deepgram.com')
    sent.push(options.body)
    return Response.json({results:{channels:[{alternatives:[{transcript:'Xin chào.'}]}]}})
  }
  const run=mode=>createDeskSpeech({...env,SPEECH_DENOISE:mode},request).transcribeStream({
    language:'vi',frames:new PassThrough().end(sample)
  })
  await run('off')
  await run('speex')
  assert.deepEqual(sent[0],sample)
  assert.equal(sent[1].length,sample.length)
  assert.notDeepEqual(sent[1],sample)
  assert.throws(()=>createDeskSpeech({...env,SPEECH_DENOISE:'invalid'},request),/Invalid speech denoiser/)
})

test('aborting wrapped STT destroys both streams without a second request',async()=>{
  let calls=0,filtered
  const abort=new AbortController(),source=new PassThrough()
  const speech=withNoiseSuppression({async transcribeStream({frames}){
    calls++
    filtered=frames
    return collect(filtered)
  }})
  const outcome=speech.transcribeStream({frames:source,signal:abort.signal})
  abort.abort()
  await assert.rejects(outcome)
  assert.equal(calls,1)
  assert.equal(source.destroyed,true)
  assert.equal(filtered.destroyed,true)
})
