// Local hints only. The caller reviews the category before any case is created.
// No utterance, identifier or number is retained in the service queue.
const topics = [
  ['appointment', /\b(?:appointment|reschedule|technician visit|booking|cita|reserva|reprogramar)\b|lịch hẹn|đổi lịch|dời lịch|thợ tới|bảo dưỡng/u],
  ['order-status', /\b(?:order status|delivery|shipment|parcel|package|tracking|paquete|envío|pedido)\b|đơn hàng|kiện hàng|vận đơn|giao hàng/u],
  ['billing', /\b(?:invoice|payment|charge|billing|bill|factura|cobro|pago)\b|hóa đơn|thanh toán|tiền cước/u],
  ['technical-support', /\b(?:offline|outage|internet|broadband|wifi|technical support|avería|soporte técnico)\b|mất mạng|rớt mạng|mạng nhà|kỹ thuật|sự cố/u],
  ['returns', /\b(?:return|refund|devolver|devolución|reembolso)\b|trả hàng|hoàn tiền|đổi hàng/u],
  ['complaint', /\b(?:complaint|complain|queja|reclamo|reclamación)\b|khiếu nại|phản ánh/u]
]

export function suggestReason(text) {
  if(typeof text!=='string'||text.length>320)return 'other'
  const words=text.normalize('NFC').toLowerCase()
  const matches=topics.filter(([,pattern])=>pattern.test(words))
  return matches.length===1 ? matches[0][0] : 'other'
}
