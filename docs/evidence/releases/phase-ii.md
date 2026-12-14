# Phase II · Bảng nghiệm thu ngày 14/12/2026

> HISTORICAL · This document records the original observations. Follow the [current map](../../index.md) for current guidance.

**BLOCKED cho phát hành. GO cho thử nghiệm có kiểm soát.** Một đơn ready-mix, một bàn tổng hợp, có thể xác định giao dịch sau khi gọi lại. Chưa có số gọi được cho giám khảo, video thật hoặc URL triển khai. Chưa đủ chứng cứ cho thương mại hóa VTE độc lập. [Kết quả](../benchmarks/overview.md) · [trạng thái công việc](../../exec-plans/completed/voice-runtime/progress.md).

| Sprint / hạng mục | Kết luận | Điều kiện, bằng chứng và kiểm lại |
|---|---|---|
| 0 · Khôi phục | VERIFIED | Phase I ban đầu 30/30, hash 108 ca giữ nguyên, 648 lượt cho 6 cấu hình và 7/28 câu dương qua prefilter. Không có .git tại thư mục nên dùng [manifest](../../archive/phase-i.sha256) và ZIP cũ. |
| 1 · Twilio | BLOCKED | Không có SID/token trong môi trường, số và HTTPS public chưa sẵn sàng. Cần một cuộc inbound có phép và lần gọi lại, xác minh gói thoại, bằng chứng phát và cùng reference. [Hướng dẫn](../../../README.md) |
| 1 · Cartesia và LLM | BLOCKED | Catalog qua HTTPS trả 401 khi thử khóa đọc từ ảnh. Lỗi có thể do ký tự được nhận dạng sai hoặc credential không còn hợp lệ. Không kết luận số dư cạn. Không thử lại với khóa đã lộ. Chưa có khóa thay thế qua môi trường. Model thật, TTS, STT và chi phí hiệu dụng NOT RUN. [Bài thử Cartesia](../../specs/audio-pipeline.md) |
| 2 · Sửa lời | FAILED | 3/8 sửa đúng và 8/12 ca thường đúng ở tập xác nhận v2.1. Chặn lại lỗi đã công bố không thay thế đánh giá độc lập. Đo lại trên họ câu mới với cùng audio, B+ và provider. [QA](../language/evaluation.md) |
| 3 · Bất biến | VERIFIED cục bộ | [Demo](sample-v2.html), 108/108, 18/18 phục hồi, B+ hòa. Tái hiện mã cũ, rollback, mất ACK, auth khi kết nối mới, stop trong khi có request và SQL lock. Không cam kết hiệu ứng ở phần mềm nhà máy. |
| 4 · Tích hợp | VERIFIED cục bộ / EXPERIMENTAL | Hai backend thật trên máy, MCP chỉ đọc, ba locale có frame và template. Đổi từ English qua Spanish tới Vietnamese thử trong phiên. Chưa đạt gate đa ngôn ngữ đầu cuối. [Adapter](../../specs/integration-sdk.md) và [gate ngôn ngữ](../../specs/multilingual.md). |
| 5 · Tải và latency | SIMULATED | Có [191 hành trình](../performance/load.md), clock cục bộ và [nghe mù](../voice/listening.md). Chưa đo người nghe, endpointing, SLO cảm nhận, tải PSTN hay giá provider. |
| 6 · Phát hành | BLOCKED | Có [MIT](../../../LICENSE), [CI cấu hình](../../../.github/workflows/verify.yml), script và bản nháp tiếng Anh. Chưa kiểm quyền sở hữu ngoài thư mục, repository public, hosting, Twilio, video, đăng ký và quyền sử dụng của judges. Không tự nộp hoặc đăng công khai. |

### Quyết định vận hành

Kiểm tra tích hợp trong [bàn giao](../../exec-plans/completed/voice-runtime/progress.md) đạt 61/61 test ứng dụng và 4/4 test harness, bao gồm hai nhánh [probe](../../../benchmarks/provider-smoke.mjs) với provider giả lập. Khi có đủ hai khóa qua môi trường và quyền sử dụng, smoke riêng giới hạn một lời sửa, hai lần tổng hợp, một STT và tối đa hai request model, 256 output tokens mỗi request. Chỉ dùng dữ liệu tổng hợp và DB trong RAM. Không gọi số thật. Không chạy lại tự động. Việc dừng sau lỗi, chi phí và số dư phải đối chiếu trước lần tiếp theo.

`node harness/gates.mjs release` phải trả 1 khi thiếu attestations. Tám mục còn mở trong [bảng đánh giá](../../../harness/release-evidence.json). Không điền PASS chỉ vì unit test xanh. CI cấu hình chạy test, secret scan và đóng gói review thủ công trên GitHub Actions khi có repository. Chưa chạy GitHub Actions từ xa, chưa có CD lên hosting hoặc lệnh đẩy ra nhà cung cấp.

Ngân sách Cartesia **tối đa 10.000 model credits**, không bật overage, một request đồng thời, tối đa 30 giây mỗi clip. Một lượt lab dự toán tối đa 1.287 credits, xem [bảng giá và mốc 15/12](../economics/cost.md). Ảnh tài khoản là ảnh chụp số dư tại thời điểm cung cấp. Không dùng số dư agent để suy hạn mức STT/TTS, không dùng số dư Cartesia để trừ hóa đơn Twilio. Không có xác nhận credit sau ngày gia hạn.

Chỉ thử PSTN sau xác minh điều kiện tài khoản, nhận cuộc gọi qua số hợp lệ, cấu hình WSS và quyền tham gia. Thử một cuộc vào, một cuộc gọi lại, tối đa 4 phút mỗi cuộc, một caller đã đồng ý, dữ liệu giả, không ghi âm mặc định. Không gọi ra số khác. Không chạy cả 100 cuộc trước khi kiểm tra gate và hóa đơn. Mục tiêu nộp nội bộ 23:00 ICT 24/01/2027, hạn theo [thể lệ](https://twilio.devpost.com/rules) 08:00 ICT 26/01/2027. Duy trì tới 08:00 ICT 17/02/2027.
