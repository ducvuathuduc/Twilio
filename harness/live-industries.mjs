import {withPreparedVoice} from './handset/prepared-voice.mjs'
// Paced Cartesia STT/TTS through a private MediaCall, with synthetic callers.
import {randomInt} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {createCartesiaLab,localizedVoices} from '../src/cartesia.mjs'
import {KnowledgeSession} from '../src/knowledge-session.mjs'
import {createLookup} from '../src/knowledge.mjs'
import {MediaCall} from '../src/media-call.mjs'
import {catalog} from './manage/catalog.mjs'

const cases=[
  ['retail','faq'],
  ['logistics','faq'],
  ['bike','faq'],
  ['automotive','faq'],
  ['education','faq'],
  ['telecom','complaint','Tôi muốn gửi khiếu nại về dịch vụ.'],
  ['hotel','feedback','Mình có góp ý về dịch vụ.'],
  ['home-services','human','Cho mình gặp nhân viên nhé.']
]

async function probe(lab,profile,clip,expected,optimized){
  const pin=String(randomInt(100000,1000000))
  const lookup=createLookup({fastPhrasing:true})
  const streamSid='synthetic-care'
  let intent='missing',mark,bytes=0,timing
  const session=new KnowledgeSession({
    assistant:{...profile,greeting:'Xin chào.',fallback:'Mình chưa nghe rõ. Bạn nói lại nhé.'},
    pin,locale:'vi-VN',customerCare:'browser',
    observe(event){
      if(event.type==='service_guidance')intent=event.intent
    },
    async lookup(...args){
      const reply=await lookup(...args)
      if(!reply.matched)intent='fallback'
      else intent=reply.answer===profile.entries[0].answer?'faq':'other-faq'
      return reply
    }
  })
  const prepared=optimized&&process.argv.includes('--prepared')
  const call=new MediaCall(streamSid,session,prepared?withPreparedVoice(lab):lab,frame=>{
    if(frame.event==='media')bytes+=Buffer.byteLength(frame.media.payload,'base64')
    if(frame.event==='mark')mark=frame.mark
  },event=>{
    if(event.stage==='voice_turn')timing=event
  },undefined,{responsiveEndpoint:optimized,quickCommands:optimized})
  try{
    for(const digit of pin)await session.receive({type:'dtmf',digit})
    const trailing=8000+(160-clip.length%160)%160
    const audio=Buffer.concat([clip,Buffer.alloc(trailing,255)])
    const start=performance.now()
    for(let i=0;i<audio.length&&!mark;i+=160){
      await wait(Math.max(0,start+i/8-performance.now()))
      await call.receive({event:'media',streamSid,media:{track:'inbound',payload:audio.subarray(i,i+160).toString('base64')}})
    }
    if(mark){
      await wait(bytes/8)
      await call.receive({event:'mark',streamSid,mark})
    }
    return {industry:profile.industry,expected,intent,optimized,prepared,
      correct:Boolean(mark&&intent===expected),timing:timing??null,
      replyMs:bytes/8,elapsedMs:Math.round(performance.now()-start)}
  }finally{call.close()}
}

async function run(file,paired){
  const report={
    scope:'Paced synthetic Vietnamese speech, real Cartesia STT/TTS, estimated playout acknowledgement. Provider loopback, no Twilio transport.',
    rows:[]
  }
  writeFileSync(file,JSON.stringify(report),{flag:'wx'})
  const lab=createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY,creditLimit:3000})
  for(const [index,[industry,expected,question]] of cases.entries()){
    const profile=catalog.find(p=>p.industry===industry&&p.language==='vi')
    const {audio}=await lab.synthesize({text:question??profile.entries[0].question,language:'vi',voice:localizedVoices.vi})
    const modes=paired?(index%2?[true,false]:[false,true]):[true]
    for(const optimized of modes){
      report.rows.push(await probe(lab,profile,audio,expected,optimized))
      report.elapsedMs=report.rows.reduce((total,row)=>total+row.elapsedMs,0)
      writeFileSync(file,JSON.stringify(report,null,2))
    }
  }
  console.log(JSON.stringify(report,null,2))
  if(report.rows.some(row=>!row.correct))process.exitCode=1
}

if(process.argv[2]==='--live'&&/^[a-z0-9-]+\.json$/.test(process.argv[3])&&process.env.CARTESIA_API_KEY)
  await run('artifacts/'+process.argv[3],process.argv[4]==='--paired')
else console.log('Not run. Requires --live, provider approval and a fresh filename.')
