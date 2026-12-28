import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createWebSpeech} from '../src/web-speech.mjs'
import {buildShowcase} from '../harness/showcase/build.mjs'
import {assetRoutes,buildHandler} from '../harness/showcase/worker.mjs'
import {answerFor,industries} from '../harness/showcase/live-answers.mjs'
import {muLaw} from '../harness/showcase/live-recorder.mjs'
import {catalog} from '../harness/manage/catalog.mjs'

test('mic is opt-in on the two intended pages, and all Vietnamese responses resolve',async()=>{
  const {files,headers}=await buildShowcase({liveSpeech:true})
  const handler=buildHandler(assetRoutes(files),headers,false)
  for(const path of ['/','/assistants','/voices','/docs','/ledger']){
    const response=handler.fetch(new Request('https://example.org'+path))
    const live=['/','/assistants'].includes(path)
    assert.equal(response.headers.get('Permissions-Policy').includes('microphone=(self)'),live)
    assert.equal((await response.text()).includes('src="/live.mjs"'),live)
  }
  assert.equal(industries.length,11)
  for(const {industry,entries} of catalog.filter(c=>c.language==='vi')){
    for(const {question,answer} of entries){
      const result=answerFor(industry,question)
      assert.equal(result.text,answer,question)
      assert.ok(files[result.clip.slice(1)])
    }
    for(const q of ['','Xin chào','Gặp nhân viên','Số dư tài khoản','Không biết','Cảm ơn']){
      assert.ok(files[answerFor(industry,q).clip.slice(1)])
    }
  }
  assert.equal(answerFor('retail','Tôi trả hàng sau 100 ngày được không?').clip,'/reply-private.m4a')
  assert.equal(answerFor('hotel','Tôi có thể nhận phòng núc mấy giờ ạ?').clip,'/vi-hotel-0.m4a')
  assert.deepEqual([0,1,-1].map(muLaw),[255,128,0])
})

test('public recognition enforces origin, content type, byte count, concurrency, failure and cutoff',async t=>{
  let clock=0,count=0
  const unblock=Promise.withResolvers()
  const speech=createWebSpeech({origin:'https://example.org',until:1000,now:()=>clock,path:':memory:',
    recognize:async ({audio,language})=>{
      count++
      assert.equal(language,'vi')
      assert.equal(audio.length,1600)
      if(audio[0]===1)throw Error('private provider diagnostics')
      if(audio[0]===2)await unblock.promise
      return {text:'Xin chào'}
    }})
  const server=createServer(speech.handle)
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  t.after(()=>{unblock.resolve();server.close();speech.close()})
  const send=(head={},size=1600,value=0)=>fetch('http://127.0.0.1:'+server.address().port+'/speech-turn',{
    method:'POST',headers:{origin:'https://example.org','sec-fetch-site':'same-origin','content-type':'audio/basic',...head},body:Buffer.alloc(size,value)})
  assert.equal((await send({origin:'https://other.test'})).status,403)
  assert.equal((await send({'content-type':'text/plain'})).status,415)
  assert.equal((await send({},96001)).status,413)
  assert.equal(count,0)
  assert.deepEqual(await (await send()).json(),{text:'Xin chào'})
  const failed=await send({},1600,1)
  assert.equal(failed.status,503)
  assert.equal(await failed.text(),'')
  const active=Array.from({length:4},()=>send({},1600,2))
  for(let i=0;i<100&&count<6;i++)await new Promise(r=>setTimeout(r,5))
  assert.equal((await send()).status,429)
  unblock.resolve()
  await Promise.all(active)
  clock=1000
  assert.equal((await send()).status,410)
})

test('spoken alternatives stay in their selected industry and retain qualifiers',()=>{
  for(const [industry,q] of [
    ['retail','Thời hạn trả hàng là bao lâu?'],
    ['logistics','Đơn hàng của tôi đang ở đâu rồi?'],
    ['hotel','Mấy giờ nhận phòng?'],
    ['restaurant','Mình muốn dời giờ đặt bàn được hông?'],
    ['bike','Tiệm mở cửa mấy giờ?']
  ]){
    assert.equal(answerFor(industry,q).clip,'/vi-'+industry+'-0.m4a')
    assert.match(answerFor(industry,q+' nếu được miễn phí').clip,/^\/reply-clarify-/)
    assert.match(answerFor('education',q).clip,/^\/reply-clarify-/)
  }
})
