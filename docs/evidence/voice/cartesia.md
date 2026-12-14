# Cartesia TTS → STT trên dữ liệu tổng hợp

14/12/2026 ICT. Track C/G của Phase II.6. Phép đo dùng nhà cung cấp Cartesia thật với câu giả lập, codec 8 kHz trong bộ nhớ và một voice stock. Phép kiểm cục bộ và lần chạy nhà cung cấp được tách khỏi mọi tuyên bố thoại PSTN, mức độ tự nhiên của người thật và giao dịch production. [Protocol benchmark](../../specs/benchmark.md) · [Runner](../../../benchmarks/use-cases/audio.mjs) · [Audio lab tests](../../../tests/audio-lab.test.mjs)

## Phương pháp đóng băng

- Tập cố định SHA-256 `9c7dcf19be4583e5711d6b0ca547c303a0862985ccb9cfe186976038846326d5`, gồm 30 mẫu mỗi tiếng Anh, Tây Ban Nha và Việt. Mỗi ngôn ngữ dùng 10 mẫu câu × 3 giờ, với 12 câu có sửa hướng hoặc giữ lại một đơn. Đơn East/West và giờ tròn là ground truth do fixture gán trước. Tập không chứa địa chỉ, người thật, số điện thoại hoặc đơn kinh doanh.
- Cartesia Sonic `sonic-3.6-2026-08-27`, API `2026-08-14`, một voice stock `quickstart` và cùng raw G.711 μ-law 8 kHz mono. Một TTS tối đa/câu. Mỗi audio tạo hai điều kiện STT có cùng thời lượng, bản sạch và bản thêm nhiễu trắng seed cố định ở SNR mục tiêu 10 dB. Mã runner giải mã μ-law, thêm nhiễu theo tổng RMS trên toàn clip và mã hóa lại. SNR sau lượng tử hóa được ghi theo mẫu. Không lưu audio hoặc transcript. Bộ nhiễu không mô phỏng công trường, hai người chồng lời hay biến dạng đường PSTN. [TTS WebSocket](https://docs.cartesia.ai/api-reference/tts/websocket) · [Sonic snapshot và danh sách ngôn ngữ](https://docs.cartesia.ai/build-with-cartesia/tts-models/latest) · [Cartesia audio input](https://docs.cartesia.ai/build-with-cartesia/stt/audio-input) · [Twilio Media Streams](https://www.twilio.com/docs/voice/media-streams/websocket-messages)
- Ink 2 dùng cho tiếng Anh/Tây Ban Nha. Tiếng Việt dùng Ink Whisper với `language=vi` qua adapter hiện tại. STT gửi 160 byte mỗi 20 ms, dùng `finalize`, lấy transcript final cho đến `flush_done`. Khác model, hint, câu và đặc tính giọng nên không quy chênh lệch giữa ngôn ngữ cho language riêng. Cặp sạch/nhiễu trong mỗi câu dùng cùng model. [STT WebSocket](https://docs.cartesia.ai/api-reference/stt/websocket) · [Cartesia STT models](https://docs.cartesia.ai/build-with-cartesia/stt/latest)
- **WER** = tổng khoảng cách chỉnh sửa theo từ chia tổng số từ tham chiếu. Chuẩn hóa Unicode, chữ thường và dấu câu. WER giữ dấu tiếng Việt và tính phiên âm số khác ground truth nguyên văn là lỗi từ. **Slot số và site** là sự trùng giờ chuẩn hóa cuối và East/West cuối, chấp nhận từ hoặc số theo bảng đã đóng băng. **Critical** yêu cầu cả hai slot và chỉ một site/giờ trong câu đơn. Ca sửa cần site cũ, site mới, giờ và một dấu hiệu sửa/giữ. Đây là chấm thông tin transcript, không thử suy ý định độc lập từ lời nói tự do, trạng thái nghiệp vụ hay quyết định commit.
- Ghi p50/p95/p99 theo nearest rank cho số mẫu có sự kiện. TTS báo thời gian từ khi mở request path tới chunk đầu, frame không rỗng đầu, byte không im lặng đầu và hoàn tất. STT báo partial/final đầu, round trip finalize → flush và tổng request bao gồm tải audio được pace. Các số này là đồng hồ đơn điệu cục bộ tại client. Một chunk được giải mã hoặc byte có tín hiệu chưa xác nhận âm thanh tới tai người gọi. P99 của nhóm 30 là quan sát chậm nhất.
- Không chạy đồng thời, không retry, dừng ngay khi lỗi/quota. Cả adapter và runner giới hạn audio tối đa 30 giây. Runner dùng trần chặt hơn 6 giây cho việc chấm theo cặp, và giới hạn 30 giây cho từng request. Tính trước 5.197 trên trần được phép 7.200 credits theo số ký tự và trần audio từng model. Đây là mức đặt trước phía máy khách, không phải số dư hoặc hóa đơn Cartesia. TTS tài liệu mô tả xấp xỉ một credit/ký tự. STT niêm yết 3 credits/giây cho Ink 2 và 1 credit/giây cho Ink Whisper. Không bật overage, không truy cập bảng billing bằng runner. [Pricing](https://docs.cartesia.ai/pricing)

## Lệnh tái lập

```powershell
node benchmarks/use-cases/audio.mjs
node --test tests/audio-lab.test.mjs tests/cartesia.test.mjs
```

Hai lệnh trên không gửi request provider. Lệnh chạy có phí bên dưới chỉ dành cho lượt đã được cấp quyền và mỗi lượt phải dùng tên file kết quả mới. Giữ nguyên data, codec và model khi so sánh. Không dùng kết quả cũ để tuyên bố hồi quy mới đã chạy.

```powershell
node --env-file=.env.local benchmarks/use-cases/audio.mjs --live docs/evidence/voice/cartesia-ii6-20261214.json
```

## Giới hạn chấp nhận

**Accent sensitivity và human naturalness chưa đo.** Chỉ có một voice tổng hợp, không có biến thể accent độc lập, người nói thật đã đồng ý tham gia, hoặc người chấm có phiếu đánh giá. Không suy ra chất lượng phát âm tên riêng người thật từ East/West. Để đánh giá accent, dùng người nói và người nghe có đồng ý, nhiều vùng giọng mỗi ngôn ngữ, cố định clip giữa các provider và ghi mẫu bị loại theo quy định.

**Corpus hẹp.** Các câu cùng mẫu và phép so cặp sạch/nhiễu có phụ thuộc. Không xem 180 STT là 180 người nói độc lập. Điểm chấm slot từ regex không xem xét phủ định mới, độ hợp lý của lịch hay hướng sửa ngoài các fixture. WER đo lỗi kết hợp giữa phần phát và phần nhận, nên một lỗi không quy được riêng cho TTS hay STT nếu chưa có người nghe, đối chứng waveform hoặc một TTS/STT độc lập.

**Độ trễ hội thoại và chi phí giao dịch chưa đo ở đây.** Không gọi Twilio, không có OpenAI, endpointing mạng điện thoại, playback mark/clear, ngắt lời từ xa, auth, cập nhật lịch hay receipt. Bài kiểm adapter riêng đã mô phỏng cancel và context isolation. Word timing, thời gian từ ngắt thật đến dừng âm thanh, thời gian đầu-cuối giao dịch và cost/transaction cần một probe riêng. Raw μ-law phù hợp cấu hình Twilio Media Streams đã đọc. Cuộc gọi thật mới xác nhận đường media. [WebSocket contexts](https://docs.cartesia.ai/api-reference/tts/working-with-web-sockets/contexts) · [Cartesia Twilio bridge guide](https://docs.cartesia.ai/integrations/twilio)

## Kết quả 14/12/2026

[Lab ban đầu](lab-ii6.json) hoàn tất 19 request với 433 credits dự toán. Lệnh hủy được đưa vào socket sau khoảng 0,51 ms phía client. Không có số đo loa người dùng dừng. [Track C](cartesia-ii6-20261214.json) hoàn tất 270 request, 90 clip ghép 180 bản nhận dạng, dự toán 3.637 credits.

| Ngôn ngữ và tín hiệu | WER | Đúng số /30 | Đúng site /30 | Đủ thông tin chính /30 | Sửa /12 |
|---|---:|---:|---:|---:|---:|
| EN sạch | 3,7% | 30 | 30 | 30 | 12 |
| EN nhiễu | 7,9% | 30 | 30 | 29 | 11 |
| ES sạch | 13,7% | 30 | 27 | 24 | 9 |
| ES nhiễu | 23,5% | 30 | 20 | 16 | 3 |
| VI sạch | 85,5% | 0 | 18 | 0 | 0 |
| VI nhiễu | 90,9% | 2 | 5 | 0 | 0 |

Ở [phép thử bổ sung](localized-ii6.json), 18 mẫu giọng stock có metadata ngôn ngữ tương ứng, 54 request và 890 credits dự toán. Với cùng waveform, ES Ink 2 đúng 9/9, Preview 8/9. VI Ink Whisper đúng 1/9 và Preview 2/9. Chọn voice theo locale và chỉ dùng preview cho VI trong nhánh thử. Không mở hỗ trợ khách hàng tiếng Việt theo số này. Tên East/West và cách ghi số ảnh hưởng chấm điểm. [Mã phép thử](../../../benchmarks/use-cases/localized.mjs).

[Probe giới hạn](provider-smoke-ii6.json) hoàn thành một thay đổi và tra lại đúng ID qua kết nối mới, 124 credits. [Hành trình phương tiện](journey-ii6.json) dùng Sonic tạo lời West và East, Ink 2 đọc audio, Astra phân tích hai lượt, phát lại bằng Sonic và SQLite xác minh West 10h v1, East 13h v2, một receipt. [Runner](../../../benchmarks/use-cases/voice-journey.mjs) mô phỏng frame, playback mark, authentication, approval và gọi lại. Không dùng PSTN. Credit 806, 782 input và 92 output, ước tính 0,009936 USD model + 0,030628 USD theo giá thay thế 38 USD/triệu credits = 0,040564 USD cho một hành trình tổng hợp, bao gồm tạo giọng caller. Chưa có cước carrier, host, vận hành hay chi phí lỗi. Tổng năm đợt 5.890 credits dự toán, không xác nhận hóa đơn. Không lưu audio. Không tăng hạn mức, không truy cập được số dư bằng khóa model.

Median chunk đầu khoảng 746–754 ms, gồm khởi tạo socket. Cần cộng chốt lượt, STT, inference, xếp hàng và trễ thoại. Chưa đạt bằng chứng SLO 800/1500 ms hoặc interruption 300 ms. Không có người nghe chấm. Không thể so sánh chất lượng đầu cuối giữa hai transport khi chưa có cuộc thật cùng điều kiện.
