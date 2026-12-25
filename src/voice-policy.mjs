export const voiceModel = 'gpt-6.3-astra'
export const directVoiceModel = 'gpt-5.4-mini-2026-03-17'

const standard = Object.freeze({model:voiceModel,effort:'low'})
const fast = Object.freeze({model:directVoiceModel,effort:'none'})

// This whole-utterance match selects a model only. The reasoner still checks
// scope and grounds the model's proposal in the caller's original utterance.
const directChange = /^(?:(?:please|can you|could you|would you) )*(?:move|shift|reschedule|change) (?:the )?(?:east|west)(?: (?:delivery|order|truck|pour))? to (?:noon|midday|(?:one|two|1|2)(?:\s+)?pm|(?:13|14):00)(?: today)?(?: please)?[.!?]*$/

export function completeDirectChange(words) {
  return directChange.test(words)
}

export function voicePolicy({fastDirect,locale,active,local,words}) {
  if (fastDirect===true && locale==='en-US' && !active && local.type==='propose' && completeDirectChange(words)) return fast
  return standard
}
