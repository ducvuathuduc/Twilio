import {createWebSpeech} from './web-speech.mjs'
import {configuration as validateProfile} from './assistant-profile.mjs'
import {isKnowledgeLocale} from './knowledge-session.mjs'
import { createServer } from 'node:http'
import { randomBytes, randomInt } from 'node:crypto'
import { parse } from 'node:querystring'
import { pathToFileURL } from 'node:url'
import { WebSocketServer } from 'ws'
import twilio from 'twilio'
import { Engine } from './engine.mjs'
import { Relay, greeting, normal } from './relay.mjs'
import { packs } from './locales.mjs'
import { reason } from './reason.mjs'
import { ready } from './readiness.mjs'
import { MediaCall } from './media-call.mjs'
import { createDeskSpeech } from './speech.mjs'
import { trialAdmission } from './trial-admission.mjs'
import { publicAdmission } from './public-admission.mjs'
import { route } from './route.mjs'
import { loadPhoneRoutes } from './phone-routes.mjs'
import { KnowledgeSession } from './knowledge-session.mjs'
import { createLookup } from './knowledge.mjs'
import { englishVoices } from './voice-catalog.mjs'
import { createEmployeeTransfer, employeeTransferRoute, isEmployeeClient, transferPrompts, transferRouting } from './employee-transfer.mjs'
import { openBusinessSyncFromEnv } from './business-sync.mjs'
import { openPostCallFromEnv } from './post-call.mjs'

const reconnectable = new Set([1001,1006,1011,1012,1013])
const streamSignals=new Map([['stream-started','stream_started'],['stream-stopped','stream_stopped'],['stream-error','stream_error']])
const sandboxGreeting = (pin, provider) => {
  const spoken = pin.split('').join(', ')
  return 'Hi, I’m Yardline, an AI dispatcher. This call uses a practice schedule. Speech is processed by ' +
    provider + '. Use sample details only. To start, key in ' + spoken + '. Again, ' + spoken + '.'
}
const routedGreeting = (pin, provider, dispatch) => 'Hi, I’m Yardline AI. ' +
  (dispatch ? 'This is a practice schedule. ' : 'Use sample details only. ') +
  'Speech is processed by ' + provider + '. Key in ' + pin.split('').join(', ') + '.'
const escapeXml = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function localizedRoutingGreeting(pin, provider, dispatch, locale) {
  const spoken = pin.split('').join(', ')
  if (locale === 'vi-VN') {
    const purpose = dispatch ? 'Đây là lịch thử nghiệm.' : 'Bạn chỉ dùng thông tin mẫu nhé.'
    return 'Xin chào, tôi là trợ lý AI Yardline. ' + purpose +
      ' Âm thanh được ' + provider + ' xử lý. Bấm mã ' + spoken + '.'
  }
  if (locale === 'es-US') {
    const purpose = dispatch ? 'Este es un horario de prueba.' : 'Usa solo datos de ejemplo.'
    return 'Hola, soy el asistente de IA de Yardline. ' + purpose +
      ' ' + provider + ' procesa la voz. Marca ' + spoken + '.'
  }
  return routedGreeting(pin, provider, dispatch)
}

function compileSandbox(text, signal, context, apiKey, request, fastDirect, directRequests) {
  const draft = route(text, context)
  const slots = {12:'noon',13:'one PM',14:'two PM'}
  return reason(text, {...context,signal,apiKey,fastDirect,directRequests,request:(url,options)=>{
    if(draft.type!=='propose') return {ok:false}
    // Keep raw caller speech in memory. The reasoner still checks that speech
    // before accepting the model decision on this closed set of values.
    const body=JSON.parse(options.body)
    body.input='Move '+draft.site+' to '+slots[draft.hour]+'.'
    return request(url,{...options,body:JSON.stringify(body)})
  }})
}

export function createGateway(env,request=fetch,record=()=>{},speech,postCall,sdkPractice) {
  const fastDirect=env.YARDLINE_FAST_DIRECT==='1'
  const directRequests=env.YARDLINE_DIRECT_REQUESTS==='1'
  const responsiveEndpoint=env.YARDLINE_RESPONSIVE_ENDPOINT==='1'
  const conciseVoice=env.YARDLINE_CONCISE_VOICE==='1'
  const transport=env.VOICE_TRANSPORT || 'relay'
  if(!['cartesia','relay'].includes(transport))throw Error('Unknown voice transport')
  const scheduleLookup = env.SCHEDULE_LOOKUP === undefined || env.SCHEDULE_LOOKUP === '1'
  const clientIdentity=env.VOICE_CLIENT_IDENTITY
  if(clientIdentity!==undefined && (transport!=='cartesia'||!/^[a-zA-Z0-9_]{12,64}$/.test(clientIdentity)
    ||[env.STAGING_CALL_LIMIT,env.STAGING_UNTIL,env.STAGING_DESTINATION].some(v=>v!==undefined))){
    throw Error('Invalid Voice SDK client configuration')
  }
  const prefix=clientIdentity?'/sdk':''
  const webhook=prefix+'/voice'
  const callback=prefix+'/stream-status'
  const mediaEnabled=transport==='cartesia'
  let clientUsed=false
  const {PUBLIC_ORIGIN:origin,TWILIO_ACCOUNT_SID:account,TWILIO_AUTH_TOKEN:token,
    DEMO_PIN:pin,LEDGER_PATH:path='pourshift.sqlite',OPENAI_API_KEY:apiKey} = env
  if (!/^https:\/\/[a-z0-9.-]+$/.test(origin) || !/^AC[0-9a-f]{32}$/i.test(account) || !token) {
    throw Error('Invalid gateway configuration')
  }
  const sandbox=publicAdmission(env,path)
  if (postCall && (!sandbox || !mediaEnabled || clientIdentity)) throw Error('Unexpected post-call configuration')
  // SDK practice selects a trusted, fixed read-only profile at construction.
  // No HTTP or media field may switch it or grant write access.
  if(sdkPractice!==undefined && (!clientIdentity||sandbox||!isKnowledgeLocale(sdkPractice?.locale)))
    throw Error('Invalid SDK rehearsal')
  const practice=sdkPractice && {assistant:validateProfile(sdkPractice.assistant),locale:sdkPractice.locale}
  const phoneRoutes=loadPhoneRoutes(env)
  if (phoneRoutes.size && (!sandbox || !mediaEnabled)) throw Error('Phone routing requires public Media Streams')
  const transferDestination=env.PUBLIC_VOICE_TRANSFER_TO
  if (transferDestination !== undefined && (!phoneRoutes.size ||
    [...phoneRoutes.values()].every(route=>!route.transfer) || phoneRoutes.has(transferDestination))) {
    throw Error('Transfer requires an opted-in route and a separate employee number')
  }
  const clientList = env.PUBLIC_VOICE_TRANSFER_CLIENTS
  if (clientList !== undefined && (typeof clientList !== 'string' || clientList.length > 800 ||
      env.PUBLIC_VOICE_TRANSFER_ROUTES === undefined || clientIdentity)) {
    throw Error('Staff client identities require explicit scoped inbound routing')
  }
  const approvedClients = clientList?.split(',') ?? []
  if (!approvedClients.every(isEmployeeClient)) throw Error('Invalid employee transfer clients')
  const staffRoutes = transferDestination !== undefined || env.PUBLIC_VOICE_TRANSFER_ROUTES !== undefined ?
    transferRouting(transferDestination, env.PUBLIC_VOICE_TRANSFER_ROUTES, phoneRoutes, approvedClients) : null
  const transfer = staffRoutes ? createEmployeeTransfer({
    origin, allowedNumbers:staffRoutes.destinations, allowedClients:staffRoutes.clients
  }) : null
  const knowledgeLookup=createLookup({apiKey,request,fastPhrasing:fastDirect})
  const observeStream=mediaEnabled && !sandbox && env.VOICE_METRICS==='1'
  if (sandbox ? !(typeof apiKey==='string' && apiKey.trim()) : !/^\d{6}$/.test(pin)) {
    throw Error('Invalid gateway configuration')
  }
  // Each public call needs its own speech provider and in-memory ledger. Standard
  // mode keeps the existing single provider budget and shared private ledger.
  const speechProvider=()=>typeof speech==='function' ? speech() : speech??createDeskSpeech(env)
  if (sandbox && mediaEnabled && !speech) createDeskSpeech(env)
  const lab=mediaEnabled && !sandbox ? speechProvider() : null
  const admit=sandbox ? undefined : trialAdmission(env,path)
  if(!sandbox) new Engine({path,pin}).close()
  const calls = new Map()
  const channel=clientIdentity?'voice-sdk':mediaEnabled?'media-streams':'conversation-relay'
  function observe(call,event) {
    if (sandbox) return
    if (event.type==='awaiting_approval') call.reference=event.revision
    try { record({...event,transport:channel,callId:call.id}) } catch { /* The operator view never controls writes. */ }
  }
  let stopped=env.STOP_CALLS==='1'
  let deliveryErrors=0
  function stageApprovedReceipt(call,session,revision) {
    if (!postCall || call.assistant || call.stagedReceipt || call.destination!==env.PUBLIC_VOICE_DESTINATION ||
        !session?.authenticated || !Number.isSafeInteger(revision) || call.released) return
    try {
      const receipt=session.engine.db.prepare(`SELECT id,site,old_hour oldHour,new_hour newHour,
        revision,version,committed_at committedAt FROM receipts WHERE revision=?`).get(revision)
      if (!receipt || !postCall.stage({...receipt,status:'committed'},call.lease.deadline)) {
        deliveryErrors++
        return
      }
      call.stagedReceipt=receipt.id
    } catch { deliveryErrors++ }
  }
  const measure=data=>{if(!sandbox && env.VOICE_METRICS==='1')console.info(JSON.stringify(data))}
  const relay = new WebSocketServer({noServer:true,maxPayload:16384,perMessageDeflate:false})
  function signed(req,url,body) {
    const header = req.headers['x-twilio-signature']
    return header && twilio.validateRequest(token,header,url,body)
  }
  function finishSandbox(call) {
    if(!call.lease || call.released) return
    call.released=true
    call.ended=true
    clearTimeout(call.setupTimer)
    clearTimeout(call.expiryTimer)
    // Transfer closes the stream before Dial completes. Only terminal calls
    // release work early. On shutdown the durable deadline is the fallback.
    if (!stopped && call.stagedReceipt) {
      try { postCall.release(call.stagedReceipt) } catch { deliveryErrors++ }
      void postCall.tick().catch(()=>{deliveryErrors++})
    }
    transfer?.forget(call.sid)
    calls.delete(call.sid)
    try { sandbox.release(call.lease.digest) }
    catch { /* Its durable lease expires at the original deadline. */ }
  }
  function closeSandbox(call) {
    if(call.socket) call.socket.terminate()
    else finishSandbox(call)
  }
  function reject(res) {
    return res.writeHead(200,{'Content-Type':'text/xml','Cache-Control':'no-store'})
      .end('<Response><Reject reason="busy"/></Response>')
  }
  const xmlResponse = (res,xml) => res.writeHead(200,{'Content-Type':'text/xml','Cache-Control':'no-store'}).end(xml)
  function renderMenu(res,call,again=false) {
    const prompt = (again?'Try again. ':'') + 'For dispatch, press 1. ' +
      call.profile.targets.map(({digit,assistant})=>assistant.name+', '+digit+'.').join(' ')
    return xmlResponse(res,'<Response><Gather input="dtmf" numDigits="1" timeout="3" finishOnKey="" actionOnEmptyResult="true"'+
      ' method="POST" action="'+origin+webhook+'?menu='+call.menu.nonce+'"><Say>'+escapeXml(prompt)+'</Say></Gather><Hangup/></Response>')
  }

  const webSpeech=sandbox && mediaEnabled && env.YARDLINE_WEB_SPEECH==='1'
    ? createWebSpeech({origin,openAIKey:apiKey,path:path+'.web-speech',until:Date.parse(env.PUBLIC_VOICE_UNTIL),apiKey:env.CARTESIA_API_KEY})
    : null
  const server = createServer(async (req,res) => {
    if (req.url === '/health' && req.method === 'GET') return res.end('ok')
    if (stopped) return res.writeHead(503).end()
    if(webSpeech && req.url==='/speech-turn')return webSpeech.handle(req,res)
    if (req.url === '/ready' && req.method === 'GET') {
      const open=['available','lookup-only'].includes(server.intakeStatus().state)
      return res.writeHead(open && (sandbox || ready(path)) ? 200 : 503).end()
    }
    const isStatus=observeStream && req.url===callback
    const menuNonce=sandbox && /^\/voice\?menu=([a-f0-9]{32})$/.exec(req.url)?.[1]
    const transferAction=transfer && employeeTransferRoute(req.url)
    if ((!isStatus && req.url !== webhook && !menuNonce && !transferAction) || req.method !== 'POST') return res.writeHead(404).end()
    try {
      let raw = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 16384) return res.writeHead(413).end()
      }
      const form = parse(raw,'&','=',{maxKeys:0})
      if(stopped) return res.writeHead(503).end()
      const sid = form.CallSid
      if (!signed(req,origin+req.url,form) || form.AccountSid !== account ||
        typeof sid !== 'string' || !/^CA[0-9a-f]{32}$/i.test(sid)) return res.writeHead(403).end()
      let call = calls.get(sid)
      if(isStatus){
        const type=streamSignals.get(form.StreamEvent)
        if(!type || typeof form.StreamSid!=='string' || !/^MZ[0-9a-f]{32}$/i.test(form.StreamSid))
          return res.writeHead(400).end()
        // A callback can precede start or arrive after close. It cannot bind a
        // socket, issue a lease, acknowledge playback or change the ledger.
        if(!call)return res.writeHead(204).end()
        const expected=call.streamSid??call.reportedStream
        if(expected && expected!==form.StreamSid)return res.writeHead(403).end()
        call.reportedStream=form.StreamSid
        call.signals??=new Set()
        if(!call.signals.has(type)){
          call.signals.add(type)
          observe(call,{type,locale:call.locale,...(type==='stream_error'?{reason:'transport'}:{})})
        }
        return res.writeHead(204).end()
      }
      if (transferAction) {
        if (!call?.transferring || call.destination!==form.To || !sandbox.matches(form) ||
            Date.now()>=call.lease.deadline) return xmlResponse(res,'<Response><Hangup/></Response>')
        const result=transferAction.kind==='transfer'
          ? transfer.redirect(sid,form.To,transferAction.nonce)
          : transfer.result(sid,form,transferAction.nonce)
        if (result.released) finishSandbox(call)
        return xmlResponse(res,result.xml)
      }
      // A separate private test listener can receive one SDK identity. It only
      // returns Connect/Stream and cannot dial or transfer to a phone number.
      if(clientIdentity && (form.From!=='client:'+clientIdentity || form.To))return res.writeHead(403).end()
      if(sandbox && (!sandbox.matches(form) || (call && (call.destination!==form.To || call.ended || call.tries || Date.now()>=call.lease.deadline)))) return reject(res)
      if (menuNonce) {
        if (!call?.menu || call.menu.nonce!==menuNonce) return reject(res)
        const digit=form.Digits
        const target=call.profile.targets.find(item=>item.digit===digit)
        if (digit===undefined || digit==='' || digit==='1' || target) {
          call.assistant=target?.assistant
          call.menu=null
        } else if (!call.menu.retried) {
          call.menu={nonce:randomBytes(16).toString('hex'),retried:true}
          return renderMenu(res,call,true)
        } else {
          finishSandbox(call)
          return xmlResponse(res,'<Response><Say>That option is unavailable.</Say><Hangup/></Response>')
        }
      }
      const occupied=admit && [...calls.values()].some(c=>c!==call && !c.ended)
      const admission=admit && !occupied && admit(form,call)
      if((admit && !admission) || (clientIdentity && clientUsed && (!call||call.ended))){
        return reject(res)
      }
      if (!call) {
        const profile=phoneRoutes.get(form.To)
        if (sandbox && !profile && form.To!==env.PUBLIC_VOICE_DESTINATION) return reject(res)
        if (calls.size >= 12) return res.writeHead(429).end()
        const lease=sandbox?.admit(form)
        if(sandbox && !lease) return reject(res)
        if(clientIdentity)clientUsed=true
        call = {route:prefix+'/relay/'+randomBytes(20).toString('hex'),sid,id:randomBytes(12).toString('hex'),
          tries:0,turns:0,keys:0,attempts:{count:0},locale:'en-US',lookupOnly:admission?.lookupOnly??false,lease,
          destination:sandbox ? form.To : undefined,profile}
        if(practice)Object.assign(call,practice)
        if (profile?.mode==='assistant') call.assistant=profile.targets[0].assistant
        if (profile?.mode==='menu') call.menu={nonce:randomBytes(16).toString('hex'),retried:false}
        calls.set(sid,call)
        if(sandbox) {
          call.setupTimer=setTimeout(()=>closeSandbox(call),call.menu?60_000:15_000).unref()
          call.expiryTimer=setTimeout(()=>closeSandbox(call),Math.max(0,lease.deadline-Date.now())).unref()
        } else if(admit)setTimeout(()=>{
          if(!call.tries)call.ended=true
        },15000).unref()
        if(!sandbox)setTimeout(()=>{
          calls.delete(sid)
          if(call.socket) call.socket.terminate()
          else if(!call.ended) observe(call,{type:'ended',locale:call.locale,reason:'timeout'})
        },clientIdentity?170000:240000).unref()
      }
      if (call.menu) return renderMenu(res,call,call.menu.retried)
      if (call.profile?.transfer && staffRoutes) {
        call.staff = staffRoutes.select(call.destination, call.assistant)
        call.locale = call.staff?.locale ?? call.locale
      }
      const url = origin.replace('https:','wss:') + call.route
      const finish = sandbox ? (call.staff ? transfer.continuation(call.sid) : '<Hangup/>') : ''
      res.writeHead(200,{'Content-Type':'text/xml','Cache-Control':'no-store'})
      if(mediaEnabled){
        const status=observeStream?' statusCallback="'+origin+callback+'" statusCallbackMethod="POST"':''
        return res.end('<Response><Connect><Stream url="'+url+'"'+status+'/></Connect>'+finish+'</Response>')
      }
      res.end('<Response><Connect><ConversationRelay url="'+url+'" language="en-US" '+
        'partialPrompts="true" dtmfDetection="true" interruptible="speech" '+
        'reportInputDuringAgentSpeech="any" events="tokens-played" applicationReconnect="'+(!sandbox)+'" '+
        'echoPromptFiltering="true"><Language code="en-US"/><Language code="es-US"/>'+
        '<Language code="vi-VN"/></ConversationRelay></Connect>'+finish+'</Response>')
    } catch {
      res.writeHead(400).end()
    }
  })
  server.deliveryStatus=()=>({deliveryErrors,queue:postCall?.status()??null})
  if(webSpeech)server.once('close',webSpeech.close)
  server.intakeStatus=()=>{
    try {
      const status=sandbox?.status()??admit?.status()??{state:'available'}
      if(stopped)status.state='stopped'
      else if(clientUsed)status.state='exhausted'
      else if((admit && [...calls.values()].some(call=>!call.ended)) ||
        (!sandbox && mediaEnabled && [...calls.values()].some(call=>call.socket)) || calls.size>=12)status.state='busy'
      return {...status,transport:channel}
    }catch{return {state:'unavailable',transport:channel}}
  }
  server.stopCalls=()=>{
    stopped=true
    for(const c of calls.values()) {
      if(sandbox) closeSandbox(c)
      else c.socket?.terminate()
    }
    calls.clear()
  }
  server.on('upgrade',(req,socket,head)=>{
    const call = [...calls.values()].find(c=>c.route===req.url)
    const url = origin + req.url
    if (stopped || !call || call.menu || call.ended || call.socket || call.tries >= 4 ||
        (sandbox && (call.tries || Date.now()>=call.lease.deadline)) ||
        (!sandbox && mediaEnabled && (call.tries || [...calls.values()].some(c=>c.socket))) ||
        !(signed(req,url,{}) || signed(req,url.replace('https:','wss:'),{}))) {
      return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    }
    relay.handleUpgrade(req,socket,head,ws=>{
      call.socket = ws
      call.tries++
      let sessionPin=pin
      if(sandbox) {
        do sessionPin=String(randomInt(100_000,1_000_000))
        while(sessionPin===pin)
      }
      const sessionPath=sandbox ? ':memory:' : path
      const provider=mediaEnabled ? (env.VI_STT==='deepgram' ? 'Cartesia and Deepgram' : 'Cartesia') : 'Twilio'
      const hello=sandbox ? (call.profile ? localizedRoutingGreeting(sessionPin,provider,!call.assistant,call.locale) :
        sandboxGreeting(sessionPin,provider)) : practice ? ({'vi-VN':'Đây là trợ lý AI thử nghiệm. Vui lòng nhập mã thử nghiệm sáu chữ số.', 'es-US':'Asistente de prueba. Marca tu código de seis dígitos.', 'en-US':'AI test assistant. Enter your six digit demo PIN.'})[practice.locale] : greeting
      const compile=sandbox ? (text,signal,context)=>compileSandbox(text,signal,context,apiKey,request,fastDirect,directRequests)
        : (text,signal,context)=>reason(text,{...context,apiKey,signal,request,fastDirect,directRequests})
      let session
      let callLab=lab
      let media, sequence=0
      let handoff, speakingHandoff=false
      let reconnectGreeting = '', played = ''
      let authenticationDeadline, awaitingAuth=false, reconnectFrames=0
      const deadline=setTimeout(()=>ws.terminate(),5000)
      const sayLanguage=locale=>ws.send(JSON.stringify({type:'language',ttsLanguage:locale,transcriptionLanguage:locale}))
      const say = message => {
        if (message && ws.readyState===1) ws.send(JSON.stringify({type:'text',token:message,last:true}))
      }
      ws.on('error',()=>ws.terminate())
      ws.on('close',code=>{
        clearTimeout(deadline)
        clearTimeout(authenticationDeadline)
        if(sandbox){
          try {
            if(media) media.close()
            else session?.close()
          } catch { /* The expired sandbox has no state to recover. */ }
          call.socket=null
          if (!call.transferring || !transfer?.retain(call.sid)) finishSandbox(call)
          return
        }
        if(media) media.close()
        else session?.close()
        if(!sandbox && media && lab.usage){
          const {attempts,reservedCredits,viRequests,viSeconds}=lab.usage()
          measure({stage:'process_speech_usage',attempts,reservedCredits,viRequests,viSeconds})
        }
        call.socket = null
        if(session) {
          call.ended=!!lab || !reconnectable.has(code)
          observe(call,{type:call.ended?'ended':'disconnected',locale:call.locale})
        }else if(lab || admit){
          // An upgrade consumed its setup attempt, even if no start frame arrived.
          call.ended=true
          observe(call,{type:'ended',locale:call.locale,reason:'transport'})
        }
      })
      ws.on('message',async (raw,binary)=>{
        try {
          if(stopped || ws.readyState!==1 || (sandbox && Date.now()>=call.lease.deadline)) return ws.terminate()
          const input = JSON.parse(raw.toString())
          if (binary || !input || typeof input !== 'object') return ws.close(1008)
          if ((mediaEnabled?input.event:input.type)==='dtmf' && ++call.keys>100)return ws.close(1008)
          if(mediaEnabled){
            if(input.event==='connected' && !media)return
            if(input.sequenceNumber!==String(++sequence))return ws.close(1008)
            if(input.event==='start' && !media){
              const start=input.start, format=start?.mediaFormat
              if(start?.accountSid!==account || start.callSid!==call.sid || input.streamSid!==start.streamSid ||
                !/^MZ[0-9a-f]{32}$/i.test(input.streamSid) || format?.encoding!=='audio/x-mulaw' ||
                format.sampleRate!==8000 || format.channels!==1)return ws.close(1008)
              clearTimeout(deadline)
              if(sandbox) {
                clearTimeout(call.setupTimer)
                callLab=speechProvider()
              }
              call.streamSid=input.streamSid
              if(call.reportedStream!==input.streamSid)call.signals=undefined
              const observeSession=event=>{
                  if (event.type==='committed') stageApprovedReceipt(call,session,event.revision)
                  if(event.type==='authenticated')clearTimeout(authenticationDeadline)
                  if(event.type==='locked') {
                    if(sandbox) ws.terminate()
                    else authenticationDeadline=setTimeout(()=>ws.terminate(),30000)
                  }
                  observe(call,event)
              }
              const staffPrompt=locale=>{
                if(!call.staff || !transfer.canOffer({destination:call.staff.destination,client:call.staff.client,
                  callerId:call.destination,deadline:call.lease.deadline,locale}))return
                return transferPrompts(locale).intro
              }
              session=call.assistant
                ? new KnowledgeSession({assistant:call.assistant,pin:sessionPin,lookup:knowledgeLookup,attempts:call.attempts,
                  locale:call.locale,observe:observeSession,customerCare:'phone',clarification:true,staffPrompt})
                : new Relay(new Engine({path:sessionPath,pin:sessionPin}),compile,
                  {scheduleLookup,conciseVoice,lookupOnly:call.lookupOnly,phoneReadback:true,locale:call.locale,observe:observeSession})
              authenticationDeadline=setTimeout(()=>ws.terminate(),30000)
              media=new MediaCall(input.streamSid,session,callLab,frame=>{
                if(ws.readyState!==1)return
                if(ws.bufferedAmount>320000)return ws.close(1008)
                ws.send(JSON.stringify(frame))
                if(frame.event==='clear'){
                  handoff=undefined
                  observe(call,{type:'clear_sent'})
                }
                if(frame.event==='mark'){
                  if(speakingHandoff && handoff) handoff.mark=frame.mark.name
                  observe(call,{type:'mark_sent'})
                }
              },metric=>{
                measure(metric)
                if(metric.stage==='voice_turn')observe(call,{...metric,type:'voice_turn',locale:session.locale})
                if(metric.stage==='playback_ack')observe(call,{type:'playback_ack'})
                if(metric.stage==='speech_started')handoff=undefined
                if(['recognition_failed','playback_failed'].includes(metric.stage))
                  observe(call,{type:'error',reason:metric.stage,locale:session.locale})
              },call.assistant ? englishVoices[call.assistant.voice] : undefined,{responsiveEndpoint,quickCommands:directRequests})
              observe(call,{type:'connected',locale:call.locale})
              await media.greet(hello)
              return
            }
            if(!media || !['media','mark','dtmf','stop'].includes(input.event))return ws.close(1008)
            if(input.streamSid!==call.streamSid)return ws.close(1008)
            if(input.event==='stop')return ws.close(1000)
            if (call.transferring) return
            if (call.staff && input.event==='dtmf' && media.canTransfer) {
              const digit=input.dtmf?.digit
              const prompts=transferPrompts(session.locale)
              const details={sid:call.sid,destination:call.staff.destination,client:call.staff.client,callerId:call.destination,
                deadline:call.lease.deadline,locale:session.locale}
              if (handoff?.ready && digit==='1') {
                const timely=handoff.until>Date.now()
                handoff=undefined
                if (timely && transfer.confirm(details)) {
                  call.transferring=true
                  return ws.close(1000)
                }
                return media.greet(prompts.expired)
              }
              if (handoff?.ready && digit==='2') {
                handoff=undefined
                return media.greet(prompts.canceled)
              }
              handoff=undefined
              if (digit==='0' && transfer.canOffer(details)) {
                handoff={}
                speakingHandoff=true
                try { await media.greet(prompts.request) }
                finally { speakingHandoff=false }
                return
              }
            }
            // A key while the confirmation is playing may cancel it but cannot arm a transfer.
            if (handoff && input.event==='dtmf') handoff=undefined
            const wasAuthenticated=session.authenticated
            const pending=handoff
            await media.receive(input,mark=>{
              if (pending && handoff===pending && mark===pending.mark && media.canTransfer) {
                pending.ready=true
                pending.until=Date.now()+8000
              }
            })
            if (!wasAuthenticated && session.authenticated && call.staff) {
              // Wait for the welcome playback before announcing the next optional action.
              call.offerTransfer=true
            } else if (call.offerTransfer && input.event==='mark' && media.canTransfer) {
              call.offerTransfer=false
              await media.greet(transferPrompts(session.locale).intro)
            }
            if(session.ended)ws.close(1000)
            return
          }
          if(typeof input.type!=='string')return ws.close(1008)
          if (!session) {
            const reconnect=input.connectionType==='reconnect'
            if (input.type !== 'setup' || input.callSid !== call.sid || input.accountSid !== account ||
              !/^VX[0-9a-f]{32}$/i.test(input.sessionId) ||
              (call.sessionId ? !reconnect || input.sessionId!==call.sessionId
                : reconnect || (input.connectionType!==undefined && input.connectionType!=='initial')) ||
              (input.reconnectAttempt!==undefined && (!reconnect || ![1,2,3].includes(input.reconnectAttempt)))) {
              return ws.close(1008)
            }
            clearTimeout(deadline)
            if(sandbox) clearTimeout(call.setupTimer)
            call.sessionId = input.sessionId
            let reconnectCode
            if(reconnect) {
              call.reconnectCodes ??= new Set()
              do reconnectCode=String(randomInt(10000)).padStart(4,'0')
              while(call.reconnectCodes.has(reconnectCode))
              call.reconnectCodes.add(reconnectCode)
            }
            session = new Relay(new Engine({path:sessionPath,pin:sessionPin}),compile,
              {scheduleLookup,conciseVoice,locale:call.locale,lookupOnly:call.lookupOnly,supportsLongPause:false,attempts:call.attempts,reconnectCode,observe:event=>{
                if(event.type==='authenticated') {
                  awaitingAuth=false
                  clearTimeout(authenticationDeadline)
                }
                if(event.type==='locked'){
                  if(sandbox) return ws.terminate()
                  awaitingAuth=true
                  clearTimeout(authenticationDeadline)
                  authenticationDeadline=setTimeout(()=>ws.terminate(),30000)
                }
                observe(call,event)
              }})
            observe(call,{type:reconnect?'reconnected':'connected',locale:call.locale})
            if (reconnect) {
              awaitingAuth=true
              authenticationDeadline=setTimeout(()=>ws.close(1008),30000)
              const intro=packs[call.locale].reconnect(reconnectCode.split('').join(' '),call.reference)
              reconnectGreeting = normal(intro)
              if(call.locale!=='en-US') sayLanguage(call.locale)
              return say(intro)
            }
            if(sandbox) authenticationDeadline=setTimeout(()=>ws.terminate(),30000)
            return say(hello)
          }
          if (input.type==='setup' || (awaitingAuth && ++reconnectFrames>550)) return ws.close(1008)
          // Replayed and fresh user events have no provenance in the documented payload.
          // Before playback, discard all user input. After playback, Relay still requires the new code and PIN.
          if (reconnectGreeting) {
            if (input.type === 'info' && input.name === 'tokensPlayed' && typeof input.value === 'string') {
              played = (played + normal(input.value)).slice(-reconnectGreeting.length)
              if (played === reconnectGreeting) reconnectGreeting = ''
            }
            return
          }
          if (!awaitingAuth && input.type === 'prompt' && input.last && ++call.turns > 16) {
            return ws.close(1008)
          }
          const previous=session.locale
          const text = await session.receive(input)
          if (session.ended) return ws.close(1000)
          if (text && previous!==session.locale && ws.readyState===1) {
            call.locale=session.locale
            sayLanguage(session.locale)
          }
          say(text)
        } catch {
          ws.close(1008)
        }
      })
    })
  })
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.OPENAI_API_KEY) throw Error('OPENAI_API_KEY required for live proposal inference')
  let operator
  const postCall=openPostCallFromEnv(process.env)
  const server=createGateway(process.env,fetch,event=>operator?.record(event),undefined,postCall)
  const deliveryTimer=postCall ? setInterval(()=>postCall.tick().catch(()=>{}),15_000).unref() : undefined
  if(postCall)void postCall.tick().catch(()=>{})
  const sync=openBusinessSyncFromEnv(process.env)
  const tick=()=>sync.tick().catch(()=>{})
  const syncTimer=sync ? setInterval(tick,15_000).unref() : undefined
  if(sync) void tick()
  if(process.env.OPERATOR_PORT || process.env.OPERATOR_TOKEN) {
    const port=Number(process.env.OPERATOR_PORT)
    if(!Number.isInteger(port) || port<1 || port>65535 || !process.env.OPERATOR_TOKEN) throw Error('Invalid operator configuration')
    const {createOperator}=await import('./operator/server.mjs')
    operator=createOperator({path:process.env.LEDGER_PATH||'pourshift.sqlite',token:process.env.OPERATOR_TOKEN,
      intake:server.intakeStatus,delivery:server.deliveryStatus,log:event=>console.info(JSON.stringify(event))})
    operator.listen(port,'127.0.0.1')
  }
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>{
    server.stopCalls()
    server.close()
    operator?.close()
    clearInterval(syncTimer)
    clearInterval(deliveryTimer)
    postCall?.close()
    sync?.close()
  })
  server.listen(Number(process.env.PORT || 8080),'127.0.0.1')
}
