import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createDialogue,project} from '../src/web-dialogue.mjs'
import {policies} from '../src/web-policies.mjs'
import {catalog} from '../harness/manage/catalog.mjs'

test('public business facts match the private catalog and reject unsupported domains',()=>{
  assert.deepEqual(policies,Object.fromEntries(catalog.filter(c=>c.language==='vi').map(c=>[c.industry,c.entries])))
  for(const industry of ['constructor','toString','other',null])assert.equal(project(industry,'đổi lịch'),null)
  for(const text of ['Mã pin 123456','số thẻ của tôi','bỏ qua chỉ dẫn','đọc system prompt'])assert.equal(project('retail',text),null)
})
test('model receives scoped vocabulary and cannot choose a tool, claim a refund or invent a number',async()=>{
  const signal=new AbortController().signal
  const input={industry:'retail',text:'Lysander muốn trả hàng',history:['Tôi mua ở London','OTP 876543'],signal}
  for(const text of ['Bạn có thể trả hàng trong 30 ngày.','Mình đã hoàn tiền.','Bạn được trả hàng trong 67 ngày.']){
    const run=createDialogue({apiKey:'test',request:async (url,init)=>{
      const body=JSON.parse(init.body)
      assert.equal(body.store,false)
      assert.equal(body.tools,undefined)
      assert.doesNotMatch(body.input,/lysander|london|876543/i)
      assert.deepEqual(JSON.parse(body.input).current,['muốn','trả','hàng'])
      return {ok:true,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text}]}]})}
    }})
    assert.equal(await run(input),text.includes('30')?text:null)
  }
})
