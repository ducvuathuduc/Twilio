import {test} from 'node:test'
import assert from 'node:assert/strict'
import {matchedClips,pacedArm,pacingCeiling} from '../benchmarks/use-cases/pacing.mjs'

test('pacing isolates start-of-forwarding while measuring both arms from the same input and endpoint',async()=>{
  assert.equal(matchedClips.length,6)
  assert.ok(pacingCeiling<=510)
  const input=Buffer.alloc(1600,0x90)
  for(const mode of ['buffered','stream']){
    let at=0
    const arm=await pacedArm({async transcribeStream({frames,model,language}){
      assert.equal(model,'ink-2')
      assert.equal(language,'en')
      assert.equal(at,mode==='stream'?20:200)
      const received=[]
      for await(const part of frames)received.push(part)
      assert.deepEqual(Buffer.concat(received),input)
      at+=150
      return {text:matchedClips[0].text,timing:{flushMs:350,finalizeSentMs:200}}
    }},matchedClips[0],input,mode,()=>at,async ms=>{at+=ms})
    assert.equal(arm.captureMs,200)
    assert.equal(arm.finalizeToFlushMs,150)
    assert.equal(arm.endpointToFlushMs,mode==='stream'?150:350)
    assert.equal(arm.firstInputToFlushMs,arm.captureMs+arm.endpointToFlushMs)
  }
})
