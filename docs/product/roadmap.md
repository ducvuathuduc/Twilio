# Lộ trình kỹ thuật PourShift

**17/12/2026 · II.6** · Đã cấu hình một số Twilio Voice tại Mỹ và triển khai staging trên Lightsail. Nhánh thử dùng Media Streams hai chiều, Ink, Astra, Sonic và sổ SQLite tổng hợp. Thử WebRTC qua Twilio thực đã qua PIN, dừng trước lệnh đầu tiên. [Chứng cứ và giới hạn](../evidence/releases/phase-ii-6.md) có ưu tiên cao hơn lịch sử bên dưới.

1. Kiểm tra cuộc gọi tiếng Anh với người thử đồng ý, ngắt lời khi đang đọc West rồi chỉ đổi East. Đọc độc lập cả hai đơn và cùng biên nhận qua cuộc gọi thứ hai. Lưu kết quả đạt lẫn lỗi, tách độ trễ ở gateway khỏi âm thanh phía nghe. Không quay hoặc thu âm nếu chưa có quyền.
2. Dùng [ma trận 25 nhóm](../specs/voice-exceptions.md) để mở rộng sau lần thành công đầu tiên. Chia nhóm theo ngôn ngữ người thử tự khai, độ ồn, sửa ý và gián đoạn. Chưa có đủ căn cứ cho giọng vùng miền, nói lắp hoặc giọng chồng. [Đánh giá điều kiện âm thanh](../evidence/voice/cartesia.md).
3. Chuẩn bị phiên chấm có hạn mức riêng và đủ quyền truy cập. Quay cảnh điện thoại thật trong 10–15 giây đầu, tiếp đến màn hình xác minh biên nhận, vai trò Twilio và giới hạn thử nghiệm. [Kịch bản tiếng Anh](../hackathon/submission.md) · [Đối chiếu giám khảo](../hackathon/judging-evidence.md).

Hạn nộp nội bộ là **23:00 ICT ngày 24/01/2027**. Hạn chính thức là **08:00 ICT ngày 26/01/2027**. Khoảng 33 giờ giữa hai mốc dành cho sự cố truy cập, video hoặc submission. Phải giữ số Twilio và demo truy cập được tới **08:00 ICT ngày 17/02/2027**, thời điểm Official Rules kết thúc chấm. [Thể lệ §1, §4](https://twilio.devpost.com/rules)

## Điểm xuất phát ngày 13/12/2026

Scaffold Node.js 22 và SQLite đã có lát cắt engine/compiler chạy cục bộ. Lần chạy đầu ghi nhận 108 kịch bản replay ngữ nghĩa trên dữ liệu tổng hợp. VTE và B+ cùng đạt 108/108, hai ablation có 24 và 2 ca thực thi ý định cũ. Bộ lọc ngôn ngữ mới chỉ cho qua 7/28 đề nghị hợp lệ trên tập giữ lại. Cần khóa lại kết quả theo bản nộp. Chưa có kết quả xác nhận cho audio, LLM thực, PSTN, triển khai public, quyền truy cập tài khoản, giá trị tại pilot hoặc willingness to pay. Việc các docs đã có thiết kế không thay đổi trạng thái của từng gate. [Kết quả replay](../../benchmarks/RESULTS.md), [Đặc tả benchmark](../specs/benchmark.md)

Luồng ưu tiên gồm một số Twilio inbound, Conversation Relay, signed webhook và WSS, đầu vào cuối lượt qua grammar và GPT-5.4 mini với structured output strict khi cần. Policy quyết định quyền ghi của một lần chuyển giờ cho đơn đang chờ trong SQLite. CLI inspect chỉ đọc dữ liệu của tiến trình demo. Cảnh chốt giữ West, thay lịch East, ngắt cuộc gọi sau commit và tra cứu biên nhận từ cuộc gọi mới sau xác thực. [Đặc tả giao dịch](../specs/transaction-protocol.md), [Kịch bản dự thi](../hackathon/submission.md)

## Lập ngược từ hạn nộp

| Mốc ICT | Kết quả phải có vào cuối giai đoạn | Kiểm tra để đi tiếp |
|---|---|---|
| **13–18/12/2026** | Chốt một workflow PourShift và quyết định nguồn gốc tài sản. Đọc sổ đối thủ và nguồn công khai của ngành. Lập kế hoạch quyền Twilio/OpenAI/hosting và ngân sách có chủ. | Xác nhận luật §4, track, đại diện và quyền công bố. Có ít nhất một nguồn quy trình độc lập với giả thuyết team. Ghi rõ tần suất và WTP còn chưa có. Ưu tiên yêu cầu promo credit nếu founder tự thực hiện. [Thể lệ](https://twilio.devpost.com/rules), [Resources](https://twilio.devpost.com/resources) |
| **19–25/12/2026** | Thử một số Twilio thật nối tới bản tối thiểu. Hoàn tất kết nối signed HTTPS/WSS, final prompt, barge-in, DTMF và một lời đáp real-time. Chốt rule xác nhận và thứ tự sự kiện khi ngắt. | Hai cuộc gọi ngoài local trên account có quyền dùng Conversation Relay. Trace che dữ liệu chứng minh nhận final prompt, interrupt, DTMF, và từ chối kết nối có chữ ký sai trong test sở hữu. Nếu chỉ local, giữ gate PSTN mở. |
| **26/12/2026–05/01/2027** | Hoàn thành MVP demo giao dịch. Grammar và LLM strict tạo đề nghị có schema. Chạy West/East với CLI quan sát. Triển khai thử với volume bền vững nếu quyền và ngân sách đã được duyệt. | Tách kết quả local, OpenAI live và PSTN. Bản kiểm chứng tối thiểu có East đổi đúng một lần, West giữ nguyên, phiên bản cũ bị vô hiệu, gọi lại đọc được biên nhận, restart giữ dữ liệu. Quyền nhà cung cấp và dự phòng chi phí cần có sớm vì Twilio không xử lý promo trong kỳ nghỉ. [Resources](https://twilio.devpost.com/resources) |
| **06–12/01/2027** | Chốt benchmark semantic, đối chứng B+, ablation tách từng cơ chế, và security review. Kiểm thử gián đoạn trước/sau commit, retry và reconnect. Bắt đầu thu quan sát từ cuộc gọi thật của bản deploy. | Lưu SHA, hash fixture, raw report và oracle; truy các case fail. Tách bằng chứng semantic, LLM thực và audio/PSTN. Không đưa kết quả có lỗi quyền, stale commit, duplicate hoặc success giả vào bản trình diễn. |
| **13–18/01/2027** | Chốt deployment, giọng thoại, test từ số ngoài máy dev, hướng dẫn judge và rehearsal đầu. Kiểm tra ngân sách đủ đến hết kỳ chấm. | Hai người diễn/nghe độc lập xác nhận kịch bản, nguồn hiển thị CLI khớp DB. Kiểm tra restart và phục hồi với backup DB. Test từ ngoài tài khoản dev. Từ 18/01 khóa phạm vi và thu thử tối thiểu một video hợp lệ. |
| **19–24/01/2027** | Quay bản 170 giây, hoàn chỉnh repo, license, Devpost bằng tiếng Anh và hướng dẫn test. Regression trên đúng commit chuẩn bị nộp. | Public YouTube chạy trong phiên đăng xuất, repo chứa license nhận diện, số thử được xác nhận từ bên ngoài. Chốt hoặc nộp bài lúc **23:00 ngày 24/01**. Founder sở hữu hành động đăng công khai/nộp. |
| **25/01–26/01/2027 08:00** | Dùng buffer xử lý sự cố đã phát hiện và hoàn tất đăng nếu cần. | Xác nhận trạng thái submission đã nộp và ghi thời điểm/phiên bản. Giữ artifact phù hợp §5 sau cutoff. [Thể lệ §5](https://twilio.devpost.com/rules) |
| **26/01–17/02/2027 08:00** | Vận hành demo dùng dữ liệu tổng hợp và đọc lại biên nhận sau sự cố. | Người trực có quy trình kiểm tra đường gọi, quota/billing, health và hàng đợi fixture. Giữ một bản deploy và có hướng khôi phục cùng commit nếu hạ tầng lỗi. |

## Điều kiện tài nguyên và giảm phạm vi

- **Founder solo là giả định kế hoạch.** Dự kiến 12–15 giờ tập trung mỗi tuần trong khoảng sáu tuần. Backlog trước nộp ước tính 55–77 giờ còn lại, chưa tính thời gian đợi tài khoản, tiền và phản hồi. Các nhãn Founder, Engineering, QA và Growth chỉ là trách nhiệm. Một người có thể làm nhiều vai, reviewer ngoài cần đặt lịch sớm. Khi còn dưới khoảng 55 giờ, cắt CLI giao diện nâng cao, outbound route, báo cáo trực quan, biến thể ngành và tối ưu chỉ số phụ. Giữ đúng một số, một luồng thao tác và một audio/video pass qua cuộc gọi thật.
- **Hạ tầng và tiền.** Trước khi mua số, nâng cấp, tạo tài nguyên trả phí hoặc nhúng API key vào deploy, founder phải chấp thuận nhà cung cấp, chủ tài khoản, quyền chi và mức trần tổng gồm chi phí tới 17/02. Tách dự toán build/rehearsal, hosting/volume trong kỳ chấm, phút thoại và model, thuế/biến động. Dùng [mô hình chi phí](economics.md) và số dư thực tế làm đầu vào. Chỉ tính promo sau khi đã nhận và kiểm tra điều kiện sử dụng. Hạn yêu cầu promo là 03:00 ICT ngày 23/01; không lấy đó làm mốc mua số. [Thể lệ §4](https://twilio.devpost.com/rules), [Resources](https://twilio.devpost.com/resources)
- **Mốc thiếu quyền 25/12.** Nếu chưa có Twilio đang hoạt động, số PSTN hoặc HTTPS/WSS, tiếp tục engine, replay và kịch bản local. Founder quyết định khoản chi và khắc phục quyền trước bản tích hợp 05/01. Agent Connect chỉ đáng xem xét nếu thử nghiệm xác nhận có thể dùng ngay cùng bằng chứng real-time, DTMF và ngắt lời mà không làm trễ đường găng. Bản ghi local được gắn nhãn rehearsal. Thiếu cuộc gọi thật ở mốc khóa 18/01 khiến gate Demo/Compliance giữ trạng thái chưa đạt.
- **Mốc correctness 12/01.** Khi có ghi sai, stale, duplicate, lộ dữ liệu hoặc báo thành công giả, khóa đường ghi; sửa nguyên nhân, tái hiện và yêu cầu reviewer kiểm lại. Nếu ba lần tái hiện thất bại cùng nguyên nhân, dừng lặp và cập nhật quyết định. Có thể thu hẹp tập câu hỗ trợ theo grammar nếu UX và demo vẫn hợp lệ. Nếu PIN, quyền, ngắt lời hoặc xác nhận bị vô hiệu có lỗi, luồng ghi live chưa đủ điều kiện nộp.
- **Pilot sau cuộc thi.** Chuẩn bị phỏng vấn, test giá và thỏa thuận shadow độc lập với hạn hackathon. Liên hệ producer, chia sẻ tài liệu, dùng dữ liệu và chạy pilot cần founder đồng ý phạm vi tương ứng. Pilot bằng dữ liệu được phép, tối thiểu một desk với dispatch duyệt. WTP chỉ được xác nhận bằng cam kết của người có ngân sách hoặc pilot có phí. Bất kỳ ghi ERP hay liên hệ khách thật đều cần thỏa thuận riêng, quyền adapter, cơ chế đối chiếu và chủ vận hành. [Kế hoạch pilot](go-to-market.md)

## Cổng chất lượng

| Cổng | Hiện trạng | Điều kiện mở |
|---|---|---|
| 1. Problem Validation | Sơ bộ từ tài liệu ngành | Kiểm chứng bằng workflow cụ thể và ví dụ từ dispatcher trước khi khẳng định tác động ở pilot. |
| 2. Market Differentiation | Giả thuyết, có dự án gần | Demo và đối chứng chứng minh việc đổi ý làm mất hiệu lực lần xác nhận cũ, sau đó một thay đổi có biên nhận qua lần gọi mới. Tránh suy diễn khác biệt toàn thị trường. |
| 3. Hackathon Compliance | Đã đọc thể lệ, quyền entrant và hồ sơ cuối còn mở | Xác nhận tư cách, nguồn gốc, API hợp lệ, số gọi thật, giấy phép, video công khai và hướng dẫn tiếng Anh. |
| 4. Technical Feasibility | Lát cắt local có, live còn mở | Publisher duyệt chi, cho phép account và volume lâu dài, số thật và LLM strict được test. |
| 5. Transaction Correctness | Đã đối chiếu độc lập sổ mẫu, còn kiểm bản nộp | Đúng invariants và oracle của release trên replay/ablation, lỗi nối lại và trạng thái ghi, kiểm tra từ CLI read-only. |
| 6. Security | Thiết kế và test cần final review | Xác minh signed webhook/WSS, PIN, TTL, retry, tenant/scope, lọc log và dữ liệu demo. Lỗi nghiêm trọng đóng cổng. |
| 7. Experimental Evidence | Đã chạy 108 ca × 6 cấu hình, gồm B+ và ablation | Báo cáo của release có baseline, ground truth và cách tái tạo. Audio/LLM/PSTN công bố theo kết quả riêng. |
| 8. Demo Readiness | Chưa có bản chạy xác nhận | Hai người chạy kịch bản bằng số PSTN thật. Video và CLI cùng bản, cùng fixture. |
| 9. Release Readiness | Chưa có release public | Repo public có license và hướng dẫn, provider/host/số hoạt động, kiểm tra ngoài session, chi tới hết chấm được duyệt. |

## Bàn giao

Trình tự triển khai và nghiệm thu nằm trong [backlog kỹ thuật](backlog.md). Bắt đầu từ [README triển khai](../../README.md) để setup, seed, chạy và vận hành. [AGENTS.md](../../AGENTS.md) là playbook kỹ thuật cho người hoặc agent sửa engine. Kèm PRD, kiến trúc và threat model ở release. Gate nào yếu cần ghi artifact, root cause, owner, retest và lựa chọn phạm vi vào [Decision Log](../architecture/adr/decision-log.md).
