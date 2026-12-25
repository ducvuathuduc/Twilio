// Only public domain vocabulary can reach a URL. Never interpolate user
// configuration, a transcript, or a whole saved question into a query string.
const glossary={
  vi:['trả hàng','hoàn tiền','tra cứu','kiện hàng','vận đơn','nhận phòng','trả phòng','xe đạp'],
  es:['devolver','artículo','paquete','rastreo','estacionamiento','taller','pinchazos'],
  en:['refund','parcel','check-in','puncture']
}
export function approvedTerms(terms,language) {
  return Array.isArray(terms) && terms.length<=8 && terms.every(term=>glossary[language]?.includes(term))
}

export function knowledgeTerms(entries,language) {
  return (glossary[language]??[]).filter(term=>entries.some(entry=>
    entry.question.normalize('NFC').toLowerCase().includes(term)))
}
