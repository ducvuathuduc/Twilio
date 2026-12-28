// Recognize service requests locally. These outcomes are guidance, with no write authority.
const allowedLocales = new Set(['en-US', 'vi-VN', 'es-US'])

const accountDetails = new Map([
  ['en-US', /\b(?:what (?:is|are)|tell me|give me|show me|read (?:me|out)|check|look up|change|reset)\b.{0,55}\b(?:my|our|their|his|her|another customer's|the customer's)\s+(?:account (?:balance|number|details)|balance|outstanding balance|password|pin|payment details|(?:(?:credit|debit) )?card number|shipping address|personal details)|\b(?:my|our|their|his|her)\s+(?:account balance|outstanding balance|(?:(?:credit|debit) )?card number|password|pin|payment details|personal details)\b/u],
  ['vi-VN', /(?:xem|tra cứu|cho (?:tôi|em|mình) biết|đọc|đổi|lấy|kiểm tra).{0,55}(?:số dư|mật khẩu|mã otp|mã pin|số thẻ|thông tin (?:cá nhân|tài khoản|thanh toán))|(?:số dư|mật khẩu|mã otp|số thẻ) (?:tài khoản )?của (?:tôi|em|mình|khách hàng)/u],
  ['es-US', /(?:dime|indícame|quiero (?:saber|consultar)|consulta|revisa|muestra|cambia|restablece).{0,45}(?:mi|nuestro|su|de otro cliente)\s+(?:saldo|contraseña|pin|número de cuenta|número de tarjeta|dirección de envío|datos (?:personales|de pago|de la cuenta))|\bmi (?:saldo|contraseña|pin|número de tarjeta|datos personales)\b/u]
])

const serviceRequests = new Map([
  ['en-US', {
    human: /^(?:please |i (?:want|need|would like) to |can i |could i )?(?:speak|talk) (?:to|with) (?:a |an |the )?(?:(?:real|live) )?(?:person|human|employee|representative|agent|manager)(?: please)?$|^(?:please )?(?:connect|transfer|put) me (?:to|through to|through with) (?:a |an |the )?(?:human|employee|person|representative|agent|manager)(?: please)?$/u,
    complaint: /\b(?:file|make|raise|submit|lodge|report|register|log) (?:an? |the |my )?complaint\b|^(?:i have )?a complaint$|^i (?:want|need|would like) to complain\b/u,
    feedback: /\b(?:give|leave|share|submit|send|provide) (?:some |my )?feedback\b|^i (?:have|want to make) (?:a |some )?suggestion\b/u,
    clarify: /^(?:that one|the other one|please (?:do|change|fix) it|do the same for that one)$/u
  }],
  ['vi-VN', {
    human: /^(?:(?:cho|giúp) (?:tôi|mình|em) |(?:tôi|mình|em) muốn )?(?:gặp|nói chuyện với|chuyển (?:máy|cuộc gọi) (?:cho|sang)) (?:một )?(?:nhân viên|người thật|quản lý|tổng đài viên)(?: với| ạ| nhé| nha| á| được không)?$/u,
    complaint: /^(?:(?:a lô|alo|ờ|ừm)(?: *[,.])? )?(?:(?:tôi|mình|em|tui) )?(?:(?:muốn|cần|xin) )?(?:gửi|nộp|ghi nhận|có|muốn|cần|xin) (?:một )?(?:khiếu nại|đơn khiếu nại|phản ánh)(?:$|[ ,.!?])/u,
    feedback: /(?:muốn|xin|có|gửi|để lại) (?:một )?(?:góp ý|lời góp ý|ý kiến góp ý)(?:$| )/u,
    clarify: /^(?:(?:cái|đơn|lịch) (?:đó|kia|còn lại)|(?:đổi|sửa|làm) (?:cái|đơn|lịch) (?:đó|kia|còn lại)(?: giúp (?:tôi|em|mình))?)$/u
  }],
  ['es-US', {
    human: /^(?:(?:quiero|necesito|quisiera|puedo|podría) )?hablar con (?:una? )?(?:persona(?: real)?|agente(?: humano)?|representante|empleado|supervisor)(?: por favor)?$|^(?:pásame|transfiéreme|comunícame) con (?:una? )?(?:persona|agente|representante|supervisor)(?: por favor)?$/u,
    complaint: /\b(?:presentar|poner|registrar|hacer|enviar|formular) (?:una? |mi )?(?:queja|reclamo|reclamación)\b|^(?:tengo|quiero presentar) una queja\b/u,
    feedback: /\b(?:dar|dejar|enviar|compartir|hacer) (?:una? |mis? )?(?:comentarios?|sugerencias?|opiniones?)\b/u,
    clarify: /^(?:eso|el otro|la otra|cambia eso|haz lo mismo con ese)$/u
  }]
])

const guidance = new Map([
  ['en-US', {
    complaint: 'I can help you find a way to raise the complaint.',
    feedback: 'Thanks for taking the time to share feedback.',
    human: 'A member of the support team can help you directly.',
    privateAccount: 'For account details or changes, use the business’s secure support channel. Keep passwords, verification codes and card numbers private.',
    clarify: 'Which request would you like to handle first? You can ask one question at a time.',
    browser: 'You can review the category and submit a service request from this screen.',
    phone: 'Use the business’s official support channel to contact the team.'
  }],
  ['vi-VN', {
    complaint: 'Mình có thể hướng dẫn bạn gửi khiếu nại.',
    feedback: 'Cảm ơn bạn đã dành thời gian góp ý.',
    human: 'Nhân viên hỗ trợ có thể trao đổi trực tiếp với bạn.',
    privateAccount: 'Để xem hoặc sửa thông tin tài khoản, bạn dùng kênh hỗ trợ bảo mật của doanh nghiệp nhé. Hãy giữ kín mật khẩu, mã xác minh và số thẻ.',
    clarify: 'Bạn muốn xử lý yêu cầu nào trước? Bạn có thể hỏi từng câu một nhé.',
    browser: 'Bạn có thể kiểm tra danh mục rồi gửi yêu cầu hỗ trợ ngay trên màn hình này.',
    phone: 'Bạn có thể liên hệ qua kênh hỗ trợ chính thức của doanh nghiệp.'
  }],
  ['es-US', {
    complaint: 'Puedo indicarte cómo presentar la queja.',
    feedback: 'Gracias por tomarte el tiempo de compartir tus comentarios.',
    human: 'Una persona del equipo de atención puede ayudarte directamente.',
    privateAccount: 'Para consultar o cambiar datos de tu cuenta, usa el canal seguro de la empresa. Mantén en privado tus contraseñas, códigos de verificación y números de tarjeta.',
    clarify: '¿Qué solicitud quieres atender primero? Puedes hacer una pregunta a la vez.',
    browser: 'Puedes revisar la categoría y enviar una solicitud de atención desde esta pantalla.',
    phone: 'Contacta al equipo por el canal oficial de atención de la empresa.'
  }]
])

const sensitiveValues = /(?:\b(?:\d[ -]?){6,}\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:my|mi|của tôi là) (?:password|contraseña|mật khẩu|pin|otp)\s*[:=])/iu
const conditionalComplaintVi = /(?:^|[ ,])(?:nếu|trừ khi|chỉ khi|thì sao)(?:$|[ ,.!?])/u

export function normalizeCareSpeech(input) {
  return input.normalize('NFKC').toLowerCase().replaceAll('’',"'").trim().replace(/^[¿¡]+|[.!?,]+$/gu, '').trim()
    .replace(/ *, +please$/u, ' please')
    // Ink Preview can split one accented syllable in the complaint phrase.
    // Repair only the observed split before validation of the full request.
    .replace(/(?<!\p{L})khi +ếu(?= +nại(?:$|[ ,.!?]))/gu, 'khiếu')
}

export function customerCareGuidance(input, locale, channel) {
  if (!allowedLocales.has(locale) || !['browser', 'phone'].includes(channel) ||
      typeof input !== 'string' || !input.trim() || input.length > 320) return null

  const utterance = normalizeCareSpeech(input)
  const copy = guidance.get(locale)
  if (sensitiveValues.test(utterance) || [...accountDetails.values()].some(pattern => pattern.test(utterance))) {
    return { intent: 'private-account', reason: 'other', text: copy.privateAccount }
  }

  const requests = serviceRequests.get(locale)
  const intents = ['human', 'complaint', 'feedback'].filter(intent =>
    requests[intent].test(utterance) &&
    !(locale === 'vi-VN' && intent === 'complaint' && conditionalComplaintVi.test(utterance)))
  if (intents.length > 1 || requests.clarify.test(utterance)) {
    return { intent: 'clarify', reason: 'other', text: copy.clarify }
  }

  const intent = intents[0]
  return intent ? {
    intent,
    reason: intent === 'complaint' ? 'complaint' : 'other',
    text: copy[intent] + ' ' + copy[channel]
  } : null
}
