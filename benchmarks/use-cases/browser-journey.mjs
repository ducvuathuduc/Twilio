// Invoke only from a local Playwright harness, never with live credentials in a browser.
// The client receives stock caller audio through a Web Audio stream instead of a microphone.
import {randomInt,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {createHandset} from '../../harness/handset/server.mjs'
import {decode} from '../../harness/handset/codec.mjs'
import {localizedVoices,SONIC_MODEL,INK_MODELS} from '../../src/cartesia.mjs'
import {createDeskSpeech} from '../../src/speech.mjs'
import {reason,voiceModel} from '../../src/reason.mjs'
import {route} from '../../src/route.mjs'
import {normalizeSemanticDecision} from '../../src/semantics.mjs'
import {englishVoices} from '../../src/voice-catalog.mjs'

export async function browserJourney({chromium,env,live=false,preview,voice='Savannah'}){
  if(!live || !env?.CARTESIA_API_KEY || !env?.OPENAI_API_KEY)throw Error('Explicit live authorization and keys required')
  if (!Object.hasOwn(englishVoices,voice)) throw Error('Unknown voice')
  const speech=createDeskSpeech({CARTESIA_API_KEY:env.CARTESIA_API_KEY})
  const path='file:'+randomUUID()+'?mode=memory&cache=shared'
  const reader=new DatabaseSync(path)
  const pin=String(randomInt(100000,1000000))
  const report={scope:'Synthetic Web Audio source, real browser playback events and providers. Simulated keypad from trusted readback text. No handset sound rating or PSTN.',
    model:voiceModel,tts:SONIC_MODEL,stt:INK_MODELS.stable,caller:localizedVoices.en,voice,stage:'setup',status:'STOPPED',
    limit:1050,requests:0,inputTokens:0,outputTokens:0,decisions:[],turns:[],modelTypes:[]}
  let server,browser,approval,receiptId
  const budget=amount=>{if(speech.usage().reservedCredits+amount>report.limit)throw Error('budget')}
  const synthesize=async options=>{
    budget([...options.text].length)
    return speech.synthesize(options)
  }
  const lab={
    openVoice(){
      const line=speech.openVoice()
      return {
        release:()=>line.release(),
        async synthesize(options){
          if (options.voice!==englishVoices[voice]) throw Error('Voice selection mismatch')
          const match=options.text.match(/^West stays at 10 AM\. Move East from 11 AM to 1 PM today\. Reference (\d+)\. To approve, key in (\d \d \d \d)\.$/)
          if(match && Number(match[1])===2)approval=match[2].replaceAll(' ','')
          budget([...options.text].length)
          return line.synthesize(options)
        }
      }
    },
    async transcribeStream(options){
      budget(36)
      const result=await speech.transcribeStream(options)
      report.turns.push({seconds:result.audioSeconds,fromFinalizeMs:Math.round(result.timing.flushMs-result.timing.finalizeSentMs)})
      return result
    }
  }
  const request=async(url,init)=>{
    if(report.requests>=2)throw Error('model limit')
    report.requests++
    const response=await fetch(url,init)
    if(!response.ok)throw Error('provider')
    const data=await response.json()
    const msg=data.output?.find(item=>item.type==='message')
    try { report.modelTypes.push(normalizeSemanticDecision(JSON.parse(msg.content[0].text))?.type??'invalid') }
    catch{report.modelTypes.push('unavailable')}
    report.inputTokens+=data.usage.input_tokens
    report.outputTokens+=data.usage.output_tokens
    return {ok:true,json:async()=>data}
  }
  const interpret=async(text,signal,ctx)=>{
    const start=performance.now()
    const result=await reason(text,{...ctx,signal,request,apiKey:env.OPENAI_API_KEY})
    report.decisions.push({type:result.type,site:result.site,hour:result.hour,ms:Math.round(performance.now()-start),
      parsed:route(text,ctx).type,retain:/\bkeep\b/i.test(text),west:/\bwest\b/i.test(text),east:/\beast\b/i.test(text)})
    return result
  }
  try{
    server=createHandset({path,pin,lab,interpret})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    browser=await chromium.launch({channel:'msedge',headless:true})
    const page=await browser.newPage({viewport:{width:1440,height:1000}})
    const uiErrors=[]
    page.on('pageerror',()=>uiErrors.push('client'))
    await page.addInitScript(()=>{
      navigator.mediaDevices.getUserMedia=async()=>{
        const context=new AudioContext()
        await context.resume()
        const destination=context.createMediaStreamDestination()
        const source=context.createConstantSource()
        source.offset.value=0
        source.connect(destination)
        source.start()
        window.emitSynthetic=async pcm=>{
          const buffer=context.createBuffer(1,pcm.length,8000)
          buffer.copyToChannel(new Float32Array(pcm),0)
          const player=context.createBufferSource()
          player.buffer=buffer
          player.connect(destination)
          await new Promise(done=>{player.onended=done;player.start()})
        }
        return destination.stream
      }
    })
    await page.goto('http://127.0.0.1:'+server.address().port+'/#voice='+voice)
    if(await page.locator('#voice-choice').inputValue()!==voice)throw Error('Voice not selected')
    await page.check('#consent')
    const waitTitle=title=>page.waitForFunction(s=>document.querySelector('#call-title').textContent===s,title,{timeout:18000})
    const press=async sequence=>{for(const key of sequence)await page.locator('[data-digit="'+key+'"]').click()}
    const enter=async()=>{
      await page.click('#call')
      await waitTitle('Enter demo PIN')
      await press(pin)
      await page.locator('#desk-orders').waitFor({timeout:3000})
      await waitTitle('Agent speaking')
    }
    const clips=[]
    for(const text of ['Move West to noon.','Keep West unchanged. Move East to one PM.']){
      const {audio}=await synthesize({text,voice:localizedVoices.en})
      clips.push(Array.from(audio,b=>decode(b)/32768))
    }
    const speak=async (index,site)=>{
      await page.evaluate(pcm=>window.emitSynthetic(pcm),clips[index])
      await page.waitForFunction(name=>document.querySelector('#change-info').textContent.startsWith(name),site,{timeout:16000})
      await waitTitle('Agent speaking')
    }
    report.stage='sign-in'
    await enter()
    report.stage='west'
    await speak(0,'West')
    report.stage='interrupt'
    await page.waitForTimeout(650)
    await speak(1,'East')
    report.stage='readback'
    await waitTitle('Ready for approval')
    if(!approval||reader.prepare('SELECT count(*) n FROM receipts').get().n!==0)throw Error('before approval')
    if(preview)await preview(page,'proposal')
    report.stage='approve'
    await press(approval)
    await page.locator('#change[data-state="receipt"]').waitFor({timeout:5000})
    const receipt=reader.prepare('SELECT id,revision,site,old_hour,new_hour,version FROM receipts').get()
    if(receipt?.revision!==2||receipt.site!=='East'||receipt.old_hour!==11||receipt.new_hour!==13||receipt.version!==2)throw Error('receipt')
    receiptId=receipt.id
    if(preview)await preview(page,'committed')
    await page.click('#call')
    await page.waitForTimeout(350)
    report.stage='redial'
    await enter()
    await press('*'+receipt.revision+'#')
    await page.locator('#change[data-state="receipt"]').waitFor({timeout:5000})
    report.recovered=(await page.locator('#change-info').textContent()).includes('East delivery · Reference 2')
      && reader.prepare('SELECT id FROM receipts WHERE revision=2').get().id===receiptId
    await waitTitle('Agent speaking')
    await waitTitle('Receipt verified')
    report.playbackClearedRecovery=reader.prepare('SELECT count(*) n FROM voice_recovery').get().n===0
    if(preview)await preview(page,'redial')
    report.orders=reader.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(Object.values)
    report.receipts=reader.prepare('SELECT count(*) n FROM receipts').get().n
    report.browserErrors=uiErrors.length
    if(report.receipts===1 && report.recovered && report.playbackClearedRecovery && !uiErrors.length &&
      JSON.stringify(report.orders)==='[["East",13,2],["West",10,1]]')report.status='VERIFIED'
    await page.click('#call')
  }catch(error){report.failure=error.name==='TimeoutError'?'timeout':'flow'}
  finally{
    await browser?.close()
    server?.shutdown()
    reader.close()
    report.usage=speech.usage()
  }
  return report
}
