import assert from 'node:assert/strict'
import {randomInt} from 'node:crypto'
import {test} from 'node:test'
import {Engine} from '../src/engine.mjs'
import {reason,voiceModel} from '../src/reason.mjs'
import {Relay} from '../src/relay.mjs'

const eastAtOne={type:'propose',site:'East',order:'East',hour:13,date:'same_day',
  ambiguity:false,missing:[],reason:null,scope:'single'}
const fixture=(requests,payload=eastAtOne)=>async (_url,{body})=>{
  requests.push(JSON.parse(body))
  return {ok:true,json:async()=>({id:'fixture',status:'completed',output:[
    {type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:JSON.stringify(payload)}]}
  ]})}
}
const westDraft={site:'West',hour:12}

test('an explicit same-day request or exact correction can compile without inference',async()=>{
  const marks=[]
  const requests=[]
  for (const [text,site,hour,active] of [
    ['Move West to noon.','West',12],
    ['Could you reschedule the East delivery to one P M today?','East',13],
    ['Please, shift West to 14:00.','West',14],
    ['Change East to 1:00 p.m. today.','East',13],
    ['Keep West unchanged . Move East to 1 PM.','East',13,westDraft],
    ['Keep West unchanged, and move East to 1 PM.','East',13,westDraft],
    ['Keep West. Move East to one PM.','East',13,westDraft],
    ['Leave East unchanged and move West to two pm.','West',14,{site:'East',hour:13}]
  ]) {
    assert.deepEqual(await reason(text,{apiKey:'fixture',directRequests:true,fastDirect:true,active,
      request:fixture(requests),mark:name=>marks.push(name)}),
      {type:'propose',site,hour,source:text},text)
  }
  assert.equal(requests.length,0)
  assert.deepEqual(marks,Array(8).fill('direct_request'))
})

test('the opt-in preserves the structured model path outside its grammar',async()=>{
  const requests=[]
  const marks=[]
  const options={apiKey:'fixture',request:fixture(requests),mark:name=>marks.push(name)}
  const direct='Move East to one PM.'
  const other='We need the delivery for East at one pm.'
  const correction='Keep West. Move East to one PM.'
  for (const [text,overrides] of [
    [direct,{directRequests:false}], [other,{directRequests:true,fastDirect:true}],
    [direct,{directRequests:true,active:westDraft}], [direct,{directRequests:true,locale:'vi-VN'}],
    [correction,{directRequests:true}], [correction,{directRequests:true,active:{site:'East',hour:12}}]
  ]) {
    assert.deepEqual(await reason(text,{...options,...overrides}),{type:'propose',site:'East',hour:13,source:text})
    assert.equal(requests.at(-1).input,text)
    assert.equal(requests.at(-1).model,voiceModel)
    assert.equal(requests.at(-1).text.format.strict,true)
  }
  assert.equal(requests.length,6)
  assert.ok(!marks.includes('direct_request'))
  assert.deepEqual(await reason(other,{...options,directRequests:true,
    request:fixture([],{...eastAtOne,site:'West',order:'West'})}),{type:'clarify'})
})

test('unsafe, incomplete or compound utterances cannot compile locally',async()=>{
  for (const text of [
    'Keep West unchanged . Movies to 1 PM.', 'Keep West unchanged, and move West to 1 PM.',
    'Move East to one PM tomorrow.', 'Move East to one PM if the crew is ready.',
    'Move East to one PM or two PM.', 'Move East to around one PM.',
    'Move East to 1:15 PM.', 'Move East to one AM.', 'Move East to one PM and add a truck.',
    'Move East to one PM. Move West to noon.', 'Move East to one PM. Never mind.',
    'Move East to one PM. Approve it.', 'Move East to one PM. The delivery for East.',
    'Move East to one PM, exactly one PM.', '"Move East to one PM."',
    'Move East to one PM. My number is 8 4 0 2.', 'Move East to one PM\u200b.',
    'Móve East to one PM.', 'Keep West. Move East to one PM unless the crane is ready.',
    'Keep West. Move West to one PM.', 'Leave the West order unchanged and move East to one PM.'
  ]) {
    for (const active of [undefined,westDraft]) {
      const marks=[]
      const options={active,apiKey:'fixture',request:fixture([])}
      const baseline=await reason(text,options)
      const actual=await reason(text,{...options,directRequests:true,mark:name=>marks.push(name)})
      assert.deepEqual(actual,baseline,text)
      assert.ok(!marks.includes('direct_request'),text)
    }
  }
  const alreadyAborted=await reason('Move East to one PM.',{directRequests:true,signal:AbortSignal.abort()})
  assert.deepEqual(alreadyAborted,{type:'clarify'})
  const controller=new AbortController()
  assert.deepEqual(await reason('Move East to one PM.',{
    directRequests:true,signal:controller.signal,mark:()=>controller.abort()
  }),{type:'clarify'})
})

test('a local correction still requires authentication, complete readback and its current code',async()=>{
  const pin=randomInt(100000,1000000).toString()
  const engine=new Engine({path:':memory:',pin})
  const marks=[]
  const relay=new Relay(engine,(text,signal,context)=>reason(text,{...context,signal,directRequests:true}),
    {trace:({name})=>marks.push(name)})
  const prompt=voicePrompt=>relay.receive({type:'prompt',last:true,voicePrompt})
  const keys=async digits=>{
    let result
    for (const digit of digits) result=await relay.receive({type:'dtmf',digit})
    return result
  }
  const played=value=>relay.receive({type:'info',name:'tokensPlayed',value})
  const code=message=>message.match(/(?:\d ){3}\d\.$/)[0].replace(/[ .]/g,'')
  const count=()=>engine.db.prepare('SELECT COUNT(*) AS count FROM receipts').get().count
  const initial='Move West to noon.'
  const correction='Keep West. Move East to one PM.'
  try {
    assert.match(await prompt(initial),/PIN/)
    assert.ok(!marks.includes('direct_request'))
    await keys(pin)
    const old=await prompt(initial)
    await played(old.slice(0,16))
    await relay.receive({type:'interrupt'})
    const current=await prompt(correction)
    assert.match(current,/Move East .* West stays at 10 AM/)
    assert.notEqual(code(old),code(current))
    await played(old)
    await keys(code(old))
    assert.equal(count(),0)

    await prompt(initial)
    const refreshed=await prompt(correction)
    await played(refreshed)
    assert.match(await keys(code(refreshed)),/Verified.*East/)
    assert.equal(count(),1)
    assert.deepEqual(engine.db.prepare('SELECT site,hour FROM orders ORDER BY site').all().map(Object.values),
      [['East',13],['West',10]])
    assert.equal(marks.filter(name=>name==='direct_request').length,4)
    assert.ok(!marks.includes('llm_request'))
  } finally {relay.close()}
})

test('bounded ASR punctuation, explicit repairs and local-language commands avoid the provider',async()=>{
  const calls=[]
  const cases=[
    ['en-US','Keep West unchanged move East to 1 PM .',westDraft,'East',13],
    ['en-US','Leave East as is shift West to 2:00 PM.',{site:'East',hour:13},'West',14],
    ['en-US','Actually, move East to 1 PM.',westDraft,'East',13],
    ['en-US','Actually , move East to 1:00 PM.',westDraft,'East',13],
    ['en-US','Sorry, move West to two PM.',westDraft,'West',14],
    ['vi-VN','Đổi East sang một giờ chiều.',undefined,'East',13],
    ['vi-VN','Chuyển West sang hai giờ chiều.',undefined,'West',14],
    ['es-US','Mueve East a la una de la tarde.',undefined,'East',13],
    ['es-US','Mueva West a las dos de la tarde.',undefined,'West',14]
  ]
  for(const [locale,text,active,site,hour] of cases){
    const actual=await reason(text,{locale,active,apiKey:'fixture',request:fixture(calls),directRequests:true})
    assert.deepEqual(actual,{type:'propose',site,hour,source:text})
    assert.equal(calls.length,0,text)
  }
  for(const [locale,text,active] of [
    ['en-US','Keep West unchanged move West to 1 PM.',westDraft],
    ['en-US','Actually, move East to 1 PM if possible.',westDraft],
    ['en-US','Keep West unchanged. Movies to 1 PM.',westDraft],
    ['en-US','Sorry, move East to 1 PM.',undefined],
    ['en-US','Keep West unchanged move East to 1 PM.',{site:'East',hour:12}],
    ['vi-VN','Đổi East sang một giờ chiều ngày mai.'],
    ['vi-VN','Đổi East sang một giờ chiều.',westDraft],
    ['vi-VN','Đổi East sang một giờ.'],
    ['es-US','No mueva East a la una de la tarde.'],
    ['es-US','Mueve East a la una de la tarde o a las dos.'],
    ['es-US','Mueve East a la una de la tarde.',westDraft]
  ]){
    const marks=[]
    await reason(text,{locale,active,directRequests:true,mark:m=>marks.push(m)})
    assert.ok(!marks.includes('direct_request'),text)
  }
})

test('Vietnamese conversational changes preserve the specific site and time without accepting uncertain instructions',async()=>{
  const locale='vi-VN'
  const opts={locale,directRequests:true}
  for(const [source,site,hour] of [
    ['Dời đơn East sang một giờ chiều.','East',13],
    ['Chuyển West sang hai giờ chiều nhé.','West',14],
    ['Đổi West sang 12 giờ trưa.','West',12],
    ['Đổi East sang 1 giờ chiều giúp tôi.','East',13],
    ['Chuyển đơn West sang 2 giờ chiều.','West',14]
  ])assert.deepEqual(await reason(source,opts),{source,site,hour,type:'propose'})
  for(const text of ['Đổi East sang mốt giờ chiều.', 'Đổi West sang hai giờ chiều nếu xe về.',
    'Đừng dời đơn East sang một giờ chiều.', 'Đổi West sang hai giờ chiều ngày mai.',
    'Dời đơn West sang một giờ.', 'Đổi East sang một giờ chiều hay hai giờ chiều?',
    'Đổi West sang một giờ chiều và thêm xe.', 'Đổi East sang một giờ chiều, tôi nói nhầm.']){
    assert.notEqual((await reason(text,opts)).type,'propose',text)
  }
})
