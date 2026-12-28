// ITU G.711 at the gateway's 8 kHz input rate.
export function muLaw(sample){
  const biased=Math.min(32635,Math.round(Math.abs(sample)*32768))+132
  const exponent=24-Math.clz32(biased)
  return (sample<0?127:255)^((exponent<<4)|((biased>>(exponent+3))&15))
}
export function createRecognizer(){
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext)return null
  return class {
    release(){
      clearTimeout(this.timer)
      this.stream?.getTracks().forEach(track=>track.stop())
      this.stream=null
      this.source?.disconnect()
      this.processor?.disconnect()
      if(this.context)this.context.close().catch(()=>{})
      this.context=null
    }
    abort(){
      if(this.ended)return
      this.ended=true
      this.controller?.abort()
      this.release()
      this.onend?.()
    }
    fail(error){
      if(this.ended)return
      this.onerror?.({error})
      this.abort()
    }
    async stop(){
      if(this.ended||this.sending)return
      this.sending=true
      this.release()
      if(!this.heard||this.count<1600)return this.fail('no-speech')
      this.controller=new AbortController()
      this.timer=setTimeout(()=>this.controller.abort(),16000)
      try{
        const response=await fetch('/speech-turn',{method:'POST',headers:{'Content-Type':'audio/basic'},
          body:this.bytes.slice(0,this.count),credentials:'omit',redirect:'error',signal:this.controller.signal})
        if(this.ended)return
        if(!response.ok)return this.fail(response.status===429?'service-not-allowed':'network')
        const {text}=await response.json()
        if(this.ended)return
        if(!text)return this.fail('no-speech')
        this.onresult?.({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:true})]})
        this.abort()
      }catch{this.fail('network')}
    }
    async start(){
      try{
        this.bytes=new Uint8Array(96000)
        this.count=0
        const ctx=this.context=new AudioContext()
        const resumed=ctx.resume().catch(()=>{})
        this.timer=setTimeout(()=>this.fail('no-speech'),20000)
        const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
        if(this.ended||this.sending){stream.getTracks().forEach(t=>t.stop());return}
        this.stream=stream
        await resumed
        if(this.ended||this.sending)return
        clearTimeout(this.timer)
        this.timer=setTimeout(()=>this.stop(),12000)
        this.source=ctx.createMediaStreamSource(stream)
        const processor=this.processor=ctx.createScriptProcessor(2048,1,1)
        let phase=0,sum=0,n=0,last=0,hot=0
        processor.onaudioprocess=e=>{
          if(this.ended||this.sending)return
          const input=e.inputBuffer.getChannelData(0)
          let power=0
          for(const v of input){
            power+=v*v
            phase+=8000
            sum+=v
            n++
            if(phase>=ctx.sampleRate){
              phase-=ctx.sampleRate
              this.bytes[this.count++]=muLaw(sum/n)
              sum=n=0
              if(this.count===this.bytes.length)return void this.stop()
            }
          }
          if(power/input.length>0.00008){
            hot+=input.length/ctx.sampleRate
            last=this.count
            if(hot>=0.085)this.heard=true
          }
          if(this.heard && this.count-last>4400)void this.stop()
          else if(!this.heard && this.count>8000){
            this.bytes.copyWithin(0,this.count-2400,this.count)
            this.count=2400
          }
        }
        this.source.connect(processor)
        processor.connect(ctx.destination)
        this.onstart?.()
      }catch(e){this.fail(e.name==='NotAllowedError'?'not-allowed':'audio-capture')}
    }
  }
}
