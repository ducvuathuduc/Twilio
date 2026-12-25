import {readFileSync,statSync} from 'node:fs'
import {isAbsolute} from 'node:path'
import {configuration} from './assistant-profile.mjs'

function requireValue(condition) {
  if (!condition) throw Error('Invalid public voice routing')
}
const numberPattern = /^\+[1-9]\d{7,14}$/
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i

export function allowedDestinations(env) {
  const numbers=[env.PUBLIC_VOICE_DESTINATION]
  if (env.PUBLIC_VOICE_DESTINATIONS!==undefined) {
    requireValue(typeof env.PUBLIC_VOICE_DESTINATIONS==='string')
    numbers.push(...env.PUBLIC_VOICE_DESTINATIONS.split(','))
  }
  requireValue(numbers.length<=8 && new Set(numbers).size===numbers.length &&
    numbers.every(n=>typeof n==='string' && numberPattern.test(n)))
  return new Set(numbers)
}

export function validateRoute({number,mode,transfer,targets}) {
  requireValue(typeof number==='string' && numberPattern.test(number))
  requireValue(['assistant','menu','dispatch'].includes(mode) && typeof transfer==='boolean' && Array.isArray(targets))
  requireValue(mode==='menu' ? targets.length>=1 && targets.length<=7 : targets.length===(mode==='assistant'?1:0))
  const ids=new Set(), digits=new Set()
  const pinned=targets.map(({digit,assistant})=>{
    requireValue(typeof digit==='string' && (mode==='assistant'?digit==='1':/^[2-8]$/.test(digit)))
    const {id,revision}=assistant
    requireValue(typeof id==='string' && uuid.test(id) && Number.isSafeInteger(revision) && revision>0)
    requireValue(!digits.has(digit) && !ids.has(id))
    digits.add(digit)
    ids.add(id)
    const profile=configuration(assistant)
    return {digit,assistant:{...profile,id,revision}}
  })
  return {number,mode,transfer,targets:pinned.sort((a,b)=>a.digit.localeCompare(b.digit))}
}

export function loadPhoneRoutes(env) {
  const path=env.PUBLIC_VOICE_ROUTES
  if (path===undefined) return new Map()
  requireValue(env.PUBLIC_VOICE_SANDBOX==='1' && typeof path==='string' && isAbsolute(path))
  const stats=statSync(path)
  requireValue(stats.isFile() && stats.size<=8*1024*1024)
  const {revision,routes}=JSON.parse(readFileSync(path,'utf8'))
  const allowed=allowedDestinations(env)
  requireValue(Number.isSafeInteger(revision) && revision>0 && Array.isArray(routes) && routes.length===allowed.size)
  const result = new Map()
  for (const item of routes) {
    const route=validateRoute(item)
    requireValue(allowed.has(route.number) && !result.has(route.number))
    const usesLegacyTransfer = env.PUBLIC_VOICE_TRANSFER_ROUTES === undefined || env.PUBLIC_VOICE_TRANSFER_TO !== undefined
    if (route.transfer && usesLegacyTransfer) {
      const employee = env.PUBLIC_VOICE_TRANSFER_TO
      requireValue(typeof employee === 'string' && numberPattern.test(employee) && !allowed.has(employee))
    }
    result.set(route.number,route)
  }
  return result
}
