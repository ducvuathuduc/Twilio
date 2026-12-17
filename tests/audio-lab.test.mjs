import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fixtures, fixtureSha, LIMIT, maximumReservation, runAudio, score, withNoise } from '../benchmarks/use-cases/audio.mjs'

test('freezes 90 unique samples and their worst-case authorized reservation',()=>{
  assert.match(fixtureSha,/^[a-f0-9]{64}$/)
  assert.equal(fixtures.length,90)
  assert.equal(new Set(fixtures.map(x=>x.id)).size,90)
  assert.equal(new Set(fixtures.map(x=>x.text)).size,90)
  for(const language of ['en','es','vi']) {
    assert.equal(fixtures.filter(x=>x.language===language).length,30)
    assert.equal(fixtures.filter(x=>x.language===language && x.correction).length,12)
  }
  for (const sample of fixtures) {
    const truth=score(sample,sample.text)
    assert.equal(truth.errors,0,sample.id)
    assert.equal(truth.critical,true,sample.id)
  }
  assert.ok(maximumReservation<=LIMIT)
})

test('distinguishes lexical transcription differences and selected slot failures',()=>{
  const sample=fixtures.find(x=>x.id==='en-20')
  assert.deepEqual(score(sample,'Move West. No, East at 1 p.m.'),{
    errors:1,referenceWords:7,empty:false,entity:true,number:true,critical:true,correction:true,
  })
  assert.equal(score(sample,'Move West. No, West at 1 p.m.').correction,false)
  assert.equal(score(sample,'Move West. East at 1 p.m.').correction,false)
  assert.equal(score(sample,'Move West. No, East at 2 p.m.').number,false)
  assert.equal(score(fixtures.find(x=>x.id==='vi-02'),'Dời East sang 1 giờ chiều.').critical,true)
  assert.equal(score(fixtures.find(x=>x.id==='es-02'),'Mueve East a la una de la tarde.').critical,true)
  assert.equal(score(sample,'').empty,true)
})

test('noise is byte-aligned, deterministic and near the intended SNR',()=>{
  const original=Buffer.from([0xff,0x40,0x50,0x60,0xf0,0x10,0x90,0xa2,0x27,0x07])
  const before=Buffer.from(original)
  const result=withNoise(original,64)
  assert.deepEqual(original,before)
  assert.equal(result.audio.length,original.length)
  assert.deepEqual(result,withNoise(original,64))
  assert.notDeepEqual(result.audio,withNoise(original,65).audio)
  assert.ok(result.measuredSnrDb>8 && result.measuredSnrDb<12)
})

function mockLab({breakAt, transcript='move East to noon private-leak-check'}={}) {
  let attempts=0, reservedCredits=0
  const calls=[]
  const assertContinue=stage=>{
    attempts++
    calls.push(stage)
    if (attempts===breakAt) throw new Error('Cartesia provider error (429)')
  }
  return {
    calls, usage:()=>({attempts,reservedCredits}),
    synthesize:async ({text})=>{
      reservedCredits+=[...text].length
      assertContinue('tts')
      return {audio:Buffer.alloc(1200,0x50),timing:{firstChunkMs:100,completeMs:110}}
    },
    transcribe:async ()=>{
      reservedCredits+=1
      assertContinue('stt')
      return {text:transcript,timing:{firstFinalMs:200,finalizeSentMs:250,flushMs:310,completeMs:330}}
    },
  }
}

test('compares paired audio sequentially without disclosing raw output',async()=>{
  const lab=mockLab()
  const report=await runAudio(lab,{cases:fixtures.slice(0,2)})
  assert.deepEqual(lab.calls,['tts','stt','stt','tts','stt','stt'])
  assert.equal(report.completedPairs,2)
  assert.equal(report.observations.length,4)
  assert.equal(report.groups['en/clean'].timings.sttFinalizeToFlushMs.p50,60)
  assert.doesNotMatch(JSON.stringify(report),/private-leak-check/)
})

test('fails closed before unapproved spend and after provider quota without retry',async()=>{
  const lab=mockLab({breakAt:3})
  const blocked=await runAudio(lab,{creditLimit:1})
  assert.equal(blocked.failure.stage,'preflight')
  assert.equal(lab.calls.length,0)
  const partial=await runAudio(lab,{cases:fixtures.slice(0,2)})
  assert.deepEqual(lab.calls,['tts','stt','stt'])
  assert.equal(partial.failure.reason,'Cartesia provider error (429)')
  assert.equal(partial.completedPairs,0)
  assert.equal(partial.observations.length,1)
})
