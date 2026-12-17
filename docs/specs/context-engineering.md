# Ngữ cảnh của một lượt nói

Subject: context-engineering

**Chủ sở hữu** nhóm vận hành thoại. [Relay](../../src/relay.mjs) quản lý trạng thái phiên. [Reason](../../src/reason.mjs) xây gói ngữ cảnh riêng cho từng lần gọi. [Ablation](../../benchmarks/lab-results.json) đo chi phí ở phía ứng dụng.

| Lớp | Nguồn và vòng đời | Có gửi model? |
|---|---|---|
| A · ổn định | Một đơn đang có, ngày phục vụ hiện tại, ba khung giờ mẫu, schema strict và phiên bản model | [Hợp đồng dùng chung](../../src/semantics.mjs) cấp cùng prompt/schema cho runtime và bộ so model. Phần ngữ cảnh biến đổi đứng sau chỉ dẫn cố định. |
| B · tin cậy | SID và lease do server ghép sau kiểm chữ ký. Một principal giả lập cho một sổ, PIN chỉ qua phím. Locale ban đầu en-US, zone và đơn vị do desk sở hữu. | Chỉ locale. Quyền do engine giữ. Không có danh tính hoặc tenant thật. |
| C · làm việc | Một câu cuối tối đa 320 ký tự, state bản đề xuất trong RAM, hạn 60 giây, buffer phím và phần đã phát khớp. Lượt mới abort suy luận cũ. Câu nguồn chỉ cho tái đề nghị khi nhận phản hồi đệm. | Câu đang xét và cặp site/hour trước đó nếu có. Không gửi PIN, mã, receipt, nội dung phát lại, lịch sử hoặc ID người gọi. |
| D · giao dịch | SQLite giữ revision, hash, version đơn và receipt. Bản nháp đang chờ và quyền không sống qua gọi lại. | Không. Tra cứu sau xác thực bằng reference chính xác. |
| E · theo nhu cầu | Adapter đọc dòng của một site, kiểm slot và lịch sử. MCP độc lập cho operator đã phân quyền. | Không đưa mô tả công cụ, ghi chú ngoài hoặc tài liệu tùy ý vào lượt nóng. |

Kết thúc hoặc hủy cuộc gọi loại quyền và ngữ cảnh tạm. Khi có lời mới, quyền cũ bị thu hồi ngay, nhưng một cặp site/hour có thể còn dùng để hiểu “đơn kia”. Câu hỏi lại, hủy, tra cứu, lỗi đề nghị và bắt đầu nhập mã đều làm mất hoặc thay ngữ cảnh. Không khôi phục lệnh theo số điện thoại. Cùng lúc có thể có nhiều socket, chỉ revision mới nhất toàn sổ được duyệt. Không chạy tác vụ ghi suy đoán.

## Ranh giới streaming

Runtime đang đợi Responses trả một message assistant hoàn tất, với đúng một output text JSON hợp lệ. Lượt mới hủy request cũ và kết quả đến muộn bị bỏ. Khi thử SSE sau này, có thể tích lũy delta nội bộ, nhưng cần chờ response hoàn tất và kiểm refusal hoặc incomplete trước khi dùng schema. Chỉ khi có quyết định, kiểm nghiệp vụ và soạn bản readback mới cho lớp thoại phát từng phần. Tín hiệu đã phát và phê duyệt tươi vẫn quyết định máy trạng thái, bất kể text hoặc audio đến nhanh hơn. Chưa đo lợi ích streaming của model. [Streaming Responses](https://developers.openai.com/api/docs/guides/streaming-responses) · [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

## Hỏi đúng phần còn thiếu · 17/12

V15 cho phép giữ một trường đã xác định trong một mệnh lệnh đơn giản. Nếu nghe “Move East” thì hỏi giờ, nếu nghe “Move my delivery to noon” thì hỏi công trường. Giữ đúng tên East/West hoặc giờ hợp lệ, không giữ nguyên câu. Mẩu thông tin chờ tối đa 30 giây và chỉ dùng cho câu trả lời trực tiếp ngay tiếp theo. Câu có điều kiện, phủ định, nhiều giọng mâu thuẫn, giờ mơ hồ, đổi ngôn ngữ, nhập phím, rớt mạng hoặc câu ngoài mẫu hủy quyền kết hợp. Không gộp vào một đề xuất đã có hiệu lực.

Khi đủ hai trường, đưa câu chuẩn hóa từ chính các trường đó qua cùng bộ diễn giải. Bắt buộc kết quả khớp cả hai trường, đọc lại đầy đủ và chấp thuận riêng. Một lệnh đầy đủ mới thay thế câu dở. Xin đọc lại một đề xuất đang còn hạn phải tạo tham chiếu và mã mới. Ca kiểm cần chứng minh không có challenge khi chưa đủ trường, không rò ngữ cảnh sau khi ngắt phiên, không suy đoán 1 giờ sáng hay chiều, không thừa nhận mã từ lần đọc trước. Nhãn benchmark một lượt không thay đổi theo phần mở rộng này.

## Thí nghiệm bộ nhớ

`node benchmarks/lab.mjs` dùng 16 câu có tham chiếu đã công khai, cộng chuỗi bốn tin thử chứa lời nhắc về đơn khác. So sánh diễn giải tất định cùng router. Trong nhánh history, chỉ dựng lại active từ đề nghị phân loại được. Hai nhánh structured dùng trạng thái đã cho từ fixture. Số byte là độ dài UTF-8 của JSON ngữ cảnh cộng trên 16 ca, không phải token nhà cung cấp.

| Phương án | Đúng mục tiêu | Byte | Diễn giải |
|---|---:|---:|---|
| Dựng lại từ toàn lịch sử ngắn | 15/16 | 1.760 | Chi phí tái diễn giải tăng theo số lượt. |
| Hai tin gần nhất | 0/16 | 1.056 | Cố ý đặt đề nghị ra ngoài cửa sổ. Không suy rộng ra mọi hội thoại. |
| Active và hai tin | 15/16 | 1.792 | Chỉ cặp active được router sử dụng. |
| Chỉ active khi cần | 15/16 | 576 | Chọn để thử vì ít dữ liệu, không có bằng chứng tăng độ chính xác so với history. |

Bộ thử dùng câu đã xem. Không đo chất lượng tóm tắt model, cache hit, token, chi phí hoặc recovery qua điện thoại. Muốn đo cache, dùng cùng snapshot và prefix cố định, ghi input/cached/output token thực, tách cold và warm, lặp ngẫu nhiên với cùng lịch sử. Không trừ chi phí cache trong dự toán.

[Contextual Retrieval và tool design](../research/anthropic-engineering.md) đáng thử cho tài liệu quy trình được phép, không dùng cho ID đơn. Với hai đơn, lookup khóa chính có thể kiểm toán. Khi corpus lớn hơn, gắn metadata nguồn/quyền trước hybrid search, rerank trong tập đã lọc, kiểm retrieval recall riêng. Kết quả tìm kiếm không được thay thế xác thực hay dữ liệu nguồn. [Kiểm soát phía server](../evidence/security/review.md).
