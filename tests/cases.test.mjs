import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { createCaseStore } from '../harness/manage/cases.mjs'

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'yardline-cases-'))
  const path = join(directory, 'workspace.sqlite')
  const stores = []
  let current = 1000
  const open = (file = path) => {
    const store = createCaseStore(file, {clock: () => current++})
    stores.push(store)
    return store
  }
  t.after(() => {
    for (const store of stores) store.close()
    rmSync(directory, {recursive: true, force: true})
  })
  return {directory, path, open}
}

function request() {
  return {
    requestId: randomUUID(), assistantId: randomUUID(), kind: 'service', industry: 'automotive', reason: 'appointment'
  }
}

test('case creation is durable and idempotent across connections and restarts', t => {
  const {open} = fixture(t)
  const first = open()
  const item = request()
  const created = first.create(item)
  assert.deepEqual(created, {
    ...item, id: created.id, status: 'open', revision: 1, memberId: null, createdAt: 1000, updatedAt: 1000
  })
  assert.match(created.id, /^[a-f0-9-]{36}$/)
  assert.deepEqual(open().create(item), created)
  first.close()
  const restarted = open()
  assert.deepEqual(restarted.create(item), created)
  for (const replacement of [
    {kind: 'callback'}, {assistantId: randomUUID()}, {industry: 'retail'}, {reason: 'complaint'}
  ]) {
    assert.throws(() => restarted.create({...item, ...replacement}), {code: 'case_conflict'})
  }
  assert.deepEqual(restarted.list(), [created])
})

test('claim and resolution check expected revision and assignee and tolerate exact retries', t => {
  const {open} = fixture(t)
  const first = open()
  const second = open()
  const item = request()
  const {id, revision} = first.create(item)
  const memberId = randomUUID()
  const competingMember = randomUUID()
  const claim = {id, revision, memberId}
  assert.throws(() => second.resolve(claim), {code: 'case_conflict'})
  const claimed = first.claim(claim)
  assert.deepEqual(second.claim(claim), claimed)
  assert.deepEqual(first.create(item), claimed)
  assert.equal(claimed.revision, 2)
  assert.equal(claimed.status, 'claimed')
  assert.equal(claimed.memberId, memberId)
  assert.throws(() => second.claim({...claim, memberId: competingMember}), {code: 'case_conflict'})
  assert.throws(() => second.resolve(claim), {code: 'case_conflict'})
  const resolution = {...claim, revision: claimed.revision}
  assert.throws(() => second.resolve({...resolution, memberId: competingMember}), {code: 'case_conflict'})
  const resolved = second.resolve(resolution)
  assert.equal(resolved.revision, 3)
  assert.equal(resolved.status, 'resolved')
  assert.ok(resolved.updatedAt > claimed.updatedAt)
  assert.deepEqual(first.resolve(resolution), resolved)
  assert.deepEqual(open().create(item), resolved)
  assert.throws(() => first.claim(claim), {code: 'case_conflict'})
  assert.throws(() => first.claim({...claim, id: randomUUID()}), {code: 'case_not_found'})
})

test('filters are bounded and per-workspace case data stays isolated', t => {
  const {directory, open} = fixture(t)
  const a = open()
  const b = open(join(directory, 'other.sqlite'))
  const item = request()
  const automotive = a.create(item)
  const telecom = a.create({...request(), industry: 'telecom', reason: 'technical-support'})
  const claimed = a.claim({id: automotive.id, revision: automotive.revision, memberId: 'root'})
  assert.deepEqual(a.list({limit: 1}), [claimed])
  assert.deepEqual(a.list({industry: 'telecom'}), [telecom])
  assert.deepEqual(a.list({status: 'open'}), [telecom])
  assert.deepEqual(a.list({status: 'open', industry: 'automotive'}), [])
  assert.deepEqual(b.list(), [])
  assert.throws(() => b.resolve({id: automotive.id, revision: claimed.revision, memberId: 'root'}), {code: 'case_not_found'})
  assert.notEqual(b.create(item).id, automotive.id)
})

test('case inputs reject contact fields, arbitrary text and invalid IDs before persistence', t => {
  const {open} = fixture(t)
  const store = open()
  for (const wrong of [
    {phone: 'sample extension'}, {transcript: 'sample transcript'}, {reason: 'freeform'},
    {assistantId: 'arbitrary'}, {kind: 'unknown'}, {requestId: 'anything'}, {industry: 'unknown'}
  ]) {
    assert.throws(() => store.create({...request(), ...wrong}), {code: 'invalid_case'})
  }
  for (const query of [null, [], {status: 'all'}, {industry: null}, {limit: 201}, {limit: 0}, {unexpected: true}]) {
    assert.throws(() => store.list(query), {code: 'invalid_case'})
  }
  assert.deepEqual(store.list(), [])
  assert.throws(() => store.claim({id: randomUUID(), revision: 1, memberId: 'somebody'}), {code: 'invalid_case'})
})

test('a competing SQLite transaction leaves case creation retryable without a partial write', t => {
  const {path, open} = fixture(t)
  const store = open()
  const owner = new DatabaseSync(path, {allowExtension: false})
  const item = request()
  try {
    owner.exec('BEGIN IMMEDIATE')
    assert.throws(() => store.create(item), {code: 'store_busy'})
    owner.exec('ROLLBACK')
    assert.deepEqual(store.list(), [])
    assert.equal(store.create(item).status, 'open')
    assert.equal(store.list().length, 1)
  } finally {
    owner.close()
  }
})
