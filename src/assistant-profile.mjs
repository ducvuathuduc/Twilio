import {englishVoices} from './voice-catalog.mjs'
const voices = Object.keys(englishVoices)
const credentialValue = /(?<!\p{L})(?:api[_ -]?key|auth[_ -]?token|password|secret|mật khẩu|mã pin|khóa api|mã xác thực|contraseña|clave api|código de seguridad)\s*[:=]\s*\S/iu
const recognizableKey = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bBearer [A-Za-z0-9._~+/=-]{16,}|\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}|\bpat-[a-z0-9]{2,8}-[a-f0-9-]{24,}/i

// Apply to both new profiles and previously saved FAQ answers.
export function containsCredential(value) {
  if (typeof value !== 'string') return false
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu,'')
  return recognizableKey.test(text) || credentialValue.test(text)
}

function failure(code) {
  return Object.assign(new Error(code), { code })
}

function exactKeys(value, fields) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field))
}


function textField(value, limit) {
  if (typeof value !== 'string' || value.length > limit*2) throw failure('invalid_configuration')
  const text = value.trim()
  // Business FAQs store curated answers. Reject recognizable credential forms without collecting caller data.
  if (!text || text.length > limit || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\p{Cf}]/u.test(text) ||
      containsCredential(text)) {
    throw failure('invalid_configuration')
  }
  return text
}

export function configuration(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      !voices.includes(input.voice) || !Array.isArray(input.entries) || input.entries.length < 1 || input.entries.length > 60) {
    throw failure('invalid_configuration')
  }
  return {
    name: textField(input.name, 60),
    voice: input.voice,
    greeting: textField(input.greeting, 240),
    fallback: textField(input.fallback, 240),
    entries: Array.from(input.entries, entry => {
      if (!exactKeys(entry, ['question', 'answer'])) throw failure('invalid_configuration')
      return { question: textField(entry.question, 160), answer: textField(entry.answer, 350) }
    })
  }
}
