// A single known field is a question, never a reservable proposal.
// Only closed expressions may complete it. Full requests go through the normal compiler.
const labels=['noon','one PM','two PM']
const times=new Map([
  ['noon',12],['midday',12],['12 pm',12],['12:00 pm',12],['12:00',12],['twelve pm',12],
  ['one pm',13],['1 pm',13],['1:00 pm',13],['13:00',13],['one in the afternoon',13],
  ['two pm',14],['2 pm',14],['2:00 pm',14],['14:00',14],['two in the afternoon',14],
  ['mediodía',12],['la una de la tarde',13],['las dos de la tarde',14],
  ['trưa',12],['mười hai giờ trưa',12],['một giờ chiều',13],['hai giờ chiều',14],
  ['12 giờ trưa',12],['1 giờ chiều',13],['2 giờ chiều',14]
])
const names=new Map([['east','East'],['west','West']])
const repeat=/^(?:repeat(?: that)?|say that again|read (?:it|that) (?:back|again)|can you say that again|repita(?: eso)?|otra vez|đọc lại|nói lại|nhắc lại)$/
const target=/^(?:move|reschedule|shift|push|change|mueva|cambie|pase|dời|đổi|chuyển) (?:the |my |el pedido |la entrega |đơn )?(east|west)(?: delivery| pour| load| order)?$/
const timed=/^(?:move|shift|reschedule|mueva|cambie|dời|chuyển) (?:(?:my |the |el |la )?(?:delivery|load|order|pour|pedido|entrega|đơn) )?(?:to|for|a|al|sang|tới) (.+)$/
function cleaned(text){
  if(typeof text!=='string'||text.length>320)return ''
  return text.normalize('NFC').trim().toLowerCase().replace(/([12])p\.?m\.?$/,'$1 pm')
    .replace(/\bp\.?\s*m\.?\s*$/,'pm').replace(/[.?!]+$/,'').replace(/\s+/g,' ')
    .replace(/^(?:please|por favor|làm ơn),? /,'').replace(/,? (?:please|por favor|giúp em|giúp tôi)$/,'')
}

export function continueRequest(text,previous,now,active){
  const words=cleaned(text)
  if(repeat.test(words))return {repeat:true}
  if(previous && now<previous.until){
    const site=previous.site??names.get(words)
    const hour=previous.hour??times.get(words.replace(/^(?:at|a|al|lúc) /,''))
    if(site && hour)return {complete:{site,hour,text:'Move '+site+' to '+labels[hour-12]+'.'}}
  }
  if(active)return {}
  const site=names.get(words.match(target)?.[1])
  const hour=times.get(words.match(timed)?.[1])
  if(site || hour)return {ask:{site,hour,until:now+30000}}
  return {}
}
