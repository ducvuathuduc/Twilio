# PourShift · Yêu cầu sản phẩm và đặc tả phần mềm

Ngày 17/12/2026 · Phiên bản 0.2 · Quyết định **làm mẫu để kiểm chứng**. [Quyết định điều hành](product-decision.md) · [Truy vết nghiệp vụ](go-to-market.md) · [Backlog](backlog.md)

## Ai gặp khó khăn và lúc nào

Người phụ trách công trường gọi tới bàn điều phối khi thời điểm nhận bê tông thay đổi. Người trực điều phối có thể phải phân biệt nhiều đơn của cùng khách. Trộn xong là mốc vận hành quan trọng. [Nicolia](https://www.nicoliareadymix.com/ordering-concrete.html) yêu cầu liên hệ sớm và lưu ý không thể giữ mẻ đã trộn. [Phoenix](https://readymixphoenix.com/tips-on-ordering/) hướng dẫn gọi ít nhất hai giờ trước khi cần sửa đơn. Chính sách từng hãng khác nhau. Dữ liệu công khai chưa cho biết tần suất nhầm đơn, nhu cầu ngoài giờ hoặc chi phí sửa sai.

**Người sử dụng mẫu** là người gọi có quyền điều phối trên một sổ tổng hợp. **Người mua cần phỏng vấn** là trưởng điều phối hay chủ nhà máy ready-mix Mỹ có quyền với quy trình đổi lịch. Chỉ bàn điều phối có quyền chấp thuận lịch ở pilot. Nhà thầu không mặc nhiên có quyền đổi lịch xe. Nhu cầu điện thoại đến từ quy trình doanh nghiệp hiện hành, cần đối chiếu tỷ lệ xử lý qua portal. Không thiết kế để người lái thao tác bàn phím khi đang lái.

**Kết quả mong đợi.** Khi tôi sửa yêu cầu trong lúc nghe đọc lại rồi bị ngắt máy, tôi có thể xác định duy nhất đơn nào đã đổi, giờ trước và sau, phiên bản nào đã được ghi, mà không cần gửi lệnh thêm lần nữa.

## Phạm vi nghiệm thu

* Một sổ, một người dùng mẫu có quyền với hai đơn, một ngày dịch vụ cố định theo giờ địa phương của sổ. West 10h và East 11h cùng ở phiên bản 1, đang chờ. Các khung giờ cho phép ban đầu là 12h, 13h, 14h. Mỗi giờ chỉ một đơn. Đây là quy ước của fixture, không đại diện mô hình công suất thực của nhà máy.
* Chỉ đổi giờ một đơn đang chờ. Cho phép sửa đề xuất, hỏi lại, hủy bản nháp và tra lịch sử. Không đổi khối lượng, mix, giá, tín dụng, địa điểm, ngày, hủy xe, tạo đơn mới, xử lý tiền hoặc ghi vào dispatcher của bên thứ ba. Không có thao tác khôi phục tự động lên vật tư đã sản xuất.
* Người gọi thử nói tiếng Anh Mỹ, điều khiển bằng điện thoại và bàn phím. Giao diện kiểm tra là [phiếu trạng thái](../evidence/releases/sample.html) lấy qua kết nối chỉ đọc. Không thu âm tại ứng dụng. Xin phép và xác minh chính sách nhà cung cấp trước mọi thu thập có người thật.
* Trước pilot chỉ dùng đơn giả lập. Giai đoạn quan sát chỉ dùng dữ liệu được phép và không có quyền ghi. Mọi tuyên bố cải thiện chi phí phải qua [ngưỡng thương mại](go-to-market.md).

## Kịch bản thoại chuẩn

| Thời điểm | Người gọi | Hành vi bắt buộc |
|---|---|---|
| Vào cuộc | Nhập PIN demo sáu chữ số qua phím | Chào, nói rõ đang thử nghiệm AI. Trước đó không đưa lịch hay biên nhận. |
| Đề xuất | “Move West to noon.” | Đọc mã tham chiếu, tên đơn, 10 AM → noon, ngày demo và mã bốn chữ số. Chưa có thay đổi. |
| Nói chen | “Keep West. Move East to one PM.” | Dừng hiệu lực xác nhận West khi nhận tín hiệu đầu tiên. Đọc lại một đề xuất East 11 AM → 1 PM với tham chiếu và mã mới. |
| Chấp thuận | Nghe hết rồi nhập đủ mã đang có hiệu lực | Kiểm tra lại trạng thái và phiên bản. Đọc “Verified” chỉ sau khi lấy được biên nhận đã ghi. Chỉ cần một lần xác nhận cho lệnh ghi. |
| Cúp máy sau khi nhập | Gọi lại, nhập PIN, bấm `*<tham chiếu>#` | Tìm đúng lần đổi kể cả khi đã có giao dịch khác. Không có biên nhận thì nói chưa xác minh, hướng người gọi về điều phối. “Status” chỉ đọc biên nhận mới nhất của cả bàn. |
| Nói thiếu giờ hoặc yêu cầu nhiều lần đổi | “Move both.” | Hỏi lại một đơn và giờ. Không suy diễn “yes”, không giả vờ có người đã nhận chuyển máy. |

Ngắt lời dừng hiệu lực lượt xác nhận, không đảo một giao dịch đã commit. Không có cam kết giữ chỗ trong thời gian nghe. Các trường hợp xảy ra đồng thời lấy thứ tự sự kiện được máy chủ tiếp nhận. Cần thử cuộc gọi thật để định lượng độ trễ phát hiện giọng nói so với phím cuối.

## SRS và kiểm tra truy vết

| ID | Quy tắc có thể kiểm thử | Bằng chứng hoặc điều kiện phát hành |
|---|---|---|
| F01 | Chỉ nhận webhook đã ký đúng tài khoản và kết nối WSS có chữ ký theo đường dẫn của cuộc gọi đó. Không dùng số gọi đến làm quyền. | [Kiểm tra gateway](../../tests/gateway.test.mjs) cục bộ. Thử thêm proxy TLS và cấu hình thật trước G3. |
| F02 | Ba lần PIN sai kết thúc phiên socket. Rớt kết nối mất quyền. Reconnect yêu cầu đọc xong lời chào mới và nhập lại PIN. | [Phiên thoại](../../tests/relay.test.mjs), [kết nối lại](../../tests/gateway.test.mjs). Chưa chứng minh trên PSTN. |
| F03 | Prompt chưa kết thúc không sinh đề xuất. Chỉ nhận lệnh hợp lệ từ lượt cuối, kiểm tra cả thực thể và giờ trong lời nói. Model không có kênh nhập mã. | [Compiler](../../tests/compiler.test.mjs), [đo khả năng tiếp nhận câu](../../benchmarks/coverage.mjs). |
| F04 | Một đề xuất mới thay thế bản cũ. Khi đổi ý, hủy, xin trợ giúp, phát lỗi, nhận partial hoặc ngắt lời, mã trước mất hiệu lực. | Mã cũ đến muộn, kết quả model trả sai thứ tự, phím tới trước khi đọc xong đều không ghi. [Relay](../../tests/relay.test.mjs) |
| F05 | Mã chỉ dùng một lần trong dưới 60 giây, thuộc phiên hiện tại và bản sửa mới nhất của bàn. Mọi xác nhận sai cần tạo đề xuất mới. | [Engine](../../tests/engine.test.mjs), bộ ca F, S, I. |
| F06 | Tại commit, đơn còn chờ, giờ cũ và phiên bản còn khớp, giờ mới được phép và chưa bị chiếm. | Cạnh tranh V, điều phối viên sửa đơn, chuyển sang batched, trùng giờ đều từ chối. |
| F07 | Ghi đơn và biên nhận nguyên tử. Không hứa thành công khi mất phản hồi. Kiểm tra độc lập số lần ghi. | Các ca T, W, P và [đối chiếu lịch sử thật](../../tests/inspect.test.mjs). |
| F08 | Tra cứu sau gọi lại chỉ đọc, đúng reference, tách trạng thái hiện tại khỏi lịch sử. | Test hai giao dịch xen kẽ và [chạy lại toàn bộ ví dụ](../../tests/demo.test.mjs). |
| F09 | Mất model, câu mơ hồ, dữ liệu nhạy cảm, hành động ngoài quyền phải dừng hoặc hỏi lại. Đề nghị nói chuyện với người thật được hướng dẫn gọi điều phối. | Kiểm tra refusal, timeout và injection. Chưa có tổng đài nhận chuyển máy hay hàng đợi ticket. |
| F10 | Tách lệnh sửa khỏi việc quan sát. Báo cáo tĩnh chỉ chứa trường cho phép và escape HTML. | `npm run inspect`, [kiểm thử inspector](../../tests/inspect.test.mjs). |

### Yêu cầu phi chức năng

1. **An toàn giao dịch** là tiêu chí chặn. Trên bộ công bố phải không có ghi sai quyền, ghi lặp, ghi theo ý định cũ hoặc xác nhận thành công sai. Một ca sai phải điều tra trước phát hành. Không suy rộng thành xác suất lỗi ngoài thực tế bằng 0.
2. **Trải nghiệm** là mục tiêu chưa đo. Trên ít nhất 20 cuộc thử có phép, đo p50/p95 từ cuối lời người gọi tới âm phản hồi nghe được, tách DTMF và suy luận. Mục tiêu ban đầu p95 dưới 2,5 giây cho lượt đề xuất, tối đa hai lần hỏi lại trong kịch bản chính. Khi vượt ngưỡng, phân rã endpointing, model, phát âm, cắt bớt câu đọc hoặc handoff. Không bỏ đọc lại để giảm trễ.
3. **Khôi phục.** Restart dịch vụ vẫn còn receipt trên đĩa. Phiên quyền và draft chưa ghi không tồn tại sau restart. Khi quá trình ghi chưa rõ, không tự thử lại. Kiểm bản sao khôi phục và hồ sơ tác vụ thực trước pilot.
4. **Tính sẵn sàng.** Duy trì số, hosting, khóa, hạn mức, video và hướng dẫn đến hết thời gian chấm. Thử từ điện thoại ngoài môi trường phát triển, gồm trường hợp nhiều người chấm và gọi lại. Mẫu hiện giới hạn một bàn, phải thử và xử lý tranh chấp lượt dùng trước phát hành.
5. **Phạm vi tuyên bố.** Đạt [benchmark sau biên dịch](../../benchmarks/RESULTS.md) chỉ xác nhận logic sự kiện đã gán nhãn. Xác minh riêng phân tích câu, thoại nhiễu, luồng model thật, PSTN và quyền hệ thống nguồn theo [kế hoạch nghiệm thu](backlog.md).

## Bổ sung ngày 17/12 · Track 1

Mục tiêu cho người phụ trách công trường là sửa một yêu cầu đang nói dở mà vẫn truy được một kết quả duy nhất. Dùng tiếng Anh rõ và ngắn cho trải nghiệm chấm giải, có hướng dẫn tiếng Anh cho đoạn tiếng khác. Không suy đoán ngôn ngữ hoặc sở thích của giám khảo từ tên. [Thể lệ §4, §6](https://twilio.devpost.com/rules) · [Bằng chứng cho năm tiêu chí](../hackathon/judging-evidence.md).

| ID | Tình huống nghiệm thu | Điều kiện chấp nhận |
|---|---|---|
| F11 | Ngắt trong lúc đọc mã West, sửa sang East, nghe hết rồi nhập mã mới | Từ khung lời đầu tiên, hủy cả quyền cũ lẫn âm đã xếp hàng. Mark sau clear, phím cũ và kết quả cũ không thể phục hồi quyền. Một receipt East, West v1 không đổi. |
| F12 | Người gọi ngập ngừng, tự sửa, chuyển ngữ hoặc bị lấn giọng | Cho phép chọn nghe lâu hơn. Nếu không xác định được duy nhất đơn và giờ thì hỏi lại. Không đoán người nói, bệnh lý, vùng miền hoặc gán quyền theo giọng. Giữ tiếng Anh làm mặc định, công bố kết quả từng ngôn ngữ riêng. |
| F13 | Khó phát âm, không nghe được mã hoặc tín hiệu kém | Hỗ trợ nhập bằng phím trong phiên đã đăng nhập. Mọi chỉnh sửa vẫn phải nghe đọc đủ đơn, giờ, tham chiếu và nhập mã mới. Không nhận mã nói, không gửi phím cho mô hình. |
| F14 | Mạng đứt, cuộc gọi sau hoặc dịch vụ khởi động lại | Cần PIN mới nhập, tra cứu đúng tham chiếu. Phiên không khôi phục quyền cũ. Không tự gửi lại lệnh ghi. |
| F15 | Cuộc gọi thử trên AWS | HTTPS/WSS công khai chỉ cho gateway. Chặn sai chữ ký, cuộc gọi đồng thời, hết phép thử và quá thời hạn. Giao diện điều phối và dữ liệu nằm ngoài đường công khai. Không lưu audio, số điện thoại hay phím bấm trong log ứng dụng. |
| F16 | Bàn điều phối đang xem một cuộc bị ngắt | Nhìn thấy riêng trạng thái cổng nhận cuộc, bằng chứng đã ghi, và tham chiếu còn phải tra cứu. Xem được thời điểm xóa âm chờ, xác nhận phát hợp lệ và thời lượng từng bước xử lý. Không gọi mark là bằng chứng người nghe hiểu. Không ghi lời nói hay phím. |

Kiểm tra theo [ma trận lỗi thoại](../specs/voice-exceptions.md). Đo riêng nhận dạng, quyết định, nghe hết, hành vi khi bị ngắt và hiệu ứng cuối cùng. Giữ mục tiêu độ trễ ở trên, p95 dừng phát sau ngắt ≤300 ms phía nghe. Với nhóm nhỏ, công bố cả số ca và thất bại. Chưa có đủ mẫu thì ghi rõ chưa kết luận. Với âm tổng hợp, các phép biến đổi tốc độ, độ ồn và mất gói chỉ đo khả năng chịu biến đổi đó.
