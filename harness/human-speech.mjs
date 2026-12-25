// Licensed public read speech only. Never persist recognizer output or credentials.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {createCartesiaLab, INK_MODELS} from '../src/cartesia.mjs'

const tokens=s=>s.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)??[]
export function score(reference,output) {
  const a=tokens(reference), b=tokens(output)
  if(!a.length)throw Error('Missing reference')
  let prev=Array.from({length:b.length+1},(_,i)=>i)
  for(let i=1;i<=a.length;i++){
    const next=[i]
    for(let j=1;j<=b.length;j++)next.push(Math.min(prev[j]+1,next[j-1]+1,prev[j-1]+Number(a[i-1]!==b[j-1])))
    prev=next
  }
  return {referenceTokens:a.length,errors:prev[b.length]}
}

export function telephoneAudio(path) {
  return execFileSync('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file','-f','wav','-i',path,
    '-ac','1','-ar','8000','-f','mulaw','pipe:1'],{maxBuffer:240000,windowsHide:true})
}

export function corpus(folder,additional=false) {
  const rows=JSON.parse(readFileSync(folder+'/clean.json','utf8'))
  const unique=new Set()
  if(rows.length!==9)throw Error('Expected nine reference utterances')
  if(additional){
    const regional=JSON.parse(readFileSync(folder+'/irish.json','utf8'))
    if(regional.length!==3||regional.some(r=>r.locale!=='en_ie'))throw Error('Expected three regional utterances')
    rows.push(...regional)
  }
  return rows.flatMap(({id,locale,license,dataset,transcript})=>{
    const regional=locale==='en_ie'
    const approved=regional ? additional && dataset==='OpenSLR 83' && license==='CC BY-SA 4.0'
      : dataset==='google/fleurs' && license==='CC BY 4.0'
    if(!/^(en_us|vi_vn|es_419|en_ie)-[123]$/.test(id)||locale!==id.slice(0,-2)||unique.has(id)||
      !approved||!transcript)throw Error('Unexpected corpus')
    unique.add(id)
    const variants=additional ? [regional?'clean':'kitchen-noise'] : ['clean','competing-speech']
    return variants.map(condition=>{
      const audio=telephoneAudio(folder+'/'+id+'.'+condition+'.wav')
      if(!audio.length||audio.length>240000)throw Error('Invalid sample duration')
      return {id,language:locale.slice(0,2),condition,audio,transcript,
        sha256:createHash('sha256').update(audio).digest('hex')}
    })
  })
}

export function matchedCorpus(folder) {
  const rows=JSON.parse(readFileSync(folder+'/clips.json','utf8'))
  const unique=new Set()
  if(rows.length!==34)throw Error('Expected 34 matched samples')
  return rows.map(({id,transcript,replayFile,replaySha256})=>{
    const file=/^((?:en_us|es_419|vi_vn|en_ie)-[123]|es_(?:co|cl)-[12])\.(clean|kitchen-noise|competing-speech)\.replay\.wav$/.exec(replayFile)
    if(!file || file[1]!==id || unique.has(replayFile) || !transcript ||
      (/^(en_ie|es_co|es_cl)/.test(id) && file[2]!=='clean'))throw Error('Invalid sample')
    unique.add(replayFile)
    const path=folder+'/'+replayFile
    if(createHash('sha256').update(readFileSync(path)).digest('hex')!==replaySha256)throw Error('Changed clip')
    const audio=telephoneAudio(path)
    return {id,language:id.slice(0,2),condition:file[2],audio,transcript,
      sha256:createHash('sha256').update(audio).digest('hex')}
  })
}

async function run(live,name) {
  const inputs=process.argv[4]==='--matched'?matchedCorpus('artifacts/human-wave'):
    corpus('artifacts/human-wave',process.argv[4]==='--additional')
  const report={platform:'Yardline',scope:'ASR only',codec:'mono 8 kHz mu-law',rows:[]}
  const file='artifacts/'+name
  writeFileSync(file,JSON.stringify(report),{flag:'wx'})
  const workers=['en','es','vi'].map(async language=>{
    const model=language==='vi'?INK_MODELS.preview:INK_MODELS.stable
    const speech=live&&createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY,creditLimit:600})
    let failures=0
    for(const {audio,transcript,...meta} of inputs.filter(x=>x.language===language)){
      const row={...meta,model,seconds:audio.length/8000,status:'not_run'}
      report.rows.push(row)
      if(live && failures<3){
        try{
          const {text,timing}=await speech.transcribe({audio,language,model})
          Object.assign(row,score(transcript,text),{status:'ok',flushMs:Math.round(timing.flushMs-timing.finalizeSentMs)})
        }catch{row.status='provider_error';failures++}
      }
      writeFileSync(file,JSON.stringify(report,null,2))
    }
  })
  await Promise.all(workers)
  console.log('Cases',report.rows.length,'measured',report.rows.filter(r=>r.status==='ok').length)
  if(live && report.rows.some(r=>r.status!=='ok'))process.exitCode=1
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,name]=process.argv.slice(2)
  if(['--live','--manifest'].includes(mode)&&/^[-a-z0-9]+\.json$/.test(name))await run(mode==='--live',name)
  else console.log('Use --manifest or --live and a new filename. Live requires approval for up to 1800 Cartesia credits.')
}
