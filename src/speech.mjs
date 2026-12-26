import {createCartesiaLab} from './cartesia.mjs'
import {addAbortSignal} from 'node:stream'
import {withNoiseSuppression} from './noise-suppression.mjs'

// Fixed per-locale routing. Never retry a turn with another recognizer.
// The VI probe used prerecorded Nova-3, so it buffers one bounded turn in memory.
// English and Spanish continue sending 8 kHz frames as speech arrives.
export function createDeskSpeech(env,request=fetch) {
  const ink=createCartesiaLab({apiKey:env.CARTESIA_API_KEY})
  const denoise=env.SPEECH_DENOISE||'off'
  if(!['off','speex'].includes(denoise))throw Error('Invalid speech denoiser')
  const configure=speech=>denoise==='speex'?withNoiseSuppression(speech):speech
  const vi=env.VI_STT||'cartesia'
  if(vi==='cartesia')return configure(ink)
  if(vi!=='deepgram' || !env.DEEPGRAM_API || /[\r\n]/.test(env.DEEPGRAM_API))throw Error('Invalid VI speech provider')
  const key=env.DEEPGRAM_API
  let viRequests=0,viSeconds=0
  async function transcribeStream(options) {
    if(options.language!=='vi')return ink.transcribeStream(options)
    const {signal,frames}=options
    try {
      if(signal)addAbortSignal(signal,frames)
      const buffers=[]
      let bytes=0
      for await(const chunk of frames){
        if(!Buffer.isBuffer(chunk) || (bytes+=chunk.length)>12*8000)throw Error('Vietnamese audio limit')
        buffers.push(chunk)
      }
      signal?.throwIfAborted()
      if(!bytes)throw Error('Vietnamese audio empty')
      if(viRequests>=48 || viSeconds+bytes/8000>240)throw Error('Vietnamese audio usage limit')
      viRequests++
      viSeconds+=bytes/8000
      const timeout=AbortSignal.timeout(5000)
      const deadline=signal?AbortSignal.any([signal,timeout]):timeout
      const url=new URL('https://api.deepgram.com/v1/listen?model=nova-3&language=vi&encoding=mulaw&sample_rate=8000&channels=1&keyterm=East&keyterm=West&mip_opt_out=true')
      try {
        const response=await request(url,{method:'POST',redirect:'error',signal:deadline,
          headers:{Authorization:'Token '+key,'Content-Type':'application/octet-stream'},body:Buffer.concat(buffers,bytes)})
        if(!response.ok){
          await response.body?.cancel()
          throw Error()
        }
        const data=await response.json()
        const text=data.results?.channels?.[0]?.alternatives?.[0]?.transcript
        if(deadline.aborted || typeof text!=='string'||text.length>320)throw Error()
        return {text,audioSeconds:bytes/8000}
      }catch{throw Error('Vietnamese recognition unavailable')}
    }finally{frames.destroy()}
  }
  return configure({...ink,transcribeStream,usage:()=>({...ink.usage(),viRequests,viSeconds})})
}
