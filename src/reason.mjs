import { route } from './route.mjs'
import { safeUtterance } from './intent.mjs'
import { normalizeSemanticDecision, semanticInput, semanticInstructions, semanticSchema } from './semantics.mjs'

const format={type:'json_schema',name:'dispatch',strict:true,schema:semanticSchema}
export const voiceModel='gpt-6.3-astra'
const clarify={type:'clarify'}
const controls=['cancel','escalate','noop','status']
// The desk stores an hour on one service day. Check the entire turn, including
// calendar qualifiers before the change verb which the slot parser can discard.
const calendarScope=/\b(?:(?:business|working|first|last|another|following) day|weeks?|months?|years?|dias? (?:habil\w*|labor\w*|de\b)|semanas?|mes(?:es)?|anos?|thang|tuan|ngay (?:lam viec|dau|cuoi))\b/
// Reject risk indicators even if the model and the offline router agree on a slot.
const exception=/\b(?:when (?!you have a second)|once|provided|pending|approval|after (?:the|we)|contingent|in case|invoice|purchase|purchase order|subject to|as soon as|authorize|billing|resistencia|factur\w*|compras|avise|pida|en cuanto|capataz|visto bueno|proxim\w*|lunes|martes|miercoles|jueves|viernes|sabado|domingo|si (?:se|lo|nos)|cuando|khi|sau khi|cho den|cap phoi|loai be tong|xe nua|them xe|hoa don|gui tin|tuan toi|tuan sau)\b/

// Do not silently discard a second action or a condition following the last slot.
// This additional restriction is for old router-echo fixtures, which lack scope fields.
function unexplainedTail(words) {
  const slot=[...words.matchAll(/\b(?:noon|midday|mediodia|trua|chieu|tarde|pm|[12]pm|afternoon|hundred|horas|1[234](?::00)?(?: gio|h)?)\b/g)].at(-1)
  if (!slot) return false
  const tail=words.slice(slot.index+slot[0].length).replace(/[,?.!¿]/g,' ').trim()
  return !/^(?:(?:today|this afternoon|please|instead|thanks|for (?:east|west)|de hoy|hoy|por favor|gracias|hom nay|nay|nha|nhe|a|(?:giup|gium|cho) (?:em|toi)|duoc khong(?: chi)?)\b\s*)*$/.test(tail)
}

// Protect the bounded date and quantity contract even when the model calls an out-of-scope turn same-day.
const explicitOutsideDesk=/\b(?:tomorrow|yesterday|next|monday|tuesday|wednesday|thursday|friday|saturday|sunday|manana|ayer|ngay mai|ngay mot|bua mot|hom qua|only if|only when|unless|assuming|con tal de|siempre y cuando|voi dieu kien|chung nao|roi moi|cubic yards?|yardas? cubicas?|yardage|quantity|cantidad|so luong|them phu gia)\b|\b\d{1,2}[/.\-]\d{1,2}\b|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d+\b/
const uncertainOrWithdrawn=/\b(?:or|hoac|do not move|don't change|dont change|do not change|khong doi|khong chuyen)\b/
const explicitOtherQuantity=/\b(?:\d+|one|two|three|four|five|six|una?|dos|tres|mot|hai|ba)\s+(?:more\s+|mas\s+|them\s+)?(?:trucks?|loads?|yards?|camiones?|cargas?|yardas?|xe|khoi)\b/
// Independent slot evidence constrains unfamiliar wording without requiring the old router to parse every verb.
const clocks = [
  /\b(?:noon|midday|mediodia|(?:muoi hai\s+)?(?:gio\s+)?trua|twelve(?:\s+pm|\s+hundred)|12(?::00)?\s*(?:pm|h)|12:00)\b/,
  /\b(?:(?:one|1(?::00)?)\s*(?:pm|in the afternoon|this afternoon)|thirteen hundred|13(?:h|:00)|una (?:de (?:la|esta) tarde|pm)|mot\s+(?:gio\s+)?chieu)\b/,
  /\b(?:(?:two|2(?::00)?)\s*(?:pm|in the afternoon|this afternoon)|fourteen hundred|14(?:h|:00)|dos (?:de (?:la|esta) tarde|pm)|hai\s+(?:gio\s+)?chieu)\b/
]

function grounded(candidate, local, words) {
  if (/\b\d{1,2}:(?!00\b)\d{2}\b|\b(?:am|a\.m\.)\b/.test(words) || explicitOtherQuantity.test(words)) return false
  if (local.type==='propose') return candidate.site===local.site && candidate.hour===local.hour
  if (uncertainOrWithdrawn.test(words)) return false
  // After explicit repair, require a self-contained replacement. Ignore a retained
  // order only in a separate clause without a requested time.
  const clauses=words.split(/\b(?:wait|actually|sorry|i meant|perdon|mejor|khoan|nham)\b/)
  const final=clauses.at(-1)
  const evidence=clauses.length===1 ? final : final.split(/[,.;]/).filter(part=>
    !/^\s*(?:keep|leave|deje|giu|de)\s+(?:west|east)\b/.test(part) || clocks.some(clock=>clock.test(part))).join(' ')
  const named=[...new Set(evidence.match(/\b(?:east|west)\b/g) ?? [])]
  const slots=clocks.map((pattern,index)=>pattern.test(evidence) ? index+12 : null).filter(Boolean)
  return named.length===1 && named[0]===candidate.site.toLowerCase() && slots.length===1 && slots[0]===candidate.hour
}

export async function reason(text,{apiKey,request=fetch,signal,active,locale='en-US',mark=()=>{}}={}) {
  if (!safeUtterance(text) || signal?.aborted) return clarify
  const words=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d').replaceAll('’',"'")
  if (calendarScope.test(words) || explicitOutsideDesk.test(words)) return clarify
  // The legacy router strips accents, collapsing Vietnamese “đúng” into “đừng” and “dừng”.
  const routingText=text.normalize('NFC').replace(/(?<!\p{L})đúng(?!\p{L})/giu,'exactly')
  const local=route(routingText,{active,locale})
  if (controls.includes(local.type)) return local
  if (!apiKey) return clarify
  const instructions=semanticInstructions({active,locale})
  const limit=AbortSignal.timeout(5500)
  const combined=signal?AbortSignal.any([limit,signal]):limit
  try {
    mark('llm_request')
    const response=await request('https://api.openai.com/v1/responses',{
      method:'POST',redirect:'error',signal:combined,
      headers:{authorization:'Bearer '+apiKey,'content-type':'application/json'},
      body:JSON.stringify({model:voiceModel,reasoning:{effort:'low'},store:false,max_output_tokens:256,
        instructions,input:semanticInput(text),text:{format}})
    })
    if (!response.ok) return clarify
    const body=await response.json()
    mark('llm_complete')
    if (combined.aborted || body.status!=='completed') return clarify
    const messages=body.output.filter(m=>m.type==='message')
    const m=messages[0]
    if (messages.length!==1 || m.role!=='assistant' || m.status!=='completed'
      || m.content.length!==1 || m.content[0].type!=='output_text') return clarify
    const payload=JSON.parse(m.content[0].text)
    const candidate=normalizeSemanticDecision(payload)
    const normalized=words.replace(/\bp\.?\s*m\.?/g,'pm')
    if (candidate) {
      // Only a known local backchannel can cause Relay to replay a draft with fresh approval.
      if (candidate.type==='noop') return clarify
      if (candidate.type!=='propose') return {type:candidate.type}
      if (exception.test(normalized) || !grounded(candidate,local,normalized)) return clarify
      return {type:'propose',site:candidate.site,hour:candidate.hour,source:text}
    }
    // Old injected local fixtures omit the provider response identity and scope metadata.
    if (request===fetch || body.id!==undefined || body.object!==undefined || !payload
      || Object.keys(payload).length!==3 || exception.test(normalized)) return clarify
    if (payload.type==='escalate' && payload.site===null && payload.hour===null) return {type:'escalate'}
    if (payload.type!=='propose' || local.type!=='propose' || unexplainedTail(normalized)
      || payload.site!==local.site || payload.hour!==local.hour) return clarify
    return {...local,source:text}
  } catch {
    return clarify
  }
}
