// Speech settings belong to the channel. A locale change never changes desk jurisdiction.
export const desk=Object.freeze({country:'US',zone:'America/Phoenix',unit:'yd3',currency:'USD'})
export const packs={
  'en-US':{
    reference:'Reference',
    readingEnd:n=>'End of reading '+n+'.',
    welcome:'Which order and time? Pound for keypad help. Star for a specific receipt by reference.',
    askTime:site=>'What time should I move '+site+' to? Noon, one or two PM?',
    askSite:'Which delivery, West or East?',
    language:'en',words:['english','speak english'],example:'Say one order and time, like move East to one PM.',
    pending:'Your prior request is still in context. It needs a fresh readback and approval.',
    recovery:'Repeat anything you said while disconnected after signing in. Press pound, use the reconnect code from the greeting, then enter your demo PIN. To check a change, use its reference.',
    reconnect:(code,ref)=>`Connection restored. Repeat any request made while disconnected after signing in.${ref ? ` Keep reference ${ref} to check its outcome before submitting it again.` : ''} After this message ends, press pound, enter reconnect code ${code}, then enter your six digit demo PIN.`,
    lookup:'Enter your reference, then pound.',
    lookupOnly:'This call is for receipt lookup. Press star, enter your reference, then pound.',
    reauthenticate:'The change is unverified. Enter your demo PIN again, then press star, enter your reference, and press pound.',
    recoveryRequired:'Check the unverified change first. Press star, enter its reference, then pound.',
    recoveryMissing:'No verified receipt for that reference. Contact dispatch before making another change.',
    keypadHelp:'Press pound for keypad options.',
    keypadFallback:'Speech recognition is unavailable. Press pound to make a change, or star to check a receipt.',
    keypadMenu:pause=>`Press 1 for West, 2 for East,${pause?' 3 to change pause length, 4 for voice speed,':''} or 0 to exit.`,
    slower:'Slower speech selected. Say one order and time.',
    normalSpeed:'Normal speed selected. Say one order and time.',
    keypadTime:site=>`${site}. Press 1 for noon, 2 for 1 PM, 3 for 2 PM, or 0 to exit.`,
    longPause:'Longer pauses selected. Say one site and time.',
    standardPause:'Standard pauses selected. Say one site and time.',
    readbackIncomplete:'Readback incomplete. Say the change again or press pound. Wait to hear all four digits.',pinRetry:'PIN did not match. Please try again.',
    unsupported:'This demo is configured for English, Spanish, and Vietnamese. For other languages, please contact your dispatcher.',
  },
  'es-US':{
    reference:'Referencia',
    readingEnd:n=>'Fin de la lectura '+n+'.',
    welcome:'¿Qué pedido y a qué hora? Pulse numeral para el teclado o asterisco para buscar un recibo.',
    askTime:site=>'¿A qué hora quiere mover '+site+'? ¿Mediodía, una o dos de la tarde?',
    askSite:'¿Qué entrega, West o East?',
    language:'es',words:['español','en español','spanish','speak spanish','habla español','hablar español'],
    example:'Diga un pedido y la hora, por ejemplo, mueva East a la una de la tarde.',
    pending:'Conservo su solicitud anterior. Para aprobar, necesita escuchar una nueva confirmación.',
    recovery:'Repita lo que dijo durante la desconexión después de identificarse. Pulse numeral, marque el código de reconexión del saludo y su PIN de prueba. Para consultar un cambio, use su referencia.',
    reconnect:(code,ref)=>`Se restableció la conexión. Repita cualquier solicitud hecha durante la desconexión después de identificarse.${ref ? ` Guarde la referencia ${ref} para consultar el resultado antes de repetir el cambio.` : ''} Al terminar este mensaje, pulse numeral, marque el código de reconexión ${code}, y luego su PIN de prueba de seis dígitos.`,
    lookup:'Marque la referencia y numeral.',
    lookupOnly:'Esta llamada es para consultar recibos. Pulse asterisco, marque la referencia y luego numeral.',
    reauthenticate:'El cambio está sin verificar. Marque su PIN de prueba otra vez. Pulse asterisco, marque la referencia y luego numeral.',
    recoveryRequired:'Consulte primero el cambio sin verificar. Pulse asterisco, marque su referencia y luego numeral.',
    recoveryMissing:'No hay recibo verificado para esa referencia. Consulte a despacho antes de pedir otro cambio.',
    keypadHelp:'Pulse numeral para usar el teclado.',
    keypadFallback:'No puedo reconocer su voz. Pulse numeral para cambiar una hora o asterisco para consultar un recibo.',
    keypadMenu:pause=>`Pulse 1 para West, 2 para East${pause?', 3 para cambiar las pausas, 4 para la velocidad de voz':''} o 0 para salir.`,
    slower:'Hablaré más despacio. Diga un pedido y la hora.',
    normalSpeed:'Velocidad normal. Diga un pedido y la hora.',
    keypadTime:site=>`${site}. Pulse 1 para el mediodía, 2 para la una de la tarde, 3 para las dos de la tarde, o 0 para salir.`,
    longPause:'Pausas más largas. Diga un pedido y la hora.',
    standardPause:'Pausas normales. Diga un pedido y la hora.',
    readbackIncomplete:'El mensaje no terminó. Repita el cambio o pulse numeral. Espere a escuchar los cuatro dígitos.',pinRetry:'PIN incorrecto. Inténtelo de nuevo.',
    unsupported:'Esta demostración está configurada para inglés, español y vietnamita. Para otros idiomas, consulte a despacho.',
  },
  'vi-VN':{
    reference:'Mã tham chiếu',
    readingEnd:n=>'Hết lần đọc thứ '+n+'.',
    welcome:'Anh chị muốn dời đơn nào, sang mấy giờ? Bấm thăng để dùng bàn phím, bấm sao để tra biên nhận.',
    askTime:site=>'Anh chị muốn dời đơn '+site+' sang mấy giờ? Mười hai giờ trưa, một hay hai giờ chiều?',
    askSite:'Anh chị muốn dời đơn West hay East?',
    language:'vi',words:['tiếng việt','nói tiếng việt','vietnamese','speak vietnamese','bằng tiếng việt'],
    example:'Hãy nói một đơn và giờ giao, ví dụ dời East sang một giờ chiều.',
    pending:'Tôi vẫn giữ ngữ cảnh yêu cầu trước. Vui lòng nghe lại và xác nhận theo mã mới.',
    recovery:'Sau khi xác thực, hãy nói lại điều đã nói lúc mất kết nối. Bấm thăng, nhập mã kết nối lại trong lời chào, rồi nhập PIN thử nghiệm. Dùng mã tham chiếu để kiểm tra thay đổi.',
    reconnect:(code,ref)=>`Đã kết nối lại. Sau khi xác thực, hãy nói lại yêu cầu lúc mất kết nối.${ref ? ` Giữ mã tham chiếu ${ref} để kiểm tra kết quả trước khi yêu cầu lại.` : ''} Khi nghe hết lời chào, bấm thăng, nhập mã kết nối lại ${code}, rồi nhập PIN thử nghiệm gồm sáu chữ số.`,
    lookup:'Nhập mã tham chiếu rồi bấm thăng.',
    lookupOnly:'Cuộc gọi này dùng để tra biên nhận. Bấm sao, nhập mã tham chiếu rồi bấm thăng.',
    reauthenticate:'Thay đổi chưa được xác minh. Nhập lại PIN thử nghiệm, bấm sao, nhập mã tham chiếu rồi bấm thăng.',
    recoveryRequired:'Hãy kiểm tra thay đổi chưa xác minh trước. Bấm sao, nhập mã tham chiếu của thay đổi đó rồi bấm thăng.',
    recoveryMissing:'Chưa có biên nhận đã xác minh cho mã này. Hãy liên hệ điều phối trước khi yêu cầu thay đổi khác.',
    keypadHelp:'Bấm thăng để chọn bằng bàn phím.',
    keypadFallback:'Tôi chưa nghe được yêu cầu. Bấm thăng để đổi giờ hoặc bấm sao để tra biên nhận.',
    keypadMenu:pause=>`Bấm 1 chọn West, 2 chọn East${pause?', 3 để đổi thời gian chờ, 4 để đổi tốc độ đọc':''}, hoặc 0 để thoát.`,
    slower:'Tôi sẽ đọc chậm hơn. Anh chị muốn dời đơn nào, sang mấy giờ?',
    normalSpeed:'Đã chọn tốc độ đọc bình thường. Xin cho biết đơn và giờ giao.',
    keypadTime:site=>`${site}. Bấm 1 chọn 12 giờ trưa, 2 chọn 1 giờ chiều, 3 chọn 2 giờ chiều, hoặc 0 để thoát.`,
    longPause:'Đã chọn chờ lâu hơn khi bạn ngừng nói. Hãy nói một đơn và giờ giao.',
    standardPause:'Đã chọn thời gian chờ bình thường. Hãy nói một đơn và giờ giao.',
    readbackIncomplete:'Lời đọc lại chưa hết. Hãy nói lại yêu cầu hoặc bấm thăng. Đợi nghe đủ bốn số.',pinRetry:'PIN chưa đúng. Vui lòng thử lại.',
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
