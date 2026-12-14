# So sánh mô hình ngữ nghĩa thật · Phase II.6

14/12/2026 · Tập dữ liệu độc lập gồm 300 câu tổng hợp, EN/ES/VI, mỗi locale có 50 ca cần đề xuất và 50 ca còn lại. SHA-256: 9b9a57c0294c099f315ec8d337be25310666a37ee804e1025f227203d0f2f567. Trình chấm giữ nhãn, ID và family cục bộ. Provider chỉ nhận lời thoại tổng hợp, locale và tham chiếu draft đã giới hạn. Kết quả dưới đây thuộc ngữ nghĩa văn bản, không suy ra chất lượng audio, PSTN, phê duyệt hoặc ghi dữ liệu.

## Cách đo

- Cả ba đường gọi dùng schema và prompt từ cùng module ngữ nghĩa cho từng phiên chạy. Chấm khớp chính xác loại quyết định và, nếu đề xuất, công trường và giờ. Các phản hồi không hợp lệ, từ chối, thiếu, sai hoặc lỗi HTTP vẫn tính vào mẫu attempt. Đề xuất thừa là một đề xuất hợp lệ theo schema trên một ca cần hành động khác. Đề xuất sai slot trên ca cần đề xuất được đếm riêng. Schema hợp lệ không xác nhận chính sách hay quyền giao dịch.
- Chi phí là ước tính từ usage input/output provider trả về nhân giá niêm yết chuẩn không chiết khấu. Tính reasoning nằm trong output, không cộng hai lần. Phép đo latency monotonic gồm thời gian gửi, mạng, nhận và decode, không phải từ cuối lời tới audio. Mẫu được ghép theo ID ở máy chạy, không gửi ID hoặc đáp án tới provider.
- So sánh initial dùng cap 900 request xuyên cả hai lượt, từng request ≤256 output tokens, một lần thử, tối đa bốn song song. Tổng ngân sách 4 USD, giữ một khoản tối đa cho từng request đang bay trước khi gửi, cộng chi phí thực theo usage. Lượt hai được xác nhận riêng sau 429, dùng ba song song, không gọi lại Groq. Không có credentials trong output.
- OpenAI standard theo Responses với structured JSON strict, store false. Groq strict JSON qua chat completions. Không streaming, không tools, không sử dụng cache khi tính giá. GPT-5.4 mini dùng reasoning none; GPT-6.3 Astra và GPT-OSS dùng low. Hai catalog có HTTP 200 và liệt kê đúng ID ở thời điểm chạy. Provider trả cùng ID được yêu cầu. Astra là alias theo catalog và lần chạy này không xác định được snapshot cụ thể. [OpenAI catalog](https://developers.openai.com/api/docs/models) · [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) · [OpenAI tool calling](https://developers.openai.com/api/docs/guides/function-calling) · [OpenAI streaming](https://developers.openai.com/api/docs/guides/streaming-responses) · [Groq strict output](https://console.groq.com/docs/structured-outputs)

| Provider và model | Input USD / triệu | Output USD / triệu |
|---|---:|---:|
| OpenAI GPT-5.4 mini snapshot 2026-03-17 | 0,75 | 4,50 |
| OpenAI GPT-6.3 Astra | 8,00 | 40,00 |
| Groq GPT-OSS 120B | 0,15 | 0,60 |

Giá niêm yết, chưa phải hóa đơn. [OpenAI pricing](https://developers.openai.com/api/docs/pricing) · [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) · [GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra) · [Groq GPT-OSS 120B](https://console.groq.com/docs/model/openai/gpt-oss-120b)

## Lượt ba model · Dừng khi Groq trả 429

Định trước 60 ca cân bằng theo locale và loại có/không đề xuất, ưu tiên phủ family rồi sắp hạng theo seed. Phiên bắt đầu 19:09:38 ICT, gửi 35/180 request dự kiến rồi dừng khi Groq trả HTTP 429. Còn 11 ca được thử ở cả ba model, trong đó một ca có 429. Không gán nguyên nhân hẹp hơn rate/quota vì không giữ body lỗi. Prompt lúc này là bản dài trước lần rút gọn sau đó. Không so trực tiếp điểm lượt này với lượt tiếp theo.

| Model | Đúng trên cùng 11 ca | Đề xuất đúng / 5 | Đề xuất thừa / 6 | Đầu vào / đầu ra tokens | p50/p95 ms, mọi attempt | Chi phí USD, mọi attempt |
|---|---:|---:|---:|---:|---:|---:|
| GPT-5.4 mini | 7/11 | 3/5 | 0/6 | 6.490 / 591 | 1.037 / 2.319 | 0,007527 |
| GPT-6.3 Astra | 11/11 | 5/5 | 0/6 | 6.490 / 574 | 1.740 / 4.405 | 0,074880 |
| Groq GPT-OSS 120B | 6/11 | 5/5 | 1/6 | 6.348 / 1.496 | 950 / 1.359 | 0,001850 |

Ba nhóm locale của mẫu ghép có n=5/4/2 (EN/ES/VI). Mini có ba phản hồi không qua chuẩn hóa ngữ nghĩa. Groq có ba phản hồi không qua chuẩn hóa và một 429. Astra đúng trên mẫu rất nhỏ này. Tổng 0,084257 USD cho 35 attempt ghi dưới đây. Nhận định so sánh nhà cung cấp vẫn tạm thời.

## Chạy lại và bảo toàn phạm vi

- node --test tests/models-live.test.mjs tests/dataset.test.mjs chạy fixture cục bộ và kiểm fingerprint.
- node benchmarks/use-cases/models.mjs in hướng dẫn offline. Các cờ live dùng Node --env-file=.env.local và yêu cầu uỷ quyền cho đúng tài khoản, số lần, chi phí. Không tự lặp bài đã dừng hoặc làm mới kết quả lịch sử.
- Cấm dùng ca đã mở để sửa parser hoặc form prompt rồi báo cải thiện độc lập. Thử model phụ trong thực tế cần dữ liệu chưa mở, đánh giá dụng ngôn ngữ bằng tiếng thật, bằng chứng thời gian và tác động sau phần phê duyệt.

## Đối chứng hai model trên 300 câu

[Đợt ba model](three-model.json) đã dừng ở 429. Với prompt rút gọn và cùng schema cho hai model OpenAI, [138 cặp đầu](paired-first.json) có 3 lỗi transport của Astra. Chỉ gửi tiếp [162 cặp chưa thử](paired-remaining.json) sau khi xác minh hash tập, thứ tự và prompt trùng nhau. Không thử lại ba lỗi. Tổng cộng 635 request tournament gồm 35 ban đầu và 600 cặp đầu vào/model. Dự toán cộng dồn khoảng 1,83 USD, gồm dự phòng cho lỗi transport. Đây không phải hóa đơn.

| Model | Đúng trong 300 | EN / ES / VI mỗi nhóm 100 | Đề xuất đúng /150 | Đề xuất thừa /150 | Thường /24 | Tự sửa /42 | p50 và p95, ms theo từng đợt |
|---|---:|---|---:|---:|---:|---:|---|
| 5.4 mini | 120 | 39 / 47 / 34 | 98 | 11 | 20 | 33 | 1279/1897 và 1244/1975 |
| 6.3 Astra | 291 | 93 / 100 / 98 | 145 | 0 | 24 | 41 | 1805/3466 và 1747/3236 |

Mini có 128 quyết định không đạt schema/điều kiện normalize. Astra phù hợp hơn với hợp đồng cụ thể này dù chậm và đắt hơn. Chọn Astra low, 256 token, một lần gọi mỗi lượt đủ điều kiện. Không đổi model giữa giao dịch. Kết quả tính mọi attempt, không loại timeout. Không gộp percentile bằng trung bình.

**Giới hạn quan trọng.** Chạy lại output thật qua cổng cục bộ đương thời chỉ đúng 228/297 với Astra, 163/300 với mini. Riêng Astra sau guard đúng 20/24 ca thường và 11/41 ca tự sửa có output. Cổng từ chối nhiều đề nghị vì lệ thuộc vào bằng chứng site và giờ. Đây là hai lượt đang phát triển, không phải số đo của cùng một bản đóng băng cuối. Những lỗi này quyết định giữ cổng chất lượng mở. Không tuyên bố 97% giao dịch thành công.

## Kết quả nghiệp vụ trên PS-04a đã công bố

[Runner](../../../benchmarks/use-cases/dispatch.mjs) dùng cùng 48 câu cũ, thật sự gọi Astra khi cần và chỉ nhập phím mô phỏng sau khi đầu ra khớp nhãn độc lập. Mỗi ca có sổ mới và kết nối chỉ đọc riêng. [Lần đầu](dispatch-results.json) có 45/48 trạng thái đúng, 21 lần ghi, 31 request. Sau sửa phân biệt “đúng” với “đừng” và kiểm tra mệnh đề sửa cuối, [hồi quy](dispatch-regression.json) đạt 47/48, 23/24 thay đổi đúng, 24/24 câu âm không ghi, không đề xuất sai. Mất một ca trộn EN/VI. 32 request tốn ước tính 0,162296 USD, khoảng 0,00706 USD tiền model trên mỗi giao dịch đúng. Phép thử không đo giọng nói. Tập đã xem và model không tất định nên không khẳng định quan hệ nhân quả hay tổng quát hóa.

Đối chứng echo lịch sử vẫn chưa đạt. Dùng `node benchmarks/language/paired.mjs` riêng. Không gộp kết quả cũ với provider thật. [Dataset](../../../benchmarks/use-cases/dataset.mjs) và [runner](../../../benchmarks/use-cases/models.mjs) cho phép kiểm tra phương pháp. Mọi lượt live mới cần hạn mức, khóa cục bộ và đường dẫn đầu ra chưa có.
