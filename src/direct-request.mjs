// Match the original transcript so normalization cannot hide extra clauses.
const retainedSite = /^(?:keep|leave) (?:the )?(east|west)(?: (?:unchanged|alone|as is))?(?: ?[.,] *(?:and )?| and )/
const directChange = /^(?:please,? )?(?:(?:can|could|would) you )?(?:move|shift|reschedule|change) (?:the )?(east|west)(?: (?:delivery|order|truck|pour))? to (noon|midday|(?:one|two|twelve) p\.? ?m\.?|(?:1|2|12)(?::00)? ?p\.? ?m\.?|(?:12|13|14):00)(?: today)?(?:,? please)?[.!?]?$/
const hours = new Map([
  ['noon',12],['midday',12],['twelvepm',12],['12pm',12],['12:00pm',12],['12:00',12],
  ['onepm',13],['1pm',13],['1:00pm',13],['13:00',13],
  ['twopm',14],['2pm',14],['2:00pm',14],['14:00',14]
])

const sites=new Map([['east','East'],['west','West']])
const localized=new Map([
  ['vi-VN',/^(?:đổi|chuyển|dời) (?:đơn )?(east|west) sang ((?:một|hai|1|2) giờ chiều|(?:mười hai|12) giờ trưa)(?: giúp (?:tôi|em))?(?: nhé)?[.!]?$/u],
  ['es-US',/^(?:mueve|mueva) (east|west) a (la una de la tarde|las dos de la tarde)[.!]?$/u]
])
const localHours=new Map([['mười hai giờ trưa',12],['12 giờ trưa',12],['1 giờ chiều',13],['2 giờ chiều',14],['một giờ chiều',13],['hai giờ chiều',14],['la una de la tarde',13],['las dos de la tarde',14]])

export function parseDirectRequest(text,{active,locale}) {
  const pattern=localized.get(locale)
  if(pattern && !active){
    const request=pattern.exec(text.normalize('NFC').toLowerCase().trim().replace(/ +/g,' '))
    if(request)return {type:'propose',site:sites.get(request[1]),hour:localHours.get(request[2])}
    return
  }
  if (locale!=='en-US' || /[^ -~]/.test(text)) return
  const words=text.trim().toLowerCase().replace(/ +/g,' ').replace(/ ([.!?])$/,'$1')
  // Some recognizers omit the pause between the retained order and the
  // replacement. Still require an explicit retention phrase or repair cue.
  const retained=words.match(retainedSite) ??
    words.match(/^(?:keep|leave) (?:the )?(east|west) (?:unchanged|alone|as is) /)
  const repair=words.match(/^(?:actually|sorry|correction)(?: ?[,.])? /)
  if (active) {
    if (!['East','West'].includes(active.site) || ![12,13,14].includes(active.hour)) return
    if (!repair && (!retained || sites.get(retained[1])!==active.site))return
  } else if (retained || repair) return
  const change=words.slice((retained??repair)?.[0].length ?? 0).match(directChange)
  if (!change || change[1]===retained?.[1]) return
  const hour=hours.get(change[2].replace(/[. ]/g,''))
  if (hour) return {type:'propose',site:sites.get(change[1]),hour}
}
