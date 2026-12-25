// Optional local replay over public, licensed fixtures. No provider traffic.
// The time axis is an 8 kHz packet cursor, not a real listener's clock.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {MediaCall} from '../src/media-call.mjs'
import {matchedCorpus,telephoneAudio} from './human-speech.mjs'

const read=path=>JSON.parse(readFileSync(path,'utf8'))
const folder='artifacts/human-wave'
const clips=matchedCorpus(folder)
const index=read(folder+'/clips.json')
const queued=clips.find(clip=>clip.id==='en_ie-3').audio

async function replay({audio,language},pauseMs,protectedTurn) {
  let cursor=0,cleared=null,revoked=null,overrun=false,turns=0
  const session={
    locale:{en:'en-US',vi:'vi-VN',es:'es-US'}[language],authenticated:true,pauseMs,
    awaitingApproval:protectedTurn,awaitingReceipt:false,voiceSpeed:1,
    async receive(event){
      if(event.type==='interrupt'){
        revoked??=cursor/8
        this.awaitingApproval=false
      }
      if(event.type==='prompt')turns++
      return ''
    },
    close(){}
  }
  const call=new MediaCall('local',session,{
    async synthesize({onChunk}){onChunk(queued)},
    async transcribeStream({frames}){
      for await(const chunk of frames)if(!chunk.length)throw Error('Empty packet')
      return {text:''}
    }
  },frame=>{
    if(frame.event==='clear')cleared??=cursor/8
  },event=>{if(event.stage==='input_too_long')overrun=true},undefined,{responsiveEndpoint:true})
  try{
    await call.greet('Queued playback fixture')
    const input=Buffer.concat([audio,Buffer.alloc(8*(pauseMs+200),255)])
    for(;cursor<input.length;cursor+=160)await call.receive({
      streamSid:'local',event:'media',media:{track:'inbound',payload:input.subarray(cursor,cursor+160).toString('base64')}
    })
    return {cleared,revoked,turns,overrun}
  }finally{call.close()}
}

const playback=[]
for(const clip of clips){
  const {id,condition}=clip
  const onset=index.find(row=>row.id===id && row.condition==='clean').approximateSpeechStartMs
  playback.push({id,condition,onset,...await replay(clip,600,true)})
}
const restarts=[]
for(const {row,sha} of read('artifacts/natural-stutter/transcripts.json')){
  if(!Number.isSafeInteger(row))throw Error('Unexpected fixture')
  const path='artifacts/natural-stutter/ami-'+row+'.wav'
  if(createHash('sha256').update(readFileSync(path)).digest('hex')!==sha)throw Error('Changed fixture')
  const clip={language:'en',audio:telephoneAudio(path)}
  for(const pause of [600,1500])restarts.push({row,pause,...await replay(clip,pause,false)})
}
console.log(JSON.stringify({playback,restarts},null,2))
if(playback.some(r=>r.cleared===null||r.cleared+100<r.onset) ||
  restarts.some(r=>r.pause===1500 && r.turns!==1))process.exitCode=1
