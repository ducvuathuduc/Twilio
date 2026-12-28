import { Playback } from './playback.mjs'
import { greeting } from './relay.mjs'
import { INK_MODELS, localizedVoices } from './cartesia.mjs'
import { PassThrough } from 'node:stream'
import { activityDetector } from './activity.mjs'
import { route, routingWords } from './route.mjs'
import { completeDirectChange } from './voice-policy.mjs'
import { parseDirectRequest } from './direct-request.mjs'

const samplesPerMs=8
const normalPauseMs=600
const responsivePauseMs=400
const hesitationMs=200
const confirmedQuestionPauseMs=260
const recognizedQuestionFlushMs=60
const defaultTurnLimit=16
const maximumTurnLimit=64
const shorterTurn={
  en:'I missed part of that. Could you try a shorter question?',
  vi:'Mình chưa nghe trọn câu. Bạn hỏi lại ngắn hơn một chút nhé?',
  es:'No escuché todo. ¿Podrías repetirlo con una frase más corta?'
}

// Open recognition at first speech. End of turn only flushes already-sent frames.
// Twilio's 8 kHz mu-law samples are forwarded unchanged. No recordings on disk.
export class MediaCall {
  #frames=[]
  #bytes=0
  #quiet=0
  #discardUntilPause=false
  #turns=0
  #speech
  #recognitionFailed=false
  #live
  #lastText=''
  #lastVoiced
  #activity=activityDetector()
  #lead=Buffer.alloc(0)
  #closed=false
  #voice
  #englishVoice
  #responsiveEndpoint
  #quickCommands
  #turnLimit
  constructor(streamSid,relay,lab,send,metrics=()=>{},englishVoice=localizedVoices.en,{
    responsiveEndpoint=false,quickCommands=false,turnLimit=defaultTurnLimit
  }={}) {
    if(!Number.isSafeInteger(turnLimit)||turnLimit<1||turnLimit>maximumTurnLimit)throw Error('Invalid turn limit')
    this.streamSid=streamSid
    this.relay=relay
    this.lab=lab
    this.#voice=lab.openVoice?.()
    this.#englishVoice=englishVoice
    this.#responsiveEndpoint=responsiveEndpoint===true
    this.#quickCommands=quickCommands===true
    this.#turnLimit=turnLimit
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
      await (this.#voice ?? this.lab).synthesize({text,language,voice:language==='en'?this.#englishVoice:localizedVoices[language],speed:this.relay.voiceSpeed,signal:turn.signal,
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
              endpointAudioMs:timing.endpointAudioMs,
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
    const message=this.relay.recognitionUnavailable()
    this.measure({stage:'recognition_failed'})
    return this.#say(message)
  }
  greet(text=greeting){return this.#say(text)}
  get canTransfer() {
    const session = this.relay
    return !this.#closed && session.authenticated && !session.keypadActive && !session.awaitingApproval &&
      !session.awaitingReceipt && !this.#discardUntilPause && !this.#bytes && !this.#speech && !this.#lastText && !session.engine?.voiceRecovery()
  }
  #discardInput(){
    this.#speech?.abort()
    this.#speech=undefined
    this.#live?.frames.destroy()
    this.#live=undefined
    this.#frames=[]
    this.#bytes=this.#quiet=0
    this.#discardUntilPause=false
    this.#lead=Buffer.alloc(0)
  }
  close(){
    if(this.#closed)return
    this.#closed=true
    this.relay.close()
    this.#discardInput()
    this.#lastText=''
    this.player.interrupt()
    this.#voice?.release()
  }
  async receive(frame,onPlayed){
    if(this.#closed || frame.streamSid!==this.streamSid)throw Error('Unexpected stream')
    if(frame.event==='mark'){
      if(this.player.ack(frame.mark?.name)){
        const value=this.#lastText
        this.#lastText=''
        // Preserve wire order if the next keypad event arrives in this same TCP read.
        onPlayed?.(frame.mark.name)
        await this.relay.receive({type:'info',name:'tokensPlayed',value})
      }
      return
    }
    if(frame.event==='dtmf'){
      this.#lead=Buffer.alloc(0)
      const digit=frame.dtmf?.digit
      if(this.#bytes || this.#speech || this.#discardUntilPause){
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
    const protectedPlayback=this.relay.awaitingApproval || this.relay.awaitingReceipt
    const detected=this.#activity(audio,protectedPlayback)
    const rumble=detected && this.#activity.suspectedNoise && !this.#bytes && !this.#speech && !this.relay.awaitingReceipt
    // Rumble must still revoke a pending approval synchronously. Only delay
    // playback cancellation and recognition until there is speech evidence.
    if(rumble && protectedPlayback)void this.relay.receive({type:'interrupt'})
    const voiced=detected && !rumble
    if(this.#discardUntilPause){
      this.#quiet=voiced?0:this.#quiet+audio.length
      if(this.#quiet<samplesPerMs*(this.relay.pauseMs??normalPauseMs))return
      this.#discardInput()
      return this.#say(shorterTurn[this.relay.locale.slice(0,2)]??shorterTurn.en)
    }
    if(this.#recognitionFailed){
      // Do not resend audio to an unavailable recognizer. Speech still cancels
      // approval and never becomes a substitute for explicit keypad input.
      if(voiced && protectedPlayback){
        const message=this.relay.recognitionUnavailable()
        this.player.interrupt()
        return this.#say(message)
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
      this.measure({stage:'speech_started'})
      void this.relay.receive({type:'interrupt'})
      this.#speech?.abort()
      this.player.interrupt()
      this.#lastText=''
      audio=Buffer.concat([this.#lead,audio])
      this.#lead=Buffer.alloc(0)
      if(++this.#turns>this.#turnLimit)throw Error('Turn limit')
      // Start a replacement handshake during recognition if barge-in retired
      // the previous TTS socket. Existing warm sockets need no extra connection.
      if(this.#responsiveEndpoint){
        try { this.#voice?.preconnect?.() } catch { /* Use the normal synthesis path. */ }
      }
      const turn=this.#speech=new AbortController()
      if(this.lab.transcribeStream){
        const frames=new PassThrough({highWaterMark:32000})
        const locale=this.relay.locale
        const language=locale.slice(0,2)
        const live={frames}
        this.#live=live
        const dispatch=this.relay.engine && locale==='en-US'
        const faq=typeof this.relay.isExactQuestion==='function'
        const endpoint=this.#responsiveEndpoint && !protectedPlayback &&
          (dispatch || faq) && this.relay.pauseMs===normalPauseMs
          ? {locale,quiet:0,complete:false,hesitated:false} : undefined
        live.endpoint=endpoint
        // A checkpoint obtains final STT evidence without closing the turn.
        // Only a complete, independently parsed request can shorten the pause.
        const dispatchCheckpoint=(dispatch || (this.#quickCommands && this.relay.engine && locale==='vi-VN')) &&
          typeof this.relay.completeRequest==='function'
        const faqCheckpoint=faq && ['en-US','vi-VN'].includes(locale) && this.#quickCommands && !protectedPlayback &&
          typeof this.relay.isSafeCheckpointQuestion==='function'
        if(this.#responsiveEndpoint && (dispatchCheckpoint || faqCheckpoint) && !this.relay.awaitingReceipt &&
           this.relay.pauseMs===normalPauseMs){
          live.languageAtStart=locale
          live.allowRetry=faqCheckpoint && locale==='vi-VN'
          live.checkpoint={onFlushed:(text,offset)=>{
            if(offset!==undefined && offset!==live.checkpoint.afterBytes)return
            live.flushAcknowledged=true
            if(this.#live===live && !turn.signal.aborted && live.holding){
              live.complete=faqCheckpoint ? this.relay.isSafeCheckpointQuestion(text) : this.relay.completeRequest(text)
              // A caller may pause between an explanation and the actual question.
              live.unfinishedClause=faqCheckpoint && locale==='en-US' && !live.complete && /,\s*$/.test(text)
              if(live.shortFaq && !this.relay.isExactQuestion(text))live.complete=false
            }
          }}
        }
        // Give a just-aborted generation the chance to release its provider slot.
        live.result=Promise.resolve().then(()=>this.lab.transcribeStream({
          frames,language,checkpoint:live.checkpoint,terms:this.relay.recognitionTerms,signal:turn.signal,model:language==='vi'?INK_MODELS.preview:INK_MODELS.stable,
          ...(endpoint && {onTranscript:({text,final})=>{
            if(this.#live!==live || turn.signal.aborted)return
            // A hypothesis changes when to flush. Only the final transcript is routed.
            endpoint.complete=false
            if(typeof text!=='string' || !text || text.length>320)return
            if(faq){
              // An earlier flush cannot establish that resumed speech is complete.
              if(live.checkpoint?.afterBytes)return
              if(faqCheckpoint){
                live.recognizedQuestion=final===true && this.relay.isSafeCheckpointQuestion(text)
                live.recognizedExactQuestion=live.recognizedQuestion && this.relay.isExactQuestion(text)
                endpoint.complete=live.recognizedQuestion
              }else{
                endpoint.complete=final===true && this.relay.isExactQuestion(text)
              }
              return
            }
            const words=routingWords(text).replace(/\bp\.?\s*m\.?/g,'pm').replace(/\b([12]):00(?= ?pm)/g,'$1')
            endpoint.complete=(completeDirectChange(words) || Boolean(parseDirectRequest(text,{locale}))) &&
              route(text).type==='propose'
          }})
        })).catch(error=>({error}))
      }
    }
    const endpoint=this.#live?.endpoint
    if(endpoint){
      if(voiced){
        endpoint.hesitated ||= this.#quiet>=hesitationMs*samplesPerMs
        endpoint.complete=false
        endpoint.quiet=0
      }else{
        // Keep the ordinary pause for quiet consonants and a noisy tail, even
        // when the activity detector judges those frames below speech level.
        const quiet=audio.every(value=>(value&0x7f)>=0x70)
        endpoint.quiet=quiet?endpoint.quiet+audio.length:0
      }
    }
    // Drop the whole utterance before forwarding an over-limit frame. Never
    // reinterpret a suffix of a rejected request as a fresh instruction.
    if(this.#bytes+audio.length>8000*12 || this.#frames.length>=1200){
      this.#discardInput()
      this.#discardUntilPause=true
      this.measure({stage:'input_too_long'})
      await this.relay.receive({type:'error'})
      return
    }
    const receivedBytes=audio.length
    if(this.#live){
      const current=this.#live
      if(voiced)current.unfinishedClause=false
      const clean=!voiced && audio.every(value=>(value&127)>=0x70)
      if(voiced && this.#quiet>=hesitationMs*samplesPerMs)current.hesitated=true
      if(!clean){
        if(voiced)current.recognizedQuestion=false
        if(current.holding){
          current.holding=false
          current.complete=false
          if(voiced)current.resumedAt=this.#bytes
          audio=Buffer.concat([...current.trailing,audio])
          current.trailing=[]
        }
        current.cleanBytes=0
      }else current.cleanBytes=(current.cleanBytes??0)+audio.length
      if(current.holding)current.trailing.push(audio)
      else{
        // Require sustained input and a clean tail. An early STT flush
        // cannot by itself end a turn or create a proposal.
        const spokenBytes=this.#bytes-this.#quiet
        const quick=this.#quickCommands && spokenBytes>=700*samplesPerMs
        // A short FAQ can enter the same confirmed path when a provider-final
        // exact match precedes the checkpoint. Keep the full clean-tail check
        // for shorter audio and recheck the provider result before responding.
        const shortFaq=current.recognizedQuestion && current.recognizedExactQuestion && spokenBytes>=400*samplesPerMs
        const retry=current.allowRetry && !current.retried && current.flushAcknowledged &&
          current.resumedAt!==undefined && this.#bytes-this.#quiet-current.resumedAt>=400*samplesPerMs
        // A complete provider-final question can request a flush sooner.
        // Separate confirmation and quiet gates still determine reply timing.
        const flushMs=quick?(current.recognizedQuestion?recognizedQuestionFlushMs:120):shortFaq?160:240
        if(current.checkpoint && (!current.checkpoint.afterBytes || retry) && !current.hesitated &&
           spokenBytes>=400*samplesPerMs && this.#quiet+audio.length>=flushMs*samplesPerMs &&
           current.cleanBytes>=(quick?40:160)*samplesPerMs){
          if(retry)current.retried=true
          current.flushAcknowledged=false
          current.confirmedPause=quick||shortFaq?confirmedQuestionPauseMs:360
          current.shortFaq=shortFaq && !quick
          current.holding=true
          current.trailing=[]
          current.checkpoint.afterBytes=this.#bytes+audio.length
        }
        if(current.frames.destroyed || !current.frames.write(audio))return this.#recognitionFailure()
      }
    }else this.#frames.push(audio)
    this.#bytes+=receivedBytes
    this.#quiet=voiced?0:this.#quiet+receivedBytes
    const pause=this.relay.pauseMs??normalPauseMs
    const responsive=endpoint?.complete && !endpoint.hesitated && !this.#live?.shortFaq && endpoint.quiet===this.#quiet &&
      pause===normalPauseMs && this.relay.locale===endpoint.locale
    const confirmed=this.#live?.complete && this.#live.holding && !this.#live.hesitated &&
      this.relay.locale===this.#live.languageAtStart && pause===normalPauseMs
    const waitingForSuffix=this.#live?.unfinishedClause && this.#live.holding && pause===normalPauseMs
    const waitMs=waitingForSuffix?900:confirmed?this.#live.confirmedPause:responsive?responsivePauseMs:pause
    if(this.#quiet<samplesPerMs*waitMs)return
    const timing={voice:this.#lastVoiced,end:performance.now(),endpointAudioMs:this.#quiet/samplesPerMs}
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
