import {test} from 'node:test'
import assert from 'node:assert/strict'
import {preparedLines,withPreparedVoice,fileName} from '../harness/handset/prepared-voice.mjs'
import {localizedVoices} from '../src/cartesia.mjs'

test('Vietnamese playback uses only stock phrase and exact speed and voice',async()=>{
  let reads=0,live=0,bytes=0
  const voice=withPreparedVoice({openVoice:()=>({synthesize(){live++}})},name=>{
    assert.equal(name,fileName(preparedLines[0]))
    reads++
    return Buffer.alloc(3400,1)
  }).openVoice()
  const input={language:'vi',voice:localizedVoices.vi,speed:1,text:preparedLines[0],onChunk:chunk=>bytes+=chunk.length}
  await voice.synthesize(input)
  assert.equal(bytes,3400)
  for(const variant of [{text:'Thông tin tài khoản cá nhân'},{speed:.82},{language:'en'},{voice:'custom'}])
    await voice.synthesize({...input,...variant})
  assert.equal(live,4)
  assert.equal(reads,1)
  const controller=new AbortController()
  let chunks=0
  await assert.rejects(voice.synthesize({...input,signal:controller.signal,onChunk(){chunks++;controller.abort()}}))
  assert.equal(chunks,1)
})
test('missing prepared files fall back to synthesis',async()=>{
  const voice=withPreparedVoice({openVoice:()=>({synthesize:()=>true})},()=>{throw Error()}).openVoice()
  assert.equal(await voice.synthesize({language:'vi',voice:localizedVoices.vi,speed:1,text:preparedLines[0]}),true)
})
