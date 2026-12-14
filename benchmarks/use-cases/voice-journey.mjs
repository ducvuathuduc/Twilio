import {randomInt,randomUUID} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {createCartesiaLab,localizedVoices} from '../../src/cartesia.mjs'
import {Engine} from '../../src/engine.mjs'
import {Relay} from '../../src/relay.mjs'
import {MediaCall} from '../../src/media-call.mjs'
import {reason,voiceModel} from '../../src/reason.mjs'

async function journey(){
  const speech=createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY})
  const path='file:'+randomUUID()+'?mode=memory&cache=shared'
  const pin=String(randomInt(100000,1000000))
  const result={status:'STOPPED',scope:'real TTS, STT, inference; synthetic caller, accelerated inbound frames, simulated DTMF and mark events; no PSTN',
    model:voiceModel,requests:0,input:0,output:0,stage:'auth',callerTurns:[]}
  let call,lastMark,spoken='',reference,receiptSuffix,reader
  const request=async(url,init)=>{
    if(result.requests>=2)throw Error('model budget')
    result.requests++
    const response=await fetch(url,init)
    if(!response.ok)throw Error('provider failure')
    const data=await response.json()
    result.input+=data.usage.input_tokens
    result.output+=data.usage.output_tokens
    return {ok:true,json:async()=>data}
  }
  const connect=()=>{
    const relay=new Relay(new Engine({path,pin}),(text,signal,context)=>
      reason(text,{signal,...context,apiKey:process.env.OPENAI_API_KEY,request}))
    call=new MediaCall('sim',relay,{
      transcribe: speech.transcribe,
      synthesize: async args=>{
        spoken=args.text
        const r=await speech.synthesize(args)
        if(result.stage==='west'||result.stage==='east')result.callerTurns.push({stage:result.stage,tts:r.timing})
        return r
      }
    },packet=>{if(packet.event==='mark')lastMark=packet.mark})
  }
  const send=frame=>call.receive({streamSid:'sim',...frame})
  const keys=async digits=>{for(const digit of digits)await send({event:'dtmf',dtmf:{digit}})}
  async function speak(text){
    const {audio}=await speech.synthesize({text,voice:localizedVoices.en})
    const bytes=Buffer.concat([audio,Buffer.alloc(6400,255)])
    for(let i=0;i<bytes.length;i+=160)await send({event:'media',media:{track:'inbound',payload:bytes.subarray(i,i+160).toString('base64')}})
  }
  try{
    connect()
    reader=new DatabaseSync(path,{readOnly:true})
    await call.greet()
    await keys(pin)
    result.stage='west'
    await speak('Move West to noon.')
    if(!spoken.includes('Move West from 10 AM to noon'))return result
    const stale=lastMark
    result.stage='east'
    await speak('Keep West unchanged. Move East to one PM.')
    const match=spoken.match(/^Reference (\d+)\. Move East from 11 AM to 1 PM.* (\d \d \d \d)\.$/)
    if(!match)return result
    reference=Number(match[1])
    if(reference!==2)return result
    result.stage='approval'
    await send({event:'mark',mark:stale})
    await send({event:'mark',mark:lastMark})
    await keys(match[2].replaceAll(' ',''))
    const receipt=reader.prepare('SELECT * FROM receipts WHERE revision=?').get(reference)
    if(!receipt || !spoken.startsWith('Verified'))return result
    receiptSuffix=receipt.id.slice(-4).split('').join(' ')
    result.stage='redial'
    call.close()
    connect()
    await keys(pin)
    await keys('*'+reference+'#')
    result.recovered=spoken.startsWith('Receipt for reference '+reference+'. East') && spoken.includes(receiptSuffix)
    if(result.recovered)result.status='VERIFIED SYNTHETIC MEDIA JOURNEY'
  } catch { result.error='stopped before verification' }
  finally {
    if(reader){
      result.orders=reader.prepare('SELECT site,hour,version FROM orders ORDER BY site').all()
      result.receipts=reader.prepare('SELECT count(*) n FROM receipts').get().n
      if(result.receipts!==1 || result.orders[0]?.hour!==13 || result.orders[1]?.hour!==10 ||
        result.orders[0]?.version!==2 || result.orders[1]?.version!==1)result.status='STOPPED'
      reader.close()
    }
    call?.close()
    result.usage=speech.usage()
  }
  return result
}
if(process.argv.length===4 && process.argv[2]==='--live' && process.env.OPENAI_API_KEY && process.env.CARTESIA_API_KEY){
  const file=process.argv[3]
  writeFileSync(file,'',{flag:'wx'})
  const result=await journey()
  writeFileSync(file,JSON.stringify(result,null,2)+'\n')
  console.log(result.status,result.stage,result.receipts,result.usage)
  if(!result.recovered || result.status==='STOPPED') process.exitCode=1
}else console.log('NOT RUN. Use --live and a new output file with prior authorization.')
