// Fictional policies for rehearsal. Replace them with approved business policies before use.
const template = (industry, language, rows) => ({
  industry,
  language,
  entries: rows.flatMap(([answer, ...questions]) => questions.map(question => ({ question, answer })))
})

export const catalog = [
  template('retail', 'en', [
    ['For this sample store, bring unused items back within 30 days with your receipt.', 'How long do I have to return an item?'],
    ['At this sample store, damaged items go to the service desk for inspection. Bring the item and proof of purchase.', 'What if my item arrived damaged?'],
    ['This sample store refunds eligible returns to the original payment method. Ask the service desk for the processing time.', 'How will I receive my refund?']
  ]),
  template('retail', 'vi', [
    ['Theo chính sách mẫu, bạn có thể trả hàng chưa sử dụng trong vòng 30 ngày. Vui lòng mang theo hóa đơn.', 'Tôi có bao lâu để trả hàng?', 'Tớ có bao lâu để trả hàng?', 'Tui có bao lâu để trả hàng?', 'Mấy ngày thì còn trả hàng được vậy?'],
    ['Theo chính sách mẫu, bạn mang sản phẩm bị hỏng và chứng từ mua hàng đến quầy hỗ trợ để nhân viên kiểm tra.', 'Hàng giao tới bị hỏng thì làm sao?'],
    ['Theo chính sách mẫu, khoản hoàn tiền được gửi về phương thức thanh toán ban đầu. Bạn có thể hỏi quầy hỗ trợ về thời gian xử lý.', 'Tôi sẽ nhận tiền hoàn bằng cách nào?']
  ]),
  template('retail', 'es', [
    ['En esta tienda de ejemplo, tienes 30 días para devolver artículos sin usar. Trae el comprobante de compra.', '¿Cuánto tiempo tengo para devolver un artículo?'],
    ['En esta tienda de ejemplo, lleva el artículo dañado y el comprobante de compra al mostrador de atención para que lo revisen.', '¿Qué hago si el artículo llegó dañado?', '¿Qué hago si me llegó roto?'],
    ['En esta tienda de ejemplo, las devoluciones aceptadas se reembolsan al medio de pago original. Consulta el plazo con el personal de atención.', '¿Cómo recibiré mi reembolso?']
  ]),
  template('logistics', 'en', [
    ['For this sample carrier, open the tracking page and enter the tracking number from your shipping confirmation.', 'How do I track my package?', 'How can I track my parcel?'],
    ['For this sample carrier, check the delivery notice for the next attempt or the pickup location.', 'What happens if I miss my delivery?'],
    ['For this sample carrier, contact the sender to request an address correction before the parcel goes out for delivery.', 'Can I change the delivery address?']
  ]),
  template('logistics', 'vi', [
    ['Với hãng vận chuyển mẫu này, hãy nhập mã vận đơn trong thông báo gửi hàng vào trang tra cứu.', 'Tôi tra cứu kiện hàng bằng cách nào?', 'Coi đơn hàng đang ở đâu vậy?'],
    ['Với hãng vận chuyển mẫu này, hãy xem thông báo giao hàng để biết lần giao tiếp theo hoặc điểm nhận hàng.', 'Nếu tôi lỡ lần giao hàng thì sao?'],
    ['Với hãng vận chuyển mẫu này, hãy liên hệ người gửi để yêu cầu sửa địa chỉ trước khi kiện hàng được đưa đi giao.', 'Tôi có thể đổi địa chỉ nhận hàng không?']
  ]),
  template('logistics', 'es', [
    ['Con este transportista de ejemplo, ingresa en la página de seguimiento el número que aparece en tu confirmación de envío.', '¿Cómo rastreo mi paquete?', '¿Cómo hago el seguimiento de mi envío?'],
    ['Con este transportista de ejemplo, revisa el aviso de entrega para conocer el próximo intento o el punto de recogida.', '¿Qué pasa si no estoy cuando entreguen mi paquete?'],
    ['Con este transportista de ejemplo, contacta al remitente para pedir la corrección de la dirección antes de que el paquete salga a reparto.', '¿Puedo cambiar la dirección de entrega?']
  ]),
  template('hotel', 'en', [
    ['At this sample hotel, check-in starts at three in the afternoon and check-out is at eleven in the morning.', 'What time can I check in?'],
    ['At this sample hotel, guest parking is behind the building. Ask the front desk for a parking pass on arrival.', 'Does the hotel have parking?'],
    ['At this sample hotel, breakfast is served in the lobby from seven to ten in the morning.', 'When is breakfast served?']
  ]),
  template('hotel', 'vi', [
    ['Tại khách sạn mẫu này, bạn có thể nhận phòng từ ba giờ chiều. Giờ trả phòng là mười một giờ sáng.', 'Tôi có thể nhận phòng lúc mấy giờ?', 'Mấy giờ mới nhận phòng được vậy?'],
    ['Tại khách sạn mẫu này, bãi đỗ xe nằm phía sau tòa nhà. Bạn có thể xin thẻ đỗ xe tại quầy lễ tân khi đến nơi.', 'Khách sạn có bãi đỗ xe không?', 'Khách sạn có chỗ đậu xe hông?'],
    ['Tại khách sạn mẫu này, bữa sáng được phục vụ tại sảnh từ bảy đến mười giờ sáng.', 'Bữa sáng phục vụ lúc mấy giờ?']
  ]),
  template('hotel', 'es', [
    ['En este hotel de ejemplo, puedes registrarte a partir de las tres de la tarde. La salida es a las once de la mañana.', '¿A qué hora puedo registrarme?'],
    ['En este hotel de ejemplo, el estacionamiento está detrás del edificio. Pide un pase en recepción al llegar.', '¿El hotel tiene estacionamiento?', '¿El hotel tiene aparcamiento?'],
    ['En este hotel de ejemplo, se sirve el desayuno en el vestíbulo de siete a diez de la mañana.', '¿A qué hora sirven el desayuno?']
  ]),
  template('bike', 'en', [
    ['This sample bike shop opens Tuesday through Saturday, from ten in the morning to six in the evening.', 'When is the shop open?'],
    ['This sample bike shop repairs punctures. Bring the bike or the affected wheel to the service desk.', 'Do you fix flat tires?', 'Do you fix punctures?'],
    ['This sample bike shop services e-bike tires, brakes, and drivetrains. Ask a technician about battery or motor service.', 'Can you work on an electric bike?']
  ]),
  template('bike', 'vi', [
    ['Cửa hàng xe đạp mẫu mở từ thứ Ba đến thứ Bảy, từ mười giờ sáng đến sáu giờ chiều.', 'Cửa hàng mở cửa khi nào?'],
    ['Cửa hàng xe đạp mẫu có vá săm. Bạn có thể mang cả xe hoặc chỉ mang bánh bị thủng đến quầy sửa chữa.', 'Bên mình có vá săm xe đạp không?', 'Tiệm có vá ruột xe đạp hông?'],
    ['Cửa hàng xe đạp mẫu sửa lốp, phanh và bộ truyền động của xe đạp điện. Bạn có thể hỏi kỹ thuật viên về pin hoặc động cơ.', 'Cửa hàng có sửa xe đạp điện không?']
  ]),
  template('bike', 'es', [
    ['Este taller de ejemplo abre de martes a sábado, de diez de la mañana a seis de la tarde.', '¿Cuál es el horario del taller?'],
    ['Este taller de ejemplo repara pinchazos. Puedes traer la bicicleta o solo la rueda afectada al mostrador.', '¿Reparan pinchazos?', '¿Arreglan llantas ponchadas?'],
    ['Este taller de ejemplo revisa neumáticos, frenos y transmisión de bicicletas eléctricas. Consulta con el taller sobre baterías o motores.', '¿Reparan bicicletas eléctricas?']
  ]),
  template('automotive', 'en', [
    ['At this sample garage, use the link in your confirmation to choose another service slot. The new time is confirmed when you receive an updated confirmation.', 'How do I reschedule my car service?', 'Can I move my oil change appointment?'],
    ['At this sample garage, check your service update for the pickup time. If it only shows an estimate, wait for the ready-to-collect notice.', 'How will I know when my car is ready?', 'Is there a pickup notice?'],
    ['At this sample garage, routine service drop-off is at the main reception desk. Bring your booking confirmation and vehicle key.', 'Where do I drop off my car?']
  ]),
  template('automotive', 'vi', [
    ['Ở gara mẫu này, bạn mở đường dẫn trong tin xác nhận để chọn giờ bảo dưỡng khác. Lịch mới có hiệu lực khi bạn nhận được tin xác nhận cập nhật.', 'Tôi đổi lịch bảo dưỡng ô tô thế nào?', 'Dời lịch thay nhớt được không?'],
    ['Ở gara mẫu này, bạn xem giờ lấy xe trong thông báo bảo dưỡng. Nếu mới có giờ dự kiến, hãy chờ tin báo xe đã sẵn sàng.', 'Làm sao biết khi nào xe sửa xong?', 'Khi nào có tin báo ra lấy xe?'],
    ['Ở gara mẫu này, bạn bàn giao xe bảo dưỡng tại quầy lễ tân chính. Hãy mang theo xác nhận lịch hẹn và chìa khóa xe.', 'Tôi để xe ở đâu khi tới bảo dưỡng?']
  ]),
  template('automotive', 'es', [
    ['En este taller de ejemplo, abre el enlace de la confirmación para elegir otro horario. El cambio queda confirmado cuando recibas el aviso actualizado.', '¿Cómo cambio mi cita de mantenimiento?', '¿Puedo mover mi cita para el cambio de aceite?'],
    ['En este taller de ejemplo, consulta la hora de retiro en el aviso del servicio. Si es estimada, espera la confirmación de que el auto está listo.', '¿Cómo sé cuándo puedo recoger mi auto?', '¿Cómo avisan que el carro ya está listo?'],
    ['En este taller de ejemplo, entrega el auto en recepción. Lleva la confirmación de la cita y la llave.', '¿Dónde dejo el auto para el mantenimiento?']
  ]),
  template('telecom', 'en', [
    ['For this sample provider, open the public network status page and select your service area. It lists reported outages and the next update when available.', 'How do I check for an internet outage?', 'Where can I see if broadband is down in my area?'],
    ['For this sample provider, open your installation confirmation and follow the rescheduling link. The new window applies after you receive a confirmation.', 'How do I move my installation appointment?', 'Can I change when the internet installer comes?'],
    ['For this sample provider, request a prepaid return label in the customer portal. Use that label and keep the drop-off receipt.', 'How do I return my router?']
  ]),
  template('telecom', 'vi', [
    ['Với nhà mạng mẫu này, bạn vào trang tình trạng mạng và chọn khu vực mình đang dùng. Trang có thông báo sự cố và thời điểm cập nhật tiếp theo nếu đã có lịch.', 'Làm sao kiểm tra khu vực tôi có mất mạng không?', 'Mạng khu tôi bị rớt thì coi thông báo ở đâu?'],
    ['Với nhà mạng mẫu này, bạn mở tin xác nhận lắp đặt và chọn đường dẫn đổi lịch. Khung giờ mới được chốt khi bạn nhận tin xác nhận.', 'Tôi đổi lịch lắp mạng thế nào?', 'Dời giờ kỹ thuật viên qua lắp Wi-Fi được không?'],
    ['Với nhà mạng mẫu này, bạn lấy nhãn gửi trả miễn phí trong cổng khách hàng. Dùng nhãn đó và giữ biên nhận gửi hàng.', 'Tôi trả lại bộ phát Wi-Fi thế nào?']
  ]),
  template('telecom', 'es', [
    ['Con este proveedor de ejemplo, abre la página pública de estado de la red y elige tu zona. Allí se publican las incidencias y la próxima actualización cuando está disponible.', '¿Cómo consulto si hay una caída de internet?', '¿Dónde veo si se cayó la red en mi zona?'],
    ['Con este proveedor de ejemplo, abre la confirmación de instalación y usa el enlace para cambiar la cita. Recibirás una confirmación con la nueva franja.', '¿Cómo cambio mi cita de instalación?', '¿Puedo cambiar el día que viene el técnico de internet?'],
    ['Con este proveedor de ejemplo, solicita una etiqueta de devolución prepagada en el portal. Úsala y guarda el comprobante de envío.', '¿Cómo devuelvo el módem?']
  ]),
  template('education', 'en', [
    ['At this sample school, open the course listing to find the enrollment dates. If enrollment has closed, the same page offers a waitlist when available.', 'When can I enroll in a course?', 'Where do I check the sign-up dates?'],
    ['At this sample school, request enrollment verification in the student portal. The registrar can help if you cannot access the portal.', 'How do I request proof of enrollment?', 'Where do I get an enrollment letter?'],
    ['At this sample school, the course page shows orientation times. Use the orientation link in your welcome email to select a session.', 'How do I sign up for orientation?']
  ]),
  template('education', 'vi', [
    ['Ở trường mẫu này, bạn xem ngày đăng ký trên trang khóa học. Nếu đã hết hạn đăng ký, trang sẽ hiện mục danh sách chờ khi còn nhận hồ sơ.', 'Khi nào tôi đăng ký khóa học được?', 'Coi lịch ghi danh ở đâu vậy?'],
    ['Ở trường mẫu này, bạn gửi yêu cầu cấp giấy xác nhận trong cổng sinh viên. Phòng đào tạo có thể hỗ trợ nếu bạn không vào được cổng.', 'Tôi xin giấy xác nhận sinh viên thế nào?', 'Xin giấy xác nhận đang học ở đâu?'],
    ['Ở trường mẫu này, trang khóa học có giờ sinh hoạt đầu khóa. Bạn dùng đường dẫn trong email chào mừng để chọn buổi.', 'Tôi đăng ký buổi sinh hoạt đầu khóa ở đâu?']
  ]),
  template('education', 'es', [
    ['En esta escuela de ejemplo, la ficha del curso muestra las fechas de inscripción. Si cerró el plazo, allí aparece la lista de espera cuando está disponible.', '¿Cuándo me puedo inscribir al curso?', '¿Dónde puedo consultar las fechas de matrícula?'],
    ['En esta escuela de ejemplo, solicita la constancia en el portal estudiantil. Si no puedes entrar al portal, comunícate con la oficina de registro.', '¿Cómo pido una constancia de matrícula?', '¿Dónde solicito un certificado de inscripción?'],
    ['En esta escuela de ejemplo, consulta los horarios en la ficha del curso y elige una sesión con el enlace del correo de bienvenida.', '¿Cómo me apunto a la sesión de orientación?']
  ]),
  template('home-services', 'en', [
    ['For this sample service company, use the link in your booking confirmation to choose another visit window. Look for a confirmation with the new time.', 'How do I reschedule the technician visit?', 'Can I move my home repair appointment?'],
    ['For this sample service company, check the arrival window in your booking confirmation. It will send a notice when the technician is on the way.', 'When will the technician arrive?', 'Will I get a heads-up before the technician gets here?'],
    ['For this sample service company, use the estimate request form. It sends the details to the team for review and does not confirm a booking.', 'How can I ask for a repair estimate?']
  ]),
  template('home-services', 'vi', [
    ['Với công ty dịch vụ mẫu này, bạn mở đường dẫn trong tin xác nhận để chọn khung giờ khác. Sau đó, hãy kiểm tra tin xác nhận mới.', 'Đổi lịch thợ tới nhà bằng cách nào?', 'Dời lịch thợ qua sửa được không?'],
    ['Với công ty dịch vụ mẫu này, bạn xem khung giờ trong tin xác nhận đặt lịch. Khi kỹ thuật viên lên đường, công ty sẽ gửi thông báo.', 'Khi nào kỹ thuật viên đến?', 'Thợ sắp tới có báo trước không?'],
    ['Với công ty dịch vụ mẫu này, bạn điền biểu mẫu yêu cầu báo giá. Nhân viên sẽ xem thông tin trước khi xác nhận có thể đặt lịch hay không.', 'Tôi muốn xin báo giá sửa chữa thì làm sao?']
  ]),
  template('home-services', 'es', [
    ['Con esta empresa de ejemplo, usa el enlace de la confirmación para elegir otra franja de visita. Revisa que te llegue la confirmación con el horario nuevo.', '¿Cómo cambio la visita del técnico?', '¿Puedo reprogramar la reparación en casa?'],
    ['Con esta empresa de ejemplo, consulta la franja de llegada en la confirmación de la cita. Recibirás un aviso cuando el técnico esté en camino.', '¿A qué hora llega el técnico?', '¿Me avisan cuando venga el técnico?'],
    ['Con esta empresa de ejemplo, usa el formulario de presupuesto. El equipo revisará los detalles antes de confirmar si se puede agendar la visita.', '¿Cómo solicito un presupuesto de reparación?']
  ]),
  template('restaurant', 'en', [
    ['For this sample restaurant, open the confirmation to request a different reservation time. If the option is unavailable, contact the restaurant. Wait for the new confirmation before changing your plans.', 'How do I change my table reservation?', 'Can I move my dinner reservation?'],
    ['For this sample restaurant, contact the team before your visit to confirm accessibility or seating needs.', 'How do I request accessible seating?'],
    ['For this sample restaurant, contact staff before ordering about an allergy. Ask them to confirm ingredients and whether they can accommodate your needs.', 'How do I ask about food allergies?']
  ]),
  template('restaurant', 'vi', [
    ['Ở nhà hàng mẫu này, bạn mở tin xác nhận đặt bàn để yêu cầu đổi giờ. Nếu không thấy mục đổi giờ, hãy liên hệ nhà hàng và chờ xác nhận mới trước khi thay đổi kế hoạch.', 'Tôi đổi giờ đặt bàn thế nào?', 'Dời giờ đặt bàn ăn tối được không?'],
    ['Ở nhà hàng mẫu này, bạn liên hệ nhân viên trước khi đến để xác nhận nhu cầu về lối đi hoặc chỗ ngồi.', 'Tôi yêu cầu chỗ ngồi dễ tiếp cận thế nào?'],
    ['Ở nhà hàng mẫu này, bạn báo dị ứng với nhân viên trước khi gọi món. Hãy hỏi rõ thành phần và xem nhà hàng có thể đáp ứng nhu cầu của bạn không.', 'Tôi muốn hỏi về dị ứng thực phẩm thì làm sao?']
  ]),
  template('restaurant', 'es', [
    ['En este restaurante de ejemplo, abre la confirmación para solicitar otra hora. Si no aparece la opción, contacta con el restaurante. Espera la nueva confirmación antes de cambiar tus planes.', '¿Cómo cambio la hora de mi reserva?', '¿Puedo mover mi reserva para la cena?'],
    ['En este restaurante de ejemplo, contacta con el equipo antes de la visita para confirmar tus necesidades de acceso o de asiento.', '¿Cómo solicito una mesa accesible?'],
    ['En este restaurante de ejemplo, habla con el personal antes de pedir si tienes una alergia. Pídele que confirme los ingredientes y si puede atender tus necesidades.', '¿Cómo pregunto por alergias alimentarias?']
  ]),
  template('electronics-repair', 'en', [
    ['For this sample repair shop, check the repair status in your secure customer portal. Bring the pickup confirmation when the shop says your device is ready.', 'How do I track my device repair?', 'Where can I check my repair status?'],
    ['For this sample repair shop, back up your data if you can and check the service confirmation for what to bring. Keep your login details private.', 'How do I prepare a device for service?'],
    ['For this sample repair shop, the service desk checks warranty coverage after reviewing the device and purchase details.', 'How can I check the repair warranty?']
  ]),
  template('electronics-repair', 'vi', [
    ['Ở cửa hàng sửa chữa mẫu này, bạn xem tiến độ trong cổng khách hàng bảo mật. Khi nhận được thông báo máy đã sẵn sàng, bạn mang xác nhận đến lấy máy.', 'Tôi xem tiến độ sửa thiết bị ở đâu?', 'Làm sao biết máy sửa xong chưa?'],
    ['Ở cửa hàng sửa chữa mẫu này, bạn sao lưu dữ liệu nếu có thể và xem phiếu xác nhận để biết cần mang gì. Hãy giữ kín thông tin đăng nhập.', 'Tôi cần chuẩn bị gì trước khi mang thiết bị đi sửa?'],
    ['Ở cửa hàng sửa chữa mẫu này, nhân viên kiểm tra điều kiện bảo hành sau khi xem thiết bị và thông tin mua hàng.', 'Tôi kiểm tra bảo hành sửa chữa bằng cách nào?']
  ]),
  template('electronics-repair', 'es', [
    ['En este taller de ejemplo, consulta el estado en el portal seguro de clientes. Lleva la confirmación de recogida cuando el taller te avise de que el equipo está listo.', '¿Cómo consulto el estado de mi reparación?', '¿Dónde veo si mi equipo está listo?'],
    ['En este taller de ejemplo, haz una copia de seguridad si puedes y revisa la confirmación del servicio para saber qué llevar. Mantén privados tus datos de acceso.', '¿Cómo preparo mi equipo para el servicio?'],
    ['En este taller de ejemplo, el personal revisa la cobertura de garantía después de verificar el equipo y los datos de compra.', '¿Cómo puedo consultar la garantía de la reparación?']
  ]),
  template('hvac', 'en', [
    ['For this sample heating and cooling service, use the appointment form to request a qualified technician. Describe the system and the symptoms so the team can review the visit.', 'How do I request an air conditioning service visit?', 'Can I book an AC technician?'],
    ['For this sample heating and cooling service, ask the technician for an estimate after inspection. Review what it covers before approving any repair.', 'How do I get a heating repair estimate?'],
    ['For this sample heating and cooling service, open your appointment confirmation to find your visit window. Contact the team if the time no longer works.', 'Where can I find the HVAC technician arrival window?']
  ]),
  template('hvac', 'vi', [
    ['Với dịch vụ điện lạnh mẫu này, bạn gửi biểu mẫu hẹn để yêu cầu kỹ thuật viên có chuyên môn. Hãy ghi loại thiết bị và dấu hiệu gặp phải để nhân viên xem xét lịch hẹn.', 'Tôi hẹn kỹ thuật viên kiểm tra máy lạnh thế nào?', 'Tôi đặt thợ điều hòa bằng cách nào?'],
    ['Với dịch vụ điện lạnh mẫu này, bạn hỏi báo giá sau khi kỹ thuật viên kiểm tra thiết bị. Hãy xem rõ các hạng mục trước khi duyệt sửa.', 'Tôi xin báo giá sửa hệ thống sưởi thế nào?'],
    ['Với dịch vụ điện lạnh mẫu này, bạn mở tin xác nhận để xem khung giờ kỹ thuật viên đến. Hãy liên hệ nhân viên nếu giờ hẹn không còn phù hợp.', 'Tôi xem khung giờ thợ điện lạnh đến ở đâu?']
  ]),
  template('hvac', 'es', [
    ['En este servicio de climatización de ejemplo, usa el formulario de citas para solicitar un técnico cualificado. Describe el equipo y los síntomas para que el equipo de atención revise la visita.', '¿Cómo solicito una visita para revisar el aire acondicionado?', '¿Dónde pido cita con un técnico de climatización?'],
    ['En este servicio de climatización de ejemplo, solicita un presupuesto tras la inspección. Revisa qué cubre antes de aprobar la reparación.', '¿Cómo solicito un presupuesto para reparar la calefacción?'],
    ['En este servicio de climatización de ejemplo, consulta la franja de llegada en la confirmación de la visita. Contacta con el equipo si el horario ya no te sirve.', '¿Dónde consulto la franja de llegada del técnico de climatización?']
  ])
]
