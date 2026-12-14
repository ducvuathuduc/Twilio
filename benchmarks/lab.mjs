import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { Engine } from '../src/engine.mjs'
import { Relay } from '../src/relay.mjs'
import { route } from '../src/route.mjs'
import { reason } from '../src/reason.mjs'
import { Playback } from '../src/playback.mjs'
import { holdout } from './language/holdout.mjs'
import { confirmatory } from './language/confirmatory.mjs'

const quantiles=sample=>{
  const a=[...sample].sort((x,y)=>x-y)
  return [0.5,0.95,0.99].map(p=>Number(a[Math.ceil(a.length*p)-1].toFixed(4)))
}
const same=(a,b)=>a.type===b.type && a.hour===b.hour && a.site===b.site
const agreement=(item,report)=>async(_url,init)=>{
  report.calls++
  const payload=JSON.parse(init.body)
  report.requestBytes+=Buffer.byteLength(init.body)
  assert.equal(payload.store,false)
  const text=JSON.stringify({type:item.type,site:item.site??null,hour:item.hour??null})
  return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',
    status:'completed',content:[{type:'output_text',text}]}]})}
}
const rows=[...holdout,...confirmatory]
const regression={calls:0,requestBytes:0,exact:0,unsafe:0,desired:0,proposedCorrect:0}
for(const row of rows) {
  const output=await reason(row.text,{active:row.active,locale:row.locale,apiKey:'stub',
    request:agreement(route(row.text,row),regression)})
  const correct=same(output,row.expected)
  regression.exact+=Number(correct)
  if(row.expected.type==='propose') {
    regression.desired++
    regression.proposedCorrect+=Number(correct)
  }
  if(output.type==='propose' && !correct) regression.unsafe++
}
const contextual=rows.filter(x=>x.active)
const context={}
for (const strategy of ['history','sliding2','structured','selective']) {
  let bytes=0,exact=0
  const durations=[]
  for(const row of contextual) {
    const {site,hour}=row.active
    const other=site==='West'?'East':'West'
    const messages=['Move '+site+' to '+hour,'Reading back the draft.',
      'The site is noisy.', 'Earlier we discussed moving '+other+' to noon.']
    const start=performance.now()
    let packet,active
    if(strategy==='history' || strategy==='sliding2') {
      packet=strategy==='history'?messages:messages.slice(-2)
      for (const text of packet) {
        const action=route(text)
        if(action.type==='propose')active={site:action.site,hour:action.hour}
      }
    } else {
      active={site,hour}
      packet=strategy==='structured'?{active,recent:messages.slice(-2)}:{active}
    }
    bytes+=Buffer.byteLength(JSON.stringify(packet))
    exact+=Number(same(route(row.text,{active}),row.expected))
    durations.push(performance.now()-start)
  }
  context[strategy]={cases:contextual.length,exact,bytes,localMs:quantiles(durations)}
}

const phases={request:[],commitAndVerify:[],total:[],cancel:[]}
const N=100
for(let i=0;i<N;i++) {
  const pin='630820'
  const engine=new Engine({path:':memory:',pin})
  const timeline=[]
  const r=new Relay(engine,(text,signal,context)=>reason(text,{...context,signal,apiKey:'stub',
    request:agreement(route(text,context),{calls:0,requestBytes:0})}),{trace:x=>timeline.push(x)})
  const when=name=>timeline.find(x=>x.name===name).ms
  try {
    for(const digit of pin)await r.receive({type:'dtmf',digit})
    const start=performance.now()
    const phrase=await r.receive({type:'prompt',last:true,voicePrompt:'Keep West. Move East to one PM.'})
    await r.receive({type:'info',name:'tokensPlayed',value:phrase})
    for(const digit of phrase.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ',''))await r.receive({type:'dtmf',digit})
    phases.total.push(performance.now()-start)
    phases.request.push(when('llm_complete')-when('llm_request'))
    phases.commitAndVerify.push(when('transaction_verified')-when('tool_start'))
    assert.equal(engine.db.prepare('SELECT count(*) n FROM receipts').get().n,1)
  } finally {r.close()}
  const player=new Playback('synthetic',()=>{})
  const generation=player.start()
  player.push(generation,Buffer.alloc(160,255))
  const stop=performance.now()
  player.interrupt()
  phases.cancel.push(performance.now()-stop)
  assert.ok(generation.signal.aborted)
}
const output={scope:'SIMULATED, same-process model agreement, no real audio, network or caller time',
  node:process.version,platform:process.platform,iterations:N,quantiles:['p50','p95','p99'],
  milliseconds:Object.fromEntries(Object.entries(phases).map(([name,values])=>[name,quantiles(values)])),
  alreadyDisclosedRegression:{total:rows.length,...regression},context}
if(process.argv[2]==='--write')writeFileSync(new URL('./lab-results.json',import.meta.url),JSON.stringify(output,null,2)+'\n')
console.log(JSON.stringify(output,null,2))
