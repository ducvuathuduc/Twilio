import { localized, packs, switchLocale, unsupportedLocale } from './locales.mjs'
import { continueRequest } from './clarification.mjs'

const hour = n => n < 12 ? n+' AM' : n === 12 ? 'noon' : (n-12)+' PM'
export const normal = text => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const clarify = 'Please say one order and time, like move East to one PM. Or say status.'
export const greeting = 'PourShift, AI dispatch for sample orders. Enter your six digit demo PIN.'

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
    failed:'The change could not be saved. Please contact dispatch.',
    invalid:'That approval is no longer valid. Please restate the change.',
    conflict:'The order or slot is unavailable or unchanged. Please check with dispatch.',
    cancelled:'Pending change cleared. Recorded orders stay as they are.',
    escalated:'Please contact your dispatcher directly. This demo cannot transfer calls.'
  }[status] ?? clarify
}

// One instance per socket. Never carry authority across a new connection.
export class Relay {
  get authenticated(){return this.#ready && !this.ended}
  get awaitingApproval(){return Boolean(this.#readback)}
  get awaitingReceipt(){return Boolean(this.#receipt)}
  get keypadActive(){return this.#lookup || this.#menu!==undefined}
  get pauseMs(){return this.#longPause ? 1500 : 600}
  get voiceSpeed(){return this.#slow ? 0.82 : 1}
  ended = false
  #ready = false
  #attempts
  #digits = ''
  #lookup = false
  #menu
  #longPause = false
  #slow = false
  #supportsLongPause
  #lookupOnly
  #readback = ''
  #played = ''
  #receipt
  #recoveryReadings=0
  #turn
  #question
  #clock
  #active
  #reference
  #reconnectCode
  #reconnectFrame = ''
  #sequence=0
  #start=performance.now()
  locale='en-US'

  constructor(engine,compiler,{trace=()=>{},observe=()=>{},locale='en-US',attempts={count:0},reconnectCode,supportsLongPause=true,lookupOnly=false,clock=()=>performance.now()}={}) {
    this.engine = engine
    this.compiler = compiler
    this.locale = locale
    this.#reconnectCode = reconnectCode
    this.#supportsLongPause = supportsLongPause
    this.#lookupOnly = lookupOnly
    this.#clock=clock
    this.#attempts=attempts
    this.observe=(type,data={})=>observe({type,locale:this.locale,...data})
    this.mark=name=>trace({name,turn:this.#sequence,ms:performance.now()-this.#start})
  }

  #report(result,reference) {
    const recovery=this.#recoveryResponse(result)
    if (recovery) return recovery
    let prompt=this.locale==='en-US' ? report(result,reference) : localized(this.locale,result,reference)
    if(result.awaitPlayback){
      // A delayed text-only playback event must not match a repeated reading
      // of the same receipt. Put the distinguishing words at the very end.
      if(reference!==undefined && ++this.#recoveryReadings>1)
        prompt+=' '+packs[this.locale].readingEnd(this.#recoveryReadings)
      this.#receipt={revision:result.receipt.revision,expected:normal(prompt),played:''}
    }
    return result.status==='clarify' ? prompt+' '+packs[this.locale].keypadHelp : prompt
  }

  #step(event) { return this.engine.step({...event,voice:true}) }

  recognitionUnavailable() {
    if(!this.authenticated)return ''
    this.#question=this.#active=undefined
    void this.receive({type:'error'})
    return this.#recoveryResponse(this.engine.voiceRecovery()) ??
      (this.#lookupOnly ? packs[this.locale].lookupOnly : packs[this.locale].keypadFallback)
  }

  #recoveryResponse(result) {
    const pack=packs[this.locale]
    if (result?.status==='unknown' || result?.status==='reauthenticate') {
      if (this.#reference!==undefined) this.observe('invalidated',{revision:this.#reference})
      this.#ready=false
      this.#active=undefined
      this.#question=undefined
      this.#reset()
      this.#step({type:'disconnect'})
      this.observe('locked')
      return pack.reauthenticate
    }
    if (result?.status==='recovery_required') return pack.recoveryRequired+' '+pack.reference+' '+result.revision+'.'
    if (result?.status==='recovery_missing') return pack.recoveryMissing
  }

  #reset() {
    const turn=this.#turn
    this.#turn=undefined
    this.#lookup = false
    this.#menu = undefined
    this.#readback = this.#played = this.#digits = ''
    this.#receipt=undefined
    this.#reference=undefined
    this.#reconnectFrame=''
    turn?.abort()
  }

  close() {
    this.#question=undefined
    if(this.#reference!==undefined)this.observe('invalidated',{revision:this.#reference})
    this.ended = true
    this.#active=undefined
    this.#reset()
    this.#step({type:'disconnect'})
    this.engine.close()
  }

  async receive(event) {
    if (this.ended) return ''
    if (event.type === 'info') {
      if (this.#receipt && event.name==='tokensPlayed' && typeof event.value==='string'){
        const pending=this.#receipt
        pending.played=(pending.played+normal(event.value)).slice(-pending.expected.length)
        if(pending.played===pending.expected){
          this.engine.receiptPlayed(pending.revision)
          this.#receipt=undefined
          this.observe('receipt_playback_ack',{revision:pending.revision})
          this.mark('receipt_playback_ack')
        }
      }
      if (this.#readback && event.name === 'tokensPlayed' && typeof event.value === 'string') {
        this.#played = (this.#played + normal(event.value)).slice(-this.#readback.length)
        if(this.#played===this.#readback) this.mark('playback_ack')
      }
      return ''
    }
    if (event.type === 'dtmf') {
      this.#question=undefined
      return this.#key(event.digit)
    }
    if (!['interrupt','prompt','error'].includes(event.type)) return ''
    if (this.keypadActive && event.type !== 'error') return ''
    this.#sequence++
    this.mark(event.type==='prompt' ? (event.last?'transcript_final':'transcript_partial') : 'interruption_detected')
    if(this.#reference!==undefined) this.observe('invalidated',{revision:this.#reference})
    this.observe('turn',{reason:event.type==='prompt' && event.last ? 'final' : 'interrupt'})
    this.#reset()
    this.#step({type:'interrupt'})
    this.mark('cancellation_complete')
    if(event.type==='error'){
      this.#question=undefined
      this.#active=undefined
    }
    if (event.type !== 'prompt' || event.last !== true) return ''
    const question=this.#question
    this.#question=undefined
    if (!this.#ready) return this.#reconnectCode ? packs[this.locale].recovery : greeting
    const recovery=this.#recoveryResponse(this.engine.voiceRecovery())
    if (recovery) return recovery
    if (this.#lookupOnly) return packs[this.locale].lookupOnly
    if (this.#active && performance.now()>=this.#active.until) this.#active=undefined
    const nextLocale=switchLocale(event.voicePrompt)
    if(nextLocale) {
      this.locale=nextLocale
      return packs[nextLocale].example+' '+packs[nextLocale].keypadHelp+(this.#active ? ' '+packs[nextLocale].pending : '')
    }
    if(unsupportedLocale(event.voicePrompt)) {
      this.#active=undefined
      this.observe('handoff',{reason:'unsupported'})
      return packs[this.locale].unsupported
    }
    const active=this.#active
    const {ask,complete,repeat}=continueRequest(event.voicePrompt,question,this.#clock(),active)
    if(ask){
      this.#question=ask
      return ask.site ? packs[this.locale].askTime(ask.site) : packs[this.locale].askSite
    }
    const turn = this.#turn = new AbortController()
    let proposal = repeat?{type:'noop'}:await this.compiler(complete?.text??event.voicePrompt,turn.signal,{active,locale:this.locale,
      mark:name=>{if(!turn.signal.aborted)this.mark(name)}})
    if (turn.signal.aborted) return ''
    this.#active=undefined
    if (complete && (proposal?.type!=='propose'||proposal.site!==complete.site||proposal.hour!==complete.hour))
      return this.#report({status:'clarify'})
    if (proposal?.type==='noop') {
      if (!active || performance.now()>=active.until) return packs[this.locale].example
      proposal={type:'propose',site:active.site,hour:active.hour,source:active.source}
    }
    const allowed = ['propose','status','cancel','clarify','escalate'].includes(proposal?.type)
    const result = this.#step(allowed ? proposal : {type:'clarify'})
    if (result.status==='proposed') {
      this.#active={site:result.site,hour:result.hour,source:proposal.source,until:performance.now()+60000}
    }
    return this.#proposalResponse(result)
  }

  #proposalResponse(result) {
    if (result.status !== 'proposed') {
      this.#observeResult(result)
      return this.#report(result)
    }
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
    this.#ready=this.#step({type:'auth',pin}).status==='ready'
    if(this.#ready) {
      this.#reconnectCode=undefined
      this.observe('authenticated')
      const pack=packs[this.locale]
      const recovery=this.#recoveryResponse(this.engine.voiceRecovery())
      if (recovery) return recovery
      if (this.#lookupOnly) return pack.lookupOnly
      return pack.welcome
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

  #menuKey(digit) {
    const pack=packs[this.locale]
    if (digit==='0') {
      this.#menu=undefined
      return pack.example
    }
    if (this.#menu==='site') {
      if (digit==='3' && this.#supportsLongPause) {
        this.#longPause=!this.#longPause
        this.#menu=undefined
        return this.#longPause ? pack.longPause : pack.standardPause
      }
      if (digit==='4' && this.#supportsLongPause) {
        this.#slow=!this.#slow
        this.#menu=undefined
        return this.#slow ? pack.slower : pack.normalSpeed
      }
      if (digit!=='1' && digit!=='2') return pack.keypadMenu(this.#supportsLongPause)
      this.#menu=digit==='1' ? 'West' : 'East'
      return pack.keypadTime(this.#menu)
    }
    const site=this.#menu
    if (digit!=='1' && digit!=='2' && digit!=='3') return pack.keypadTime(site)
    this.#menu=undefined
    const hour=11+Number(digit)
    return this.#proposalResponse(this.#step({type:'propose',site,hour,source:'keypad selection'}))
  }

  #key(digit) {
    if(!this.#ready && this.#reconnectCode) return this.#recoveryKey(digit)
    if (this.#ready) {
      const recovery=this.engine.voiceRecovery()
      if (recovery?.status==='reauthenticate') return this.#recoveryResponse(recovery)
      if ((recovery || this.#lookupOnly) && !this.#lookup && digit!=='*') {
        return digit==='#' ? this.#recoveryResponse(recovery) ?? packs[this.locale].lookupOnly : ''
      }
    }
    if (this.#readback || digit==='*' || digit==='#') this.#active=undefined
    if (this.#lookup && digit === '#') {
      const revision = Number(this.#digits)
      this.#reset()
      const result=this.#step({type:'lookup',revision})
      this.#observeResult(result,revision)
      return this.#report(result,revision)
    }
    if (this.#ready && (digit==='*' || digit==='#')) {
      if(this.#reference!==undefined) this.observe('invalidated',{revision:this.#reference})
      this.#reset()
      this.#step({type:'cancel'})
      if (digit==='*') {
        this.#lookup=true
        return packs[this.locale].lookup
      }
      this.#menu='site'
      return packs[this.locale].keypadMenu(this.#supportsLongPause)
    }
    if (this.#menu!==undefined) return this.#menuKey(digit)
    if (this.#lookup && typeof digit === 'string' && /^\d$/.test(digit) && this.#digits.length < 5) {
      this.#digits += digit
      return ''
    }
    if (this.#lookup || typeof digit !== 'string' || !/^\d$/.test(digit)) {
      if(this.#reference!==undefined)this.observe('invalidated',{revision:this.#reference})
      this.#reset()
      this.#step({type:'cancel'})
      return this.#ready ? packs[this.locale].example : greeting
    }
    if (this.#ready && !this.#readback) return ''
    if (this.#ready && this.#played !== this.#readback) {
      this.observe('invalidated',{revision:this.#reference})
      this.#reset()
      this.#step({type:'cancel'})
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
      try { result=this.#step({type:'confirm',code:digits}) }
      catch { result={status:'unknown'} }
      this.mark('tool_complete')
      if(result.status==='committed') this.mark('transaction_verified')
      this.#observeResult(result,revision)
      return this.#report(result)
    }
    return this.#authenticate(digits)
  }
}
