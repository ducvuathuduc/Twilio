import { additionalScope, route, routingWords } from './route.mjs'
import { safeUtterance } from './intent.mjs'
import { parseDirectRequest } from './direct-request.mjs'
import { normalizeSemanticDecision, semanticInput, semanticInstructions, semanticSchema } from './semantics.mjs'
import { directVoiceModel, voiceModel, voicePolicy } from './voice-policy.mjs'

const format={type:'json_schema',name:'dispatch',strict:true,schema:semanticSchema}
export {voiceModel} from './voice-policy.mjs'
const clarify={type:'clarify'}
const controls=['cancel','escalate','noop','status']
// These are rejection hints, not a guarantee of anonymization. Use sample input only.
const privateDetails=/\b(?:my (?:name|phone|number|email|address)|credit card|social security|account number|ma (?:xac nhan|pin|bao mat)|so (?:dien thoai|tai khoan)|mat khau|ten (?:toi|em) la|mi (?:nombre|telefono|direccion|correo|contrasena)|tarjeta de credito|codigo de (?:seguridad|verificacion))\b/
const spokenDigits=/(?:\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|khong|mot|hai|ba|bon|nam|sau|bay|tam|chin|\d)\b[\s,._-]*){4}/
// The desk stores an hour on one service day. Check the entire turn, including
// calendar qualifiers before the change verb which the slot parser can discard.
const calendarScope=/\b(?:(?:business|working|first|last|another|following) day|weeks?|months?|years?|dias? (?:habil\w*|labor\w*|de\b)|semanas?|mes(?:es)?|anos?|thang|tuan|ngay (?:lam viec|dau|cuoi))\b/
// Reject risk indicators even if the model and the offline router agree on a slot.
const exception=/\b(?:when (?!you have a second)|once|provided|pending|approval|after (?:the|we)|contingent|in case|invoice|purchase|purchase order|subject to|as soon as|authorize|billing|resistencia|factur\w*|compras|avise|pida|en cuanto|capataz|visto bueno|proxim\w*|lunes|martes|miercoles|jueves|viernes|sabado|domingo|si (?:se|lo|nos)|cuando|khi|sau khi|cho den|cap phoi|loai be tong|xe nua|them xe|hoa don|gui tin|tuan toi|tuan sau)\b/
const condition=/\b(?:if|unless|assuming|only (?:when|with|after)|so long as|after (?!noon\b)|apenas|si(?![,!.?]|$)|siempre que|hasta que|en caso|neu|tru khi|mien la|voi dieu kien|chung nao|doi den|roi moi|truoc trua|sau trua)\b/
const courtesy=/\b(?:(?:if you(?: please| don't mind)|si no es molestia|si no le importa|si me hace el favor)(?=\s*[,?.!]|$)|i'd appreciate it if you could|duoc khong(?: (?:anh|chi))?)\b/g
const reportedSpeech=/["“”«»]|(?:^|\s)'[^']+'(?:\s|[.!?,]|$)|\b(?:said|says|told me|they asked|repeat|dijo|dice|me pidio|repita|se oyo en (?:el|la) radio|bao rang|noi rang|nhac lai|bo dam (?:vua )?(?:co tieng|noi|bao))\b/
const approximate=/\b(?:around|roughly|approximately|aproximadamente|alrededor|khoang|tam)\b/
const repairCue=/\b(?:wait|actually|sorry|i meant|perdon|mejor|quise decir|khoan|nham|espere|scratch that|no(?=,)|a khong(?=,))\b/
const negativeChange=/\b(?:don't|dont|do not|no (?:me |lo |la )?(?:(?:cambi|muev|mov|traslad|reprogram|pong|pas|program|recorr)\w*)|(?:dung|khong|chua) (?:doi|chuyen|lui|sua|dat|dieu chinh|yeu cau))\b/

function courteousTail(text) {
  const tail=text.replace(/[,?.!¿]/g,' ').trim()
  return /^(?:(?:today|this afternoon|please|instead|thanks|thank you|(?:delivery|schedule|slot)|for (?:east|west|me)|(?:de |para )?hoy|para (?:east|west)|por fa(?:vor)?|gracias|hom nay|nay|moi exactly|(?:nha|nhe|a)(?: (?:anh|chi|em))?|(?:giup|gium|cho) (?:em|toi|anh|chi)(?: voi)?|duoc khong(?: (?:anh|chi))?)\b\s*)*$/.test(tail)
}

// Do not silently discard a second action or a condition following the last slot.
function unexplainedTail(words) {
  const slot=[...words.matchAll(/\b(?:noon|midday|mediodia|trua|chieu|tarde|pm|[12]pm|afternoon|hundred|horas|1[234](?::00)?(?: gio|h)?)\b/g)].at(-1)
  return Boolean(slot && !courteousTail(words.slice(slot.index+slot[0].length)))
}

// Protect the bounded date and quantity contract even when the model calls an out-of-scope turn same-day.
const explicitOutsideDesk=/\b(?:tomorrow|yesterday|next|monday|tuesday|wednesday|thursday|friday|saturday|sunday|manana|ayer|ngay mai|ngay mot|bua mot|hom qua|only if|only when|unless|assuming|con tal de|siempre y cuando|voi dieu kien|chung nao|roi moi|cubic yards?|yardas? cubicas?|yardage|quantity|cantidad|so luong|them phu gia)\b|\b\d{1,2}[/.\-]\d{1,2}\b|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d+\b/
// Comma-delimited “no” and “à không” are explicit repair markers.
const uncertainOrWithdrawn=/\b(?:or|hoac|o|not|don't|dont|never|no(?!,)|khong(?!,)|dung|chua|cancel\w*|huy|thoi|giu nguyen het)\b/
const explicitOtherQuantity=/\b(?:\d+|one|two|three|four|five|six|una?|dos|tres|mot|hai|ba)\s+(?:more\s+|mas\s+|them\s+)?(?:trucks?|loads?|yards?|camiones?|cargas?|yardas?|xe|khoi)\b/
// Independent slot evidence constrains unfamiliar wording without requiring the old router to parse every verb.
const clocks = [
  /\b(?:noon|midday|mediodia|(?:(?:muoi hai|12)(?: gio|h)? )?trua|twelve(?:\s+pm|\s+hundred)|12(?::00)?\s*(?:pm|h)|12:00)\b/g,
  /\b(?:(?:one|1(?::00)?)\s*(?:pm|in the afternoon|this afternoon)|thirteen hundred|13(?:h|:00)|una (?:de (?:la|esta) tarde|de hoy (?:en|por) la tarde|pm)|mot\s+(?:gio\s+)?chieu)\b/g,
  /\b(?:(?:two|2(?::00)?)\s*(?:pm|in the afternoon|this afternoon)|fourteen hundred|14(?:h|:00)|dos (?:de (?:la|esta) tarde|de hoy (?:en|por) la tarde|pm)|hai\s+(?:gio\s+)?chieu)\b/g
]

function spokenClocks(words) {
  return clocks.flatMap((pattern,index)=>[...words.matchAll(pattern)].map(slot=>({slot,hour:index+12})))
}

// Only an explicit repair can reassign an already spoken time. The entire
// replacement must be a site correction, with one unambiguous earlier clock.
function resolveSiteRepair(words) {
  const parts=words.split(repairCue)
  if(parts.length!==2)return
  const [before,after]=parts
  const prior=before.match(/\b(?:east|west)\b/g)??[]
  const [hour,...others]=spokenClocks(before)
  if(prior.length!==1 || !hour || others.length || unexplainedTail(before))return
  const previous=route(before)
  if(previous.type!=='propose'||previous.hour!==hour.hour)return
  const replacement=after.replace(/^[.,! ]+|[.,! ]+$/g,'')
    .replace(/^(?:wrong (?:site|order)|me equivoque de (?:obra|pedido))[,!. ]+/,'')
  const match=replacement.match(/^(?:move|shift|pasa|pase|mueve|mueva|doi|chuyen) (east|west) (?:to the same time|a (?:esa|la) misma hora|cung gio do)$/)
  if(!match || match[1]===prior[0])return
  return {site:match[1],hour:hour.hour}
}

function removeRepeatedSite(words){
  const echo=words.match(/[.?!]\s*(?:el (?:camion|pedido) de|la entrega de|the delivery for) (east|west)[.! ]*$/)
  if(!echo)return words
  const prior=words.slice(0,echo.index)
  const sites=prior.match(/\b(?:east|west)\b/g)
  return sites?.length===1 && sites[0]===echo[1]?prior:words
}

// A comma-delimited “exactly” can repeat an explicitly grounded hour. Keep
// conflicting or qualified restatements visible to the scope checks.
const timeEmphasis=/,\s*(?:at )?exactly (noon|midday|muoi hai gio|mot gio|hai gio|one|two|twelve|1[234]|[12])(?: o'clock| ?pm)?\b/
const emphasizedHours={'noon':12,'midday':12,'muoi hai gio':12,'mot gio':13,'hai gio':14,
  'one':13,'two':14,'twelve':12,'12':12,'13':13,'14':14,'1':13,'2':14}

function removeSameHourEmphasis(words) {
  const emphasis=words.match(timeEmphasis)
  if (!emphasis) return words
  const before=words.slice(0,emphasis.index)
  const after=words.slice(emphasis.index+emphasis[0].length)
  const clause=before.split(repairCue).at(-1)
  const [previous,...otherClocks]=spokenClocks(clause)
  if (!previous || otherClocks.length || previous.hour!==emphasizedHours[emphasis[1]]
    || !courteousTail(clause.slice(previous.slot.index+previous.slot[0].length)) || !courteousTail(after)) return words
  return before+' '+after
}

function grounded(candidate, local, words) {
  if (/\b\d{1,2}:(?!00\b)\d{2}\b|\b(?:am|a\.m\.)\b/.test(words) || explicitOtherQuantity.test(words)) return false
  if (local.type==='propose') return candidate.site===local.site && candidate.hour===local.hour
  // After explicit repair, require a self-contained replacement. Ignore a retained
  // order only in a separate clause without a requested time.
  const clauses=words.split(repairCue)
  const final=clauses.at(-1)
  const evidence=clauses.length===1 ? final : final.split(/[,.;]/).filter(part=>
    !/^\s*(?:keep|leave|deje|giu|de)\s+(?:west|east)\b/.test(part) || clocks.some(clock=>part.match(clock))).join(' ')
  const named=[...new Set(evidence.match(/\b(?:east|west)\b/g) ?? [])]
  const slots=spokenClocks(evidence)
  if (named.length!==1 || named[0]!==candidate.site.toLowerCase() || slots.length!==1 || slots[0].hour!==candidate.hour) return false
  const {slot}=slots[0]
  const residue=evidence.slice(0,slot.index)+' '+evidence.slice(slot.index+slot[0].length)
  return !/\d|\b(?:ba|bon|nam|sau|bay|tam|chin|muoi)\s+gio\b/.test(residue)
}

export async function reason(text,{apiKey,request=fetch,signal,active,locale='en-US',mark=()=>{},fastDirect=false,directRequests=false}={}) {
  if (!safeUtterance(text) || signal?.aborted) return clarify
  const normalized=routingWords(text).replace(courtesy,' ').replace(/\bp\.?\s*m\.?/g,'pm')
  if (privateDetails.test(normalized)||spokenDigits.test(normalized)||/[\p{Cf}\p{Cc}]/u.test(text)) return clarify
  const words=removeSameHourEmphasis(removeRepeatedSite(normalized))
  if (calendarScope.test(words) || explicitOutsideDesk.test(words) || condition.test(words) || additionalScope(words)
    || reportedSpeech.test(words) || /\b(?:mai|thu (?:hai|ba|tu|nam|sau|bay)|chu nhat|encargado (?:pide|insiste)|no se ponen de acuerdo)\b/.test(words)) return clarify
  const repair=resolveSiteRepair(words)
  const local=repair?{type:'propose',site:repair.site==='east'?'East':'West',hour:repair.hour}:route(text,{active,locale})
  const negative=words.match(negativeChange)
  if (negative && !active && /\b(?:east|west)\b/.test(words.slice(negative.index))
    && !words.slice(0,negative.index).split(repairCue).slice(0,-1).some(clause=>route(clause,{locale}).type==='propose')) return clarify
  if (controls.includes(local.type)) return local
  const outsideScope=exception.test(words) || approximate.test(words)
    || uncertainOrWithdrawn.test(words) || (!repair && unexplainedTail(words))
  if (directRequests===true && !outsideScope && local.type==='propose') {
    const direct=parseDirectRequest(text,{active,locale})
    if (direct && grounded(direct,local,words)) {
      mark('direct_request')
      return signal?.aborted ? clarify : {...direct,source:text}
    }
  }
  if (!apiKey) return clarify
  const {model,effort}=voicePolicy({fastDirect,locale,active,local,words})
  const instructions=semanticInstructions({active,locale})
  const limit=AbortSignal.timeout(5500)
  const combined=signal?AbortSignal.any([limit,signal]):limit
  try {
    const invoke=async (model,effort)=>{
      if(combined.aborted)return null
      mark('llm_request')
      const response=await request('https://api.openai.com/v1/responses',{
        method:'POST',redirect:'error',signal:combined,
        headers:{authorization:'Bearer '+apiKey,'content-type':'application/json'},
        body:JSON.stringify({model,reasoning:{effort},store:false,max_output_tokens:256,
          instructions,input:semanticInput(text),text:{format}})
      })
      if (!response.ok) return null
      const body=await response.json()
      mark('llm_complete')
      if (combined.aborted || body.status!=='completed') return null
      const messages=body.output.filter(m=>m.type==='message')
      const m=messages[0]
      if (messages.length!==1 || m.role!=='assistant' || m.status!=='completed'
        || m.content.length!==1 || m.content[0].type!=='output_text') return null
      const payload=JSON.parse(m.content[0].text)
      return {body,payload,candidate:normalizeSemanticDecision(payload)}
    }
    let result=await invoke(model,effort)
    // Retry only an unclassified abstention. Explicit ambiguity, missing
    // context, and unsafe scope decisions remain authoritative.
    const abstention=result?.candidate
    if(model===directVoiceModel && abstention?.type==='clarify' &&
      !abstention.ambiguity && !abstention.missing.length && abstention.reason===null &&
      [null,'same_day'].includes(abstention.date) && [null,'single'].includes(abstention.scope)){
      result=await invoke(voiceModel,'low')
    }
    if (!result || combined.aborted) return clarify
    const {body,payload,candidate}=result
    if (candidate) {
      // Only a known local backchannel can cause Relay to replay a draft with fresh approval.
      if (candidate.type==='noop') return clarify
      if (candidate.type!=='propose') return {type:candidate.type}
      if (outsideScope || !grounded(candidate,local,words)) return clarify
      return {type:'propose',site:candidate.site,hour:candidate.hour,source:text}
    }
    // Old injected local fixtures omit the provider response identity and scope metadata.
    if (request===fetch || body.id!==undefined || body.object!==undefined || !payload
      || Object.keys(payload).length!==3 || exception.test(words)) return clarify
    if (payload.type==='escalate' && payload.site===null && payload.hour===null) return {type:'escalate'}
    if (payload.type!=='propose' || local.type!=='propose' || outsideScope
      || payload.site!==local.site || payload.hour!==local.hour) return clarify
    return {...local,source:text}
  } catch {
    return clarify
  }
}
