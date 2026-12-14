import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import twilio from 'twilio'
import { createGateway } from '../../src/server.mjs'

const scenario = {
  PUBLIC_ORIGIN:'https://loopback.invalid',TWILIO_ACCOUNT_SID:'AC'+'1'.repeat(32),
  TWILIO_AUTH_TOKEN:randomBytes(20).toString('hex'),DEMO_PIN:'342551',
}
const levels = [1,5,10,25,50,100]
for (const level of levels) {
  const dir=mkdtempSync(join(tmpdir(),'pourshift-admission-'))
  const server=createGateway({...scenario,LEDGER_PATH:join(dir,'ledger.sqlite')})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  try {
    const began=performance.now()
    const outcomes=await Promise.all(Array.from({length:level},async (_,index)=>{
      const body={AccountSid:scenario.TWILIO_ACCOUNT_SID,CallSid:'CA'+index.toString(16).padStart(32,'0')}
      const signature=twilio.getExpectedTwilioSignature(scenario.TWILIO_AUTH_TOKEN,scenario.PUBLIC_ORIGIN+'/voice',body)
      const response=await fetch(origin+'/voice',{
        method:'POST',headers:{'x-twilio-signature':signature},body:new URLSearchParams(body),
        signal:AbortSignal.timeout(10000),
      })
      const result=await response.text()
      if(response.status===200) assert.match(result,/<ConversationRelay /)
      return response.status
    }))
    const statuses=Object.fromEntries([...new Set(outcomes)].sort().map(code=>[code,outcomes.filter(x=>x===code).length]))
    console.log(JSON.stringify({level,statuses,wallMs:Number((performance.now()-began).toFixed(2))}))
    assert.deepEqual(statuses,level<=12 ? {200:level} : {200:12,429:level-12})
  } finally {
    await new Promise((resolve,reject)=>server.close(error=>error ? reject(error) : resolve()))
    rmSync(dir,{recursive:true,force:true})
  }
}
