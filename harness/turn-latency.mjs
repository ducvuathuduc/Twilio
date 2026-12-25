// Paired Cartesia loopback, including the actual dispatch compiler and readback.
// Synthetic input only. Never approve, log spoken codes, record or dial.
import {randomInt} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {createCartesiaLab,STOCK_VOICES,localizedVoices} from '../src/cartesia.mjs'
import {Engine} from '../src/engine.mjs'
import {Relay} from '../src/relay.mjs'
import {reason} from '../src/reason.mjs'
import {MediaCall} from '../src/media-call.mjs'

async function probe(lab,audio,responsiveEndpoint,correction,{locale='en-US',quickCommands=responsiveEndpoint}={}) {
  const pin=String(randomInt(100000,1000000))
  const engine=new Engine({path:':memory:',pin})
  const row={locale,responsiveEndpoint,quickCommands,correction,modelCalls:0,status:'incomplete'}
  let last,firstSignal,firstPacket
  const relay=new Relay(engine,(text,signal,context)=>reason(text,{...context,signal,
    apiKey:process.env.OPENAI_API_KEY,fastDirect:true,directRequests:true,
    request:(...args)=>{row.modelCalls++;return fetch(...args)}}),{
    locale,conciseVoice:true,phoneReadback:true,observe:event=>{if(event.type==='awaiting_approval')last=event}
  })
  const media=new MediaCall('sample',relay,lab,frame=>{
    if(frame.event==='media')firstPacket??=performance.now()
    if(frame.event==='media' && firstSignal===undefined &&
      Buffer.from(frame.media.payload,'base64').some(byte=>(byte&127)<0x7c))firstSignal=performance.now()
  },event=>{if(event.stage==='voice_turn')row.timing=event},undefined,{responsiveEndpoint,quickCommands})
  try{
    for(const digit of pin)await relay.receive({type:'dtmf',digit})
    if(correction){
      await relay.receive({type:'prompt',last:true,voicePrompt:'Move West to noon.'})
      if(last?.site!=='West'||last.newHour!==12)throw Error('Initial state')
      last=undefined
    }
    const start=performance.now()
    const tail=Buffer.concat([audio,Buffer.alloc(6400,255)])
    for(let i=0;i<tail.length;i+=160){
      await wait(Math.max(0,start+i/8-performance.now()))
      await media.receive({event:'media',streamSid:'sample',media:{track:'inbound',payload:tail.subarray(i,i+160).toString('base64')}})
      if(firstSignal!==undefined)break
    }
    if(engine.db.prepare('SELECT COUNT(*) AS n FROM receipts').get().n!==0)throw Error('Unexpected write')
    if(last?.site===(correction?'East':'West') && last.newHour===(correction?13:12) &&
       last.revision===(correction?2:1) && firstSignal && row.timing){
      row.status='correct_proposal'
      row.signalFromLastVoiceMs=row.timing.lastVoicedToEnqueueMs+Math.round(firstSignal-firstPacket)
      row.firstSignalAfterClipMs=Math.round(firstSignal-start-audio.length/8)
    }else row.status='no_matching_proposal'
    return row
  }finally{media.close()}
}

async function run(file,extended=false,paired=false,locale='en-US'){
  const sequence=extended ? [false,true,true,true,true,false,true,true,true,true,false,true,true,true,true,false] : [false,true,true,false]
  const lab=createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY,creditLimit:extended?4800:2500})
  const rows=[]
  writeFileSync(file,'[]',{flag:'wx'})
  for(const correction of (locale==='vi-VN'?[false]:[false,true])){
    const text=correction?'Actually, move East to one PM.':'Move West to noon.'
    const {audio}=await lab.synthesize(locale==='vi-VN'
      ? {text:'Đổi West sang mười hai giờ trưa.',language:'vi',voice:localizedVoices.vi}
      : {text,voice:STOCK_VOICES.keith})
    for(const responsive of sequence){
      const row=await probe(lab,audio,paired||responsive,correction,{quickCommands:responsive,locale})
      rows.push(row)
      writeFileSync(file,JSON.stringify(rows,null,2))
      console.log(row.status,correction,responsive,row.timing?.lastVoicedToEnqueueMs,row.modelCalls)
      if(row.status!=='correct_proposal')process.exitCode=1
    }
  }
}

const [mode,name]=process.argv.slice(2)
if(mode==='--live'&&/^[-a-z0-9]+\.json$/.test(name)&&process.env.OPENAI_API_KEY&&process.env.CARTESIA_API_KEY)
  await run('artifacts/'+name,process.argv.includes('--extended'),process.argv.includes('--paired'),process.argv.includes('--vi')?'vi-VN':'en-US')
else console.log('Not run. Requires --live, new filename and provider authorization.')
