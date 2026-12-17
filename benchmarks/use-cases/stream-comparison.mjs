import {PassThrough} from 'node:stream'
import {setTimeout as delay} from 'node:timers/promises'
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createCartesiaLab,INK_MODELS,localizedVoices,SONIC_MODEL} from '../../src/cartesia.mjs'
import {fixtures,fixtureSha,score} from './audio.mjs'

export const samples=fixtures.filter(({id,language})=>
  (language==='vi'?[1,5,9,13,17,21,22,26,30]:[1,20,30]).includes(Number(id.slice(-2))))

async function liveInput(lab,audio,options) {
  const frames=new PassThrough()
  const start=performance.now()
  const task=lab.transcribeStream({...options,frames}).catch(error=>({error}))
  for(let offset=0;offset<audio.length && !frames.destroyed;offset+=160){
    frames.write(audio.subarray(offset,offset+160))
    const wait=start+Math.min(offset+160,audio.length)/8-performance.now()
    if(wait>0)await delay(wait)
  }
  const end=performance.now()
  frames.end()
  const result=await task
  if(result.error)throw result.error
  return {text:result.text,tailMs:Math.round(performance.now()-end)}
}

export async function comparison(lab,key,request=fetch,subset=samples){
  const report={fixtureSha,voices:localizedVoices,tts:SONIC_MODEL,scope:'8 kHz synthetic audio, no PSTN',
    status:'started',rows:[],deepgramRequests:0}
  let stage
  try {
    for(const sample of subset){
      const language=sample.language
      stage='synthesis'
      const {audio}=await lab.synthesize({text:sample.text,voice:localizedVoices[language],language})
      if(!audio.length || audio.length>64000)throw Error('Clip duration')
      const model=language==='vi'?INK_MODELS.preview:INK_MODELS.stable
      const row={id:sample.id,model,seconds:audio.length/8000}
      report.rows.push(row)
      stage='paced'
      const start=performance.now()
      const baseline=await lab.transcribe({language,model,audio})
      row.batch={...score(sample,baseline.text),tailMs:Math.round(performance.now()-start)}
      stage='stream'
      const current=await liveInput(lab,audio,{language,model})
      row.stream={...score(sample,current.text),tailMs:current.tailMs}
      if(language==='vi' && key && !report.deepgramStop){
        stage='deepgram'
        const url=new URL('https://api.deepgram.com/v1/listen?model=nova-3&language=vi&encoding=mulaw&sample_rate=8000&channels=1&keyterm=East&keyterm=West&mip_opt_out=true')
        report.deepgramRequests++
        const response=await request(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
          headers:{Authorization:'Token '+key,'Content-Type':'application/octet-stream'},body:audio})
        if(!response.ok){
          report.deepgramStop=response.status
          await response.body?.cancel()
          continue
        }
        const json=await response.json()
        row.deepgram=score(sample,json.results.channels[0].alternatives[0].transcript)
      }
    }
    report.status=report.deepgramStop?'partial':'complete'
  }catch{report.status='stopped';report.failedStage=stage}
  report.usage=lab.usage()
  return report
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length===4 && process.argv[2]==='--live' && process.env.CARTESIA_API_KEY){
    const path=process.argv[3]
    const cap=samples.reduce((cost,item)=>cost+[...item.text].length+48,0)
    if(cap>1600)throw Error('Budget exhausted')
    writeFileSync(path,'',{flag:'wx'})
    const report=await comparison(createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY}),process.env.DEEPGRAM_API)
    writeFileSync(path,JSON.stringify(report,null,2)+'\n')
    console.log(report.status,report.rows.length,report.usage,report.deepgramStop)
    if(report.status!=='complete')process.exitCode=1
  }else console.log('Offline. Use --live NEW_FILE.json only with a separate approved budget.')
}
