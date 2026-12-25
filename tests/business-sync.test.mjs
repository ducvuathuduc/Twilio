import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomUUID,randomInt} from 'node:crypto'
import {Engine} from '../src/engine.mjs'
import {openBusinessSync,openBusinessSyncFromEnv,businessSyncStatus,reconcileHubSpot} from '../src/business-sync.mjs'
import {createActivity} from '../harness/manage/activity.mjs'

function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'yardline-sync-'))
 const token=randomUUID()
 const targets={hubspot:{account:'demo',token},odoo:{origin:'https://odoo.example.com',database:'demo',model:'x_receipt',token}}
 const env={LEDGER_PATH:join(dir,'desk.sqlite'),YARDLINE_BUSINESS_SYNC_FILE:join(dir,'private.json'),YARDLINE_BUSINESS_SYNC_DB:join(dir,'sync.sqlite')}
 writeFileSync(env.YARDLINE_BUSINESS_SYNC_FILE,JSON.stringify({tenant:'dispatch',sites:['East'],destinations:targets}))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 return {env,targets}
}

test('persistent ledger sends one HubSpot task and one Odoo receipt only after committing, with restart safety',async t=>{
 const {env,targets}=setup(t)
 const pin=String(randomInt(100000,1000000))
 const engine=new Engine({path:env.LEDGER_PATH,pin})
 let writes=0,stored
 const calls=[]
 const request=async(url,init)=>{
   const body=JSON.parse(init.body)
   calls.push(body)
   assert.equal(init.redirect,'error')
   if(url==='https://api.hubapi.com/crm/v3/objects/tasks'){
     assert.equal(body.properties.hs_task_type,'TODO')
     assert.ok(body.properties.hs_task_subject.includes('East'))
     assert.equal(body.properties.hs_task_status,'NOT_STARTED')
     assert.ok(!('associations' in body))
     writes++
     return Response.json({id:'32',properties:body.properties},{status:201})
   }
   assert.equal(init.headers['x-odoo-database'],'demo')
   if(url.endsWith('/search_read'))return Response.json(stored?[stored]:[])
   assert.equal(url,'https://odoo.example.com/json/2/x_receipt/create')
   stored=body.vals_list[0]
   assert.equal(stored.x_new_hour,'13')
   writes++
   return Response.json([1])
 }
 let sync=openBusinessSyncFromEnv(env,request)
 try{
  engine.step({type:'auth',pin})
  const draft=engine.step({type:'propose',site:'East',hour:13,source:'private test input'})
  assert.equal((await sync.tick()).queued,0)
  assert.equal(writes,0)
  assert.equal(engine.step({type:'confirm',code:draft.code}).status,'committed')
  assert.deepEqual(await sync.tick(),{queued:2,attempted:2})
  assert.equal(writes,2)
  assert.deepEqual(sync.list('dispatch').map(e=>e.status),['sent','sent'])
  assert.doesNotMatch(JSON.stringify(calls),/private test input/)
  assert.ok(!JSON.stringify(businessSyncStatus(env)).includes(targets.hubspot.token))
  sync.close()
  sync=openBusinessSyncFromEnv(env,request)
  assert.deepEqual(await sync.tick(),{queued:0,attempted:0})
  assert.equal(writes,2)
  assert.throws(()=>openBusinessSyncFromEnv({...env,PUBLIC_VOICE_SANDBOX:'1'},request))
  assert.throws(()=>openBusinessSyncFromEnv({...env,YARDLINE_BUSINESS_SYNC_DB:env.LEDGER_PATH},request))
 }finally{sync.close();engine.close()}
})

test('ambiguous HubSpot write stays uncertain with no automatic replay, invalid updates stay out',async t=>{
 const {env,targets}=setup(t)
 let attempts=0
 const sync=openBusinessSync({path:env.YARDLINE_BUSINESS_SYNC_DB,destinations:{desk:{hubspot:targets.hubspot}},
    request:async()=>{attempts++;throw Error('connection dropped')}})
 const receipt={id:randomUUID(),site:'East',oldHour:11,newHour:13,revision:2,version:2,status:'committed',committedAt:new Date().toISOString()}
 try{
  assert.equal(sync.enqueue('other',receipt),0)
  assert.throws(()=>sync.enqueue('desk',{...receipt,status:'proposed'}))
  assert.equal(sync.enqueue('desk',receipt),1)
  await sync.drain()
  assert.equal(sync.list('desk')[0].status,'uncertain')
  assert.equal(sync.enqueue('desk',receipt),0)
  assert.throws(()=>sync.enqueue('desk',{...receipt,newHour:14}))
  await sync.drain()
  assert.equal(attempts,1)
 }finally{sync.close()}
})

test('activity projects bounded handset events without raw voice or provider credentials',()=>{
 let now=0
 const activity=createActivity({OPENAI_API_KEY:'private-fixture'},()=>now)
 const call=activity.start('Hotel')
 call.record({type:'authenticated'})
 call.record({type:'turn',reason:'final',text:'private-fixture'})
 call.measure({stage:'voice_turn',endpointMs:600,sttTailMs:140,decisionMs:350,ttsFirstMs:180,
   lastVoicedToEnqueueMs:1270,text:'private-fixture'})
 call.measure({stage:'voice_turn',endpointMs:-10})
 now=3500
 call.end(1000)
 const result=activity.snapshot()
 assert.equal(result.calls[0].elapsedMs,3500)
 assert.equal(result.calls[0].status,'completed')
 assert.equal(result.calls[0].turns,1)
 assert.deepEqual(result.calls[0].timings,[{endpointMs:600,sttTailMs:140,decisionMs:350,ttsFirstMs:180,lastVoicedToEnqueueMs:1270}])
 assert.ok(!JSON.stringify(result).includes('private-fixture'))
})

test('lost HubSpot confirmation is reconciled by exact task read-back, without a second create',async t=>{
  let sync
  t.after(()=>sync?.close())
  const {env,targets}=setup(t)
  const desk=new Engine({path:env.LEDGER_PATH,pin:String(randomInt(100000,1000000))})
  desk.close()
  const receipt={id:randomUUID(),site:'East',oldHour:11,newHour:13,revision:2,version:2,
    status:'committed',committedAt:new Date().toISOString()}
  let created,reads=0,writes=0
  sync=openBusinessSync({
    path:env.YARDLINE_BUSINESS_SYNC_DB,destinations:{dispatch:{hubspot:targets.hubspot}},
    request:async(_url,options)=>{
      writes++
      created=JSON.parse(options.body).properties
      throw Error('lost response')
    }
  })
  sync.enqueue('dispatch',receipt)
  await sync.drain()
  const [{id:sequence,status}]=sync.list('dispatch')
  assert.equal(status,'uncertain')
  const input={sequence,taskId:'123'}
  const read=async(url,options)=>{
    reads++
    assert.equal(options.method,'GET')
    assert.equal(options.redirect,'error')
    assert.equal(url.split('?')[0],'https://api.hubapi.com/crm/v3/objects/tasks/123')
    return Response.json({id:'123',archived:false,properties:{...created,hs_task_status:'COMPLETED'}})
  }
  assert.equal((await reconcileHubSpot(env,{...input,taskId:'../wrong'},read)).verified,false)
  assert.equal((await reconcileHubSpot(env,{...input,sequence:'2'},read)).verified,false)
  assert.equal(reads,0)
  for(const task of [
    {id:'123',archived:true,properties:created},
    {id:'124',archived:false,properties:created},
    {id:'123',archived:false,properties:{...created,hs_task_body:'A different receipt'}},
    {id:'123',archived:false,properties:{...created,hs_task_type:'CALL'}}
  ]){
    assert.equal((await reconcileHubSpot(env,input,async()=>Response.json(task))).verified,false)
    assert.equal(sync.list('dispatch')[0].status,'uncertain')
  }
  assert.deepEqual(await reconcileHubSpot(env,input,read),{verified:true})
  assert.deepEqual(await reconcileHubSpot(env,input,read),{verified:false})
  await sync.drain()
  assert.equal(sync.list('dispatch')[0].status,'sent')
  assert.equal(reads,1)
  assert.equal(writes,1)
})
