import {randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,renameSync} from 'node:fs'

function fail(code) {throw Object.assign(Error(code),{code})}
const metrics=new Set(['latencyMs','durationMs','failedCalls'])

export function createMonitoring(file,clock=Date.now) {
  let state={revision:0,rules:[],issues:[]}
  if(file){
    try {state=JSON.parse(readFileSync(file,'utf8'))}
    catch(error){if(error.code!=='ENOENT')throw error}
  }

  function snapshot() {
    return structuredClone({...state,unread:state.issues.filter(issue=>!issue.acknowledged).length})
  }
  function commit(next) {
    if(file){
      const temp=file+'.'+randomUUID()+'.tmp'
      writeFileSync(temp,JSON.stringify(next),{flag:'wx',mode:0o600})
      renameSync(temp,file)
    }
    state=next
  }
  function save({revision,rules}) {
    if (revision!==state.revision)fail('stale_revision')
    if (!Array.isArray(rules) || rules.length>30)fail('invalid_configuration')
    const ids=new Set()
    const next=rules.map(item=>{
      if(!item || typeof item.name!=='string' || !item.name.trim() || item.name.length>80 ||
        !metrics.has(item.metric) || typeof item.enabled!=='boolean' ||
        !Number.isInteger(item.threshold) || item.threshold<1 || item.threshold>86400000 ||
        (item.metric==='failedCalls' && item.threshold!==1))fail('invalid_configuration')
      const id=item.id===undefined?randomUUID():item.id
      if(ids.has(id) || (item.id!==undefined && !state.rules.some(rule=>rule.id===id)))fail('invalid_configuration')
      ids.add(id)
      return {id,name:item.name.trim(),metric:item.metric,threshold:item.threshold,enabled:item.enabled}
    })
    commit({...state,revision:revision+1,rules:next})
    return snapshot()
  }
  function acknowledge({id}){
    if(!state.issues.some(issue=>issue.id===id))fail('invalid_configuration')
    commit({...state,issues:state.issues.map(issue=>issue.id===id?{...issue,acknowledged:true}:issue)})
    return snapshot()
  }
  // At most one issue per rule and completed session. Store only the worst
  // measured reply for the call. Never retain transcript, audio, or credentials.
  function observe(call){
    const values={
      latencyMs:Math.max(0,...call.timings.map(turn=>turn.lastVoicedToEnqueueMs)),
      durationMs:call.elapsedMs,
      failedCalls:call.status==='failed'?1:0
    }
    const triggered=state.rules.filter(rule=>rule.enabled && values[rule.metric]>=rule.threshold)
      .map(rule=>({id:randomUUID(),ruleId:rule.id,ruleName:rule.name,metric:rule.metric,
        value:values[rule.metric],threshold:rule.threshold,agent:call.agent,
        at:new Date(clock()).toISOString(),acknowledged:false}))
    if(triggered.length)commit({...state,issues:[...triggered,...state.issues].slice(0,200)})
  }
  return {snapshot,save,acknowledge,observe}
}
