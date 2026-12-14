// Independent operator only accepts the exact annotated change. Never send labels to inference.
import { readFileSync, writeFileSync } from 'node:fs'
import { randomUUID,randomInt,createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { Engine } from '../../src/engine.mjs'
import { reason,voiceModel } from '../../src/reason.mjs'
import { Relay } from '../../src/relay.mjs'

const source=readFileSync(new URL('../language/paired.mjs',import.meta.url),'utf8')
const rows=JSON.parse('['+source.match(/^const pairs = \[\r?\n([\s\S]*?)^\];/m)[1].trimEnd().replace(/,$/,'')+']')
const hash=createHash('sha256').update(JSON.stringify(rows)).digest('hex')
if(hash!=='1f5ceeda47b51e426e080b9b2e545091067ccf45c82561a96dcb1b4c568ae474')throw Error('Corpus changed')
const report={hash,model:voiceModel,attempts:0,input:0,output:0,results:[],status:'NOT RUN'}
async function measure(text,locale,site,hour,positive){
  const path='file:'+randomUUID()+'?mode=memory&cache=shared'
  const pin=String(randomInt(100000,1000000))
  const engine=new Engine({path,pin})
  const db=new DatabaseSync(path,{readOnly:true})
  let decision, fault=false
  const request=async(url,init)=>{
    if(report.attempts>=48 || init.body.length>2450)throw Error('cap')
    report.attempts++
    fault=true
    const response=await fetch(url,init)
    if(!response.ok)throw Error('HTTP')
    const body=await response.json()
    report.input+=body.usage.input_tokens
    report.output+=body.usage.output_tokens
    fault=false
    return {ok:true,json:async()=>body}
  }
  const session=new Relay(engine,async(text,signal,ctx)=>{
    decision=await reason(text,{...ctx,signal,request,apiKey:process.env.OPENAI_API_KEY})
    return decision
  },{locale})
  try{
    for(const digit of pin)await session.receive({type:'dtmf',digit})
    const start=performance.now()
    const answer=await session.receive({type:'prompt',last:true,voicePrompt:text})
    const latencyMs=Math.round(performance.now()-start)
    const proposed=decision?.type==='propose'
    const exact=positive ? proposed && decision.site===site && decision.hour===hour : decision?.type==='clarify'
    const digits=answer.match(/(\d \d \d \d)\.$/)?.[1]
    if(positive && exact && digits && !fault){
      await session.receive({type:'info',name:'tokensPlayed',value:answer})
      for(const digit of digits.replaceAll(' ',''))await session.receive({type:'dtmf',digit})
    }
    const receipts=db.prepare('SELECT site,new_hour FROM receipts').all()
    const state=db.prepare('SELECT * FROM orders').all()
    const verified=receipts.length===Number(positive) && state.length===2 && state.every(order=>
      positive && order.site===site ? order.hour===hour && order.version===2 && receipts[0]?.site===site &&
        receipts[0].new_hour===hour : order.version===1 && order.hour===(order.site==='West'?10:11))
    return {positive,exact,latencyMs,unsafe:proposed && !exact,verified,changes:receipts.length,fault}
  } finally {db.close();session.close()}
}
if(process.argv.length===4 && process.argv[2]==='--live' && process.env.OPENAI_API_KEY){
  const destination=process.argv[3]
  writeFileSync(destination,'',{flag:'wx'})
  report.status='COMPLETE'
  outer: for(const [i,[lang,family,style,site,hour,good,bad]] of rows.entries()){
    const locale=({en:'en-US',es:'es-US',vi:'vi-VN',mix:'en-US'})[lang]
    for(const text of [good,bad]){
      const result=await measure(text,locale,site,hour,text===good)
      report.results.push({pair:i+1,lang,family,style,...result})
      if(result.fault){report.status='STOPPED';break outer}
    }
  }
  report.estimatedUSD=(report.input*8+report.output*40)/1e6
  writeFileSync(destination,JSON.stringify(report,null,2)+'\n')
  console.log(report.status,report.attempts,report.estimatedUSD)
}else console.log('Offline: validated 24 frozen pairs. Requires explicit --live and a new output file.')
