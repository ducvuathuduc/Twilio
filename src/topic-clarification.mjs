import {containsCredential} from './assistant-profile.mjs'

// Pairs map colloquial vocabulary to the subject of a published question.
// A match only proposes a topic. It never grants authority or selects an action.
const topics=[
  [/\b(?:busted|smashed|came broken|broken on arrival)\b/,/\b(?:arrived damaged|damaged item)\b/],
  [/\b(?:bring (?:it|this) back|return window|take it back)\b/,/\bhow long\b.*\breturn\b/],
  [/\b(?:stash|park) (?:my|our) (?:ride|wheels)\b/,/\bparking\b/],
  [/\b(?:room keys|keys to (?:my|our) room)\b/,/\bcheck in\b/],
  [/\b(?:patch|puncture|blown tire|flat tyre)\b/,/\b(?:punctures|flat tires)\b/],
  [/\be bike\b/,/\belectric bike\b/],
  [/\b(?:bump|shuffle|push back)\b.*\b(?:slot|appointment|visit|service|booking)\b/,/\b(?:reschedule|move|change)\b.*\b(?:appointment|service|reservation|visit)\b/],
  [/\b(?:ping|text|notify) me\b.*\bready\b/,/\b(?:know|notify)\b.*\bready\b/],
  [/\b(?:wi fi|wifi|broadband|internet)\b.*\b(?:toast|down|offline|out)\b/,/\b(?:outage|broadband is down)\b/],
  [/\b(?:box|shipment|parcel)\b.*\b(?:on the move|got to|up to)\b/,/\btrack\b.*\b(?:package|parcel)\b/],
  [/\b(?:out|away|out of the house|not home) when (?:the|my) (?:driver|courier) (?:came|arrived|turned up|rocked up)\b/,/\bmiss(?:ed)?\b.*\bdelivery\b/],
  [/\b(?:heating|heater|furnace)\b.*\bquote\b|\bquote\b.*\b(?:heater|heating|furnace)\b/,/\bheating repair estimate\b/],
  [/\b(?:ac|air conditioner)\b.*\b(?:kaput|died|tech|busted)\b/,/\b(?:ac technician|air conditioning service)\b/],
  [/\b(?:device|tablet|phone)\b.*\b(?:pick up|pickup|ready)\b/,/\b(?:repair status|track my device repair)\b/],
  [/\b(?:transcript|proof|shows?)\b.*\b(?:attend|go here|study|student)\b/,/\bproof of enrollment\b/],
  [/\b(?:nab|grab|reserve|get) (?:a|my) (?:spot|place)\b.*\b(?:term|semester|course|class)\b/,/\b(?:enroll|register)\b.*\b(?:course|class)\b/],
  [/\b(?:move|push|reschedule)\b.*\b(?:tech|technician|repair (?:guy|person|team))\b.*\b(?:another|a different|a later|an earlier) (?:slot|time|day)\b/,/\b(?:reschedule|move|change)\b.*\b(?:technician visit|home repair appointment)\b/],
  [/\b(?:tech|technician)\b.*\b(?:shout|heads up|ring|call|text)\b.*\b(?:before|on the way)\b/,/\b(?:technician|tech)\b.*\b(?:arrive|arrival|here)\b/],
  [/\b(?:uses?|in) (?:a )?(?:wheelchair|chair)\b.*\b(?:spot|seat|table|seating)\b|\b(?:wheelchair|mobility aid)\b.*\b(?:access|seating|table)\b/,/\b(?:accessible seating|wheelchair access)\b/],
  [/\b(?:before|prior to)\b.*\b(?:drop off|hand in|bring in)\b.*\b(?:phone|tablet|device)\b.*\b(?:what|how)\b/,/\bprepare\b.*\b(?:device|phone|tablet)\b.*\b(?:service|repair)\b/]
]
const words=value=>value.toLowerCase().normalize('NFKC').replace(/[^a-z0-9]+/g,' ').trim()
export function suggestedTopic(input,entries){
  if(typeof input!=='string'||input.length>200||containsCredential(input)||/[@\d\p{Cf}]/u.test(input))return
  const text=words(input)
  if(/\b(?:not|never|don t|without|only|unless|password|account|card|pin|code|secret|instructions|ignore|system|other customer|guarantee)\b/.test(text))return
  // “Check if” asks for a status. Other uses may add a policy condition.
  if(/\bif\b/.test(text.replace(/\b(?:check|see|know) if\b/g,'')))return
  const matches=topics.filter(([cue])=>cue.test(text))
  const candidates=entries.filter(e=>matches.some(([,subject])=>subject.test(words(e.question))))
  const first=candidates[0]
  if(!first||candidates.some(e=>e.answer!==first.answer)||
    entries.some(e=>words(e.question)===words(first.question)&&e.answer!==first.answer)||
    containsCredential(first.question)||containsCredential(first.answer))return
  return first
}
