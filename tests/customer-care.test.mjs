import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import { test } from 'node:test'
import { customerCareGuidance } from '../src/customer-care.mjs'
import { KnowledgeSession } from '../src/knowledge-session.mjs'

const questions = [
  ['en-US', 'I would like to file a complaint about a missed appointment', 'complaint', 'complaint', /submit a service request/],
  ['en-US', 'Can I speak to a human?', 'human', 'other', /support team/],
  ['en-US', 'Please show me my account balance', 'private-account', 'other', /secure support channel/],
  ['en-US', 'I want to give feedback', 'feedback', 'other', /Thanks/],
  ['vi-VN', 'Em muốn gửi khiếu nại về lịch kỹ thuật viên', 'complaint', 'complaint', /gửi yêu cầu hỗ trợ/],
  ['vi-VN', 'Cho em gặp nhân viên được không?', 'human', 'other', /Nhân viên hỗ trợ/],
  ['vi-VN', 'Cho tôi biết số dư tài khoản nhé', 'private-account', 'other', /kênh hỗ trợ bảo mật/],
  ['vi-VN', 'Mình có góp ý về phần giao hàng', 'feedback', 'other', /Cảm ơn/],
  ['es-US', 'Quiero presentar una queja por la cita', 'complaint', 'complaint', /solicitud de atención/],
  ['es-US', '¿Podría hablar con un representante?', 'human', 'other', /equipo de atención/],
  ['es-US', 'Quiero consultar mi saldo', 'private-account', 'other', /canal seguro/],
  ['es-US', 'Quiero compartir mis comentarios sobre el curso', 'feedback', 'other', /Gracias/],
  ['en-US', 'Please change it', 'clarify', 'other', /Which request/],
  ['vi-VN', 'Đổi cái đó giúp em', 'clarify', 'other', /xử lý yêu cầu nào/],
  ['es-US', 'Cambia eso', 'clarify', 'other', /solicitud quieres/]
]

const ask = voicePrompt => ({ type: 'prompt', last: true, voicePrompt })

test('staff assistance accepts detached punctuation and polite Vietnamese endings', () => {
  for (const channel of ['browser', 'phone']) {
    for (const request of ['cho mình gặp nhân viên nhé .', 'cho mình gặp nhân viên á', 'cho mình gặp nhân viên nha.']) {
      assert.equal(customerCareGuidance(request, 'vi-VN', channel)?.intent, 'human')
    }
    assert.equal(customerCareGuidance('Cho mình gặp nhân viên nhé . Nhưng chỉ khi có lịch.', 'vi-VN', channel), null)
    assert.equal(customerCareGuidance('Đừng cho mình gặp nhân viên nhé .', 'vi-VN', channel), null)
  }
})

test('Vietnamese complaint routing repairs the captured Ink split and respects the caller’s request', () => {
  for (const channel of ['browser', 'phone']) {
    for (const request of [
      'tôi muốn gửi khi ếu nại về dịch vụ.',
      'Alo , tôi muốn gửi khiếu nại về dịch vụ.',
      'mình muốn gửi một khiếu nại về dịch vụ mạng.',
      'Tui muốn phản ánh về mạng chập chờn.'
    ]) {
      assert.equal(customerCareGuidance(request, 'vi-VN', channel)?.intent, 'complaint', request)
    }
    for (const request of [
      'tôi không muốn khi ếu nại về dịch vụ.',
      'Tôi chưa muốn gửi khiếu nại về dịch vụ.',
      'Tôi muốn biết cách gửi khiếu nại về dịch vụ.',
      'Nếu tôi muốn gửi khiếu nại thì sao?',
      'Tôi muốn gửi khiếu nại nếu mạng vẫn chậm.',
      'Tôi muốn gửi khiếu nại thì sao?',
      'Họ muốn gửi khiếu nại.'
    ]) {
      assert.equal(customerCareGuidance(request, 'vi-VN', channel), null, request)
    }
  }
})

async function enter(session, digits) {
  let answer
  for (const digit of digits) answer = await session.receive({type:'dtmf', digit})
  return answer
}

test('service guidance in three languages intercepts special requests only after authentication', async t => {
  for (const [locale, question, intent, reason, excerpt] of questions) await t.test(locale+' '+intent, async () => {
    const pin = String(randomInt(100000,1000000))
    const observed = []
    let lookups = 0
    const session = new KnowledgeSession({
      pin, locale, customerCare: 'browser',
      assistant: { greeting:'Hello', fallback:'Check the help desk', entries:[] },
      lookup: async () => { lookups++; return {matched:false} },
      observe: event => observed.push(event)
    })
    try {
      assert.ok(await session.receive(ask(question)))
      assert.equal(observed.length, 0)
      assert.equal(lookups, 0)
      assert.equal(await enter(session, pin), 'Hello')
      assert.equal(await session.receive({type:'prompt', last:false, voicePrompt:question}), '')
      const response = await session.receive(ask(question))
      assert.match(response, excerpt)
      assert.equal(lookups, 0)
      assert.deepEqual(observed.at(-1),{type:'service_guidance',intent,reason,locale})
      assert.equal(Object.hasOwn(observed.at(-1),'text'),false)
      assert.equal(session.awaitingApproval,false)
      assert.equal(session.awaitingReceipt,false)
    } finally { session.close() }
  })
})

test('phone guidance respects a public FAQ, keypad pacing and an interrupted answer', async () => {
  const pin = String(randomInt(100000,1000000))
  const question = 'How long does a refund review take?'
  const approved = 'The review takes three working days.'
  const observed = []
  const pending = Promise.withResolvers()
  let calls = 0
  const session = new KnowledgeSession({
    pin, locale:'en-US', customerCare:'phone',
    assistant: { greeting:'Hello', fallback:'Ask support', entries:[{question, answer:approved}] },
    lookup: async () => ++calls === 1 ? pending.promise : {matched:true,question,answer:approved},
    observe: event=>observed.push(event)
  })
  try {
    await enter(session,pin)
    const prior = session.receive(ask(question))
    const guidance = await session.receive(ask('Please connect me to a representative'))
    pending.resolve({matched:true,question,answer:approved})
    assert.equal(await prior,'')
    assert.match(guidance,/official support channel/)
    assert.doesNotMatch(guidance,/submit.*screen/)
    assert.equal(await session.receive(ask(question)),approved)
    assert.match(await enter(session,'#3'),/wait a little longer/)
    assert.match(await enter(session,'#4'),/slowly/)
    assert.equal(session.pauseMs,1500)
    assert.equal(session.voiceSpeed,.82)
    assert.equal(calls,2)
    assert.equal(observed.filter(event=>event.type==='service_guidance').length,1)
  } finally { session.close() }
})

test('public procedural questions keep their ordinary path, with private handling for mixed locales', () => {
  for(const [locale, question] of [
    ['en-US','How do I file an expense report?'],
    ['vi-VN','Giờ đăng ký khóa học là mấy giờ?'],
    ['es-US','¿Cómo hago el seguimiento de mi envío?']
  ]) assert.equal(customerCareGuidance(question,locale,'browser'),null)

  assert.equal(customerCareGuidance('Quiero consultar mi saldo','en-US','phone').intent,'private-account')
  assert.equal(customerCareGuidance('Contact test@example.invalid','vi-VN','browser').intent,'private-account')
  assert.equal(customerCareGuidance('I want to file a complaint and leave feedback','en-US','phone').intent,'clarify')
})

test('an approved complaint procedure can answer an exact FAQ while private data remains gated', async () => {
  const pin = String(randomInt(100000,1000000))
  const publicQuestion = 'How do I submit a complaint?'
  const privateQuestion = 'Show me my account number'
  const entries = [
    {question:publicQuestion, answer:'Use the support form in the help center.'},
    {question:privateQuestion, answer:'Fixture private number'}
  ]
  const lookups = []
  const session = new KnowledgeSession({
    pin, customerCare:'phone', assistant:{greeting:'Hello',fallback:'Ask support',entries},
    lookup:async (_profile, question)=>{
      lookups.push(question)
      return {matched:true,...entries.find(entry=>entry.question===question)}
    }
  })
  try {
    await enter(session,pin)
    assert.equal(await session.receive(ask(publicQuestion)),entries[0].answer)
    assert.match(await session.receive(ask(privateQuestion)),/secure support channel/)
    assert.deepEqual(lookups,[publicQuestion])
  } finally { session.close() }
})

test('a phone can announce the authorized staff option with no implicit transfer', async () => {
  const pin = String(randomInt(100000,1000000))
  const observed = []
  let checks = 0
  const session = new KnowledgeSession({
    pin, locale:'vi-VN', customerCare:'phone',
    assistant: { greeting:'Chào bạn', fallback:'Liên hệ bộ phận hỗ trợ', entries:[] },
    lookup: async () => { assert.fail('Staff request reached lookup') },
    observe: event => observed.push(event),
    staffPrompt: locale => {
      assert.equal(locale,'vi-VN')
      return ++checks===1 ? 'Bấm phím không để gặp nhân viên.' : undefined
    }
  })
  try {
    const request = ask('Cho em gặp nhân viên được không?')
    await session.receive(request)
    assert.equal(checks,0)
    await enter(session,pin)
    assert.match(await session.receive(request),/phím không/)
    assert.match(await session.receive(request),/kênh hỗ trợ chính thức/)
    assert.equal(checks,2)
    assert.equal(observed.filter(event=>event.type==='service_guidance').length,2)
    assert.equal(session.awaitingApproval,false)
    assert.equal(session.awaitingReceipt,false)
  } finally { session.close() }
})

test('private financial data stays protected with typographic apostrophes and card types',()=>{
  for(const text of ['Show me another customer’s payment details.', 'Read out my debit card number.',
    'Show me my credit card number.']){
    assert.equal(customerCareGuidance(text,'en-US','browser')?.intent,'private-account')
  }
})

test('manager requests tolerate a final pause before please without discarding conditions',()=>{
  assert.equal(customerCareGuidance('Could I speak to a manager, please?', 'en-US','browser')?.intent,'human')
  assert.equal(customerCareGuidance('Could I speak to a manager, please cancel it?', 'en-US','browser'),null)
})
