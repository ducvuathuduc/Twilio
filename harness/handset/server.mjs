import {suggestReason} from './service-reason.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {WebSocketServer} from 'ws'
import {Engine} from '../../src/engine.mjs'
import {Relay} from '../../src/relay.mjs'
import {MediaCall} from '../../src/media-call.mjs'
import {englishVoices} from '../../src/voice-catalog.mjs'
import {KnowledgeSession} from '../../src/knowledge-session.mjs'

const assets=new Map(['index.html','styles.css','phone.mjs','capture.mjs','codec.mjs'].map(name=>{
  const type=name.endsWith('css')?'text/css':name.endsWith('html')?'text/html':'text/javascript'
  return [name==='index.html'?'/':'/'+name,{type,data:readFileSync(new URL(name,import.meta.url))}]
}))
for (const [name,type] of [['inter.woff2','font/woff2'],['inter-license.txt','text/plain']]) {
  assets.set('/'+name,{type,data:readFileSync(new URL('../../src/operator/'+name,import.meta.url))})
}
const routes=new Map([['/call','en-US'],['/call?language=es','es-US'],['/call?language=vi','vi-VN']])
const choices=new Map(Object.entries(englishVoices).map(([name,id])=>['/call?voice='+name,id]))
for(const path of choices.keys())routes.set(path,'en-US')
const local=req=>req.socket.remoteAddress==='127.0.0.1' &&
  req.headers.host==='127.0.0.1:'+req.socket.localPort

// Non-public rehearsal. Use the production relay and media session on an isolated sample.
// The browser emulates Twilio playback and is never a gateway for actual customer orders.
export function createHandset({path,pin,lab,interpret,squad,lookup,activity,redeem,conciseVoice=false}){
  const sockets=new WebSocketServer({noServer:true,maxPayload:512,perMessageDeflate:false})
  const attempts={count:0}
  let sessions=0
  const server=createServer((req,res)=>{
    if(!local(req))return res.writeHead(403).end()
    const item=assets.get(req.url)
    if(!item || req.method!=='GET')return res.writeHead(404).end()
    res.writeHead(200,{
      'Content-Type':item.type+'; charset=utf-8','Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Permissions-Policy':'microphone=(self), camera=(), geolocation=()',
      'Content-Security-Policy':"default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; connect-src 'self' ws://"+req.headers.host
    }).end(req.url==='/' && squad
      ? item.data.toString().replace('<option>'+squad.voice()+'</option>', '<option selected>'+squad.voice()+'</option>')
      : item.data)
  })
  server.on('upgrade',(req,socket,head)=>{
    const deny=status=>socket.end('HTTP/1.1 '+status+'\r\nConnection: close\r\n\r\n')
    if(!local(req)||req.headers.origin!=='http://'+req.headers.host)
      return deny('403 Forbidden')
    const grant=req.url==='/assistant' && req.headers['sec-websocket-protocol']
    if(!routes.has(req.url) && !(grant && redeem && /^[a-zA-Z0-9_-]{43}$/.test(grant)))return deny('403 Forbidden')
    if(sockets.clients.size)return deny('409 Conflict')
    if(sessions>=8 || (!grant && attempts.count>=3))return deny('429 Too Many Requests')
    let selected
    if(grant){
      try {selected=redeem(grant)} catch {return deny('403 Forbidden')}
      if(!selected)return deny('403 Forbidden')
    }
    sockets.handleUpgrade(req,socket,head,ws=>{
      sessions++
      ws.on('error',()=>ws.terminate())
      try {
        const assistant=selected?.assistant
        attach(ws,{path,pin,lab,interpret,squad:grant?undefined:squad,lookup,activity,conciseVoice,locale:routes.get(req.url),
          attempts:grant?{count:0}:attempts,...selected,
          voice:assistant ? englishVoices[assistant.voice] : choices.get(req.url)})
      }
      catch { ws.terminate() }
    })
  })
  server.shutdown=()=>{
    for(const ws of sockets.clients)ws.terminate()
    sockets.close()
    server.close()
  }
  return server
}

function attach(ws,{path,pin,lab,interpret,squad,assistant,lookup,activity,locale,attempts,voice,conciseVoice,valid,requestService}){
  const engine=assistant ? null : new Engine({path,pin})
  // Aliases with the same approved answer need only one menu item.
  const topics=assistant?.entries.filter((item,i,all)=>all.findIndex(x=>x.answer===item.answer)===i)
  const summary=activity?.start(assistant?.name??'Dispatch')
  const streamSid=randomUUID()
  function authorized(){
    try {if(!valid || valid())return true}catch{}
    ws.terminate()
    return false
  }
  const send=frame=>{
    if(ws.readyState!==1||!authorized())return
    if(ws.bufferedAmount>320000)return ws.terminate()
    ws.send(JSON.stringify(frame))
  }
  const desk=()=>send({event:'desk',orders:engine.db.prepare(
    'SELECT site,hour,status,version FROM orders ORDER BY site DESC').all()})
  function observe({type,reason,revision,site,oldHour,newHour,agent,intent}){
    summary?.record({type,reason})
    if(assistant && type==='authenticated')return send({event:'assistant',name:assistant.name,
      revision:assistant.revision,locale:relay.locale,voice:relay.locale==='en-US'?assistant.voice:undefined,
      examples:topics.map(entry=>entry.question)})
    if(type==='agent_routed')squad?.observe(agent)
    if(type==='authenticated')squad?.observe('intake')
    if(type==='authenticated')return desk()
    if(type==='locked')return send({event:'locked'})
    if(type==='rejected' && reason==='unauthorized')return send({event:'retry'})
    if(!relay.authenticated)return
    if(assistant && type==='service_guidance')return send({event:'service-guidance',suggestedReason:intent==='feedback'?'feedback':intent==='human'?'staff-support':reason==='complaint'?'complaint':'other',
      intent:['complaint','feedback','human','private-account','clarify'].includes(intent)?intent:'clarify'})
    if(type==='turn')return send({event:reason==='final'?'thinking':'listening'})
    if(type==='awaiting_approval')return send({event:'proposal',revision,site,oldHour,newHour})
    if(type==='committed'||type==='verified'){
      const receipt=engine.db.prepare('SELECT id,revision,site,old_hour oldHour,new_hour newHour,version FROM receipts WHERE revision=?').get(revision)
      if(!receipt)return send({event:'unknown',revision})
      send({event:'receipt',...receipt})
      return desk()
    }
    if(['rejected','invalidated','unknown','failed','conflict'].includes(type))send({event:type,revision})
  }
  let suggestion
  const relay=assistant
    ? new KnowledgeSession({assistant,pin,attempts,locale,observe,clarification:true,display:frame=>send({...frame,...(frame.event==='answer'&&!frame.matched&&requestService&&{suggestedReason:suggestion})}),customerCare:requestService?'browser':'phone',lookup:async(profile,text,signal)=>{
        if(!authorized())return
        const result=await lookup(profile,text,signal)
        if(!authorized())return
        if(!signal.aborted)suggestion=suggestReason(text)
        return result
      }})
    : new Relay(engine,interpret,{observe,locale,attempts,conciseVoice,phoneReadback:true,scheduleLookup:()=>squad ? squad.lookupEnabled() : true})
  const media=new MediaCall(streamSid,relay,lab,send,event=>{
    summary?.measure(event)
    if(event.stage==='recognition_failed')send({event:'keypad'})
  },voice,{responsiveEndpoint:true,quickCommands:true})
  const limit=setTimeout(()=>ws.terminate(),240000).unref()
  const login=setTimeout(()=>{if(!relay.authenticated)ws.terminate()},60000).unref()
  let samples=0,keys=0
  const recheck=valid && setInterval(authorized,1000).unref()
  ws.once('close',code=>{clearInterval(recheck);clearTimeout(login);clearTimeout(limit);media.close();summary?.end(code)})
  ws.on('message',async(raw,binary)=>{
    if(ws.readyState!==1)return
    try{
      if(!authorized())return
      if(binary){
        if(raw.length!==160 || ++samples>12000)return ws.close(1008)
        if(!relay.authenticated)return
        return await media.receive({event:'media',streamSid,media:{track:'inbound',payload:raw.toString('base64')}})
      }
      const frame=JSON.parse(raw)
      if(frame?.event==='mark' && relay.authenticated && /^play-\d{1,3}$/.test(frame.mark?.name)){
        return await media.receive({event:'mark',streamSid,mark:frame.mark})
      }
      if(frame?.event==='select-topic' && topics && relay.authenticated){
        if(!Number.isInteger(frame.index)||!topics[frame.index]||++keys>100)return ws.close(1008)
        if(!media.canTransfer)return send({event:'topic-busy'})
        relay.cancelSuggestion()
        const {question,answer}=topics[frame.index]
        send({event:'answer',matched:true,question,answer})
        return await media.greet(answer)
      }
      if(frame?.event==='request-service' && requestService && relay.authenticated){
        if(++keys>100 || Object.keys(frame).length!==2)return ws.close(1008)
        try {
          const item=requestService(frame.reason)
          return send({event:'case-created',reference:item.id.slice(0,8)})
        } catch {return send({event:'case-unavailable'})}
      }
      if(frame?.event!=='dtmf'||typeof frame.digit!=='string'||!/^[\d*#]$/.test(frame.digit)||++keys>100)
        return ws.close(1008)
      if(!relay.authenticated){
        if(!/^\d$/.test(frame.digit))return
        const text=await relay.receive({type:'dtmf',digit:frame.digit})
        if(relay.ended)return ws.close(1008)
        if(relay.authenticated && text)await media.greet(text)
      }else await media.receive({event:'dtmf',streamSid,dtmf:{digit:frame.digit}})
    }catch{ws.close(1011)}
  })
}
