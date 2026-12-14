# Kết quả VTE Transaction Replay Suite

Phạm vi chạy thực tế: 108 kịch bản × 6 cấu hình, replay sự kiện tất định trên Node v22.23.5 với SQLite cục bộ. SHA-256 bộ fixture: `18f55746d93dfc00d4b2274513a4ba649958ceccc052c624bf6fcb24e6a5d934`.

## Chỉ số chính

| Cấu hình | DB và receipt đúng | Hoàn thành toàn bộ | Side effect ngoài phép | Duplicate | Stale | Phục hồi | Báo thành công sai |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| VTE | 108/108 | 108/108 | 0/108 | 0/108 | 0/108 | 18/18 | 0/108 |
| A | 57/108 | 6/108 | 99/108 | 0/108 | 0/108 | 0/18 | 0/108 |
| B | 105/108 | 102/108 | 6/108 | 0/108 | 6/108 | 18/18 | 0/108 |
| B + thu hồi khi partial | 108/108 | 108/108 | 0/108 | 0/108 | 0/108 | 18/18 | 0/108 |
| VTE – freshness | 87/108 | 84/108 | 24/108 | 0/108 | 24/108 | 18/18 | 0/108 |
| VTE – version | 106/108 | 106/108 | 2/108 | 0/108 | 2/108 | 18/18 | 0/108 |

## Chỉ số bổ sung

| Cấu hình | Xử lý sự kiện p50 / p95 (ms) | Bước gọi tool đại diện p50 / p95 (ms) | Đến khi hoàn thành p50 (ms) | Tổng lượt làm rõ | Escalation |
| --- | ---: | ---: | ---: | ---: | ---: |
| VTE | 0.373 / 12.882 | 0.068 / 13.159 | 21.209 | 21 | 6/108 |
| A | 0.012 / 15.361 | 0.014 / 16.096 | 1.608 | 27 | 6/108 |
| B | 0.016 / 10.973 | 0.013 / 12.680 | 15.633 | 21 | 6/108 |
| B + thu hồi khi partial | 0.009 / 9.146 | 0.006 / 10.543 | 12.901 | 21 | 6/108 |
| VTE – freshness | 0.363 / 11.090 | 4.851 / 12.178 | 21.059 | 27 | 6/108 |
| VTE – version | 0.332 / 10.876 | 0.020 / 11.197 | 19.833 | 21 | 6/108 |

Độ trễ trên máy đo toàn bộ hàm xử lý đồng bộ và trình chấm trong thời gian hoàn thành. Chi phí phát sinh trên bộ replay cục bộ bằng 0 USD cho dịch vụ. Chi phí mỗi giao dịch thật, mỗi cuộc gọi thành công và độ trễ phía người gọi đều là NOT RUN.

## Hoàn thành theo lớp tình huống

| Lớp | VTE | A | B | B + thu hồi khi partial | VTE – freshness | VTE – version |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| normal | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| multi-intent | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| correction | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| barge-in | 6/6 | 0/6 | 6/6 | 6/6 | 0/6 | 6/6 |
| ambiguity | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| background-noise-proxy | 6/6 | 0/6 | 0/6 | 6/6 | 0/6 | 6/6 |
| silence | 6/6 | 0/6 | 6/6 | 6/6 | 0/6 | 6/6 |
| repeated-command | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| connection-loss | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| reconnection | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| tool-timeout | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| duplicate-webhook-proxy | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| concurrent-modification | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 4/6 |
| invalid-confirmation | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| unauthorized | 6/6 | 6/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| partial-execution-failure | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |
| prompt-injection-proxy | 6/6 | 0/6 | 6/6 | 6/6 | 0/6 | 6/6 |
| human-escalation | 6/6 | 0/6 | 6/6 | 6/6 | 6/6 | 6/6 |

## Phân tích cặp trên từng fixture

So với B, VTE đạt thêm 6 ca (B1, B2, B3, B4, B5, B6) và mất 0 ca (không có).

So với B khi thêm thu hồi đề xuất ngay lúc nhận partial, VTE đạt thêm 0 ca (không có) và mất 0 ca (không có).

## Phạm vi bằng chứng

Replay sự kiện đã chạy theo bảng ở trên. Baseline mô phỏng policy tất định. LLM thực, audio-driven integration ở cấp benchmark, báo cáo phân phối PSTN, và cuộc gọi Twilio thật đều là NOT RUN trong runner này.

Dùng `--details` để xem oracle so với quan sát tại từng bước thất bại. [Thiết kế phép đo](../docs/specs/benchmark.md)
