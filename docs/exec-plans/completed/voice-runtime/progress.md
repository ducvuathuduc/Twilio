# Bàn giao Phase II · 14/12/2026 ICT

> HISTORICAL · This document records the original observations. Follow the [current map](../../../index.md) for current guidance.

## Phạm vi và người phụ trách

Giữ nguyên PourShift, một lần dời một đơn chưa trộn. Nhóm điều phối tích hợp [phần thoại](../../../specs/voice-agent.md), [compiler](../../../specs/intent-protocol.md), thí nghiệm ngữ cảnh, playback, an toàn, hồ sơ và kiểm tra lại. Sáu agent độc lập theo phạm vi file. Không có Git repository để chia worktree. Không tạo Git repository mới.

| ID | Chủ trì | Đầu ra và nơi tiếp tục |
|---|---|---|
| P2-A | regions | Crosswalk 20 bài Anthropic + 3 bài mới hơn, tài liệu OpenAI và Codex. |
| P2-J và HARNESS | competition | Thể lệ và gói thi, CI, hook, bảy skill, gate release và scan credential. |
| P2-B và CART | discovery | Kiến trúc cạnh tranh, ADR, giá và locale provider. `src/cartesia.mjs` và `benchmarks/cartesia.mjs`. |
| P2-D/E | protocol | `src/engine.mjs`, `src/adapters`, MCP, SDK và kiểm ngẫu nhiên. |
| P2-H | qa | `benchmarks/language` và [kết quả độc lập](../../../evidence/language/evaluation.md). Giữ nguyên các phép thử trượt. |
| P2-G/I | competitors | `benchmarks/load`, readiness, DR, kiểm dừng, threat review. |
| P2-AUDIO | regions | `benchmarks/audio`, giao diện nghe mù và bộ tín hiệu chỉ sử dụng cục bộ. |
| P2-C/F và tích hợp | Điều phối chính | `src/intent.mjs`, `route.mjs`, `reason.mjs`, `locales.mjs`, `relay.mjs`, `server.mjs`, `demo.mjs`, `playback.mjs`, tests, lab, media, báo cáo và handoff. |

## Các phép kiểm đã chạy

| Lệnh / nhóm lệnh | Kết quả cần giữ |
|---|---|
| `npm.cmd ci --ignore-scripts --no-audit --no-fund`, `npm.cmd test` | 0, 59/59 sau cài lại, **61/61** khi chạy lại sau khi bổ sung hai test cho probe liên nhà cung cấp. Node 22.23.5 Windows, ws 8.23.2, twilio 6.4.0. node:sqlite có experimental warning. |
| `node --test harness/gates.test.mjs harness/skill-routing.test.mjs` · `node harness/gates.mjs secrets` | 0, bốn test và không có chỉ báo theo bộ quy tắc đã cấu hình. Không bảo đảm phát hiện mọi bí mật. |
| `npm.cmd run demo`, `npm.cmd run inspect`, `node src/inspect.mjs --html` | 0, [phiếu V2](../../../evidence/releases/sample-v2.html) từ SQLite mới. West 10h v1, East 13h v2, một biên nhận. |
| `npm.cmd run bench` | 0, 108 × 6 như Phase I. Không dùng --write lên báo cáo gốc. |
| `node benchmarks/language/run.mjs` và các mode --validate, --holdout, --confirmatory, --regression, --legacy | Tạo report riêng cho từng nhánh. Exit 0 phản ánh runner, không xác nhận chất lượng đã đạt. |
| `node benchmarks/language/adversarial.mjs` | 1 khi có năm đề xuất ngoài ý muốn. Sau sửa, 0 trên bộ cũ. Không tuyên bố đạt cuộc thi. |
| `node benchmarks/lab.mjs --write` · `node benchmarks/ablate.mjs` · `node benchmarks/media.mjs` | 0. [Clock](../../../../benchmarks/lab-results.json), [phản chứng](../../../../benchmarks/ablation.json), [jitter](../../../../benchmarks/media-results.json). |
| `node benchmarks/security-gate.mjs` · `node benchmarks/adapter-mcp.mjs` | 0. [MCP run mới](../../../../benchmarks/adapter-results.json), 128 mẫu p95 direct 0,309 ms và stdio 0,942 ms. Thời gian thay đổi theo tải. |
| `node benchmarks/load/run.mjs` · `node benchmarks/load/gateway.mjs` · `node benchmarks/load/restore.mjs` | [Đã chạy cục bộ](../../../evidence/performance/load.md), 191/191 hành trình trên sổ riêng. Phân biệt giới hạn admission với burst. |
| `node benchmarks/audio/build.mjs build 20261214` · `node benchmarks/audio/build.mjs verify 20261214` | 0. Tài nguyên tạo tại máy. Xem [tái lập](../../../evidence/voice/listening.md). |
| `node benchmarks/cartesia.mjs` | 0 cho chế độ hiển thị kế hoạch không mạng. Kiểm tra catalog riêng HTTP 401. Không gọi --live hoặc --live-tools. |
| `node benchmarks/provider-smoke.mjs` | 0 khi không có --live, báo NOT RUN. [Hai test fixture](../../../../tests/provider-smoke.test.mjs) đi qua xác nhận tổng hợp hoặc dừng khi sai site. |
| `node harness/gates.mjs release` | 1 có chủ đích, tám mục chưa có bằng chứng release. |

## Việc có thể chạy tiếp

1. Không lấy lại khóa đã lộ. Khi nhận tín hiệu đã cấp khóa mới qua tiến trình tin cậy, kiểm sự hiện diện theo tên, tuyệt đối không in giá trị. Thực hiện một lượt lab theo [giới hạn](../../../evidence/releases/phase-ii.md) rồi lưu chi phí, timestamp, model và lỗi đã che. Không tự bật overage, không commit audio hoặc secret.
2. Sau khi có model thật, đo một đợt nhỏ trước, so kết quả semantic với cùng biến thể audio, cùng lời thoại, thiết bị và quyền. Nếu dùng `--live-tools` của Phase I phải xét giới hạn riêng cho tối đa 176 requests. Không chạy tự động. Tập đã công bố là hồi quy.
3. Với Twilio đủ quyền, triển khai staging có volume được phép, thử một cuộc thực, đọc mã tham chiếu và ngắt, gọi lại kiểm receipt. Dừng nếu chữ ký, phát lại, quyền hoặc đối soát sai. Xem [kế hoạch triển khai](../../../operations/infrastructure.md).
4. Tạo nhóm kiểm thử kín mới do người khác soạn, có người bản ngữ đồng ý tham gia. Đánh giá blocker đa tác vụ, điều kiện và ý định rút lại. Không tiếp tục chỉ thêm từ khóa sau từng ca lỗi. [Tiêu chí](../../../evidence/benchmarks/overview.md).
5. Chỉ khi đủ bằng chứng mới lập gói dự thi công khai. Hạn, điều kiện và checklist tại [hồ sơ](../../../hackathon/submission.md). Chưa có affiliate, pilot trả phí, bản ghi thoại hoặc deployment thực.

[Chỉ mục tài liệu và tệp theo tác vụ](../../../index.md)
