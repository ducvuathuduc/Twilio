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

const reconnectable = new Set([1001,1006,1011,1012,1013])
const streamSignals=new Map([['stream-started','stream_started'],['stream-stopped','stream_stopped'],['stream-error','stream_error']])

export function createGateway(env,request=fetch,record=()=>{},speech) {
  const transport=env.VOICE_TRANSPORT || 'relay'
  if(!['cartesia','relay'].includes(transport))throw Error('Unknown voice transport')
  const clientIdentity=env.VOICE_CLIENT_IDENTITY
  if(clientIdentity!==undefined && (transport!=='cartesia'||!/^[a-zA-Z0-9_]{12,64}$/.test(clientIdentity)
    ||[env.STAGING_CALL_LIMIT,env.STAGING_UNTIL,env.STAGING_DESTINATION].some(v=>v!==undefined))){
    throw Error('Invalid Voice SDK client configuration')
  }
  const prefix=clientIdentity?'/sdk':''
  const webhook=prefix+'/voice'
  const callback=prefix+'/stream-status'
  const observeStream=transport==='cartesia'&&env.VOICE_METRICS==='1'
  let clientUsed=false
  const lab=transport==='cartesia' ? speech??createDeskSpeech(env) : null
  const {PUBLIC_ORIGIN:origin,TWILIO_ACCOUNT_SID:account,TWILIO_AUTH_TOKEN:token,
    DEMO_PIN:pin,LEDGER_PATH:path='pourshift.sqlite',OPENAI_API_KEY:apiKey} = env
  if (!/^https:\/\/[a-z0-9.-]+$/.test(origin) || !/^AC[0-9a-f]{32}$/i.test(account)
    || !token || !/^\d{6}$/.test(pin)) throw Error('Invalid gateway configuration')
  const admit=trialAdmission(env,path)
  new Engine({path,pin}).close()
  const calls = new Map()
  const channel=clientIdentity?'voice-sdk':lab?'media-streams':'conversation-relay'
  function observe(call,event) {
    if (event.type==='awaiting_approval') call.reference=event.revision
    try { record({...event,transport:channel,callId:call.id}) } catch { /* The operator view never controls writes. */ }
  }
  let stopped=env.STOP_CALLS==='1'
  const measure=data=>{if(env.VOICE_METRICS==='1')console.info(JSON.stringify(data))}
  const relay = new WebSocketServer({noServer:true,maxPayload:16384,perMessageDeflate:false})
  function signed(req,url,body) {
    const header = req.headers['x-twilio-signature']
    return header && twilio.validateRequest(token,header,url,body)
  }

  const server = createServer(async (req,res) => {
    if (req.url === '/health' && req.method === 'GET') return res.end('ok')
    if (stopped) return res.writeHead(503).end()
    if (req.url === '/ready' && req.method === 'GET') {
      const open=['available','lookup-only'].includes(server.intakeStatus().state)
      return res.writeHead(open && ready(path)?200:503).end()
    }
    const isStatus=observeStream && req.url===callback
    if ((!isStatus && req.url !== webhook) || req.method !== 'POST') return res.writeHead(404).end()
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
      if (!signed(req,origin+(isStatus?callback:webhook),form) || form.AccountSid !== account ||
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
      // A separate private test listener can receive one SDK identity. It only
      // returns Connect/Stream and cannot dial or transfer to a phone number.
      if(clientIdentity && (form.From!=='client:'+clientIdentity || form.To))return res.writeHead(403).end()
      const occupied=admit && [...calls.values()].some(c=>c!==call && !c.ended)
      const admission=admit && !occupied && admit(form,call)
      if((admit && !admission) || (clientIdentity && clientUsed && (!call||call.ended))){
        return res.writeHead(200,{'Content-Type':'text/xml','Cache-Control':'no-store'})
          .end('<Response><Reject reason="busy"/></Response>')
      }
      if (!call) {
        if (calls.size >= 12) return res.writeHead(429).end()
        if(clientIdentity)clientUsed=true
        call = {route:prefix+'/relay/'+randomBytes(20).toString('hex'),sid,id:randomBytes(12).toString('hex'),
          tries:0,turns:0,keys:0,attempts:{count:0},locale:'en-US',lookupOnly:admission?.lookupOnly??false}
        calls.set(sid,call)
        if(admit)setTimeout(()=>{
          if(!call.tries)call.ended=true
        },15000).unref()
        setTimeout(()=>{
          calls.delete(sid)
          if(call.socket) call.socket.terminate()
          else if(!call.ended) observe(call,{type:'ended',locale:call.locale,reason:'timeout'})
        },240000).unref()
      }
      const url = origin.replace('https:','wss:') + call.route
      res.writeHead(200,{'Content-Type':'text/xml','Cache-Control':'no-store'})
      if(lab){
        const status=observeStream?' statusCallback="'+origin+callback+'" statusCallbackMethod="POST"':''
        return res.end('<Response><Connect><Stream url="'+url+'"'+status+'/></Connect></Response>')
      }
      res.end('<Response><Connect><ConversationRelay url="'+url+'" language="en-US" '+
        'partialPrompts="true" dtmfDetection="true" interruptible="speech" '+
        'reportInputDuringAgentSpeech="any" events="tokens-played" applicationReconnect="true" '+
        'echoPromptFiltering="true"><Language code="en-US"/><Language code="es-US"/>'+
        '<Language code="vi-VN"/></ConversationRelay></Connect></Response>')
    } catch {
      res.writeHead(400).end()
    }
  })
  server.intakeStatus=()=>{
    try {
      const status=admit?.status()??{state:'available'}
      if(stopped)status.state='stopped'
      else if(clientUsed)status.state='exhausted'
      else if((admit && [...calls.values()].some(call=>!call.ended)) ||
        (lab && [...calls.values()].some(call=>call.socket)) || calls.size>=12)status.state='busy'
      return {...status,transport:channel}
    }catch{return {state:'unavailable',transport:channel}}
  }
  server.stopCalls=()=>{
    stopped=true
    for(const c of calls.values()) c.socket?.terminate()
    calls.clear()
  }
  server.on('upgrade',(req,socket,head)=>{
    const call = [...calls.values()].find(c=>c.route===req.url)
    const url = origin + req.url
    if (stopped || !call || call.ended || call.socket || call.tries >= 4 ||
        (lab && (call.tries || [...calls.values()].some(c=>c.socket))) ||
        !(signed(req,url,{}) || signed(req,url.replace('https:','wss:'),{}))) {
      return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    }
    relay.handleUpgrade(req,socket,head,ws=>{
      call.socket = ws
      call.tries++
      let session
      let media, sequence=0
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
        if(media) media.close()
        else session?.close()
        if(media && lab.usage){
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
          if(stopped || ws.readyState!==1) return ws.terminate()
          const input = JSON.parse(raw.toString())
          if (binary || !input || typeof input !== 'object') return ws.close(1008)
          if ((lab?input.event:input.type)==='dtmf' && ++call.keys>100)return ws.close(1008)
          if(lab){
            if(input.event==='connected' && !media)return
            if(input.sequenceNumber!==String(++sequence))return ws.close(1008)
            if(input.event==='start' && !media){
              const start=input.start, format=start?.mediaFormat
              if(start?.accountSid!==account || start.callSid!==call.sid || input.streamSid!==start.streamSid ||
                !/^MZ[0-9a-f]{32}$/i.test(input.streamSid) || format?.encoding!=='audio/x-mulaw' ||
                format.sampleRate!==8000 || format.channels!==1)return ws.close(1008)
              clearTimeout(deadline)
              call.streamSid=input.streamSid
              if(call.reportedStream!==input.streamSid)call.signals=undefined
              session=new Relay(new Engine({path,pin}),(text,signal,ctx)=>reason(text,{...ctx,apiKey,signal,request}),
                {lookupOnly:call.lookupOnly,observe:event=>{
                  if(event.type==='authenticated')clearTimeout(authenticationDeadline)
                  if(event.type==='locked')authenticationDeadline=setTimeout(()=>ws.terminate(),30000)
                  observe(call,event)
                }})
              authenticationDeadline=setTimeout(()=>ws.terminate(),30000)
              media=new MediaCall(input.streamSid,session,lab,frame=>{
                if(ws.readyState!==1)return
                if(ws.bufferedAmount>320000)return ws.close(1008)
                ws.send(JSON.stringify(frame))
                if(frame.event==='clear')observe(call,{type:'clear_sent'})
                if(frame.event==='mark')observe(call,{type:'mark_sent'})
              },metric=>{
                measure(metric)
                if(metric.stage==='voice_turn')observe(call,{...metric,type:'voice_turn',locale:session.locale})
                if(metric.stage==='playback_ack')observe(call,{type:'playback_ack'})
                if(['recognition_failed','playback_failed'].includes(metric.stage))
                  observe(call,{type:'error',reason:metric.stage,locale:session.locale})
              })
              observe(call,{type:'connected',locale:call.locale})
              await media.greet()
              return
            }
            if(!media || !['media','mark','dtmf','stop'].includes(input.event))return ws.close(1008)
            if(input.event==='stop')return ws.close(1000)
            await media.receive(input)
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
            call.sessionId = input.sessionId
            let reconnectCode
            if(reconnect) {
              call.reconnectCodes ??= new Set()
              do reconnectCode=String(randomInt(10000)).padStart(4,'0')
              while(call.reconnectCodes.has(reconnectCode))
              call.reconnectCodes.add(reconnectCode)
            }
            session = new Relay(new Engine({path,pin}), (text,signal,context)=>reason(text,{...context,apiKey,signal,request}),
              {locale:call.locale,lookupOnly:call.lookupOnly,supportsLongPause:false,attempts:call.attempts,reconnectCode,observe:event=>{
                if(event.type==='authenticated') {
                  awaitingAuth=false
                  clearTimeout(authenticationDeadline)
                }
                if(event.type==='locked'){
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
            return say(greeting)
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
  const server=createGateway(process.env,fetch,event=>operator?.record(event))
  if(process.env.OPERATOR_PORT || process.env.OPERATOR_TOKEN) {
    const port=Number(process.env.OPERATOR_PORT)
    if(!Number.isInteger(port) || port<1 || port>65535 || !process.env.OPERATOR_TOKEN) throw Error('Invalid operator configuration')
    const {createOperator}=await import('./operator/server.mjs')
    operator=createOperator({path:process.env.LEDGER_PATH||'pourshift.sqlite',token:process.env.OPERATOR_TOKEN,
      intake:server.intakeStatus,log:event=>console.info(JSON.stringify(event))})
    operator.listen(port,'127.0.0.1')
  }
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>{
    server.stopCalls()
    server.close()
    operator?.close()
  })
  server.listen(Number(process.env.PORT || 8080),'127.0.0.1')
}
