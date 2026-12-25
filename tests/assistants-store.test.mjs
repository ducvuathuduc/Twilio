import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { createAssistantStore } from '../harness/manage/assistants-store.mjs'
import { englishVoices } from '../src/voice-catalog.mjs'

const sample = {
  revision: 0, name: 'Sample Repairs', voice: 'Cathy',
  greeting: 'Welcome to Sample Repairs. What would you like to know?',
  fallback: 'Please ask at the repair desk.',
  entries: [{ question: 'When do you open?', answer: 'We open at nine.' }]
}

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'yardline-assistants-'))
  const path = join(directory, 'assistants.sqlite')
  const handles = []
  t.after(() => {
    for (const handle of handles) if (handle.isOpen !== false) handle.close()
    rmSync(directory, { recursive: true, force: true })
  })
  return {
    path,
    open() {
      const store = createAssistantStore(path)
      handles.push(store)
      return store
    },
    connect() {
      const database = new DatabaseSync(path)
      handles.push(database)
      return database
    }
  }
}

test('assistant examples seed once, and current versions persist across reopen', t => {
  const database = fixture(t)
  const first = database.open()
  const initial = first.list()
  assert.deepEqual(initial.voices, Object.keys(englishVoices))
  assert.equal(initial.items.length, 2)
  for (const example of initial.items) assert.deepEqual(example.history, [1])
  const created = first.save(sample)
  const assistant = first.get(created.selected)
  assert.equal(assistant.revision, 1)
  assert.equal(assistant.name, sample.name)
  assert.equal(first.get('missing'), null)
  const second = database.open()
  assert.deepEqual(second.list(), { voices: created.voices, items: created.items })
  assert.deepEqual(second.get(assistant.id), assistant)
})

test('stale updates and restores cannot overwrite a concurrent edit', t => {
  const database = fixture(t)
  const first = database.open(), second = database.open()
  const { selected: id } = first.save(sample)
  const pinned = first.get(id)
  const next = second.save({ ...sample, id, revision: 1, greeting: 'A new greeting.' })
  assert.equal(next.selected, id)
  assert.throws(() => first.save({ ...sample, id, revision: 1 }), { code: 'stale_revision' })
  assert.throws(() => first.restore({ id, revision: 1, target: 1 }), { code: 'stale_revision' })
  assert.deepEqual(first.get(id).history, [2, 1])
  assert.equal(first.get(id).greeting, 'A new greeting.')
  assert.equal(pinned.greeting, sample.greeting)
  assert.equal(pinned.revision, 1)
})

test('rollback appends the old content as a new revision and preserves both historical versions', t => {
  const database = fixture(t)
  const store = database.open()
  const { selected: id } = store.save(sample)
  const second = store.save({ ...sample, id, revision: 1, name: 'Edited Repairs', voice: 'Dorothy' })
  const before = second.items.find(item => item.id === id)
  assert.equal(before.revision, 2)
  assert.throws(() => store.restore({ id, revision: 2, target: 4 }), { code: 'revision_not_found' })
  assert.equal(store.restore({ id, revision: 2, target: 1 }).selected, id)
  assert.equal(store.get(id).name, sample.name)
  assert.deepEqual(store.get(id).history, [3, 2, 1])
  store.restore({ id, revision: 3, target: 2 })
  assert.equal(store.get(id).voice, 'Dorothy')
  assert.deepEqual(store.get(id).history, [4, 3, 2, 1])
})

test('validation rejects unsupported voices, unknown input, long or empty fields and credential-like text', t => {
  const store = fixture(t).open()
  for (const invalid of [
    { revision: 1 }, { name: ' '.repeat(60) }, { name: 'x'.repeat(61) }, { greeting: 'x'.repeat(241) },
    { fallback: 'Password: test-only' }, { voice: 'constructor' }, { entries: [] }, { entries: Array(61).fill(sample.entries[0]) },
    { entries: [{ question: 'x'.repeat(161), answer: 'answer' }] },
    { entries: [{ question: 'question', answer: 'x'.repeat(351) }] },
    { entries: [{ question: 'question', answer: 'answer', ignored: true }] },
    { anotherSetting: true }, { id: null }
  ]) {
    assert.throws(() => store.save({ ...sample, ...invalid }), { code: 'invalid_configuration' })
  }
  assert.equal(store.list().items.length, 2)
  const quote = "When's the shop open? '); DROP TABLE assistant_versions; --"
  const { selected } = store.save({ ...sample, entries: [{ question: quote, answer: 'At nine.' }] })
  assert.equal(store.get(selected).entries[0].question, quote)
  assert.equal(store.list().items.length, 3)
})

test('creation enforces the profile limit and returns a safe SQLite writer lock error', t => {
  const database = fixture(t)
  const store = database.open()
  const blocker = database.connect()
  blocker.exec('BEGIN IMMEDIATE')
  try {
    assert.throws(() => store.save(sample), { code: 'store_busy' })
  } finally {
    blocker.exec('ROLLBACK')
  }
  for (let index = 2; index < 32; index++) store.save({ ...sample, name: 'Profile ' + index })
  assert.throws(() => store.save(sample), { code: 'profile_limit' })
  assert.equal(store.list().items.length, 32)
})

test('saved industry and call language are scoped to an assistant version', t=>{
  const db=fixture(t)
  const first=db.open()
  const settings={industry:'telecom',locale:'vi-VN'}
  const {selected:id}=first.save({...sample,settings})
  const other=db.open()
  assert.deepEqual(other.list().settings[id],settings)
  assert.equal(other.get(id).settings,undefined)
  const edited={...sample,id,revision:1}
  assert.throws(()=>other.save({...edited,settings:{industry:'unknown',locale:'vi-VN'}}),{code:'invalid_configuration'})
  other.save({...edited,settings:{industry:'education',locale:'es-US'}})
  assert.equal(first.list().settings[id].locale,'es-US')
  const result=first.restore({id,revision:2,target:1})
  assert.deepEqual(result.settings[id],settings)
  assert.equal(other.get(id).revision,3)
})
