import { Playback } from './playback.mjs'
import { greeting } from './relay.mjs'
import { INK_MODELS, localizedVoices } from './cartesia.mjs'
import { PassThrough } from 'node:stream'
import { activityDetector } from './activity.mjs'
import { packs } from './locales.mjs'

// Open recognition at first speech. End of turn only flushes already-sent frames.
// Twilio's 8 kHz mu-law samples are forwarded unchanged. No recordings on disk.
export class MediaCall {
  #frames=[]
  #bytes=0
  #quiet=0
  #turns=0
  #speech
  #recognitionFailed=false
  #live
  #lastText=''
  #lastVoiced
  #activity=activityDetector()
  #lead=Buffer.alloc(0)
  #closed=false
  constructor(streamSid,relay,lab,send,metrics=()=>{}) {
    this.streamSid=streamSid
    this.relay=relay
    this.lab=lab
    this.measure=data=>{try{metrics(data)}catch{/* Measurement cannot authorize a change. */}}
    this.player=new Playback(streamSid,send,name=>this.measure({stage:name,at:Math.round(performance.now())}))
  }
  async #say(text,timing) {
    if(!text || this.#closed)return
    const turn=this.player.start()
    this.#lastText=text
    let invalidAudio=false
    try {
      // An interrupted provider releases its single slot in a finally callback.
      await Promise.resolve()
      if(turn.signal.aborted)return
      const language=this.relay.locale.slice(0,2)
      const start=performance.now()
      await this.lab.synthesize({text,language,voice:localizedVoices[language],speed:this.relay.voiceSpeed,signal:turn.signal,
        onChunk:chunk=>{
          if(turn.signal.aborted)return
          const first=turn.bytes===0
          if(!this.player.push(turn,chunk)){
            invalidAudio=true
            this.#playbackFailure()
            return
          }
          if(first && timing){
            const now=performance.now()
            this.measure({stage:'voice_turn',language,endpointMs:Math.round(timing.end-timing.voice),
              sttTailMs:Math.round(timing.transcript-timing.end),decisionMs:Math.round(start-timing.transcript),
              ttsFirstMs:Math.round(now-start),lastVoicedToEnqueueMs:Math.round(now-timing.voice)})
          }
        }})
      if(!turn.signal.aborted && !this.player.finish(turn)) throw Error('Incomplete playback')
    } catch(error) {
      if(!turn.signal.aborted){
        this.#playbackFailure()
        throw Error('Playback unavailable')
      }
    }
    if(invalidAudio)throw Error('Playback unavailable')
  }
  #playbackFailure(){
    this.#lastText=''
    void this.relay.receive({type:'error'})
    this.player.interrupt()
    this.measure({stage:'playback_failed'})
  }
  #recognitionFailure(){
    this.#recognitionFailed=true
    this.#discardInput()
    void this.relay.receive({type:'error'})
    this.measure({stage:'recognition_failed'})
    return this.#say(packs[this.relay.locale].keypadFallback)
  }
  greet(text=greeting){return this.#say(text)}
  #discardInput(){
    this.#speech?.abort()
    this.#speech=undefined
    this.#live?.frames.destroy()
    this.#live=undefined
    this.#frames=[]
    this.#bytes=this.#quiet=0
    this.#lead=Buffer.alloc(0)
  }
  close(){
    if(this.#closed)return
    this.#closed=true
    this.relay.close()
    this.#discardInput()
    this.#lastText=''
    this.player.interrupt()
  }
  async receive(frame){
    if(this.#closed || frame.streamSid!==this.streamSid)throw Error('Unexpected stream')
    if(frame.event==='mark'){
      if(this.player.ack(frame.mark?.name)){
        const value=this.#lastText
        this.#lastText=''
        await this.relay.receive({type:'info',name:'tokensPlayed',value})
      }
      return
    }
    if(frame.event==='dtmf'){
      this.#lead=Buffer.alloc(0)
      const digit=frame.dtmf?.digit
      if(this.#bytes || this.#speech){
        // Menu and lookup are explicit cancellations, even in constant noise.
        // Numeric keys never approve a pending recognition.
        if(digit!=='#' && digit!=='*')return
        this.#discardInput()
      }
      const text=await this.relay.receive({type:'dtmf',digit})
      return this.#say(text)
    }
    if(frame.event!=='media' || !this.relay.authenticated || this.relay.keypadActive)return
    const {payload,track}=frame.media
    if(track!=='inbound'||typeof payload!=='string')throw Error('Bad media')
    let audio=Buffer.from(payload,'base64')
    if(!audio.length || audio.length>1600 || audio.toString('base64')!==payload)throw Error('Bad audio')
    const voiced=this.#activity(audio,this.relay.awaitingApproval)
    if(this.#recognitionFailed){
      // Do not resend audio to an unavailable recognizer. Speech still cancels
      // approval and never becomes a substitute for explicit keypad input.
      if(voiced && this.relay.awaitingApproval){
        void this.relay.receive({type:'interrupt'})
        this.player.interrupt()
        return this.#say(packs[this.relay.locale].keypadFallback)
      }
      return
    }
    if(voiced)this.#lastVoiced=performance.now()
    if(!this.#bytes){
      if(!voiced){
        // Retain only the immediately preceding 240 ms, after authentication.
        // Quiet consonants can precede a vowel crossing the activity threshold.
        this.#lead=Buffer.concat([this.#lead,audio]).subarray(-1920)
        return
      }
      void this.relay.receive({type:'interrupt'})
      this.#speech?.abort()
      this.player.interrupt()
      this.#lastText=''
      audio=Buffer.concat([this.#lead,audio])
      this.#lead=Buffer.alloc(0)
      if(++this.#turns>16)throw Error('Turn limit')
      const turn=this.#speech=new AbortController()
      if(this.lab.transcribeStream){
        const frames=new PassThrough({highWaterMark:32000})
        const language=this.relay.locale.slice(0,2)
        // Give a just-aborted generation the chance to release its provider slot.
        const result=Promise.resolve().then(()=>this.lab.transcribeStream({
          frames,language,signal:turn.signal,model:language==='vi'?INK_MODELS.preview:INK_MODELS.stable
        })).catch(error=>({error}))
        this.#live={frames,result}
      }
    }
    if(this.#live){
      if(this.#live.frames.destroyed || !this.#live.frames.write(audio))return this.#recognitionFailure()
    }else this.#frames.push(audio)
    this.#bytes+=audio.length
    if(this.#bytes>8000*12 || this.#frames.length>1200)throw Error('Speech limit')
    this.#quiet=voiced?0:this.#quiet+audio.length
    if(this.#quiet<8*(this.relay.pauseMs??600))return
    const timing={voice:this.#lastVoiced,end:performance.now()}
    const live=this.#live
    this.#live=undefined
    live?.frames.end()
    const input=live?null:Buffer.concat(this.#frames)
    this.#frames=[]
    this.#bytes=0
    this.#quiet=0
    const turn=this.#speech
    const language=this.relay.locale.slice(0,2)
    try{
      let result
      try{
        result=live?await live.result:await this.lab.transcribe({audio:input,language,signal:turn.signal,
          model:language==='vi'?INK_MODELS.preview:INK_MODELS.stable})
      }catch{
        if(!turn.signal.aborted)return this.#recognitionFailure()
        return
      }
      if(turn.signal.aborted)return
      if(result?.error||typeof result?.text!=='string')return this.#recognitionFailure()
      timing.transcript=performance.now()
      const answer=await this.relay.receive({type:'prompt',last:true,voicePrompt:result.text})
      if(!turn.signal.aborted){
        this.#speech=undefined
        await this.#say(answer,timing)
      }
    }catch(error){
      if(!turn.signal.aborted)throw error
    }finally{
      if(this.#speech===turn)this.#speech=undefined
    }
  }
}
