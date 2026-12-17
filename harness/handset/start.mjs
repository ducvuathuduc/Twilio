import {randomUUID} from 'node:crypto'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
import {createDeskSpeech} from '../../src/speech.mjs'
import {reason} from '../../src/reason.mjs'
import {createHandset} from './server.mjs'

const env=process.env
if(!env.OPENAI_API_KEY || !env.CARTESIA_API_KEY)throw Error('Set the speech and model credentials in the private environment.')
async function choosePin(){
  if(env.DEMO_PIN)return env.DEMO_PIN
  if(!process.stdin.isTTY)throw Error('Start in a terminal to choose a private demo PIN.')
  process.stdout.write('Choose a temporary six-digit rehearsal PIN (hidden). ')
  const prompt=createInterface({input:process.stdin,terminal:true,historySize:0,
    output:new Writable({write(_d,_e,done){done()}})})
  try{return await prompt.question('')}
  finally{prompt.close();process.stdout.write('\n')}
}

const pin=await choosePin()
if(!/^\d{6}$/.test(pin))throw Error('Six digits required.')
mkdirSync('.samples',{recursive:true})
const lab=createDeskSpeech({CARTESIA_API_KEY:env.CARTESIA_API_KEY,DEEPGRAM_API:env.DEEPGRAM_API,
  VI_STT:env.VI_STT||(env.DEEPGRAM_API?'deepgram':'cartesia')})
let turns=0
const server=createHandset({pin,path:resolve('.samples','rehearsal-'+randomUUID()+'.sqlite'),lab,
  interpret:(text,signal,context)=>{
    if(++turns>32)throw Error('Rehearsal turn limit')
    return reason(text,{...context,signal,apiKey:env.OPENAI_API_KEY})
  }})
server.listen(0,'127.0.0.1',()=>{
  console.log('Open http://127.0.0.1:'+server.address().port+'/')
  console.log('Synthetic orders only. Live speech and model usage after login. Ctrl+C closes this desk.')
})
for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>server.shutdown())
