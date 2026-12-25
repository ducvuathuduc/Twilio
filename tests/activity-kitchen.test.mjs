import assert from 'node:assert/strict'
import {test} from 'node:test'
import {encode} from '../harness/handset/codec.mjs'
import {activityDetector} from '../src/activity.mjs'

const frame=(frequency,amplitude,phase=0)=>Buffer.from(
  Array.from({length:160},(_,i)=>encode(amplitude*Math.sin(phase+i*2*Math.PI*frequency/8000)))
)

test('low-frequency noise is a playback hint even when protection invalidates immediately',()=>{
  const detect=activityDetector()
  for(const amplitude of [400,1400]){
    const rumble=frame(57,amplitude)
    assert.equal(detect(rumble,true),true)
    assert.equal(detect.suspectedNoise,true)
  }
  for(let i=0;i<3;i++)assert.equal(detect(frame(180,340),true),true)
  assert.equal(detect.suspectedNoise,false)
})

test('loud changes and quiet voice-band activity need no extra frame',()=>{
  for(const [frequency,amplitude] of [[115,450],[180,370],[237,450],[410,1500]]){
    const detect=activityDetector()
    assert.equal(detect(frame(frequency,amplitude,1),true),true)
    assert.equal(detect.suspectedNoise,false)
  }
})

test('a brief likely-speech spike after rumble does not trigger an early playback clear',()=>{
  const detect=activityDetector()
  const rumble=frame(57,1400),voice=frame(180,1000)
  detect(rumble,true)
  assert.equal(detect.suspectedNoise,true)
  assert.equal(detect(Buffer.alloc(20,0x90),true),true)
  assert.equal(detect.suspectedNoise,true)
  assert.equal(detect(voice,true),true)
  assert.equal(detect.suspectedNoise,true)
  detect(rumble,true)
  for(let i=0;i<2;i++){
    assert.equal(detect(voice,true),true)
    assert.equal(detect.suspectedNoise,true)
  }
  assert.equal(detect(voice,true),true)
  assert.equal(detect.suspectedNoise,false)
})

test('a loud offset with modest variation does not look like low-frequency speech-band noise',()=>{
  const detect=activityDetector()
  const offset=frame(90,600).map((_,i)=>encode(7000+600*Math.sin(i*.3)))
  assert.equal(detect(offset,true),true)
  assert.equal(detect.suspectedNoise,false)
})

test('a trough in sustained rumble cannot clear audio even when it changes spectrum',()=>{
  const detect=activityDetector()
  const rumble=frame(57,800)
  const trough=frame(180,340)
  for(let i=0;i<8;i++)assert.equal(detect(rumble,true),true)
  for(let i=0;i<5;i++){
    assert.equal(detect(trough,true),true)
    assert.equal(detect.suspectedNoise,true)
  }

  const voice=frame(180,1000)
  for(let i=0;i<2;i++){
    assert.equal(detect(voice,true),true)
    assert.equal(detect.suspectedNoise,true)
  }
  assert.equal(detect(voice,true),true)
  assert.equal(detect.suspectedNoise,false)
})

test('a sustained rise can clear playback even with low-frequency speech',()=>{
  const detect=activityDetector()
  const rumble=frame(57,800)
  const louder=frame(75,1600)
  for(let i=0;i<8;i++)detect(rumble,true)
  for(let i=0;i<2;i++){
    assert.equal(detect(louder,true),true)
    assert.equal(detect.suspectedNoise,true)
  }
  assert.equal(detect(louder,true),true)
  assert.equal(detect.suspectedNoise,false)
})
