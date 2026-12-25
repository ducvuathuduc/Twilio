import assert from 'node:assert/strict'
import {test} from 'node:test'
import {randomInt} from 'node:crypto'
import {Engine} from '../src/engine.mjs'
import {Relay} from '../src/relay.mjs'
import {reason,voiceModel} from '../src/reason.mjs'
import {directVoiceModel} from '../src/voice-policy.mjs'

const proposal = {type:'propose',site:'East',order:'East',hour:13,date:'same_day',
  ambiguity:false,missing:[],reason:null,scope:'single'}
const fixture = (requests,payload=proposal) => async (_url,{body}) => {
  requests.push(JSON.parse(body))
  return {ok:true,json:async()=>({
    id:'fixture',
    status:'completed',
    output:[{type:'message',role:'assistant',status:'completed',
      content:[{type:'output_text',text:JSON.stringify(payload)}]}]
  })}
}

test('fast direct requests use the same original input, strict schema and grounded decision',async()=>{
  const requests=[]
  const text='Could you move East delivery to one PM today?'
  const options={apiKey:'fixture',request:fixture(requests)}
  const canonical=await reason(text,options)
  const direct=await reason(text,{...options,fastDirect:true})
  assert.deepEqual(direct,{type:'propose',site:'East',hour:13,source:text})
  assert.deepEqual(direct,canonical)
  const [prior,next]=requests
  assert.equal(prior.model,voiceModel)
  assert.deepEqual(next,{...prior,model:directVoiceModel,reasoning:{effort:'none'}})
  assert.deepEqual(await reason(text,{...options,fastDirect:true,
    request:fixture([],{...proposal,site:'West',order:'West'})}),{type:'clarify'})
})

test('active drafts, repairs, localized requests and less structured phrasing keep the standard model',async()=>{
  const requests=[]
  const options={apiKey:'fixture',fastDirect:true,request:fixture(requests)}
  await reason('Move East to one PM.',{...options,active:{site:'West',hour:12}})
  await reason('Wait, leave West alone and bump East to one PM.',options)
  await reason('Move East to one PM.',{...options,locale:'vi-VN'})
  await reason('We need the delivery for East at one PM.',options)
  assert.equal(requests.length,4)
  assert.ok(requests.every(row=>row.model===voiceModel && row.reasoning.effort==='low'))
})

test('conditions, later delivery days and canceled turns cannot request a fast model',async()=>{
  const requests=[]
  const options={apiKey:'fixture',fastDirect:true,request:fixture(requests)}
  for (const message of ['Move East to one PM tomorrow.', 'Move East to one PM if the crew is ready.']) {
    assert.deepEqual(await reason(message,options),{type:'clarify'})
  }
  assert.deepEqual(await reason('Move East to one PM.',{...options,signal:AbortSignal.abort()}),{type:'clarify'})
  assert.equal(requests.length,0)
})

test('a fast-path proposal still requires authenticated keypad approval after full playback',async()=>{
  const pin=randomInt(100000,1000000).toString()
  const engine=new Engine({path:':memory:',pin})
  const requests=[]
  const relay=new Relay(engine,(text,signal,context)=>reason(text,{
    ...context,signal,fastDirect:true,apiKey:'fixture',request:fixture(requests)
  }))
  const prompt={type:'prompt',last:true,voicePrompt:'Move East to one PM.'}
  const enter=async digits=>{
    let result
    for(const digit of digits)result=await relay.receive({type:'dtmf',digit})
    return result
  }
  const playback=value=>relay.receive({type:'info',name:'tokensPlayed',value})
  const code=value=>value.match(/(?:\d ){3}\d\.$/)[0].replace(/[ .]/g,'')
  const count=()=>engine.db.prepare('SELECT COUNT(*) AS count FROM receipts').get().count
  try {
    assert.match(await relay.receive(prompt),/PIN/)
    assert.equal(requests.length,0)
    await enter(pin)
    const before=await relay.receive(prompt)
    assert.equal(requests[0].model,directVoiceModel)
    await playback(before.slice(0,16))
    await enter(code(before))
    assert.equal(count(),0)
    const current=await relay.receive(prompt)
    await playback(current)
    assert.match(await enter(code(current)),/Verified.*East/)
    assert.equal(count(),1)
    assert.deepEqual(engine.db.prepare('SELECT site,hour FROM orders ORDER BY site').all().map(Object.values),
      [['East',13],['West',10]])
  } finally {relay.close()}
})

test('an unclassified abstention may invoke the standard model within the original deadline',async()=>{
  const models=[]
  const signals=[]
  const assistantClarifies={...proposal,type:'clarify',site:null,order:null,hour:null,date:null,scope:null}
  const request=async (url,options)=>{
    models.push(JSON.parse(options.body).model)
    signals.push(options.signal)
    return fixture([],models.length===1?assistantClarifies:proposal)(url,options)
  }
  const result=await reason('Move East to one PM.',{apiKey:'fixture',request,fastDirect:true})
  assert.equal(result.type,'propose')
  assert.deepEqual(models,[directVoiceModel,voiceModel])
  assert.equal(signals[0],signals[1])
  const abort=new AbortController()
  const cancelled=[]
  const stopped=await reason('Move East to one PM.',{
    fastDirect:true,apiKey:'fixture',signal:abort.signal,
    request:async (...args)=>{
      const response=await fixture(cancelled,assistantClarifies)(...args)
      abort.abort()
      return response
    }
  })
  assert.deepEqual(stopped,{type:'clarify'})
  assert.equal(cancelled.length,1)
  for(const explicit of [
    {...assistantClarifies,ambiguity:true,reason:'ambiguous_time'},
    {...assistantClarifies,missing:['date'],reason:'missing_information'},
    {...assistantClarifies,scope:'conditional',reason:'conditional_request'}
  ]){
    const captured=[]
    assert.deepEqual(await reason('Move East to one PM.',{
      apiKey:'fixture',request:fixture(captured,explicit),fastDirect:true
    }),{type:'clarify'})
    assert.equal(captured.length,1)
  }
})
