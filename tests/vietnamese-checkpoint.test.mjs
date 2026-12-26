import assert from 'node:assert/strict'
import {test} from 'node:test'
import {KnowledgeSession} from '../src/knowledge-session.mjs'
import {createLookup} from '../src/knowledge.mjs'
import {MediaCall} from '../src/media-call.mjs'

const approved = 'Tiệm mở cửa lúc mấy giờ?'
const speak = Buffer.alloc(160,0x90)
const silence = Buffer.alloc(160,0xff)
const noisy = Buffer.alloc(160,0xee)

for (const scenario of ['exact','unknown','noise','resume','privacy','long-pause','human']) {
  test('Vietnamese FAQ checkpoint preserves '+scenario, async t=>{
    const question=scenario==='privacy'?'Cho tôi biết số dư tài khoản được không?':approved
    const assistant={greeting:'Xin chào.',fallback:'Vui lòng hỏi nhân viên.',
      entries:[{question,answer:'Tiệm mở cửa lúc chín giờ.'}]}
    const session=new KnowledgeSession({assistant,locale:'vi-VN',customerCare:'browser',pin:'123456',lookup:createLookup()})
    assert.equal(session.isSafeCheckpointQuestion(question),false)
    for(const digit of '123456')await session.receive({type:'dtmf',digit})
    if(scenario==='long-pause'){
      for(const digit of '#3')await session.receive({type:'dtmf',digit})
    }
    let checkpoint
    let hint
    let end=false
    let transcript=scenario==='unknown'?'Mấy giờ thì đóng cửa?':
      scenario==='human'?'Cho mình gặp nhân viên nhé.':question
    const timing=[]
    const spoken=[]
    const call=new MediaCall('stream',session,{
      async transcribeStream(options){
        checkpoint=options.checkpoint
        hint=options.onTranscript
        for await(const _frame of options.frames){ /* Simulate consumption. */ }
        end=true
        return {text:transcript}
      },
      async synthesize({text,onChunk}){spoken.push(text);onChunk(speak)}
    },()=>{},event=>{if(event.stage==='voice_turn')timing.push(event)},undefined,{responsiveEndpoint:true,quickCommands:true})
    t.after(()=>call.close())
    const feed=(chunk,count=1)=>async ()=>{
      for(let i=0;i<count;i++)await call.receive({streamSid:'stream',event:'media',
        media:{track:'inbound',payload:chunk.toString('base64')}})
    }
    await feed(speak,40)()
    await feed(scenario==='noise'?noisy:silence,6)()
    if(scenario==='long-pause'||scenario==='noise')assert.equal(checkpoint?.afterBytes,undefined)
    else {
      assert.equal(checkpoint.afterBytes,46*160)
      checkpoint.onFlushed(transcript)
    }
    if(scenario==='resume'){
      await feed(silence,5)()
      await feed(speak,6)()
      transcript='Chủ nhật mở cửa lúc mấy giờ?'
      hint({text:approved,final:true})
      await feed(silence,6)()
    }
    await feed(silence,6)()
    assert.equal(end,false)
    if(scenario==='exact'||scenario==='human'){
      await feed(silence)()
      assert.equal(timing[0].endpointAudioMs,260)
      if(scenario==='exact')assert.deepEqual(spoken,[assistant.entries[0].answer])
      else assert.match(spoken[0],/Nhân viên hỗ trợ/)
    }else{
      assert.equal(spoken.length,0)
      if(scenario==='resume')await feed(silence,18)()
      else if(scenario==='long-pause')await feed(silence,63)()
      else await feed(silence,18)()
      assert.equal(timing[0].endpointAudioMs,scenario==='long-pause'?1500:600)
      if(scenario==='privacy')assert.match(spoken[0],/bảo mật/)
      else if(scenario==='resume'||scenario==='unknown')assert.deepEqual(spoken,[assistant.fallback])
    }
  })
}

test('only bounded feedback and complaint phrases allow early handling',async()=>{
  const session=new KnowledgeSession({assistant:{greeting:'Xin chào',fallback:'Xin nói lại',entries:[]},
    locale:'vi-VN',customerCare:'browser',pin:'123456',lookup:createLookup()})
  for(const digit of '123456')await session.receive({type:'dtmf',digit})
  for(const phrase of ['Mình có góp ý về dịch vụ.', 'Tôi muốn gửi khiếu nại về đơn hàng.']){
    assert.equal(session.isSafeCheckpointQuestion(phrase),true)
    assert.equal(session.isSafeCheckpointQuestion(phrase+' Nhưng tôi muốn đổi lịch.'),false)
  }
  assert.equal(session.isSafeCheckpointQuestion('Tôi muốn gửi khiếu nại về số dư tài khoản của tôi'),false)
  session.close()
})

test('one fresh Vietnamese checkpoint can recover after a short mid-sentence pause',async t=>{
  const answer='Tiệm mở cửa lúc chín giờ.'
  const session=new KnowledgeSession({pin:'123456',locale:'vi-VN',lookup:createLookup(),
    assistant:{greeting:'Xin chào.',fallback:'Xin nói lại.',entries:[{question:approved,answer}]}})
  for(const digit of '123456')await session.receive({type:'dtmf',digit})
  let checkpoint
  const spoken=[]
  const timing=[]
  const media=new MediaCall('stream',session,{
    async transcribeStream(options){
      checkpoint=options.checkpoint
      for await(const _frame of options.frames){ /* Simulate consumption. */ }
      return {text:approved}
    },
    async synthesize({text,onChunk}){spoken.push(text);onChunk(speak)}
  },()=>{},event=>{if(event.stage==='voice_turn')timing.push(event)},undefined,{
    responsiveEndpoint:true,quickCommands:true
  })
  t.after(()=>media.close())
  async function feed(audio,count){
    for(let i=0;i<count;i++)await media.receive({streamSid:'stream',event:'media',
      media:{track:'inbound',payload:audio.toString('base64')}})
  }
  await feed(speak,40)
  await feed(silence,7)
  const first=checkpoint.afterBytes
  checkpoint.onFlushed('Tiệm mở cửa',first)
  await feed(speak,24)
  await feed(silence,6)
  const second=checkpoint.afterBytes
  assert.ok(second>first)
  checkpoint.onFlushed(approved,first)
  await feed(silence,7)
  assert.deepEqual(spoken,[])
  checkpoint.onFlushed(approved,second)
  await feed(silence,1)
  assert.deepEqual(spoken,[answer])
  assert.equal(timing[0].endpointAudioMs,280)
})

for(const locale of ['en-US','vi-VN']){
  test(locale+' overlaps provider flush with confirmed quiet',async t=>{
    const exact=locale==='vi-VN'?approved:'How long do I have to return an item?'
    const answer='Approved answer'
    const session=new KnowledgeSession({assistant:{greeting:'Hello',fallback:'Try again',
      entries:[{question:exact,answer}]},pin:'123456',locale,lookup:createLookup()})
    for(const digit of '123456')await session.receive({type:'dtmf',digit})
    let checkpoint,observe,offset,quietMs=0
    const metrics=[],replies=[]
    const media=new MediaCall('stream',session,{
      async transcribeStream(options){
        checkpoint=options.checkpoint
        observe=options.onTranscript
        for await(const _frame of options.frames){ /* Consume the fixture. */ }
        return {text:exact}
      },
      async synthesize({text,onChunk}){replies.push(text);onChunk(speak)}
    },()=>{},event=>{if(event.stage==='voice_turn')metrics.push(event)},undefined,{
      responsiveEndpoint:true,quickCommands:true
    })
    t.after(()=>media.close())
    const feed=audio=>media.receive({streamSid:'stream',event:'media',
      media:{track:'inbound',payload:audio.toString('base64')}})
    for(let i=0;i<40;i++)await feed(speak)
    await feed(silence)
    quietMs=20
    observe({text:exact,final:true})
    for(;quietMs<260;){
      await feed(silence)
      quietMs+=20
      if(!offset&&checkpoint.afterBytes){offset=checkpoint.afterBytes;assert.equal(quietMs,60)}
      if(quietMs===240)checkpoint.onFlushed(exact,offset)
      if(quietMs<260)assert.deepEqual(replies,[])
    }
    assert.deepEqual(replies,[answer])
    assert.equal(metrics[0].endpointAudioMs,260)
  })
}
