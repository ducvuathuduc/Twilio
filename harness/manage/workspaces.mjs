import {createEvals} from './evals.mjs'
import {createServiceOrderStore} from './service-orders.mjs'
import {createCaseSync} from './case-sync.mjs'
import {createCaseStore,caseIndustries} from './cases.mjs'
import {randomBytes,randomInt,randomUUID} from 'node:crypto'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {createActivity} from './activity.mjs'
import {createAssistantStore} from './assistants-store.mjs'
import {createSquad} from './routing.mjs'
import {isKnowledgeLocale} from '../../src/knowledge-session.mjs'
import {createLookup} from '../../src/knowledge.mjs'

// The organization is resolved from a checked credential only, never from an HTTP input.
export function createWorkspaces({access,directory,primary,clock=Date.now,connectors={},request=fetch}) {
  const workspaces=new Map([['default',primary]])
  const launches=new Map()
  function get(actor) {
    if(!access.can(actor,'read'))throw Error('Access expired')
    const id=actor.organizationId
    if(!workspaces.has(id)) {
      if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid organization')
      const path=join(directory,id)
      mkdirSync(path,{recursive:true,mode:0o700})
      workspaces.set(id,{
        assistants:createAssistantStore(join(path,'assistants.sqlite'),{seed:false}),
        squad:createSquad(join(path,'squad.json')),
        activity:createActivity({},Date.now,join(path,'monitors.json')),
        lookup:primary.lookup
      })
    }
    return workspaces.get(id)
  }
  function evaluations(actor){
    const scope=get(actor)
    if(!scope.evals){
      const folder=actor.organizationId==='default'?directory:join(directory,actor.organizationId)
      if(folder)mkdirSync(folder,{recursive:true,mode:0o700})
      scope.evals=createEvals(folder?join(folder,'evaluations.sqlite'):':memory:')
    }
    return scope.evals
  }
  function service(actor) {
    const scope=get(actor)
    if(!scope.service){
      const id=actor.organizationId
      const folder=id==='default'?directory:join(directory,id)
      if(folder)mkdirSync(folder,{recursive:true,mode:0o700})
      const db=name=>folder?join(folder,name+'.sqlite'):':memory:'
      const destinations=Object.hasOwn(connectors,id)?connectors[id]:{}
      if(!folder && Object.keys(destinations).length)throw Error('Persistent workspace required')
      const orders=createServiceOrderStore(db('service-orders'),{clock})
      try{
        const sync=createCaseSync({path:db('case-exports'),organizationId:id,destinations,clock,request})
        const queueOnly=destinations.hubspot?.queueOnly===true
        const tick=()=>sync.tick().catch(()=>{scope.service.deliveryError=true})
        const timer=Object.keys(destinations).length&&!queueOnly?setInterval(tick,15000).unref():null
        scope.service={orders,sync,timer,queueOnly,deliveryError:false}
      }catch(error){orders.close();throw error}
    }
    return scope.service
  }
  function cases(actor) {
    const scope=get(actor)
    if(!scope.cases){
      const folder=actor.organizationId==='default'?directory:join(directory,actor.organizationId)
      if(folder)mkdirSync(folder,{recursive:true,mode:0o700})
      scope.cases=createCaseStore(folder?join(folder,'service-cases.sqlite'):':memory:')
    }
    return scope.cases
  }
  const localLookup=createLookup({fastPhrasing:true})
  function lookupFor(actor){
    const scope=get(actor)
    return access.privacy(actor).localMatching?localLookup:scope.lookup
  }
  function launch(actor,{id,revision,locale='en-US',industry='general'}) {
    if(!caseIndustries.includes(industry))return null
    if (!access.can(actor,'edit') || !isKnowledgeLocale(locale))return null
    const workspace=get(actor)
    const assistant=workspace.assistants.get(id)
    if(!assistant || assistant.revision!==revision)return null
    const now=clock()
    for(const [key,grant] of launches){
      if(now>=grant.expiry||grant.actor.memberId===actor.memberId)launches.delete(key)
    }
    if(launches.size>=64)return null
    const grant=randomBytes(32).toString('base64url')
    const challenge=randomInt(100000,1000000).toString()
    const expiry=now+90000
    launches.set(grant,{actor,assistant,challenge,expiry,locale,industry})
    return {grant,challenge,expiresAt:new Date(expiry).toISOString()}
  }
  function redeem(grant) {
    const record=launches.get(grant)
    launches.delete(grant)
    if(!record||clock()>=record.expiry||!access.can(record.actor,'edit'))return null
    const {activity}=get(record.actor)
    const lookup=(...args)=>lookupFor(record.actor)(...args)
    const {actor,assistant,challenge,locale}=record
    const requestId=randomUUID()
    function requestService(reason){
      if(!access.can(actor,'edit'))throw Error('Access expired')
      return cases(actor).create({requestId,assistantId:assistant.id,industry:record.industry,kind:'service',reason})
    }
    return {assistant,activity,lookup,requestService,pin:challenge,locale,valid:()=>access.can(actor,'edit')}
  }
  function close() {
    launches.clear()
    for (const [id,workspace] of workspaces) if(id!=='default')workspace.assistants.close()
    for(const workspace of workspaces.values())workspace.cases?.close()
    for(const {service} of workspaces.values())if(service){
      clearInterval(service.timer)
      service.sync.close()
      service.orders.close()
    }
    for(const scope of workspaces.values())scope.evals?.close()
    workspaces.clear()
  }
  return {get,evaluations,cases,service,lookupFor,launch,redeem,close}
}
