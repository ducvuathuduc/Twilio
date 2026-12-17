import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {WebSocketServer} from 'ws'
import {Engine} from '../../src/engine.mjs'
import {Relay} from '../../src/relay.mjs'
import {MediaCall} from '../../src/media-call.mjs'

const assets=new Map(['index.html','styles.css','phone.mjs','capture.mjs','codec.mjs'].map(name=>{
  const type=name.endsWith('css')?'text/css':name.endsWith('html')?'text/html':'text/javascript'
  return [name==='index.html'?'/':'/'+name,{type,data:readFileSync(new URL(name,import.meta.url))}]
}))
const routes=new Map([['/call','en-US'],['/call?language=es','es-US'],['/call?language=vi','vi-VN']])
const local=req=>req.socket.remoteAddress==='127.0.0.1' &&
  req.headers.host==='127.0.0.1:'+req.socket.localPort

// Non-public rehearsal. Use the production relay and media session on an isolated sample.
// The browser emulates Twilio playback and is never a gateway for actual customer orders.
export function createHandset({path,pin,lab,interpret}){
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
    }).end(item.data)
  })
  server.on('upgrade',(req,socket,head)=>{
    const deny=status=>socket.end('HTTP/1.1 '+status+'\r\nConnection: close\r\n\r\n')
    if(!local(req)||!routes.has(req.url)||req.headers.origin!=='http://'+req.headers.host)
      return deny('403 Forbidden')
    if(sockets.clients.size)return deny('409 Conflict')
    if(sessions>=8 || attempts.count>=3)return deny('429 Too Many Requests')
    sockets.handleUpgrade(req,socket,head,ws=>{
      sessions++
      ws.on('error',()=>ws.terminate())
      try { attach(ws,{path,pin,lab,interpret,locale:routes.get(req.url),attempts}) }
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

function attach(ws,{path,pin,lab,interpret,locale,attempts}){
  const engine=new Engine({path,pin})
  const streamSid=randomUUID()
  const send=frame=>{
    if(ws.readyState!==1)return
    if(ws.bufferedAmount>320000)return ws.terminate()
    ws.send(JSON.stringify(frame))
  }
  const desk=()=>send({event:'desk',orders:engine.db.prepare(
    'SELECT site,hour,status,version FROM orders ORDER BY site DESC').all()})
  function observe({type,reason,revision,site,oldHour,newHour}){
    if(type==='authenticated')return desk()
    if(type==='locked')return send({event:'locked'})
    if(type==='rejected' && reason==='unauthorized')return send({event:'retry'})
    if(!relay.authenticated)return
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
  const relay=new Relay(engine,interpret,{observe,locale,attempts})
  const media=new MediaCall(streamSid,relay,lab,send,event=>{
    if(event.stage==='recognition_failed')send({event:'keypad'})
  })
  const limit=setTimeout(()=>ws.terminate(),240000).unref()
  const login=setTimeout(()=>{if(!relay.authenticated)ws.terminate()},60000).unref()
  let samples=0,keys=0
  ws.once('close',()=>{clearTimeout(login);clearTimeout(limit);media.close()})
  ws.on('message',async(raw,binary)=>{
    if(ws.readyState!==1)return
    try{
      if(binary){
        if(raw.length!==160 || ++samples>12000)return ws.close(1008)
        if(!relay.authenticated)return
        return await media.receive({event:'media',streamSid,media:{track:'inbound',payload:raw.toString('base64')}})
      }
      const frame=JSON.parse(raw)
      if(frame?.event==='mark' && relay.authenticated && /^play-\d{1,3}$/.test(frame.mark?.name)){
        return await media.receive({event:'mark',streamSid,mark:frame.mark})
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
