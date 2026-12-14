# Chi phí PourShift từ demo đến pilot

14/12/2026 · USD, trước thuế, DNS, snapshot, lưu lượng vượt gói và phí phát sinh theo tài khoản. **Dự toán cơ sở từ trước nộp đến hết chấm: $44,33; dự phòng 30%: $57,63; ngân sách đề xuất $60.** Phần để duy trì từ sau khi nộp tới lúc hết chấm là $24,17 trước dự phòng. Mô hình không trừ credits vì chưa xác minh được số dư hoặc quyền sử dụng. Đây là **ENGINEERING ASSUMPTION**, chưa có hóa đơn, kết quả load test trên hosting hoặc quyền chi tiêu được xác nhận. [Sổ nguồn giá và điều kiện](../references/sources/cost.md)

## Phương án triển khai và điều gì khiến chi phí tăng

| Hạng mục | Chọn cho bản dự thi | Lý do và điểm phải đo |
|---|---|---|
| Twilio, voice runtime | Một số standard local US inbound, `<ConversationRelay>` trên WSS. Speech recognition, tổng hợp và điều phối lượt qua Relay. Trả lời bằng mẫu đã xác định cho readback, xác nhận, kết quả và tra biên nhận. | Đội tự quản trạng thái nghiệp vụ và ngắt luồng theo sự kiện, tích hợp thoại nhanh hơn tự ghép audio, model và buffering. Đo turn latency, barge-in và số phút Relay thực tính phí. Phương án khác gồm Agent Connect để dùng tích hợp runtime do Twilio hỗ trợ, Media Streams để kiểm soát audio, và Elastic SIP khi có ràng buộc tổng đài. [Twilio Resources](https://twilio.devpost.com/resources) · [Conversation Relay](https://www.twilio.com/docs/voice/conversationrelay) |
| Runtime, model, structured output | Node 22 và một tiến trình HTTP/WSS. Pin OpenAI `gpt-5.4-mini-2026-03-17`, gọi Responses API với JSON Schema ở lượt cuối đã ổn định cần hiểu ngôn ngữ. Nhận partial cho điều phối lượt, chỉ parse đề nghị hội thoại khi cần. | Một nguồn xác minh sau ghi, không để LLM giữ state có hiệu lực. Lọc câu tra cứu/xác nhận đã phân loại được vào bộ xử lý xác định. Refusal, timeout, mơ hồ hoặc schema không hợp lệ dẫn tới làm rõ hoặc chuyển người. Chỉ thử model/nền tảng thay thế sau khi đo sai lệch giao dịch và latency trên cùng mẫu. [Model snapshot](https://developers.openai.com/api/docs/models/gpt-5.4-mini) · [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) |
| Transaction runtime, DB | Logic nghiệp vụ và SQLite trong cùng dịch vụ. Chỉ ghi sau xác nhận hợp lệ, giữ receipt và đọc lại trạng thái theo giao thức. Khi có nghi ngờ ghi đã xong, tra kết quả theo mã thao tác; không retry write. | Đọc lại nội bộ ít tăng usage dịch vụ. Giảm số thành phần để vận hành trước khi thi. Khi hệ thống nguồn là phần mềm dispatch thật, đơn vị tích hợp và chi phí đối soát phải được tính riêng. |
| Frontend, observability, hosting | AWS Lightsail Linux, gói IPv4 7 USD/tháng, SSD 40 GB đi kèm. Caddy xử lý HTTPS/WSS. Inspector chạy riêng, chỉ đọc. | Một máy có thể gián đoạn khi deploy. Kiểm tra đĩa, bộ nhớ, latency và khả năng khôi phục. [AWS Lightsail pricing](https://aws.amazon.com/lightsail/pricing/) · [Runbook](../operations/infrastructure.md) |
| Testing | `node --test` và benchmark offline qua script repo. Cổng duyệt riêng dành cho test cuộc gọi thật, trạng thái sau gián đoạn và đối chiếu CDR/usage. | Replay fixture không đốt phút điện thoại hoặc model. Chỉ bộ test live cần các khoản này. Đánh dấu rõ metric nào chỉ đo đường text/fixture và metric nào thu từ điện thoại thật. |

**So sánh giá đường thoại.** Media Streams hiện niêm yết $0,0044/phút, cộng inbound $0,0085/phút, tổng $0,0129 trước STT/TTS, tính toán audio và thời gian tích hợp. Chênh lệch thuần so với Relay là $0,0656/phút. Ở 350 phút thoại trong kịch bản cơ sở, chênh lệch tối đa trước khi mua/gắn STT/TTS là $22,96. Giá đó chưa đủ để kết luận phương án tự tích hợp rẻ hơn khi tính noise, interruption, recovery, thời gian phát triển và chi phí vận hành. Chưa có quote phù hợp để so chi phí Agent Connect hoặc Elastic SIP cho đúng cấu hình này. [Twilio US Voice Pricing](https://www.twilio.com/en-us/voice/pricing/us)

## Bảng giá, hạn credits và thời gian chấm

| Meter | Giá cơ sở |
|---|---:|
| Twilio US standard local number | $1,15/tháng |
| PSTN US local inbound | $0,0085/phút billed |
| Conversation Relay, dòng riêng trên invoice | $0,07/phút billed |
| OpenAI GPT-5.4 mini standard input / output | $0,75 / $4,50 mỗi triệu token |
| Lightsail micro_3_0, Linux có IPv4 | $7/tháng gồm 40 GB SSD |
| Hosting, storage và số điện thoại, tổng cố định | $8,15/tháng trước thuế |

Relay gộp phần xử lý speech của cấu hình dự kiến. Phút Voice sử dụng dữ liệu billed đã làm tròn theo Twilio, không lấy tổng giây toàn bộ cuộc gọi chia 60 để lập hóa đơn. Đo số phút Relay theo meter Relay khi có hóa đơn. Mô hình đặt cùng thời lượng cho hai meter để dự toán, trong thực tế Relay có thể kết thúc trước PSTN. [Twilio US Voice Pricing](https://www.twilio.com/en-us/voice/pricing/us) · [Twilio Conversational AI Pricing](https://www.twilio.com/en-us/products/conversational-ai/pricing) · [Twilio Usage Reconciliation](https://www.twilio.com/docs/voice/resolve-call-log-usage-discrepancies) · [OpenAI Model Pricing](https://developers.openai.com/api/docs/models/gpt-5.4-mini) · [AWS Lightsail pricing](https://aws.amazon.com/lightsail/pricing/)

- **Twilio promo.** Tối đa một mã $25 cho mỗi entrant đủ điều kiện đã đăng ký, cấp khi còn suất, chỉ dùng cho project thi, không chuyển nhượng. Hạn yêu cầu 22/01/2027 12:00 PST = **23/01 03:00 ICT**, xử lý ba ngày làm việc, không cấp từ **23/12 đến 04/01** theo Rules. Mã hết hạn 25/01/2027 17:00 PST = **26/01 08:00 ICT**. Đọc điều khoản voucher thực tế nếu được cấp và kiểm ngày, hạn dùng, tiền tệ, balance trong console trước khi tính credit. [Thể lệ §4](https://twilio.devpost.com/rules) · [Resources](https://twilio.devpost.com/resources)
- **Account.** Thể lệ ghi trial 30 ngày với 75 phút miễn phí, nhưng Conversation Relay không khả dụng trên trial. Tài khoản nâng cấp/hiện có phải hoạt động và đủ điều kiện theo Rules. Promo không mua được AWS hay OpenAI. Credits từ AssemblyAI, Cartesia, nguồn được gọi là “PyAI” hoặc dịch vụ khác chưa có thông tin xác minh về dư khả dụng, hết hạn và use case. Bảng giả định không có credit, kể cả sau khi mã hết hạn trong thời gian chấm. [Thể lệ §4](https://twilio.devpost.com/rules) · [Resources](https://twilio.devpost.com/resources)
- **Uptime.** Để bản nộp khả dụng khi nộp tới **17/02/2027 08:00 ICT** = 16/02 17:00 PST, không chỉ đúng những ngày ban giám khảo dự định gọi. Rules ghi giờ bắt đầu chấm 04/02 09:00 PST, Schedule ghi 10:00 PST; lập lịch dùng mốc sớm **05/02 00:00 ICT**. Dự toán giữ hai kỳ cố định trọn vẹn cho bản dựng tháng 1–2 như khoản dự phòng, chưa cam kết cách từng vendor chốt kỳ hóa đơn. Nếu bật paid service hoặc mua số trong tháng 12, thêm một kỳ $8,15 vào dự toán bảo thủ. [Thể lệ §1 và §4](https://twilio.devpost.com/rules) · [Schedule](https://twilio.devpost.com/details/dates)

## Mô hình có thể tính lại

- **Cuộc gọi thử** là một inbound được đưa vào mẫu chi phí, gồm gọi lại, ca không đủ điều kiện và ca rớt. **Cuộc gọi thành công** là cuộc gọi có kết quả đúng theo kịch bản trước khi kết thúc, gồm trả đúng trạng thái, từ chối đúng hoặc biên nhận đúng, với một mốc đếm cho mỗi call. **Giao dịch thành công** là số thao tác dời giờ duy nhất đã ghi và kiểm chứng trong sổ, sau khi gộp retry, callback và gọi tra cứu. Nếu mẫu bằng 0, báo không xác định và giữ nguyên chi phí phát sinh.
- **Tiếng thoại và retry.** Nếu một cuộc rớt rồi gọi lại, cuộc sau có phút PSTN/Relay riêng. Bảng đã đưa cả hai vào số lượt. Hệ số phụ thêm của model chỉ mô phỏng lượt đọc cú pháp phải hỏi lại hoặc xử lý timeout. Không nhân phụ phí này vào cuộc gọi đã đếm, không tính retry write. Token được ghi từ usage của request, bao gồm output có tính phí, prompt và schema gửi lại. Tạm dùng giá standard không cache.
- **Benchmark.** Các lượt offline không phát sinh phí Twilio/OpenAI dùng làm regression. Chạy benchmark LLM qua API chỉ bằng fixture và chưa gọi thoại có chi phí riêng `số lượt thật × token theo usage × giá`. Ví dụ 120 tình huống × 3 nhánh × 3 lượt API như baseline có 1.080 request, với 800 input/90 output mỗi request là $1,09 trước retry. Bảng dưới gồm các lượt PSTN test đã dự kiến, chưa cộng đợt benchmark LLM tùy chọn này. Lượt test thoại từ máy người gọi có thể phát sinh cước quốc tế phía người gọi.

```javascript
function cost({ pre, post, p, r, t, input, output, extra, calls, tx }) {
  const fixedPerPeriod = 1.15 + 7;
  const perAttempt = 0.0085 * p + 0.07 * r
    + t * (1 + extra) * (0.75 * input + 4.50 * output) / 1_000_000;
  const before = fixedPerPeriod + pre * perAttempt;
  const throughJudging = fixedPerPeriod + post * perAttempt;
  const total = before + throughJudging;
  return { perAttempt, before, throughJudging, total, reserve: total * 1.3,
    perSuccessfulCall: calls ? total / calls : null,
    perVerifiedTransaction: tx ? total / tx : null };
}
const common = { pre: 75, post: 100, p: 2, r: 2, t: 3,
  input: 800, output: 90, extra: 0.05, calls: 125, tx: 105 };
const low = { pre: 40, post: 40, p: 1, r: 1, t: 2,
  input: 500, output: 60, extra: 0.02, calls: 60, tx: 45 };
const stress = { pre: 150, post: 400, p: 4, r: 4, t: 5,
  input: 1200, output: 160, extra: 0.10, calls: 310, tx: 260 };
console.table([low, common, stress].map(cost));
```

| Kịch bản | PSTN pre/post | Phút mỗi meter / lượt | Thành công call/txn | Trước nộp | Sau nộp đến hết chấm | Tổng | Gồm 30% dự phòng | / call thành công | / giao dịch đã kiểm chứng |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Thấp | 40/40 | 1 | 60/45 | $11,34 | $11,34 | $22,69 | $29,49 | $0,38 | $0,50 |
| Cơ sở | 75/100 | 2 | 125/105 | $20,16 | $24,17 | $44,33 | $57,63 | $0,35 | $0,42 |
| Tải cao | 150/400 | 4 | 310/260 | $56,59 | $137,31 | $193,90 | $252,07 | $0,63 | $0,75 |

**Độ nhạy từ cơ sở.** Một phút billed thêm trên cả hai meter cho toàn bộ 175 cuộc làm tăng $13,74. Gấp đôi token đầu vào lẫn đầu ra chỉ thêm khoảng $0,55 với số lượt giả định. Nếu còn 70 giao dịch xác minh thành công ở cùng budget, chi phí tăng từ $0,42 lên $0,63/giao dịch. Nếu cần gói $12 thay cho $7, compute sẽ thêm $10 trong dự toán hai kỳ. Kịch bản $60 là dự phòng cho tải cơ sở, không phải trần chịu được tải cao. Cần duyệt dự toán theo lưu lượng hoặc xác nhận nguồn bù nếu lưu lượng vượt dự báo. [AWS Lightsail pricing](https://aws.amazon.com/lightsail/pricing/)

## Vận hành, storage và kiểm soát chi phí

1. Trước nộp, cấu hình health check HTTP xác minh DB mở và chỉ ping readiness nội bộ. Sau restart, kiểm truy vấn đọc/ghi demo, mã biên nhận cũ và đường gọi qua Relay. Theo dõi từ khi nộp tới hết chấm và thử một cuộc PSTN có phép khi cần xác nhận đầu cuối. Không deploy thay tiến trình đang chạy khi có cuộc gọi hoặc trong giờ đánh giá đã biết. Kiểm tra lại PSTN và Relay sau bất kỳ đổi cấu hình nào. [AWS và probe nội bộ](../operations/infrastructure.md)
2. Theo dõi dung lượng DB, phút thoại, token, p95 và lỗi. Không lưu transcript, thông tin định danh hoặc mã xác nhận trong log. Đặt hạn lưu riêng cho log và sổ giao dịch. Snapshot Lightsail tùy chọn có phí riêng. Kiểm bản sao SQLite nhất quán và thử restore. [SQLite Online Backup](https://www.sqlite.org/backup.html)
3. Đối chiếu mỗi ngày với Twilio Usage Records, usage OpenAI và AWS Billing. Mức đề xuất báo nội bộ là 50/75/90% của dự toán $60. Ở 75%, dừng test nội bộ có phí và điều tra bất thường trước khi ưu tiên ngân sách chấm. Tôn trọng yêu cầu cung cấp demo cho giám khảo tới hết chấm, chuẩn bị nguồn dự phòng trước khi nộp và ghi link thử nghiệm chính thức. Usage trigger và project/tool spend caps có độ trễ, không dùng làm cơ chế duy nhất. Giới hạn model token/inference trên lượt, xử lý silence và kết thúc phiên lặp lại không có tiến triển; không gây thêm xung đột hoặc hạn chế các kịch bản đánh giá đã công bố. [Thể lệ §4](https://twilio.devpost.com/rules) · [Twilio Usage Triggers](https://www.twilio.com/docs/usage/api/usage-trigger) · [OpenAI Project Limits](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)

## Chi phí lâu dài và cách khớp với GTM

**GTM dự trù khác tầng chi phí.** [Kế hoạch GTM](go-to-market.md) dùng $0,18/cuộc để dự trù AI/thoại và hỗ trợ biên nhẹ, $75/desk-tháng cho vận hành phân bổ. Mô hình hạ tầng demo cho ra $0,1602/cuộc ở hai phút, cộng $8,15/tháng hạ tầng. Chênh $0,0198/cuộc ở mức $0,18 chỉ đủ khoảng $11,90/tháng ở 600 lượt, tương đương khoảng 24 phút hỗ trợ có tải $30/giờ. Thời gian QA, escalations và thao tác đi cùng shadow cần đo riêng. Hàng tháng 600 lượt, 390 giao dịch xác minh, hạ tầng theo cơ sở khoảng $104,25 (~$0,27/giao dịch); GTM đủ chi phí giả định là $183 (~$0,47/giao dịch). Mục tiêu biên gộp 60% cần khoảng $458/tháng theo chi phí GTM. Trần giá trị tiết kiệm thời gian giả định chỉ $390, nên phải chứng minh doanh nghiệp tránh được tổn thất thực hoặc giảm chi phí để có lợi nhuận.

**Onboarding và phát sinh thật.** Shadow một desk bằng export đơn giản giả định 12–24 giờ kỹ thuật. Ở đơn giá minh họa $100/giờ là $1.200–2.400 một lần, cộng thời gian producer. Tách chi phí thiết kế policy, vendor sandbox/quyền đọc ghi, phiên bản adapter, hỗ trợ và xử lý các ca cần dispatcher. Khi chạy solo demo, không tính phần này vào hóa đơn cloud. Khi báo giá pilot, đưa vào phí tích hợp hoặc phân bổ theo thời hạn nhận được giá trị. Chi phí observability ngoài log/metrics gốc, backup ngoài hosting, phí compliance và nâng lên DB đa instance hiện là **UNVERIFIED CLAIM** về giá trị/giá và chưa đưa vào biên gộp. Trước khi nhân tải, xác minh RPO/RTO thực tế và năng lực chịu lỗi theo yêu cầu khách hàng. Cơ chế phục hồi cuộc gọi trong SQLite một instance không thay thế HA.
