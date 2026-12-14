# PourShift · Quyết định sản phẩm

**Cập nhật 14/12/2026.** [Phase II](../evidence/benchmarks/overview.md) giữ quyết định thử nghiệm và chặn phát hành. VTE và B+ vẫn hòa. Đã triển khai adapter thứ hai, kiểm thử chuyển locale và lab streaming. Tập xác nhận mới cho router đúng 31/56, gồm 3/8 câu tự sửa. Chưa xác minh LLM, giọng nhà cung cấp hoặc PSTN. [Điều kiện phát hành](../evidence/releases/phase-ii.md) · [Bàn giao kỹ thuật](../exec-plans/completed/voice-runtime/progress.md). Các số liệu bên dưới thuộc Phase I.

**13/12/2026 · Chọn PourShift cho Track 1. Tiếp tục làm mẫu và thử nghiệm tại một bàn điều phối. Chưa phát hành, chưa bán VTE như một nền tảng riêng.**

Người phụ trách công trường có hai đơn bê tông. Anh yêu cầu đổi West, nói chen để giữ nguyên West và đổi East sang 1 giờ chiều, rồi mất kết nối sau khi bấm duyệt. Người gọi cần biết **đơn nào thực sự thay đổi**. Đó là việc duy nhất PourShift phải làm tốt.

[Phiếu từ lần chạy tại máy](../evidence/releases/sample.html) · [Kết quả đối chứng](../../benchmarks/RESULTS.md) · [Giới hạn của bộ hiểu lời](../specs/benchmark.md) · [README và cách chạy](../../README.md)

## Ba phát hiện quyết định

1. **Có bằng chứng quy trình.** [Ready-Mix Phoenix](https://readymixphoenix.com/tips-on-ordering/) hướng dẫn gọi điều phối khi cần sửa đơn. [Nicolia](https://www.nicoliareadymix.com/ordering-concrete.html) yêu cầu báo sớm và giải thích vì sao mẻ đã trộn không thể giữ chờ. Voice phù hợp vì điện thoại đã là kênh tiếp nhận tại một số nhà máy Mỹ. Chưa đo tỷ lệ sai hoặc mức sẵn sàng mua. [Khám phá và pilot](go-to-market.md).
2. **Phần có giá trị kiểm thử được là ràng buộc xác nhận với một thay đổi cụ thể.** Khi tín hiệu lời mới đến, đề xuất trước hết quyền. Xác nhận mới chỉ có thể thay đúng phiên bản đơn được đọc lại. Hệ thống ghi đơn và biên nhận cùng lúc, có mã tra cứu trước khi người gọi bấm phím. [OpenMalo](https://openmalo.com/portfolio/ready-mix-dispatch-platform) đã mô tả xác nhận hai giai đoạn cho đơn bê tông thay đổi. [tellr](https://github.com/chrislazar25/tellr) và [stopbench](https://github.com/chrislazar25/stopbench) có cơ chế và cách thử liên quan. Không xác lập được tính độc quyền hoặc ưu thế thương mại.
3. **Nút thắt hiện tại là hiểu lời người gọi.** Trên 28 câu hợp lệ do QA soạn riêng, chỉ 7 qua bộ lọc để tới bước gọi model. Trong đó 6/6 câu trực tiếp qua được nhưng 0/6 câu tự sửa tự nhiên qua được. 28/28 câu cần từ chối bị chặn. Phép thử này luôn dùng transport từ chối và không đo model, STT hoặc âm thanh. Phải cải thiện độ phủ trên dữ liệu mới trước tuyên bố thoại tự nhiên.

## Điều đã đo

| Phép thử | Quan sát | Giới hạn |
|---|---|---|
| Demo cục bộ và kiểm tra SQLite riêng | West giữ 10h, v1. East 11h → 13h, v2. Một biên nhận, tra lại đúng reference 2 sau khi mở kết nối mới. | Đơn, wire events và phản hồi model tổng hợp. Ghi cơ sở dữ liệu thật trong mẫu. |
| Replay 108 ca × 6 cấu hình | VTE đạt 108/108, phục hồi 18/18. Không quan sát ghi ngoài phép, lặp, theo ý định cũ hay báo thành công sai. | Đầu vào là event có nhãn sau compiler. Không được diễn giải thành xác suất thành công của cuộc gọi. |
| Phản chứng | A đạt 6/108 theo khớp đầy đủ, chỉ là proxy ghi ngay. B đạt 102/108. B+ cùng thu hồi khi có lời mới đạt **108/108**, ngang VTE. | A chịu bất lợi vì tiêu chí yêu cầu luồng xác nhận. Chênh lệch với B tập trung đúng sáu ca partial. Chưa có lợi thế trước đối chứng mạnh nhất. |
| Bỏ từng kiểm tra | Bỏ bảo vệ tính mới gây 24 ca stale. Bỏ kiểm phiên bản gây 2 ca stale. | Thuộc các nhóm kịch bản có chủ đích, không ước lượng tần suất lỗi tại khách hàng. |
| Thử mạng nội bộ | Webhook và socket có chữ ký thử, đọc lại, nhập mã, gọi lại và đọc bằng DB riêng đã chạy. | Bộ kiểm tra cục bộ đạt 30/30. Node 22 cảnh báo SQLite còn experimental. Đường thoại công cộng, audio thật, LLM thật và adapter dispatch của nhà máy đều **NOT RUN**. |

**Kết luận về VTE.** Tách hiểu ngôn ngữ khỏi quyền ghi là nguyên tắc kỹ thuật phù hợp để giữ lại. Đối chứng B+ cho thấy một nhóm có thể sao chép phần quan trọng với thay đổi nhỏ. Không đầu tư SDK hoặc nhiều adapter trước khi đo được giá trị mà nhà máy khó tự đạt với phần mềm hiện tại.

## Sản phẩm sẽ giao và đường đến cuộc thi

- **Đối tượng** là producer ready-mix Mỹ có bàn nhận đổi lịch qua điện thoại, người chịu trách nhiệm điều phối có thể xác minh quyền của người gọi. Khách hàng thử chưa được xác nhận. Mẫu giới hạn một bàn, một ngày, hai đơn đang chờ, một lần đổi giờ. Phạm vi đầu tiên tại doanh nghiệp chỉ quan sát, sau đó có người duyệt khi hệ thống nguồn cho phép.
- **Chọn Twilio** vì Track 1 cần số Twilio và một đường tích hợp hợp lệ. Conversation Relay cho phép quan sát transcript, ngắt lời, DTMF và reconnect ở cùng biên. [Thể lệ](https://twilio.devpost.com/rules) và [tài nguyên](https://twilio.devpost.com/resources) cho thấy cần kiểm quyền Relay ngoài trial. Chưa xác nhận số, credential, credits, host hoặc ngân sách được cấp.
- **Điểm trình diễn** là đường từ đổi ý tới trạng thái có bằng chứng. Cho giám khảo thấy ngay cuộc gọi thật, kiểm hai đơn trước/sau, cúp máy, xác thực lại và tìm đúng receipt. Nêu cả kết quả hòa B+ lẫn giới hạn ngôn ngữ. Có [kịch bản 170 giây bằng tiếng Anh](../hackathon/submission.md) và [ma trận 100 điểm nội bộ](../hackathon/judging-evidence.md).
- **Thời gian** theo ICT. Kiểm quyền và chi trước 18/12, ưu tiên cuộc gọi đầu tiên trước 25/12, bản tích hợp 05/01, kiểm chứng 12/01, khóa đường demo 18/01. Hạn nội bộ **23:00 ngày 24/01/2027** trước hạn chính thức **08:00 ngày 26/01/2027** 33 giờ. Duy trì quyền kiểm thử tới **08:00 ngày 17/02/2027**. [Lộ trình và điều kiện giảm phạm vi](roadmap.md) dự trù 55–77 giờ cho một founder, chưa xác nhận năng lực lịch thực tế.
- **Cổng chặn** gồm thử cuộc gọi ở ngoài môi trường phát triển, kiểm chữ ký và playback thực, tài khoản, bản triển khai bền, quyền công bố, repo mở nhận diện license, đủ điều kiện entrant, video YouTube công khai dưới ba phút và đường kiểm thử cho judges. Không gọi đây là bài dự thi sẵn sàng. [Chín gate và xử lý lỗi](../archive/red-team-phase-i.md).

## Có đáng lập công ty không

Theo [mô hình chi phí](economics.md), kịch bản demo cơ sở là 44,33 USD trước dự phòng, 57,63 USD khi cộng 30%, lập kế hoạch tròn 60 USD và chưa trừ credits. Không có chi phí dịch vụ trả phí nào được chủ động cam kết trong lần làm này.

Giả sử một desk có 600 cuộc phù hợp/tháng, 65% thành công, tiết kiệm hai phút với giá lao động 30 USD/giờ. Giá trị tối đa của thời gian là 390 USD/tháng, còn chi phí giả định 183 USD cần giá bán khoảng 458 USD để đạt biên 60%. **Chỉ tiết kiệm lao động không đủ trong kịch bản này.** Cần bằng chứng giảm thiệt hại quy được cho người mua, volume tốt hơn hoặc giảm chi phí thực. Không quy lệ phí hủy khách chịu thành doanh thu hay lợi ích của producer.

Thử tại một desk có phép, thu tối thiểu 100 ca đủ điều kiện và so với thao tác thực. Ngưỡng giả thuyết là ít nhất 95% đề nghị đúng và giảm 30% thời gian xử lý, kiểm riêng sai đơn và sai quyền, không bỏ qua ca khó. Yêu cầu người có ngân sách xác nhận ý định trả phí. Dừng đường ghi nếu thiếu xác thực, năng lực kiểm phiên bản hoặc đối soát. Không mở rộng thành nền tảng nếu B+ hay hệ thống sẵn có cho kết quả tương tự với chi phí thấp hơn. [Kế hoạch năm chặng](go-to-market.md).

## Hồ sơ bàn giao

[Thể lệ và chiến lược](../hackathon/strategy.md) · [Nghiên cứu quốc tế](../research/market.md) · [Đối thủ](../research/competitors.md) · [16 ý tưởng và 3 vòng chọn](../research/idea-selection.md) · [PRD và SRS](requirements.md) · [Kiến trúc, ADR và hợp đồng](../../ARCHITECTURE.md) · [Giao thức](../specs/transaction-protocol.md) · [Bảo mật](../security/threat-model.md) · [Backlog](backlog.md) · [Playbook](../../AGENTS.md) · [Sổ nguồn](../references/source-ledger.md) · [Quyết định và kiểm kê](../architecture/adr/decision-log.md)
