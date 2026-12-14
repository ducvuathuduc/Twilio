# Giao thức giao dịch qua giọng nói của PourShift

> HISTORICAL · This document records the original observations. Follow the [current map](../index.md) for current guidance.

**13/12/2026 · Đặc tả lát cắt demo và điều kiện mở rộng**

PourShift xử lý một tác vụ cho điều phối viên bê tông trộn sẵn tại Mỹ. Điều phối viên đổi giờ điều phối trên một đơn chưa vào mẻ. Khi người gọi sửa địa điểm, giờ hoặc đơn trong lúc đọc lại, chỉ phương án mới nhất có thể được xác nhận. Khi phản hồi bị mất, người gọi xác thực lại và tra cứu kết quả trong sổ. Mọi tên, giờ, quyền, PIN và dữ liệu đơn trong demo là dữ liệu tổng hợp. Phạm vi thực thi và số phép thử đã chạy được ghi ở báo cáo nghiệm thu.

## Phân loại vấn đề và kiểm chứng

| Lỗi quan sát được hoặc đã có tiền lệ | Điều kiện tái hiện trong PourShift | Cơ chế chuyển giao và phép kiểm |
|---|---|---|
| Nhận sai thông tin gần âm hoặc người nghe bỏ sót sai lệch khi đọc lại. Báo cáo ASRS ghi một ca 11.000 ft bị đọc thành 10.000 ft. | Lẫn tên điểm, giờ, hoặc hai đơn cùng kiểu. | Dùng định danh đơn/địa điểm và đọc lại phần thay đổi. Kiểm nhầm đối tượng, nhầm số và gán sai tham chiếu. [P01–P04](../references/sources/protocol.md) |
| Người nói tự sửa hoặc đổi ý, và cách diễn giải tạm thời bị thay thế sau khi nghe thêm. | “Dời West sang 12. Khoan, giữ West. Đổi East sang 13.” | Parse một lượt đã kết thúc thành đề xuất kiểu hóa. Chuyển intent sang revision mới hoặc quay lại hỏi, vô hiệu hóa lần xác nhận đang chờ. Kiểm cả câu “đồng ý, à khoan”. [P05–P06](../references/sources/protocol.md) |
| Giao tiếp bị chen ngang, đọc lại sai thứ tự hoặc xác nhận đến muộn. | Giọng người gọi cắt ngang output, sau đó phím cũ đến. | Tách ngắt phát âm khỏi hủy yêu cầu nghiệp vụ. Vô hiệu hóa lượt xác nhận và yêu cầu đọc lại. Kiểm sự kiện chen ngang trước xác nhận, phím đến trễ, phím sai hoặc challenge hết hạn. [P03, P04, P06, P17](../references/sources/protocol.md) |
| Đồng thời hoặc tiền điều kiện đã thay đổi giữa lúc nghe và lúc thực hiện. | Đơn vừa vào mẻ, cùng bản ghi vừa bị sửa hoặc giờ vừa mất khả dụng. | Kiểm quyền và điều kiện khớp revision tại điểm ghi, trong giao dịch. Tiến trình đến sau nhận conflict hoặc trạng thái không hợp lệ. Kiểm hai phiên tranh chấp cùng bản ghi, hoặc cùng giờ nếu quy tắc giữ chỗ áp dụng. [P06, P07, P12](../references/sources/protocol.md) |
| Yêu cầu bị gửi lại sau chậm, lỗi hoặc mất kết nối. | Phím/commit lặp, client nhận timeout, người gọi gọi lại. | Gắn mã thao tác vào đúng challenge và kết quả. Đếm hiệu ứng và receipt theo mã thao tác. Thử retry sau mất phản hồi và sau mở lại sổ. [P08–P11](../references/sources/protocol.md) |
| Kết quả máy khách chưa biết dù tác vụ có thể đã ghi. | Commit nội bộ thành công, ứng dụng mất ack trước khi nói kết quả. | Tra cứu nguồn sự thật có phân quyền. Kiểm lời thoại chờ xác minh, bản ghi đã đổi đúng một lần và receipt khôi phục trùng ID. [P07–P09, P11](../references/sources/protocol.md) |
| Sau commit phát hiện lệnh đã xác nhận vẫn sai hoặc chứng từ đã tác động hệ thống khác. | Nhập sai nhưng người gọi nghe và xác nhận. | Ghi yêu cầu điều chỉnh tham chiếu receipt và chuyển người có thẩm quyền xử lý. Tác vụ bù ở tương lai phải có xác nhận, mã, tiền điều kiện và bằng chứng mới. [P13–P16](../references/sources/protocol.md) |

Các nguồn mô tả rủi ro hoặc cơ chế ở những ngành tương ứng. Tần suất, thiệt hại và mức sẵn lòng trả của điều phối bê tông vẫn là giả thuyết thị trường. So sánh một baseline đọc lại thông thường với readback gắn revision trên cùng đầu vào, cùng adapter và cùng policy để đo phần tác động do giao thức. [P18](../references/sources/protocol.md)

## Chuyển lời nói thành đề xuất

Giao diện bên ngoài engine cung cấp sự kiện đã phân loại như `propose`, `confirm`, `interrupt`, `partial`, `clarify`, `cancel`, `handoff`, `disconnect`, `authenticate` và `status`. Tên sự kiện ở đây mô tả ngữ nghĩa giao thức. Hợp đồng mã dùng kiểu được xuất bởi `Engine.step`.

- Hành động có hiệu ứng duy nhất là `reschedule`. Dữ liệu kiểu hóa gồm tenant, tham chiếu phiên và người thao tác, `order_id` duy nhất, `site`, ngày phục vụ, giờ từ/đến, phiên bản đơn dự kiến và tham chiếu lượt phát ngôn. Trình diễn ấn định một ngày, giờ địa phương của demo, hai đơn West lúc 10 và East lúc 11, cùng các giờ đích 12, 13, 14 ban đầu còn trống.
- Chỉ lượt nói đã kết thúc mới tạo đề xuất. Transcript tạm có thể làm dừng phát lại hoặc vô hiệu hóa challenge. Mô hình hoặc bộ parse chỉ có quyền đề xuất. Runtime ánh xạ từ ngữ sang định danh trong tenant và báo thiếu/mơ hồ. Không suy diễn từ một chuỗi giống mã đơn khi có nhiều kết quả. Trong ví dụ nhiều đơn, “giữ West” loại thao tác với West. East được xử lý sau khi chỉ còn đúng một thao tác rõ ràng.
- Engine kiểm tra đúng vai trò điều phối, một đơn tồn tại trong tenant, trạng thái cho phép và giờ đích hợp lệ. Volume và trạng thái mẻ nằm ngoài hành động demo. Trạng thái hoặc giờ thay đổi sau readback phải được đánh giá lại ở điểm ghi. Giá trị dùng để đọc ra được lấy từ snapshot chuẩn của engine.

## Readback và trạng thái phiên

Một challenge demo gồm mã DTMF ngẫu nhiên bốn chữ số do engine sinh, một lần thử và hạn 60 giây. Mã gắn với phiên xác thực hiện hành, revision mới nhất, địa điểm, giờ trước/sau và phiên bản đơn. Scaffold lưu hash để giữ chỗ mã và không cấp lại cùng mã trong một sổ tổng hợp. Khi không còn tìm được mã mới trong giới hạn sinh mã, luồng chuyển người xử lý. `operation_id` là định danh nội bộ riêng. Chỉ nhận phím sau khi phát đủ readback và liên kết sự kiện phím với đúng generation của prompt khi tích hợp adapter điện thoại thật. Phản hồi thoại nên đọc các số tách bạch, chẳng hạn “Đơn East, đổi từ 11 giờ sang 13 giờ. Để xác nhận, bấm 5-1-8-4.” Ví dụ sử dụng mã minh họa.

| Từ | Sự kiện và điều kiện | Sang | Hiệu ứng |
|---|---|---|---|
| `LOCKED` | PIN demo đúng và phiên được cấu hình cho điều phối viên tổng hợp | `READY` | Cấp phiên xác thực. PIN sáu chữ số dùng trong demo. |
| `READY` hoặc `AWAITING_CONFIRMATION` | Đề xuất rõ, hợp lệ | `AWAITING_CONFIRMATION` | Tăng revision, vô hiệu hóa challenge trước, đọc lại snapshot mới kèm mã mới. |
| `AWAITING_CONFIRMATION` | `interrupt`, tín hiệu partial/lượt nói mới, hỏi làm rõ, hủy, handoff, mã sai hoặc hết hạn | `READY` hoặc đóng luồng khi handoff | Vô hiệu hóa challenge hiện tại. Việc hủy xóa yêu cầu chờ. Việc ngắt phát âm chỉ đòi hỏi đọc lại hoặc đề xuất lại. |
| `AWAITING_CONFIRMATION` | Xác thực, challenge, thời gian, phiên bản và nội dung đều khớp | `READY` sau khi phân loại kết quả | Đi qua cổng ghi trong cơ sở dữ liệu. Kết quả là `COMMITTED`, `FAILED`, hoặc tạm `UNKNOWN` từ góc nhìn người gọi. |
| Mọi trạng thái đang xác thực | Rớt cuộc gọi hoặc tái kết nối WebSocket | `LOCKED` | Vô hiệu hóa challenge. PIN mới cho phiên mới. Đề xuất chưa commit phải được nêu lại và đọc lại. |
| `READY` | `status` đã xác thực | `READY` | Đọc receipt đã lưu và được phép xem. Với demo, lệnh status đọc biên nhận mới nhất có nhãn latest. Sau PIN, nhập `*<revision>#` để tra đúng giao dịch theo mã tham chiếu được đọc trước khi duyệt, kể cả khi phát sinh giao dịch khác. |

Trong triển khai đa thao tác, `status` nhận mã giao dịch hoặc tập tham chiếu có đủ dữ liệu để phân giải đúng tác vụ. Nếu nhiều kết quả có thể khớp, hỏi lại trước khi cung cấp chi tiết. Caller ID và nội dung người gọi nhớ chỉ có thể hỗ trợ định tuyến. Adapter sản xuất cần cơ chế xác thực, giới hạn thử, kiểm tra nguồn sự kiện và quản lý phiên được đánh giá riêng trong threat model.

## Điểm ghi và các bất biến

SQLite là nguồn sự thật của scaffold. Khi nhận xác nhận hợp lệ, bắt đầu `BEGIN IMMEDIATE`, đối chiếu quyền, dữ liệu hiện tại trong tenant, phiên bản, trạng thái trước mẻ và giờ đích. Ghi thay đổi đơn với điều kiện phiên bản, ghi một receipt duy nhất cho thao tác, rồi đọc lại tác động trong giao dịch. Commit cả hai hoặc rollback cả hai. Trình bày kết quả cho người gọi sau khi commit và có bằng chứng từ sổ. SQLite chỉ cấp một lượt ghi tại một thời điểm. Tiến trình đã lấy được quyền ghi phải kiểm điều kiện nghiệp vụ và phiên bản hiện hành. [P20](../references/sources/protocol.md)

1. **Tính mới.** Một xác nhận chỉ có thể chấp nhận challenge hiện hành của đúng phiên và revision. `expire_at` được kiểm tra tại server. Sửa lần nữa tạo challenge khác. Nếu correction được engine chấp nhận trước commit, xác nhận cũ bị chặn. Nếu correction đến sau commit, hệ thống trình bày receipt và xử lý yêu cầu mới. Thứ tự dựa trên các sự kiện engine xử lý, do adapter phải đánh dấu bắt đầu nói hoặc ngắt lời kịp thời.
2. **Tính nhất quán.** Giao dịch chỉ có hiệu ứng khi trạng thái từ, địa điểm, phiên bản và các điều kiện nghiệp vụ hiện hành vẫn khớp phạm vi đã đọc lại. Một cập nhật thay đổi đúng bản ghi dự kiến, và mọi ràng buộc giờ phát sinh được kiểm trong cùng vùng giao dịch. Lỗi xung đột cần readback mới sau khi lấy lại trạng thái mới.
3. **Một hiệu ứng trong sổ cho một thao tác.** Mỗi `operation_id` có nhiều nhất một receipt đã commit. Scaffold từ chối nhập lại mã đã tiêu thụ và cho tra receipt bằng `status`. Với adapter nhận idempotency key, retry cùng khóa và cùng dữ liệu có thể dùng lại kết quả đã ghi. Chặn khi cùng khóa mang dữ liệu khác. Hai yêu cầu độc lập với cùng payload vẫn có thể là hai ý định khác nhau.
4. **Receipt có bằng chứng.** Scaffold lưu mã giao dịch, địa điểm, giờ trước/sau, phiên bản đơn sau ghi, revision, giờ commit và hash của lượt yêu cầu. Một sổ tương ứng một điều phối viên tổng hợp. Pilot nhiều người cần thêm định danh actor và đối tượng nghiệp vụ vào receipt. Bản ghi lịch sử giữ nguyên nếu đơn sau đó đổi lần nữa. Màn hình hoặc lời thoại phải phân biệt giờ được xác nhận trong receipt và giờ hiện tại nếu cả hai được hiển thị.
5. **Phân quyền nhất quán khi khôi phục.** Xác thực lại và tra cứu theo tenant. Challenge từ phiên trước đã vô hiệu. Bản ghi nháp chưa commit yêu cầu readback mới. Audit tối thiểu có ref sự kiện, diễn biến revision và kết quả kỹ thuật. Transcript thô, âm thanh, PIN và mã xác nhận nằm ngoài dữ liệu receipt.

Một xác nhận sai có thể xảy ra nếu bộ nhận giọng chọn sai đơn và người dùng vẫn bấm đồng ý. Mệnh đề kiểm thử là “write của sổ khớp đề xuất hợp lệ đã được chấp nhận”. Đo “write khớp ý định người gọi” riêng bằng ground truth ở cấp hội thoại.

## Phân giải kết quả nghiệp vụ

| Tình huống | Trạng thái có căn cứ | Hành động |
|---|---|---|
| Điều kiện không khớp hoặc lỗi đã được rollback | `FAILED` cho lần thử | Giữ giờ cũ. Khi phù hợp, hỏi lại với giờ/phiên bản mới. |
| Commit thành công và sổ chứng thực | `COMMITTED` | Đọc giờ mới và mã receipt. |
| WebSocket rớt, phản hồi mất hoặc mô phỏng `lostAck` sau commit | `UNKNOWN` tại biên quan sát đến khi đối soát | Nói “Tôi chưa xác minh được kết quả. Hãy xác thực lại để kiểm tra.” Tra sổ bằng mã thao tác, hoặc tra receipt gần nhất đúng người và phạm vi trong demo. Không tạo yêu cầu ghi mới trong bước đối soát. |
| Tác vụ nội bộ dừng bất thường và không thấy receipt | Còn `UNKNOWN` nếu writer gốc có thể đang chạy | Chỉ kết luận lần thử chưa ghi sau khi biết writer đã kết thúc và xác nhận tra cứu từ kho có thẩm quyền. Không dùng dữ liệu cache để suy diễn kết quả. |
| Đã có receipt rồi phát hiện thao tác nghiệp vụ sai | `COMMITTED`, tiếp theo là yêu cầu điều chỉnh nếu được phép | Handoff kèm receipt, trạng thái hiện tại và lý do. Dữ liệu sản xuất sau mẻ hoặc SLA ngoài phạm vi pilot yêu cầu người có thẩm quyền xử lý. |

**Biên tích hợp sau pilot.** Nếu adapter tương lai gọi ERP/dispatch API qua mạng, VTE lưu thao tác trước khi gửi và chuyển từ `DISPATCHING` sang `COMMITTED`, `FAILED` hoặc `UNKNOWN`. `COMMITTED` cần bằng chứng downstream có thể liên kết theo mã thao tác. `FAILED` cần từ chối có thẩm quyền hoặc bằng chứng có thể chứng minh không có hiệu ứng. Chỉ retry cùng khóa và payload trong phạm vi hợp đồng vendor. Hết thời hạn idempotency hoặc chỉ có tìm kiếm eventual-consistent, chuyển người có thẩm quyền xử lý. Thao tác bù mới cần quyền, tiền điều kiện, ID và receipt riêng. [P08–P11, P13–P16](../references/sources/protocol.md)

**Lựa chọn cơ chế.** Một giao dịch nội bộ cùng audit và receipt đủ cho lát cắt demo. Outbox có ích khi một thay đổi đã ghi cần phát ra ngoài. Event sourcing có ích nếu cần dựng trạng thái từ toàn bộ chuỗi sự kiện. Temporal và saga có ích khi nhiều bước độc lập phải khôi phục qua thời gian hoặc bù một bước đã commit. Biên tích hợp thật cần chứng minh tính idempotent và khả năng đối soát của từng adapter trước khi mở quyền ghi. [P07–P14](../references/sources/protocol.md)

## Nghiệm thu giao thức

| Kịch bản | Điều kiện đạt |
|---|---|
| West được đề xuất → ngắt lời → East được đề xuất → phím cũ → đọc lại và xác nhận East | West giữ 10, East chỉ đổi sang giờ đích sau challenge mới, một receipt. |
| Một sự kiện xác nhận bị phân phát hai lần | Một hiệu ứng và một receipt. Sự kiện lặp chỉ nhận kết quả đã có hoặc hướng dẫn tra cứu. |
| Đơn chuyển sang đã batching hoặc phiên bản đổi trước xác nhận | Giao dịch bị từ chối. Bản ghi giữ trạng thái do thao tác hợp lệ khác tạo ra. |
| Giá trị mơ hồ, ngoài khung, vai trò sai, mã sai, mã hết hạn hoặc phiên đã ngắt | Sổ nghiệp vụ không có thêm receipt thành công. |
| Lỗi phát sinh trước commit | Cập nhật đơn và receipt đều rollback. |
| `lostAck` sau commit rồi khôi phục | UI/thoại tạm báo chưa xác minh. Sau PIN và `*<revision>#`, đọc đúng receipt, không có ghi lặp. |
| Chạy lại từ kho bền sau dừng tiến trình | Receipt và version đơn còn tồn tại. Nếu runner dùng kho trong bộ nhớ, ghi rõ giới hạn và đo riêng với kho tệp. |
| Nhà cung cấp xuất bản lại sự kiện hoặc trả về timeout khi có tích hợp ngoài | Đối soát theo mã thao tác, hoặc giữ kết quả `UNKNOWN` và handoff. Đây là phép thử mở rộng cho adapter sản xuất. |
