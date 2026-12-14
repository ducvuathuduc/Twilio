import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { parse } from 'node:querystring'
import { pathToFileURL } from 'node:url'
import { WebSocketServer } from 'ws'
import twilio from 'twilio'
import { Engine } from './engine.mjs'
import { Relay, greeting, normal } from './relay.mjs'
import { reason } from './reason.mjs'
import { ready } from './readiness.mjs'

export function createGateway(env,request=fetch) {
  const {PUBLIC_ORIGIN:origin,TWILIO_ACCOUNT_SID:account,TWILIO_AUTH_TOKEN:token,
    DEMO_PIN:pin,LEDGER_PATH:path='pourshift.sqlite',OPENAI_API_KEY:apiKey} = env
  if (!/^https:\/\/[a-z0-9.-]+$/.test(origin) || !/^AC[0-9a-f]{32}$/i.test(account)
    || !token || !/^\d{6}$/.test(pin)) throw Error('Invalid gateway configuration')
  new Engine({path,pin}).close()
  const calls = new Map()
  let stopped=env.STOP_CALLS==='1'
  const relay = new WebSocketServer({noServer:true,maxPayload:16384,perMessageDeflate:false})
  function signed(req,url,body) {
    const header = req.headers['x-twilio-signature']
    return header && twilio.validateRequest(token,header,url,body)
  }

  const server = createServer(async (req,res) => {
    if (req.url === '/health' && req.method === 'GET') return res.end('ok')
    if (stopped) return res.writeHead(503).end()
    if (req.url === '/ready' && req.method === 'GET') return res.writeHead(ready(path)?200:503).end()
    if (req.url !== '/voice' || req.method !== 'POST') return res.writeHead(404).end()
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
      if (!signed(req,origin+'/voice',form) || form.AccountSid !== account ||
        typeof sid !== 'string' || !/^CA[0-9a-f]{32}$/i.test(sid)) return res.writeHead(403).end()
      let call = calls.get(sid)
      if (!call) {
        if (calls.size >= 12) return res.writeHead(429).end()
        call = {route:'/relay/'+randomBytes(20).toString('hex'),sid,tries:0,turns:0}
        calls.set(sid,call)
        setTimeout(()=>{
          calls.delete(sid)
          call.socket?.terminate()
        },240000).unref()
      }
      const url = origin.replace('https:','wss:') + call.route
      res.writeHead(200,{'Content-Type':'text/xml','Cache-Control':'no-store'})
      res.end('<Response><Connect><ConversationRelay url="'+url+'" language="en-US" '+
        'partialPrompts="true" dtmfDetection="true" interruptible="speech" '+
        'reportInputDuringAgentSpeech="any" events="tokens-played" applicationReconnect="true" '+
        'echoPromptFiltering="true"><Language code="en-US"/><Language code="es-US"/>'+
        '<Language code="vi-VN"/></ConversationRelay></Connect></Response>')
    } catch {
      res.writeHead(400).end()
    }
  })
  server.stopCalls=()=>{
    stopped=true
    for(const c of calls.values()) c.socket?.terminate()
    calls.clear()
  }
  server.on('upgrade',(req,socket,head)=>{
    const call = [...calls.values()].find(c=>c.route===req.url)
    const url = origin + req.url
    if (stopped || !call || call.socket || call.tries >= 4 ||
        !(signed(req,url,{}) || signed(req,url.replace('https:','wss:'),{}))) {
      return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    }
    relay.handleUpgrade(req,socket,head,ws=>{
      call.socket = ws
      call.tries++
      let session
      let reconnectGreeting = '', played = ''
      const deadline=setTimeout(()=>ws.terminate(),5000)
      const say = message => {
        if (message && ws.readyState===1) ws.send(JSON.stringify({type:'text',token:message,last:true}))
      }
      ws.on('error',()=>ws.terminate())
      ws.on('close',()=>{
        clearTimeout(deadline)
        session?.close()
        call.socket = null
      })
      ws.on('message',async (raw,binary)=>{
        try {
          if(stopped) return ws.terminate()
          const input = JSON.parse(raw.toString())
          if (binary || !input || typeof input.type !== 'string') return ws.close(1008)
          if (!session) {
            if (input.type !== 'setup' || input.callSid !== call.sid || input.accountSid !== account ||
              !/^VX[0-9a-f]{32}$/i.test(input.sessionId) ||
              (call.sessionId && (input.sessionId !== call.sessionId || input.connectionType !== 'reconnect'))) {
              return ws.close(1008)
            }
            clearTimeout(deadline)
            call.sessionId = input.sessionId
            session = new Relay(new Engine({path,pin}), (text,signal,context)=>reason(text,{...context,apiKey,signal,request}))
            if (input.connectionType === 'reconnect') {
              const intro = 'Connection restored. Wait until this message ends, then enter your demo PIN. Attempt ' + call.tries + '.'
              reconnectGreeting = normal(intro)
              return say(intro)
            }
            return say(greeting)
          }
          // Buffered digits must never authenticate the replacement socket.
          if (reconnectGreeting) {
            if (input.type === 'info' && input.name === 'tokensPlayed' && typeof input.value === 'string') {
              played = (played + normal(input.value)).slice(-reconnectGreeting.length)
              if (played === reconnectGreeting) reconnectGreeting = ''
            }
            return
          }
          if (input.type === 'setup' || (input.type === 'prompt' && input.last && ++call.turns > 16)) {
            return ws.close(1008)
          }
          const previous=session.locale
          const text = await session.receive(input)
          if (session.ended) return ws.close(1000)
          if (previous!==session.locale && ws.readyState===1) {
            ws.send(JSON.stringify({type:'language',ttsLanguage:session.locale,transcriptionLanguage:session.locale}))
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
  const server=createGateway(process.env)
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>{
    server.stopCalls()
    server.close()
  })
  server.listen(Number(process.env.PORT || 8080))
}
