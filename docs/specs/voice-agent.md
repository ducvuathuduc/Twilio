# PourShift · Luồng cuộc gọi và ranh giới vận hành

Subject: voice-agent

**17/12/2026** · [Operator](../operations/console.md) chỉ đọc trên loopback. Staging trên AWS dùng [Media Streams và Cartesia](../../src/media-call.mjs). Mã không cấu hình vẫn chọn Conversation Relay. Trong tài liệu, lớp nội bộ `Relay` quản lý phiên cho cả hai transport. Tên lớp này không thể hiện Twilio product đang chạy.

Lời chào giới thiệu AI và yêu cầu PIN. Chỉ nhập qua phím. Sau xác thực, `#` mở menu, `1` chọn West hoặc `2` chọn East, tiếp theo `1`, `2`, `3` lần lượt chọn 12h, 13h, 14h. Phải nghe đọc lại và nhập mã mới. `#3` đổi khoảng lặng chờ kết thúc câu, `#4` đổi tốc độ đọc trên đường tự quản lý audio. `0` thoát menu. Tra cứu bằng `*<tham chiếu>#`. Khi đường truyền ngắt lúc đang phát biên nhận, phiên mới phải xác thực và tra đúng tham chiếu trước khi sửa tiếp. [Kiểm thử](../../tests/voice-recovery.test.mjs)

**Quyết định 14/12/2026** giữ PourShift là ứng dụng, định vị kỹ thuật là runtime cho quy trình đổi lịch bằng giọng nói. Sản phẩm được đánh giá bằng đúng giao dịch và khả năng truy lại sau gián đoạn. [Giao thức nghĩa](intent-protocol.md), [Ghi sổ](transaction-protocol.md), [phương án kiến trúc](../architecture/adr/technology.md).

## Ai có quyền làm gì

```mermaid
flowchart LR
  Caller["Caller with demo credentials"] --> T["Twilio Voice"]
  T <-->|"signed HTTPS + WSS"| App["PourShift service"]
  App <-->|"one untrusted proposal"| L["OpenAI Responses"]
  App <-->|"local transaction"| DB[("One synthetic desk")]
  Inspector["Authorized operator"] -->|"read-only"| DB
  Engineering["Engineering and QA"] -->|"fixtures and reviewed release"| App
  Cartesia["Cartesia Sonic and Ink"] <-.->|"opt-in"| Lab["Media Streams experiment"]
```

[AGENTS](../../AGENTS.md) và [harness](../../harness/README.md) chỉ điều phối công việc kỹ thuật. Nghiên cứu, MCP phát triển, filesystem, trình duyệt, hook hoặc SDK điều phối không phải công cụ của model cuộc gọi. Mỗi lượt có tối đa một request inference. Không có hội đồng agent trong đường phản hồi.

## Container, thành phần và triển khai

```mermaid
flowchart TB
  subgraph Host["Proposed US host · one Node process"]
    subgraph Application["Layer 1 · PourShift"]
      Gateway["server · POST voice, WS lease, stop and readiness"]
      UX["locales · desk and response templates"]
    end
    subgraph Voice["Layer 2 · Voice runtime"]
      Relay["relay · playback and input ordering"]
      Reason["reason · model and evidence agreement"]
      Route["route and intent · multilingual interpretation"]
      Relay --> Reason --> Route
    end
    subgraph Trust["Layer 3 · Transaction control"]
      Engine["Engine · identity, approval, revision and receipt"]
    end
    subgraph Integrations["Layer 4 · Adapter contract"]
      SQL["SQLite default"]
      JSON["Single-writer JSON alternative"]
      MCP["MCP stdio · local receipt reads only"]
    end
    Gateway --> Relay
    Relay --> UX
    Relay --> Engine
    Engine --> SQL
    Engine -.-> JSON
  end
  Proxy["Public HTTPS / WSS ingress"] --> Gateway
  SQL --> Disk[("Private persistent volume")]
  MCP --> Disk
  Probe["Private health monitoring"] --> Gateway
```

Host và ingress đã chạy cho staging cá nhân. MCP là tiến trình operator riêng khi cần. Cùng giao thức đã chạy với sổ JSON và SQLite. Việc đổi adapter cần sửa cấu hình khởi tạo đáng tin cậy và kiểm tra contract. Không có API mạng chọn file hoặc tắt điều kiện ghi. Thiết kế giới hạn một ngày và hai site.

## Hành trình cuộc gọi

```mermaid
sequenceDiagram
  participant P as Phone
  participant W as Twilio
  participant R as Relay
  participant M as Model
  participant E as Engine and adapter
  P->>W: Dial and enter demo PIN
  W->>R: Signed setup and keypad
  R->>E: Authenticate locally
  P->>W: Move West to noon
  W->>R: Final transcript
  R->>M: One turn and scoped context
  M-->>R: Candidate
  R->>E: Propose only after agreement
  E-->>R: Snapshot, revision, one-use challenge
  R->>W: Readback and reference
  P->>W: Keep West, move East to one PM
  W->>R: Interrupt then final
  R->>E: Invalidate West, resolve and prepare East
  W-->>R: Playback events
  P->>W: Four approval digits
  W->>R: DTMF
  R->>E: Commit if current, verify receipt
  E-->>R: Committed, conflict, failed or unknown
  R->>W: Speak only supported outcome
```

1. Chào bằng tiếng Anh và nói rõ đây là AI demo dùng dữ liệu mẫu. PIN chỉ nhập qua phím. Không tự động xác thực lại bằng số gọi đến. Ba lần PIN sai đóng socket. Thời hạn lease 240 giây, tối đa 16 final, bốn kết nối cho CallSid. Xem [threat model](../evidence/security/review.md).
2. Chỉ đổi một đơn đang chờ, cùng ngày, giờ tròn 12–14. Hỏi làm rõ khi mơ hồ. Không khẳng định đã giữ slot trong thời gian chờ. Khi nghe đệm, không ghi. Có thể cấp lại bản đọc với mã khác. Đổi ngôn ngữ theo [đặc tả](multilingual.md). Chưa có âm báo tiến trình khi model chậm. Sau tối đa 5,5 giây yêu cầu model bị abort và luồng hỏi lại. Khi người gọi cần người thật, thông báo liên hệ trực tiếp, chưa có transfer.
3. Không dùng token generated như bằng chứng phát. Khi phát đủ readback đã chuẩn hóa, người gọi bấm chính xác bốn chữ số, một lần thử, thời hạn tính từ lúc cấp. Không thu hồi việc đã commit nếu caller ngắt lời. [Kiểm tra session](../../tests/relay.test.mjs) và [phiên V2](../../tests/runtime.test.mjs).

## Gián đoạn và phục hồi

[Callback trạng thái của Twilio](https://www.twilio.com/docs/voice/twiml/stream#statuscallback) cung cấp tín hiệu độc lập khi mở, đóng hoặc có lỗi Stream. Với `VOICE_METRICS=1` trên đường Media Streams, tiếp nhận POST riêng, xác minh chữ ký theo URL đích, ràng buộc cuộc gọi hiện hành, lọc lặp và chỉ đưa loại sự kiện vào màn hình nội bộ. Không lưu lỗi gốc, SID hoặc tham số nhà cung cấp. Callback không công nhận đã phát, không cấp quyền, không mở cuộc gọi hay ghi sổ. Mất callback không được chặn giao dịch hợp lệ. Kiểm tra bằng callback đến sai thứ tự, trùng, sai chữ ký, sai Stream và sai tài khoản. [Xác minh webhook](https://www.twilio.com/docs/usage/webhooks/webhooks-security)

```mermaid
sequenceDiagram
  participant T as Transport
  participant S as Session
  participant C as Compiler
  participant A as Adapter
  T->>S: Partial / interruption
  S->>C: Abort previous generation
  S->>A: Revoke pending challenge
  C-->>S: Discard late completion
  S-->>T: Clear playback on Media Streams spike
  T->>S: Fresh final
  S->>C: Interpret using bounded context
```

Ở đường Relay, Twilio điều khiển phát âm và ngắt. `clear` thuộc [spike Media Streams](../../src/playback.mjs) riêng. [Báo cáo clock](../evidence/performance/latency.md) phân biệt hủy trong ứng dụng và audio thực tế dừng.

```mermaid
sequenceDiagram
  participant U as Caller
  participant S as New session
  participant E as Engine
  participant D as Durable ledger
  U->>S: Reconnect or redial
  S->>E: Start locked, require new PIN
  U->>S: Star, reference, pound
  S->>E: Scoped status by revision
  E->>D: Read historical receipt
  alt Found
    D-->>U: Site, before, after and version
  else Absent
    D-->>U: No verified receipt, contact dispatch
  end
```

Reconnect trong lease yêu cầu đúng CallSid và sessionId cũ. Mất socket xóa quyền, nháp và phím đang nhập. Lời chào mới nêu reference của lượt gần nhất nếu có, yêu cầu nói lại lời trong lúc rớt mạng. Bỏ qua input trước khi có bằng chứng phát lời chào. Bằng chứng đó không đánh dấu hết sự kiện phát lại. Sau đó bắt buộc nhập dấu thăng, mã reconnect mới bốn chữ số và PIN. Xác thực lại trong 30 giây, tối đa 550 frame, bộ đếm PIN sai giữ theo cuộc gọi. Không có trường nhận diện replay cho từng event nên một số câu phải nhắc lại. Đóng bình thường kết thúc lease. Redial mở phiên trắng, tra bằng mã cụ thể vì “status” đọc giao dịch mới nhất toàn bàn. Restart làm mất leases. Không tự gửi lại lệnh ghi. [Kiểm tra](../../tests/recovery.test.mjs) · [Sơ đồ intent](intent-protocol.md) · [giao dịch](transaction-protocol.md) · [chuyển ngữ](multilingual.md).
