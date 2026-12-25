// Match closed, historical lookups only. An unparsed reference must never
// fall through to "latest". Recovery holds still require authenticated DTMF.
const numbers = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const exact = /^(?:(?:can you |could you )?(?:please )?(?:check|find|read|look up|repeat|pull up|give me) )?(?:the |my )?(?:receipt for )?(?:receipt|reference|ref)(?: number)?\s*#?\s*([a-z]+|[1-9]\d{0,2})(?:,? please)?[?.!]*$/
const specific = /\b(?:references?|ref|referencia|tham chiếu)\b|\b(?:receipt|recibo|biên nhận)\s*(?:[#:0-9]|\b(?:for|number|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[a-z]+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|uno|dos|tres|một|hai|ba)\b)/iu

export function spokenReference(text, locale) {
  if (typeof text !== 'string' || !specific.test(text)) return undefined
  if (locale !== 'en-US' || text.length > 120) return null
  const value = text.trim().toLowerCase().replace(/ +/g, ' ').match(exact)?.[1]
  if (!value) return null
  const revision = Number(value) || numbers.indexOf(value) + 1
  return revision > 0 ? revision : null
}
