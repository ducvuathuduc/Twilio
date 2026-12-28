import test from 'node:test'
import assert from 'node:assert/strict'
import {summarizeMetrics} from '../harness/manage/metrics-ui.mjs'

const now=Date.UTC(2026,11,29,12)
const day=86400000
const call=(agent,delta,status,elapsedMs,...latency)=>({
  agent,startedAt:new Date(now+delta*day).toISOString(),status,elapsedMs,
  timings:latency.map(lastVoicedToEnqueueMs=>({lastVoicedToEnqueueMs}))
})
const payload={calls:[
  call('Restaurant',0,'completed',60000,420,640),
  call('Restaurant',-1,'failed',30000,920),
  call('Retail',-29,'transferred',90000,1100),
  call('Retail',-7,'active',960000,180),
  call('Retail',-31,'rejected',5000),
  call('Future',4,'failed',5000,100),
  call('Restaurant',0,'unknown',null,-1,500000),
  {agent:'Invalid',status:'rejected',startedAt:'not a date'}
]}
test('totals use observed turns and call durations in the rolling UTC window',()=>{
  const result=summarizeMetrics(payload,{now})
  assert.equal(result.minutes,3)
  assert.equal(result.calls,5)
  assert.equal(result.measured,5)
  assert.equal(result.p50,640)
  assert.equal(result.durationMs,60000)
  assert.equal(result.periods.length,30)
  assert.equal(result.periods.at(-1).calls,2)
  assert.equal(result.periods[0].calls,1)
  assert.deepEqual(result.assistants,['Restaurant','Retail'])
  assert.deepEqual(result.outcomes,[
    {label:'Completed',value:1},{label:'Transferred',value:1},
    {label:'Failed',value:1},{label:'Unknown',value:1}
  ])
  assert.deepEqual(result.groups,[{label:'Retail',value:90},{label:'Restaurant',value:45}])
})
test('assistant and date filters also apply to chart series',()=>{
  const result=summarizeMetrics(payload,{now,days:7,assistant:'Restaurant'})
  assert.equal(result.calls,3)
  assert.equal(result.measured,3)
  assert.equal(result.p50,640)
  assert.equal(result.periods[0].p50,null)
  assert.deepEqual(result.assistants,['Restaurant','Retail'])
  const long=summarizeMetrics(payload,{now,days:90,assistant:'Retail'})
  assert.equal(long.calls,3)
  assert.equal(long.periods.length,13)
  assert.equal(long.groupDays,7)
  assert.equal(long.minutes,95/60)
})
test('absent latency and duration remain missing',()=>{
  const result=summarizeMetrics({calls:[call('Hotel',0,'active',123)]},{now})
  assert.equal(result.p50,null)
  assert.equal(result.durationMs,null)
  assert.equal(result.minutes,0)
  assert.equal(result.outcomes.length,0)
  assert.deepEqual(result.groups,[])
  assert.equal(summarizeMetrics(null,{now,days:10000}).periods.length,30)
})
