import { localized, packs, switchLocale, unsupportedLocale } from './locales.mjs'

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
  get authenticated(){return this.#ready && !this.ended}
  ended = false
  #ready = false
  #attempts
  #digits = ''
  #lookup = false
  #readback = ''
  #played = ''
  #turn
  #active
  #reference
  #reconnectCode
  #reconnectFrame = ''
  #sequence=0
  #start=performance.now()
  locale='en-US'

  constructor(engine,compiler,{trace=()=>{},observe=()=>{},locale='en-US',attempts={count:0},reconnectCode}={}) {
    this.engine = engine
    this.compiler = compiler
    this.locale = locale
    this.#reconnectCode = reconnectCode
    this.#attempts=attempts
    this.observe=(type,data={})=>observe({type,locale:this.locale,...data})
    this.mark=name=>trace({name,turn:this.#sequence,ms:performance.now()-this.#start})
  }

  #report(result,reference) {
    return this.locale==='en-US' ? report(result,reference) : localized(this.locale,result,reference)
  }

  #reset() {
    this.#turn?.abort()
    this.#lookup = false
    this.#readback = this.#played = this.#digits = ''
    this.#reference=undefined
    this.#reconnectFrame=''
  }

  close() {
    if(this.#reference!==undefined)this.observe('invalidated',{revision:this.#reference})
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
    if(this.#reference!==undefined) this.observe('invalidated',{revision:this.#reference})
    this.observe('turn',{reason:event.type==='prompt' && event.last ? 'final' : 'interrupt'})
    this.#reset()
    this.engine.step({type:'interrupt'})
    this.mark('cancellation_complete')
    if (event.type !== 'prompt' || event.last !== true) return ''
    if (!this.#ready) return this.#reconnectCode ? packs[this.locale].recovery : greeting
    if (this.#active && performance.now()>=this.#active.until) this.#active=undefined
    const nextLocale=switchLocale(event.voicePrompt)
    if(nextLocale) {
      this.locale=nextLocale
      return packs[nextLocale].example + (this.#active ? ' '+packs[nextLocale].pending : '')
    }
    if(unsupportedLocale(event.voicePrompt)) {
      this.observe('handoff',{reason:'unsupported'})
      return packs[this.locale].unsupported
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
    if (result.status !== 'proposed') {
      this.#observeResult(result)
      return this.#report(result)
    }
    this.#active={site:result.site,hour:result.hour,source:proposal.source,until:performance.now()+60000}
    const message = this.locale!=='en-US' ? localized(this.locale,result) : 'Reference ' + result.revision + '. Move ' + result.site + ' from ' + hour(result.oldHour) + ' to ' + hour(result.hour)
      + ' on the demo day. To approve, enter ' + result.code.split('').join(' ') + '.'
    this.#readback = normal(message)
    this.#reference=result.revision
    this.observe('awaiting_approval',{revision:result.revision,site:result.site,oldHour:result.oldHour,newHour:result.hour})
    return message
  }

  #observeResult({status,receipt},revision) {
    if(receipt) this.observe(status,{revision:receipt.revision,site:receipt.site,
      oldHour:receipt.old_hour,newHour:receipt.new_hour})
    else if(['unknown','conflict','failed'].includes(status)) this.observe(status,revision===undefined?{}:{revision})
    else if(status==='invalid') this.observe('rejected',{reason:'invalid',revision})
    else if(status==='escalated') this.observe('handoff',{reason:'unsupported'})
  }

  #authenticate(pin) {
    this.#ready=this.engine.step({type:'auth',pin}).status==='ready'
    if(this.#ready) {
      this.#reconnectCode=undefined
      this.observe('authenticated')
      return packs[this.locale].example + ' ' + packs[this.locale].lookupHelp
    }
    this.ended=++this.#attempts.count>=3
    this.observe('rejected',{reason:'unauthorized'})
    if(this.ended) return ''
    return this.#reconnectCode ? packs[this.locale].pinRetry + ' ' + packs[this.locale].recovery : packs[this.locale].pinRetry
  }

  #recoveryKey(digit) {
    if(digit==='#') { this.#reconnectFrame='#'; return '' }
    if(typeof digit!=='string' || !/^\d$/.test(digit) || !this.#reconnectFrame) { this.#reconnectFrame=''; return '' }
    this.#reconnectFrame+=digit
    const candidate=this.#reconnectFrame.slice(1)
    if(candidate.length<=4 && !this.#reconnectCode.startsWith(candidate)) {
      this.#reconnectFrame=''
      return ''
    }
    if(candidate.length<10) return ''
    this.#reconnectFrame=''
    return this.#authenticate(candidate.slice(4))
  }

  #key(digit) {
    if(!this.#ready && this.#reconnectCode) return this.#recoveryKey(digit)
    if (this.#readback || digit==='*') this.#active=undefined
    if (this.#ready && digit === '*') {
      if(this.#reference!==undefined) this.observe('invalidated',{revision:this.#reference})
      this.#reset()
      this.engine.step({type:'cancel'})
      this.#lookup = true
      return packs[this.locale].lookup
    }
    if (this.#lookup && digit === '#') {
      const revision = Number(this.#digits)
      this.#reset()
      const result=this.engine.step({type:'status',revision})
      this.#observeResult(result,revision)
      return this.#report(result,revision)
    }
    if (this.#lookup && typeof digit === 'string' && /^\d$/.test(digit) && this.#digits.length < 5) {
      this.#digits += digit
      return ''
    }
    if (this.#lookup || typeof digit !== 'string' || !/^\d$/.test(digit)) {
      if(this.#reference!==undefined)this.observe('invalidated',{revision:this.#reference})
      this.#reset()
      this.engine.step({type:'cancel'})
      return this.#ready ? packs[this.locale].example : greeting
    }
    if (this.#ready && !this.#readback) return ''
    if (this.#ready && this.#played !== this.#readback) {
      this.observe('invalidated',{revision:this.#reference})
      this.#reset()
      this.engine.step({type:'cancel'})
      return packs[this.locale].readbackIncomplete
    }
    this.#digits += digit
    if (this.#digits.length < (this.#ready ? 4 : 6)) return ''
    const digits = this.#digits
    const revision=this.#reference
    this.#reset()
    if (this.#ready) {
      this.mark('tool_start')
      let result
      try { result=this.engine.step({type:'confirm',code:digits}) }
      catch { result={status:'unknown'} }
      this.mark('tool_complete')
      if(result.status==='committed') this.mark('transaction_verified')
      this.#observeResult(result,revision)
      return this.#report(result)
    }
    return this.#authenticate(digits)
  }
}
