import {readFile} from 'node:fs/promises'
import {addAbortSignal,Readable} from 'node:stream'
import {loadSpeexModule,SpeexPreprocessor} from '@sapphi-red/speex-preprocess-wasm'

const sampleRate=8000
const frameSize=160
let engine

const decode=Int16Array.from({length:256},(_,byte)=>{
  const bits=~byte & 255
  const magnitude=(((bits&15)*8+132) << ((bits>>4)&7))-132
  return bits&128 ? -magnitude : magnitude
})

function encode(sample){
  const biased=Math.min(32635,Math.abs(sample))+132
  const exponent=Math.floor(Math.log2(biased))-7
  return ~((sample<0?128:0) | (exponent<<4) | ((biased>>(exponent+3))&15)) & 255
}

async function loadEngine(){
  const wasmBinary=await readFile(new URL(import.meta.resolve('@sapphi-red/speex-preprocess-wasm/speex.wasm')))
  return loadSpeexModule({wasmBinary})
}

async function createFilter(){
  const module=await (engine??=loadEngine())
  const speex=new SpeexPreprocessor(module,frameSize,sampleRate)
  try{
    speex.denoise=true
    speex.agc=false
    speex.noiseSuppress=-15
  }catch(error){
    speex.destroy()
    throw error
  }
  const pcm=new Int16Array(frameSize)
  return {
    oneFrame(frame){
      for(let i=0;i<frameSize;i++)pcm[i]=decode[frame[i]]
      speex.processInt16(pcm)
      const filtered=Buffer.allocUnsafe(frameSize)
      for(let i=0;i<frameSize;i++)filtered[i]=encode(pcm[i])
      return filtered
    },
    close(){speex.destroy()}
  }
}

// One state per turn. Keep the same number of samples and their ordering so
// Cartesia's byte checkpoints still address the corresponding frame boundary.
export async function* suppressNoise(frames,signal,{filter=createFilter}={}){
  signal?.throwIfAborted()
  let denoiser
  try{denoiser=await filter()}catch{
    // The local filter is optional. Continue over the original stream once.
  }
  let carry=Buffer.alloc(0)
  try{
    for await(const chunk of frames){
      signal?.throwIfAborted()
      if(!denoiser || !Buffer.isBuffer(chunk)){
        yield chunk
        continue
      }
      const input=carry.length?Buffer.concat([carry,chunk]):chunk
      let offset=0
      for(;offset+frameSize<=input.length;offset+=frameSize){
        signal?.throwIfAborted()
        const frame=input.subarray(offset,offset+frameSize)
        let output
        try{output=denoiser.oneFrame(frame)}catch{
          try{denoiser.close()}catch{}
          denoiser=undefined
          break
        }
        yield output
      }
      carry=input.subarray(offset)
      if(!denoiser&&carry.length){
        yield carry
        carry=Buffer.alloc(0)
      }
    }
    signal?.throwIfAborted()
    if(carry.length)yield carry
  }finally{denoiser?.close()}
}

export function withNoiseSuppression(speech){
  return {...speech,async transcribeStream(options){
    const {frames,signal}=options
    // The iterator may still be loading WASM. End the source without
    // emitting an unhandled error before it gets its first consumer.
    const stopSource=()=>frames.destroy()
    const filtered=Readable.from(suppressNoise(frames,signal),{objectMode:false,highWaterMark:frameSize})
    try{
      if(signal){
        signal.addEventListener('abort',stopSource,{once:true})
        if(signal.aborted)stopSource()
        addAbortSignal(signal,filtered)
      }
      return await speech.transcribeStream({...options,frames:filtered})
    }finally{
      signal?.removeEventListener('abort',stopSource)
      filtered.destroy()
      frames.destroy()
    }
  }}
}
