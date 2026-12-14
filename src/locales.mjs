// Speech settings belong to the channel. A locale change never changes desk jurisdiction.
export const desk=Object.freeze({country:'US',zone:'America/Phoenix',unit:'yd3',currency:'USD'})
export const packs={
  'en-US':{language:'en',words:['english','speak english'],example:'Please say one order and time, like move East to one PM. Or say status.'},
  'es-US':{language:'es',words:['español','en español','spanish'],example:'Diga un pedido y la hora, por ejemplo, mueva East a la una de la tarde.'},
  'vi-VN':{language:'vi',words:['tiếng việt','nói tiếng việt','vietnamese'],example:'Hãy nói một đơn và giờ giao, ví dụ dời East sang một giờ chiều.'}
}
export function switchLocale(text) {
  const words=typeof text==='string' ? text.toLowerCase().trim().replace(/[.!?]+$/,'') : ''
  return Object.keys(packs).find(key=>packs[key].words.includes(words))
}
const slot=n=>String(n).padStart(2,'0')+':00'
export function localized(locale,result,reference) {
  const es=locale==='es-US'
  const {receipt,site,oldHour,hour,revision,status,code}=result
  if (status==='proposed') {
    const digits=code.split('').join(' ')
    return es ? `Referencia ${revision}. Mover ${site} de las ${slot(oldHour)} a las ${slot(hour)} de hoy. Para aprobar, marque ${digits}.`
      : `Mã tham chiếu ${revision}. Dời đơn ${site} từ ${slot(oldHour)} sang ${slot(hour)} hôm nay. Để xác nhận, bấm ${digits}.`
  }
  if (receipt) {
    const tag=reference ? (es?'Referencia':'Tham chiếu') : status==='verified'
      ? (es?'Último recibo':'Biên nhận mới nhất') : (es?'Verificado':'Đã xác minh')
    return `${tag} ${receipt.revision}. ${receipt.site}, ${slot(receipt.old_hour)} → ${slot(receipt.new_hour)}. ${es?'Versión':'Phiên bản'} ${receipt.version}.`
  }
  if(status==='clarify') return packs[locale].example
  if(status==='cancelled') return es?'Propuesta retirada.':'Đã bỏ đề xuất.'
  if(status==='unknown') return es?'Sin verificar. Pulse asterisco, referencia y numeral.':'Chưa xác minh được. Bấm sao, mã tham chiếu và thăng.'
  if(status==='empty') return es?'Sin recibo verificado. Consulte a despacho.':'Chưa có biên nhận. Hãy hỏi điều phối.'
  return es?'No se pudo confirmar. Consulte a despacho.':'Chưa thể xác nhận. Hãy liên hệ điều phối.'
}
