import assert from 'node:assert/strict'
import {test} from 'node:test'
import {KnowledgeSession} from '../src/knowledge-session.mjs'
import {createLookup} from '../src/knowledge.mjs'
import {MediaCall} from '../src/media-call.mjs'

const approved = 'Tiệm mở cửa lúc mấy giờ?'
const speak = Buffer.alloc(160,0x90)
const silence = Buffer.alloc(160,0xff)
const noisy = Buffer.alloc(160,0xee)

for (const scenario of ['exact','unknown','noise','resume','privacy','long-pause']) {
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
    let transcript=scenario==='unknown'?'Mấy giờ thì đóng cửa?':question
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
    if(scenario==='exact'){
      await feed(silence)()
      assert.equal(timing[0].endpointAudioMs,260)
      assert.deepEqual(spoken,[assistant.entries[0].answer])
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
