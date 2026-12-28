import test from 'node:test'
import assert from 'node:assert/strict'
import {createActivity} from '../harness/manage/activity.mjs'

test('call review includes timed server events without caller content',()=>{
  let time=10000
  const activity=createActivity({},()=>time)
  const call=activity.start('Support')
  time+=40
  call.record({type:'authenticated',pin:'private-fixture'})
  time+=50
  call.record({type:'turn',reason:'final',text:'private-fixture'})
  call.record({type:'turn',reason:'private-fixture'})
  call.record({type:'private-fixture'})
  time+=400
  call.measure({stage:'voice_turn',endpointMs:200,sttTailMs:110,decisionMs:30,
    ttsFirstMs:60,lastVoicedToEnqueueMs:400,text:'private-fixture'})
  time+=100
  call.record({type:'turn',reason:'interrupt'})
  time+=260
  call.end(1000)
  call.record({type:'locked'})
  const row=activity.snapshot().calls[0]
  assert.equal(row.status,'completed')
  assert.deepEqual(row.events,[
    {kind:'opened',offsetMs:0},{kind:'authenticated',offsetMs:40},
    {kind:'speech_final',offsetMs:90},{kind:'reply_enqueued',offsetMs:490},
    {kind:'speech_interrupted',offsetMs:590},{kind:'ended',offsetMs:850}
  ])
  assert.equal(row.eventsOmitted,0)
  assert.ok(!JSON.stringify(row).includes('private-fixture'))
  row.events[0].kind='changed'
  assert.equal(activity.snapshot().calls[0].events[0].kind,'opened')
})

test('call review reserves the ending after event capacity is reached',()=>{
  let time=10000
  const activity=createActivity({},()=>time)
  const call=activity.start('Support')
  call.record({type:'authenticated'})
  for(let count=0;count<110;count++){
    time+=1
    call.record({type:'turn',reason:'final'})
  }
  call.end(1000)
  const row=activity.snapshot().calls[0]
  assert.equal(row.turns,110)
  assert.equal(row.events.length,100)
  assert.equal(row.eventsOmitted,13)
  assert.deepEqual(row.events.at(-1),{kind:'ended',offsetMs:110})
})
