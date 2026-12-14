# Giao thức ý định V2

Subject: intent-protocol

**14/12/2026.** [Phiên thoại](../../src/relay.mjs) → [dịch vụ suy luận](../../src/reason.mjs) → [hợp đồng ngữ nghĩa](../../src/semantics.mjs) → [engine](../../src/engine.mjs). [Parser đã khóa](../../src/intent.mjs) và [router cũ](../../src/route.mjs) vẫn cung cấp đối chứng và bằng chứng cục bộ. Các lớp mô phỏng, model thật và PSTN được báo riêng trong [đánh giá](../evidence/language/evaluation.md).

## Hợp đồng

| Trường | Nơi sở hữu và điều kiện |
|---|---|
| Principal / tenant | Một operator mẫu được cấp quyền với cả bàn sau PIN, sổ do server chọn. Không có phân quyền doanh nghiệp đa bên. |
| Session và kênh | CallSid, sessionId kiểm tại gateway, relay theo socket. Mỗi kết nối mới mất quyền. |
| Lượt và thứ tự | Sequence cục bộ của prompt, interrupt hoặc error tăng trước xử lý. Controller của lượt bị hủy khi có input thay thế. Không có đồng hồ xuyên nhà cung cấp. |
| Utterance và nguồn | Một câu final và locale. Kiểm dữ liệu nhạy cảm cơ bản, tối đa 320 ký tự. Mã nguồn lời nói băm trong receipt. Không lưu raw transcript thành ký ức lâu dài. |
| Quyết định ngữ nghĩa | Schema strict gồm `type`, `site`, `order`, `hour`, `date`, `ambiguity`, `missing`, `reason`, `scope`. Một đề xuất phải có `site=order`, giờ 12, 13 hoặc 14, `same_day`, `single` và không có trường còn thiếu hay mơ hồ. Nhánh còn lại bỏ order/site/hour, không có trường cấp quyền, ghi hoặc phê duyệt. |
| Đề xuất cho Relay | Sau đối chiếu mới trả `{type:"propose",site,hour,source}`. Với câu router đọc được, đối chiếu site/hour. Với cách diễn đạt mới, kiểm một site và một giờ rõ ràng trong transcript trước khi mở readback. Một số phủ định, ngày ngoài phạm vi, số lượng và giờ lẻ bị chặn riêng. |
| Sửa, thiếu, mơ hồ | Model diễn giải sửa lời theo thứ tự, giữ nguyên đơn đã rút lại và dùng bản nháp đã biết khi có tham chiếu rõ. Thiếu cơ sở, có điều kiện, thêm thao tác hoặc không xác định ngày thì hỏi lại. Tên site đang có cũng là nhãn order mẫu, không phải ID lấy từ hệ thống khách hàng. |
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

V1, V2.0 và V2.1 vẫn tái lập được. V2.6 cho model diễn giải nghĩa của câu yêu cầu trước khi chấp nhận đề xuất có căn cứ. Nhánh tương thích các fixture tiêm trực tiếp chỉ nhận ba trường nếu thiếu danh tính response, khớp router và không còn đuôi câu chưa giải thích. Trong đường provider, refusal, lỗi mạng, deadline, JSON sai và output chưa hoàn tất đều hỏi lại. Dù model phân loại `noop`, chỉ backchannel cục bộ đã nhận dạng mới giữ khả năng đọc lại nháp với phê duyệt mới. Format JSON giúp kiểm kiểu dữ liệu. Giá trị ngữ nghĩa và bất biến giao dịch vẫn cần được kiểm riêng. [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) · [Function calling](https://developers.openai.com/api/docs/guides/function-calling)

Chạy `node --test tests/intent.test.mjs tests/route.test.mjs tests/runtime.test.mjs tests/semantics.test.mjs`. Bộ 24 cặp cũ dùng fixture nhắc lại đầu ra router cũ. Cải thiện trên bộ này chỉ kiểm khả năng giữ tương thích và giảm từ chối, không ước lượng chất lượng model mới. Bộ mệnh đề và cách diễn đạt chưa thấy cần đánh giá độc lập với phản hồi thật. Một đầu ra sai nhưng khớp thời gian và site vẫn có thể diễn giải nhầm ý định, vì vậy người gọi phải nghe đủ và phê duyệt đúng bản đề xuất trước khi engine ghi.
