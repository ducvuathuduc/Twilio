import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { randomInt, randomUUID } from 'node:crypto'
import { Engine } from './engine.mjs'
import { Relay } from './relay.mjs'
import { reason } from './reason.mjs'
import { DatabaseSync } from 'node:sqlite'

const id = randomUUID()
mkdirSync('.samples',{recursive:true})
const path = '.samples/'+id+'.sqlite'
const pin = String(randomInt(100000,1000000))
const first = 'Move West to noon.'
const correction = 'Wait, leave West alone and bump East to one this afternoon.'
const frames=[]
function snapshot(event,revision){
  if(!process.argv.includes('--trace'))return
  const db=new DatabaseSync(path,{readOnly:true})
  try{
    const state=db.prepare('SELECT hour,version FROM orders WHERE site=?')
    const receipts=db.prepare('SELECT revision,substr(id,-4) suffix FROM receipts').all()
    const pendingRecovery=Boolean(db.prepare('SELECT revision FROM voice_recovery').get())
    assert.equal(receipts.length,['commit','recover'].includes(event)?1:0)
    if(receipts.length)assert.equal(receipts[0].revision,revision)
    frames.push({event,revision,west:Object.values(state.get('West')),east:Object.values(state.get('East')),
      receipts:receipts.length,pendingRecovery,suffix:receipts[0]?.suffix})
  }finally{db.close()}
}
// Only the model response and wire events are fixtures. Both calls use the real database.
async function fixture(url,{body}) {
  const {input} = JSON.parse(body)
  assert.ok([first,correction].includes(input))
  const text = JSON.stringify(input === first ? {type:'propose',site:'West',hour:12}
    : {type:'propose',site:'East',hour:13})
  return {ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',
    status:'completed',content:[{type:'output_text',text}]}]})}
}
const open = () => new Relay(new Engine({path,pin}), (text,signal,context)=>
  reason(text,{...context,apiKey:'offline',signal,request:fixture}))
const prompt = voicePrompt => ({type:'prompt',voicePrompt,last:true})
async function press(call,digits) {
  let message
  for (const digit of digits) message=await call.receive({type:'dtmf',digit})
  return message
}

console.log('OFFLINE | Synthetic wire events and model responses | Real local SQLite writes')
const call = open()
try {
  await press(call,pin)
  const prior = await call.receive(prompt(first))
  assert.match(prior,/West.*noon/)
  snapshot('draft',Number(prior.match(/Reference (\d+)/)[1]))
  console.log(first,'→ West proposal, then speech interrupts it.')
  await call.receive({type:'interrupt'})
  assert.equal(call.awaitingApproval,false)
  snapshot('interrupt',1)
  const next = await call.receive(prompt(correction))
  assert.match(next,/Reference 2.*East.*1 PM/)
  snapshot('replace',Number(next.match(/Reference (\d+)/)[1]))
  console.log('V2 correction:',correction,'→ Reference 2. Playback acknowledged in the simulation.')
  await call.receive({type:'info',name:'tokensPlayed',value:next})
  const code = next.match(/(\d \d \d \d)\.$/)[1].replaceAll(' ','')
  assert.match(await press(call,code),/^Verified/)
  snapshot('commit',2)
  console.log('Keypad approval. The call ends before the reply is played.')
} finally {
  call.close()
}
const redial = open()
try {
  await press(redial,pin)
  const response = await press(redial,'*2#')
  assert.match(response,/Receipt for reference 2.*East/)
  await redial.receive({type:'info',name:'tokensPlayed',value:response})
  assert.equal(redial.engine.voiceRecovery(),undefined)
  snapshot('recover',2)
  if(frames.length)writeFileSync('.samples/'+id+'.json',JSON.stringify(frames),{flag:'wx'})
  console.log('Redial, authenticate and look up *2# →',response)
  assert.equal(redial.engine.db.prepare('SELECT count(*) n FROM receipts').get().n,1)
  assert.equal(redial.engine.db.prepare("SELECT hour FROM orders WHERE site='West'").get().hour,10)
  writeFileSync('.samples/latest',id)
  console.log('Snapshot source',path)
} finally {
  redial.close()
}
