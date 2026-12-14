# Chi phí Phase II và hạn mức thử nghiệm Cartesia

14/12/2026 · USD trước thuế. **MEASURED RESULT:** chưa có usage, hóa đơn hoặc cuộc gọi live cho Phase II. Dự toán chính của bản dự thi giữ Conversation Relay, **44,33 USD** gross đến hết chấm hoặc **57,63 USD** với dự phòng 30%, chưa trừ credits. Dữ liệu, công thức và thời điểm đóng chấm 08:00 ICT ngày 17/02/2027 giữ theo [mô hình Phase I](../../product/economics.md) và [nguồn giá](../../references/sources/cost.md).

## Billing của lab và quyền vận hành

| Mục | Trạng thái 14/12/2026 |
|---|---|
| Tài khoản thử nghiệm | Số dư và lịch thanh toán là dữ liệu riêng. Kiểm hạn mức tại console trước khi chạy. Không tính credits chưa xác minh vào giá dài hạn. |
| Public Scale hiện hành | Trang pricing mô tả 299 USD/tháng, 8 triệu model credits/tháng và 299 USD prepaid voice agents/tháng; 38 USD/triệu model credits overage. Không áp các số trên để suy balance hay hợp đồng của founder. [Cartesia plans](https://cartesia.ai/pricing) |
| Media model credits | TTS xấp xỉ 1 credit/ký tự sau preprocessing. Ink 2/Preview 3 credit/giây audio cả manual và turns; Ink Whisper manual WebSocket 1 credit/giây audio. Mô hình tính cả khoảng im gửi đi. Cartesia tài liệu ghi lỗi request không tiêu credits, khi dùng thực phải kiểm meter với hủy giữa chừng và phản hồi thiếu. [Cartesia API pricing](https://docs.cartesia.ai/pricing) |
| Agent dollars | Dành cho Cartesia Managed Agents tính theo phút, không dùng cho lab Sonic/Ink rời. Giá công khai từ 0,03 USD/phút và phí số Cartesia khi sử dụng; cấu hình này không thuê số Cartesia. [Cartesia pricing](https://cartesia.ai/pricing) |
| Concurrency và ngân sách | Tài liệu public Scale tách 15 TTS và 60 STT đồng thời, không suy ra công suất thực hoặc quota của account hiện tại. Lab concurrency toàn cục một request, ≤30 giây audio/mẫu, không retry, ≤10.000 credits dự toán tích lũy, 0 agent dollars. Không đổi overage. [Concurrency](https://docs.cartesia.ai/use-the-api/concurrency-limits-and-timeouts) |

**Giới hạn tác nghiệp.** Chỉ đường explicit --live và operator có uỷ quyền mới chạy. Trước trial, đọc usage/expiry trên account đã chấp thuận, giữ overages tắt và xác nhận model scopes. Nếu HTTP 401/403, rate limit, kết nối lỗi hoặc hết dự toán, đóng request và dừng phiên. So actual credits trước/sau vì rate TTS chỉ xấp xỉ. Corpus live có ba câu EN/ES/VI, hai voice mỗi câu, hai lượt STT mỗi voice và một TTS hủy ở chunk đầu, tổng tối đa 19 lượt provider. Tổng 327 ký tự TTS và tối đa 960 credits STT nếu cả sáu clip để nhận dạng đều dài đúng 30 giây. Tổng dự toán bảo thủ **1.287 model credits**, còn khoảng cách tới 10.000 cho sai khác preprocessing. Phần STT 960 gồm 10 lượt Ink 2/Preview × 30 × 3 và 2 lượt Whisper × 30 × 1. Số trên là dự toán, số thực đối chiếu với usage sau khi chạy. [Lab CLI](../../../benchmarks/cartesia.mjs) · [Cartesia model billing](https://docs.cartesia.ai/pricing)

## Hai đường production ở cùng tải giả định

Nhập 2 phút billed Voice và Relay/Streams mỗi call attempt, 300 ký tự TTS, 120 giây STT Ink 2 gửi liên tục, 3 lượt LLM × 800 input/90 output với 5% lượt phụ. Dùng thước thay thế credits 38 USD/triệu cho phép phân tích **marginal** nếu mua thêm hợp lệ; overages hiện tắt. Giữ cùng AWS Lightsail với SSD đi kèm + một số local US, cố định 8,15 USD/tháng. Giả thiết không gọi outbound, transfer, không ghi/SMS, không thuê STT ngoài ở Relay. [Twilio US](https://www.twilio.com/en-us/voice/pricing/us) · [OpenAI model](https://developers.openai.com/api/docs/models/gpt-5.4-mini) · [Cartesia plans](https://cartesia.ai/pricing)

| Mỗi attempt | Relay | Media Streams + Cartesia |
|---|---:|---:|
| Twilio usage | 2 × (0,0085 + 0,0700) = 0,15700 | 2 × (0,0085 + 0,0044) = 0,02580 |
| STT/TTS | Nằm trong Relay | (300 + 120 × 3) × 38/1.000.000 = 0,02508 |
| LLM | 0,00317 | 0,00317 |
| Tổng marginal / attempted call | 0,16017 USD | 0,05405 USD |
| Marginal / phút billed gộp theo 2 phút cuộc gọi | 0,08008 USD | 0,02702 USD |
| Chi phí cố định hai kỳ + 175 cuộc đến hết chấm | 44,33 USD | 25,76 USD |
| / 125 successful calls giả định | 0,35 USD | 0,21 USD |
| / 105 verified transactions duy nhất giả định | 0,42 USD | 0,25 USD |

So sánh 25,76 USD chỉ là **ENGINEERING ASSUMPTION**, không bao gồm mua gói mới, công phát triển pipeline, thay thế setup CTS/voice, giờ vận hành hoặc nâng máy do transcoding. Lab kiểm tra bằng synthetic audio không kèm phí Twilio. Mỗi completion hội thoại tính một lần mỗi call, kể cả trả đúng trạng thái/từ chối. Mỗi transaction tính theo operation ID đã commit và xác minh. Gọi lại sau đứt cuộc là attempt mới có cước thoại, lookup hiện tại có thể không cần LLM ghi; chi phí giao dịch chia theo số giao dịch duy nhất, giữ toàn bộ chi phí ca failed/safe escalation ở tử số.

## Sensitivity và kinh tế sau credits

- **Phút và độ dài lời nói.** Thêm 1 phút billed trên cả hai meter cho 175 cuộc làm tăng 13,74 USD bên Relay hoặc 2,26 USD Twilio bên Streams. 60 giây STT thêm ở Ink 2 làm tăng 1,20 USD cho 175 cuộc. Thêm 100 ký tự TTS/cuộc tăng khoảng 0,67 USD cho 175 cuộc. Giá audio chưa gồm chi phí bên người gọi quốc tế. Meter từng thành phần có thể khác số phút cuộc gọi.
- **Gói và tính bền vững.** Tại 600 cuộc/tháng, Relay marginal + hạ tầng thô khoảng 104,25 USD, Streams với chi phí phân bổ theo credit khoảng 40,58 USD. Nếu phải mua nguyên gói Scale để phục vụ desk này, thay phần phân bổ model credits bằng 299 USD/tháng thì Streams khoảng 324,53 USD/tháng. Mọi cuộc trong giả định đều nằm trong allotment. Break-even riêng công phát triển cần số liệu thực. Ở cấu hình đơn giá giả thuyết, 0,13120 USD/attempt là chênh Twilio, 0,02508 USD/attempt là mức quy đổi Cartesia, và chi phí biên giảm khoảng 0,10612 USD/attempt nếu desk có thể chia sẻ credits. Giữ dự toán GTM đầy đủ overhead, phí tích hợp và phương pháp biên gộp trong [docs/product/go-to-market.md](../../product/go-to-market.md).
- **Recovery/handoff.** Lượt redial 2 phút tốn khoảng 0,157 USD Voice + Relay trước model. Human escalation 3 phút với đơn giá minh họa 30 USD/giờ làm tăng 1,50 USD/ca trước telephony transfer; 50 ca/tháng là 75 USD. Chưa có connector người trực, nên mô phỏng bằng operator read ticket qua pipeline riêng; đo tải thật riêng với lab. [GTM](../../product/go-to-market.md)
- **Account và judging.** Twilio promo 25 USD theo Rules hết hạn trước judging, cũng không dùng cho Cartesia/hosting/model ngoài Twilio. Trial thường không có Relay. Dự phòng trả phí là một quyết định riêng. Cuối kỳ đối soát billable minutes, token, credit/agent dollars, attempts, recovery, xác minh giao dịch, p95, size DB và cho phép judge thử tới hết chấm. [Official Rules](https://twilio.devpost.com/rules) · [Devpost resources](https://twilio.devpost.com/resources)
