import { localized, packs, switchLocale } from './locales.mjs'

const hour = n => n < 12 ? n+' AM' : n === 12 ? 'noon' : (n-12)+' PM'
export const normal = text => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const clarify = 'Please say one order and time, like move East to one PM. Or say status.'
export const greeting = 'PourShift is an AI dispatch demo. Use sample orders only. Enter your six digit demo PIN.'

function report({status,receipt:r},reference) {
  if (reference !== undefined && !r) return 'No verified receipt for that reference. Check with dispatch.'
  if (status === 'verified' || status === 'committed') {
    const start = reference !== undefined ? 'Receipt for reference ' + reference
      : status === 'verified' ? 'Latest receipt' : 'Verified'
    return start + '. ' + r.site + ' moved from ' + hour(r.old_hour) + ' to ' + hour(r.new_hour)
      + '. Order version ' + r.version + '. Receipt ending ' + r.id.slice(-4).split('').join(' ') + '.'
  }
  return {
    empty:'There are no completed changes on this demo ledger.',
    unknown:'I cannot verify that change. Press star, enter your reference, then press pound. Do not submit it again.',
    failed:'The change was rolled back. Please contact dispatch.',
    invalid:'That approval is no longer valid. Please restate the change.',
    conflict:'The order or slot is unavailable or unchanged. Please check with dispatch.',
    cancelled:'Pending change cleared. Recorded orders stay as they are.',
    escalated:'Please contact your dispatcher directly. This demo cannot transfer calls.'
  }[status] ?? clarify
}

// One instance per socket. Never carry authority across a new connection.
export class Relay {
  ended = false
  #ready = false
  #attempts = 0
  #digits = ''
  #lookup = false
  #readback = ''
  #played = ''
  #turn
  #active
  #sequence=0
  #start=performance.now()
  locale='en-US'

  constructor(engine,compiler,{trace=()=>{}}={}) {
    this.engine = engine
    this.compiler = compiler
    this.mark=name=>trace({name,turn:this.#sequence,ms:performance.now()-this.#start})
  }

  #report(result,reference) {
    return this.locale==='en-US' ? report(result,reference) : localized(this.locale,result,reference)
  }

  #reset() {
    this.#turn?.abort()
    this.#lookup = false
    this.#readback = this.#played = this.#digits = ''
  }

  close() {
    this.ended = true
    this.#active=undefined
    this.#reset()
    this.engine.step({type:'disconnect'})
    this.engine.close()
  }

  async receive(event) {
    if (this.ended) return ''
    if (event.type === 'info') {
      if (this.#readback && event.name === 'tokensPlayed' && typeof event.value === 'string') {
        this.#played = (this.#played + normal(event.value)).slice(-this.#readback.length)
        if(this.#played===this.#readback) this.mark('playback_ack')
      }
      return ''
    }
    if (event.type === 'dtmf') return this.#key(event.digit)
    if (!['interrupt','prompt','error'].includes(event.type)) return ''
    this.#sequence++
    this.mark(event.type==='prompt' ? (event.last?'transcript_final':'transcript_partial') : 'interruption_detected')
    this.#reset()
    this.engine.step({type:'interrupt'})
    this.mark('cancellation_complete')
    if (event.type !== 'prompt' || event.last !== true) return ''
    if (!this.#ready) return greeting
    if (this.#active && performance.now()>=this.#active.until) this.#active=undefined
    const nextLocale=switchLocale(event.voicePrompt)
    if(nextLocale) {
      this.locale=nextLocale
      return packs[nextLocale].example
    }
    const turn = this.#turn = new AbortController()
    const active=this.#active
    let proposal = await this.compiler(event.voicePrompt,turn.signal,{active,locale:this.locale,
      mark:name=>{if(!turn.signal.aborted)this.mark(name)}})
    if (turn.signal.aborted) return ''
    this.#active=undefined
    if (proposal?.type==='noop') {
      if (!active || performance.now()>=active.until) return packs[this.locale].example
      proposal={type:'propose',site:active.site,hour:active.hour,source:active.source}
    }
    const allowed = ['propose','status','cancel','clarify','escalate'].includes(proposal?.type)
    const result = this.engine.step(allowed ? proposal : {type:'clarify'})
    if (result.status !== 'proposed') return this.#report(result)
    this.#active={site:result.site,hour:result.hour,source:proposal.source,until:performance.now()+60000}
    const message = this.locale!=='en-US' ? localized(this.locale,result) : 'Reference ' + result.revision + '. Move ' + result.site + ' from ' + hour(result.oldHour) + ' to ' + hour(result.hour)
      + ' on the demo day. To approve, enter ' + result.code.split('').join(' ') + '.'
    this.#readback = normal(message)
    return message
  }

  #key(digit) {
    if (this.#readback || digit==='*') this.#active=undefined
    if (this.#ready && digit === '*') {
      this.#reset()
      this.engine.step({type:'cancel'})
      this.#lookup = true
      return this.locale==='es-US'?'Marque la referencia y numeral.':this.locale==='vi-VN'?'Nhập mã tham chiếu rồi bấm thăng.':'Enter your reference, then pound.'
    }
    if (this.#lookup && digit === '#') {
      const revision = Number(this.#digits)
      this.#reset()
      return this.#report(this.engine.step({type:'status',revision}),revision)
    }
    if (this.#lookup && typeof digit === 'string' && /^\d$/.test(digit) && this.#digits.length < 5) {
      this.#digits += digit
      return ''
    }
    if (this.#lookup || typeof digit !== 'string' || !/^\d$/.test(digit)) {
      this.#reset()
      this.engine.step({type:'cancel'})
      return this.#ready ? clarify : greeting
    }
    if (this.#ready && !this.#readback) return ''
    if (this.#ready && this.#played !== this.#readback) {
      this.#reset()
      this.engine.step({type:'cancel'})
      return 'Readback incomplete. Restate the change and wait for all four digits.'
    }
    this.#digits += digit
    if (this.#digits.length < (this.#ready ? 4 : 6)) return ''
    const digits = this.#digits
    this.#reset()
    if (this.#ready) {
      this.mark('tool_start')
      const result=this.engine.step({type:'confirm',code:digits})
      this.mark('tool_complete')
      if(result.status==='committed') this.mark('transaction_verified')
      return this.#report(result)
    }
    this.#ready = this.engine.step({type:'auth',pin:digits}).status === 'ready'
    if (this.#ready) return clarify + ' For a specific receipt, press star.'
    this.ended = ++this.#attempts >= 3
    return this.ended ? '' : 'PIN did not match. Please try again.'
  }
}
