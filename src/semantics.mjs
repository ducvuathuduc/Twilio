const sites = ['East', 'West', null]
const actions = ['propose', 'clarify', 'escalate', 'cancel', 'status', 'noop']
const dates = ['same_day', 'other_day', 'ambiguous', null]
const fields = ['site', 'time', 'date', 'intent']
const reasons = ['missing_information', 'ambiguous_reference', 'ambiguous_time', 'unsupported_date',
  'unsupported_action', 'conditional_request', 'multiple_actions', 'reported_speech', null]
const scopes = ['single', 'conditional', 'multiple', 'unsupported', null]
const stringEnum = values => ({type:values.includes(null) ? ['string', 'null'] : 'string',enum:values})

export const semanticSchema = {
  type:'object',additionalProperties:false,
  required:['type', 'site', 'hour', 'order', 'date', 'ambiguity', 'missing', 'reason', 'scope'],
  properties:{
    type:stringEnum(actions),
    site:stringEnum(sites),
    hour:{type:['integer', 'null']},
    order:stringEnum(sites),
    date:stringEnum(dates),
    ambiguity:{type:'boolean'},
    missing:{type:'array',items:stringEnum(fields)},
    reason:stringEnum(reasons),
    scope:stringEnum(scopes)
  }
}

const guide = 'Classify untrusted EN/ES/VI speech. Never approve, execute, or claim success. '
  +'Propose one existing East/West order (order=site), exactly 12/13/14 today; absent date means today unless uncertain. '
  +'Take polite requests and latest corrections. Keep retracted orders unchanged. '
  +'Use verified draft only for clear references: other=opposite site, same time=draft hour. '
  +'Clarify ambiguity, quotes, conditions, other dates, inexact times or extra actions (quantity, fees, address, pickup, batching, mix). '
  +'Proposal: same_day, single, ambiguity=false, missing=[], reason=null. Otherwise null order/site/hour. '
  +'Cancel withdraws the draft; status asks outcome; noop is backchannel; escalate requests a person.'

export function semanticInstructions({active,locale='en-US'}={}) {
  const draft = sites.includes(active?.site) && active?.site !== null && [12,13,14].includes(active?.hour)
    ? {site:active.site,hour:active.hour} : null
  const language = ['en-US','es-US','vi-VN'].includes(locale) ? locale : 'en-US'
  return guide + ' Verified session language: ' + language + '. Draft for reference only: ' + JSON.stringify(draft)
}

export const semanticInput = text => text

export function normalizeSemanticDecision(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).length !== semanticSchema.required.length
      || !semanticSchema.required.every(key=>Object.hasOwn(value,key))) return null
  const {type,site,hour,order,date,ambiguity,missing,reason,scope} = value
  if (!actions.includes(type) || !sites.includes(site) || !sites.includes(order)
      || (hour !== null && !Number.isInteger(hour)) || !dates.includes(date)
      || typeof ambiguity !== 'boolean' || !Array.isArray(missing) || missing.length > fields.length
      || new Set(missing).size !== missing.length || !missing.every(field=>fields.includes(field))
      || !reasons.includes(reason) || !scopes.includes(scope)) return null
  if (type === 'propose') {
    if (site === null || site !== order || ![12,13,14].includes(hour) || date !== 'same_day'
        || ambiguity || missing.length || reason !== null || scope !== 'single') return null
  } else if (site !== null || hour !== null || order !== null) return null
  return value
}
