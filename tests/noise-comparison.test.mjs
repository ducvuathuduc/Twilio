import assert from 'node:assert/strict'
import {test} from 'node:test'
import {spawnSync} from 'node:child_process'
import {noiseSummary,suppressWithFft} from '../harness/noise-comparison.mjs'

test('FFmpeg noise comparison preserves G.711 duration and input bytes', t=>{
  const ffmpeg=spawnSync('ffmpeg',['-version'],{windowsHide:true})
  if(ffmpeg.error?.code==='ENOENT'){
    t.skip('FFmpeg is required for the sample filter')
    return
  }
  assert.equal(ffmpeg.status,0)
  const bytes=Buffer.from(Array.from({length:8013},(_,index)=>index%13 ? 255 : 160))
  const original=Buffer.from(bytes)
  const result=suppressWithFft(bytes)
  assert.equal(result.length,bytes.length)
  assert.notDeepEqual(result,bytes)
  assert.deepEqual(bytes,original)
  for(const invalid of [null,new Uint8Array(160),Buffer.alloc(0),Buffer.alloc(240001)])
    assert.throws(()=>suppressWithFft(invalid),/up to 30 seconds/)
})

test('noise summaries weight token edits and disclose missing evidence',()=>{
  const group={arm:'ffmpeg',condition:'clean'}
  const result=noiseSummary([
    {...group,status:'ok',referenceTokens:20,errors:1},
    {...group,status:'ok',referenceTokens:2,errors:2},
    {...group,status:'provider_error'},
    {...group,condition:'kitchen-noise',status:'not_run'}
  ])
  assert.deepEqual(result,[
    {key:'ffmpeg/clean',measured:2,total:3,tokens:22,errors:3,tokenErrorRate:3/22},
    {key:'ffmpeg/kitchen-noise',measured:0,total:1,tokens:0,errors:0,tokenErrorRate:null}
  ])
})
