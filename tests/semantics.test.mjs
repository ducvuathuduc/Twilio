import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reason } from '../src/reason.mjs'

const proposal = {type:'propose',site:'East',hour:13,order:'East',date:'same_day',
  ambiguity:false,missing:[],reason:null,scope:'single'}
const response = (value=proposal, status='completed', part='output_text') => async() => ({
  ok:true,json:async()=>({id:'resp_test',status,output:[{type:'message',role:'assistant',status:'completed',
    content:[{type:part,text:JSON.stringify(value)}]}]})
})
const options = {apiKey:'test'}

test('a complete model decision may ground the corrected clause but cannot revive an earlier order',async()=>{
  for(const text of [
    'Please put West at noon. Wait, leave West alone. Could the East crew have one pm?',
    'Dời West tới hai giờ chiều. Khoan, để West y như cũ, dời East sang một giờ chiều.',
    'West al mediodía. Perdón, quiero East a la una de la tarde.'
  ]) {
    assert.equal((await reason(text,{...options,request:response()})).type,'propose',text)
    assert.equal((await reason(text,{...options,request:response({...proposal,site:'West',order:'West',hour:12})})).type,'clarify')
  }
  assert.equal((await reason('West at noon and East at one pm',{...options,request:response()})).type,'clarify')
})

test('Vietnamese exact-time marker is distinct from stop and negation before accent folding',async()=>{
  const opts={...options,locale:'vi-VN',request:response()}
  assert.equal((await reason('Dời East sang đúng một giờ chiều',opts)).type,'propose')
  for (const word of ['Đừng','Dừng']) assert.notEqual((await reason(word+' dời East sang đúng một giờ chiều',opts)).type,'propose')
})

test('runtime uses the measured model without silently switching on failure',async()=>{
  const configurations=[]
  await reason('Move East to 1 pm',{...options,request:async(url,init)=>{
    configurations.push(JSON.parse(init.body))
    return {ok:false}
  }})
  assert.equal(configurations.length,1)
  assert.equal(configurations[0].model,'gpt-6.3-astra')
  assert.equal(configurations[0].reasoning.effort,'low')
})

test('a structured proposal handles same-day politeness and new wording in all three languages',async()=>{
  for(const [locale,text] of [
    ['en-US','May I have the East pour at one in the afternoon today, if you please?'],
    ['es-US','Le agradecería la descarga en East a la una de esta tarde, si no es molestia.'],
    ['vi-VN','Anh thu xếp chuyến East vào một giờ chiều hôm nay giúp em với ạ.']
  ]){
    assert.deepEqual(await reason(text,{...options,locale,request:response()}),
      {type:'propose',site:'East',hour:13,source:text})
  }
})

test('results outside a clear single same-day slot, malformed results and provider failures fail closed',async()=>{
  for(const change of [
    {date:'other_day'}, {date:'ambiguous'}, {scope:'conditional'}, {scope:'multiple'},
    {scope:'unsupported'}, {order:'West'}, {ambiguity:true}, {missing:['time']},
    {hour:15}, {approval:'approved'}
  ]){
    assert.equal((await reason('Move East to 1 pm',{...options,request:response({...proposal,...change})})).type,'clarify')
  }
  for(const request of [
    response(proposal,'incomplete'), response(proposal,'completed','refusal'), async()=>{ throw Error('timeout') },
    response({type:'propose',site:'East',hour:13})
  ]){
    assert.equal((await reason('Move East to 1 pm',{...options,request})).type,'clarify')
  }
})

test('schema-valid overreach cannot supply an unspoken site or time, ignore quantity or shift a calendar date',async()=>{
  for(const text of [
    'Could you move West to one pm, if you please?', 'East needs two pm today, thank you.',
    'Please move East to one pm and add six cubic yards.', 'Move East to 1:25 pm, please.',
    'Move East to one pm on March 4.', 'Move East to one pm only when the crane is free.',
    'Please move East to one pm and send 2 more trucks.', 'East at one pm or two, please.',
    'East or West to one pm if there is room.'
  ]){
    assert.equal((await reason(text,{...options,request:response()})).type,'clarify',text)
  }
  assert.equal((await reason('Give East one pm. Actually, don’t change anything.',
    {...options,request:response()})).type,'cancel')
})

test('responses completing after an interrupted turn are discarded; only minimal context goes upstream',async()=>{
  const controller = new AbortController()
  const text='Could you move the other order to one pm?'
  const request = async(url,init) => {
    const body = JSON.parse(init.body)
    assert.equal(body.store,false)
    assert.equal(body.input,text)
    assert.match(body.instructions,/"site":"West","hour":12/)
    assert.doesNotMatch(JSON.stringify(body),/private-pin|private-principal/)
    controller.abort()
    return response()(url,init)
  }
  assert.equal((await reason(text,{...options,request,signal:controller.signal,
    active:{site:'West',hour:12,code:'private-pin',principal:'private-principal'}})).type,'clarify')
})
