// Consent-cleared public corpus input only. See docs/research/customer-service-benchmark.md.
import {writeFileSync} from 'node:fs'
import {Readable} from 'node:stream'
import {matchedCorpus,score} from './human-speech.mjs'
import {suppressNoise} from '../src/noise-suppression.mjs'
import {createCartesiaLab} from '../src/cartesia.mjs'

async function run(name){
  const path='artifacts/'+name
  const rows=[]
  const inputs=matchedCorpus('artifacts/human-wave').filter(row=>row.id.startsWith('en_us-'))
  if(inputs.length!==9)throw Error('Missing English pairs')
  writeFileSync(path,'[]',{flag:'wx'})
  await Promise.all([false,true].map(async filtered=>{
    const lab=createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY,creditLimit:500})
    let failures=0
    for(const {audio,condition,id,transcript,sha256} of inputs){
      if(failures>=3)break
      const chunks=[]
      if(filtered)for await(const chunk of suppressNoise(Readable.from([audio])))chunks.push(chunk)
      try{
        const result=await lab.transcribe({audio:filtered?Buffer.concat(chunks):audio,language:'en'})
        rows.push({id,condition,sha256,filtered,...score(transcript,result.text)})
      }catch{rows.push({id,condition,sha256,filtered,error:true});failures++}
      writeFileSync(path,JSON.stringify(rows,null,2))
    }
  }))
  if(rows.length!==18||rows.some(r=>r.error))process.exitCode=1
}
if(process.argv[2]==='--live'&&/^[a-z0-9-]+\.json$/.test(process.argv[3])&&process.env.CARTESIA_API_KEY)
  await run(process.argv[3])
else console.log('Not run. Requires --live, fresh report name and 1000 approved Cartesia credits.')
