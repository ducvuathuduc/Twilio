import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { Engine } from '../src/engine.mjs'
import { ready } from '../src/readiness.mjs'

function paths(t) {
  const dir = mkdtempSync(join(tmpdir(),'pourshift-ready-'))
  const path = join(dir,'ledger.sqlite')
  let db
  t.after(()=>{
    db?.close()
    rmSync(dir,{recursive:true,force:true})
  })
  return {dir,path,open:()=>db = new DatabaseSync(path)}
}

test('a readiness probe preserves the ledger and releases its write lock',t=>{
  const {path,open} = paths(t)
  new Engine({path,pin:'678123'}).close()
  const db = open()
  const snapshot = () => [
    db.prepare('SELECT * FROM orders ORDER BY site').all(),
    db.prepare('SELECT * FROM receipts').all(),
    db.prepare('SELECT * FROM challenges').all(),
    db.prepare('SELECT * FROM sqlite_schema ORDER BY name').all(),
  ]
  const before = snapshot()
  assert.equal(ready(path),true)
  assert.equal(ready(path),true)
  assert.deepEqual(snapshot(),before)
  db.exec('BEGIN IMMEDIATE; ROLLBACK')
})

test('missing, corrupt, empty, and busy ledgers fail readiness',t=>{
  const {dir,path,open} = paths(t)
  assert.equal(ready(path),false)
  assert.equal(existsSync(path),false)
  assert.equal(ready(dir),false)
  writeFileSync(path,'not a sqlite database')
  assert.equal(ready(path),false)
  rmSync(path)
  new DatabaseSync(path).close()
  assert.equal(ready(path),false)
  assert.equal(ready(':memory:'),false)
  new Engine({path,pin:'678123'}).close()
  const db = open()
  db.exec('BEGIN IMMEDIATE')
  try { assert.equal(ready(path),false) }
  finally { db.exec('ROLLBACK') }
  assert.equal(ready(path),true)
})
