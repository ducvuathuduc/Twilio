import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compare} from '../harness/compare-speech.mjs'
import {score} from '../harness/human-speech.mjs'

test('speech scoring retains diacritics, empty hypotheses and explicit errors',()=>{
  assert.deepEqual(score('Trả hàng?', 'trả hạn'),{referenceTokens:2,errors:1})
  assert.deepEqual(score('Đổi đơn', ''),{referenceTokens:2,errors:2})
  assert.deepEqual(score('¿Cómo?', 'CÓMO'),{referenceTokens:1,errors:0})
})
test('competitor scores require a unique matching audio hash and a measured result',()=>{
  const clip={id:'en_us-1',condition:'clean',language:'en',sha256:'digest'}
  const inputs=[{...clip,transcript:'where is my order'}]
  const row={...clip,status:'ok',hypothesis:'where is order'}
  const report={platform:'Retell',codec:'mono 8 kHz mu-law',rows:[row]}
  assert.equal(compare(inputs,report)[0].errors,1)
  for(const rows of [[],[row,row],[{...row,status:'not_run'}],[{...row,sha256:'wrong'}],[{...row,condition:'other'}]]){
    assert.throws(()=>compare(inputs,{...report,rows}))
  }
  assert.throws(()=>compare([...inputs,...inputs],{...report,rows:[row,row]}))
  assert.equal(compare(inputs,{...report,rows:[{...row,status:'provider_error'}]})[0].status,'provider_error')
})
