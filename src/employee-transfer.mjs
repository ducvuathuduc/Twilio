import { randomBytes } from 'node:crypto'

const numberPattern = /^\+[1-9]\d{7,14}$/
const clientPattern = /^[A-Za-z0-9_]{1,64}$/
export const isEmployeeClient = value => typeof value === 'string' && clientPattern.test(value)
const callSidPattern = /^CA[0-9a-f]{32}$/i
const maxPendingCalls = 12
const confirmationWindowMs = 8_000
const maxCallMs = 180_000
const ringSeconds = 12
// Twilio adds five seconds to Dial timeout. Leave two seconds for processing
// and five seconds to announce an unavailable employee before hanging up.
const dialReserveSeconds = ringSeconds + 5 + 2 + 5
const minTalkSeconds = 2
const hangup = '<Hangup/>'
const response = verb => '<Response>' + verb + '</Response>'
const hangupResponse = response(hangup)
const noTransfer = Object.freeze({ xml: hangupResponse, released: false })
const outcomes = new Set(['completed', 'no-answer', 'busy', 'failed', 'canceled'])

export const employeeTransferPrompts = Object.freeze({
  intro: 'You can press zero to speak with an employee.',
  request: 'To speak with an employee, press one after this message. Press two to stay with me.',
  canceled: 'Transfer canceled. How else can I help?',
  expired: 'That transfer option has expired. Press zero to try again.'
})

const languages = new Map([
  ['en-US', {
    prompts: employeeTransferPrompts,
    busy: 'No one is available right now. Please try again later.',
    'no-answer': 'No one is available to answer. Please call back later.',
    failed: 'No one is available. We could not connect the call.',
    canceled: 'No one is available. The connection ended early.',
    expired: 'No one is available. Please try again later.'
  }],
  ['vi-VN', {
    voice: 'Google.vi-VN-Standard-A',
    prompts: {
      intro: 'Bạn có thể bấm phím không để gặp nhân viên.',
      request: 'Để gặp nhân viên, hãy đợi lời nhắn kết thúc rồi bấm phím một. Bấm phím hai để ở lại.',
      canceled: 'Đã hủy chuyển máy. Bạn cần hỗ trợ gì tiếp theo?',
      expired: 'Yêu cầu đã hết hạn. Bấm phím không để thử lại.'
    },
    busy: 'Nhân viên đang bận. Bạn gọi lại sau nhé.',
    'no-answer': 'Nhân viên chưa bắt máy. Bạn gọi lại sau nhé.',
    failed: 'Chưa kết nối được. Bạn gọi lại sau nhé.',
    canceled: 'Kết nối bị ngắt. Bạn gọi lại sau nhé.',
    expired: 'Yêu cầu đã hết hạn. Bạn gọi lại sau nhé.'
  }],
  ['es-US', {
    voice: 'Google.es-US-Standard-A',
    prompts: {
      intro: 'Pulsa cero para hablar con nuestro equipo.',
      request: 'Para hablar con nuestro equipo, espera a que termine este mensaje y pulsa uno. Pulsa dos para quedarte.',
      canceled: 'Cancelé la transferencia. ¿En qué más puedo ayudarte?',
      expired: 'Terminó el plazo. Pulsa cero para intentarlo otra vez.'
    },
    busy: 'El equipo está ocupado. Llama más tarde.',
    'no-answer': 'Nadie contestó. Llama más tarde.',
    failed: 'No pude conectar la llamada. Llama más tarde.',
    canceled: 'Se interrumpió la llamada. Llama más tarde.',
    expired: 'Terminó el plazo. Llama más tarde.'
  }]
])

export function transferPrompts(locale) {
  return (languages.get(locale) ?? languages.get('en-US')).prompts
}

function sayOutcome(locale, outcome) {
  const pack = languages.get(locale)
  const attributes = pack.voice ? ' language="' + locale + '" voice="' + pack.voice + '"' : ''
  return '<Say' + attributes + '>' + pack[outcome] + '</Say>'
}

// A scoped map is selected using the signed inbound number and the pinned
// assistant version. Existing installations may keep a single staff number.
export function transferRouting(legacyDestination, raw, routes, clients = []) {
  if (raw === undefined) {
    return { destinations: [legacyDestination], clients: [], select: () => ({ destination: legacyDestination }) }
  }
  const invalid = () => Error('Invalid employee transfer routing')
  if (typeof raw !== 'string' || raw.length > 8192) throw invalid()
  let rows
  try { rows = JSON.parse(raw) } catch { throw invalid() }
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 12) throw invalid()
  const byScope = new Map()
  const destinations = new Set()
  const scope = (number, assistant) => JSON.stringify([number, assistant?.id ?? null, assistant?.revision ?? null])
  for (const row of rows) {
    if (!row || Array.isArray(row) || typeof row !== 'object' ||
        Object.keys(row).some(key => !['number', 'assistantId', 'revision', 'destination', 'client', 'locale'].includes(key))) throw invalid()
    const route = routes.get(row.number)
    if (!route?.transfer || !languages.has(row.locale)) throw invalid()
    const client = row.client !== undefined
    if (client ? (row.destination !== undefined || !clients.includes(row.client)) :
      (typeof row.destination !== 'string' || !numberPattern.test(row.destination) || routes.has(row.destination))) throw invalid()
    const assistant = row.assistantId === undefined ?
      undefined : route.targets.find(({assistant}) => assistant.id === row.assistantId)?.assistant
    const dispatch = row.assistantId === undefined && row.revision === undefined && route.mode !== 'assistant'
    if (!dispatch && (!assistant || row.revision !== assistant.revision)) throw invalid()
    const key = scope(row.number, assistant)
    if (byScope.has(key)) throw invalid()
    byScope.set(key, client ? { client: row.client, locale: row.locale } :
      { destination: row.destination, locale: row.locale })
    if (!client) destinations.add(row.destination)
  }
  return { destinations: [...destinations], clients, select: (number, assistant) => byScope.get(scope(number, assistant)) }
}

export function employeeTransferRoute(path) {
  if (typeof path !== 'string') return null
  const match = /^\/voice\?(transfer|result)=([0-9a-f]{32})$/.exec(path)
  return match ? { kind: match[1], nonce: match[2] } : null
}

// The gateway owns Twilio signature and account checks, call authorization,
// caller consent, and the admission lease. This controller holds only the
// configured dial information for the lifetime of one authorized call.
export function createEmployeeTransfer({ origin, allowedNumbers = [], allowedClients = [], now = Date.now }) {
  if (typeof origin !== 'string' || !/^https:\/\/[a-z0-9.-]+$/.test(origin))
    throw Error('Invalid employee transfer origin')
  if (!Array.isArray(allowedNumbers) || allowedNumbers.length > 12 ||
      !allowedNumbers.every(number => typeof number === 'string' && numberPattern.test(number)))
    throw Error('Invalid employee transfer destinations')
  if (!Array.isArray(allowedClients) || allowedClients.length > 12 ||
      !allowedClients.every(isEmployeeClient) || new Set(allowedClients).size !== allowedClients.length)
    throw Error('Invalid employee transfer clients')
  const allowed = new Set(allowedNumbers)
  const registeredClients = new Set(allowedClients)
  const calls = new Map()

  function canOffer({ destination, client, callerId, deadline, locale = 'en-US' }) {
    const remaining = deadline - now()
    const eligible = client === undefined ? allowed.has(destination) :
      destination === undefined && registeredClients.has(client)
    return eligible && typeof callerId === 'string' && numberPattern.test(callerId) &&
      !allowed.has(callerId) && languages.has(locale) && Number.isSafeInteger(deadline) &&
      remaining <= maxCallMs && remaining >= (dialReserveSeconds + minTalkSeconds) * 1000
  }

  function continuation(sid) {
    if (!(allowed.size || registeredClients.size) || typeof sid !== 'string' || !callSidPattern.test(sid)) return hangup
    let call = calls.get(sid)
    if (!call) {
      if (calls.size >= maxPendingCalls) return hangup
      call = { nonce: randomBytes(16).toString('hex'), state: 'stream' }
      calls.set(sid, call)
    }
    return '<Redirect method="POST">' + origin + '/voice?transfer=' + call.nonce + '</Redirect>'
  }

  function confirm({ sid, destination, client, callerId, deadline, locale = 'en-US' }) {
    const call = calls.get(sid)
    if (call?.state !== 'stream' || !canOffer({ destination, client, callerId, deadline, locale })) return false
    Object.assign(call, { destination, client, callerId, deadline, locale, confirmedUntil: now() + confirmationWindowMs, state: 'confirmed' })
    return true
  }

  function retain(sid) {
    const call = calls.get(sid)
    if (call?.state === 'dialing') return now() < call.deadline
    return call?.state === 'confirmed' && now() < Math.min(call.deadline, call.confirmedUntil)
  }

  function redirect(sid, to, nonce) {
    const call = calls.get(sid)
    if (call?.state !== 'confirmed' || call.callerId !== to || !nonce || call.nonce !== nonce) return noTransfer
    const time = now()
    const remaining = Math.floor((call.deadline - time) / 1000)
    const timeLimit = remaining - dialReserveSeconds
    if (time >= call.confirmedUntil || timeLimit < minTalkSeconds) {
      call.state = 'done'
      return { xml: response((remaining >= 5 ? sayOutcome(call.locale, 'expired') : '') + hangup), released: true, outcome: 'expired' }
    }
    // Consume the attempt before building TwiML. A retried POST never redials.
    call.state = 'dialing'
    const action = origin + '/voice?result=' + call.nonce
    const target = call.client ? '<Client><Identity>' + call.client + '</Identity></Client>' :
      '<Number>' + call.destination + '</Number>'
    const dial = '<Dial callerId="' + call.callerId + '" action="' + action + '" method="POST" record="do-not-record"' +
      ' timeout="' + ringSeconds + '" timeLimit="' + timeLimit + '">' + target + '</Dial>'
    return { xml: response(dial), released: false }
  }

  function result(sid, form, nonce) {
    const call = calls.get(sid)
    if (call?.state !== 'dialing' || !nonce || call.nonce !== nonce || call.callerId !== form?.To ||
        !outcomes.has(form.DialCallStatus)) return noTransfer
    call.state = 'done'
    const outcome = form.DialCallStatus === 'completed' && form.DialBridged === 'false' ? 'failed' : form.DialCallStatus
    const say = outcome !== 'completed' && call.deadline - now() >= 5000 ? sayOutcome(call.locale, outcome) : ''
    return { xml: response(say + hangup), released: true, outcome }
  }

  return { canOffer, continuation, confirm, retain, redirect, result, forget: sid => calls.delete(sid) }
}
