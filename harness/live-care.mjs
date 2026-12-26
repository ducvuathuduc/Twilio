// Optional paced Cartesia check. No telephony, customer recordings or external writes.
import {randomInt} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {createCartesiaLab,localizedVoices} from '../src/cartesia.mjs'
import {KnowledgeSession} from '../src/knowledge-session.mjs'
import {createLookup} from '../src/knowledge.mjs'
import {MediaCall} from '../src/media-call.mjs'
import {catalog} from './manage/catalog.mjs'

async function run(file,quick){
  const rows=[]
  writeFileSync(file,'[]',{flag:'wx'})
  const lab=createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY,creditLimit:3000})
  const profile=catalog.find(p=>p.industry==='telecom'&&p.language==='vi')
  const script=[
    [profile.entries[0].question,'faq'],
    ['Tôi muốn gửi khiếu nại về dịch vụ.','complaint'],
    ['Cho tôi biết số dư tài khoản được không?','private-account'],
    ['Mình có góp ý về dịch vụ.','feedback'],
    ['Cho mình gặp nhân viên nhé.','human']
  ]
  const clips=[]
  for(const [text] of script)clips.push((await lab.synthesize({text,language:'vi',voice:localizedVoices.vi})).audio)
  const pin=String(randomInt(100000,1000000))
  let result,mark,bytes,latency
  const lookup=createLookup({fastPhrasing:true})
  const session=new KnowledgeSession({assistant:{...profile,greeting:'Xin chào.',fallback:'Mình chưa nghe rõ. Bạn nói lại nhé.'},
    pin,locale:'vi-VN',customerCare:'browser',observe:event=>{if(event.type==='service_guidance')result=event.intent},
    lookup:async(...args)=>{
      const answer=await lookup(...args)
      result=!answer.matched?'fallback':answer.answer===profile.entries[0].answer?'faq':'wrong'
      return answer
    }})
  for(const digit of pin)await session.receive({type:'dtmf',digit})
  const streamSid='telecom'
  const call=new MediaCall(streamSid,session,lab,frame=>{
    if(frame.event==='mark')mark=frame.mark
    if(frame.event==='media')bytes+=Buffer.byteLength(frame.media.payload,'base64')
  },event=>{if(event.stage==='voice_turn')latency=event},undefined,{responsiveEndpoint:quick,quickCommands:quick})
  const start=performance.now()
  try{
    for(const [i,clip] of clips.entries()){
      result='missing';mark=null;latency=null;bytes=0
      const begin=performance.now()
      const audio=Buffer.concat([clip,Buffer.alloc(7200,255)])
      for(let j=0;j<audio.length&&!mark;j+=160){
        await wait(Math.max(0,begin+j/8-performance.now()))
        await call.receive({event:'media',streamSid,media:{track:'inbound',payload:audio.subarray(j,j+160).toString('base64')}})
      }
      if(mark){
        await wait(bytes/8)
        await call.receive({event:'mark',streamSid,mark})
      }
      rows.push({expected:script[i][1],result,latency,replyMs:bytes/8,elapsedMs:Math.round(performance.now()-start)})
      writeFileSync(file,JSON.stringify(rows,null,2))
    }
  }finally{call.close()}
  console.log(rows)
}
if(process.argv[2]==='--live'&&/^[-a-z0-9]+\.json$/.test(process.argv[3])&&process.env.CARTESIA_API_KEY)
  await run('artifacts/'+process.argv[3],process.argv.includes('--quick'))
else console.log('Not run. Requires --live, provider approval and a fresh filename.')
