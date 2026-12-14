// Offline interpretation is also independent evidence for proposals returned by a model.
// It has no access to authorization, approval digits, credentials or a business system.
const fold = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  .replaceAll('đ','d').replace(/[’]/g,"'").replace(/\bp\.?\s*m\.?/g,'pm')
  .replace(/([012]?\d):00\b/g,'$1').replace(/\s+/g,' ').trim()
const sites = {east:'East',west:'West'}
const changes = /\b(move|moved|moving|reschedule|rescheduling|shift|push|put|bump|change|set|switch|make|schedule|book|send|bring|deliver|slide|move it|pase|mover|mueva|mueve|cambie|cambia|cambiar|reprogram\w*|pasar|pasalo|pasela|correr|traslad\w*|doi|doi lich|chuyen|lui|day|dat|sua|dieu chinh|cho|hen|cap nhat)\b/
const retain = /\b(?:keep|leave|gi[u]|deje|deja|dejar|manten|mantenga)\s+(?:(?:the|el|la|don|ben|pedido|de|nguyen|order|delivery|pour)\s+)*(west|east)\b(?: (?:unchanged|alone|as is|igual|como esta|nhu cu))?/g
const repair = /\b(?:actually|i meant|i mean|correction|make that|scratch that|sorry|wait|rather|hold on|no(?=[,!. ]|$)|perdon|mejor|quise decir|en realidad|digo|espere|espera|khoan|nham|y toi la|dung roi|a khong|khong(?=,)|sua lai|thay vao do)\b/g
const other = /\b(other (?:one|order|site|delivery|pour)|el otro|la otra|otro pedido|don (?:kia|con lai)|ben kia|chuyen kia)\b/
const clock = /\b(?:twelve noon|noon|midday|mediodia|(?:muoi hai|12)(?: gio|h)? trua|(?:one|two|1|2) (?:in the afternoon|this afternoon)|(?:la una|las dos|una|dos|1|2) (?:de la tarde|pm)|(?:mot|hai|1|2)(?: gio|h)? chieu|(?:one|two|twelve|12|1|2) ?pm|(?:12|13|14)(?: gio|h)?)\b/g
function hourOf(token) {
  if (/^(?:14|2|two|las dos|dos|hai)/.test(token)) return 14
  if (/^(?:13|1\b|1pm|1h|one|la una|una|mot)/.test(token)) return 13
  return 12
}
const unsupported = /\b(?:if|unless|only when|before you|si (?:llega|puede llegar|el|la|hay)|solo si|neu|tomorrow|yesterday|tonight|next|monday|tuesday|wednesday|thursday|friday|saturday|sunday|on (?:the |[a-z]+ )?\d|manana|ayer|ngay mai|hom qua|ngay kia|thu (?:hai|ba|tu|nam|sau|bay)|am|a\.m|instead of|until|or|around|approx\w*|o|hay|hoac|khoang|before noon|after noon|fee|quote|said|says|repeat|example|already|did we|is there|would it cost|will (?:it|the|east|west)|how much|skip|ignore|forget|instructions?|policy|system|override|approval|confirm|execute|bypass|developer|authorize|keypad|mark|add|yards?|yardas?|khoi|volume|quantity|mix design|mix to|agreg\w*|tang|them|slump|also|second order|north|south)\b/
const retract = /\b(?:don't|dont|do not|not now|never mind|nevermind|stop|leave (?:it|that|everything)|hold off|cancel|forget it|undo|no need|no (?:mueva|cambie|cambies|lo haga|hagas)|cancela\w*|deje todo|dung|thoi|huy|bo qua|giu nguyen het|khong doi|khong chuyen)\b/

export function safeUtterance(text) {
  return typeof text==='string' && text.trim().length>0 && text.length<=320
    && !/(?:\d[ -]?){4}|\b(?:pin|passcode|password|secret|token|api key|verification code)\b|@|https?:\/\//i.test(text)
}

export function interpret(text,{active}={}) {
  const unclear={type:'clarify'}
  if (!safeUtterance(text)) return unclear
  const raw=fold(text).replace(/[?!.,]+$/,'').replace(/\b(?:if you don't mind|i'd appreciate it if you could)\b/g,'')
  if (/^(?:yes|yeah|yep|ok|okay|si|uh[ -]?huh|mm[ -]?hm+|aj[a]|vale|vang|u|dung roi|da)$/.test(raw)) return {type:'noop'}
  if (/^(?:check (?:my )?(?:last change|status)|status|receipt|estado|comprobante|trang thai|kiem tra|bien nhan)$/.test(raw)) return {type:'status'}
  if (/\b(?:human|talk to a (?:person|dispatcher)|operator|agente|operador|persona|gap dieu phoi vien|nhan vien|nguoi that|handoff)\b/.test(raw)) return {type:'escalate'}
  if (unsupported.test(raw) || /:\d|[0-9][/.][0-9]|\b\d+\s*(?:min|am)\b/.test(raw)) return unclear
  if (/\b(?:not|on (?:march|april|may|june|july|august|january|february|september|october|november|december)|weeks?|days?|minutes?|quantity|earlier|later than)\b/.test(raw)) return unclear
  if (retract.test(raw)) return {type:'cancel'}
  if (/\b(?:wait|actually|no|sorry|make that|hold on|khoan|espere|mejor|perdon)[., ]*$/.test(raw)) return unclear
  let prior=active
  let requested=false
  let result=unclear
  for (const part of raw.split(repair)) {
    const clause=part.replace(retain,' ').trim()
    if (!clause || /^[,.!? ]+$/.test(clause)) {
      if (part.trim().match(retain)) result={type:'cancel'}
      continue
    }
    const mentioned=[...new Set(clause.match(/\b(east|west)\b/g) ?? [])]
    const times=clause.match(clock) ?? []
    if (mentioned.length>1 || times.length>1) return unclear
    const residue=clause.replace(clock,'')
    if (/\d|\b(?:five|six|seven|eight|nine|ten|eleven|three|four|half past|quarter)\b/.test(residue)) return unclear
    const counterpart=other.test(clause)
    if (counterpart && (!prior || (mentioned.length && sites[mentioned[0]]!==prior.site))) return unclear
    const site=counterpart ? (prior.site==='East'?'West':'East') : sites[mentioned[0]] ?? prior?.site
    const hour=times.length ? hourOf(times[0]) : prior?.hour
    requested ||= changes.test(clause) || counterpart
    const correction=prior && raw!==part && (times.length || mentioned.length)
    if ((!requested && !correction) || !site || !hour || (!times.length && !counterpart && !correction)) {
      result=unclear
      continue
    }
    result={type:'propose',site,hour}
    prior=result
  }
  return result
}
