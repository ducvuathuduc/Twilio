import {randomUUID,createHash} from 'node:crypto'
import {readFileSync,writeFileSync,renameSync} from 'node:fs'
import {validateRoute} from '../../src/phone-routes.mjs'

const invalid = code=>Object.assign(Error(code),{code})
const read=(path,empty)=>{
  try {return JSON.parse(readFileSync(path,'utf8'))}
  catch(error){if(error.code==='ENOENT')return empty;throw error}
}
function replace(path,value) {
  const stage=path+'.'+randomUUID()+'.tmp'
  writeFileSync(stage,JSON.stringify(value),{mode:0o600,flag:'wx'})
  renameSync(stage,path)
}
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')

export function numberRoutes({provider,assistants,file,scope,employee,clientRoutes}) {
  let clientReady=false
  try{clientReady=/^[a-zA-Z0-9_]{1,64}$/.test(JSON.parse(clientRoutes).default??'')}catch{}
  const employeeConfigured=clientReady || typeof employee==='string' && /^\+[1-9]\d{7,14}$/.test(employee)
  const state=()=>read(file,{revision:0,items:[]})
  function compile(data) {
    return {revision:data.revision,routes:data.items.map(({number,mode,transfer,targets})=>
      validateRoute({number,mode,transfer,targets:targets.map(({digit,id,revision})=>
        ({digit,assistant:assistants.version(id,revision)}))}))}
  }
  async function inventory() {
    if(!provider)throw invalid('provider_unavailable')
    const {account,numbers}=await provider.listNumbers()
    if(account.status!=='active')throw invalid('provider_unavailable')
    return numbers
  }
  function snapshot() {
    const saved=state()
    const applied=read(file+'.deployed',null)
    const live=Boolean(applied && applied.revision===saved.revision && applied.digest===digest(compile(saved)))
    return {revision:saved.revision,employeeConfigured,live,
      items:saved.items.map(({sid,mode,transfer,targets})=>({sid,mode,transfer,targets}))}
  }
  function verify(rows,{sid,number}) {
    if(scope && sid!==scope)throw invalid('phone_number_out_of_scope')
    const owned=rows.find(item=>item.sid===sid)
    if(!owned?.assigned || (number && owned.phoneNumber!==number))throw invalid('routing_changed')
    return owned.phoneNumber
  }
  async function save(input) {
    const {sid,revision,mode,targets,transfer}=input
    if(typeof sid!=='string' || !/^PN[0-9a-f]{32}$/i.test(sid) || !Array.isArray(targets) ||
      targets.length>7 || typeof transfer!=='boolean' || (transfer && !employeeConfigured))throw invalid('invalid_configuration')
    const number=verify(await inventory(),{sid})
    const prior=state()
    if(prior.revision!==revision)throw invalid('stale_revision')
    const items=prior.items.filter(row=>row.sid!==sid)
    if(items.length>=8 || items.some(row=>row.number===number) || (transfer && number===employee))throw invalid('invalid_configuration')
    const next={revision:revision+1,items:[...items,{sid,number,mode,transfer,
      targets:targets.map(({digit,id,revision})=>({digit,id,revision}))}]}
    try {compile(next)} catch {throw invalid('invalid_configuration')}
    replace(file,next)
    return snapshot()
  }
  async function manifest() {
    const rows=await inventory()
    const data=state()
    if(!data.items.length)throw invalid('invalid_configuration')
    for(const item of data.items)verify(rows,item)
    return compile(data)
  }
  return {save,snapshot,manifest}
}
