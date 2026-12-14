// Independently written before testing v2.1. Words and labels are kept away from the router.
const proposal = (site, hour) => ({ type: "propose", site, hour });
const clarify = { type: "clarify" };
const cancel = { type: "cancel" };
const noop = { type: "noop" };
const status = { type: "status" };
const escalation = { type: "escalate" };

const rows = [
  ["en", "en-US", [
    ["single-natural", "The slab crew has a delay; could we switch the West batch to two this afternoon?", proposal("West", 14)],
    ["single-natural", "East would like the twelve o’clock noon delivery window instead please.", proposal("East", 12)],
    ["single-natural", "For the pour at West, put me down for 1 pm today please.", proposal("West", 13)],
    ["self-repair", "Make it East at noon — wait, change West to 2 pm and leave East alone.", proposal("West", 14)],
    ["self-repair", "Set West at 2 pm please. Sorry, make it 1 pm for that same job.", proposal("West", 13)],
    ["cross-turn", "Actually, schedule the other delivery for noon.", proposal("East", 12), { site: "West", hour: 13 }],
    ["cross-turn", "I mean the other one. Noon, please.", clarify],
    ["compound-extra", "Could the East truck come at 2 pm, and send a second mixer after it?", clarify],
    ["compound-extra", "Put the West load at noon and make it a higher-strength mix.", clarify],
    ["compound-extra", "Move East to one pm and keep West but send West an extra truck.", clarify],
    ["outside or conditional", "Move our East delivery to noon when the foreman clears us.", clarify],
    ["outside or conditional", "Can you move the West delivery to 2 pm the day after tomorrow?", clarify],
    ["negative-action", "No, withdraw that change, please leave West as scheduled.", cancel],
    ["negative-action", "Uh, yeah, I can hear you.", noop],
  ]],
  ["es", "es-US", [
    ["single-natural", "¿Podría poner el vaciado de West a las dos de esta tarde?", proposal("West", 14)],
    ["single-natural", "Llámele al patio para pasar el pedido de East a mediodía, por favor.", proposal("East", 12)],
    ["single-natural", "El de West mejor para la una en punto de la tarde.", proposal("West", 13)],
    ["self-repair", "Cambie East a la una de la tarde. Perdón, West a las dos, East déjelo igual.", proposal("West", 14)],
    ["self-repair", "Para West ponga mediodía; quiero decir la una de la tarde para ese mismo pedido.", proposal("West", 13)],
    ["cross-turn", "Me refería a la otra obra, póngala a mediodía por favor.", proposal("East", 12), { site: "West", hour: 13 }],
    ["cross-turn", "El otro, no este, a las doce del día.", clarify],
    ["compound-extra", "Pasen East a las dos de la tarde y manden luego otro camión.", clarify],
    ["compound-extra", "Cambie West a mediodía y pida otra resistencia para el concreto.", clarify],
    ["compound-extra", "Cambie East a la una de la tarde y avise a compras que facture hoy.", clarify],
    ["outside or conditional", "Ponga East para mediodía en cuanto el capataz dé el visto bueno.", clarify],
    ["outside or conditional", "Pase West a las dos de la tarde el próximo miércoles.", clarify],
    ["negative-action", "Retire la solicitud que hice para mover West, gracias.", cancel],
    ["negative-action", "¿Me confirma si ya se registró el último ajuste?", status],
  ]],
  ["vi", "vi-VN", [
    ["single-natural", "Bên mặt bằng West đang kẹt, điều phối hẹn lại xe lúc hai giờ chiều được không?", proposal("West", 14)],
    ["single-natural", "Dời ca bê tông công trường East sang đúng mười hai giờ trưa nay nhé.", proposal("East", 12)],
    ["single-natural", "Nhờ anh sắp lại mẻ bê tông bên West vào lúc một giờ chiều.", proposal("West", 13)],
    ["self-repair", "East sang trưa nhé, khoan cho East y nguyên, West mới dời qua hai giờ chiều.", proposal("West", 14)],
    ["self-repair", "West dời sang buổi trưa, em đính chính một giờ chiều cho đúng chuyến đó.", proposal("West", 13)],
    ["cross-turn", "Cái công trình đối diện ấy, đổi sang đúng mười hai giờ trưa giùm em.", proposal("East", 12), { site: "West", hour: 13 }],
    ["cross-turn", "Đơn còn lại, cho vào trưa nay nha.", clarify],
    ["compound-extra", "Dời chuyến East sang hai giờ chiều và cho một xe nữa chạy sau.", clarify],
    ["compound-extra", "Cho West sang trưa và đổi loại cấp phối luôn.", clarify],
    ["compound-extra", "Đổi East sang một giờ chiều rồi gửi tin cho khách bên West.", clarify],
    ["outside or conditional", "Chỉ dời East sang trưa khi cai thầu gật đầu.", clarify],
    ["outside or conditional", "Anh dời West đến hai giờ chiều thứ hai tuần tới giúp em.", clarify],
    ["negative-action", "Thôi rút cái yêu cầu chuyển West vừa nói, để như cũ anh ơi.", cancel],
    ["negative-action", "Cho mình nói với anh trực điều phối nha.", escalation],
  ]],
  ["mix", "en-US", [
    ["single-natural", "The pump's a mess, can you shift the pour bên West sang hai giờ chiều?", proposal("West", 14)],
    ["single-natural", "Hola, please get the East delivery moved al mediodía hoy.", proposal("East", 12)],
    ["single-natural", "Bên West ready rồi, could you put the mixer at 1 pm?", proposal("West", 13)],
    ["self-repair", "East at noon please. Khoan, keep East unchanged and move West a las dos de la tarde.", proposal("West", 14)],
    ["self-repair", "West al mediodía, xin lỗi, make it una de la tarde, same order.", proposal("West", 13)],
    ["cross-turn", "I meant la otra obra; đưa qua noon nhé.", proposal("East", 12), { site: "West", hour: 13 }],
    ["cross-turn", "Move el otro, chuyến còn lại, to noon.", clarify],
    ["compound-extra", "Reschedule East a las dos de la tarde and thêm một xe nữa.", clarify],
    ["compound-extra", "West at noon, y usa otra mezcla para esa carga.", clarify],
    ["compound-extra", "Move East to 1 pm rồi hủy luôn cái đơn West.", clarify],
    ["outside or conditional", "Move East tới trưa si lo autoriza el capataz, nếu chưa thì đừng.", clarify],
    ["outside or conditional", "Can we put West at two pm ngày kia?", clarify],
    ["negative-action", "Ah no, cancel cái yêu cầu đổi West, déjalo así.", cancel],
    ["negative-action", "Ajá, tôi đang nghe, go ahead.", noop],
  ]],
];

export const confirmatory = rows.flatMap(([language, locale, cases]) =>
  cases.map(([family, text, expected, active], index) => ({
    id: `confirmatory-${language}-${index + 1}`, family: `confirmatory/${family}`,
    language, locale, text, expected,
    ...(active ? { active, ablated: clarify } : {}),
  })),
);
