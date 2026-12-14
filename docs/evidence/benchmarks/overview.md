# Phase II · Kết quả và giới hạn

**Quyết định 14/12/2026** Giữ PourShift làm prototype tiếng Anh cho Track 1. Không phát hành hotline hoặc bán nền tảng. Baseline B+ vẫn hòa. Hạn chế lớn nhất là xác định đủ ý định khi khách dùng cách nói mới và yêu cầu nhiều việc cùng lúc.

| Track | Bằng chứng | Kết luận |
|---|---|---|
| A · Transaction | [Phase I](../../../benchmarks/RESULTS.md) tái lập nguyên trạng 108 × 6. VTE 108/108, A 6, B 102, B+ 108, thiếu freshness 84, thiếu version 106. Phục hồi 18/18, không có ghi ngoài phép, lặp, stale hoặc thành công giả trong nhánh đầy đủ. | VERIFIED tại biên semantic. B+ đóng vai trò đối chứng mạnh C trong phạm vi có thể tái lập, chưa có benchmark sản phẩm của vendor. Không gọi proxy A là LLM live. |
| A mở rộng | [Kiểm thứ tự sự kiện](../../../tests/order.test.mjs) 24 seed × 48 sự kiện qua hai backend. [SDK](../../specs/integration-sdk.md) · [MCP](../../specs/mcp-integration.md) | VERIFIED trên hai kho cục bộ và MCP stdio chỉ đọc. Chưa có ERP thật. |
| B · Language | [QA](../language/evaluation.md) gán nhãn 1.104 dev + 84 holdout + 56 xác nhận mới. V2.0 đúng 47/84. V2.1 đạt 78/84 trên tập đã thấy, nhưng chỉ 31/56 mới. 14/24 đề xuất cần thiết, 8/32 đề xuất thừa. Trạng thái cuối 46/56, 32/32 ca âm không ghi khi người gọi giả lập chỉ duyệt đúng mục tiêu. | FAILED. Trên 56 ca, nhóm thường 8/12 và sửa lời 3/8 dưới mục tiêu 95% và 90%. Cùng họ câu không độc lập. Không công bố p-value hoặc suy ra tỷ lệ thực địa. |
| B · Lỗi cũ | Phase I chỉ 7/28 câu dương tới request, 0/6 câu sửa. V2.1 tạo candidate cho 28/28 và 6/6 trên chính tập đã biết. | Hồi quy. Hai đại lượng khác nhau, không tính tỷ lệ cải thiện accuracy model. |
| B · Kiểm toán cổng | Model thử luôn đồng ý với router. Trên 24 câu mới có 5/16 đề xuất thừa, cả 8 control đạt. Sau khi kiểm phần chưa giải quyết sau giờ, chạy lại còn 0/16 đề xuất thừa và 15/16 đúng nhãn. | [Trước](../../../benchmarks/language/audit-before.json) · [sau](../../../benchmarks/language/audit-after.json). Lần sau là hồi quy. Không đổi quyết định phát hành. |
| B · Cổng sau sửa | [Lab](../../../benchmarks/lab-results.json) trên 140 câu đã mở có 108 đúng, 49/72 đề xuất đúng, 0 đề xuất sai, 92 request giả. | Kết quả của guard cùng model giả lập. Không chứng minh độ chính xác LLM. |
| C · Audio | [Bộ nghe mù](../voice/listening.md) 64 WAV, 48 tệp raw, hai giọng tiếng Anh tổng hợp, nhiễu, tốc độ, ngập ngừng và ngắt. [Jitter](../../../benchmarks/media-results.json). | VERIFIED tín hiệu cục bộ. Không có điểm nghe, STT thật, dialect hoặc audio đa ngôn ngữ đã xác minh. |
| D · Provider | [Cartesia lab](../../../benchmarks/cartesia.mjs) với bảy bài loopback. Thử truy vấn danh mục giọng bằng thông tin đọc từ ảnh được cấp gặp HTTP 401. Không tái sử dụng khóa đã lộ. | BLOCKED. Không có kết quả Sonic, Ink hay LLM thật. Không có WER live. |
| E · Twilio | Webhook ký thử, WSS mô phỏng trên loopback, reauth, đổi locale, sửa đơn và tra chính xác. | NOT RUN trên PSTN, 0 cuộc thật. Chưa có tài khoản khả dụng trong môi trường, số và endpoint được duyệt. |
| F · Scale | [191/191 hành trình mô phỏng](../performance/load.md) với 1/5/10/25/50/100 phiên. [Readiness và stop](../security/review.md). | SIMULATED. Không suy ra khả năng tiếp nhận 100 cuộc đồng thời. |

## Các phép loại bỏ và đối chứng

1. [Trạng thái cấu trúc](../../specs/context-engineering.md) đạt 15/16 mục tiêu so với 0/16 khi bỏ active trong nhóm tham chiếu đã biết. Chỉ số byte tách khỏi token.
2. Tín hiệu partial là khác biệt B và B+ trong sáu ca nhiễu tổng hợp. Không chứng minh VAD hay nhận diện backchannel tốt hơn trong âm thanh tự nhiên.
3. [Thử chỉ giữ mệnh đề đầu](../../../benchmarks/ablation.json) cho 0/28, router giữ sửa lời cho 19/28 trên 28 câu có sửa. Đây là proxy cắt câu yếu, không phải so với model khác.
4. Mất ràng buộc freshness và mất kiểm tra version lần lượt gây 24 và 2 ca stale trong suite gốc. Đó là hai cấu hình tách biệt.
5. [Harness phản chứng](../../../benchmarks/ablate.mjs) chạy sáu tổ hợp site/giờ mỗi cơ chế. Gắn mã cũ vào bản mới, loại lookup sau mất ACK, hoặc coi đã dispatch là thành công sau rollback đều làm đối chứng giả định trượt 6/6. Các kiểm soát tương ứng qua 6/6. Không đưa ba hành vi không an toàn vào server.
6. Routing nhà cung cấp, chênh lệch single model / selective second pass, prompt caching, phân tích VAD và speech-to-speech **NOT RUN**. Không suy từ control logic hoặc giá niêm yết. Khi được cấp quyền cần thu cùng input, lượt model, chi phí thật và thời gian theo [latency protocol](../performance/latency.md).

## Lệnh tái lập

```powershell
npm.cmd test
npm.cmd run bench
node benchmarks/language/run.mjs --validate
node benchmarks/language/run.mjs --holdout
node benchmarks/language/run.mjs --confirmatory
node benchmarks/language/adversarial.mjs
node benchmarks/lab.mjs
node benchmarks/ablate.mjs
node benchmarks/adapter-mcp.mjs
node benchmarks/security-gate.mjs
node benchmarks/cartesia.mjs
```

Giữ output lịch sử đã đóng băng. Không dùng `--write` lên holdout đã công bố. Exit 0 của runner đo ngôn ngữ nghĩa là hoàn tất đo và kiểm ràng buộc, chưa đủ vượt gate chất lượng. [Độ trễ](../performance/latency.md) · [Hạ tầng](../../operations/infrastructure.md) · [Phát hành](../releases/phase-ii.md).
