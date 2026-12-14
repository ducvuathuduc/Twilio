# Nhật ký quyết định · 13/12/2026 ICT

## Bổ sung Phase II · 14/12/2026 ICT

| ID | Quyết định | Bằng chứng và điều kiện xem lại |
|---|---|---|
| 12 | Giữ Node và Relay. Dùng Media Streams + Cartesia làm phương án thử độc lập. | [ADR](technology.md). Chỉ đổi khi có số đo đối chiếu cùng audio và đường truyền. |
| 13 | Đóng băng Phase I và ba corpus phát triển, QA, xác nhận. Phân biệt proposal với mutation. | [QA](../../evidence/language/evaluation.md). V2.1 sửa lỗi tập đã thấy nhưng tạo 8/32 đề xuất thừa trong tập mới. Người gọi giả từ chối các thay đổi sai. |
| 14 | Bổ sung kiểm tra phần sau giờ khi hai phía cùng hiểu thiếu điều kiện. | Từ 5/16 đề xuất thừa về 0/16 trên cùng tập. Đây chỉ là hồi quy. Đo ngôn ngữ thật còn mở. [Trước](../../../benchmarks/language/audit-before.json) · [sau](../../../benchmarks/language/audit-after.json). |
| 15 | Chỉ dùng MCP cho đọc có phạm vi. Ưu tiên gọi trực tiếp cho xác nhận. | [128 lần đo](../../../benchmarks/adapter-results.json). Chưa chứng minh tiết kiệm token, công tích hợp hoặc hiệu quả ở ERP. |
| 16 | Đưa probe sổ và dừng khẩn cấp vào gateway. | [Kiểm tích hợp](../../../benchmarks/security-gate.mjs), [tải ở máy](../../evidence/performance/load.md). Phải thử trên host thật trước cấp số. |
| 17 | Chưa đổi định vị thành middleware độc lập. Không bật chi vượt hạn, đổi gói, đặt cuộc gọi, deploy hay xuất bản. | [Bằng chứng phát hành](../../evidence/releases/phase-ii.md). Không có credential hợp lệ trong môi trường trong lần đo và chưa đủ bằng chứng người mua. |

## Hồ sơ Phase I

Một vòng nghiên cứu, chọn sản phẩm và thử nghiệm cục bộ. Thứ tự dưới đây là thứ tự quyết định. Không gán timestamp, commit, khách hàng hoặc số tài khoản chưa xác minh. Mốc chấm thi và thời gian còn lại theo [thể lệ](https://twilio.devpost.com/rules).

## Phân công và kiểm kê

Sáu agent riêng biệt thực hiện nghiên cứu song song với điều phối chính. Đây là phân công nhiệm vụ, không phải quy mô nhân sự công ty hay chứng nhận độc lập bên ngoài.

| Vai trò | Nhiệm vụ cụ thể | Đầu ra |
|---|---|---|
| Điều phối · 00, 04, 05, 06 | Chốt tiêu chí, chọn sản phẩm, tự đọc rule/API, kiến trúc, engine, gateway, bảo mật, test tích hợp, kiểm tra lại toàn bộ | Quyết định, [thiết kế](../../../ARCHITECTURE.md), [bảo mật](../../security/threat-model.md), README, src và tests |
| competition · 01, 08 | Thể lệ, judges, hồ sơ, kịch bản, lịch và phụ thuộc | [Đối chiếu](../../hackathon/strategy.md), [rubric](../../hackathon/judging-evidence.md), [gói tiếng Anh](../../hackathon/submission.md) |
| competitors · 02, 10 | Kiểm tra tài liệu, repo, vấn đề do người dùng báo, đối thủ, phản biện kỹ thuật và kinh tế | [Đối thủ](../../research/competitors.md), [phản biện và retest](../../archive/red-team-phase-i.md) |
| regions · 02, 03 | Nguồn bản địa châu Á, so sánh Mỹ/Âu, tổng hợp các ý tưởng và phản biện độc lập | [Thị trường](../../research/market.md), [đấu loại](../../research/idea-selection.md) |
| discovery · 03, 09 | Quy trình nhà cung cấp, phỏng vấn cần có, buyer, chi phí, đường phát triển | [GTM](../../product/go-to-market.md), [chi phí](../../product/economics.md) |
| protocol · 04, 05, 08 | Chuyển giao nguyên lý hệ thống, compiler giới hạn và CLI kiểm tra | [Giao thức](../../specs/transaction-protocol.md), [compiler](../../../src/compiler.mjs), [inspector](../../../src/inspect.mjs) |
| qa · 07 | Oracle, 108 trường hợp, baseline, ablation, holdout riêng và tái kiểm tra | [Thiết kế](../../specs/benchmark.md), [kết quả](../../../benchmarks/RESULTS.md) |

**Tài sản có trước.** Workspace Twilio ban đầu trống. Có thư mục GatherGO liền kề với `docs/voice/README.md`, sơ đồ barge-in và latency, `apps/agent/src/voice/realtime.ts` và `realtime.test.ts` có ca VAD/interrupt. Đã xem phần tài liệu và test liên quan, chưa chạy hay xác nhận benchmark GatherGO. Không tìm thấy LICENSE cấp gốc khi rà thư mục đó. Chỉ tham khảo cách phân tích, không nhập mã, asset, số đo, dữ liệu hoặc khóa. Không tìm thấy dự án REWA hoặc PourShift riêng ở các đường dẫn lân cận đã kiểm. Không kết luận về các repo riêng tư khác. REWA cung cấp gợi ý xác minh hậu điều kiện trong đề bài. ◪ Bối cảnh PourShift được gợi lại từ supermemory chỉ là hướng đổi lịch giao bê tông Mỹ từng cân nhắc. Quyết định chốt sau khi đối chiếu quy trình bên ngoài.

**Tư cách.** [Điều 4](https://twilio.devpost.com/rules) cho phép dự án sẵn có được thay đổi đáng kể trong thời gian dự thi, cần giải thích thay đổi và tôn trọng quyền bên thứ ba. Lựa chọn xây phần thực thi tại workspace mới trong kỳ thi, lưu license MIT cho phần tự viết và dependency lock. Cần xác nhận người nắm quyền, điều kiện entrant và việc host nhận diện license trước public. Không giả định mã AI sinh ra, nhãn hiệu, video hay dữ liệu đầu vào đều đã được cấp quyền công bố.

## Bản ghi quyết định

| ID | Quyết định và bằng chứng | Lý do có thể đổi / người kiểm |
|---|---|---|
| 01 | Chỉ chọn demo gắn với một thay đổi nghiệp vụ có thể đối chiếu. Quy trình điện thoại có trong D02–D08. Giới hạn ở đơn chưa trộn. | Discovery phải thu số cuộc, tỷ lệ đủ điều kiện và phút làm lại. Mở lại nếu portal đã giải quyết hầu hết yêu cầu. |
| 02 | Sau vòng ý tưởng 16 → 5 → 3, chốt PourShift. Điểm ưu tiên nội bộ 90/100 và không phải điểm thi. Nguồn D, C, G. | Founder xem điều kiện đảo quyết định trong [vòng 3](../../research/idea-selection.md). Chưa có khách hàng trả tiền. |
| 03 | Bác bỏ tuyên bố mới chỉ vì có readback, biên nhận hoặc gọi điện sửa đơn. C19–C20, C41–C44, H12 và Q01–Q10 chỉ ra tiền lệ. | Chỉ tái xét claim khi có phép so sánh cùng backend và evidence thực địa. |
| 04 | Mở gate làm mẫu cục bộ sau khi kiểm nhu cầu, khả năng tiếp cận, phạm vi công nghệ hợp lệ và cơ chế ghi. Chưa cho phép release. Mẫu sử dụng một sổ riêng và chặn ghi ra ngoài. | Vận hành kiểm PSTN thật và người có thẩm quyền xác nhận ngân sách. Không coi quyết định làm thử là đã qua 9 gate. |
| 05 | Chọn Relay và Node 22, model đề xuất có cấu trúc, SQLite một transaction. Không gắn thêm framework workflow trước khi có giao dịch ngoài. [ADR 01–06](../../../ARCHITECTURE.md). | Cần thử tokensPlayed thực tế, độ trễ, reconnect và số lượng người dùng đồng thời. |
| 06 | Bộ ca do QA xây độc lập. Lần đầu VTE đúng trạng thái 108/108 nhưng chỉ đạt 102/108 theo từng bước. Sáu ca J gửi giờ hiện hành vốn không nằm trong nhóm giờ đích. Kiểm tra giờ ngoài miền chạy trước kiểm tra không thay đổi, dẫn tới clarify thay vì conflict. Sửa thứ tự xử lý theo hợp đồng, cùng ưu tiên ở baseline. | Không đổi fixture. Chạy lại với cùng hash và kiểm SQLite riêng. Kết quả cuối [108/108](../../../benchmarks/RESULTS.md). Gỡ lỗi Windows riêng bằng cách chờ đóng cả hai đầu và DB trước dọn thư mục thử. |
| 07 | B ban đầu chờ transcript cuối nên trượt 6 ca. B+ thu hồi ngay khi partial đã hòa VTE. Bác luận điểm bán middleware độc lập dựa trên số đo này. | Tái mở khi có chênh lệch bền ở workload khác hoặc bằng chứng giảm thời gian tích hợp, sai sót và phí hỗ trợ. |
| 08 | Red Team tái hiện lost ACK East rồi West ghi sau khiến latest đọc sai ngữ cảnh. Thêm reference trước khi duyệt và tra cứu đã xác thực bằng `*<revision>#`. Chặn nhập lại phím đệm khi socket được nối lại. | Reviewer kiểm độc lập thứ tự hai phiếu, tra sai mã và tổng số ghi. Bài kiểm lostAck cũng xác nhận thông báo hướng tới reference. Chưa tái hiện PSTN. |
| 09 | Webhook từng vẫn báo sống khi đường dẫn sổ không mở được. Đưa kiểm mở DB về startup. Giữ 12 lease/4 phút và một revision hiện hành cho desk demo. | Đã retest startup lỗi/đúng. Cần kiểm tra liên tục khả năng ghi và sức chứa thực trước mở cho judges. |
| 10 | Đo ngôn ngữ phát hiện chỉ 18/134 lượt dương qua bộ lọc v0. Mở thêm câu yêu cầu một địa điểm, một giờ và động từ rõ, vẫn buộc model đồng ý. Sau khi xem tập development đạt 56/134. Holdout soạn riêng cho qua 7/28 câu dương và 0/28 câu cần chặn. | [QA](../../specs/benchmark.md) ghi nhận 0/6 câu tự sửa tự nhiên qua lọc. Chặn claim hiểu tự do, chưa dùng con số này để nâng cấp model. Cần tập kín mới trước mỗi lần tinh chỉnh. |
| 11 | Lập ngân sách đến hết chấm có dự phòng khoảng 60 USD, chưa trừ credit. Không thay billing, gửi yêu cầu credit, nhắn khách, mua số, phát hành hoặc nộp bài. | Founder kiểm tra tình trạng tài khoản, quyền sử dụng, lịch và chi phí. [PS-01](../../product/backlog.md) là phụ thuộc bên ngoài. |

Khi cập nhật cần ghi ngày, người chịu trách nhiệm, bằng chứng trước/sau, thay đổi tiêu chí nếu có, phạm vi phép đo và điều kiện mở lại. Chín gate kèm việc khắc phục ở [báo cáo độc lập](../../archive/red-team-phase-i.md).
