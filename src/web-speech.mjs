import {createDialogue,speakVietnamese,project} from './web-dialogue.mjs'
import {Readable} from 'node:stream'
import {setImmediate as yieldIO} from 'node:timers/promises'
import {DatabaseSync} from 'node:sqlite'
import {createCartesiaLab,INK_MODELS} from './cartesia.mjs'

// One anonymous, bounded speech turn. No access to orders, tools or customer identity.
export function createWebSpeech({path,origin,until,apiKey,openAIKey,now=Date.now,recognize}){
  if(!Number.isFinite(until)||!origin||(!apiKey&&!recognize))throw Error('Missing web speech configuration')
  const db=new DatabaseSync(path)
  db.exec('CREATE TABLE IF NOT EXISTS usage(day TEXT PRIMARY KEY, credits INTEGER NOT NULL, turns INTEGER NOT NULL) STRICT')
  const reserve=db.prepare(`INSERT INTO usage(day,credits,turns)
    SELECT ?,?,1 WHERE (SELECT coalesce(sum(credits),0) FROM usage)+?<=120000
    ON CONFLICT(day) DO UPDATE SET credits=credits+excluded.credits,turns=turns+1
    WHERE credits+excluded.credits<=5000 AND turns<600`)
  // The browser already paced the capture. Do not wait for every frame again.
  const transcribe=recognize??(({audio,...options})=>{
    async function* chunks(){
      for(let i=0;i<audio.length;i+=4000){
        yield audio.subarray(i,i+4000)
        await yieldIO()
      }
    }
    return createCartesiaLab({apiKey,creditLimit:36}).transcribeStream({...options,terms:[],frames:Readable.from(chunks())})
  })
  const dialogue=createDialogue({apiKey:openAIKey})
  db.exec('CREATE TABLE IF NOT EXISTS replies(day TEXT PRIMARY KEY, credits INTEGER NOT NULL, turns INTEGER NOT NULL) STRICT')
  const claim=db.prepare(`INSERT INTO replies(day,credits,turns)
    SELECT ?,?,? WHERE (SELECT coalesce(sum(credits),0) FROM replies)+?<=120000
    ON CONFLICT(day) DO UPDATE SET credits=credits+excluded.credits,turns=turns+excluded.turns
    WHERE credits+excluded.credits<=5000 AND turns+excluded.turns<=600`)
  let active=0,minute=-1,requests=0
  async function handle(req,res){
    const fail=status=>res.writeHead(status).end()
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['sec-fetch-site']!=='same-origin')return fail(403)
    const chat=Boolean(openAIKey)&&req.headers['content-type']==='application/json'
    if((!chat&&req.headers['content-type']!=='audio/basic')||req.headers['transfer-encoding']||req.headers['content-encoding'])return fail(415)
    const size=Number(req.headers['content-length'])
    if(!Number.isInteger(size)||size<(chat?2:1600)||size>(chat?6000:96000))return fail(413)
    const start=now()
    if(start>=until)return fail(410)
    if(minute!==Math.floor(start/60000)){minute=Math.floor(start/60000);requests=0}
    if(active>=4||++requests>40)return fail(429)
    active++
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),14000)
    req.setTimeout(8000,()=>req.destroy())
    res.once('close',()=>controller.abort())
    try{
      const chunks=[]
      let count=0
      for await(const chunk of req){
        count+=chunk.length
        if(count>size)return fail(413)
        chunks.push(chunk)
      }
      if(count!==size||controller.signal.aborted||now()>=until)return fail(400)
      if(chat){
        let body
        try{body=JSON.parse(Buffer.concat(chunks).toString())}catch{return fail(400)}
        if(!body||!Array.isArray(body.history)||body.history.length>3||!project(body.industry,body.text))return fail(422)
        const day=new Date(now()).toISOString().slice(0,10)
        if(!claim.run(day,0,1,0).changes)return fail(429)
        const answer=await dialogue({...body,signal:controller.signal})
        if(!answer)return fail(422)
        let audio=null
        if(claim.run(day,answer.length,0,answer.length).changes){
          try{audio=await speakVietnamese(apiKey,answer,controller.signal)}catch{/* Return readable text even if synthesis fails. */}
        }
        return res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify({text:answer,audio}))
      }
      const cost=Math.ceil(size/8000*3)
      if(!reserve.run(new Date(now()).toISOString().slice(0,10),cost,cost).changes)return fail(429)
      const result=await transcribe({audio:Buffer.concat(chunks),language:'vi',model:INK_MODELS.preview,signal:controller.signal})
      if(typeof result.text!=='string'||result.text.length>320)return fail(422)
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify({text:result.text.trim()}))
    }catch{if(!res.destroyed&&!res.headersSent)fail(503)}
    finally{clearTimeout(timeout);active--}
  }
  return {handle,close:()=>db.close()}
}
