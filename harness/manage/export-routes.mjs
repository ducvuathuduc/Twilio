// Build the private runtime manifest only from currently verified Twilio assignments.
// The manifest contains published answers. It must never be served by the public worker.
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createTwilioAdmin} from '../../src/operator/twilio-admin.mjs'
import {createAssistantStore} from './assistants-store.mjs'
import {numberRoutes} from './number-routes.mjs'

const env=process.env
const provider=createTwilioAdmin({
  accountSid:env.TWILIO_ACCOUNT_SID,authToken:env.TWILIO_AUTH_TOKEN,
  publicOrigin:env.PUBLIC_ORIGIN,allowedPhoneNumberSid:env.YARDLINE_NUMBER_SID
})
if(!env.PUBLIC_ORIGIN)throw Error('Configure PUBLIC_ORIGIN to match the signed callback.')
const assistants=createAssistantStore(resolve('.samples','assistants.sqlite'))
try {
  const routes=numberRoutes({provider,assistants,file:resolve('.samples','phone-routes.json'),
    scope:env.YARDLINE_NUMBER_SID,employee:env.PUBLIC_VOICE_TRANSFER_TO})
  const manifest=await routes.manifest()
  const file=resolve('.samples','gateway-routes-v'+manifest.revision+'.json')
  writeFileSync(file,JSON.stringify(manifest),{flag:'wx',mode:0o600})
  console.log('Exported verified phone routes. Revision',manifest.revision,'Number count',manifest.routes.length)
}finally{assistants.close()}
