// Speech settings belong to the channel. A locale change never changes desk jurisdiction.
export const desk=Object.freeze({country:'US',zone:'America/Phoenix',unit:'yd3',currency:'USD'})
export const packs={
  'en-US':{
    language:'en',words:['english','speak english'],example:'Please say one order and time, like move East to one PM. Or say status.',
    pending:'Your prior request is still in context. It needs a fresh readback and approval.',
    recovery:'Repeat anything you said while disconnected after signing in. Press pound, use the reconnect code from the greeting, then enter your demo PIN. To check a change, use its reference.',
    reconnect:(code,ref)=>`Connection restored. Repeat any request made while disconnected after signing in.${ref ? ` Keep reference ${ref} to check its outcome before submitting it again.` : ''} After this message ends, press pound, enter reconnect code ${code}, then enter your six digit demo PIN.`,
    lookupHelp:'For a specific receipt, press star and enter the reference.',lookup:'Enter your reference, then pound.',
    readbackIncomplete:'Readback incomplete. Restate the change and wait for all four digits.',pinRetry:'PIN did not match. Please try again.',
    unsupported:'This demo is configured for English, Spanish, and Vietnamese. For other languages, please contact your dispatcher.',
  },
  'es-US':{
    language:'es',words:['español','en español','spanish','speak spanish','habla español','hablar español'],
    example:'Diga un pedido y la hora, por ejemplo, mueva East a la una de la tarde.',
    pending:'Conservo su solicitud anterior. Para aprobar, necesita escuchar una nueva confirmación.',
    recovery:'Repita lo que dijo durante la desconexión después de identificarse. Pulse numeral, marque el código de reconexión del saludo y su PIN de prueba. Para consultar un cambio, use su referencia.',
    reconnect:(code,ref)=>`Se restableció la conexión. Repita cualquier solicitud hecha durante la desconexión después de identificarse.${ref ? ` Guarde la referencia ${ref} para consultar el resultado antes de repetir el cambio.` : ''} Al terminar este mensaje, pulse numeral, marque el código de reconexión ${code}, y luego su PIN de prueba de seis dígitos.`,
    lookupHelp:'Para buscar un recibo específico, pulse asterisco.',lookup:'Marque la referencia y numeral.',
    readbackIncomplete:'El mensaje no terminó. Repita el cambio y espere a escuchar los cuatro dígitos.',pinRetry:'PIN incorrecto. Inténtelo de nuevo.',
    unsupported:'Esta demostración está configurada para inglés, español y vietnamita. Para otros idiomas, consulte a despacho.',
  },
  'vi-VN':{
    language:'vi',words:['tiếng việt','nói tiếng việt','vietnamese','speak vietnamese','bằng tiếng việt'],
    example:'Hãy nói một đơn và giờ giao, ví dụ dời East sang một giờ chiều.',
    pending:'Tôi vẫn giữ ngữ cảnh yêu cầu trước. Vui lòng nghe lại và xác nhận theo mã mới.',
    recovery:'Sau khi xác thực, hãy nói lại điều đã nói lúc mất kết nối. Bấm thăng, nhập mã kết nối lại trong lời chào, rồi nhập PIN thử nghiệm. Dùng mã tham chiếu để kiểm tra thay đổi.',
    reconnect:(code,ref)=>`Đã kết nối lại. Sau khi xác thực, hãy nói lại yêu cầu lúc mất kết nối.${ref ? ` Giữ mã tham chiếu ${ref} để kiểm tra kết quả trước khi yêu cầu lại.` : ''} Khi nghe hết lời chào, bấm thăng, nhập mã kết nối lại ${code}, rồi nhập PIN thử nghiệm gồm sáu chữ số.`,
    lookupHelp:'Bấm sao để tra một biên nhận cụ thể.',lookup:'Nhập mã tham chiếu rồi bấm thăng.',
    readbackIncomplete:'Bạn chưa nghe hết lời đọc lại. Hãy nói lại yêu cầu và đợi nghe đủ bốn số.',pinRetry:'PIN chưa đúng. Vui lòng thử lại.',
    unsupported:'Bản thử nghiệm đã cấu hình tiếng Anh, tiếng Tây Ban Nha và tiếng Việt. Với ngôn ngữ khác, vui lòng liên hệ điều phối.',
  }
}
const languageCommand = text => typeof text==='string' ? text.normalize('NFC').toLowerCase().trim().replace(/[.!?。]+$/u,'') : ''
export function switchLocale(text) {
  const words=languageCommand(text)
  return Object.keys(packs).find(key=>packs[key].words.includes(words))
}
export function unsupportedLocale(text) {
  return /^(?:speak |switch to |habla |hablar |nói tiếng )\p{L}+(?: \p{L}+)?$/u.test(languageCommand(text))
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
    return es ? `${tag} ${receipt.revision}. ${receipt.site} pasó de las ${slot(receipt.old_hour)} a las ${slot(receipt.new_hour)}. Versión ${receipt.version}.`
      : `${tag} ${receipt.revision}. Đơn ${receipt.site} đã dời từ ${slot(receipt.old_hour)} sang ${slot(receipt.new_hour)}. Phiên bản ${receipt.version}.`
  }
  if(status==='clarify') return packs[locale].example
  if(status==='cancelled') return es?'Propuesta retirada.':'Đã bỏ đề xuất.'
  if(status==='unknown') return es?'Sin verificar. Pulse asterisco, referencia y numeral.':'Chưa xác minh được. Bấm sao, mã tham chiếu và thăng.'
  if(status==='empty') return es?'Sin recibo verificado. Consulte a despacho.':'Chưa có biên nhận. Hãy hỏi điều phối.'
  if(status==='escalated') return es?'Contacte a su despachador. Esta demostración no transfiere llamadas.'
    :'Vui lòng liên hệ trực tiếp với điều phối viên. Bản thử nghiệm không chuyển cuộc gọi.'
  return es?'No se pudo confirmar. Consulte a despacho.':'Chưa thể xác nhận. Hãy liên hệ điều phối.'
}
