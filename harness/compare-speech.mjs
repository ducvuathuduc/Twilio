// Offline scoring only. The evaluator alone holds the reference transcript.
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {matchedCorpus,score} from './human-speech.mjs'

export function compare(inputs,report){
  if(!['Vapi','Retell'].includes(report.platform)||report.codec!=='mono 8 kHz mu-law'||
    !Array.isArray(report.rows)||report.rows.length!==inputs.length)throw Error('Unmatched run')
  const rows=new Map(report.rows.map(row=>[row.sha256,row]))
  if(rows.size!==inputs.length)throw Error('Duplicate clip')
  return inputs.map(({id,language,condition,sha256,transcript})=>{
    const row=rows.get(sha256)
    if(!row || row.id!==id || row.language!==language || row.condition!==condition)throw Error('Mismatched clip')
    if(row.status==='provider_error')return {id,condition,sha256,status:row.status}
    if(row.status!=='ok'||typeof row.hypothesis!=='string'||row.hypothesis.length>5000)throw Error('Unmeasured clip')
    return {id,condition,sha256,status:'ok',...score(transcript,row.hypothesis)}
  })
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,name]=process.argv.slice(2)
  if(!['Vapi','Retell','score'].includes(mode)||!/^[-a-z0-9]+\.json$/.test(name))throw Error('Use Vapi, Retell or score and an artifacts filename')
  const inputs=matchedCorpus('artifacts/human-wave')
  const file='artifacts/'+name
  if(mode==='score'){
    const report=JSON.parse(readFileSync(file,'utf8'))
    console.log(JSON.stringify({platform:report.platform,rows:compare(inputs,report)},null,2))
  }else{
    const rows=inputs.map(({id,language,condition,sha256})=>({id,language,condition,sha256,status:'not_run',hypothesis:null}))
    writeFileSync(file,JSON.stringify({platform:mode,codec:'mono 8 kHz mu-law',rows},null,2),{flag:'wx'})
  }
}
