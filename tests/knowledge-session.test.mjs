import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import { KnowledgeSession } from '../src/knowledge-session.mjs'
import { MediaCall } from '../src/media-call.mjs'

const pin = String(randomInt(100_000, 1_000_000))
const assistant = {
  id: 'help-desk',
  name: 'Business help desk',
  voice: 'Savannah',
  greeting: 'What would you like to know about our company?',
  fallback: 'I could not find that in the help desk.',
  entries: [
    { question: 'What are your hours?', answer: 'We are open Monday to Friday.' },
    { question: 'Where is the warehouse?', answer: 'The warehouse is next to the office.' }
  ]
}

const final = voicePrompt => ({ type: 'prompt', last: true, voicePrompt })
async function enter(session, digits) {
  let last
  for (const digit of digits) last = await session.receive({ type: 'dtmf', digit })
  return last
}

test('business knowledge requires keypad authentication and has no approval or transaction commands', async () => {
  const observations = []
  const requests = []
  const session = new KnowledgeSession({ assistant, pin, observe: event => observations.push(event),
    lookup: async (selected, question) => {
      assert.equal(selected, assistant)
      requests.push(question)
      const match = selected.entries.find(entry => entry.question === question)
      return { ...match, matched: Boolean(match) }
    } })
  const question = assistant.entries[0].question
  assert.match(await session.receive(final(question)), /PIN/)
  assert.deepEqual(requests, [])
  assert.equal(await enter(session, '000'), '')
  await enter(session, '*')
  assert.equal(await enter(session, pin), assistant.greeting)
  assert.equal(session.authenticated, true)
  assert.equal(await session.receive(final(question)), assistant.entries[0].answer)
  assert.equal(await session.receive(final('Approve my order')), assistant.fallback)
  assert.equal(await enter(session, '#221234*1#'), '')
  assert.equal(session.awaitingApproval, false)
  assert.equal(session.awaitingReceipt, false)
  assert.deepEqual(observations.map(event => [event.type, event.reason]), [
    ['authenticated', undefined], ['turn', 'final'], ['turn', 'final']
  ])
  assert.ok(!JSON.stringify(observations).includes(question))
  assert.ok(!JSON.stringify(observations).includes(pin))
})

test('three wrong PINs across sessions exhaust the same local attempt budget', async () => {
  const attempts = { count: 0 }
  const observations = []
  let requests = 0
  const open = () => new KnowledgeSession({ assistant, pin, attempts,
    observe: event => observations.push(event), lookup: async () => { requests++ } })
  const first = open()
  await enter(first, '000000')
  await enter(first, '000000')
  first.close()
  const second = open()
  await enter(second, '000000')
  assert.equal(second.ended, true)
  assert.equal(second.authenticated, false)
  const third = open()
  assert.equal(await enter(third, pin), '')
  assert.equal(await third.receive(final('What are your hours?')), '')
  assert.equal(requests, 0)
  assert.deepEqual(observations.map(event => event.type), ['rejected','rejected','rejected','locked'])
})

test('an interrupted, superseded or closed lookup cannot return late audio', async () => {
  const entries = new Map()
  const session = new KnowledgeSession({ assistant, pin, lookup: (_selected, question, signal) => {
    return new Promise(resolve => entries.set(question, { signal, resolve }))
  } })
  const match = { ...assistant.entries[0], matched: true }
  await enter(session,pin)
  for (const event of [{type:'prompt',last:false}, {type:'interrupt'}, {type:'error'}]) {
    const pending = session.receive(final('old'))
    await session.receive(event)
    assert.ok(entries.get('old').signal.aborted)
    entries.get('old').resolve(match)
    assert.equal(await pending,'')
  }
  const stale = session.receive(final('old'))
  const current = session.receive(final('new'))
  assert.ok(entries.get('old').signal.aborted)
  entries.get('old').resolve(match)
  entries.get('new').resolve(match)
  assert.equal(await stale,'')
  assert.equal(await current,match.answer)
  const closed = session.receive(final('end'))
  session.close()
  assert.ok(entries.get('end').signal.aborted)
  entries.get('end').resolve(match)
  assert.equal(await closed,'')
})

test('only an exact saved answer can be spoken and lookup failures keep the session usable', async () => {
  const session = new KnowledgeSession({ assistant, pin, lookup: async (_selected, question) => {
    if (question === 'provider failed') throw Error('internal')
    return { ...assistant.entries[0], matched: true, answer: question === 'allowed' ? assistant.entries[0].answer : 'Unverified answer' }
  } })
  await enter(session,pin)
  for (const question of ['provider failed','unverified','x'.repeat(321),' ']) {
    assert.equal(await session.receive(final(question)),assistant.fallback)
  }
  assert.equal(await session.receive(final('allowed')),assistant.entries[0].answer)
  assert.match(session.recognitionUnavailable(),/recognition is unavailable/)
})

test('MediaCall recognizes authenticated questions and synthesizes the saved answer', async () => {
  const recognized = assistant.entries[0].question
  const frames = []
  const voices = []
  const session = new KnowledgeSession({ assistant, pin, lookup: async (_selected, text) => {
    assert.equal(text,recognized)
    return { ...assistant.entries[0], matched:true }
  } })
  let recognitionRequests = 0
  const streamSid = 'knowledge-session'
  const media = new MediaCall(streamSid, session, {
    async transcribe() {
      recognitionRequests++
      return { text:recognized }
    },
    async synthesize({ text, voice, language, onChunk }) {
      voices.push({ text, voice, language })
      onChunk(Buffer.alloc(160,0x90))
    }
  }, frame => frames.push(frame), undefined, 'fixture-voice')
  const samples = async () => {
    const bytes = Array(10).fill(0x90).concat(Array(32).fill(0xff))
    for (const byte of bytes) {
      const payload = Buffer.alloc(160,byte).toString('base64')
      await media.receive({ event:'media', streamSid, media:{ track:'inbound', payload } })
    }
  }
  try {
    await samples()
    assert.equal(recognitionRequests,0)
    await media.greet(await enter(session,pin))
    await samples()
    assert.equal(recognitionRequests,1)
    assert.deepEqual(voices.map(voice => voice.text),[assistant.greeting,assistant.entries[0].answer])
    assert.ok(voices.every(voice => voice.voice === 'fixture-voice' && voice.language === 'en'))
    assert.equal(frames.filter(frame => frame.event === 'mark').length,2)
  } finally { media.close() }
})

test('authenticated FAQ callers can switch pause length and speech speed without selecting a new profile',async()=>{
  for(const locale of ['en-US','vi-VN','es-US']){
    const session=new KnowledgeSession({pin,assistant,locale,lookup:async()=>({matched:false})})
    await enter(session,'#3')
    assert.equal(session.pauseMs,600)
    await enter(session,'*'+pin)
    assert.ok(await enter(session,'#3'))
    assert.equal(session.pauseMs,1500)
    assert.ok(await enter(session,'#4'))
    assert.equal(session.voiceSpeed,.82)
    await enter(session,'#3#4')
    assert.equal(session.pauseMs,600)
    assert.equal(session.voiceSpeed,1)
    assert.equal(session.locale,locale)
    session.close()
  }
})
