import { interpret, safeUtterance } from './intent.mjs'

// Keep the original Phase II interpreter fixed for differential evaluation.
// Normalize slot vocabulary without turning quoted or conditional speech into instructions.
const extra = /\b(?:additional|more|extra|another|trucks|quantity|volume|loads|price|cost|payment|address|location|mix(?:ture)?|strength|grade|yardage|dispatch another|mezcla|direccion|precio|volumen|cantidad|camiones|mas concreto|carga adicional|mac be tong|dia chi|so luong|khoi luong|don gia|tien|phu phi|them|bo sung)\b/
const additionalVerb = /\b(?:and|plus|y|va|voi|also|then|roi)\s+(?:please )?(?:book|send|order|deliver|increase|reduce|change (?:the|our|my)|cancel|bill|charge|split|anad\w*|agreg\w*|envie|suma\w*|mand\w*|sustitu\w*|cobr\w*|tang|giam|doi luon|dat them|nho|bao|gui|giao|bot)\b/
const retainedOrder = /\b(?:keep|leave|deje|mantenga|giu|de) (?:the |nguyen )?(?:west|east)(?: (?:unchanged|alone|as is|igual|como esta|(?:y )?nhu cu|vay))?(?:[, ]+)(?:and|y|va)\s+/g
const joinedChange = /(?:\b(?:and|then|y|va|roi)\s+|;\s*)(?:please )?(?:move|shift|reschedule|change|put|mueva|cambie|pase|pong\w*|reprogram\w*|doi|doi lich|chuyen)\b/
const vocabulary = [
  [/\b(?:fourteen hundred|catorce horas)\b/g,'14'],
  [/\b(?:thirteen hundred|trece horas)\b/g,'13'],
  [/\b(?:twelve hundred|doce del dia)\b/g,'noon'],
  [/\b(?:la )?una (?:de esta tarde|de hoy (?:en|por) la tarde)\b/g,'one pm'],
  [/\b(?:las )?dos (?:de esta tarde|de hoy (?:en|por) la tarde)\b/g,'two pm'],
  [/\b(?:pasa|ponla|ponlo|cambiame|mueveme|cambiala|cambialo)\b/g,'move'],
  [/\b(?:la entrega de |el pedido de )?(west|east) se queda (?:como esta|igual)\b/g,'keep $1 unchanged'],
  [/\b(?:lich|don|xe) (west|east) (?:cu )?de (?:y )?nhu cu\b/g,'keep $1 unchanged'],
  [/\b(?:shifted|pushed|bumped|rescheduled|scheduled|mueve|pong(?:a|ame|alo|ala)|paseme|pase(?:lo|la)|pon|recorr(?:er|a)|quede|sap lai|chinh lich|xep lich)\b/g,'move'],
  [/\bme (?:la|lo) pasa\b/g,'move'],
  [/\b(?:give|get|need|want)(?= .*\b(?:pour|truck|placement|slot|concrete|order|delivery|crew)\b)/g,'move'],
  [/\b(?:other job|other obra|other delivery|ben con lai|cong trinh kia|(?:cong trinh|ben) doi dien|obra restante)\b/g,'other site'],
  [/\b(?:corrijo|queria decir|y em la|y minh la|dinh chinh|a nham|make it)\b/g,'actually'],
  [/\b(?:(?:muoi hai|12)(?: gio|h)? )?trua\b/g,'noon'],
  [/\b(?:cu )?de (west|east) (?:vay|(?:y )?nhu cu)\b/g,'keep $1 unchanged'],
  [/\b(?:no (?:toque|me cambie|hace falta)|deja eso|giu nhu cu|thoi khoan)\b/g,'never mind'],
]

export function routingWords(text) {
  // Preserve distinctions which ordinary accent folding would lose. In
  // particular, mốt is a future day and một is the number one.
  return text.normalize('NFC').replace(/(?<!\p{L})đúng(?!\p{L})/giu,'exactly')
    .replace(/(?<!\p{L})mốt(?!\p{L})/giu,'tomorrow')
    .replace(/\b(east|west)\s+sí\s+(?=pon(?:la|lo)|muev[ea]|pasa|cambi[ae])/giu,'$1 ')
    .toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
    .replaceAll('đ','d').replaceAll('’',"'").replace(/\s+/g,' ').trim()
}

export function additionalScope(words) {
  // Ready-mix names the domain. Separate that from changing the mix.
  return extra.test(words.replace(/ready[ -]mix/g,'')) || additionalVerb.test(words)
    || joinedChange.test(words.replace(retainedOrder,' '))
}

export function route(text,context={}) {
  if (!safeUtterance(text)) return {type:'clarify'}
  let words=routingWords(text)
  if (additionalScope(words)) return {type:'clarify'}
  if (/\b(?:dispatcher|agent please|encargado|despachador|persona real|noi may|gap nguoi|dieu do vien|nhan vien)\b/.test(words)
    || /^(?:(?:can|could|may) i |i (?:need|want) to )?(?:please )?(?:speak|talk) (?:to|with) (?:a |an )?(?:real |live )?(?:person|human(?: being)?|agent)(?: please)?[.?!]*$/.test(words)) return {type:'escalate'}
  if (/\b(?:go through|receipt|saved|guardo|recibo|estado|bien nhan|da luu|trang thai)\b/.test(words)) return {type:'status'}
  if (/^(?:mm[ -]?hmm?|uh[ -]?huh|aja|vale|u|vang|da|okay)(?:[, ]+(?:i hear you|le escucho|(?:em|toi) (?:dang )?nghe (?:day|roi)))?[.! ]*$/.test(words)) return {type:'noop'}
  // A second, unqualified clock after a repair must never inherit the earlier slot.
  if (/\b(?:a nham|dinh chinh|y (?:em|minh) la)\b.*\b(?:mot|hai|1|2) gio(?! (?:chieu|sang))\b/.test(words)) return {type:'clarify'}
  for (const [pattern,replacement] of vocabulary) words=words.replace(pattern,replacement)
  return interpret(words,context)
}
