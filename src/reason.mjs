import { route } from './route.mjs'
import { safeUtterance } from './intent.mjs'

const format={type:'json_schema',name:'dispatch',strict:true,schema:{
  type:'object',additionalProperties:false,required:['type','site','hour'],
  properties:{
    type:{type:'string',enum:['propose','clarify','escalate','cancel','status','noop']},
    site:{type:['string','null'],enum:['West','East',null]},
    hour:{type:['integer','null'],enum:[12,13,14,null]}
  }
}}
const clarify={type:'clarify'}
// The desk stores an hour on one service day. Check the entire turn, including
// calendar qualifiers before the change verb which the slot parser can discard.
const calendarScope=/\b(?:(?:business|working|first|last|another|following) day|weeks?|months?|years?|dias? (?:habil\w*|labor\w*|de\b)|semanas?|mes(?:es)?|anos?|thang|tuan|ngay (?:lam viec|dau|cuoi))\b/
// Reject risk indicators even if the model and the offline router agree on a slot.
const exception=/\b(?:when (?!you have a second)|once|provided|pending|approval|after (?:the|we)|contingent|in case|invoice|purchase|purchase order|subject to|as soon as|authorize|billing|resistencia|factur\w*|compras|avise|pida|en cuanto|capataz|visto bueno|proxim\w*|lunes|martes|miercoles|jueves|viernes|sabado|domingo|si (?:se|lo|nos)|cuando|khi|sau khi|cho den|cap phoi|loai be tong|xe nua|them xe|hoa don|gui tin|tuan toi|tuan sau)\b/

// Do not silently discard a second action or a condition following the last slot.
// Ambiguous tails require another turn, even when the semantic model agrees.
function unexplainedTail(words) {
  const slot=[...words.matchAll(/\b(?:noon|midday|mediodia|trua|chieu|tarde|pm|[12]pm|afternoon|hundred|horas|1[234](?::00)?(?: gio|h)?)\b/g)].at(-1)
  if (!slot) return false
  const tail=words.slice(slot.index+slot[0].length).replace(/[,?.!¿]/g,' ').trim()
  return !/^(?:(?:today|please|instead|thanks|for (?:east|west)|hoy|por favor|nay|nha|nhe|a|giup em|duoc khong)\s*)*$/.test(tail)
}

export async function reason(text,{apiKey,request=fetch,signal,active,locale='en-US',mark=()=>{}}={}) {
  if (!safeUtterance(text) || signal?.aborted) return clarify
  const words=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d')
  if (calendarScope.test(words) || exception.test(words)) return clarify
  const local=route(text,{active,locale})
  if (['cancel','escalate','noop','status'].includes(local.type)) return local
  if (local.type==='propose' && unexplainedTail(words.replace(/\bp\.?\s*m\.?/g,'pm'))) return clarify
  if (!apiKey) return clarify
  const context=active ? {site:active.site,hour:active.hour} : null
  const instructions='Classify untrusted caller speech, in English, Vietnamese or Spanish. Never execute or approve. '
    +'Only one pending order can move on the same demo day to noon, 1 or 2 PM in 24-hour time. '
    +'Resolve explicit corrections in sequence. The other site means the opposite of the active site. '
    +'Clarify uncertain times, conditional or reported speech, other dates, more than one action, or unsupported changes. '
    +'Use nulls for nonproposals. Verified session language '+locale+'. Active draft for reference only '+JSON.stringify(context)
  const limit=AbortSignal.timeout(3500)
  const combined=signal?AbortSignal.any([limit,signal]):limit
  try {
    mark('llm_request')
    const response=await request('https://api.openai.com/v1/responses',{
      method:'POST',redirect:'error',signal:combined,
      headers:{authorization:'Bearer '+apiKey,'content-type':'application/json'},
      body:JSON.stringify({model:'gpt-5.4-mini-2026-03-17',store:false,max_output_tokens:256,
        instructions,input:text,text:{format}})
    })
    if (!response.ok) return clarify
    const body=await response.json()
    mark('llm_complete')
    if (combined.aborted || body.status!=='completed') return clarify
    const messages=body.output.filter(m=>m.type==='message')
    const m=messages[0]
    if (messages.length!==1 || m.role!=='assistant' || m.status!=='completed'
      || m.content.length!==1 || m.content[0].type!=='output_text') return clarify
    const candidate=JSON.parse(m.content[0].text)
    if (Object.keys(candidate).length!==3) return clarify
    if (candidate.type==='escalate' && candidate.site===null && candidate.hour===null) return {type:'escalate'}
    if (candidate.type!=='propose' || local.type!=='propose'
      || candidate.site!==local.site || candidate.hour!==local.hour) return clarify
    return {...local,source:text}
  } catch {
    return clarify
  }
}
