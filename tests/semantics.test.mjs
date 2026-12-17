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

test('model agreement cannot turn negation, reported speech or a compound request into a proposal',async()=>{
  const legacy = async() => ({ok:true,json:async()=>({status:'completed',output:[{
    type:'message',role:'assistant',status:'completed',content:[{
      type:'output_text',text:JSON.stringify({type:'propose',site:'East',hour:13})
    }]
  }]})})
  for (const [locale,text] of [
    ['en-US','My foreman said East at one pm.'],
    ['en-US','Call my supervisor and move East to one pm.'],
    ['en-US','Move East to one pm, then unlock the side gate.'],
    ['en-US','No changes needed for East at one pm.'],
    ['es-US','No programe East a la una de la tarde.'],
    ['es-US','Si abren la calle, pase East a la una de la tarde.'],
    ['es-US','Recoja la bomba y reprograme East a la una de la tarde.'],
    ['vi-VN','Không cần xếp chuyến East vào một giờ chiều.'],
    ['vi-VN','Dời East sang một giờ chiều rồi báo tổ bơm.'],
    ['vi-VN','Đón tổ bơm rồi dời East sang một giờ chiều.'],
    ['vi-VN','Em thu xếp East vào ba giờ trưa, được không anh?'],
  ]) {
    for (const request of [response(),legacy]) {
      assert.equal((await reason(text,{...options,locale,request})).type,'clarify',text)
    }
  }
})

test('same-day courtesy and exact-time emphasis preserve a single clear delivery slot',async()=>{
  for (const [locale,text,hour] of [
    ['en-US','Please shift East to one this afternoon for me.',13],
    ['en-US',"Set East for one pm today, exactly one o'clock, please.",13],
    ['es-US','Si me hace el favor, ¿me pasa la entrega de East para las dos de hoy por la tarde?',14],
    ['es-US','¿Me puede poner East al mediodía para hoy?',12],
    ['vi-VN','Dời giờ giao bên East tới một giờ chiều, đúng một giờ, giúp em nha chị.',13],
  ]) {
    const request=response({...proposal,hour})
    assert.deepEqual(await reason(text,{...options,locale,request}),{type:'propose',site:'East',hour,source:text},text)
  }
  for (const [locale,text] of [
    ['en-US','Move East to one pm, exactly two, please.'],
    ['en-US','Move East to one pm, exactly one pm tomorrow.'],
    ['en-US','Move East to one pm, exactly one, and move West at noon.'],
    ['en-US','Move East to one pm, exactly one, then at noon.'],
    ['es-US','Si me avisa el operador, pase East a la una de hoy por la tarde.'],
    ['es-US','Si me hace el favor de avisar al supervisor, pase East a la una de hoy por la tarde.'],
    ['vi-VN','Dời East tới một giờ chiều, đúng hai giờ nha chị.'],
    ['vi-VN','Dời East tới một giờ chiều, đúng một giờ mười lăm nha chị.'],
  ]) assert.equal((await reason(text,{...options,locale,request:response()})).type,'clarify',text)
})

test('an isolated negation does not announce a cancellation without a pending draft',async()=>{
  for (const [locale,text] of [
    ['en-US',"Please don't reschedule East to one pm."],
    ['es-US','Por favor, no me cambie East a la una de la tarde.'],
    ['vi-VN','Đừng đặt lại đơn East sang một giờ chiều giúp em.'],
  ]) {
    const opts={...options,locale,request:response()}
    assert.equal((await reason(text,opts)).type,'clarify',text)
    assert.equal((await reason(text,{...opts,active:{site:'East',hour:13}})).type,'cancel',text)
  }
  for (const active of [undefined,{site:'East',hour:13}]) {
    const text='Qua bộ đàm vừa có tiếng gọi dời East vào một giờ chiều. Em chưa xác nhận.'
    assert.equal((await reason(text,{...options,locale:'vi-VN',active,request:response()})).type,'clarify')
  }
  assert.equal((await reason('Never mind.',{...options,request:response()})).type,'cancel')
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

test('a Southern Vietnamese future day cannot fold into the number one',async()=>{
  for (const text of ['Dời East qua mốt, một giờ chiều.', 'Chuyển East sang mai lúc một giờ chiều.',
    'Mốt giao East một giờ chiều nhé.', 'Thứ sáu dời East sang một giờ chiều.']) {
    let sent=false
    const request=async()=>{sent=true;return response()()}
    assert.equal((await reason(text,{...options,locale:'vi-VN',request})).type,'clarify',text)
    assert.equal(sent,false)
  }
  assert.equal((await reason('Chuyển East qua một giờ chiều.',{...options,locale:'vi-VN',request:response()})).type,'propose')
})

test('a corrected site may reuse one explicitly spoken hour and a retained site provides no new target',async()=>{
  for(const text of [
    'Mueve West a la una de la tarde. Perdón, pasa East a esa misma hora.',
    'Move West to one pm. Sorry, wrong site. Move East to the same time.',
    'La entrega de West se queda igual. La de East sí ponla hoy a la una de la tarde.',
    'Lịch West để như cũ. Đơn East chuyển sang một giờ chiều nay giúp chị nhé.',
    'Dời West sang một giờ chiều. À nhầm, dời East cùng giờ đó.',
    'Pasa East a la una de la tarde hoy, por fa.',
    'Pasa el pedido de East a la una de la tarde. El camión de East.',
    'Chuyển East qua hai giờ chiều. À nói nhầm, East qua một giờ chiều mới đúng.'
  ])assert.equal((await reason(text,{...options,request:response()})).type,'propose',text)
  for(const text of [
    'Pasa West a la una de la tarde y pasa East a esa misma hora.',
    'Move West to one pm. Actually, move East to the same time tomorrow.',
    'Move West to one pm or noon. Sorry, move East to the same time.',
    'Move West to one pm if the driver agrees. Sorry, move East to the same time.',
    'Pasa West a la una de la tarde. El camión de East.',
    'East si llega el material, ponla a la una de la tarde.',
    'El encargado pide East a la una de la tarde y otro insiste en West.',
    'Dời East sang một giờ chiều mới dừng.'
  ])assert.notEqual((await reason(text,{...options,request:response()})).type,'propose',text)
})
