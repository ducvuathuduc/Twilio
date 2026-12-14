import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

export function ready(path) {
  if (typeof path !== 'string' || !existsSync(path)) return false
  let db
  try {
    db = new DatabaseSync(path)
    db.prepare('SELECT site, hour, version, status FROM orders LIMIT 1').get()
    db.prepare('SELECT id, revision FROM receipts LIMIT 1').get()
    db.prepare('SELECT revision FROM challenges LIMIT 1').get()
    db.exec(`BEGIN IMMEDIATE;
      CREATE TABLE pourshift_readiness_probe (marker INTEGER NOT NULL);
      INSERT INTO pourshift_readiness_probe VALUES (1)`)
    const checked = db.prepare('SELECT marker FROM pourshift_readiness_probe').get().marker === 1
    db.exec('ROLLBACK')
    return checked
  } catch {
    return false
  } finally {
    db?.close()
  }
}
