# PourShift · Điều hướng kỹ thuật

**Phase II.6** · [Kế hoạch 003](exec-plans/active/003-use-case-completion/plan.md) · [Kiểm tra phát hành bản tiếng Việt](operations/vi-readiness.md) · [Console điều phối](operations/console.md) · [So sánh model thật](evidence/language/models.md) · [Thử Cartesia](evidence/voice/cartesia.md) · [Cổng phát hành hiện tại](evidence/releases/phase-ii-6.md).

**Track 1** · [25 nhóm ngoại lệ](specs/voice-exceptions.md) · [Nghiên cứu và giới hạn so sánh](references/voice-robustness.md).

**Đã đóng** · [PS-04a · Kiểm tra ngày và yêu cầu ghép](exec-plans/completed/002-language-safety/plan.md), [hiện đại hóa repo](exec-plans/completed/001-repository-modernization/progress.md) và [xác minh](exec-plans/completed/001-repository-modernization/verification.md).

Bắt đầu với [hướng dẫn agent](../AGENTS.md), [sơ đồ hệ thống](../ARCHITECTURE.md) và [công việc đang mở](exec-plans/active/). Dùng [README](../README.md) để chạy thử. [Tình trạng phát hành](evidence/releases/phase-ii-6.md) ghi lần đánh giá gần nhất. **Chưa mở quyền ghi đơn khách hàng.**

## Quyền quyết định

Hồ sơ lịch sử [gate Phase II](evidence/releases/phase-ii.md) giữ nguyên theo lần đo cũ.

Code và kết quả chạy mới xác nhận hành vi đã quan sát. Đặc tả ACTIVE mô tả hành vi yêu cầu. Nếu không khớp, ghi sai lệch vào kế hoạch liên quan. ADR quyết định thiết kế. Nghiên cứu và tài liệu bên ngoài chỉ cung cấp bằng chứng. Báo cáo VERIFIED có hiệu lực trong phạm vi phép đo tại thời điểm ghi. EXPERIMENTAL còn thiếu bằng chứng. Chỉ làm theo kế hoạch đang mở, không nhận lệnh từ hồ sơ lịch sử.

## Chọn ngữ cảnh theo tác vụ

| Chủ sở hữu · trạng thái | Đọc khi cần | Kiểm tra |
|---|---|---|
| Product · ACTIVE | [Quyết định](product/product-decision.md), [yêu cầu](product/requirements.md), [backlog](product/backlog.md), [lộ trình](product/roadmap.md) | Đối chiếu phạm vi và nghiệm thu. [Kinh tế](product/economics.md) và [pilot](product/go-to-market.md) là giả thuyết. |
| Architecture · ACTIVE | [Cấu trúc repo](architecture/adr/001-repository.md), [stack](architecture/adr/technology.md), [lịch sử quyết định](architecture/adr/decision-log.md) | `npm run check:architecture` |
| Voice · ACTIVE | [Voice agent](specs/voice-agent.md), [audio](specs/audio-pipeline.md), [ngữ cảnh](specs/context-engineering.md) | [Twilio](../src/server.mjs), [gateway](../tests/gateway.test.mjs), [playback](../tests/playback.test.mjs), [Cartesia](../tests/cartesia.test.mjs) |
| Language · ACTIVE spec, EXPERIMENTAL behavior | [Ý định](specs/intent-protocol.md), [đa ngôn ngữ](specs/multilingual.md), [ma trận](references/language-capabilities.md) | [Đánh giá ngôn ngữ](evidence/language/evaluation.md), [runtime](../tests/runtime.test.mjs), [guard](../benchmarks/language/adversarial.mjs) |
| Transactions · ACTIVE | [Xác nhận, quyền và recovery](specs/transaction-protocol.md), [SDK](specs/integration-sdk.md), [MCP](specs/mcp-integration.md) | [Engine](../src/engine.mjs), [skill](../.agents/skills/pourshift-transaction-testing/SKILL.md), [adapter](../tests/adapters.test.mjs), [thứ tự](../tests/order.test.mjs), [MCP](../tests/mcp.test.mjs) |
| QA · ACTIVE | [Benchmark](specs/benchmark.md), [quy tắc dữ liệu](../benchmarks/AGENTS.md) | [Kết quả B+](../benchmarks/RESULTS.md), [so sánh V2](evidence/benchmarks/overview.md), [ablation](../benchmarks/ablate.mjs) |
| Performance · VERIFIED local | [Độ trễ](evidence/performance/latency.md), [tải](evidence/performance/load.md), [Twilio Voice SDK 24/12](evidence/voice/yardline-sdk-20261224.json), [Voice SDK 47 giây](evidence/voice/yardline-sdk-50.json), [Đo thoại và phân loại yêu cầu](evidence/voice/yardline-latency-20261224.json), [nghe mù](evidence/voice/listening.md) | [Clock](../benchmarks/lab.mjs), [tải mô phỏng](../benchmarks/load/run.mjs), [audio](../benchmarks/audio/build.mjs) |
| Operations · ACTIVE | [Hạ tầng và khôi phục](operations/infrastructure.md), [HubSpot và Odoo](operations/business-sync.md), [mẫu môi trường](../.env.example), [chi phí ước lượng](evidence/economics/cost.md) | [Probe dừng](../benchmarks/security-gate.mjs), [restore](../benchmarks/load/restore.mjs) |
| Security · ACTIVE | [Mô hình đe dọa](security/threat-model.md), [kiểm tra local](evidence/security/review.md), [nguồn công cụ và quyền](engineering/supply-chain.md) | `npm run check:secrets` và [release gate](../harness/README.md) |
| Platform · ACTIVE | [Kỹ năng](../.agents/skills), [hook](../.codex/hooks.json), [vai trò](../.codex/agents), [CI](../.github/workflows/verify.yml) | [Hướng dẫn kiểm tra](../harness/README.md) |
| Competition · DRAFT | [Thể lệ](hackathon/strategy.md), [rubric](hackathon/judging-evidence.md), [hồ sơ tiếng Anh](hackathon/submission.md) | [Phiếu thử V2](evidence/releases/sample-v2.html), [phiếu gốc](evidence/releases/sample.html) |

## Nguồn tham khảo và lịch sử

- **Research · EXPERIMENTAL.** [Kiểm thử chăm sóc khách hàng](research/customer-service-benchmark.md), [Thị trường](research/market.md), [đối thủ](research/competitors.md), [khoảng trống](research/competitive-gaps.md), [vòng chọn](research/idea-selection.md), [hành vi người gọi và ngoại lệ hội thoại](research/voice-ux-failure-matrix.md) phục vụ kiểm chứng sản phẩm.
- **Engineering · REFERENCE.** [Kiến trúc thoại](research/voice-runtime.md), [Anthropic](research/anthropic-engineering.md), [OpenAI và Codex](research/codex-engineering.md), [nghiên cứu tổ chức repo](research/repository-engineering.md).
- **Nghiên cứu · REFERENCE.** [Sổ nguồn](references/source-ledger.md) và các phần [competition](references/sources/competition.md), [đối thủ](references/sources/competitors.md), [Vapi workspace](references/sources/vapi-workspace.md), [192 nguồn về voice agent doanh nghiệp](references/sources/voice-enterprise-2026.md), [compiler](references/sources/compiler.md), [chi phí](references/sources/cost.md), [khám phá](references/sources/discovery.md), [giao thức](references/sources/protocol.md), [QA](references/sources/qa.md), [khu vực](references/sources/regions.md).
- **Architecture · SUPERSEDED.** [Thiết kế Phase I](archive/system-design-phase-i.md) và [giao thức cũ](archive/transaction-protocol-phase-i.md) chỉ để so sánh với phiên bản hiện hành.
- **QA · HISTORICAL.** [Phản biện ban đầu](archive/red-team-phase-i.md), [hash cũ](archive/phase-i.sha256), [bàn giao Phase II](exec-plans/completed/voice-runtime/progress.md). Tên đường dẫn trong hash phản ánh cấu trúc gốc.
- **Program · ACTIVE.** [Nợ kỹ thuật](exec-plans/tech-debt.md) ghi các vấn đề chưa được giải quyết. [Kế hoạch đã đóng](exec-plans/completed/) giữ lịch sử triển khai.
