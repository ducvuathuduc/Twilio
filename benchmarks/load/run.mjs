import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { monitorEventLoopDelay, performance } from 'node:perf_hooks'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { Engine } from '../../src/engine.mjs'
import { reason } from '../../src/reason.mjs'
import { Relay } from '../../src/relay.mjs'

const levels = [1,5,10,25,50,100]
const syntheticPin = '111227'
const propose = 'Move West to noon.'
const correct = 'Keep West. Move East to one PM.'
const MiB = 1024 ** 2
const sourceDigest = createHash('sha256')
for (const path of ['run.mjs','../../src/reason.mjs','../../src/route.mjs','../../src/intent.mjs',
  '../../src/engine.mjs','../../src/relay.mjs',
  '../../src/adapters/contract.mjs','../../src/adapters/sqlite.mjs']) {
  sourceDigest.update(readFileSync(new URL(path,import.meta.url)))
}

function quantiles(samples) {
  const ordered = [...samples].sort((a,b)=>a-b)
  const at = pct => Number(ordered[Math.ceil(ordered.length*pct)-1].toFixed(3))
  return ordered.length ? [at(.50),at(.95),at(.99)] : null
}

async function keypad(relay,digits) {
  let response
  for (const digit of digits) response = await relay.receive({type:'dtmf',digit})
  return response
}

async function fixture(path,stages) {
  let modelRequests = 0
  const request = async (url,{body,signal}) => {
    assert.equal(url,'https://api.openai.com/v1/responses')
    const {input} = JSON.parse(body)
    assert.ok([propose,correct].includes(input))
    modelRequests++
    // A fixed synthetic wait lets model requests overlap without any external I/O.
    await delay(15,undefined,{signal})
    const text = JSON.stringify(input === propose
      ? {type:'propose',site:'West',hour:12} : {type:'propose',site:'East',hour:13})
    return {ok:true,json:async()=>({status:'completed',output:[{
      type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text}],
    }]})}
  }
  const open = () => new Relay(new Engine({path,pin:syntheticPin}),(text,signal,context)=>
    reason(text,{...context,apiKey:'offline-fixture',signal,request}))
  const turn = (relay,voicePrompt) => relay.receive({type:'prompt',voicePrompt,last:true})
  const auth = async relay => assert.match(await keypad(relay,syntheticPin),/specific receipt/)
  const time = async (key,callback) => {
    const start = performance.now()
    const value = await callback()
    stages[key].push(performance.now()-start)
    return value
  }
  const first = open()
  let reference
  try {
    await auth(first)
    const west = await time('proposal',()=>turn(first,propose))
    assert.match(west,/Move West .* noon/)
    const stale = west.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')
    await first.receive({type:'interrupt'})
    assert.doesNotMatch(await keypad(first,stale),/^Verified/)
    const east = await time('proposal',()=>turn(first,correct))
    assert.match(east,/Move East .* 1 PM/)
    reference = Number(east.match(/^Reference (\d+)/)[1])
    await first.receive({type:'info',name:'tokensPlayed',value:east})
    const code=east.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')
    const receipt = await time('approve',()=>keypad(first,code))
    assert.match(receipt,/^Verified.*East/)
    assert.doesNotMatch(await keypad(first,code),/^Verified/)
    // The client drops before delivering the successful reply to its user.
  } finally { first.close() }
  await time('redial', async()=>{
    const second = open()
    try {
      await auth(second)
      assert.match(await keypad(second,'*'+reference+'#'),/^Receipt for reference \d+\. East/)
    } finally { second.close() }
  })

  const reader = new DatabaseSync(path,{readOnly:true})
  try {
    const orders = reader.prepare('SELECT site, hour, version FROM orders ORDER BY site').all()
    assert.deepEqual(orders.map(row=>[row.site,row.hour,row.version]),[['East',13,2],['West',10,1]])
    const receipts = reader.prepare('SELECT site,old_hour,new_hour,version,revision FROM receipts').all()
    assert.deepEqual(receipts.map(row=>[row.site,row.old_hour,row.new_hour,row.version,row.revision]),
      [['East',11,13,2,reference]])
    assert.equal(modelRequests,2)
  } finally { reader.close() }
}

async function measure(level) {
  const dir = mkdtempSync(join(tmpdir(),'pourshift-load-'))
  const stages = {proposal:[],approve:[],redial:[],journey:[]}
  const loop = monitorEventLoopDelay({resolution:10})
  const rss = [process.memoryUsage.rss()]
  const sampler = setInterval(()=>rss.push(process.memoryUsage.rss()),10)
  loop.enable()
  try {
    // Arm the timer before the first burst of synchronous database opens.
    await delay(25)
    loop.reset()
    const start = performance.now()
    const cpuStart = process.cpuUsage()
    const utilizationStart = performance.eventLoopUtilization()
    const outcomes = await Promise.allSettled(Array.from({length:level},async (_,index)=>{
      const began = performance.now()
      await fixture(join(dir,index+'.sqlite'),stages)
      stages.journey.push(performance.now()-began)
    }))
    const elapsedMs = performance.now()-start
    const cpu = process.cpuUsage(cpuStart)
    const elu = performance.eventLoopUtilization(utilizationStart).utilization
    rss.push(process.memoryUsage.rss())
    // Let a delayed timer dispatch even when the last commits starved the loop.
    await delay(25)
    const failed = outcomes.flatMap((result,index)=>result.status === 'rejected'
      ? [{session:index,error:result.reason?.message ?? String(result.reason)}] : [])
    return {
      level, completed:level-failed.length, failed,
      latencyMs:Object.fromEntries(Object.entries(stages).map(([key,values])=>[key,quantiles(values)])),
      elapsedMs:Number(elapsedMs.toFixed(3)),
      cpuMs:{user:cpu.user/1000,system:cpu.system/1000},
      cpuPctOneCore:Number(((cpu.user+cpu.system)/10/elapsedMs).toFixed(2)),
      rssMiB:{start:Number((rss[0]/MiB).toFixed(2)),sampledPeak:Number((Math.max(...rss)/MiB).toFixed(2))},
      eventLoop:{samples:loop.count,utilization:Number(elu.toFixed(3)),
        p95Ms:loop.percentile(95)/1e6,maxMs:loop.max/1e6},
    }
  } finally {
    clearInterval(sampler)
    loop.disable()
    rmSync(dir,{recursive:true,force:true})
  }
}

const runs = []
for (const level of levels) runs.push(await measure(level))
console.log(JSON.stringify({
  recordedAt:new Date().toISOString(),node:process.version,platform:process.platform,arch:process.arch,
  availableParallelism:availableParallelism(),sourceSha256:sourceDigest.digest('hex'),
  quantileOrder:['p50','p95','p99'],runs,
},null,2))
if (runs.some(run=>run.failed.length)) process.exitCode=1
