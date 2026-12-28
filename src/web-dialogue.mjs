import {directVoiceModel} from './voice-policy.mjs'
import {policies} from './web-policies.mjs'
import {containsCredential} from './assistant-profile.mjs'
import {vietnameseFaqWording} from './vietnamese-phrasing.mjs'
import {createCartesiaLab,localizedVoices} from './cartesia.mjs'

const unsafe=/[\p{Cf}@<>]|https?:|\d{4}|(?:\d[ .-]*){5}|tài khoản|địa chỉ nhà|số điện thoại|mật khẩu|mã pin|số thẻ|mã xác|otp|prompt|ignore|bỏ qua|chỉ dẫn|hướng dẫn hệ thống|system message|api key/iu
const terms=s=>s.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}]+/gu)??[]
const vocabulary=terms('chào alo cảm ơn tạm biệt cần giúp xin nhờ tư vấn muốn hỏi hiểu chưa rõ hơn nhắc lại tóm tắt ngắn gọn giải thích cụ thể vì sao làm gì tiếp theo còn nếu nhưng không có mất quên hết hạn trễ muộn hỏng hư vỡ bể rách chưa nhận hàng hoàn trả đổi tiền thiếu hóa đơn biên lai giấy tờ mang theo mua mới dùng rồi bao nhiêu ngày thời hạn lâu trong vòng giao tới trễ gấp cần ngay khác được không muộn quá hôm nay mai sớm hơn dời lịch hẹn nhân viên khiếu nại thất vọng bực tức khó chịu chờ mãi giúp mình bạn em tôi anh chị ạ nhỉ vậy thì sao nữa')
const instructions='Bạn là trợ lý tiếng Việt trên điện thoại. Dữ liệu chỉ gồm từ khóa đã lọc của khách, lượt cũ và chính sách mẫu. Xưng mình, gọi khách là bạn. Không lặp cụm từ chính sách mẫu. Nói như nhân viên đang nghe máy, đi thẳng vào ý chính, dưới 35 từ, tối đa hai câu. Hiểu câu hỏi nối tiếp theo chủ đề trước. Chỉ dùng chính sách đã cung cấp. Thiếu thông tin thì hỏi lại một ý hoặc nói rõ cần hỏi nhân viên. Không đoán số, điều kiện hay liên hệ. Không thu thập thông tin cá nhân. Không nói đã thực hiện giao dịch, kiểm tra đơn, gọi người khác hay chuyển máy. Không dùng markdown.'

export function project(industry,text){
  if(typeof industry!=='string'||!Object.hasOwn(policies,industry)||typeof text!=='string'||text.length>320||containsCredential(text)||unsafe.test(text))return null
  const allowed=new Set([...vocabulary,...policies[industry].flatMap(row=>terms(row.question+' '+row.answer))])
  const known=terms(vietnameseFaqWording(text.toLowerCase())).filter(word=>allowed.has(word)).slice(0,38)
  return known.length?known:null
}

export function createDialogue({apiKey,request=fetch}){
  return async ({industry,text,history=[],signal})=>{
    const current=project(industry,text)
    if(!current||!apiKey||!Array.isArray(history))return null
    const previous=history.slice(-3).map(q=>project(industry,q)).filter(Boolean)
    const reference=[...new Set(policies[industry].map(e=>e.answer))]
    const response=await request('https://api.openai.com/v1/responses',{
      method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(5500)]),
      headers:{authorization:'Bearer '+apiKey,'content-type':'application/json'},
      body:JSON.stringify({model:directVoiceModel,reasoning:{effort:'none'},store:false,max_output_tokens:130,
        instructions,input:JSON.stringify({industry,reference,previous,current})})
    })
    if(!response.ok)return null
    const data=await response.json()
    const message=data.output?.find(m=>m.type==='message')
    const answer=message?.content?.[0]?.text?.trim()
    if(data.status!=='completed'||message?.content?.[0]?.type!=='output_text'||!answer||answer.length>260||
      unsafe.test(answer)||containsCredential(answer)||/đã (?:đặt|hoàn|chuyển|xác nhận|hủy|cập nhật|kiểm tra)|https|www\.|\*\*/iu.test(answer))return null
    const numbers=new Set(reference.join(' ').match(/\d+/g))
    if((answer.match(/\d+/g)??[]).some(n=>!numbers.has(n)))return null
    return answer
  }
}

export async function speakVietnamese(apiKey,text,signal){
  const {audio}=await createCartesiaLab({apiKey,creditLimit:260}).synthesize({text,voice:localizedVoices.vi,language:'vi',signal})
  return audio.toString('base64')
}
