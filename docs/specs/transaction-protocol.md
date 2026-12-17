# Giao thức giao dịch VTE v2

Subject: transaction-protocol

**14/12/2026 · Lát cắt cục bộ · PourShift**

Mô hình ngôn ngữ đề xuất. Relay thu hồi phê duyệt khi nhận tín hiệu lời nói mới và kiểm tra bằng chứng phát hết lượt đọc lại. `Engine.step` giữ quyền xác thực và phê duyệt. Adapter được tin cậy kiểm tra trạng thái nghiệp vụ tại điểm ghi và giữ receipt. Cả hai adapter cục bộ dùng cùng `Engine.step`. MCP chỉ đọc biên nhận và nằm ngoài đường commit của cuộc gọi. [Đặc tả Phase I](transaction-protocol.md) · [Adapter](integration-sdk.md) · [MCP](mcp-integration.md)

## Định danh và ranh giới

**17/12/2026 · Khôi phục khi mất ACK.** Mọi lệnh từ Relay đi qua nhánh thoại của Engine. Trước khi thực thi mã đã khớp, adapter ghi một tham chiếu cần đối soát vào sổ. Chỉ một tham chiếu được giữ trên bàn. Kết quả bị từ chối chắc chắn giải phóng nó. Nếu đã commit, cần phát đủ biên nhận đúng lượt. Nếu không biết kết quả, lập tức khóa quyền. Ngắt lời, đứt cuộc gọi hoặc khởi động lại trước khi phát xong đều giữ dấu đối soát.

Sau xác thực mới, chỉ truy vấn chính xác `*<tham chiếu>#` kèm bằng chứng phát biên nhận mới gỡ khóa. “Status”, một tham chiếu khác có thật hoặc bản đọc dở không đủ. Không có biên nhận thì liên hệ điều phối. Phải kiểm tra sổ trước khi can thiệp vì sự cố có thể xảy ra giữa đánh dấu và ghi. Không tự thử lại. [Engine](../../src/engine.mjs) · [Phục hồi qua hai adapter](../../tests/voice-recovery.test.mjs) · [Gọi lại có chữ ký](../../tests/recovery.test.mjs)

Đối chứng Engine trực tiếp trong replay lịch sử không đi qua Relay nên không có khái niệm biên nhận đã phát. Đối với Media Streams, mark hiện hành là bằng chứng transport, không chứng minh người nghe đã hiểu thông báo.

Đường Conversation Relay nhận [thông tin về nội dung TTS đã phát](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay#conversationrelay-attributes). Khi tra lại biên nhận còn chờ đối soát trên cùng phiên, từ lần đọc thứ hai dịch vụ thêm câu kết đánh số lần đọc theo ngôn ngữ. Phải nhận đủ phần kết hiện tại. Một bản sao callback cũ giống hệt nội dung chính không thể thay nó. Cách này giới hạn trường hợp đã tái hiện, không đảm bảo nguồn gốc từng đoạn TTS qua mọi lần reconnect. Media Streams có thêm tên mark riêng mỗi lần phát. Khi bộ nhận dạng hỏng, tín hiệu giọng vẫn ngắt cả lời đọc đề xuất lẫn biên nhận.

Thử [rớt socket rồi khởi động lại](../../tests/staging.test.mjs) dùng WSS mô phỏng theo giao thức Media Streams trên loopback đã ký. Đường kiểm thử giữ lại một lượt còn quyền tạo đề nghị sau khởi động lại. Sai tham chiếu hoặc tra đúng nhưng chưa trả mark đều không gỡ chặn. Đọc đúng hoàn tất mới cho mở menu, giữ nguyên một giao dịch.

| Định danh | Tạo và ràng buộc | Bằng chứng triển khai |
|---|---|---|
| `turnId` | Một lượt xử lý câu nói hoàn chỉnh trong phiên truyền tải. Một lượt mới làm lượt đang biên dịch hết hiệu lực. | Relay dùng identity của `AbortController` cho lượt; chưa xuất ID dạng chuỗi sang telemetry. |
| `utteranceSequence` | Thứ tự lời nói trong transport lease. Partial chỉ ảnh hưởng quyền phê duyệt và phát âm. Final tạo đề xuất mới sau kiểm tra supersession. | Relay xử lý theo sự kiện WebSocket tới; trong kiểm thử thứ tự được lập lịch rõ. Adapter truyền tải phát lại hoặc trộn nhiều stream cần sequence và generation đã xác minh trước khi đưa vào Relay. |
| `intentVersion` | Revision tăng dần của sổ synthetic, cấp khi `reserve` thành công. | SQLite dùng khóa hàng `challenges.revision`; JSON dùng thứ tự mảng lưu bền. Hai cuộc hội thoại dùng chung sổ có thể loại hiệu lực của đề xuất cũ dù khác site. Đây là chọn lọc bảo thủ cho bàn điều phối demo. |
| `confirmationVersion` | Cùng revision với snapshot readback và quyền phiên hiện hành, hết hạn sau 60 giây, chỉ một lần thử. | Gắn `code`, `before`, `hour`, `until` trong Engine. Readback phải phát đủ theo Relay. `Engine.step` trực tiếp là API tin cậy yêu cầu caller đã thi hành điều kiện phát lại nếu caller dùng thoại. |
| `executionId` | UUID cấp cho mỗi đề xuất sẵn sàng xác nhận, dùng làm `receipts.id` nếu commit. | Một phím lặp không tạo execution mới. Retry tra cứu bằng revision để tránh mơ hồ với receipt mới hơn. |
| `businessRecordVersion` | Số phiên bản đơn hiện tại. Snapshot readback có giờ và version cũ; bản ghi commit có version kế tiếp. | SQLite kiểm tra `WHERE` và `UNIQUE(hour)` trong write transaction; JSON giữ quyền ghi độc nhất và đối chiếu snapshot trước khi publish. |
| `transactionReceipt` | Liên kết revision, execution ID, site, giờ trước/sau, phiên bản, UTC và hash nguồn nội bộ. | SQLite ghi chung với dữ liệu đơn; JSON lưu chung một file publish. MCP chỉ xuất trường công khai được phép. |
| `cancellationGeneration` | Mọi interrupt, partial, lời nói mới, hủy, lỗi transport hoặc thay lease làm phase phê duyệt hết hiệu lực. | Relay reset readback/phím và abort compiler đang chờ, Engine reset challenge. Chưa có generation số bền cho callback từ nhà cung cấp không theo thứ tự. |

```mermaid
stateDiagram-v2
    [*] --> Locked
    Locked --> Ready: PIN đúng
    Ready --> AwaitingApproval: Đề xuất hợp lệ, giữ revision mới
    AwaitingApproval --> Ready: Lời nói mới, hủy, quá hạn, phím sai
    AwaitingApproval --> AwaitingApproval: Đọc lại một snapshot mới
    AwaitingApproval --> Executing: Đã đọc đủ và duyệt đúng revision
    Executing --> Ready: COMMITTED, FAILED, CONFLICT hoặc UNKNOWN
    Ready --> Ready: Tra receipt theo revision
    Ready --> Locked: Mất kết nối hoặc lease mới
    AwaitingApproval --> Locked: Mất kết nối hoặc lease mới
```

| Sự kiện | Quy tắc thực thi |
|---|---|
| Partial, sửa final hoặc mở đầu câu nói trong lúc chờ | Thu hồi challenge trước mọi `await` ở Relay và dừng tích lũy phím. Đề xuất hoàn chỉnh tiếp theo tạo revision mới. Một tiếng đệm như “ừm” hiện cũng thu hồi challenge. Tách phân loại backchannel sau khi có bằng chứng âm thanh, và giữ cơ chế chặn xác nhận trong thời gian bất định. |
| Ngắt lúc đọc | Khóa challenge trong Relay cho tới bằng chứng đọc hết lượt tương ứng. Phase I đối chiếu thông báo `tokensPlayed` với chuỗi đang phát. Nếu transport có thể trả callback cũ sau generation mới, cần liên kết callback với playback ID và kiểm thử thứ tự trước khi đưa vào tích hợp khác. |
| Xác nhận mang mã cũ, lặp hoặc không thuộc phiên | Tiêu thụ challenge trong phiên ngay lúc xử lý sự kiện. Mã khác, hết hạn, revision mới hơn, hoặc readback chưa đầy đủ sẽ không tạo commit. Tra lại bằng `status` có quyền, theo đúng revision. |
| Nhân viên khác sửa bàn sau preview | Adapter kiểm version, giờ hiện tại, `pending` và giờ đích trong vùng ghi. Preview chỉ để đọc lại. Kết quả `conflict` yêu cầu tạo đề xuất mới nếu còn phù hợp. |
| Timeout trước khi biết kết quả bên ngoài | Lát cắt cục bộ chỉ mô phỏng `lostAck` sau commit. Endpoint ERP tương lai phải giữ execution ID và đọc đối soát. Cho phép retry cùng ID trong cửa sổ idempotency có bằng chứng, nếu adapter đã khai báo. |
| Hủy sau commit | Giữ receipt cũ. Điều chỉnh là thao tác mới với readback mới. Nếu ERP hỗ trợ compensation cần khóa và receipt riêng, quyền và tiền điều kiện hiện hành. |
| Rớt kết nối | Xác thực lại qua transport lease mới. Truy vấn revision cũ chỉ đọc. Bất kỳ thao tác ghi mới nào cần readback mới. |

```mermaid
sequenceDiagram
    participant Caller as Người gọi
    participant Relay
    participant Engine
    participant Adapter
    Caller->>Relay: Lời sửa và phím xác nhận sau readback
    Relay->>Engine: confirm(code hiện hành)
    Engine->>Adapter: execute(snapshot, revision, executionId)
    Adapter->>Adapter: Kiểm điều kiện, ghi đơn và receipt
    Adapter-->>Engine: UNKNOWN khi mất ACK
    Engine-->>Caller: Yêu cầu tra số tham chiếu đã đọc
    Caller->>Relay: Xác thực lại và nêu revision
    Relay->>Engine: status(revision)
    Engine->>Adapter: receipt(revision)
    Adapter-->>Caller: Receipt đúng revision qua Engine và Relay
```

Điểm tuần tự hóa là `COMMIT` của SQLite hoặc publish bằng rename của JSON local. Sự kiện correction có thể vô hiệu hóa một challenge cho tới khi xác nhận đã được engine nhận và bắt đầu ghi đồng bộ. Nếu audio correction thực tế tới muộn qua kênh thoại, giao thức không đo lại được ý định của người gọi sau điểm ghi. Pha ghi hiện ngắn và đồng bộ. Adapter từ xa tương lai cần hợp đồng bất đồng bộ riêng, điểm gửi tường minh, timeout và trạng thái đối soát trước khi mở quyền. CAS cục bộ không mở rộng tự động sang API vendor. [Stripe Advanced error handling](https://docs.stripe.com/error-low-level) · [AWS idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) · [SQLite transactions](https://sqlite.org/lang_transaction.html)

## Bằng chứng và điều kiện mở quyền

- `node --test tests/order.test.mjs` chạy 24 seed × 48 sự kiện. Mỗi lịch được phát vào hai phiên trên từng adapter, so đầu ra và dữ liệu sau mỗi bước. So sánh chuẩn hóa ID ngẫu nhiên, bỏ mã challenge và giữ toàn bộ trường nghiệp vụ còn lại. Oracle bất biến xác minh từng ghi thay đúng một site, tăng version một lần, giữ giờ không trùng và các sự kiện khác giữ nguyên dữ liệu đơn lẫn receipt. Bộ kiểm tra yêu cầu xuất hiện `committed`, `denied`, `invalid`, `unknown`, `failed`, `verified` và `conflict`.
- `node --test tests/adapters.test.mjs tests/engine.test.mjs tests/relay.test.mjs` kiểm xác thực, snapshot/revision, hai kết nối SQLite trùng thời gian, mất ACK sau commit, rollback sau cập nhật, mở lại sổ, receipt chính xác, playback và kết quả compiler đến sau supersession. Một số kiểm thử dùng clock và fault cố định.
- `npm.cmd run bench` giữ bộ 108 kịch bản gốc và kiểm 6 cấu hình. Lần chạy sau khi tách adapter cho VTE 108/108 đúng trạng thái đơn và receipt, 18/18 phục hồi, 0 stale, 0 trùng. VTE và B+ đạt ngang nhau trong bộ gốc. Hash fixture `18f55746d93dfc00d4b2274513a4ba649958ceccc052c624bf6fcb24e6a5d934`.
- **Giới hạn.** Cạnh tranh hai phiên được mô phỏng bằng xen kẽ gọi đồng bộ. Kiểm thử riêng với hai handle SQLite chỉ bao phủ các ca đã ghi. Chưa thử phân hoạch WAN, mất điện, API ERP, replay âm thanh thật hay callback nhà cung cấp đến sai thứ tự. Muốn cho vendor ghi cần kiểm thử từng adapter với lỗi sau khi vendor đã áp dụng và tình huống phiên bản đổi ngoài PourShift.
