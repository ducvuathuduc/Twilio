import { Playback } from './playback.mjs'
import { greeting } from './relay.mjs'
import { INK_MODELS, localizedVoices } from './cartesia.mjs'

// Half-duplex speech recognition with continuous inbound interruption detection.
// Twilio's 8 kHz mu-law samples are forwarded unchanged. No recordings on disk.
export class MediaCall {
  #frames=[]
  #bytes=0
  #quiet=0
  #turns=0
  #speech
  #lastText=''
  #closed=false
  constructor(streamSid,relay,lab,send) {
    this.streamSid=streamSid
    this.relay=relay
    this.lab=lab
    this.player=new Playback(streamSid,send)
  }
  async #say(text) {
    if(!text || this.#closed)return
    const turn=this.player.start()
    this.#lastText=text
    try {
      const language=this.relay.locale.slice(0,2)
      await this.lab.synthesize({text,language,voice:localizedVoices[language],signal:turn.signal,
        onChunk:chunk=>this.player.push(turn,chunk)})
      if(!turn.signal.aborted && !this.player.finish(turn)) throw Error('Incomplete playback')
    } catch(error) {
      if(!turn.signal.aborted)throw error
    }
  }
  greet(){return this.#say(greeting)}
  close(){
    this.#closed=true
    this.#speech?.abort()
    this.player.interrupt()
    this.relay.close()
    this.#frames=[]
  }
  async receive(frame){
    if(this.#closed || frame.streamSid!==this.streamSid)throw Error('Unexpected stream')
    if(frame.event==='mark'){
      if(this.player.ack(frame.mark?.name))await this.relay.receive({type:'info',name:'tokensPlayed',value:this.#lastText})
      return
    }
    if(frame.event==='dtmf'){
      if(this.#bytes || this.#speech)return
      const text=await this.relay.receive({type:'dtmf',digit:frame.dtmf?.digit})
      return this.#say(text)
    }
    if(frame.event!=='media' || !this.relay.authenticated)return
    const {payload,track}=frame.media
    if(track!=='inbound'||typeof payload!=='string')throw Error('Bad media')
    const audio=Buffer.from(payload,'base64')
    if(!audio.length || audio.length>1600 || audio.toString('base64')!==payload)throw Error('Bad audio')
    let loud=0
    for(const sample of audio) if((sample&127)<85)loud++
    const voiced=loud>audio.length/10
    if(!this.#bytes){
      if(!voiced)return
      this.#speech?.abort()
      this.player.interrupt()
      void this.relay.receive({type:'interrupt'})
    }
    this.#frames.push(audio)
    this.#bytes+=audio.length
    if(this.#bytes>8000*12 || this.#frames.length>1200)throw Error('Speech limit')
    this.#quiet=voiced?0:this.#quiet+audio.length
    if(this.#quiet<4800)return
    if(++this.#turns>16)throw Error('Turn limit')
    const input=Buffer.concat(this.#frames)
    this.#frames=[]
    this.#bytes=0
    this.#quiet=0
    const turn=this.#speech=new AbortController()
    const language=this.relay.locale.slice(0,2)
    try{
      const {text}=await this.lab.transcribe({audio:input,language,signal:turn.signal,
        model:language==='vi'?INK_MODELS.preview:INK_MODELS.stable})
      if(turn.signal.aborted)return
      const answer=await this.relay.receive({type:'prompt',last:true,voicePrompt:text})
      if(!turn.signal.aborted)await this.#say(answer)
    }catch(error){
      if(!turn.signal.aborted)throw error
    }finally{
      if(this.#speech===turn)this.#speech=undefined
    }
  }
}
