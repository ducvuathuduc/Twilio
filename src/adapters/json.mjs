import { randomUUID } from 'node:crypto'
import { closeSync, existsSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { makeReceipt, manifest } from './contract.mjs'

/** @implements {import('./contract.mjs').Adapter} */
export class JsonAdapter {
  manifest = manifest('synthetic-json-dispatch', 'one cooperative local writer; versioned file')
  #path
  #lock
  #state

  constructor(path) {
    const target = resolve(path)
    this.#path = existsSync(target) ? realpathSync(target) : join(realpathSync(dirname(target)), basename(target))
    this.#lock = `${this.#path}.lock`
    closeSync(openSync(this.#lock, 'wx'))
    try {
      if (existsSync(this.#path)) {
        this.#state = this.#load()
      } else {
        this.#save({
          version: 1,
          orders: [
            { site: 'West', hour: 10, version: 1, status: 'pending' },
            { site: 'East', hour: 11, version: 1, status: 'pending' },
          ],
          challenges: [], receipts: [],
        })
      }
    } catch (error) {
      this.close()
      throw error
    }
  }

  close() {
    if (!this.#lock) return
    unlinkSync(this.#lock)
    this.#lock = undefined
  }

  #load() {
    const state = JSON.parse(readFileSync(this.#path, 'utf8'))
    if (state?.version !== 1 || ![state.orders, state.challenges, state.receipts].every(Array.isArray)
      || (state.voiceRecovery !== undefined && (!Number.isSafeInteger(state.voiceRecovery) || state.voiceRecovery < 1))) {
      throw Error('Unsupported test ledger version or shape')
    }
    return state
  }

  #save(state) {
    if (!this.#lock) throw Error('Test ledger is closed')
    const temp = `${this.#path}.${randomUUID()}.tmp`
    try {
      writeFileSync(temp, JSON.stringify(state), { flag: 'wx', flush: true, mode: 0o600 })
      renameSync(temp, this.#path)
    } finally {
      if (existsSync(temp)) unlinkSync(temp)
    }
    this.#state = state
  }

  read(site) {
    const row = this.#state.orders.find(order => order.site === site)
    return row && { ...row }
  }

  available(hour) { return !this.#state.orders.some(order => order.hour === hour) }

  reserve(digest, { voice = false } = {}) {
    if ((voice && this.voiceRecovery() !== undefined) || this.#state.challenges.includes(digest)) return undefined
    const challenges = [...this.#state.challenges, digest]
    this.#save({ ...this.#state, challenges })
    return challenges.length
  }

  voiceRecovery() { return this.#state.voiceRecovery }

  beginVoiceRecovery(revision) {
    if (this.voiceRecovery() !== undefined) return false
    this.#save({ ...this.#state, voiceRecovery: revision })
    return true
  }

  clearVoiceRecovery(revision) {
    if (this.voiceRecovery() === revision) this.#save({ ...this.#state, voiceRecovery: undefined })
  }

  receipt(revision) {
    const list = this.#load().receipts
    const row = revision === undefined ? list.at(-1) : list.find(receipt => receipt.revision === revision)
    return row && { ...row }
  }

  /** @param {import('./contract.mjs').Approved} change @param {import('./contract.mjs').ExecutionOptions} options */
  execute(change, { now, fault, disable }) {
    if (this.#state.challenges.length !== change.revision || (disable !== 'freshness' && now() >= change.until)) {
      return { status: 'invalid' }
    }
    if (fault === 'beforeWrite') return { status: 'failed' }
    const row = this.read(change.before.site)
    if (!row || row.status !== 'pending' || !this.available(change.hour)
      || (disable !== 'version' && (row.version !== change.before.version || row.hour !== change.before.hour))) {
      return { status: 'conflict' }
    }
    const after = { ...row, hour: change.hour, version: row.version + 1 }
    const orders = this.#state.orders.map(order => order.site === after.site ? after : order)
    if (fault === 'afterWrite') return { status: 'failed' }
    const receipt = makeReceipt(change, after.version, now)
    this.#save({ ...this.#state, orders, receipts: [...this.#state.receipts, receipt] })
    if (fault === 'lostAck') return { status: 'unknown' }
    try {
      const saved = this.#load()
      const order = saved.orders.find(order => order.site === after.site)
      const verified = saved.receipts.find(row => row.id === receipt.id && row.revision === receipt.revision)
      if (verified && order?.hour === after.hour && order.version === after.version) return { status: 'committed', receipt: verified }
    } catch {
      // A read failure after replacement leaves the outcome unverified by this caller.
    }
    return { status: 'unknown' }
  }
}
