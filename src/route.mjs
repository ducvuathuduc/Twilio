import { interpret, safeUtterance } from './intent.mjs'

// Keep the original Phase II interpreter fixed for differential evaluation.
// Normalize slot vocabulary without turning quoted or conditional speech into instructions.
const extra = /\b(?:additional|more|extra|another|trucks|quantity|volume|loads|price|cost|payment|address|location|mix(?:ture)?|strength|grade|yardage|dispatch another|mezcla|direccion|precio|volumen|cantidad|camiones|mas concreto|carga adicional|mac be tong|dia chi|so luong|khoi luong|don gia|tien|phu phi|them|bo sung)\b/
const additionalVerb = /\b(?:and|plus|y|va|voi|also|then)\s+(?:please )?(?:book|send|order|deliver|increase|reduce|change (?:the|our|my)|cancel|anadir|agreg\w*|envie|suma\w*|mand\w*|tang|giam|doi luon|dat them)\b/
const vocabulary = [
  [/\b(?:fourteen hundred|catorce horas)\b/g,'14'],
  [/\b(?:thirteen hundred|trece horas)\b/g,'13'],
  [/\b(?:twelve hundred|doce del dia)\b/g,'noon'],
  [/\b(?:a la una de esta tarde|una de esta tarde)\b/g,'one pm'],
  [/\b(?:a las dos de esta tarde|dos de esta tarde)\b/g,'two pm'],
  [/\b(?:shifted|pushed|bumped|rescheduled|scheduled|mueve|ponga|pase(?:lo|la)|pon|recorrer|quede|sap lai|chinh lich|xep lich)\b/g,'move'],
  [/\b(?:give|get|need|want)(?= .*\b(?:pour|truck|placement|slot|concrete|order|delivery|crew)\b)/g,'move'],
  [/\b(?:other job|other obra|other delivery|ben con lai|cong trinh kia|obra restante)\b/g,'other site'],
  [/\b(?:corrijo|queria decir|y em la|y minh la|a nham|make it)\b/g,'actually'],
  [/\b(?:sang|luc|den|vao|qua) trua\b/g,'to noon'],
  [/\b(?:cu )?de (west|east) vay\b/g,'keep $1'],
  [/\b(?:no (?:toque|me cambie|hace falta)|deja eso|giu nhu cu|thoi khoan)\b/g,'never mind'],
]

export function route(text,context={}) {
  if (!safeUtterance(text)) return {type:'clarify'}
  let words=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
    .replaceAll('đ','d').replace(/[’]/g,"'").replace(/\s+/g,' ').trim()
  // Ready-mix is the name of the domain. Separate that from changing the mix.
  if (extra.test(words.replace(/ready[ -]mix/g,'')) || additionalVerb.test(words)) return {type:'clarify'}
  if (/\b(?:dispatcher|agent please|encargado|despachador|persona real|noi may|gap nguoi|dieu do vien|nhan vien)\b/.test(words)) return {type:'escalate'}
  if (/\b(?:go through|receipt|saved|guardo|recibo|estado|bien nhan|da luu|trang thai)\b/.test(words)) return {type:'status'}
  if (/^(?:mm[ -]?hmm?|uh[ -]?huh|aja|vale|u|vang|da|okay)(?:[, ]+(?:i hear you|le escucho|em (?:dang )?nghe (?:day|roi)))?[.! ]*$/.test(words)) return {type:'noop'}
  for (const [pattern,replacement] of vocabulary) words=words.replace(pattern,replacement)
  return interpret(words,context)
}
