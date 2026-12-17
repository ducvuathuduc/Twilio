import {test}from'node:test'
import assert from 'node:assert/strict'
import {condition,runDetector,baseline}from'../benchmarks/use-cases/endpoints.mjs'
import {encode}from'../harness/handset/codec.mjs'
import {activityDetector}from'../src/activity.mjs'

const sample=(gain=0.13)=>Buffer.from(Array.from({length:8000},(_,i)=>
  encode(gain*32767*(.7*Math.sin(2*Math.PI*237*i/8000)+.3*Math.sin(2*Math.PI*457*i/8000)))))

test('controlled input timing separates continuous broadband background from a one-second voice proxy',()=>{
  for(const variant of ['clean','noise-10dB','noise-0dB','quiet-18dB','loss-200ms']){
    const input=condition(sample(),variant,874)
    assert.ok(runDetector(input,activityDetector,600,[2000,3000]).ok,variant)
    if(variant.startsWith('noise'))assert.equal(runDetector(input,baseline,600,[2000,3000]).stalled,true)
  }
})

test('the original immediate interrupt trigger wins unconditionally during protected readback',()=>{
  const detect=activityDetector(), legacy=baseline()
  for(let seed=0;seed<4;seed++){
    const input=condition(sample(.19),'noise-10dB',seed)
    for(let i=0;i<input.length;i+=160){
      const frame=input.subarray(i,i+160)
      const before=legacy(frame)
      if(before)assert.equal(detect(frame,true),true)
    }
  }
})

test('clean silence and a quiet first syllable require no calibration delay',()=>{
  const detect=activityDetector()
  assert.equal(detect(Buffer.alloc(160,255)),false)
  assert.equal(detect(sample(.025).subarray(0,160)),true)
  assert.equal(detect(Buffer.alloc(160,255)),false)
})
