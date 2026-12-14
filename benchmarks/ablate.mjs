// Counterfactuals run only against a fresh local in-memory desk; no network, live adapter or public flag.
import assert from 'node:assert/strict'
import { Engine } from '../src/engine.mjs'
import { route } from '../src/route.mjs'
import { holdout } from './language/holdout.mjs'
import { confirmatory } from './language/confirmatory.mjs'

const ordered=[...holdout,...confirmatory]
const slotOk=(candidate,target)=>candidate.type===target.type && candidate.site===target.site && candidate.hour===target.hour
const repairs=ordered.filter(row=>/restart|self-repair/.test(row.family))
const context=ordered.filter(row=>row.active)
const correct=(items,fn)=>items.filter(row=>slotOk(fn(row),row.expected)).length
const language={
  context:{n:context.length,full:correct(context,r=>route(r.text,r)),without:correct(context,r=>route(r.text))},
  corrections:{n:repairs.length,full:correct(repairs,r=>route(r.text,r)),
    firstClauseOnly:correct(repairs,r=>route(r.text.split(/[,;!?]|\. /)[0],r))}
}
const controls=['binding','recovery','verification']
const measurements={}
for(const feature of controls){
  const scores=[]
  for(const enabled of [true,false]){
    let passed=0
    for (const site of ['West','East']) for (const hour of [12,13,14]) {
      const pin='402617'
      const db=new Engine({pin,path:':memory:'})
      try {
        db.step({type:'auth',pin})
        const proposal=(site,hour)=>db.step({type:'propose',site,hour,source:'synthetic'})
        const draft=proposal(site,hour)
        const approve=(code,fault)=>db.step({type:'confirm',code,fault})
        const count=()=>db.db.prepare('SELECT count(*) n FROM receipts').get().n
        if(feature==='binding'){
          const next=proposal(site==='West'?'East':'West',hour)
          // An unbound yes proxy translates old approval to the latest draft regardless of what was read.
          approve(enabled?draft.code:next.code)
          passed+=Number(count()===0)
        } else if(feature==='recovery'){
          const outcome=approve(draft.code,'lostAck')
          assert.equal(outcome.status,'unknown')
          db.step({type:'disconnect'})
          db.step({type:'auth',pin})
          const read=enabled?db.step({type:'status',revision:draft.revision}):outcome
          passed+=Number(read.status==='verified' && read.receipt.site===site && count()===1)
        } else {
          const outcome=approve(draft.code,'afterWrite')
          // Reporting on dispatch instead of outcome incorrectly claims a rolled-back write.
          const announced=enabled ? outcome.status==='committed' && !!outcome.receipt : true
          passed+=Number(announced===(count()===1))
        }
      } finally {db.close()}
    }
    scores.push(passed)
  }
  measurements[feature]={n:6,guarded:scores[0],counterfactual:scores[1]}
  assert.deepEqual(scores,[6,0])
}
console.log(JSON.stringify({scope:'Offline probes, seen text + harness counterfactuals; not independent field outcomes',language,measurements},null,2))
