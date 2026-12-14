// Media Streams fallback spike. One object per stream. Caller supplies raw 8 kHz µ-law.
export class Playback {
  #current
  #sequence=0
  constructor(streamSid,send,mark=()=>{}) {
    this.send=message=>send({...message,streamSid})
    this.mark=mark
  }
  start() {
    this.interrupt()
    const controller=new AbortController()
    this.#current={controller,signal:controller.signal,name:'play-'+(++this.#sequence),bytes:0,finished:false}
    return this.#current
  }
  push(turn,buffer) {
    if (!this.#current || turn!==this.#current || turn.finished) return false
    if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.toString('ascii',0,4)==='RIFF'
        || turn.bytes+buffer.length>240000) {
      this.interrupt()
      return false
    }
    if (!turn.bytes) this.mark('playback_enqueue')
    turn.bytes+=buffer.length
    this.send({event:'media',media:{payload:buffer.toString('base64')}})
    return true
  }
  finish(turn) {
    if (!this.#current || turn!==this.#current || turn.finished || !turn.bytes) return false
    turn.finished=true
    this.send({event:'mark',mark:{name:turn.name}})
    return true
  }
  ack(name) {
    if (!this.#current?.finished || name!==this.#current.name) return false
    this.#current=undefined
    this.mark('playback_ack')
    return true
  }
  interrupt() {
    if (!this.#current) return
    const old=this.#current
    this.#current=undefined
    this.mark('interruption_detected')
    try { this.send({event:'clear'}) }
    finally { old.controller.abort(); this.mark('cancellation_complete') }
  }
}
