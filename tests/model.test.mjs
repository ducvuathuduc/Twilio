import assert from 'node:assert/strict'
import { test } from 'node:test'
import { modelTurns } from '../benchmarks/model.mjs'

const steps=[
  {event:{type:'auth',pin:'719264'},say:'Sensitive'},
  {event:{type:'propose',site:'West',hour:12},say:'Move East to one PM.'},
  {event:{type:'confirm',code:'1234'},say:'Keypad'},
  {event:{type:'clarify'},say:'Both orders.'},
  {event:{type:'disconnect'}},
  {event:{type:'propose'},say:'No authority'},
]
const fixtures=[{id:'trial',steps}]
test('the comparative tool pass sends only caller words and never the oracle or digits',async()=>{
  const requests=[]
  const result=await modelTurns(fixtures,'offline',async (_url,{body})=>{
    const data=JSON.parse(body)
    requests.push(data.input)
    assert.equal(data.parallel_tool_calls,false)
    assert.equal(data.tools[0].strict,true)
    const action=requests.length===1 ? {type:'propose',site:'East',hour:13} : {type:'confirm',code:'1234'}
    return {ok:true,json:async()=>({status:'completed',output:[
      {type:'function_call',name:'route_turn',arguments:JSON.stringify(action)}]})}
  })
  assert.deepEqual(requests,['Move East to one PM.','Both orders.'])
  assert.deepEqual(result.get('trial/1'),{type:'propose',site:'East',hour:13,source:steps[1].say})
  assert.deepEqual(result.get('trial/3'),{type:'clarify'})
})
test('the live experiment stops when API access is missing or returns an error',async()=>{
  await assert.rejects(modelTurns(fixtures,''),/OPENAI_API_KEY/)
  await assert.rejects(modelTurns(fixtures,'offline',async()=>({ok:false,status:429})),/429/)
})
