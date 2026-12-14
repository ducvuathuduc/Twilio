import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Engine } from '../src/engine.mjs'

const auth = {type:'auth', pin:'719264'}
const propose = (site='East', hour=13) => ({type:'propose',site,hour,source:'demo'})
const confirm = (code, fault) => ({type:'confirm',code,fault})
function open(t, options={}) {
  const e = new Engine({path:':memory:',pin:auth.pin,...options})
  t.after(() => e.close?.())
  return e
}
function pair(t) {
  const dir = mkdtempSync(join(tmpdir(),'pourshift-'))
  const path = join(dir,'dispatch.sqlite')
  const engines = [open(t,{path}),open(t,{path})]
  t.after(() => rmSync(dir,{recursive:true}))
  return engines
}
const read = e => e.db.prepare('SELECT site,hour,version FROM orders ORDER BY site').all().map(Object.values)
const unchanged = [['East',11,1],['West',10,1]]

test('caller ID, a mismatched PIN, or model fields cannot authorize a change', t => {
  const e = open(t)
  assert.equal(e.step({...propose(),authorized:true,from:'+15555550000'}).status,'denied')
  assert.equal(e.step({type:'auth',pin:'012345'}).status,'denied')
  assert.equal(e.step(confirm('yes')).status,'denied')
  assert.equal(e.step(auth).status,'ready')
  assert.equal(e.step({type:'update',site:'West',hour:13}).status,'clarify')
  assert.equal(e.step(propose('East',11)).status,'conflict')
  assert.deepEqual(read(e),unchanged)
})

test('only a fresh confirmation can mutate the one canonical target', t => {
  const e = open(t)
  assert.equal(e.step(auth).status,'ready')
  const old = e.step(propose('West',12))
  const next = e.step(propose())
  assert.match(next.code,/^\d{4}$/)
  assert.notEqual(old.code,next.code)
  assert.equal(e.step(confirm(old.code)).status,'invalid')
  assert.equal(e.step(confirm(next.code)).status,'invalid')
  assert.deepEqual(read(e),unchanged)
  const {code} = e.step(propose())
  const result = e.step({...confirm(code),site:'West',hour:14})
  assert.equal(result.status,'committed')
  assert.equal(result.receipt.old_hour,11)
  assert.equal(result.receipt.new_hour,13)
  assert.equal(result.receipt.site,'East')
  assert.equal(e.step(confirm(code)).status,'invalid')
  assert.equal(e.step(propose('West',13)).status,'conflict')
  assert.deepEqual(read(e),[['East',13,2],['West',10,1]])
})

test('interruption, speech, ambiguity, cancellation and handoff revoke readback', t => {
  const e = open(t)
  assert.equal(e.step(auth).status,'ready')
  for (const type of ['partial','interrupt','clarify','escalate','cancel']) {
    const {code} = e.step(propose())
    e.step({type})
    assert.equal(e.step(confirm(code)).status,'invalid')
  }
  for (const bad of [propose('Both'),propose('East','13'),propose('West',19)]) {
    assert.equal(e.step(bad).status,'clarify')
  }
  assert.deepEqual(read(e),unchanged)
})

test('an expired challenge or changed order cannot commit', t => {
  let now = 0
  const e = open(t,{now:()=>now})
  assert.equal(e.step(auth).status,'ready')
  const first = e.step(propose())
  now += 60000
  assert.equal(e.step(confirm(first.code)).status,'invalid')
  const second = e.step(propose())
  e.db.exec("UPDATE orders SET version=version+1 WHERE site='East'")
  assert.equal(e.step(confirm(second.code)).status,'conflict')
  const third = e.step(propose())
  e.db.exec("UPDATE orders SET status='batched' WHERE site='East'")
  assert.equal(e.step(confirm(third.code)).status,'conflict')
  assert.equal(e.step(propose()).status,'conflict')
  assert.equal(e.step({type:'status'}).status,'empty')
})

test('capacity is rechecked inside commit and fault before commit rolls everything back', t => {
  const e = open(t)
  assert.equal(e.step(auth).status,'ready')
  for (const failure of ['beforeWrite','afterWrite']) {
    assert.equal(e.step(confirm(e.step(propose()).code,failure)).status,'failed')
    assert.deepEqual(read(e),unchanged)
    assert.equal(e.step({type:'status'}).status,'empty')
  }
  const {code} = e.step(propose())
  e.db.exec("UPDATE orders SET hour=13 WHERE site='West'")
  assert.equal(e.step(confirm(code)).status,'conflict')
})

test('an acknowledgement lost after commit survives a new call and independent DB handle', t => {
  const [e,b] = pair(t)
  assert.equal(e.step(auth).status,'ready')
  const {code} = e.step(propose())
  assert.equal(e.step(confirm(code,'lostAck')).status,'unknown')
  e.step({type:'disconnect'})
  assert.equal(e.step({type:'status'}).status,'denied')
  assert.equal(b.step({type:'status'}).status,'denied')
  b.step(auth)
  assert.equal(b.step(confirm(code)).status,'invalid')
  const {receipt,status} = b.step({type:'status'})
  assert.equal(status,'verified')
  assert.equal(receipt.new_hour,13)
  assert.equal(b.db.prepare('SELECT count(*) n FROM receipts').get().n,1)
  assert.deepEqual(read(b),[['East',13,2],['West',10,1]])
})

test('two overlapping conversations cannot both authorize the previous revision', t => {
  const [a,b] = pair(t)
  assert.equal(a.step(auth).status,'ready')
  b.step(auth)
  const old = a.step(propose('West',12))
  const current = b.step(propose())
  assert.equal(a.step(confirm(old.code)).status,'invalid')
  assert.equal(b.step(confirm(current.code)).status,'committed')
  assert.equal(b.step({type:'reconnect'}).status,'locked')
  assert.equal(b.step({type:'status'}).status,'denied')
})

test('a lost acknowledgement is recoverable by reference after another change', t => {
  const [a,b]=pair(t)
  a.step(auth)
  const {code,revision}=a.step(propose())
  assert.equal(a.step(confirm(code,'lostAck')).status,'unknown')
  assert.equal(b.step({type:'status',revision}).status,'denied')
  b.step(auth)
  b.step(confirm(b.step(propose('West',12)).code))
  assert.equal(b.step({type:'status'}).receipt.site,'West')
  assert.equal(b.step({type:'status',revision}).receipt.site,'East')
  assert.equal(b.step({type:'status',revision:8888}).status,'empty')
})
