import assert from 'node:assert/strict'
import {once} from 'node:events'
import {PassThrough} from 'node:stream'
import {test} from 'node:test'
import {WebSocketServer} from 'ws'
import {createCartesiaLab} from '../src/cartesia.mjs'
import {KnowledgeSession} from '../src/knowledge-session.mjs'
import {Engine} from '../src/engine.mjs'
import {MediaCall} from '../src/media-call.mjs'
import {Relay} from '../src/relay.mjs'
import {route} from '../src/route.mjs'

const streamSid='MZ'+'3'.repeat(32)
const speech=Buffer.alloc(160,0x90)
const silence=Buffer.alloc(160,0xff)
const lowNoise=Buffer.alloc(160,0xee)
const direct='Could you shift the West delivery to 2:00 p.m. today?'
const correction='Actually, move the East order to one PM.'

function setup(t,{responsiveEndpoint=true,locale='en-US',delay=false,makeFaq,quickCommands=false}={}){
  const engine=makeFaq?undefined:new Engine({path:':memory:',pin:'123456'})
  const turns=[],spoken=[],metrics=[],packets=[],providerActions=[]
  const relay=makeFaq?makeFaq(locale):new Relay(engine,async source=>({...route(source),source}),{locale})
  const call=new MediaCall(streamSid,relay,{
    openVoice(){return {
      preconnect(){providerActions.push('preconnect')},
      async synthesize({text,onChunk}){providerActions.push('synthesis');spoken.push(text);onChunk(speech)},
      release(){}
    }},
    async transcribeStream({frames,signal,onTranscript,checkpoint}){
      providerActions.push('recognition')
      const turn={signal,onTranscript,checkpoint,bytes:0,completed:false,text:direct}
      if(delay)turn.release=Promise.withResolvers()
      turns.push(turn)
      for await(const frame of frames)turn.bytes+=frame.length
      turn.completed=true
      if(turn.release)await turn.release.promise
      return {text:turn.text}
    }
  },frame=>packets.push(frame),metric=>metrics.push(metric),undefined,{responsiveEndpoint,quickCommands})
  t.after(()=>call.close())
  const send=frame=>call.receive({streamSid,...frame})
  const digits=async value=>{
    for(const digit of value)await send({event:'dtmf',dtmf:{digit}})
  }
  const media=audio=>send({event:'media',media:{track:'inbound',payload:audio.toString('base64')}})
  const quiet=async (n,audio=silence)=>{
    for(let i=0;i<n;i++)await media(audio)
  }
  return {engine,relay,turns,metrics,spoken,packets,providerActions,send,digits,media,quiet}
}

test('a whole clean English request ends at 400 ms only with the responsive option',async t=>{
  for(const responsiveEndpoint of [false,true]){
    const f=setup(t,{responsiveEndpoint})
    await f.digits('123456')
    for(let i=0;i<18;i++)await f.media(speech)
    const [turn]=f.turns
    turn.onTranscript?.({text:direct,final:false})
    const threshold=responsiveEndpoint?20:30
    await f.quiet(threshold-1)
    assert.equal(turn.completed,false)
    await f.quiet(1)
    assert.equal(turn.completed,true)
    assert.equal(f.metrics.at(-1).endpointAudioMs,threshold*20)
    assert.match(f.spoken.at(-1),/West.*2 PM/)
    assert.equal(f.engine.db.prepare('SELECT count(*) n FROM receipts').get().n,0)
  }
})

test('start the opt-in handshake during authenticated speech and before final playback',async t=>{
  const f=setup(t)
  await f.media(speech)
  assert.deepEqual(f.providerActions,[])
  await f.digits('123456')
  await f.media(speech)
  assert.deepEqual(f.providerActions,['synthesis','preconnect','recognition'])
  f.turns[0].onTranscript({text:direct,final:true})
  await f.quiet(20)
  assert.deepEqual(f.providerActions,['synthesis','preconnect','recognition','synthesis'])
})

test('uncertain, localized, noisy and deliberately long pauses retain their original limits',async t=>{
  for(const fixture of [
    {hint:undefined},
    {hint:'Move West over to'},
    {hint:'Can you shift West to 2 PM if the crew is ready?'},
    {hint:direct,locale:'es-US'},
    {hint:direct,noise:true},
    {hint:direct,customPause:true}
  ]){
    const f=setup(t,fixture)
    await f.digits(fixture.customPause?'123456#3':'123456')
    await f.media(speech)
    if(fixture.hint)f.turns[0].onTranscript?.({text:fixture.hint,final:false})
    const threshold=fixture.customPause?75:30
    if(fixture.noise)await f.quiet(1,lowNoise)
    await f.quiet(threshold-1-(fixture.noise?1:0))
    assert.equal(f.turns[0].completed,false)
    await f.quiet(1)
    assert.equal(f.turns[0].completed,true)
    assert.equal(f.metrics.at(-1).endpointAudioMs,threshold*20)
  }
})

test('exact finalized FAQ cues shorten clean turns without shortening a hesitation or an unmatched suffix',async t=>{
  for(const {locale,question,flags={},threshold} of [
    {locale:'en-US',question:'Do you fix flat tires?',threshold:20},
    {locale:'es-US',question:'¿A qué hora abren?',threshold:20},
    {locale:'vi-VN',question:'Mấy giờ mở cửa?',threshold:20},
    {locale:'en-US',question:'Do you fix flat tires?',flags:{interim:true},threshold:30},
    {locale:'en-US',question:'Do you fix flat tires?',flags:{noise:true},threshold:30},
    {locale:'en-US',question:'Do you fix flat tires?',flags:{hesitated:true},threshold:30},
    {locale:'en-US',question:'Do you fix flat tires?',flags:{duplicate:true},threshold:30},
    {locale:'en-US',question:'Do you fix flat tires?',flags:{suffix:true},threshold:30}
  ]){
    const answer='Saved policy.'
    const fallback='Call the desk.'
    let lookups=0
    const makeFaq=locale=>new KnowledgeSession({locale,pin:'123456',
      assistant:{greeting:'Welcome.',fallback,entries:[
        {question,answer},
        ...(flags.duplicate?[{question:question.replace(/[?¿]/g,''),answer:'Other policy.'}]:[])
      ]},
      lookup:async (_profile,actual)=>{
        lookups++
        return actual===question ? {matched:true,question,answer} : {matched:false}
      }})
    const f=setup(t,{locale,makeFaq})
    await f.media(speech)
    assert.equal(f.turns.length,0)
    await f.digits('123456')
    await f.media(speech)
    if(flags.hesitated){
      await f.quiet(10)
      await f.media(speech)
    }
    const actual=flags.suffix?question.replace(/[?]$/,' at your other shop?'):question
    f.turns[0].text=actual
    f.turns[0].onTranscript({text:actual,final:!flags.interim})
    assert.equal(lookups,0)
    if(flags.noise)await f.quiet(1,lowNoise)
    await f.quiet(threshold-1-(flags.noise?1:0))
    assert.equal(f.turns[0].completed,false)
    await f.quiet(1)
    assert.equal(f.turns[0].completed,true)
    assert.equal(f.metrics.at(-1).endpointAudioMs,threshold*20)
    assert.equal(f.spoken.at(-1),flags.suffix?fallback:answer)
    assert.equal(lookups,1)
  }
})

test('speech resuming during hesitation remains one turn and stale interim evidence is reset',async t=>{
  const f=setup(t)
  await f.digits('123456')
  await f.media(speech)
  f.turns[0].onTranscript({text:direct,final:false})
  await f.quiet(16)
  assert.equal(f.turns[0].completed,false)
  await f.media(speech)
  f.turns[0].onTranscript({text:direct,final:false})
  f.turns[0].text=correction
  await f.quiet(29)
  assert.equal(f.turns[0].completed,false)
  await f.quiet(1)
  assert.equal(f.turns.length,1)
  assert.match(f.spoken.at(-1),/East.*1 PM/)
  assert.equal(f.metrics.at(-1).endpointAudioMs,600)
})

test('a short exact FAQ uses the confirmed pause after a clean provider checkpoint',async t=>{
  const question='Do you fix flats?'
  const answer='Yes, we fix flats.'
  const makeFaq=()=>new KnowledgeSession({pin:'123456',
    assistant:{greeting:'Welcome.',fallback:'Please try again.',entries:[{question,answer}]},
    lookup:async (_profile,text)=>text===question?{matched:true,question,answer}:{matched:false}})
  for(const scenario of ['complete','resumed','interim','revised']){
    const f=setup(t,{makeFaq,quickCommands:true})
    await f.digits('123456')
    for(let i=0;i<24;i++)await f.media(speech)
    const [turn]=f.turns
    turn.text=question
    await f.quiet(1)
    turn.onTranscript({text:question,final:scenario!=='interim'})
    await f.quiet(11)
    if(scenario==='revised')turn.text='Do you fix flats on trucks?'
    turn.checkpoint.onFlushed(turn.text,turn.checkpoint.afterBytes)
    assert.equal(turn.completed,false)
    if(scenario==='resumed'){
      await f.media(speech)
      turn.text='Do you fix flats on trucks?'
    }
    const endpointMs={complete:260,resumed:600,interim:360,revised:600}[scenario]
    await f.quiet(endpointMs/20-1-(scenario==='resumed'?0:12))
    assert.equal(turn.completed,false)
    await f.quiet(1)
    assert.equal(turn.completed,true)
    assert.equal(f.metrics.at(-1).endpointAudioMs,endpointMs)
    assert.equal(f.spoken.at(-1),turn.text===question?answer:'Please try again.')
  }
})

test('speech after a fast flush cancels its late result before a correction can be approved',async t=>{
  const f=setup(t,{delay:true})
  await f.digits('123456')
  await f.media(speech)
  await f.quiet(19)
  const first=f.turns[0]
  first.onTranscript({text:direct,final:false})
  const pending=f.media(silence)
  await f.media(speech)
  assert.equal(first.signal.aborted,true)
  first.onTranscript({text:direct,final:true})
  await f.digits('1')
  const count=()=>f.engine.db.prepare('SELECT count(*) n FROM receipts').get().n
  assert.equal(count(),0)
  first.release.resolve()
  await pending
  const second=f.turns[1]
  second.text=correction
  second.release.resolve()
  await f.quiet(20)
  assert.equal(second.completed,false)
  await f.quiet(10)
  const readback=f.spoken.at(-1)
  assert.match(readback,/East.*1 PM/)
  const code=readback.match(/(?:\d ){3}\d\.$/)[0].replace(/[ .]/g,'')
  assert.equal(count(),0)
  await f.send(f.packets.at(-1))
  await f.digits(code)
  assert.equal(count(),1)
  assert.deepEqual(f.engine.db.prepare('SELECT site,hour FROM orders ORDER BY site').all().map(Object.values),[
    ['East',13],['West',10]
  ])
})

test('speech cancels a played proposal before a numeric key and uses the conservative pause',async t=>{
  const f=setup(t)
  await f.digits('123456')
  await f.media(speech)
  f.turns[0].onTranscript({text:direct,final:true})
  await f.quiet(20)
  const old=f.spoken.at(-1).match(/(?:\d ){3}\d\.$/)[0].replace(/[ .]/g,'')
  await f.send(f.packets.at(-1))
  await f.media(speech)
  assert.equal(f.relay.awaitingApproval,false)
  assert.equal(f.turns[1].onTranscript,undefined)
  await f.digits(old)
  const count=()=>f.engine.db.prepare('SELECT count(*) n FROM receipts').get().n
  assert.equal(count(),0)
  f.turns[1].text=correction
  await f.quiet(20)
  assert.equal(f.turns[1].completed,false)
  await f.quiet(10)
  assert.match(f.spoken.at(-1),/East.*1 PM/)
  assert.equal(count(),0)
})

test('Cartesia supplies bounded interim hypotheses and only final segments form the result',{timeout:3000},async t=>{
  const server=new WebSocketServer({host:'127.0.0.1',port:0})
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  server.on('connection',socket=>{
    const transcript=(text,is_final)=>socket.send(JSON.stringify({type:'transcript',text,is_final}))
    socket.on('message',(_chunk,binary)=>{
      if(binary){
        transcript('Could you shift',true)
        transcript('the West delivery to midday?',false)
        transcript('a'.repeat(321),false)
      }else{
        transcript('the East delivery to midday?',true)
        socket.send(JSON.stringify({type:'flush_done'}))
      }
    })
  })
  const frames=new PassThrough()
  const lab=createCartesiaLab({apiKey:'fixture-only',sttUrl:'ws://127.0.0.1:'+server.address().port})
  const updates=[]
  const received=Promise.withResolvers()
  const result=lab.transcribeStream({frames,onTranscript:update=>{
    updates.push(update)
    if(updates.length===3)received.resolve()
  }})
  frames.write(speech)
  await received.promise
  frames.end()
  assert.deepEqual(updates,[
    {text:'Could you shift',final:true},
    {text:'Could you shift the West delivery to midday?',final:false},
    {text:'',final:false}
  ])
  assert.equal((await result).text,'Could you shift the East delivery to midday?')
  assert.equal(updates.length,3)
})

test('a completed checkpoint only accelerates a whole command after continuous quiet',async t=>{
  for(const variant of ['clean','resume','conditional','long','noisy']){
    const f=setup(t)
    await f.digits(variant==='long'?'123456#3':'123456')
    for(let i=0;i<24;i++)await f.media(speech)
    const turn=f.turns[0]
    if(variant==='noisy')await f.quiet(12,lowNoise)
    else await f.quiet(12)
    if(variant==='long' || variant==='noisy'){
      assert.equal(turn.checkpoint?.afterBytes,undefined)
      continue
    }
    assert.equal(turn.checkpoint.afterBytes,36*160)
    turn.checkpoint.onFlushed(variant==='conditional'?'Move West to noon if possible.':direct)
    await f.quiet(5)
    assert.equal(turn.completed,false)
    if(variant==='resume'){
      await f.media(speech)
      turn.text=correction
      await f.quiet(29)
    }else if(variant==='conditional')await f.quiet(12)
    assert.equal(turn.completed,false)
    await f.quiet(1)
    assert.equal(turn.completed,true)
    assert.equal(f.metrics.at(-1).endpointAudioMs,variant==='clean'?360:600)
    if(variant==='resume'){
      assert.equal(turn.bytes,(24+17+1+30)*160)
      assert.match(f.spoken.at(-1),/East/)
    }
    assert.equal(f.engine.db.prepare('SELECT count(*) n FROM receipts').get().n,0)
  }
})

test('quick commands require a completed flush, and a resumed condition cancels the early endpoint',async t=>{
  for(const mode of ['clean','suffix','uncertain','hesitated','noisy','long']){
    const f=setup(t,{quickCommands:true})
    await f.digits(mode==='long'?'123456#3':'123456')
    for(let n=0;n<40;n++)await f.media(speech)
    if(mode==='hesitated'){await f.quiet(11);await f.media(speech)}
    const first=f.turns[0]
    await f.quiet(6,mode==='noisy'?lowNoise:silence)
    if(mode==='hesitated'){
      first.checkpoint.onFlushed(direct)
      await f.quiet(23)
      assert.equal(first.completed,false)
      await f.quiet(1)
      assert.equal(f.metrics.at(-1).endpointAudioMs,600)
      continue
    }
    if(['noisy','long'].includes(mode)){
      assert.equal(first.checkpoint?.afterBytes,undefined)
      continue
    }
    assert.equal(first.checkpoint.afterBytes,46*160)
    first.checkpoint.onFlushed(mode==='uncertain'?'Move West to':direct)
    await f.quiet(6)
    assert.equal(first.completed,false)
    if(mode==='suffix'){
      await f.media(speech)
      first.text='Move West to two PM if the crane is there.'
      await f.quiet(29)
    }else if(mode==='uncertain')await f.quiet(17)
    assert.equal(first.completed,false)
    await f.quiet(1)
    assert.equal(first.completed,true)
    assert.equal(f.metrics.at(-1).endpointAudioMs,mode==='clean'?260:600)
    if(mode==='suffix')assert.equal(f.relay.awaitingApproval,false)
    assert.equal(f.engine.db.prepare('SELECT COUNT(*) n FROM receipts').get().n,0)
  }
})

test('an unfinished FAQ clause waits for the caller and resets on resumed speech',async t=>{
  const makeFaq=()=>new KnowledgeSession({pin:'123456',
    assistant:{greeting:'Hello.',fallback:'Please try again.',entries:[{question:'When do you open?',answer:'At noon.'}]},
    lookup:async()=>({matched:false})})
  for(const resume of [false,true]){
    const f=setup(t,{makeFaq,quickCommands:true})
    await f.digits('123456')
    for(let i=0;i<40;i++)await f.media(speech)
    const [turn]=f.turns
    turn.text="I won't be home,"
    await f.quiet(6)
    turn.checkpoint.onFlushed(turn.text)
    await f.quiet(28)
    assert.equal(turn.completed,false)
    if(resume){
      await f.media(speech)
      turn.text+=' how can I move my appointment?'
    }
    await f.quiet(resume?30:11)
    assert.equal(turn.completed,true)
    assert.equal(f.metrics.at(-1).endpointAudioMs,resume?600:900)
  }
})
