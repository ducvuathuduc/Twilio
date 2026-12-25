import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createActivity} from '../harness/manage/activity.mjs'

test('per-workspace monitors survive restart and alert once on worst reply, failed call and duration',t=>{
 const dir=mkdtempSync(join(tmpdir(),'yardline-monitor-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const path=join(dir,'rules.json')
 let now=100
 const activity=createActivity({},()=>now,path)
 const {monitoring}=activity
 const rules=['latencyMs','durationMs','failedCalls'].map((metric,i)=>({
   name:'Rule '+i,metric,threshold:[1200,5000,1][i],enabled:true
 }))
 const saved=monitoring.save({revision:0,rules})
 assert.equal(saved.revision,1)
 assert.throws(()=>monitoring.save({revision:0,rules}),/stale/)
 assert.throws(()=>monitoring.save({revision:1,rules:[{...rules[0],id:'foreign'}]}))
 const call=activity.start('Repair')
 call.record({type:'authenticated'})
 for(const n of [1300,1400])call.measure({stage:'voice_turn',endpointMs:500,sttTailMs:70,decisionMs:600,
   ttsFirstMs:n-1170,lastVoicedToEnqueueMs:n,transcript:'private-fixture'})
 now+=5000
 call.end(1011)
 call.end(1011)
 const reloaded=createActivity({},()=>now,path).monitoring
 const {issues,unread}=reloaded.snapshot()
 assert.equal(unread,3)
 assert.deepEqual(issues.map(x=>x.value),[1400,5000,1])
 assert.doesNotMatch(JSON.stringify(issues),/private-fixture/)
 assert.equal(reloaded.acknowledge({id:issues[0].id}).unread,2)
 assert.equal(reloaded.acknowledge({id:issues[0].id}).unread,2)
 assert.throws(()=>reloaded.acknowledge({id:'foreign'}))
 assert.equal(createActivity({}).monitoring.snapshot().issues.length,0)
})

test('disabled rules stay silent and malformed limits fail',()=>{
 const activity=createActivity({})
 const rule={metric:'failedCalls',threshold:1,enabled:false,name:'Failed'}
 for(const change of [{threshold:0},{threshold:2},{enabled:1},{metric:'unknown'},{name:''}]){
   assert.throws(()=>activity.monitoring.save({revision:0,rules:[{...rule,...change}]}))
 }
 activity.monitoring.save({revision:0,rules:[rule]})
 activity.start('Test').end(1011)
 assert.equal(activity.monitoring.snapshot().unread,0)
})
