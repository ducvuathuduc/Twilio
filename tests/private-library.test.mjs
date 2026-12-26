import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createAssistantStore} from '../harness/manage/assistants-store.mjs'
import {libraryVoices, voiceChange} from '../harness/manage/voice-library.mjs'

test('voice library only lists approved local samples and searches across usable labels', () => {
  const mixed = ['Jordan', 'Cathy', 'Cathy', '../escape', 'Savannah']
  assert.deepEqual(libraryVoices(mixed, 'english'), ['Cathy', 'Jordan', 'Savannah'])
  assert.deepEqual(libraryVoices(mixed, ' CAthy '), ['Cathy'])
  assert.deepEqual(libraryVoices(mixed, 'Spanish'), [])
})

test('changing voice creates one assistant revision and keeps the launch settings', t => {
  const store = createAssistantStore(':memory:', {seed:false})
  t.after(() => store.close())
  const profile = {
    name:'Service queue', revision:0, voice:'Cathy', greeting:'How can I help?',
    fallback:'Ask the support team.', entries:[{question:'What are your hours?',answer:'Daily, nine to five.'}],
    settings:{locale:'en-US',industry:'retail'}
  }
  const saved = store.save(profile)
  const id = saved.selected
  assert.throws(() => voiceChange(saved, id, 'Cathy'), /invalid_voice_change/)
  assert.throws(() => voiceChange(saved, id, '../escape'), /invalid_voice_change/)
  assert.throws(() => voiceChange(saved, 'missing', 'Jameson'), /invalid_voice_change/)
  const update = voiceChange(saved, id, 'Jameson')
  const next = store.save(update)
  assert.equal(next.items[0].voice, 'Jameson')
  assert.equal(next.items[0].revision, 2)
  assert.equal(store.version(id, 1).voice, 'Cathy')
  assert.deepEqual(next.items[0].entries, profile.entries)
  assert.deepEqual(next.settings[id], profile.settings)
  assert.throws(() => store.save(update), error => error.code === 'stale_revision')
})
