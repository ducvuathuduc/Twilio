import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { SqliteAdapter } from './adapters/sqlite.mjs'
import { matchesReceipt } from './adapters/contract.mjs'

const hash = text => createHash('sha256').update(text).digest('hex')

// A ledger belongs to one synthetic dispatcher and one service day.
export class Engine {
  #pin
  #authorized = false
  #pending
  #now
  #disable
  #adapter
  #recoveryAtAuth
  #receiptInFlight

  constructor({path,pin,now=Date.now,disable=null,adapter}) {
    if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) throw Error('Six-digit demo PIN required')
    this.#pin = Buffer.from(pin)
    this.#now = now
    this.#disable = disable // Only the offline evaluation harness sets this.
    this.#adapter = adapter ?? new SqliteAdapter(path)
    this.db = this.#adapter.db // Compatibility for the offline SQLite test and benchmark harness.
  }

  close() { this.#adapter.close() }

  voiceRecovery() {
    const revision=this.#adapter.voiceRecovery()
    if (revision!==undefined) {
      return this.#recoveryAtAuth===revision ? {status:'recovery_required',revision} : {status:'reauthenticate'}
    }
  }

  // A trusted playback event can only acknowledge the exact receipt sent on this session.
  receiptPlayed(revision) {
    if(!this.#authorized || !Number.isSafeInteger(revision) || this.#receiptInFlight!==revision)return
    this.#adapter.clearVoiceRecovery(revision)
    this.#receiptInFlight=undefined
    this.#recoveryAtAuth=undefined
  }

  step(event) {
    const {type,voice} = event
    const pending = this.#pending
    const soft = ['interrupt','partial','clarify'].includes(type)
    if (!(this.#disable === 'freshness' && soft)) this.#pending = undefined
    if (type === 'disconnect' || type === 'reconnect') {
      this.#authorized = false
      this.#recoveryAtAuth = undefined
      this.#receiptInFlight=undefined
      return {status:'locked'}
    }
    if (type === 'auth') {
      this.#receiptInFlight=undefined
      this.#authorized = typeof event.pin === 'string' && /^\d{6}$/.test(event.pin)
        && timingSafeEqual(this.#pin,Buffer.from(event.pin))
      this.#recoveryAtAuth = this.#authorized && voice ? this.#adapter.voiceRecovery() : undefined
      return {status:this.#authorized ? 'ready' : 'denied'}
    }
    if (!this.#authorized) return {status:'denied'}
    if (voice && ['propose','confirm','status','lookup','schedule'].includes(type)) {
      const recovery=this.voiceRecovery()
      if (recovery) {
        if (recovery.status==='reauthenticate' || type!=='lookup' || event.revision!==this.#recoveryAtAuth) return recovery
        const receipt=this.#adapter.receipt(event.revision)
        if (!matchesReceipt(receipt, event.revision)) return {status:'recovery_missing'}
        this.#receiptInFlight=event.revision
        return {status:'verified',receipt,awaitPlayback:true}
      }
    }
    switch (type) {
      case 'interrupt': case 'partial': return {status:'paused'}
      case 'cancel': return {status:'cancelled'}
      case 'escalate': return {status:'escalated'}
      case 'propose': return this.#propose(event)
      case 'confirm': return this.#confirm(pending,event)
      case 'schedule': {
        if (!['East','West'].includes(event.site)) return {status:'empty'}
        const order = this.#adapter.read(event.site)
        if (!order || order.site !== event.site || order.status !== 'pending' ||
          !Number.isInteger(order.hour) || order.hour < 0 || order.hour > 23) return {status:'empty'}
        return {status:'scheduled',site:order.site,hour:order.hour}
      }
      case 'status': case 'lookup': {
        if (type === 'lookup' && (!Number.isSafeInteger(event.revision) || event.revision < 1)) return {status:'empty'}
        const receipt = this.#adapter.receipt(event.revision)
        return matchesReceipt(receipt, event.revision) ? {status:'verified',receipt} : {status:'empty'}
      }
      default: return {status:'clarify'}
    }
  }

  #propose({site,hour,source,voice}) {
    if (!['East','West'].includes(site) || !Number.isInteger(hour)
      || typeof source !== 'string' || !source.trim()) return {status:'clarify'}
    const before = this.#adapter.read(site)
    if (before?.status !== 'pending' || before.hour === hour) return {status:'conflict'}
    if (![12,13,14].includes(hour)) return {status:'clarify'}
    if (!this.#adapter.available(hour)) {
      if (!voice) return {status:'conflict'}
      const alternatives = [12,13,14].filter(h => h !== hour && h !== before.hour && this.#adapter.available(h))
      return {status:'conflict', site, hour, alternatives}
    }
    const other = voice && this.#adapter.read(site === 'East' ? 'West' : 'East')
    // Never reassign a stale code within this small demo, even after reconnect.
    for (let i=0; i<32; i++) {
      const code = String(randomInt(10000)).padStart(4,'0')
      const revision = this.#adapter.reserve(hash(code),{voice})
      if (revision === undefined) {
        const recovery=voice && this.voiceRecovery()
        if (recovery) return recovery
        continue
      }
      this.#pending = {code,revision,before,hour,id:randomUUID(),sourceHash:hash(source),until:this.#now()+60000}
      const draft = {status:'proposed',code,revision,site,oldHour:before.hour,hour}
      if (other && Number.isInteger(other.hour)) draft.retained = {site:other.site, hour:other.hour}
      return draft
    }
    return {status:'escalated'}
  }

  #confirm(p,{code,fault,voice}) {
    if (!p || p.code !== code) return {status:'invalid'}
    if (!voice) return this.#adapter.execute(p,{now:this.#now,fault,disable:this.#disable})
    // A process exit between execution and ACK leaves a recoverable reference on the desk.
    try {
      if (!this.#adapter.beginVoiceRecovery(p.revision)) return this.voiceRecovery() ?? {status:'invalid'}
    } catch {
      return {status:'failed'}
    }
    try {
      const result=this.#adapter.execute(p,{now:this.#now,fault,disable:this.#disable})
      if (result.status==='committed') {
        if(!matchesReceipt(result.receipt,p.revision,p))return {status:'unknown'}
        this.#receiptInFlight=p.revision
        return {...result,awaitPlayback:true}
      }
      if (!['invalid','failed','conflict'].includes(result.status)) return {status:'unknown'}
      this.#adapter.clearVoiceRecovery(p.revision)
      return result
    } catch {
      return {status:'unknown'}
    }
  }
}
