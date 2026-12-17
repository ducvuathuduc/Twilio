import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomInt} from 'node:crypto'
import {Relay} from '../src/relay.mjs'
import {Engine} from '../src/engine.mjs'
import {reason} from '../src/reason.mjs'

const pin=String(randomInt(100000,1000000))
async function setup(t,locale='en-US'){
  const engine=new Engine({path:':memory:',pin})
  const inputs=[]
  let time=0
  const session=new Relay(engine,async(text,signal,ctx)=>{
    inputs.push(text)
    return /^Move East to one PM\.$/.test(text)
      ? {type:'propose',site:'East',hour:13,source:text}
      : {type:'clarify'}
  },{locale,clock:()=>time})
  const keys=async input=>{
    let msg
    for(const digit of input)msg=await session.receive({type:'dtmf',digit})
    return msg
  }
  const speak=voicePrompt=>session.receive({type:'prompt',last:true,voicePrompt})
  const played=value=>session.receive({type:'info',name:'tokensPlayed',value})
  const state=()=>engine.db.prepare('SELECT (SELECT count(*) FROM challenges) n,(SELECT count(*) FROM receipts) writes').get()
  t.after(()=>session.close())
  await keys(pin)
  return {keys,inputs,speak,played,state,session,advance:ms=>time+=ms}
}

test('one incomplete request asks only for the missing detail and uses the normal approval path',async t=>{
  for(const [lang,question,answer,guide] of [
    ['en-US','Please move East.','One PM, please.',/what time.*East/i],
    ['en-US','Move my delivery to one pm.','East.',/which.*West.*East/i],
    ['es-US','Mueva el pedido East.','A la una de la tarde.',/hora.*East/i],
    ['vi-VN','Dời đơn East.','Một giờ chiều.',/East.*mấy giờ/u]
  ]){
    const {speak,inputs,state,played,keys}=await setup(t,lang)
    assert.match(await speak(question),guide)
    assert.equal(inputs.length,0)
    assert.equal(state().n,0)
    const draft=await speak(answer)
    assert.deepEqual(inputs,['Move East to one PM.'])
    assert.match(draft,/East.*(?:1 PM|13:00)/)
    assert.equal(state().writes,0)
    await played(draft)
    await keys(draft.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ',''))
    assert.equal(state().writes,1)
  }
})

test('a fragment expires, never overrides a new turn and never absorbs unrelated or negated requests',async t=>{
  for(const replacement of ['cancel','only if approved','one','No, not 1 pm','West or East at 1 pm','Spanish','Enter PIN','Move East tomorrow','digit','timeout']){
    const {speak,inputs,state,keys,advance}=await setup(t)
    await speak('Move East')
    if(replacement==='digit')await keys('2')
    else if(replacement==='timeout')advance(30001)
    else await speak(replacement)
    await speak('one pm')
    assert.equal(state().n,0,replacement)
    assert.ok(!inputs.includes('Move East to one PM.'),replacement)
  }
  const {session,speak,state}=await setup(t)
  await speak('Move East')
  session.compiler=async()=>({type:'propose',site:'West',hour:14,source:'wrong decision'})
  await speak('one pm')
  assert.equal(state().n,0)
})

test('repeat produces a new reference and cannot restore the earlier approval',async t=>{
  const {speak,state,keys,played}=await setup(t)
  const first=await speak('Move East to one PM.')
  await played(first)
  const repeated=await speak('Please say that again.')
  assert.match(repeated,/Reference 2\. Move East/)
  await played(repeated)
  await keys(first.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ',''))
  assert.equal(state().writes,0)
})

test('spoken or disguised sensitive data is declined before the model request',async()=>{
  const attempts=[]
  for(const text of ['My phone number is one two three four', 'Code is 1, 3, 4, 8', 'Mã xác nhận là một hai ba bốn',
    'Mi contraseña es uno dos tres cuatro', 'Mi teléfono es personal', 'dạ số điện thoại của em đây',
    'My credit card is here','My account number is private','Move East to one pm. My name is Alex.']){
    const decision=await reason(text,{apiKey:'fixture',request:async()=>{attempts.push(1);return {ok:false}}})
    assert.equal(decision.type,'clarify')
  }
  assert.equal(attempts.length,0)
})
