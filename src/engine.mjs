import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { SqliteAdapter } from './adapters/sqlite.mjs'

const hash = text => createHash('sha256').update(text).digest('hex')

// A ledger belongs to one synthetic dispatcher and one service day.
export class Engine {
  #pin
  #authorized = false
  #pending
  #now
  #disable
  #adapter

  constructor({path,pin,now=Date.now,disable=null,adapter}) {
    if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) throw Error('Six-digit demo PIN required')
    this.#pin = Buffer.from(pin)
    this.#now = now
    this.#disable = disable // Only the offline evaluation harness sets this.
    this.#adapter = adapter ?? new SqliteAdapter(path)
    this.db = this.#adapter.db // Compatibility for the offline SQLite test and benchmark harness.
  }

  close() { this.#adapter.close() }

  step(event) {
    const {type} = event
    const pending = this.#pending
    const soft = ['interrupt','partial','clarify'].includes(type)
    if (!(this.#disable === 'freshness' && soft)) this.#pending = undefined
    if (type === 'disconnect' || type === 'reconnect') {
      this.#authorized = false
      return {status:'locked'}
    }
    if (type === 'auth') {
      this.#authorized = typeof event.pin === 'string' && /^\d{6}$/.test(event.pin)
        && timingSafeEqual(this.#pin,Buffer.from(event.pin))
      return {status:this.#authorized ? 'ready' : 'denied'}
    }
    if (!this.#authorized) return {status:'denied'}
    switch (type) {
      case 'interrupt': case 'partial': return {status:'paused'}
      case 'cancel': return {status:'cancelled'}
      case 'escalate': return {status:'escalated'}
      case 'propose': return this.#propose(event)
      case 'confirm': return this.#confirm(pending,event)
      case 'status': {
        const receipt = this.#adapter.receipt(event.revision)
        return receipt ? {status:'verified',receipt} : {status:'empty'}
      }
      default: return {status:'clarify'}
    }
  }

  #propose({site,hour,source}) {
    if (!['East','West'].includes(site) || !Number.isInteger(hour)
      || typeof source !== 'string' || !source.trim()) return {status:'clarify'}
    const before = this.#adapter.read(site)
    if (before?.status !== 'pending' || before.hour === hour) return {status:'conflict'}
    if (![12,13,14].includes(hour)) return {status:'clarify'}
    if (!this.#adapter.available(hour)) return {status:'conflict'}
    // Never reassign a stale code within this small demo, even after reconnect.
    for (let i=0; i<32; i++) {
      const code = String(randomInt(10000)).padStart(4,'0')
      const revision = this.#adapter.reserve(hash(code))
      if (revision === undefined) continue
      this.#pending = {code,revision,before,hour,id:randomUUID(),sourceHash:hash(source),until:this.#now()+60000}
      return {status:'proposed',code,revision,site,oldHour:before.hour,hour}
    }
    return {status:'escalated'}
  }

  #confirm(p,{code,fault}) {
    if (!p || p.code !== code) return {status:'invalid'}
    return this.#adapter.execute(p,{now:this.#now,fault,disable:this.#disable})
  }
}
