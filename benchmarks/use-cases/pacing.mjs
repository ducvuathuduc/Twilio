import {PassThrough} from 'node:stream'
import {setTimeout as sleep} from 'node:timers/promises'
import {writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {fixtures,fixtureSha,score} from './audio.mjs'
import {createCartesiaLab,INK_MODELS,localizedVoices,SONIC_MODEL} from '../../src/cartesia.mjs'

const now=()=>performance.now()
export const matchedClips=fixtures.filter(row=>/-(04|24)$/.test(row.id))
const maxSeconds=7
export const pacingCeiling=matchedClips.reduce((total,item)=>total+[...item.text].length+maxSeconds*6,0)

// Both arms receive the same caller frames and the same trailing 600 ms of
// silence. Both send one identical, paced utterance to the very same API.
// Only when the client starts forwarding those frames is changed.
async function emit(audio,write,clock,delay){
  const start=clock()
  for(let i=0;i<audio.length;i+=160){
    const end=Math.min(i+160,audio.length)
    const wait=start+end/8-clock()
    if(wait>0)await delay(wait)
    write(audio.subarray(i,end))
  }
}

export async function pacedArm(lab,clip,input,mode,clock=now,delay=sleep){
  const buffered=mode==='buffered'
  if(!buffered && mode!=='stream')throw Error('Invalid pacing mode')
  const frames=new PassThrough()
  const language=clip.language
  const model=language==='vi'?INK_MODELS.preview:INK_MODELS.stable
  const chunks=[]
  let pending
  const open=()=>{
    pending=lab.transcribeStream({frames,model,language}).catch(error=>({error}))
  }
  const forward=chunk=>{
    if(frames.destroyed || !frames.write(chunk))throw Error('Streaming unavailable')
  }
  const start=clock()
  try {
    await emit(input,chunk=>{
      if(buffered)chunks.push(chunk)
      else{
        if(!pending)open()
        forward(chunk)
      }
    },clock,delay)
    const endpoint=clock()
    if(buffered){
      open()
      await emit(Buffer.concat(chunks),forward,clock,delay)
    }
    frames.end()
    const result=await pending
    if(result.error)throw result.error
    const finish=clock()
    const {flushMs,finalizeSentMs}=result.timing
    return {captureMs:Math.round(endpoint-start),firstInputToFlushMs:Math.round(finish-start),
      endpointToFlushMs:Math.round(finish-endpoint),finalizeToFlushMs:Math.round(flushMs-finalizeSentMs),
      score:score(clip,result.text)}
  }finally{frames.destroy()}
}

export async function measurePacing(lab){
  if(lab.usage().attempts || pacingCeiling>510)throw Error('Budget preflight')
  const data={fixtureSha,scope:'Matched synthetic G.711 8 kHz, no PSTN or inference beyond TTS/STT',
    status:'STOPPED',tts:SONIC_MODEL,voices:localizedVoices,keyterms:['East','West'],tailSilenceMs:600,
    maximumReservation:pacingCeiling,rows:[]}
  let step
  try{
    for(const [index,clip] of matchedClips.entries()){
      const {id,language,text}=clip
      step='synthesis'
      const {audio}=await lab.synthesize({text,language,voice:localizedVoices[language]})
      const input=Buffer.concat([audio,Buffer.alloc(4800,255)])
      if(input.length>maxSeconds*8000 || !audio.length)throw Error('Duration outside test plan')
      const order=index%2===0?['stream','buffered']:['buffered','stream']
      const row={id,model:language==='vi'?INK_MODELS.preview:INK_MODELS.stable,order,
        bytes:input.length,sha256:createHash('sha256').update(input).digest('hex')}
      data.rows.push(row)
      for(const mode of order){
        step=mode
        row[mode]=await pacedArm(lab,clip,input,mode)
      }
    }
    data.status='COMPLETE'
  }catch{data.stoppedAt=step}
  data.usage=lab.usage()
  return data
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,path]=process.argv.slice(2)
  if(mode==='--live' && process.env.CARTESIA_API_KEY && /^artifacts\/[\w-]+\.json$/.test(path)){
    writeFileSync(path,'',{flag:'wx'})
    const result=await measurePacing(createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY}))
    writeFileSync(path,JSON.stringify(result,null,2)+'\n')
    console.log(result.status,result.usage)
    if(result.status!=='COMPLETE')process.exitCode=1
  }else console.log('NOT RUN',matchedClips.length,pacingCeiling)
}
