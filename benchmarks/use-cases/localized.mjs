import {writeFileSync} from 'node:fs'
import {createCartesiaLab,INK_MODELS,localizedVoices} from '../../src/cartesia.mjs'
import {fixtures,fixtureSha,score} from './audio.mjs'

// Balanced explicit subset: three hours each for a plain, correction and retention turn.
const chosen=fixtures.filter(x=>['es','vi'].includes(x.language)&&[1,2,3,19,20,21,25,26,27].includes(Number(x.id.slice(-2))))
if(process.argv.length===4 && process.argv[2]==='--live'){
  const path=process.argv[3]
  const lab=createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY})
  const report={fixtureSha,voices:localizedVoices,rows:[],status:'RUNNING'}
  writeFileSync(path,JSON.stringify(report),{flag:'wx'})
  try{
    for(const item of chosen){
      const language=item.language
      const {audio}=await lab.synthesize({language,text:item.text,voice:localizedVoices[language]})
      if(audio.length>8000*8)throw Error('Excess duration')
      for(const model of [language==='es'?INK_MODELS.stable:INK_MODELS.older,INK_MODELS.preview]){
        const {text}=await lab.transcribe({audio,language,model})
        report.rows.push({id:item.id,language,model,...score(item,text)})
      }
    }
    report.status='COMPLETE'
  }catch{report.status='STOPPED';process.exitCode=1}
  report.usage=lab.usage()
  writeFileSync(path,JSON.stringify(report,null,2)+'\n')
  console.log(report.status,report.rows.length,report.usage)
}else console.log('Offline only. Selected',chosen.length,'templates. Use --live NEW_FILE.json with approval.')
