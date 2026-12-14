# Kiến trúc hệ thống PourShift

> HISTORICAL · This document records the original observations. Follow the [current map](../index.md) for current guidance.

**ADR và hợp đồng của bản 0.1, 13/12/2026.** Một dịch vụ Node.js, một sổ SQLite, một bàn điều phối tổng hợp. Ranh giới cam kết là cơ sở dữ liệu của mẫu. [Giao thức và phân loại lỗi](transaction-protocol-phase-i.md) · [Sổ bằng chứng kỹ thuật](../references/source-ledger.md) · [Yêu cầu F01–F10](../product/requirements.md)

```mermaid
flowchart LR
  A["Người gọi"] -->|PSTN| B["Twilio Voice"]
  B -->|POST /voice| C["Gateway kiểm chữ ký"]
  C -->|TwiML| B
  B <-->|"Conversation Relay · WSS"| D["Phiên thoại"]
  D -->|Lượt cuối| E["Kiểm tra nguồn lời nói"]
  E <-->|"Đề xuất JSON"| F["GPT-5.4 mini"]
  E -->|Lệnh có kiểu| G["Chính sách và bản sửa ý định"]
  D -->|"PIN · nhập mã · tra cứu"| G
  G <-->|"Cập nhật có điều kiện + receipt"| H[("Sổ đơn SQLite")]
  H -->|Kết nối chỉ đọc| I["Kiểm tra độc lập CLI hoặc HTML"]
  G -->|Kết quả có bằng chứng| D
```

Mũi tên PSTN, TLS công khai và model mô tả đường triển khai cần thử. Mẫu chạy tại máy sử dụng sự kiện và phản hồi model dựng sẵn, ghi SQLite thật. Các bài gateway dùng client loopback, chữ ký SDK với khóa thử sinh ngẫu nhiên và HTTP/WS nội bộ.

## Các quyết định kỹ thuật

| ADR | Chọn và lý do | Phương án khác, chi phí thay đổi và điểm mở lại |
|---|---|---|
| 01 · Voice | [Conversation Relay](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages) để nhận transcript, DTMF, ngắt lời và gửi văn bản. Chỉ cần vận hành một socket tự quản cho mỗi cuộc. [TwiML](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay) cho chọn các sự kiện cần thiết. | [Agent Connect](https://www.twilio.com/docs/conversations/agent-connect) phù hợp nếu cần SDK đa kênh, memory, orchestration. Chưa cần hồ sơ xuyên kênh. [Media Streams](https://www.twilio.com/docs/voice/media-streams) có audio thô hai chiều, phải ghép STT/VAD/TTS và xử lý buffer. Mở lại nếu không đối chiếu được playback. [Elastic SIP](https://www.twilio.com/docs/sip-trunking) hợp với tổng đài hoặc hạ tầng SIP có sẵn, tăng việc cấu hình media và vận hành. Không có kết quả đo độ trễ so sánh. |
| 02 · Dịch vụ | Node 22.23.5 sẵn trên máy, ESM, SDK Twilio cho chữ ký, `ws` cho nâng cấp, một tiến trình dùng cùng ngôn ngữ cho benchmark. | Python/FastAPI hỗ trợ cùng kiến trúc nhưng thêm bộ phụ thuộc và vòng đời khác. Không cần framework web, queue hay nhiều agent runtime. Với cao tải, tách công việc đồng bộ khỏi vòng lặp sự kiện. |
| 03 · Hiểu lệnh | [OpenAI snapshot](https://developers.openai.com/api/docs/models/gpt-5.4-mini), Responses API, schema nghiêm ngặt. Đối chiếu site và giờ với câu gốc. PIN, mã, hủy và status chuẩn đi đường quyết định cục bộ. | Lựa chọn để thử nghiệm, chưa thắng bất kỳ model nào. Regex-only là đối chứng chi phí thấp. Thử model nhỏ hơn trên cùng corpus, giá thực, tỷ lệ hỏi lại và lỗi sai đơn. Không định tuyến sang model khác chỉ vì model đầu từ chối. Chưa xác minh hạn mức nhà cung cấp nào. [Kết quả bộ lọc](../specs/benchmark.md) cho thấy độ phủ là điểm nghẽn. |
| 04 · Runtime ghi | [SQLite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html) trên đĩa bền, khóa ghi và ràng buộc unique. Tốc độ triển khai và kiểm tra trực tiếp có lợi cho mẫu một bàn. `node:sqlite` phát cảnh báo experimental trên máy chạy. | Đồng bộ có thể chặn event loop. Dùng PostgreSQL với ràng buộc, phân quyền và kiểm phiên bản khi nhiều replica hoặc nhiều tenant. Outbox khi có thông báo ngoài DB. Temporal/saga chỉ khi thật sự có nhiều tác vụ ngoài sổ có thể đối soát hoặc bù. |
| 05 · Kiểm chứng | CLI chỉ đọc, ảnh chụp HTML, node:test, oracle đọc từ kết nối riêng và journal bằng trigger. Không cần tài khoản dashboard hoặc pipeline phân tích thoại. | Chưa có metrics trực tuyến, cảnh báo hoặc audit chống sửa. Cần trước khi mở số. Tách log kỹ thuật khỏi sổ nghiệp vụ, giám sát lag, mẫu lỗi và ngân sách. |
| 06 · Deploy | Đề xuất một [Render Web Service hỗ trợ WebSocket](https://render.com/docs/websocket) vùng Mỹ với [persistent disk](https://render.com/docs/disks). Dùng endpoint công khai cố định, một instance. [Chi phí](../product/economics.md). | Không dựa vào filesystem tạm thời hay máy ngủ. Tự quản VM cần thêm TLS, backup và trực vận hành. Chưa tạo dịch vụ. Nếu có credits khác, chỉ thay khi xác nhận thời hạn, WSS, vị trí dữ liệu và khôi phục. |

## Pipeline thoại và điều khiển thứ tự

1. `src/server.mjs` nhận POST có chữ ký, đối chiếu AccountSid và CallSid, cấp đường dẫn riêng. Chỉ chấp nhận upgrade có chữ ký và setup khớp tài khoản/cuộc gọi. Khóa danh tính người gọi tách khỏi chữ ký của Twilio.
2. Relay cung cấp STT, endpointing và TTS. `partialPrompts=true`, `interruptible=speech`, `reportInputDuringAgentSpeech=any`, `echoPromptFiltering=true`. Tín hiệu giọng nói ban đầu thu hồi quyền của draft, kể cả khi tiếng ồn bị nhận nhầm. `last=true` là mốc xử lý ngôn ngữ, không có nghĩa người gọi đã đồng ý. Có thể đánh đổi tần suất hỏi lại với độ nhanh nhận lượt qua speech timeout hoặc turn detection sau khi đo.
3. `src/relay.mjs` hủy suy luận cũ bằng AbortController trước lượt mới. `src/compiler.mjs` kiểm tra câu ngắn, cặp site/giờ, xử lý sửa rõ ràng, từ chối nhiều tác vụ. Chỉ đề xuất khi model trả thành công đúng schema và khớp giá trị. Timeout 3,5 giây cho request. Không có phím, quyền hoặc kết quả ghi trong schema model.
4. Lời đọc lại được sinh từ trạng thái có cấu trúc, gồm reference, giờ cũ, giờ mới, mã xác nhận ở cuối. Gửi một câu hoàn chỉnh với `last:true`, tránh phát dở nội dung quan trọng khi model chưa trả đủ. Để giảm trễ, giữ lượt ngắn, trả phản hồi cục bộ cho DTMF, không chờ model ở bước ghi. Không phát câu hứa thành công sớm. Khuyến nghị [streaming và reconnect](https://www.twilio.com/docs/voice/conversationrelay/best-practices) áp dụng cho lời thoại dài khi không ảnh hưởng hợp đồng xác nhận.
5. Chỉ nhận nhập mã sau khi ghép `tokensPlayed` khớp toàn bộ readback đã chuẩn hóa. Đây là giả định cần kiểm tra với nhà cung cấp. Event xác nhận phát TTS không chứng minh người nghe hiểu nội dung. Trường hợp phát thiếu, sai định dạng hay ngắt giữa chừng, phím không được ghi đơn. Sai thứ tự giữa tín hiệu giọng nói và DTMF từ nhà cung cấp vẫn cần đo.
6. `src/engine.mjs` giữ draft trong phiên và số bản sửa trên đĩa. Một bàn chỉ có một đề xuất mới nhất. Xác nhận tiêu thụ quyền một lần. UPDATE có điều kiện và INSERT receipt chung giao dịch, đọc lại trước khi COMMIT, lấy receipt sau COMMIT. Khi chưa rõ kết quả, tra bằng reference, không gửi lại lệnh đổi.
7. Khi WebSocket mất và Twilio còn giữ cuộc gọi, `applicationReconnect=true` có thể phát lại sự kiện cũ. Trong cùng tiến trình, yêu cầu sessionId cũ, bỏ input đến khi thấy bằng chứng phát lời chào reconnect mới, xác thực lại. Nếu tiến trình mất registry hoặc socket trước chưa đóng, có thể cần cúp và gọi lại. Cuộc gọi mới bắt đầu không có quyền. Chỉ khôi phục receipt đã ghi. Không khôi phục PIN hay quyền ký.

## Mô hình dữ liệu và điểm mở rộng

[Định nghĩa thực thi](../../src/engine.mjs) là nguồn chuẩn cho DDL. Các bảng dùng SQLite STRICT, không có migration cho dữ liệu ngoài demo.

| Bảng / thực thể | Trường và ràng buộc | Ý nghĩa |
|---|---|---|
| `orders` | `site TEXT PK, hour INTEGER UNIQUE NOT NULL, version INTEGER NOT NULL, status TEXT NOT NULL` | Site là khóa riêng cho fixture, không suy ra tên địa điểm là khóa duy nhất ở khách hàng. Chỉ pending được đổi. |
| `challenges` | `revision INTEGER PK, code_hash TEXT UNIQUE NOT NULL` | Đặt trước mã chưa dùng trên toàn bàn. Không lưu mã rõ, không xóa khi đang phục vụ. Mã ngắn có không gian hữu hạn, băm không bảo vệ khỏi dò ngoại tuyến. Hết lượt cấp thì chuyển người. |
| `receipts` | `id TEXT PK, site TEXT, old_hour INTEGER, new_hour INTEGER, version INTEGER, revision INTEGER UNIQUE, committed_at TEXT, source_hash TEXT, UNIQUE(site,version)` | Giờ và version bắt buộc. Engine ghi đủ UUID, revision, UTC ISO và băm yêu cầu. Các baseline thử nghiệm dùng cùng schema và có thể để trống metadata. Không hiển thị băm trên inspector. |
| Draft trong RAM | UUID, bản sửa, ảnh chụp đơn, giờ mới, băm nguồn, mã, hạn, phiên đã xác thực | Không bền qua rớt mạng. Lời nói thô chỉ dùng lúc xử lý. Ghi nhận xác nhận qua việc tiêu thụ mã và receipt. Chưa có log chữ ký của người gọi hoặc bằng chứng không thể chối bỏ. |

Đổi vertical ở điểm biên kiểm tra `site/hour/status`, truy vấn đặt chỗ và cách đọc receipt. Chưa tách SDK. Adapter tương lai cần tra phiên bản có thẩm quyền, thao tác có điều kiện với operation ID và tra kết quả theo ID. Tích hợp không có các năng lực này chỉ cho nhận yêu cầu chờ người duyệt. Phải xác minh thủ tục ứng dụng của từng nhà máy, mốc giờ, múi giờ, hạn thay đổi, bơm, tải, tuyến xe, chuỗi xe, quyền nhà thầu và phí trước mọi quyền ghi.

## Hợp đồng giao diện

| Kênh | Dữ liệu vào và bảo vệ | Đầu ra hoặc lỗi |
|---|---|---|
| `GET /health` | Không dữ liệu cá nhân | 200 `ok` là liveness. Khởi động thử mở sổ và seed. Cần probe ghi và đọc lại riêng để phát hiện lỗi đĩa sau khởi động. |
| `POST /voice` | Form Twilio tối đa 16 KiB ký theo origin HTTPS cấu hình, AccountSid và CallSid | 200 TwiML trỏ tới `wss://host/relay/<nonce>`. Gửi lại cùng SID trong lease nhận cùng route. Lỗi 400/403/413/429. |
| WSS upgrade | Chữ ký theo URL tuyệt đối HTTPS/WSS và route đã cấp, socket duy nhất tại một thời điểm | Từ chối 403. Phiên thử tối đa 240 s, 12 lease mỗi cửa sổ 4 phút, tối đa 4 kết nối/lease. |
| WSS vào | `setup{accountSid,callSid,sessionId,connectionType}`, `prompt{voicePrompt,last}`, `dtmf{digit}`, `interrupt`, `error`, `info{name:"tokensPlayed",value}` | Frame tối đa 16 KiB. Thiếu setup sau 5 s thì đóng. Giới hạn 16 prompt cuối. Bỏ sự kiện lạ. Luồng rỗng, quá giới hạn, setup sai và lỗi nghiêm trọng dẫn tới đóng. |
| WSS ra | `{type:"text",token,last:true}` | Lời đọc từ policy. Không gửi thông tin chẩn đoán nội bộ tới cuộc gọi. |
| Nội bộ | `auth(pin)`, `propose(site,hour,source)`, `confirm(code)`, `status(revision?)`, `cancel/partial/interrupt/escalate/clarify/disconnect/reconnect` | `ready/denied/locked/proposed/invalid/conflict/paused/cancelled/escalated/clarify/failed/unknown/committed/verified/empty`. Chỉ proposed có mã. Chỉ committed/verified có receipt. Không mở REST ghi đơn. |
| Điều tra | `npm run inspect` hoặc `node src/inspect.mjs --html` | Kết nối SQLite chỉ đọc. Tên trường, công trường, giờ, trạng thái, phiên bản, UUID, revision, thời điểm. Bản tĩnh cần tạo lại sau thay đổi. |

**Vận hành và kiểm chứng** nằm trong [README](../../README.md), [AGENTS](../../AGENTS.md) và [mô hình đe dọa](../security/threat-model.md). Các cờ tắt kiểm tra và fault chỉ tồn tại trong harness nội bộ. Ứng dụng không đọc chúng từ mạng hay biến môi trường.
