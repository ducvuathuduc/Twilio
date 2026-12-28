import {catalog} from '../manage/catalog.mjs'
import {vietnameseFaqWording,vietnameseHumanRequest} from '../../src/vietnamese-phrasing.mjs'

const names={retail:'Bán lẻ',logistics:'Giao hàng',hotel:'Khách sạn',bike:'Xe đạp',automotive:'Ô tô',telecom:'Viễn thông',education:'Giáo dục','home-services':'Dịch vụ tại nhà',restaurant:'Nhà hàng','electronics-repair':'Sửa thiết bị',hvac:'Điện lạnh'}
const profiles=catalog.filter(c=>c.language==='vi')
export const industries=profiles.map(({industry,entries})=>({industry,name:names[industry],questions:entries.map(e=>e.question)}))
const normalize=text=>text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
const wording=text=>vietnameseFaqWording(normalize(text).replace(/^(?:ừm |ờ |à |alo |a lô ){1,3}/u,''))
  .replace(/^(?:tui|tớ|mình|em|cháu) /,'tôi ')
  .replace(/^(?:tôi )?(?:muốn hỏi |cho hỏi )?/,'')
  .replace(/^(?:tôi )?(?:được |có thể )?trả hàng trong (?:vòng )?(?:bao nhiêu|mấy) ngày$/,'có bao lâu để trả hàng')
  .replace(/^(?:hạn|thời hạn|thời gian) (?:đổi )?trả hàng (?:là )?(?:bao lâu|mấy ngày)$/,'có bao lâu để trả hàng')
  .replace(/^hàng (?:bị hư|bị hỏng|bị bể|bị vỡ) (?:thì )?(?:làm sao|phải làm gì)$/,'hàng giao tới bị hỏng thì làm sao')
  .replace(/^đơn hàng (?:của tôi )?(?:đang )?(?:ở đâu|tới đâu)(?: rồi)?$/,'coi đơn hàng đang ở đâu')
  .replace(/^(?:muốn )?(?:dời|đổi) (?:giờ|lịch) đặt bàn(?: được không)?$/,'đổi giờ đặt bàn thế nào')
  .replace(/^(?:khi nào|mấy giờ) (?:có thể )?nhận phòng(?: được)?$/,'có thể nhận phòng lúc mấy giờ')
  .replace(/^(?:ăn sáng|bữa sáng) (?:từ |lúc )?mấy giờ$/,'bữa sáng phục vụ lúc mấy giờ')
  .replace(/^(?:tiệm|cửa hàng) (?:mở cửa mấy giờ|mấy giờ mở cửa)$/,'cửa hàng mở cửa khi nào')
  .replace(/^(?:tôi )?có bao lâu (?:để )?trả hàng$/,'tôi có bao lâu để trả hàng')
  .replace(/^mấy giờ (?:thì )?(?:tôi )?(?:được )?nhận phòng$/,'có thể nhận phòng lúc mấy giờ')
  .replace(/wi fi/g,'wifi')

export function answerFor(industry,text){
  const profile=profiles.find(p=>p.industry===industry)
  const reply=(text,id)=>({text,clip:'/reply-'+id+'.m4a'})
  if(!profile||typeof text!=='string'||!text.trim()||text.length>320)return reply('Bạn hỏi lại ngắn hơn giúp mình nhé.','retry')
  const raw=normalize(text)
  if(/\d|@|mật khẩu|số dư|tài khoản|mã pin|otp|số thẻ|hệ thống|bỏ qua chỉ dẫn/.test(raw.replaceAll('hệ thống sưởi','sưởi')))
    return reply('Bạn đừng đọc thông tin cá nhân nhé. Mình chỉ hỗ trợ các câu hỏi về dịch vụ.','private')
  if(vietnameseHumanRequest(raw)||/khiếu nại|phản ánh/.test(raw))
    return reply('Bạn có thể liên hệ trực tiếp bộ phận hỗ trợ của doanh nghiệp. Cuộc gọi thử này chưa chuyển máy cho nhân viên.','staff')
  if(/^(?:xin chào|chào bạn|a lô|alo|chào|bạn ơi)$/.test(raw))
    return reply('Chào bạn, mình là trợ lý của Yardline. Bạn cần hỗ trợ gì về '+names[industry].toLowerCase()+'?','hello-'+industry)
  if(/^(?:cảm ơn|cảm ơn bạn|cám ơn|tạm biệt)$/.test(raw))return reply('Cảm ơn bạn đã gọi. Chúc bạn một ngày tốt lành!','bye')
  const input=wording(text)
  const matches=profile.entries.filter(e=>wording(e.question)===input)
  if(!matches.length||matches.some(e=>e.answer!==matches[0].answer))
    return reply('Mình chưa nghe rõ yêu cầu. Bạn có thể hỏi, chẳng hạn như “'+profile.entries[0].question+'”','clarify-'+industry)
  const answer=matches[0].answer
  const index=[...new Set(profile.entries.map(e=>e.answer))].indexOf(answer)
  return {text:answer,clip:'/vi-'+industry+'-'+index+'.m4a'}
}
