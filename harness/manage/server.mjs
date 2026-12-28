import {randomBytes} from 'node:crypto'
import {customerCareGuidance} from '../../src/customer-care.mjs'
import {englishVoices} from '../../src/voice-catalog.mjs'
import {createLookup} from '../../src/knowledge.mjs'
import {gzipSync} from 'node:zlib'
import {createStaffTokenIssuer} from './staff-token.mjs'
import {serviceCommands} from './service-commands.mjs'
import {caseIndustries,caseReasons,caseKinds} from './cases.mjs'
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createAccess } from './access.mjs'
import { createWorkspaces } from './workspaces.mjs'
import { TwilioAdminError } from '../../src/operator/twilio-admin.mjs'
import { compareVersions } from './compare.mjs'
import { numberRoutes } from './number-routes.mjs'

const local = '127.0.0.1'
const read = file => readFileSync(new URL(file,import.meta.url))
const assets = {
  '/metrics-ui.mjs':['metrics-ui.mjs','text/javascript'],
  '/metrics.css':['metrics.css','text/css'],
  '/connections-ui.mjs':['connections-ui.mjs','text/javascript'],
  '/connections.css':['connections.css','text/css'],
  '/privacy-ui.mjs':['privacy-ui.mjs','text/javascript'],
  '/privacy.css':['privacy.css','text/css'],
  '/quality-ui.mjs':['quality-ui.mjs','text/javascript'],
  '/quality.css':['quality.css','text/css'],
  '/workflows-ui.mjs':['workflows-ui.mjs','text/javascript'],
  '/workflows.css':['workflows.css','text/css'],
  '/insights-ui.mjs':['insights-ui.mjs','text/javascript'],
  '/insights.css':['insights.css','text/css'],
  '/voice-vi.m4a':['voice-vi.m4a','audio/mp4'],
  '/voice-library.mjs':['voice-library.mjs','text/javascript'],
  '/voice-library.css':['voice-library.css','text/css'],
  '/evals-ui.mjs':['evals-ui.mjs','text/javascript'],
  '/evals.css':['evals.css','text/css'],
  ...Object.fromEntries(Object.keys(englishVoices).map(name=>{
    const path='/voice-'+name.toLowerCase()+'.m4a'
    return [path,['../showcase'+path,'audio/mp4']]
  })),
  '/twilio-voice.min.js':['../../node_modules/@twilio/voice-sdk/dist/twilio.min.js','text/javascript'],
  '/staff-ui.mjs':['staff-ui.mjs','text/javascript'],
  '/staff.css':['staff.css','text/css'],
  '/tools-ui.mjs':['tools-ui.mjs','text/javascript'],
  '/tools.css':['tools.css','text/css'],
  '/service-ui.mjs':['service-ui.mjs','text/javascript'],
  '/boards-ui.mjs':['boards-ui.mjs','text/javascript'],
  '/boards.css':['boards.css','text/css'],
  '/cases-ui.mjs':['cases-ui.mjs','text/javascript'],
  '/cases.css':['cases.css','text/css'],
  '/catalog.mjs':['catalog.mjs','text/javascript'],
  '/':['index.html','text/html'],
  '/app.mjs':['app.mjs','text/javascript'],
  '/studio-language.mjs':['studio-language.mjs','text/javascript'],
  '/assistants-ui.mjs':['assistants-ui.mjs','text/javascript'],
  '/assistants.css':['assistants.css','text/css'],
  '/files.mjs':['files.mjs','text/javascript'],
  '/files.css':['files.css','text/css'],
  '/suites.mjs':['suites.mjs','text/javascript'],
  '/suites.css':['suites.css','text/css'],
  '/activity-ui.mjs':['activity-ui.mjs','text/javascript'],
  '/activity.css':['activity.css','text/css'],
  '/members-ui.mjs':['members-ui.mjs','text/javascript'],
  '/members.css':['members.css','text/css'],
  '/monitors-ui.mjs':['monitors-ui.mjs','text/javascript'],
  '/monitors.css':['monitors.css','text/css'],
  '/provider-ui.mjs':['provider-ui.mjs','text/javascript'],
  '/provider.css':['provider.css','text/css'],
  '/manage.css':['manage.css','text/css'],
  '/squads.css':['../showcase/squads.css','text/css'],
  '/showcase/squads.mjs':['../showcase/squads.mjs','text/javascript'],
  '/inter.woff2':['../../src/operator/inter.woff2','font/woff2'],
  '/mark.svg':['../showcase/mark.svg','image/svg+xml']
}

function limiter(max) {
  let reset = 0, count = 0
  return () => {
    if (Date.now()>=reset) { reset = Date.now()+60000; count = 0 }
    return ++count <= max
  }
}

// Unlike the read-only operator, this distinct local listener can mutate Twilio resources.
export function createManagement({token,provider,squad,handsetPort,studioPort,keyRegistry,assistants,lookup,activity,routing,accessPath=':memory:',workspaceDirectory,connectors={},caseRequest=fetch,staffEnv={}}) {
  if (!/^[a-z0-9_-]{43,128}$/i.test(token??'') || !squad) throw Error('Missing management configuration')
  const access=createAccess({path:accessPath,rootToken:token})
  const spaces=createWorkspaces({access,connectors,request:caseRequest,directory:workspaceDirectory,primary:{squad,assistants,lookup,activity}})
  const router=routing && numberRoutes({provider,assistants,...routing})
  const created = new Set()
  if (keyRegistry) {
    try {
      const entries=JSON.parse(readFileSync(keyRegistry,'utf8'))
      if (!Array.isArray(entries) || !entries.every(sid=>/^SK[a-f0-9]{32}$/i.test(sid))) throw Error('Invalid key registry')
      for (const sid of entries) created.add(sid)
    } catch (error) { if (error.code!=='ENOENT') throw error }
  }
  const persist = () => {
    if (!keyRegistry) return
    writeFileSync(keyRegistry+'.tmp',JSON.stringify([...created]),{mode:0o600})
    renameSync(keyRegistry+'.tmp',keyRegistry)
  }
  const failed = limiter(15)
  const limits = new Map()
  function forMember(actor) {
    if (!limits.has(actor.memberId)) limits.set(actor.memberId,{
      readLimit:limiter(120),writeLimit:limiter(12),caseLimit:limiter(12),
      bookingLimit:limiter(12),reviewLimit:limiter(12)
    })
    return limits.get(actor.memberId)
  }
  const files=new Map()
  const portLink = port => Number.isInteger(port) && port>1023 && port<=65535 ? 'http://127.0.0.1:'+port+'/' : null
  let launchCode, launchUntil=0
  const browserSessions=new Map()
  const ownerCommands = {
    'POST /local-launch':body=>{
      if(Object.keys(body).length)return null
      launchCode=randomBytes(32).toString('base64url')
      launchUntil=Date.now()+30000
      return {code:launchCode}
    },
    'GET /numbers':()=>provider.listNumbers(),
    'POST /reconcile':body=>activity.reconcile(body),
    'GET /routes':()=>router.snapshot(),
    'POST /routes':body=>router.save(body),
    'GET /keys':async()=>{
      const {keys,truncated}=await provider.listKeys()
      return {keys:keys.map(key=>({...key,canRevoke:key.canRevoke && created.has(key.sid)})),truncated}
    },
    'POST /bind':body=>provider.bindNumber(body.sid,body),
    'POST /create':async body=>{
      const result=await provider.createKey(body)
      created.add(result.key.sid)
      try { persist() } catch { throw new TwilioAdminError(503,'twilio_mutation_uncertain') }
      return result
    },
    'POST /revoke':async body=>{
      if (!created.has(body.sid)) throw new TwilioAdminError(403,'key_out_of_scope')
      const result=await provider.revokeKey(body.sid,body)
      created.delete(body.sid)
      try { persist() } catch { throw new TwilioAdminError(503,'twilio_mutation_uncertain') }
      return result
    },
  }
  const staffToken=createStaffTokenIssuer(staffEnv)
  const localAnswer=createLookup({fastPhrasing:true})
  const commands = {
    'GET /privacy':['read',actor=>access.privacy(actor)],
    'POST /privacy':['manage',(actor,input)=>{
      const policy=access.savePrivacy(actor,input)
      if(!policy.storeChatMetadata)spaces.get(actor).chats=[]
      return policy
    }],
    'GET /evals':['read',actor=>spaces.evaluations(actor).list()],
    'POST /evals':['edit',(actor,input)=>Object.keys(input).length?null:spaces.evaluations(actor).run()],
    'GET /chats':['read',actor=>({items:access.privacy(actor).storeChatMetadata?(spaces.get(actor).chats??[]):[]})],
    'POST /compose':['edit',async(actor,{id,question})=>{
      const workspace=spaces.get(actor)
      const profile=workspace.assistants.get(id)
      if(!profile||typeof question!=='string'||!question.trim()||question.length>320)return null
      const locale=workspace.assistants.list().settings?.[id]?.locale??'en-US'
      const guidance=customerCareGuidance(question,locale,'phone')
      const result=guidance && (guidance.intent==='private-account'||!profile.entries.some(e=>e.question===question))
        ? {matched:false,question:null,answer:guidance.text,intent:guidance.intent}
        : await localAnswer(profile,question)
      if(!access.can(actor,'edit'))return null
      if(!access.privacy(actor).storeChatMetadata)return result
      const rows=workspace.chats??=[]
      rows.unshift({assistant:profile.name,revision:profile.revision,matched:result.matched,guided:Boolean(result.intent),at:new Date().toISOString()})
      if(rows.length>100)rows.pop()
      return result
    }],
    'POST /staff/token':['manage',(actor,body)=>Object.keys(body).length?null:staffToken(actor)],
    'GET /session':['read',actor=>({
      ...actor,staffReady:staffToken.available(actor),handset:access.can(actor,'edit')?portLink(handsetPort):null,
      studio:actor.memberId==='root'?portLink(studioPort):null,
      provider:actor.memberId==='root' && Boolean(provider)
    })],
    'GET /members':['manage',actor=>access.list(actor)],
    'GET /cases':['read',actor=>({
      items:spaces.cases(actor).list({limit:200}),industries:caseIndustries,reasons:caseReasons,kinds:caseKinds,
      assistants:spaces.get(actor).assistants.list().items.map(({id,name})=>({id,name}))
    })],
    'POST /cases':['edit',(actor,input)=>{
      if(!spaces.get(actor).assistants.get(input.assistantId))return null
      return spaces.cases(actor).create(input)
    }],
    'POST /cases/claim':['edit',(actor,{id,revision})=>spaces.cases(actor).claim({id,revision,memberId:actor.memberId})],
    ...serviceCommands(spaces,staffToken.available),
    'GET /monitoring':['read',actor=>spaces.get(actor).activity.monitoring.snapshot()],
    'POST /monitors':['edit',(actor,body)=>spaces.get(actor).activity.monitoring.save(body)],
    'POST /acknowledge':['edit',(actor,body)=>spaces.get(actor).activity.monitoring.acknowledge(body)],
    'POST /members':['manage',(actor,body)=>access.createMember(actor,body)],
    'POST /members/revoke':['manage',(actor,body)=>access.revokeMember(actor,body)],
    'POST /organization':['owner',(actor,body)=>access.createOrganization(actor,body)],
    'GET /activity':['read',actor=>{
      const data=spaces.get(actor).activity.snapshot()
      if(actor.memberId!=='root')return {...data,providers:[],sync:[]}
      return data
    }],
    'GET /squad':['read',actor=>spaces.get(actor).squad.snapshot()],
    'GET /assistants':['read',actor=>spaces.get(actor).assistants.list()],
    'POST /compare':['edit',(actor,body)=>compareVersions(spaces.get(actor).assistants,body)],
    'POST /history':['read',(actor,body)=>({runs:spaces.get(actor).assistants.latestRuns(body.id)})],
    'POST /assistants':['edit',(actor,body)=>spaces.get(actor).assistants.save(body)],
    'POST /restore':['edit',(actor,body)=>spaces.get(actor).assistants.restore(body)],
    'POST /launch':['edit',(actor,body)=>spaces.launch(actor,body)],
    'POST /ask':['edit',(actor,body)=>{
      const scope=spaces.get(actor)
      const assistant=scope.assistants.get(body.id)
      if (!assistant || typeof body.question!=='string' || !body.question.trim() || body.question.length>320) return null
      return spaces.lookupFor(actor)(assistant,body.question)
    }],
    'POST /squad':['edit',(actor,body)=>spaces.get(actor).squad.save(body)],
    'POST /route':['read',(actor,body)=>spaces.get(actor).squad.tryRoute(body.text)]
  }
  const writing = new Set()
  const server = createServer({maxHeaderSize:4096,headersTimeout:5000,requestTimeout:6000},async (req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; connect-src 'self' wss://voice-js.roaming.twilio.com https://eventgw.twilio.com https://eventgw.us1.twilio.com https://sdk.twilio.com; media-src 'self' blob: https://sdk.twilio.com")
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Cross-Origin-Opener-Policy','same-origin')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Permissions-Policy','microphone=(self), camera=(), geolocation=()')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    const send = (status,value) => res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(value))
    const fail = (status,error) => send(status,{error})
    const host = local+':'+req.socket.localPort
    const post = req.method==='POST'
    if (req.socket.remoteAddress!==local || req.headers.host!==host ||
        ((post || req.headers.origin!==undefined) && req.headers.origin!=='http://'+host)) return fail(403,'local_only')
    if(req.method==='GET' && Object.hasOwn(assets,req.url)){
      const [file,type]=assets[req.url]
      const gzip=type.startsWith('text/') && /(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding']??'')
      const key=file+(gzip?':gzip':'')
      let body=files.get(key)
      if(!body){
        try{body=gzip?gzipSync(read(file),{level:5}):read(file)}
        catch{return fail(503,'asset_unavailable')}
        files.set(key,body)
      }
      res.setHeader('Vary','Accept-Encoding')
      if(gzip)res.setHeader('Content-Encoding','gzip')
      return res.writeHead(200,{'Content-Type':type,'Content-Length':body.length}).end(body)
    }
    const credential=/^Bearer ([a-zA-Z0-9_-]+)$/.exec(req.headers.authorization??'')?.[1]
    for(const [key,until] of browserSessions)if(until<=Date.now())browserSessions.delete(key)
    if(post && req.url==='/local-session'){
      if(!credential || credential!==launchCode || Date.now()>=launchUntil)return fail(401,'unauthorized')
      launchCode=undefined
      const key=randomBytes(32).toString('base64url')
      if(browserSessions.size>=8)browserSessions.delete(browserSessions.keys().next().value)
      browserSessions.set(key,Date.now()+15*60*1000)
      return send(200,{key})
    }
    const launched=browserSessions.has(credential)
    if(launched && post && req.url==='/local-lock'){
      browserSessions.delete(credential)
      return send(200,{locked:true})
    }
    if(launched && req.url==='/local-launch')return fail(403,'forbidden')
    let actor
    try { actor=access.authenticate(launched?token:credential) }
    catch {return fail(503,'access_unavailable')}
    if (!actor) {
      return failed() ? fail(401,'unauthorized') : fail(429,'rate_limited')
    }
    const command = req.method+' '+req.url
    const privileged=Object.hasOwn(ownerCommands,command)
    const [permission,handler]=privileged?['owner',(_actor,input)=>ownerCommands[command](input)] : commands[command]??[]
    if (!handler) return fail(404,'unknown_route')
    if (privileged && actor.memberId!=='root') return fail(403,'forbidden')
    const {readLimit,writeLimit,caseLimit,bookingLimit,reviewLimit}=forMember(actor)
    if (!readLimit()) return fail(429,'rate_limited')
    if (['/numbers','/keys','/bind','/create','/revoke'].includes(req.url) && !provider) return fail(503,'twilio_credentials_unconfigured')
    const length = Number(req.headers['content-length']??0)
    const maxSize = req.url==='/assistants' ? 140000 : req.url==='/monitors' ? 16000 : req.url==='/routes' ? 4096 : 1024
    if (req.headers['transfer-encoding'] || length>maxSize || (!post && length)) return fail(400,'invalid_body')
    let input
    if (post) {
      if (req.headers['content-type']!=='application/json' || !length) return fail(415,'json_required')
      try {
        req.setEncoding('utf8')
        let raw=''
        for await (const chunk of req) raw+=chunk
        input=JSON.parse(raw)
        if (!input || Array.isArray(input) || typeof input!=='object') return fail(400,'invalid_body')
      } catch { return fail(400,'invalid_body') }
    }
    const mutation = post && !['/route','/history','/ask'].includes(req.url)
    const scope=actor.organizationId
    const limit=['/cases','/cases/claim','/cases/resolve'].includes(req.url)?caseLimit:
      ['/service/slot','/service/order','/service/propose'].includes(req.url)?bookingLimit:
      ['/service/readback','/service/revoke'].includes(req.url)?reviewLimit:writeLimit
    if (mutation && (writing.has(scope) || !limit())) return fail(429,'busy_or_rate_limited')
    if (mutation) writing.add(scope)
    try {
      if (!access.can(actor,permission)) return fail(403,'forbidden')
      const result = await handler(actor,input)
      if (!access.can(actor,permission)) return fail(403,'forbidden')
      if (!result) return fail(409,'invalid_or_stale_configuration')
      return send(200,result)
    } catch(error) {
      if(error.code==='staff_unavailable')return fail(503,'staff_unavailable')
      if(error.code==='forbidden')return fail(403,'forbidden')
      if(['refund_not_found','invalid_service_order','order_not_found','slot_not_found','proposal_not_found','service_conflict','slot_full','refund_limit','approval_required','proposal_expired'].includes(error.code))return fail(409,error.code)
      if (error instanceof TwilioAdminError) return fail(error.status,error.code)
      if ([400,403,404].includes(error.status) && ['invalid_label','forbidden','forbidden_role','invalid_expiry','member_not_found'].includes(error.code)) return fail(error.status,error.code)
      if (['invalid_case','case_conflict','case_not_found','invalid_configuration','stale_revision','assistant_not_found','revision_not_found','profile_limit','store_busy','routing_changed','phone_number_out_of_scope','provider_unavailable'].includes(error.code)) return fail(409,error.code)
      return fail(503,'operation_unavailable')
    } finally { if (mutation) writing.delete(scope) }
  })
  server.redeem=spaces.redeem
  server.once('close',()=>{spaces.close();access.close()})
  server.maxConnections=24
  const listen=server.listen.bind(server)
  server.listen=(port,callback)=>{
    if (!Number.isInteger(port) || port<0 || port>65535 || typeof callback!=='function') throw Error('Invalid management listener')
    return listen(port,local,callback)
  }
  return server
}
