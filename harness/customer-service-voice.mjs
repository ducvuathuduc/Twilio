// Paid, explicitly invoked provider probe. Keep prompts synthetic and audio in memory only.
import {writeFileSync} from 'node:fs'
import {createCartesiaLab, localizedVoices, INK_MODELS, SONIC_MODEL} from '../src/cartesia.mjs'
import {knowledgeTerms} from '../src/recognition-vocabulary.mjs'
import {createLookup} from '../src/knowledge.mjs'
import {catalog} from './manage/catalog.mjs'

function withDropouts(audio) {
  const copy=Buffer.from(audio)
  // 8 kHz µ-law. Silence one 20 ms frame every 400 ms, offset 200 ms.
  for(let n=1600;n<copy.length;n+=3200)copy.fill(255,n,Math.min(n+160,copy.length))
  return copy
}

async function run(file, captureFallbacks) {
  const languages=['en','vi','es']
  const labs=new Map(languages.map(language=>[
    language,createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY,creditLimit:1000})
  ]))
  let modelRequests=0
  const report={started:new Date().toISOString(),tts:SONIC_MODEL,rows:[]}
  writeFileSync(file,JSON.stringify(report),{flag:'wx'})
  async function evaluate(profile,speech){
    const {industry,language}=profile
    const {question,answer}=profile.entries[0]
    const model=language==='vi'?INK_MODELS.preview:INK_MODELS.stable
    let audio
    try {
      audio=(await speech.synthesize({text:question,language,voice:localizedVoices[language]})).audio
    } catch { /* Record both missing observations, never drop the pair. */ }
    for(const condition of ['clean','dropouts']) {
      const row={industry,language,model,condition,outcome:'synthesis_error'}
      report.rows.push(row)
      try {
        if(!audio)continue
        row.outcome='recognition_error'
        const {text}=await speech.transcribe({audio:condition==='clean'?audio:withDropouts(audio),language,model,
          terms:knowledgeTerms(profile.entries,language)})
        row.literal=text===question
        row.outcome='lookup_error'
        row.modelRequested=false
        const lookup=createLookup({fastPhrasing:true,apiKey:process.env.OPENAI_API_KEY,
          request:(...args)=>{
            if(modelRequests>=24)throw Error('Model request limit reached')
            row.modelRequested=true
            modelRequests++
            return fetch(...args)
          }})
        const reply=await lookup({...profile,fallback:'No match'},text)
        row.outcome=!reply.matched?'fallback':reply.answer===answer?'correct':'incorrect'
        if(captureFallbacks && row.outcome!=='correct')row.syntheticTranscript=text
      } catch { /* Keep the failure stage and test the remaining conditions. */ } finally {
        const usage=[...labs.values()].map(lab=>lab.usage())
        report.usage={
          attempts:usage.reduce((sum,item)=>sum+item.attempts,0),
          reservedCredits:usage.reduce((sum,item)=>sum+item.reservedCredits,0),
          creditLimit:3000
        }
        report.modelRequests=modelRequests
        writeFileSync(file,JSON.stringify(report,null,2))
      }
    }
  }
  await Promise.all(languages.map(async language=>{
    const speech=labs.get(language)
    for(const profile of catalog.filter(item=>item.language===language))await evaluate(profile,speech)
  }))
  const totals=Object.groupBy(report.rows,row=>row.outcome)
  console.log(Object.fromEntries(Object.entries(totals).map(([key,rows])=>[key,rows.length])))
  if(report.rows.some(row=>row.outcome!=='correct'))process.exitCode=1
}

const [mode,name,option,...rest]=process.argv.slice(2)
if(mode==='--live' && /^[-a-z0-9]+\.json$/.test(name) && !rest.length &&
  (option===undefined||option==='--capture-synthetic-fallbacks') && process.env.CARTESIA_API_KEY && process.env.OPENAI_API_KEY){
  await run('artifacts/'+name,option==='--capture-synthetic-fallbacks')
} else console.log('NOT RUN. Requires --live, a fresh output name and approval for 3,000 Cartesia credits and up to 24 model requests.')
