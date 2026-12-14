# Các quyết định kiến trúc Phase II

14/12/2026 · Áp dụng cho prototype, benchmark và kế hoạch release. Điểm là **ENGINEERING ASSUMPTION** để chọn công việc, không phải kết quả đo. Tiêu chí theo thứ tự gồm correctness, authorization và recovery (30); tốc độ bàn giao, reuse và hệ sinh thái (20); latency, audio và observability (15); chi phí và vận hành (15); độ chín integration, support và license (10); portability và đường mở rộng (10). Mỗi ô 1–5, tổng bằng tổng điểm nhân trọng số chia 5. Điểm cao cho phù hợp với repository/demo, không phải xếp hạng thị trường tuyệt đối.

## ADR-01 · Voice transport

| Phương án | Correctness | Bàn giao | Latency/đo | Vận hành | Hỗ trợ | Portability | Tổng |
|---|---:|---:|---:|---:|---:|---:|---:|
| Conversation Relay + custom Node VTE | 5 | 5 | 3 | 5 | 4 | 3 | **88** |
| Media Streams + custom Node STT/LLM/Cartesia | 4 | 3 | 5 | 4 | 3 | 5 | **79** |
| Twilio + OpenAI Realtime speech-to-speech | 3 | 3 | 4 | 3 | 3 | 3 | 63 |
| Twilio + LiveKit Agents | 4 | 3 | 4 | 4 | 2 | 4 | 72 |
| Twilio + Pipecat Python | 4 | 3 | 4 | 4 | 3 | 3 | 72 |
| Twilio Agent Connect hiện hành | 4 | 3 | 3 | 4 | 3 | 4 | 71 |

**Chấp nhận** Relay primary vì đã có adapter signed loopback, playback gate, reconnect/receipt và deployment contract. Chọn Media Streams fallback có điều kiện vì control codec và queue, có thể thay provider. LiveKit/Pipecat đem thêm một pipeline/session service, kéo rộng integration và license cần kiểm. S2S hấp dẫn cho hội thoại nhưng cần kiểm ra tool/played state trước khi chứa giao dịch. TAC nhanh khi cần nhiều channel nhưng chưa có bằng chứng giữ ranh giới readback của code hiện tại. Quyết định đảo nếu Relay live playback không map được vào exact readback, hoặc fallback chứng minh outcome/cancel trên same carrier, ưu thế latency/cost và deploy được trước release. Chưa dùng fallback cho judge nếu các gate chưa chạy. [Voice research và nguồn](../../research/voice-runtime.md)

## ADR-02 · App, API, state và tooling

| Lựa chọn | Quyết định và điều kiện xem xét lại |
|---|---|
| Node 22, JavaScript ES modules và WebSocket ws | Giữ native HTTP/WSS với Twilio signature, npm và node:test. README ghi bản thử 22.23.5 và cảnh báo node:sqlite. TypeScript là lựa chọn cho public adapter/types khi tăng SDK người dùng, cùng Node hiện tại; không đổi toàn repo để có kiểu tĩnh. Fastify hữu ích khi route/plugin tăng, cần regression chữ ký và upgrade WSS. [Node SQLite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html) · [Fastify](https://fastify.dev/) · [Signed loopback](../../../tests/gateway.test.mjs) |
| Python, Go, Rust | Python là ứng viên khi cần Pipecat/audio toolchain; Go khi gateway thực sự bị tải goroutine và cấu hình cùng Node không đủ; Rust cho điểm nóng codec/DSP đã profile và có parity suite. Cả ba phải tái lập auth, lease, event ordering và tính năng repair. Chưa có số CPU/codec ngoài thử cục bộ để kích hoạt migration. [Pipecat](https://github.com/pipecat-ai/pipecat) |
| PostgreSQL, Redis, durable workflow | Giữ SQLite private một host, một transaction ghi state + receipt, đọc DB độc lập. PostgreSQL khi cần nhiều replica/app instance, shared authoritative outcomes hoặc yêu cầu HA; giữ unique key và CAS/transaction semantics. Redis là lớp phụ cho rate limit/cache phiên, không lưu nguồn trạng thái cuối. Durable workflow chỉ có lý do khi adapter nhiều hệ/cần đối soát dài hoặc compensation. [Transaction protocol](../../specs/transaction-protocol.md) · [PostgreSQL isolation](https://www.postgresql.org/docs/current/transaction-iso.html) |
| Agents SDK và MCP | Custom runtime nhỏ quản session và compiler. OpenAI Agents SDK có tools/session orchestration, Claude Agent SDK phù hợp nghiên cứu/coding workflow, LiveKit/Pipecat phù hợp media. Không đặt SDK, MCP hay context memory vào đường trực tiếp ghi lịch. Adapter chỉ được phép đề xuất hoặc tra cứu trong hạn quyền đã xác định. [OpenAI Agents SDK](https://openai.github.io/openai-agents-js/) · [Claude Agent SDK](https://platform.claude.com/docs/en/agent-sdk/overview) |
| Frontend và telemetry | Dùng inspector read-only hiện tại để coi order, receipt và version. Tiêu chí là dễ đọc, trạng thái phân biệt latest/history, keyboard/contrast và ít dữ liệu công khai. Giữ structured events và benchmark artifacts local. Thêm OpenTelemetry spans theo call/operation khi có nhiều process hoặc cần đối chiếu vendor. Trace không chứa voice, credentials, PIN/PII. [Inspector](../../../src/inspect.mjs) · [OpenTelemetry JS](https://opentelemetry.io/docs/languages/js/) |

Điểm tổng tham chiếu cho gói core/DB theo trọng số trên: Node 22/HTTP-WS/SQLite hiện có 93 (5/5/4/5/4/4), Node/TypeScript + Fastify + PostgreSQL 71 (4/3/3/4/3/4), Python + domain service hoặc Go gateway 61 (3/2/4/3/3/4), đổi sớm sang Rust/durable orchestration 51 (3/2/3/2/2/3). Điểm correctness cao của SQLite giới hạn ở một host và synthetic backend. Nếu yêu cầu HA hoặc mutation thật thì chấm lại với yêu cầu production.

## ADR-03 · Hạ tầng

| Hạ tầng | Khả năng và đánh đổi | Quyết định |
|---|---|---|
| AWS Lightsail Linux, us-east-1 | Gói `micro_3_0`, 1 GB RAM, 40 GB SSD và IPv4. Caddy nhận HTTPS/WSS rồi chuyển đến một tiến trình Node qua loopback. Dữ liệu SQLite nằm ngoài thư mục release. | **Chọn cho demo**, chưa cấp máy. Kiểm lại cấu hình DNS, chứng chỉ, proxy, giới hạn mạng, sao lưu và độ trễ trước mở số. [AWS Lightsail pricing](https://aws.amazon.com/lightsail/pricing/) · [Runbook AWS](../../operations/infrastructure.md) |
| Fly Machine + volume | Máy đơn với volume cục bộ có đường deploy tương tự và gần vùng người gọi/provider tùy vùng. Volume không tự replicate; máy/host restart có thể gián đoạn. Giá/credit account chưa xác minh. | Phương án host dự phòng khi có quyền triển khai và kiểm restore; không gắn thêm dịch vụ chỉ để chạy thử. [Fly Volumes](https://fly.io/docs/volumes/overview/) |
| Cloudflare Durable Objects | Có WebSocket hibernation và state, cần kiểm SDK/node:sqlite/filesystem/Twilio signatures/persistent isolation. Không giả định idle/call timers di chuyển nguyên trạng hoặc model placement. | Đánh giá nếu cần edge/routing sau khi có p95 mạng và nhiều region, ngoài release hiện tại. [Cloudflare WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) |
| AWS container service | Có đường hạ tầng doanh nghiệp, cần báo giá compute/ingress/EBS hoặc DB riêng, secrets, LB/tuning idle, region và quyền account. AWS ghi App Runner không mở khách hàng mới và nêu ECS Express Mode. | Không dùng App Runner làm đường dự phòng cho tài khoản chưa mở. So ECS khi có nhu cầu bảo mật/HA và ngân sách. [AWS App Runner runtime notice](https://docs.aws.amazon.com/apprunner/latest/dg/develop.html) |

Điều kiện phê duyệt deploy: đo cold/warm và queue p95 trên đúng vùng; xác minh giới hạn kết nối/lease bảo vệ không chặn giám khảo hợp lệ; pin Node; probe HTTP/DB, gọi PSTN thực và kiểm restore/receipt trước release; theo dõi sử dụng, eviction, CPU/RSS/P95 và egress. Provider data residency phải được xác minh theo hợp đồng và loại dữ liệu. Thử nghiệm sao lưu và đọc lại cần diễn ra trước khi thêm replica hay state cache. Tất cả giá/credits account và quyền thanh toán ở trạng thái chưa xác nhận.
