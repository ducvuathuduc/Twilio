# Sổ bằng chứng · VTE / PourShift

**Bổ sung 14/12/2026.** Nguồn theo từng hàng, kèm phạm vi áp dụng và hạn chế tại [20 bài Anthropic và 3 bài liên quan](../research/anthropic-engineering.md), [OpenAI và Codex](../research/codex-engineering.md), [kiến trúc thoại](../research/voice-runtime.md), [ngôn ngữ](language-capabilities.md), [Cartesia](../specs/audio-pipeline.md), [chi phí](../evidence/economics/cost.md), [công nghệ](../architecture/adr/technology.md), [SDK](../specs/integration-sdk.md), [MCP](../specs/mcp-integration.md) và [phản biện thị trường](../research/competitive-gaps.md). Số liệu quan sát tại máy nằm trong [bảng thí nghiệm V2](../evidence/benchmarks/overview.md). Ảnh trang tài khoản là nguồn tự cung cấp theo thời điểm, không phải bằng chứng đã truy cập hoặc tiêu thụ dịch vụ. Không xuất bản bất kỳ ảnh nào chứa thông tin đăng nhập.

Mốc đối chiếu **13/12/2026, ICT**. Sổ này gồm chỉ mục và các phần chi tiết có mã ổn định. Mỗi phần ghi nguồn, ngày nếu có, bằng chứng, giới hạn, mức tin cậy và hệ quả cho quyết định. Không cộng số hàng thành số nghiên cứu độc lập. Một số tài liệu xuất hiện ở nhiều phần và có trang trích lại công bố của vendor. Ngày thiếu là không thấy ngày tin cậy trong nguồn đối chiếu.

| Mã | Tập bằng chứng | Dùng để quyết định |
|---|---|---|
| H01–H16 | [Devpost, Twilio, giám khảo và cuộc thi trước](sources/competition.md) | Điều kiện cứng, thời gian, tính hợp lệ, rủi ro ý tưởng trùng. |
| D01–D27 | [Quy trình, điều khoản và bằng chứng buyer](sources/discovery.md) | Phân biệt chi phí do dời trễ với lợi ích có thể quy về sản phẩm. |
| C01–C44 | [Nền tảng, mã nguồn, issue, release, nghiên cứu và đối thủ](sources/competitors.md) | 30 mục trong ma trận chính, đối chiếu dự án gần nhất. C20 và C41–C44 khiến phải thu hẹp tuyên bố. |
| G01–G25 | [Châu Á, Việt Nam và đối chiếu Mỹ/Âu](sources/regions.md) | Độ phổ biến của tác vụ đặt lịch, xử lý ngoại lệ giao nhận, GHN và rủi ro HTTP 200. |
| P01–P20 | [Kỹ thuật giao dịch và chuyển giao nguyên lý](sources/protocol.md) | Readback, transaction, concurrency, retry, bù, phục hồi. |
| PC01–PC04 | [Compiler và JSON Schema](sources/compiler.md) | Giới hạn model, độ hợp lệ của proposal, xử lý refusal. |
| Q01–Q10 | [Benchmark, prior art, oracle](sources/qa.md) | Tại sao kiểm DB, giới hạn tên gọi, phân lớp test và nguy cơ rò oracle. |
| F01–F14 | [Giá, credit, hạ tầng và sử dụng](sources/cost.md) | Chi phí dự kiến theo điều kiện tài khoản, so sánh phương án speech. |

## Cách đọc

- **VERIFIED FACT** xác minh nội dung tài liệu, mã hay điều khoản trong phạm vi ghi rõ. Công bố sản phẩm không tự xác minh hiệu quả thực địa.
- **RESEARCH HYPOTHESIS** cần phỏng vấn, pilot hoặc phép thử mới. **ENGINEERING ASSUMPTION** là ràng buộc ước lượng hay lựa chọn thiết kế đang chờ xác thực.
- **UNVERIFIED CLAIM** gồm phát biểu marketing, rollout tương lai, kết luận thiếu dữ liệu độc lập. **MEASURED RESULT** yêu cầu phép đo đã chạy, loại kiểm thử và cách tái lập.

## Sổ kỹ thuật bổ sung

Các hàng S01–S11 là VERIFIED FACT về tài liệu đọc ngày 13/12/2026, trừ điểm ghi riêng. Không ghi ngày phát hành nếu trang tài liệu động không nêu mốc ổn định.

| ID và nguồn | Quan sát | Giới hạn, tin cậy và quyết định |
|---|---|---|
| S01 [WebSocket messages](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages) · [TwiML](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay) | Setup, last, interrupt và dtmf là sự kiện khác nhau. Phải yêu cầu nhận input trong lúc nói và bật tokens-played. | Cao về giao diện. Không chứng minh người nghe hiểu. Xử lý ngắt lời riêng với hủy lệnh. |
| S02 [Best practices](https://www.twilio.com/docs/voice/conversationrelay/best-practices) | Với applicationReconnect, có thể đệm tới 500 sự kiện hoặc 10 giây rồi phát lại. | Cao về mô tả, chưa đo thật. Khóa phiên mới, bỏ phím buffered trước lời chào lại. |
| S03 [Twilio security](https://www.twilio.com/docs/usage/security) · [Onboarding](https://www.twilio.com/docs/voice/conversationrelay/onboarding) · [SDK](https://github.com/twilio/twilio-node) | Kiểm chữ ký của Twilio ở webhook và nâng cấp WS với URL chuẩn. | Cao cho nguyên tắc. Proxy thực và dạng URL cần thử thật. SDK xác minh nguồn request, PIN riêng cho demo. |
| S04 [Agent Connect](https://www.twilio.com/docs/conversations/agent-connect) · [Media Streams](https://www.twilio.com/docs/voice/media-streams) · [Elastic SIP](https://www.twilio.com/docs/sip-trunking) | Middleware đa kênh, audio thô hoặc kết nối SIP là các bề mặt khác nhau. | Cao cho kiến trúc, chưa có benchmark so sánh. Chọn Relay theo phạm vi và thời gian. |
| S05 [OWASP Transaction Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html) | Người dùng cần nhận diện dữ liệu quan trọng và cấp phép đúng nội dung giao dịch, có kiểm soát tại thời điểm thực hiện. | Cao cho nguyên tắc. Không chứng nhận PIN demo. Cấp mã mới và xác minh ngay trong transaction. |
| S06 [OWASP LLM Prompt Injection](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html) | Kiểm quyền tool và đối số tại biên thực thi. | Cao cho hướng dẫn. Không có lý do bảo đảm phát hiện mọi injection. Model không thể phát event xác nhận. |
| S07 [Node 22 SQLite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html) · [ws](https://github.com/websockets/ws) | DatabaseSync và statement tham số hóa, WebSocketServer hỗ trợ upgrade qua server sẵn có. | Cao trong API đã đối chiếu với runtime 22.23.5. Cảnh báo experimental và blocking I/O, kiểm lại tải trước pilot. |
| S08 [AWS Lightsail pricing](https://aws.amazon.com/lightsail/pricing/) · [Caddy reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) | VM Linux có thể chạy một gateway Node cùng proxy WebSocket và lưu sổ SQLite trên SSD local. | Đã tra gói qua CLI. Độ trễ, cấu hình TLS và khôi phục trên host chưa đo. |
| S09 [Ví dụ bên thứ ba về playback](https://github.com/undralg/pretty-good-ai-voicebot/blob/4e76da67f7d6384071910f6bd2e26f8e55e29710/src/pgai_voicebot/relay.py) · [Fixture công khai](https://github.com/undralg/pretty-good-ai-voicebot/blob/4e76da67f7d6384071910f6bd2e26f8e55e29710/tests/test_relay.py) | Mã ví dụ ghép trường value của info có name tokensPlayed. | Trung bình cho cách mã đó xử lý. **ENGINEERING ASSUMPTION** khi áp dụng cho mọi cấu hình Twilio. Thử payload và cách đọc số qua PSTN, không xem là contract đã đo. |
| S10 [OpenAI function calling](https://developers.openai.com/api/docs/guides/function-calling) | Function call đưa tên và đối số có cấu trúc để ứng dụng quyết định thực thi. | Cao cho định dạng, chưa thử model thật. Thí nghiệm trả phí độc lập dùng cùng đầu ra cho mọi nhánh. |
| S11 [Giấy phép MIT](https://opensource.org/license/mit) · [Thể lệ](https://twilio.devpost.com/rules) | Repo phải có giấy phép mở dễ nhận diện. Chọn mẫu MIT cho phần tự viết. | Cao cho yêu cầu. Phải kiểm chủ sở hữu, giấy phép phụ thuộc và hiển thị thực tế trước public. |
| S12 [Lát cắt demo](../../src/demo.mjs) · [Phiếu](../evidence/releases/sample.html) | MEASURED RESULT. West 10h v1, East 11h → 13h v2, một receipt truy lại được qua tham chiếu 2. | Cao trong lần chạy offline. Turn, playback, wire và phản hồi model tổng hợp. Không xem là ca PSTN. |
| S13 [Chạy đối chứng](../../benchmarks/RESULTS.md) · [Đo compiler](../specs/benchmark.md) | MEASURED RESULT. VTE và B+ hòa. Chỉ 7/28 câu hợp lệ của QA qua bộ lọc, không có kết quả inference thật. | Cao trong fixture. Không độc lập giữa các biến thể. Chặn tuyên bố ưu thế nền tảng và sẵn sàng thoại tự do. |

**Giới hạn truy cập.** Giá Relay lấy từ trang [Voice US](https://www.twilio.com/en-us/voice/pricing/us) và F04–F14 thay vì suy từ trang giá Relay riêng không cung cấp được nội dung trong lượt đọc. Các điểm chưa xác nhận khác gồm credits cá nhân, trial/account, triển khai vendor, quyền truy cập hệ thống nguồn, số điện thoại hoạt động, consent và nhu cầu trả tiền. Các đường dẫn nghiên cứu là tài liệu đối chiếu, không phải endorsement hoặc quyền sao chép tài sản.
