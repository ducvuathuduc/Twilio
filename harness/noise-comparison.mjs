import {execFileSync} from 'node:child_process'
import {performance} from 'node:perf_hooks'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createCartesiaLab,INK_MODELS} from '../src/cartesia.mjs'
import {matchedCorpus,score} from './human-speech.mjs'

const filter = 'afftdn=nr=8:nf=-40:tn=1'
const languageModels = {en:INK_MODELS.stable,es:INK_MODELS.stable,vi:INK_MODELS.preview}
const digest = audio => createHash('sha256').update(audio).digest('hex')

export function suppressWithFft(audio) {
  if (!Buffer.isBuffer(audio) || !audio.length || audio.length > 240_000) throw Error('Expected up to 30 seconds of raw G.711 audio')
  const filtered = execFileSync('ffmpeg', [
    '-nostdin','-v','error','-f','mulaw','-ar','8000','-ac','1','-i','pipe:0',
    '-af',filter,'-ar','8000','-ac','1','-f','mulaw','pipe:1'
  ],{input:audio,timeout:5000,maxBuffer:250_000,windowsHide:true})
  if (filtered.length !== audio.length) throw Error('FFmpeg changed audio duration')
  return filtered
}

export function noiseSummary(rows) {
  return Object.entries(Object.groupBy(rows,row=>row.arm+'/'+row.condition)).map(([key,group])=>{
    const measured=group.filter(row=>row.status==='ok')
    const tokens=measured.reduce((total,row)=>total+row.referenceTokens,0)
    const errors=measured.reduce((total,row)=>total+row.errors,0)
    return {key,measured:measured.length,total:group.length,tokens,errors,tokenErrorRate:tokens?errors/tokens:null}
  })
}

async function run(live,filename) {
  const folder='artifacts/noise27'
  const cases=matchedCorpus('artifacts/human-wave').filter(x=>/^(en_us|es_419|vi_vn)-/.test(x.id))
  if(cases.length!==27)throw Error('Expected 27 matched FLEURS clips')
  const historical=JSON.parse(readFileSync('artifacts/human-matched-1.json','utf8')).rows
  const groups=Object.groupBy(cases,x=>x.language)
  const rows=[]
  const queues=Object.entries(groups).map(([language,clips])=>{
    const model=languageModels[language]
    const work=clips.flatMap(({audio,transcript,...meta},index)=>{
      const old=historical.find(row=>row.sha256===meta.sha256&&row.id===meta.id&&row.condition===meta.condition)
      if(old?.status!=='ok'||old.model!==model)throw Error('Historical input or model mismatch')
      const {errors,referenceTokens,flushMs}=old
      rows.push({...meta,arm:'raw-historical',model,status:'ok',errors,referenceTokens,flushMs})
      const started=performance.now()
      const filtered=suppressWithFft(audio)
      const filterWallMs=performance.now()-started
      const pair=[{audio:filtered,transcript,meta:{...meta,arm:'ffmpeg',model,status:'not_run',filteredSha256:digest(filtered),filterWallMs}}]
      if(language==='en'){
        const raw={audio,transcript,meta:{...meta,arm:'raw-current',model,status:'not_run'}}
        if(index%2)pair.unshift(raw)
        else pair.push(raw)
      }
      for(const {meta:row} of pair)rows.push(row)
      return pair
    })
    const reserved=work.reduce((total,job)=>total+Math.ceil(job.audio.length*3/8000),0)
    return {language,model,work,reserved}
  })
  const reserved=queues.reduce((total,group)=>total+group.reserved,0)
  if(reserved>1500)throw Error('Approved budget exceeded')
  mkdirSync(folder,{recursive:true})
  const file=join(folder,filename)
  const report={scope:'FFmpeg processing on full G.711 replay clips. Cartesia manual STT. Raw Spanish and Vietnamese controls are historical, with identical fixture hashes and model labels. English controls rerun in alternating order. Timing excludes telephony.',filter,reserved,rows}
  const save=(initial=false)=>writeFileSync(file,JSON.stringify({...report,summary:noiseSummary(rows)},null,2),initial?{flag:'wx'}:undefined)
  save(true)
  if(live)await Promise.all(queues.map(async ({language,model,work,reserved:creditLimit})=>{
    const lab=createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY,creditLimit})
    let failures=0
    for(const {audio,transcript,meta} of work){
      if(failures===3)break
      try{
        const {text,timing}=await lab.transcribe({audio,language,model})
        Object.assign(meta,score(transcript,text),{status:'ok',flushMs:Math.round(timing.flushMs-timing.finalizeSentMs)})
      }catch{meta.status='provider_error';failures++}
      save()
    }
  }))
  console.table(noiseSummary(rows))
  if (live && rows.some(row=>row.status!=='ok'))process.exitCode=1
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,name]=process.argv.slice(2)
  if(['--live','--manifest'].includes(mode)&&/^[a-z0-9-]+\.json$/.test(name))
    await run(mode==='--live',name)
  else console.log('Use --manifest or --live and a new JSON filename. Live requires prior approval for up to 1500 Cartesia credits.')
}
