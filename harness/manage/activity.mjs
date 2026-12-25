import {randomUUID} from 'node:crypto'
import {businessSyncStatus,reconcileHubSpot} from '../../src/business-sync.mjs'
import {createMonitoring} from './monitoring.mjs'

// In-memory session metadata only. No phone numbers, transcripts, PINs or API credentials.
export function createActivity(env,clock=Date.now,monitorFile) {
  const monitoring=createMonitoring(monitorFile,clock)
  const calls=[]
  function start(agent) {
    const startTime=clock()
    const row={id:randomUUID(),agent,channel:'Browser',startedAt:new Date(startTime).toISOString(),
      endedAt:null,status:'active',turns:0,elapsedMs:0,timings:[]}
    calls.unshift(row)
    if(calls.length>100)calls.pop()
    let authenticated=false,failed=false
    return {
      measure(metric) {
        if (metric?.stage!=='voice_turn'||row.endedAt||row.timings.length>=16)return
        const fields=['endpointMs','sttTailMs','decisionMs','ttsFirstMs','lastVoicedToEnqueueMs']
        if(fields.every(k=>Number.isSafeInteger(metric[k]) && metric[k]>=0 && metric[k]<=240000)){
          row.timings.push(Object.fromEntries(fields.map(k=>[k,metric[k]])))
        }
      },
      record({type,reason}) {
        if(type==='authenticated') authenticated=true
        if(type==='turn' && reason==='final')row.turns++
        if(type==='error' || type==='locked')failed=true
      },
      end(code) {
        if (row.endedAt) return
        const now=clock()
        row.endedAt=new Date(now).toISOString()
        row.elapsedMs=Math.max(0,now-startTime)
        row.status=failed || code===1011?'failed':!authenticated?'rejected':code===1006?'abandoned':'completed'
        try {monitoring.observe(row)} catch {row.monitorError=true}
      }
    }
  }
  function snapshot() {
    const {providers,sync}=businessSyncStatus(env)
    const voice=[
      ['twilio','Twilio',env.TWILIO_AUTH_TOKEN && env.TWILIO_ACCOUNT_SID,'Signed inbound calls'],
      ['cartesia','Cartesia',env.CARTESIA_API_KEY,'Speech recognition and voice'],
      ['openai','OpenAI',env.OPENAI_API_KEY,'Intent and approved answers']
    ].map(([id,name,key,detail])=>({id,name,configured:Boolean(key),detail:key?detail:'Configuration required'}))
    return {scope:'local',providers:[...voice,...providers],sync,calls:calls.map(row=>({
      ...row,timings:row.timings.map(value=>({...value})),
      elapsedMs:row.endedAt?row.elapsedMs:Math.max(0,clock()-Date.parse(row.startedAt))
    }))}
  }
  return {start,snapshot,monitoring,reconcile:input=>reconcileHubSpot(env,input)}
}
