// Apply local aliases only to complete question phrases. Preserve names,
// quantities, negation and conditions in the rest of the utterance.
export function vietnameseFaqWording(text) {
  return text
    .replace(/^(?:dạ |ạ )?(?:cho (?:tôi|tớ|tui|mình|em|cháu) hỏi |xin hỏi )/u, '')
    .replace(/^dạ /u, '')
    .replace(/ (?:ạ|nhỉ|nha|nhé|hè)$/u, '')
    .replace(/ (?:rứa|vậy)$/u, '')
    .replace(/^(?:làm|nàm) (?:sao|răng)(?= )/u, 'làm sao')
    .replace(/ (?:lúc|núc) mấy giờ(?!\p{L})/gu, ' lúc mấy giờ')
    .replace(/ (?:ở đâu|ở mô)$/u, ' ở đâu')
    .replace(/ (?:thế nào|thế răng)$/u, ' thế nào')
    .replace(/ (?:hông|hổng)$/u, ' không')
}

// Limit l/n recovery to the complete phrase naming a live support person.
// This stays out of account details, place names and any write workflow.
export function vietnameseHumanRequest(text) {
  return /^(?:dạ(?: *[,])? )?(?:(?:cho|giúp) (?:tôi|tớ|tui|mình|em) |(?:tôi|tớ|tui|mình|em) muốn )?(?:gặp|(?:nói|lói) chuyện với|chuyển (?:máy|cuộc gọi) (?:cho|sang)) (?:một )?(?:nhân viên|người thật|quản lý|tổng đài viên)(?: với| ạ| nhé| nha| á| được không| được hông| được hổng)?$/u.test(text)
}
