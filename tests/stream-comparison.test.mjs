import {test} from 'node:test'
import assert from 'node:assert/strict'
import {comparison, samples} from '../benchmarks/use-cases/stream-comparison.mjs'

test('matched speech comparison sends the same bytes to each recognizer and retains no speech or credentials',async()=>{
  assert.equal(samples.length,15)
  const audio=Buffer.alloc(800,0x90)
  let calls=0
  const text='Dời East sang mười hai giờ trưa.'
  const report=await comparison({
    async synthesize(){return {audio}},
    async transcribe({audio:input}){assert.deepEqual(input,audio);return {text}},
    async transcribeStream({frames}){
      const data=[]
      for await(const frame of frames)data.push(frame)
      assert.deepEqual(Buffer.concat(data),audio)
      return {text}
    },
    usage:()=>({reservedCredits:55})
  },'secret-fixture',async(url,options)=>{
    calls++
    assert.equal(url.hostname,'api.deepgram.com')
    assert.deepEqual(options.body,audio)
    return {ok:true,json:async()=>({results:{channels:[{alternatives:[{transcript:text}]}]}})}
  },samples.filter(s=>s.id==='vi-01'))
  assert.equal(calls,1)
  assert.equal(report.rows.length,1)
  assert.ok(report.rows[0].stream.critical)
  assert.ok(report.rows[0].batch.critical)
  assert.ok(report.rows[0].deepgram.critical)
  assert.ok(!JSON.stringify(report).includes('secret-fixture'))
  assert.ok(!JSON.stringify(report).includes(text))
})
