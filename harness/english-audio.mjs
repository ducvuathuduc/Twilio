// Opt-in Cartesia replay of fictional public-service prompts. No dialling or microphone.
import {englishFieldCases,englishFieldProfile} from './english-field.mjs'
import {createCartesiaLab,STOCK_VOICES} from '../src/cartesia.mjs'
import {KnowledgeSession} from '../src/knowledge-session.mjs'
import {createLookup} from '../src/knowledge.mjs'
import {MediaCall} from '../src/media-call.mjs'
import {randomInt,createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'

const caller=[STOCK_VOICES.keith,STOCK_VOICES.skylar,STOCK_VOICES.quickstart]
async function exercise(lab,fixture,index){
  const {industry,text,prior,expected}=fixture
  const profile=englishFieldProfile(industry)
  const {audio}=await lab.synthesize({text,voice:caller[index%caller.length]})
  const pin=String(randomInt(100000,1000000))
  let guidance,reply,firstSignal,firstPacket,metric,marked=false,cleared=false
  const session=new KnowledgeSession({assistant:profile,locale:'en-US',pin,customerCare:'browser',clarification:true,
    lookup:createLookup({fastPhrasing:true}),observe:e=>{if(e.type==='service_guidance')guidance=e.intent}})
  for(const digit of pin)await session.receive({type:'dtmf',digit})
  let replay=false
  const speech={...lab,openVoice(){
    const line=lab.openVoice()
    return {...line,synthesize:options=>{
      if(replay)reply=options.text
      return line.synthesize(options)
    }}
  }}
  const streamSid='offline-input'
  const call=new MediaCall(streamSid,session,speech,packet=>{
    if(!replay)return
    if(packet.event==='clear')cleared=true
    if(packet.event==='mark')marked=true
    if(packet.event==='media'){
      firstPacket??=performance.now()
      if(Buffer.from(packet.media.payload,'base64').some(n=>(n&127)<0x70))firstSignal??=performance.now()
    }
  },e=>{if(e.stage==='voice_turn')metric=e},undefined,{responsiveEndpoint:true,quickCommands:true})
  try{
    if(prior){
      const earlier=await session.receive({type:'prompt',last:true,voicePrompt:prior})
      await call.greet(earlier)
    }
    replay=true
    const bytes=Buffer.concat([audio,Buffer.alloc(8000,255)])
    const start=performance.now()
    for(let i=0;i<bytes.length&&!marked;i+=160){
      await wait(Math.max(0,start+i/8-performance.now()))
      await call.receive({streamSid,event:'media',media:{track:'inbound',payload:bytes.subarray(i,i+160).toString('base64')}})
    }
    const answer=profile.entries.find(e=>e.question===expected.question)?.answer
    const fallback=reply===profile.fallback
    const matches=expected.type==='answer'?!!answer&&reply===answer:expected.type==='guidance'?guidance===expected.intent:fallback
    const suggested=reply?.startsWith('Is this the question you meant? ') &&
      profile.entries.find(e=>reply.endsWith(e.question))
    const outcome=!marked||!metric||firstSignal===undefined?'missing':prior&&!cleared?'stale':matches?'correct':suggested?(expected.type==='answer'&&suggested.answer===answer?'clarification':'wrong-topic'):fallback?'fallback':'incorrect'
    return {outcome,cleared,signalMs:metric&&firstSignal!==undefined?metric.lastVoicedToEnqueueMs+Math.round(firstSignal-firstPacket):null,metric}
  }finally{call.close()}
}
async function run(file){
  const report={scope:'Paced 8 kHz simulated callers; Cartesia STT and TTS, local approved answers, no PSTN. Interruptions use queued playback.',fingerprint:createHash('sha256').update(JSON.stringify(englishFieldCases)).digest('hex'),rows:[]}
  writeFileSync(file,JSON.stringify(report),{flag:'wx'})
  let cursor=0
  const workers=Array.from({length:4},async()=>{
    const lab=createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY,creditLimit:10000})
    let failures=0
    while(cursor<englishFieldCases.length&&failures<3){
      const index=cursor++,fixture=englishFieldCases[index]
      const row={id:fixture.id,industry:fixture.industry,scenario:fixture.scenario,expected:fixture.expected.type}
      try{Object.assign(row,await exercise(lab,fixture,index));failures=0}
      catch{row.outcome='provider-error';failures++}
      report.rows.push(row)
      writeFileSync(file,JSON.stringify(report,null,2))
    }
    return lab.usage()
  })
  report.usage=await Promise.all(workers)
  writeFileSync(file,JSON.stringify(report,null,2))
  console.log(report.rows.length,Object.entries(Object.groupBy(report.rows,r=>r.outcome)).map(([k,v])=>[k,v.length]))
  if(report.rows.length!==englishFieldCases.length||report.rows.some(r=>r.outcome!=='correct'))process.exitCode=1
}
if(process.argv[2]==='--live'&&/^[a-z0-9-]+\.json$/.test(process.argv[3])&&process.env.CARTESIA_API_KEY)
  await run('artifacts/'+process.argv[3])
else console.log('Requires --live, a fresh filename and authorization for up to 40,000 Cartesia credits.')
