import {withPreparedVoice} from './prepared-voice.mjs'
import {randomUUID,randomBytes} from 'node:crypto'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
import {createDeskSpeech} from '../../src/speech.mjs'
import {createHandset} from './server.mjs'
import {createManagement} from '../manage/server.mjs'
import {createActivity} from '../manage/activity.mjs'
import {createAssistantStore} from '../manage/assistants-store.mjs'
import {createLookup} from '../../src/knowledge.mjs'
import {createSquad,interpretLocal} from '../manage/routing.mjs'
import {createTwilioAdmin} from '../../src/operator/twilio-admin.mjs'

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
const lab=withPreparedVoice(createDeskSpeech({CARTESIA_API_KEY:env.CARTESIA_API_KEY,DEEPGRAM_API:env.DEEPGRAM_API,
  SPEECH_DENOISE:env.SPEECH_DENOISE,VI_STT:env.VI_STT||(env.DEEPGRAM_API?'deepgram':'cartesia')}))
const managed = process.argv.includes('--manage')
const activity=managed ? createActivity(env,Date.now,resolve('.samples','monitors.json')) : undefined
const assistants = managed ? createAssistantStore(resolve('.samples','assistants.sqlite')) : undefined
const lookup = createLookup({apiKey:env.OPENAI_API_KEY,fastPhrasing:true})
const squad = managed ? createSquad(resolve('.samples','squad.json')) : undefined
let management
let turns=0
const server=createHandset({pin,squad,lookup,activity,redeem:grant=>management?.redeem(grant),
  conciseVoice:env.YARDLINE_CONCISE_VOICE!=='0',path:resolve('.samples','rehearsal-'+randomUUID()+'.sqlite'),lab,
  interpret:(text,signal,context)=>{
    if(++turns>32)throw Error('Rehearsal turn limit')
    return interpretLocal(text,{...context,signal,apiKey:env.OPENAI_API_KEY,
      directRequests:env.YARDLINE_DIRECT_REQUESTS!=='0'},squad?.fastDirect())
  }})
server.listen(Number(env.YARDLINE_HANDSET_PORT || 0),'127.0.0.1',()=>{
  console.log('Open http://127.0.0.1:'+server.address().port+'/')
  console.log('Synthetic orders only. Live speech and model usage after login. Ctrl+C closes this desk.')
  if (process.argv.includes('--studio')) {
    env.YARDLINE_HANDSET_PORT=String(server.address().port)
    const launch = () => import('../showcase/preview.mjs').catch(() => {
      console.error('Could not start the local showcase.')
      management?.close()
      server.shutdown()
      process.exitCode=1
    })
    if (!managed) return launch()
    const provider=env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN ? createTwilioAdmin({
      accountSid:env.TWILIO_ACCOUNT_SID, authToken:env.TWILIO_AUTH_TOKEN,
      publicOrigin:env.PUBLIC_ORIGIN || undefined, allowedPhoneNumberSid:env.YARDLINE_NUMBER_SID
    }) : null
    const token=randomBytes(32).toString('base64url')
    const studioPort=Number(env.YARDLINE_STUDIO_PORT || 4180)
    const connectors=env.YARDLINE_CASE_CONNECTORS_FILE
      ? JSON.parse(readFileSync(env.YARDLINE_CASE_CONNECTORS_FILE,'utf8')) : {}
    if(env.YARDLINE_CASE_HUBSPOT_ACCOUNT && env.HUBSPOT_SERVICE_KEY && !connectors.default){
      connectors.default={hubspot:{account:env.YARDLINE_CASE_HUBSPOT_ACCOUNT,
        token:env.HUBSPOT_SERVICE_KEY,dailyLimit:1,queueOnly:true}}
    }
    management=createManagement({token,provider,connectors,staffEnv:env,squad,assistants,lookup,activity,handsetPort:server.address().port,studioPort,
      accessPath:resolve('.samples','access.sqlite'),workspaceDirectory:resolve('.samples','workspaces'),
      routing:{file:resolve('.samples','phone-routes.json'),scope:env.YARDLINE_NUMBER_SID,employee:env.PUBLIC_VOICE_TRANSFER_TO,clientRoutes:env.YARDLINE_STAFF_CLIENT_ROUTES},
      keyRegistry:resolve('.samples','local-key-sids.json')})
    management.listen(Number(env.YARDLINE_MANAGE_PORT || 4181),()=>{
      writeFileSync(resolve('.samples','management-token.txt'),token,{mode:0o600})
      env.YARDLINE_MANAGE_PORT=String(management.address().port)
      env.YARDLINE_STUDIO_PORT=String(studioPort)
      console.log('Management at http://127.0.0.1:'+management.address().port+' · token file in .samples/management-token.txt')
      launch()
    })
  }
})
for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>{management?.close();server.shutdown();assistants?.close()})
