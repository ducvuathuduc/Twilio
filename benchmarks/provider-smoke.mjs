import { randomInt, randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { Engine } from '../src/engine.mjs'
import { reason, voiceModel } from '../src/reason.mjs'
import { Relay } from '../src/relay.mjs'
import { Playback } from '../src/playback.mjs'
import { modelTurns } from './model.mjs'
import { createCartesiaLab, SONIC_MODEL, INK_MODELS } from '../src/cartesia.mjs'

// Separate provider probe. No phone, no live business backend, no external order identifiers.
export async function exercise({lab,apiKey,request=fetch}) {
  const report={status:'STOPPED',stage:'caller-tts',writes:0,modelCalls:0,inputTokens:0,outputTokens:0,
    tts:SONIC_MODEL,stt:INK_MODELS.stable,llm:voiceModel,toolModel:'gpt-5.4-mini-2026-03-17',usage:[],
    scope:'one synthetic correction, simulated playback and DTMF, in-memory SQLite with independent readback'}
  const clock=performance.now()
  const pin=String(randomInt(100000,1000000))
  const path='file:'+randomUUID()+'?mode=memory&cache=shared'
  const engine=new Engine({path,pin})
  const reader=new DatabaseSync(path,{readOnly:true})
  const measured=async (url,init)=>{
    if(report.modelCalls>=2 || !apiKey || init.body.length>2400)throw Error('Model request budget')
    report.modelCalls++
    const start=performance.now()
    const response=await request(url,init)
    if(!response.ok) { report.httpStatus=response.status; throw Error('Model unavailable') }
    const data=await response.json()
    report['model'+report.modelCalls+'Ms']=performance.now()-start
    if(!Number.isInteger(data.usage?.input_tokens) || !Number.isInteger(data.usage?.output_tokens))throw Error('Missing usage')
    report.inputTokens+=data.usage.input_tokens
    report.outputTokens+=data.usage.output_tokens
    report.usage.push({model:JSON.parse(init.body).model,input:data.usage.input_tokens,output:data.usage.output_tokens})
    return {ok:true,json:async()=>data}
  }
  const session=new Relay(engine,(text,signal,ctx)=>reason(text,{...ctx,signal,apiKey,request:measured}))
  try {
    for(const digit of pin)await session.receive({type:'dtmf',digit})
    const input=await lab.synthesize({text:'Keep West. Move East to one PM.'})
    report.callerTts=input.timing
    report.stage='transcription'
    const stt=await lab.transcribe({audio:input.audio})
    report.sttTiming=stt.timing
    if(!stt.text || stt.text.length>320)return report
    report.stage='proposal'
    const reply=await session.receive({type:'prompt',voicePrompt:stt.text,last:true})
    if(!/^Reference 1\. Move East from 11 AM to 1 PM /.test(reply))return report
    report.stage='readback'
    const player=new Playback('lab',()=>{})
    const current=player.start()
    const speech=await lab.synthesize({text:reply,onChunk:chunk=>player.push(current,chunk),signal:current.signal})
    report.replyTts=speech.timing
    report.replyReadyMs=performance.now()-clock
    if(!player.finish(current) || !player.ack(current.name))return report
    // An independent function-call sample is a comparison only; neither model may commit.
    report.stage='tool-comparison'
    const rows=[{id:'probe',steps:[{event:{type:'auth',pin:'719264'}},{event:{type:'propose'},say:stt.text}]}]
    const tool=(await modelTurns(rows,apiKey,measured)).get('probe/1')
    if(tool.type!=='propose' || tool.site!=='East' || tool.hour!==13)return report
    report.stage='approval'
    await session.receive({type:'info',name:'tokensPlayed',value:reply})
    for(const digit of reply.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ',''))await session.receive({type:'dtmf',digit})
    report.stage='recovery'
    engine.step({type:'disconnect'})
    const verified=reader.prepare("SELECT r.id FROM receipts r JOIN orders o ON o.site=r.site AND o.hour=r.new_hour AND o.version=r.version WHERE r.site='East' AND r.old_hour=11 AND r.new_hour=13 AND r.version=2 AND r.revision=1").get()
    report.unchangedWest=!!reader.prepare("SELECT 1 FROM orders WHERE site='West' AND hour=10 AND version=1").get()
    const redial=new Engine({path,pin})
    try {
      const lookup={type:'status',revision:1}
      if(redial.step(lookup).status!=='denied')return report
      redial.step({type:'auth',pin})
      report.recovered=!!verified && redial.step(lookup).receipt?.id===verified.id
    } finally {redial.close()}
    if(report.recovered && report.unchangedWest && reader.prepare('SELECT count(*) n FROM receipts').get().n===1){
      report.stage='verified'
      report.status='VERIFIED SYNTHETIC FLOW'
    }
  } catch {
    report.status='STOPPED'
  } finally {
    report.writes=reader.prepare('SELECT count(*) n FROM receipts').get().n
    report.reservation=lab.usage()
    report.elapsedMs=performance.now()-clock
    session.close()
    reader.close()
  }
  return report
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const live=process.argv.length===3 && process.argv[2]==='--live'
  const apiKey=process.env.OPENAI_API_KEY
  if(!live || !process.env.CARTESIA_API_KEY || !apiKey){
    console.log('NOT RUN. Requires explicit --live, two scoped credentials and approved usage.')
    if(live)process.exitCode=1
  }else{
    try {
      const result=await exercise({lab:createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY}),apiKey})
      console.log(JSON.stringify(result,null,2))
      if(result.status==='STOPPED')process.exitCode=1
    }catch{
      console.error('Provider probe stopped. Verify credentials and approved service access.')
      process.exitCode=1
    }
  }
}
