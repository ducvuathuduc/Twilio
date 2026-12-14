# Giao thức ý định V2

Subject: intent-protocol

**14/12/2026.** [Bộ diễn giải đã khóa](../../src/intent.mjs) → [bổ sung cách nói](../../src/route.mjs) → [cổng đối chiếu model](../../src/reason.mjs) → [phiên thoại](../../src/relay.mjs) → [engine](../../src/engine.mjs). Các thí nghiệm parser và bài gọi server được tách riêng trong [đánh giá](../evidence/language/evaluation.md).

## Hợp đồng

| Trường | Nơi sở hữu và điều kiện |
|---|---|
| Principal / tenant | Một operator mẫu được cấp quyền với cả bàn sau PIN, sổ do server chọn. Không có phân quyền doanh nghiệp đa bên. |
| Session và kênh | CallSid, sessionId kiểm tại gateway, relay theo socket. Mỗi kết nối mới mất quyền. |
| Lượt và thứ tự | Sequence cục bộ của prompt, interrupt hoặc error tăng trước xử lý. Controller của lượt bị hủy khi có input thay thế. Không có đồng hồ xuyên nhà cung cấp. |
| Utterance và nguồn | Một câu final và locale. Kiểm dữ liệu nhạy cảm cơ bản, tối đa 320 ký tự. Mã nguồn lời nói băm trong receipt. Không lưu raw transcript thành ký ức lâu dài. |
| Đề xuất có kiểu | `{type:"propose",site:"East" hoặc "West",hour:12/13/14,source}`. Operation duy nhất là reschedule trong ngày mẫu. Người gọi không được đặt ID, status, auth, fault hay cờ tắt kiểm tra. |
| Sửa, thiếu, mơ hồ | Bộ phân tích tách tín hiệu sửa, giữ nguyên site và tham chiếu đối diện. Không trả danh sách đầy đủ từng bản sửa. Thiếu slot hoặc không có active đủ rõ trả clarify. Không đoán ngày mai hoặc đơn thứ hai nếu chưa có căn cứ. |
| Intent, confirmation và execution | Khi đề xuất hợp lệ, adapter giữ chỗ revision toàn sổ. Pending ghép UUID, revision, site, snapshot/version, giờ, hạn và hash. Không cho model gửi code. Mã mới cần phát đủ và người gọi bấm đúng trong 60 giây. |
| Biên nhận | UUID, revision, version, giờ cũ và mới, UTC, hash. Đọc theo reference khi cần phục hồi. Mã tham chiếu không cấp quyền. |

`noop` là nghe đệm, không bao giờ cấp quyền. Khi còn active hợp lệ, đọc lại với mã và revision mới để tránh khôi phục phím cũ. `clarify` yêu cầu người gọi nói rõ, `cancel` chỉ bỏ nháp, `status` trả biên nhận mới nhất, `escalate` hướng dẫn liên hệ bàn điều phối. Hệ thống chưa chuyển máy. `confirm` chỉ phát sinh từ kênh DTMF sau xác thực, không thuộc tập model được sinh.

```mermaid
stateDiagram-v2
    [*] --> Locked
    Locked --> Listening: PIN hợp lệ
    Listening --> Resolving: final
    Resolving --> Listening: không rõ hoặc bị thay thế
    Resolving --> Reading: một thay đổi được đối chiếu
    Reading --> Suspended: partial hoặc interrupt
    Reading --> Armed: khớp nội dung phát
    Suspended --> Resolving: final mới
    Armed --> Suspended: bắt đầu lời mới
    Armed --> Listening: sai mã hoặc hết hạn
    Armed --> Checking: mã đúng
    Checking --> Recorded: version hợp lệ và verified
    Checking --> Listening: xung đột hoặc rollback
    Recorded --> Listening: hành động mới
    Listening --> Locked: kết thúc
```

Mất kết nối từ mọi trạng thái đóng quyền. Tiến trình chỉ biết các input đã nhận. Nếu phím cuối tới server trước tín hiệu người gọi bắt đầu sửa, giao dịch có thể đã commit. Lúc đó trả receipt và khởi tạo thay đổi mới. Xem [giao thức commit và bù](transaction-protocol.md).

## Thử nghiệm semantic

V1 giữ nguyên để tái lập. V2.0 và V2.1 là các bộ diễn giải tất định riêng biệt. Đường server gửi cả câu không nhận diện được tới model nếu qua kiểm tra ngoại lệ, không bắt khớp toàn bộ pattern trước khi thử inference. Để tạo đề nghị, model và router cục bộ vẫn phải đồng ý trên đúng hai trường. Schema strict không chứng minh ý định. Đường này có thể từ chối nhiều câu hợp lệ. Không tuyên bố đã giải quyết hiểu ngôn ngữ tự do.

Sau khi mở tập kiểm toán cuối, đã thêm kiểm phần mệnh đề chưa giải quyết theo sau giờ. [Kết quả trước](../../benchmarks/language/audit-before.json) và [sau](../../benchmarks/language/audit-after.json) cùng 24 câu. Đây là hồi quy sửa lỗi. Cần model thật và tập mới chưa đọc để đánh giá tổng quát. Thử single-model và second pass chỉ trên dữ liệu tổng hợp với giới hạn được phép. Không tự chuyển sang nhà cung cấp khác khi nhánh đầu từ chối. Kiểm tra `node --test tests/intent.test.mjs tests/route.test.mjs tests/runtime.test.mjs`.
