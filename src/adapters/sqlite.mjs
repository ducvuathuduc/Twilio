import { DatabaseSync } from 'node:sqlite'
import { makeReceipt, manifest } from './contract.mjs'

const readReceipt = (db, revision) => revision === undefined
  ? db.prepare('SELECT * FROM receipts ORDER BY rowid DESC LIMIT 1').get()
  : db.prepare('SELECT * FROM receipts WHERE revision=?').get(revision)

/** @implements {import('./contract.mjs').Adapter} */
export class SqliteAdapter {
  manifest = manifest('pourshift-sqlite', 'single ledger, multiple connections')

  constructor(path) {
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA busy_timeout=1500;
      CREATE TABLE IF NOT EXISTS orders (
        site TEXT PRIMARY KEY, hour INTEGER NOT NULL UNIQUE,
        version INTEGER NOT NULL, status TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS challenges (
        revision INTEGER PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE
      ) STRICT;
      CREATE TABLE IF NOT EXISTS receipts (
        id TEXT PRIMARY KEY, site TEXT NOT NULL, old_hour INTEGER NOT NULL,
        new_hour INTEGER NOT NULL, version INTEGER NOT NULL, revision INTEGER UNIQUE,
        committed_at TEXT, source_hash TEXT, UNIQUE(site,version)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS voice_recovery (
        desk INTEGER PRIMARY KEY CHECK (desk=1), revision INTEGER NOT NULL
      ) STRICT;
      INSERT OR IGNORE INTO orders VALUES ('West',10,1,'pending'), ('East',11,1,'pending');
    `)
  }

  close() { this.db.close() }

  read(site) {
    const row = this.db.prepare('SELECT * FROM orders WHERE site=?').get(site)
    return row && { ...row }
  }

  available(hour) { return !this.db.prepare('SELECT 1 FROM orders WHERE hour=?').get(hour) }

  reserve(digest, { voice = false } = {}) {
    const sql = voice
      ? 'INSERT OR IGNORE INTO challenges(code_hash) SELECT ? WHERE NOT EXISTS (SELECT 1 FROM voice_recovery)'
      : 'INSERT OR IGNORE INTO challenges(code_hash) VALUES (?)'
    const result = this.db.prepare(sql).run(digest)
    return result.changes ? result.lastInsertRowid : undefined
  }

  voiceRecovery() {
    return this.db.prepare('SELECT revision FROM voice_recovery WHERE desk=1').get()?.revision
  }

  beginVoiceRecovery(revision) {
    return this.db.prepare('INSERT OR IGNORE INTO voice_recovery VALUES (1,?)').run(revision).changes === 1
  }

  clearVoiceRecovery(revision) {
    this.db.prepare('DELETE FROM voice_recovery WHERE desk=1 AND revision=?').run(revision)
  }

  receipt(revision) {
    return readReceipt(this.db, revision)
  }

  /** @param {import('./contract.mjs').Approved} change @param {import('./contract.mjs').ExecutionOptions} options */
  execute(change, { now, fault, disable }) {
    const { site, version, hour: old } = change.before
    const db = this.db
    db.exec('BEGIN IMMEDIATE')
    const abort = status => { db.exec('ROLLBACK'); return { status } }
    try {
      const latest = db.prepare('SELECT max(revision) n FROM challenges').get().n
      if (latest !== change.revision || (disable !== 'freshness' && now() >= change.until)) return abort('invalid')
      if (fault === 'beforeWrite') return abort('failed')
      const row = db.prepare(`UPDATE orders SET hour=?, version=version+1
        WHERE site=? AND status='pending' AND (version=? AND hour=? OR ?=1)
        AND NOT EXISTS(SELECT 1 FROM orders WHERE hour=?)
        RETURNING version`).get(change.hour, site, version, old, Number(disable === 'version'), change.hour)
      if (!row) return abort('conflict')
      if (fault === 'afterWrite') return abort('failed')
      const receipt = makeReceipt(change, row.version, now)
      db.prepare(`INSERT INTO receipts(id,site,old_hour,new_hour,version,revision,committed_at,source_hash)
        VALUES (?,?,?,?,?,?,?,?)`).run(...Object.values(receipt))
      if (!db.prepare('SELECT 1 FROM orders WHERE site=? AND hour=? AND version=?').get(site, change.hour, row.version)) {
        return abort('failed')
      }
      db.exec('COMMIT')
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK')
      throw error
    }
    if (fault === 'lostAck') return { status: 'unknown' }
    const receipt = this.receipt(change.revision)
    return receipt ? { status: 'committed', receipt } : { status: 'unknown' }
  }
}
