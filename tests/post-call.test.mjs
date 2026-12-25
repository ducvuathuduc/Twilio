import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {openPostCallFromEnv} from '../src/post-call.mjs'

function setup(t,dailyLimit=4){
  const root=mkdtempSync(join(tmpdir(),'yardline-post-call-'))
  let now=Date.parse('2027-01-20T11:00:00Z')
  const env={
    PUBLIC_VOICE_SANDBOX:'1',PUBLIC_VOICE_UNTIL:'2027-01-22T00:00:00.000Z',
    PUBLIC_VOICE_ADMISSION_DB:join(root,'admission.sqlite'),LEDGER_PATH:join(root,'desk.sqlite'),
    YARDLINE_POST_CALL_FILE:join(root,'hubspot.json'),YARDLINE_POST_CALL_DB:join(root,'post-call.sqlite')
  }
  const hubspot={account:'12345',token:randomUUID()}
  writeFileSync(env.YARDLINE_POST_CALL_FILE,JSON.stringify({tenant:'practice',hubspot,dailyLimit}),{mode:0o600})
  const instances=[]
  t.after(()=>{instances.forEach(i=>i.close());rmSync(root,{recursive:true,force:true})})
  const open=request=>{
    const instance=openPostCallFromEnv(env,request,()=>now)
    instances.push(instance)
    return instance
  }
  const receipt=()=>({id:randomUUID(),site:'East',oldHour:11,newHour:13,revision:2,version:2,
    status:'committed',committedAt:new Date(now).toISOString(),untrusted:'Raw caller audio 02881234567'})
  const advance=ms=>{now+=ms}
  return {env,hubspot,receipt,advance,open,deadline:()=>now+180_000}
}

function provider(writes,{portal=12345,lose=false}={}){
  return async (url,options)=>{
    if(url.endsWith('/account-info/v3/details')) return Response.json({portalId:portal})
    if(options.method==='GET')return Response.json({results:[]})
    assert.equal(url,'https://api.hubapi.com/crm/v3/objects/tasks')
    assert.equal(options.redirect,'error')
    const {properties}=JSON.parse(options.body)
    writes.push(properties)
    assert.match(properties.hs_task_subject,/^\[Yardline test\]/)
    assert.equal(properties.hs_task_type,'TODO')
    assert.doesNotMatch(options.body,/Raw caller audio|02881234567/)
    if(lose)throw Error('lost response after write')
    return Response.json({id:'76',properties},{status:201})
  }
}

test('practice queue holds until disconnect and rejects duplicate bi-repository claims',async t=>{
  const {open,receipt,deadline}=setup(t)
  const sent=[]
  const a=open(provider(sent)),b=open(provider(sent))
  const event=receipt()
  assert.throws(()=>a.stage({...event,status:'proposed'},deadline()))
  assert.equal(a.stage(event,deadline()),true)
  assert.equal(b.stage(event,deadline()),false)
  assert.deepEqual(await b.tick(),{attempted:0})
  assert.deepEqual(sent,[])
  assert.equal(a.release(event.id),true)
  await Promise.all([a.tick(),b.tick()])
  assert.equal(sent.length,1)
  assert.equal(b.status().states.sent,1)
})

test('exact task readback survives restart and cannot resend or accept a conflicting receipt',async t=>{
  const {open,receipt,deadline}=setup(t,50)
  const writes=[]
  const item=receipt()
  const worker=open(provider(writes,{lose:true}))
  worker.stage(item,deadline())
  worker.release(item.id)
  await worker.tick()
  worker.close()
  assert.equal(writes.length,1)
  let changed=true
  const second=open(async(url,opts)=>{
    assert.equal(opts.method,'GET')
    if(url.includes('/tasks/76?'))return Response.json({
      id:'76',archived:false,properties:{...writes[0],...(changed?{hs_task_body:'another receipt'}:{})}
    })
    return provider(writes)(url,opts)
  })
  assert.equal(await second.reconcile(item.id,'76'),false)
  assert.equal(second.status().states.uncertain,1)
  changed=false
  assert.equal(await second.reconcile(item.id,'76'),true)
  assert.equal(await second.reconcile(item.id,'77'),false)
  assert.equal(await second.reconcile(item.id),true)
  assert.equal(second.status().states.sent,1)
  assert.equal((await second.tick()).attempted,0)
  assert.equal(writes.length,1)
})

test('wrong portal stops writes and lost acknowledgments never create duplicates',async t=>{
  const {open,receipt,deadline,advance,env}=setup(t)
  const sent=[]
  const wrong=open(provider(sent,{portal:99999}))
  assert.equal(wrong.stage(receipt(),deadline()),true)
  advance(179_999)
  assert.equal((await wrong.tick()).attempted,0)
  advance(1)
  assert.equal((await wrong.tick()).attempted,0)
  assert.equal(sent.length,0)
  wrong.close()
  const right=open(provider(sent,{lose:true}))
  await right.tick()
  assert.equal(right.status().states.uncertain,1)
  const inFlight=receipt()
  right.stage(inFlight,deadline())
  right.release(inFlight.id)
  const db=new DatabaseSync(env.YARDLINE_POST_CALL_DB)
  db.prepare("UPDATE practice_tasks SET state='sending' WHERE id=?").run(inFlight.id)
  db.close()
  right.close()
  advance(31_000)
  const restarted=open(provider(sent))
  assert.deepEqual(await restarted.tick(),{attempted:0})
  assert.equal(restarted.status().states.uncertain,2)
  assert.equal(sent.length,1)
})

test('daily intake and attempts are bounded and the public window cannot be bypassed',async t=>{
  const {open,receipt,deadline,env,advance,hubspot}=setup(t,1)
  const sent=[]
  const queue=open(provider(sent))
  const one=receipt()
  assert.equal(queue.stage(one,deadline()),true)
  assert.equal(queue.stage(receipt(),deadline()),false)
  assert.equal(queue.release(one.id),true)
  advance(24*60*60*1000)
  const two=receipt()
  assert.equal(queue.stage(two,deadline()),true)
  assert.equal(queue.release(two.id),true)
  queue.close()
  const worker=open(provider(sent))
  await worker.tick()
  await worker.tick()
  assert.equal(sent.length,1)
  assert.equal(worker.status().states.pending,1)
  advance(24*60*60*1000)
  assert.deepEqual(await worker.tick(),{attempted:0})
  assert.equal(sent.length,1)
  assert.equal(openPostCallFromEnv({}),undefined)
  assert.throws(()=>openPostCallFromEnv({...env,PUBLIC_VOICE_SANDBOX:'0'}))
  assert.throws(()=>openPostCallFromEnv({...env,YARDLINE_POST_CALL_DB:env.LEDGER_PATH}))
  writeFileSync(env.YARDLINE_POST_CALL_FILE,JSON.stringify({tenant:'practice',hubspot,dailyLimit:51}))
  assert.throws(()=>openPostCallFromEnv(env))
})

test('fifty approved tasks per UTC day across concurrent workers, restarts and backlog',async t=>{
  const {open,receipt,deadline,advance}=setup(t,50)
  const sent=[]
  let a=open(provider(sent))
  const b=open(provider(sent))
  for (let i=0;i<50;i++){
    const item=receipt()
    assert.equal((i%2?a:b).stage(item,deadline()),true)
    assert.equal(b.release(item.id),true)
  }
  a.close()
  a=open(provider(sent))
  assert.equal(a.stage(receipt(),deadline()),false)
  advance(86400000)
  const extra=receipt()
  assert.equal(a.stage(extra,deadline()),true)
  b.release(extra.id)
  for(let i=0;i<26;i++)await Promise.all([a.tick(),b.tick()])
  assert.equal(sent.length,50)
  assert.equal(b.status().states.pending,1)
  a.close()
  await open(provider(sent)).tick()
  assert.equal(sent.length,50)
})

test('explicit queue-only mode makes no remote requests and preserves jobs until a credential is verified',async t=>{
  const {open,env,receipt,deadline,hubspot}=setup(t,50)
  const settings={tenant:'practice',hubspot:{account:hubspot.account},dailyLimit:50}
  writeFileSync(env.YARDLINE_POST_CALL_FILE,JSON.stringify(settings))
  assert.throws(()=>openPostCallFromEnv(env))
  writeFileSync(env.YARDLINE_POST_CALL_FILE,JSON.stringify({...settings,queueOnly:true}))
  let requests=0
  const a=open(()=>{requests++;throw Error()})
  const item=receipt()
  assert.ok(a.stage(item,deadline()))
  a.release(item.id)
  assert.equal(await a.preflight(),false)
  assert.equal((await a.tick()).attempted,0)
  assert.equal(requests,0)
  assert.equal(a.status().configured,false)
  assert.equal(a.status().states.pending,1)
  a.close()
  writeFileSync(env.YARDLINE_POST_CALL_FILE,JSON.stringify({...settings,hubspot}))
  const rows=[]
  const b=open(provider(rows))
  await b.tick()
  assert.equal(rows.length,1)
  assert.equal(b.status().states.sent,1)
})
