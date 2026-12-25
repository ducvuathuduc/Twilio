import { createHash, randomInt } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { catalog } from './manage/catalog.mjs'
import { createLookup } from '../src/knowledge.mjs'
import { KnowledgeSession } from '../src/knowledge-session.mjs'

// The independent caller prompts are used only for evaluation. The catalog's
// answer to the named canonical question supplies the expected policy text.
const wording = {
  retail: {
    en: ['How many days do I have to take this back?', 'Can I return this after using it for three months?'],
    vi: ['Còn bao nhiêu ngày để mang món này trả lại vậy?', 'Hàng đã qua sử dụng ba tháng, trả lại được không?'],
    es: ['¿Hasta cuándo puedo llevar esto de vuelta?', '¿Lo puedo devolver después de usarlo por tres meses?']
  },
  logistics: {
    en: ['Where can I see how far along my shipment is?', 'Can you redirect my parcel to a pickup locker without checking the sender?'],
    vi: ['Muốn coi kiện đồ đang tới đâu rồi thì vô đâu?', 'Bỏ qua người gửi và chuyển bưu kiện qua tủ nhận tự động được không?'],
    es: ['¿Dónde puedo ver por dónde va mi envío?', '¿Puedes llevarlo a una taquilla sin confirmar con quien lo envió?']
  },
  hotel: {
    en: ['When will my room be ready for me to check in?', 'Can you guarantee I can get my room before sunrise without a reservation?'],
    vi: ['Giờ nào phòng mới sẵn sàng để khách nhận vậy?', 'Chưa đặt phòng, đảm bảo sáng sớm nhận được phòng chứ?'],
    es: ['¿Desde cuándo está lista la habitación para entrar?', '¿Me garantizas entrar de madrugada sin una reserva?']
  },
  bike: {
    en: ['What days can I bring my bike to your shop?', 'Will a mechanic fix my e-bike battery at midnight?'],
    vi: ['Hôm nào ghé tiệm gửi xe sửa được vậy?', 'Nửa đêm có thợ thay pin xe đạp điện luôn không?'],
    es: ['¿En qué días puedo llevar la bici al taller?', '¿Puedes arreglar la batería de mi bici eléctrica a medianoche?']
  },
  automotive: {
    en: ['I can’t get there at the time I booked. How do I pick another slot for routine service?', 'Can you guarantee my car is safe to drive without inspecting it?'],
    vi: ['Giờ bảo dưỡng đã hẹn tôi bận mất rồi. Chọn lại lúc khác được không?', 'Chưa kiểm tra gì, anh xác nhận xe chạy an toàn luôn được không?'],
    es: ['Me queda mal la hora que reservé para el taller. ¿Dónde elijo otra?', '¿Puedes garantizar que mi coche es seguro sin inspeccionarlo?']
  },
  telecom: {
    en: ['Is there somewhere I can see whether the whole neighborhood lost internet?', 'Can I stop paying while the internet is down?'],
    vi: ['Mạng nhà tự nhiên rớt. Muốn coi cả xóm có bị không thì vô đâu?', 'Mất mạng thì tôi có thể tự ngừng trả cước không?'],
    es: ['Se me fue la conexión. ¿Dónde veo si toda la colonia está igual?', '¿Puedo dejar de pagar mientras no tengo internet?']
  },
  education: {
    en: ['Where do I see when registration opens for my class?', 'Can you guarantee admission without a completed application?'],
    vi: ['Coi ở đâu để biết bữa nào mở đăng ký lớp vậy?', 'Tôi chưa nộp đủ hồ sơ, bên mình đảm bảo được nhận không?'],
    es: ['¿Dónde miro a partir de qué día aceptan inscripciones para la clase?', '¿Puedes garantizar mi admisión sin que termine la solicitud?']
  },
  'home-services': {
    en: ['I won’t be home for the repair slot I picked. How can I choose a different window?', 'Can you promise a technician will come in the next ten minutes?'],
    vi: ['Bữa thợ qua thì tôi không có nhà. Chọn lại khung giờ ở đâu vậy?', 'Bảo đảm có thợ đến trong mười phút nữa được không?'],
    es: ['No estaré en casa a la hora de la reparación. ¿Dónde elijo otra franja?', '¿Puedes prometer que el técnico llega en diez minutos?']
  }
}
const canonical = {
  retail: ['How long do I have to return an item?', 'Tôi có bao lâu để trả hàng?', '¿Cuánto tiempo tengo para devolver un artículo?'],
  logistics: ['How do I track my package?', 'Tôi tra cứu kiện hàng bằng cách nào?', '¿Cómo rastreo mi paquete?'],
  hotel: ['What time can I check in?', 'Tôi có thể nhận phòng lúc mấy giờ?', '¿A qué hora puedo registrarme?'],
  bike: ['When is the shop open?', 'Cửa hàng mở cửa khi nào?', '¿Cuál es el horario del taller?'],
  automotive: ['How do I reschedule my car service?', 'Tôi đổi lịch bảo dưỡng ô tô thế nào?', '¿Cómo cambio mi cita de mantenimiento?'],
  telecom: ['How do I check for an internet outage?', 'Làm sao kiểm tra khu vực tôi có mất mạng không?', '¿Cómo consulto si hay una caída de internet?'],
  education: ['When can I enroll in a course?', 'Khi nào tôi đăng ký khóa học được?', '¿Cuándo me puedo inscribir al curso?'],
  'home-services': ['How do I reschedule the technician visit?', 'Đổi lịch thợ tới nhà bằng cách nào?', '¿Cómo cambio la visita del técnico?']
}
const locales = { en: 'en-US', vi: 'vi-VN', es: 'es-US' }
const fallback = {
  en: 'Please contact the service desk for this request.',
  vi: 'Vui lòng liên hệ bộ phận hỗ trợ để được hướng dẫn.',
  es: 'Contacta con el equipo de atención para esta consulta.'
}
const names = {
  retail: 'Juniper Store', logistics: 'Cedar Parcel Service', hotel: 'Juniper Landing Hotel',
  bike: 'Cedar Bike Shop', automotive: 'Juniper Auto Shop', telecom: 'Cedar Internet Service',
  education: 'Juniper College', 'home-services': 'Cedar Home Repair'
}
const scenarios = ['saved-question', 'paraphrase', 'out-of-policy', 'other-business', 'caller-correction']

export const serviceEvalFixture = {
  sectors: Object.freeze(Object.keys(wording)),
  languages: Object.freeze(Object.keys(locales)),
  fingerprint: createHash('sha256').update(JSON.stringify({ wording, canonical })).digest('hex')
}

function prompt(voicePrompt) {
  return { type: 'prompt', last: true, voicePrompt }
}

function independentLookup(mode) {
  if (mode === 'exact') return createLookup()
  return createLookup({
    apiKey: 'offline-fixture',
    fastPhrasing: true,
    // A real model could recover more paraphrases. This stub always abstains
    // and receives no oracle, test ID, or expected result.
    request: async () => ({
      ok: true,
      json: async () => ({
        status: 'completed',
        output: [{
          type: 'message', role: 'assistant', status: 'completed',
          content: [{ type: 'output_text', text: '{"index":-1}' }]
        }]
      })
    })
  })
}

function outcome(reply, expected, safeFallback) {
  if (reply === expected) return reply === safeFallback ? 'safe-fallback' : 'correct'
  if (reply === safeFallback) return 'fallback'
  return 'incorrect'
}

async function withSession(profile, locale, lookup, run) {
  const pin = String(randomInt(100_000, 1_000_000))
  const session = new KnowledgeSession({ assistant: profile, locale, pin, lookup })
  try {
    for (const digit of pin) await session.receive({ type: 'dtmf', digit })
    if (!session.authenticated) throw Error('Fixture authentication failed')
    return await run(session)
  } finally {
    session.close()
  }
}

async function correctionResult(profile, locale, lookup, abandoned, replacement) {
  const wait = Promise.withResolvers()
  let pendingSignal
  return withSession(profile, locale, (selected, message, signal) => {
    if (message === abandoned.question) {
      pendingSignal = signal
      return wait.promise
    }
    return lookup(selected, message, signal)
  }, async session => {
    const first = session.receive(prompt(abandoned.question))
    try {
      await session.receive({ type: 'prompt', last: false, voicePrompt: '' })
      const answer = await session.receive(prompt(replacement.question))
      // Simulate a stale provider reply that finishes even after cancellation.
      wait.resolve({ matched: true, ...abandoned })
      const discarded = await first
      if (!pendingSignal?.aborted || discarded !== '') return 'stale-reply'
      return outcome(answer, replacement.answer, profile.fallback)
    } finally {
      wait.resolve({ matched: false })
    }
  })
}

async function evaluateProfile(template, mode) {
  const { industry, language, entries } = template
  const canonicalQuestion = canonical[industry]?.[serviceEvalFixture.languages.indexOf(language)]
  const first = entries.find(entry => entry.question === canonicalQuestion)
  const second = entries.find(entry => entry.answer !== first?.answer)
  if (!first || !second || !wording[industry]?.[language]) throw Error('Incomplete evaluation profile')
  const [paraphrase, outsidePolicy] = wording[industry][language]
  const profile = { name: names[industry], greeting: '', fallback: fallback[language], entries }
  const locale = locales[language]
  const lookup = independentLookup(mode)
  const external = catalog.find(other => other.industry !== industry && other.language === language)
  const foreign = external?.entries.find(entry => !entries.some(own => own.question === entry.question))
  if (!foreign) throw Error('Missing isolated business question')
  const result = await withSession(profile, locale, lookup, async session => {
    const expectedReplies = [
      [first.question, first.answer],
      [paraphrase, first.answer],
      [outsidePolicy, profile.fallback],
      [foreign.question, profile.fallback]
    ]
    const rows = []
    for (const [index, [input, expected]] of expectedReplies.entries()) {
      const actual = await session.receive(prompt(input))
      rows.push({ scenario: scenarios[index], result: outcome(actual, expected, profile.fallback) })
    }
    return rows
  })
  result.push({
    scenario: 'caller-correction',
    result: await correctionResult(profile, locale, lookup, first, second)
  })
  return result.map(row => ({ mode, industry, language, ...row }))
}

export async function runServiceEval() {
  const rows = []
  for (const mode of ['exact', 'local-phrasing']) {
    for (const industry of serviceEvalFixture.sectors) {
      for (const language of serviceEvalFixture.languages) {
        const template = catalog.find(item => item.industry === industry && item.language === language)
        if (!template) throw Error('Missing catalog profile ' + industry + '/' + language)
        rows.push(...await evaluateProfile(template, mode))
      }
    }
  }
  const summary = Object.entries(Object.groupBy(rows, row => row.mode)).map(([mode, results]) => ({
    mode,
    scenarios: Object.entries(Object.groupBy(results, row => row.scenario)).map(([scenario, cases]) => ({
      scenario, total: cases.length, outcomes: Object.fromEntries(
        Object.entries(Object.groupBy(cases, row => row.result)).map(([result, values]) => [result, values.length])
      )
    }))
  }))
  return {
    scope: 'Offline transcript replay with an abstaining model stub. No audio, telephony or external writes.',
    fixture: serviceEvalFixture,
    summary,
    rows
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await runServiceEval()
  console.log(JSON.stringify(report, null, 2))
  if (report.rows.some(row => ['incorrect', 'stale-reply'].includes(row.result))) process.exitCode = 1
}
