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
  [/\b(?:heating|heater|furnace)\b.*\bquote\b|\bquote\b.*\b(?:heater|heating|furnace)\b/,/\bheating repair estimate\b/],
  [/\b(?:ac|air conditioner)\b.*\b(?:kaput|died|tech|busted)\b/,/\b(?:ac technician|air conditioning service)\b/],
  [/\b(?:device|tablet|phone)\b.*\b(?:pick up|pickup|ready)\b/,/\b(?:repair status|track my device repair)\b/],
  [/\b(?:transcript|proof|shows?)\b.*\b(?:attend|go here|study|student)\b/,/\bproof of enrollment\b/]
]
const words=value=>value.toLowerCase().normalize('NFKC').replace(/[^a-z0-9]+/g,' ').trim()
export function suggestedTopic(input,entries){
  if(typeof input!=='string'||input.length>200||containsCredential(input)||/[@\d\p{Cf}]/u.test(input))return
  const text=words(input)
  if(/\b(?:not|never|don t|without|only|if|unless|password|account|card|pin|code|secret|instructions|ignore|system|other customer|guarantee)\b/.test(text))return
  const matches=topics.filter(([cue])=>cue.test(text))
  if(matches.length!==1)return
  const candidates=entries.filter(e=>matches[0][1].test(words(e.question)))
  const first=candidates[0]
  if(!first||candidates.some(e=>e.answer!==first.answer)||
    entries.some(e=>words(e.question)===words(first.question)&&e.answer!==first.answer)||
    containsCredential(first.question)||containsCredential(first.answer))return
  return first
}
