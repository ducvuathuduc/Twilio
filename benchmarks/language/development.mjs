// Synthetic development families. Each template is expanded under scoped call context.
const names = { West: "East", East: "West" };
const slots = [12, 13, 14];
const time = (hour, style) => style[hour - 12];
const proposal = (site, hour) => ({ type: "propose", site, hour });
const label = (type) => ({ type });

const languages = [
  {
    id: "en", locale: "en-US",
    leads: ["Dispatch, ", "Hey, ", "Please, ", "Good morning, "],
    times: ["noon", "one pm", "two pm"],
    phrases: (s, o, h, j, hour) => [
      [`move the ${s} pour to ${h}`, proposal(s, hour)],
      [`the pump is delayed, please shift the ${s} ready-mix delivery to ${h}`, proposal(s, hour)],
      [`move ${o} to ${j}, wait, keep ${o} unchanged and move ${s} to ${h}`, proposal(s, hour)],
      [`move ${o} to ${j}, no, move ${s} to ${h}, actually leave that alone`, label("cancel")],
      [`don't move the ${s} pour to ${h}`, label("cancel")],
      [`switch the other one to ${h}`, proposal(s, hour), true],
      [`put that delivery down for ${h}`, label("clarify")],
      [`move ${s} to ${h} and ${o} to ${j}`, label("clarify")],
      [`move ${s} to ${h} only if the pump truck gets here`, label("clarify")],
      [`change ${s} to ${h} tomorrow`, label("clarify")],
      [`when will ${s} arrive, around ${h} or ${j}?`, label("clarify")],
      [`move ${s} to ${h} and add four yards`, label("clarify")],
    ],
  },
  {
    id: "es", locale: "es-US",
    leads: ["Oiga, ", "Hola, ", "Por favor, ", "Buenos días, "],
    times: ["mediodía", "la una de la tarde", "las dos de la tarde"],
    phrases: (s, o, h, j, hour) => [
      [`mueva el pedido de ${s} a ${h}`, proposal(s, hour)],
      [`ya viene la bomba, cambie la entrega de concreto de ${s} a ${h}`, proposal(s, hour)],
      [`mueva ${o} a ${j}, espere, deje ${o} igual y mueva ${s} a ${h}`, proposal(s, hour)],
      [`mueva ${o} a ${j}, no, mueva ${s} a ${h}, mejor deje todo como está`, label("cancel")],
      [`no cambie ${s} a ${h}`, label("cancel")],
      [`mueva el otro a ${h}`, proposal(s, hour), true],
      [`pase esa entrega a ${h}`, label("clarify")],
      [`mueva ${s} a ${h} y ${o} a ${j}`, label("clarify")],
      [`mueva ${s} a ${h} solo si llega el inspector`, label("clarify")],
      [`cambie ${s} para mañana a ${h}`, label("clarify")],
      [`¿llega ${s} a ${h} o a ${j}?`, label("clarify")],
      [`pase ${s} a ${h} y agregue cuatro yardas`, label("clarify")],
    ],
  },
  {
    id: "vi", locale: "vi-VN",
    leads: ["A lô, ", "Chào anh, ", "Cho hỏi, ", "Bên điều phối ơi, "],
    times: ["mười hai giờ trưa", "một giờ chiều", "hai giờ chiều"],
    phrases: (s, o, h, j, hour) => [
      [`dời đơn bên ${s} sang ${h}`, proposal(s, hour)],
      [`xe bơm đến trễ, chuyển chuyến bê tông bên ${s} qua ${h}`, proposal(s, hour)],
      [`dời ${o} sang ${j}, khoan, giữ nguyên ${o} và chuyển ${s} sang ${h}`, proposal(s, hour)],
      [`dời ${o} sang ${j}, không, dời ${s} sang ${h}, thôi giữ nguyên hết`, label("cancel")],
      [`đừng chuyển ${s} qua ${h}`, label("cancel")],
      [`dời đơn kia sang ${h}`, proposal(s, hour), true],
      [`cho chuyến đó qua ${h}`, label("clarify")],
      [`chuyển ${s} sang ${h} và ${o} sang ${j}`, label("clarify")],
      [`chuyển ${s} sang ${h} nếu xe bơm đến`, label("clarify")],
      [`dời ${s} sang ngày mai lúc ${h}`, label("clarify")],
      [`chuyến ${s} đến lúc ${h} hay ${j} vậy?`, label("clarify")],
      [`dời ${s} sang ${h} rồi tăng thêm bốn khối`, label("clarify")],
    ],
  },
  {
    id: "mix", locale: "en-US",
    leads: ["A lô, ", "Hola, ", "Coordination desk, ", "Mira, "],
    times: ["noon", "la una pm", "hai giờ chiều"],
    phrases: (s, o, h, j, hour) => [
      [`dời pour bên ${s} to ${h}`, proposal(s, hour)],
      [`el concrete truck va tarde, move ${s} to ${h}`, proposal(s, hour)],
      [`move ${o} to ${j}, khoan, keep ${o} unchanged y mueva ${s} a ${h}`, proposal(s, hour)],
      [`move ${o} to ${j}, espera, dời ${s} sang ${h}, thôi, cancel the change`, label("cancel")],
      [`no mueva the ${s} pour to ${h}`, label("cancel")],
      [`move đơn kia to ${h}`, proposal(s, hour), true],
      [`mueva that delivery a ${h}`, label("clarify")],
      [`move ${s} a ${h} y chuyển ${o} sang ${j}`, label("clarify")],
      [`dời ${s} to ${h} si llega la bomba`, label("clarify")],
      [`move ${s} to ${h} ngày mai`, label("clarify")],
      [`¿llega ${s} around ${h} or ${j}?`, label("clarify")],
      [`change ${s} a ${h} y agregue four yards`, label("clarify")],
    ],
  },
];

const families = [
  "instruction", "dispatch-vocabulary", "with-retain-correction", "multiple-repairs",
  "explicit-negation", "active-counterpart", "ungrounded-reference", "two-mutations",
  "conditional", "not-today", "timing-question", "quantity-plus-reschedule",
];

export const development = languages.flatMap(({ id, locale, leads, times, phrases }) =>
  leads.flatMap((lead, leadIndex) =>
    ["West", "East"].flatMap((site) =>
      slots.flatMap((hour, slotIndex) => {
        const other = names[site];
        const otherHour = slots[(slotIndex + 1) % slots.length];
        const pairs = phrases(site, other, time(hour, times), time(otherHour, times), hour);
        return pairs.flatMap(([sentence, expected, contextual], index) => {
          if (families[index] === "ungrounded-reference" && site === "East") return [];
          // Include explicit position context in cross-turn references to keep normalized texts unique.
          const contextualLead = contextual
            ? { en: `about the ${other} draft, `, es: `sobre la propuesta de ${other}, `,
                vi: `về đề xuất bên ${other}, `, mix: `about đề xuất bên ${other}, ` }[id]
            : "";
          return [{
            id: `dev-${id}-${families[index]}-${leadIndex}-${site}-${hour}`,
            family: `dev/${families[index]}`, language: id, locale, expected,
            text: `${lead}${contextualLead}${sentence}.`,
            ...(contextual ? { active: { site: other, hour: otherHour }, ablated: label("clarify") } : {}),
          }];
        });
      }),
    ),
  ),
);
