import { randomInt } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { dispatchAgents } from '../../src/dispatch-squad.mjs'
import { englishVoices } from '../../src/voice-catalog.mjs'
import { Engine } from '../../src/engine.mjs'
import { Relay } from '../../src/relay.mjs'
import { reason, voiceModel } from '../../src/reason.mjs'
import { directVoiceModel as directModel } from '../../src/voice-policy.mjs'

const voices = Object.keys(englishVoices)
export function interpretLocal(text,options,fastDirect) {
  return reason(text,{...options,fastDirect})
}
const examples = [
  {text:'What time is my East delivery?',agent:'lookup'},
  {text:'When is the West pour?',agent:'lookup'},
  {text:'Move East to one PM.',agent:'scheduler'},
  {text:'Check receipt for reference two.',agent:'recovery'}
]
const valid = settings => Number.isSafeInteger(settings?.revision) && settings.revision > 0 &&
  voices.includes(settings.voice) && typeof settings.scheduleLookup==='boolean'

export function squadSnapshot(settings={voice:'Savannah',scheduleLookup:true,revision:1},events=[]) {
  const {voice,scheduleLookup,revision} = settings
  return {agents:dispatchAgents,examples,voices,voice,scheduleLookup,revision,events:events.slice()}
}

export function createSquad(file) {
  let settings = {revision:1,voice:'Savannah',scheduleLookup:true}
  if (file) {
    try {
      settings = JSON.parse(readFileSync(file,'utf8'))
      if (!valid(settings)) throw Error('Invalid squad settings')
    } catch (err) { if (err.code!=='ENOENT') throw err }
  }
  const events = []
  const snapshot = () => ({...squadSnapshot(settings,events),fastDirect:settings.fastDirect===true,voiceModel,directModel})
  return {
    snapshot,
    voice:()=>settings.voice,
    lookupEnabled:()=>settings.scheduleLookup,
    fastDirect:()=>settings.fastDirect===true,
    observe(agent) {
      if (!dispatchAgents.some(a=>a.id===agent)) return
      events.unshift({agent,at:new Date().toISOString()})
      events.length = Math.min(events.length,24)
    },
    save(input) {
      if (!valid(input) || input.revision!==settings.revision) return null
      if (input.fastDirect!==undefined && typeof input.fastDirect!=='boolean') return null
      const next = {revision:settings.revision+1,voice:input.voice,scheduleLookup:input.scheduleLookup,
        fastDirect:input.fastDirect??(settings.fastDirect===true)}
      if (file) {
        writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600})
        renameSync(file+'.tmp',file)
      }
      settings = next
      return snapshot()
    },
    async tryRoute(text) {
      if (!examples.some(example=>example.text===text)) return null
      // Exercise the real relay with an isolated ledger and a fixed proposal adapter.
      const pin = String(randomInt(100000,1000000))
      const relay = new Relay(new Engine({path:':memory:',pin}),
        async source=>({type:'propose',source,site:'East',hour:13}),{scheduleLookup:settings.scheduleLookup})
      try {
        for (const digit of pin) await relay.receive({type:'dtmf',digit})
        await relay.receive({type:'prompt',last:true,voicePrompt:text})
        return {agent:relay.agent}
      } finally { relay.close() }
    }
  }
}
