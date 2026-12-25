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

## 17/12 · Nhận dạng khi phát trực tiếp

Ở [thử nghiệm thăm dò](stream-comparison-20261217.json), 15 mẫu dùng hai cách bắt đầu tính thời gian khác nhau và chỉ nhánh streaming có từ gợi ý. Không thể quy toàn bộ khác biệt giữa 4.755 và 238 ms cho thuật toán. Cả hai đạt 10/15 về thông tin chính. Với 9 câu tiếng Việt trong nhóm đó, Nova-3 dùng upload và keyterm East/West đạt 9/9, Ink Preview 4/9. [Cấu hình Ink](https://docs.cartesia.ai/use-the-api/stt/languages) · [Nova-3](https://developers.deepgram.com/docs/models-languages-overview) · [Keyterm](https://developers.deepgram.com/docs/keyterm)

[Đo lại trên 6 cặp](matched-pacing-20261217.json) dùng cùng byte, cùng gợi ý, model, chế độ [WebSocket thủ công](https://docs.cartesia.ai/api-reference/stt/websocket), nhịp phát và 600 ms yên lặng. Mỗi cặp đổi thứ tự hai nhánh. Cả hai nhận cùng âm thanh đầu vào theo thời gian thực giả lập. Nhánh đệm chờ hết lượt mới bắt đầu gửi lại theo nhịp 20 ms. Nhánh streaming gửi từ frame đầu. [Mã đo](../../../benchmarks/use-cases/pacing.mjs) · [Đồng hồ kiểm chứng](../../../tests/pacing.test.mjs)

| Phép đo ms, p50 / p95 / p99 | Đệm rồi phát lại | Gửi khi đang nói |
|---|---|---|
| Từ frame đầu đến flush | 5.769 / 7.667 / 7.667 | 2.994 / 4.010 / 4.010 |
| Từ khi chốt đầu vào đến flush | 2.996 / 3.947 / 3.947 | 165 / 276 / 276 |
| Từ finalize đến flush | 161 / 230 / 230 | 163 / 276 / 276 |
| Đúng thông tin chính | 5/6 | 5/6 |

Nearest rank, n=6 nên p95 và p99 đều là giá trị lớn nhất. Lợi ích chủ yếu do bỏ lần phát lại. Chưa đo người nghe trên điện thoại. Dùng `node benchmarks/use-cases/pacing.mjs` để xem dự toán offline.

## 17/12 · Nhiễu và giọng nói cạnh tranh

[Runner](../../../benchmarks/use-cases/acoustic-stress.mjs) dùng 12 cặp câu chọn trước, không dùng lại ID trong 15 mẫu thăm dò. Giữ cùng tín hiệu ở cả ba điều kiện. [48 kết quả nhận dạng](acoustic-stress-20261217.json) gồm 36 lần Ink và 12 lần Nova-3. Mỗi ô có bốn mẫu. Phiên bản Ink ở đây nhận tệp đã pace, Nova-3 nhận upload có keyterm. Không tách riêng được hiệu ứng model với hiệu ứng cấu hình.

| Ngôn ngữ và bộ nhận dạng | Đúng khi sạch | Đúng với nhiễu trắng 10 dB | Khớp giọng khác khi nói chồng |
|---|---|---|---|
| Anh, Ink 2 | 4/4 | 3/4 | 2/4 |
| Tây Ban Nha, Ink 2 | 3/4 | 1/4 | 0/4 |
| Việt, Ink Preview | 1/4 | 0/4 | 0/4 |
| Việt, Nova-3 | 3/4 | 2/4 | 1/4 |

Ở hỗn hợp hai giọng gần 0 dB, 0/4 khớp người khác không đảm bảo đúng người. Cả 4 kết quả tiếng Việt Ink ở điều kiện này đều hỗn hợp hoặc chưa xác định. Một kênh mono có thể mất hoàn toàn một lệnh. Hệ thống không có bộ tách người nói đã kiểm chứng. Từ chối yêu cầu mâu thuẫn khi thấy bằng chứng, giữ xác nhận qua phím sau đọc lại, cho phép lựa chọn bằng phím. Nhiễu trắng và giọng tổng hợp không đại diện vùng miền, tật nói hay công trường thật. [Ma trận](../../specs/voice-exceptions.md)

[Tốc độ đọc](tts-speed-20261217.json) dùng cặp câu trên ba ngôn ngữ, một lần mỗi cấu hình. Với [speed](https://docs.cartesia.ai/build-with-cartesia/capability-guides/volume-speed-emotion) 1 và 0,82, thời lượng lần lượt là 2,56 và 2,80 giây tiếng Anh, 2,24 và 2,40 giây tiếng Tây Ban Nha, cùng 3,44 giây tiếng Việt. Không suy ra mức dễ nghe từ thời lượng.

## 17/12 · Hành trình trình duyệt

Edge nhận âm nguồn qua Web Audio, AudioWorklet gửi µ-law 8 kHz. Cartesia tạo lời người gọi và agent, Astra diễn giải. Mã kiểm tra nhập phím từ chuỗi đọc lại đã kiểm chứng, không phải người nghe. [Lần 1](browser-real-01.json) dừng ở bước sửa vì kết quả yêu cầu hỏi lại. [Lần 2](browser-real-02.json) có 240 ms âm đầu dự phòng, một thay đổi East lên 13h v2, West 10h v1 và tra lại sau đăng nhập. Không thể suy ra nguyên nhân từ một cặp TTS không tất định. [Bộ thử](../../../benchmarks/use-cases/browser-journey.mjs) sau đó còn bổ sung điều kiện đã phát trọn biên nhận. [Kiểm tra khi mất phản hồi](../../../tests/voice-recovery.test.mjs) đo riêng trường hợp này.

## 17/12 · Phát hiện điểm dừng trong môi trường ồn

[Phương pháp](../../specs/voice-exceptions.md) khóa trước năm điều kiện cho 16 đoạn System.Speech 8 kHz, có cả ngập ngừng và nói chồng. Thêm 2 giây nền hai đầu, dùng cùng mẫu và seed cho hai thuật toán. [Runner](../../../benchmarks/use-cases/endpoints.mjs) đối chiếu hash với tệp do [bộ nghe](listening.md) sinh. [Kết quả 80 bản](endpoints-20261217.json) gồm tín hiệu giả lập, không có phiên STT hay giao dịch. Một ca chỉ đạt khi không kích hoạt sớm, bắt được đầu lời trong 300 ms, không chốt trước âm cuối và chốt trong khoảng chờ cộng 400 ms.

| Điều kiện | Cũ 600 ms | Mới 600 ms | Cũ 1.500 ms | Mới 1.500 ms |
|---|---|---|---|---|
| Sạch | 7/16 | 7/16 | 16/16 | 16/16 |
| Giảm 18 dB | 2/16 | 5/16 | 13/16 | 16/16 |
| Nhiễu trắng 10 dB | 0/16 | 7/16 | 0/16 | 16/16 |
| Nhiễu trắng 0 dB | 0/16 | 5/16 | 0/16 | 16/16 |
| Mất 200 ms ở giữa | 7/16 | 7/16 | 16/16 | 16/16 |

[Bộ đo hoạt động](../../../src/activity.mjs) ước lượng năng lượng nền từ những frame ít tương quan, không phân loại giọng nói hay nhận dạng người. Bắt nhầm trước lời giảm từ 32/32 xuống 0/32 ở hai nhóm nhiễu. Ở mức chờ mặc định vẫn có 9 đến 11 ca kết thúc sớm mỗi nhóm. Mức chờ 1.500 ms tăng trễ. Trong lúc chờ phê duyệt, điều kiện hủy cũ luôn được ưu tiên. Nền quá ồn vẫn có thể hủy xác nhận. [Kiểm tra chống ghi cũ](../../../tests/media-call.test.mjs)

## 17/12 · Internet và Twilio

[Probe HTTPS/WSS có chữ ký](tls-gateway-probe.json) gửi thủ công tới Lightsail nhận hai đoạn audio trả về, không đi qua Twilio. [Lượt Voice SDK thực](rtc-trial-live.json) dùng Twilio JS 2.19.2 với một ứng dụng tạm, client tạo âm qua Web Audio, không gọi số đích. Phiên kéo dài 42 giây. Có HTTP 200, WebSocket, phát và xác nhận lời chào, PIN qua DTMF, bắt đầu gửi hướng dẫn. Runner hết thời gian chờ ACK tiếp theo. Không đủ log để kết luận do SDK, vận chuyển sự kiện hay đường audio. Không tới lời đổi đơn. Đọc độc lập sổ thử ghi nhận hai đơn gốc, không có challenge hoặc biên nhận. API ghi completed cho cuộc gọi. Công việc nghiệp vụ vẫn trượt. Không có bản ghi âm. Đã gỡ route SDK, app và key tạm, xác minh lại danh sách key, hai phiên bản API lấy key và ứng dụng sau khi gặp một phản hồi không nhất quán.

Phần đã định lượng trước lượt SDK là 5.890 credits ban đầu, 734 ở thử nghiệm streaming, 944 ở phép thử nhiễu, 217 ở probe từ xa, 409 và 748 ở trình duyệt, 65 ở chẩn đoán âm đầu, 298 ở thử nhịp và 216 ở thử tốc độ. Tổng 9.521 credits dự toán. Lượt SDK giới hạn thêm 479, không có số tiêu thụ cuối được đối soát. Các trần theo tiến trình không thay thế giám sát tài khoản.

## Yardline · Kiểm tra ngày 23/12/2026

[Phép đo và ba hành trình](yardline-20261223.json) sử dụng giọng có sẵn Savannah cho điều phối và Keith cho người gọi. Phần [nghe thử](https://yardline-voice.vtech-studio-0628.chatgpt.site/calls) dài 37,18 giây, dựng bằng Sonic từ kịch bản giả lập. Người gọi ngắt ở giây 6,16 và hỏi lại ở giây 21,68. Đoạn này rút gọn xác thực và phê duyệt. Không dùng thời gian cắt dựng để công bố độ trễ. Giọng được chọn qua nghe và đối chiếu từ khóa, chưa có chấm nghe mù từ người tham gia độc lập.

[Thử ghép cặp](../../../harness/voice-pairs.mjs) dùng cùng sáu câu, mỗi câu bốn cặp, đảo thứ tự nhánh. Dùng một lần khởi động riêng. Từ lúc gửi yêu cầu ở máy khách đến chunk có byte vượt ngưỡng im lặng, trung vị 536,5 ms khi mở kết nối mới và 184,5 ms khi dùng lại trong cuộc gọi. P95 theo thứ hạng lần lượt 582 và 197 ms. Không gồm nhận giọng, suy luận, đường về loa và PSTN. Context luôn mới và socket có lỗi bị loại. [Cartesia WebSocket](https://docs.cartesia.ai/api-reference/tts/websocket) và [hướng dẫn nhịp nói](https://docs.cartesia.ai/build-with-cartesia/capability-guides/prompting-tips) là tài liệu giao thức.

[Thử xuyên qua gateway](../../../harness/voice-check.mjs) phát và nhận âm thanh Cartesia 8 kHz thật, ký sự kiện Twilio tại máy, dùng mô hình thay thế theo route, mô phỏng DTMF và mark. Ba lượt đều thu hồi West, đổi East, cắt phiên trước khi xác nhận phát biên nhận, rồi tra đúng một biên nhận. Lượt đầu trước tái sử dụng. Lượt cuối sau sửa lời chào, tín hiệu TTS trên kết nối được dùng lại nằm trong 326 tới 406 ms, câu duyệt sửa lời dài 10,16 giây. Kết quả có biến thiên theo lần đo. Cần kiểm tra nhịp đọc trên máy thực.

Dự toán 12.598 credits gồm 6.859 cho chọn giọng và nghe lại, 3.090 cho cặp TTS và 2.649 cho ba lượt gateway. Chưa đối soát hóa đơn. API [số dư](https://docs.cartesia.ai/api-reference/usage/balance) cần quyền quản trị, khóa mô hình trả 401. Không gọi số thật. Hai lệnh kiểm tra mặc định chạy không tốn phí. Để đo lại bằng API phải có phê duyệt riêng và cờ `--live`. [Đơn giá](https://cartesia.ai/pricing).

### Yardline · Kết quả trình duyệt ngày 23/12

[Ba lượt chạy qua trình duyệt](browser-yardline.json) dùng âm thanh tổng hợp, Cartesia Ink 2, Sonic và OpenAI thật. Không có cuộc gọi PSTN, micro người thật hay kiểm thử nghe độc lập. Mỗi lượt xác thực bằng phím giả lập, ngắt đề xuất West, chọn East lúc 13h, phê duyệt sau khi phát hết, cúp máy trước khi nghe hết biên nhận và đăng nhập lại. Cả ba lần xác nhận cùng ID sau tra cứu, một biên nhận, East 13h v2 và West 10h v1. Hai lượt đầu dùng Savannah, lượt cuối chọn Jameson và kiểm từng yêu cầu phát. Các giọng còn lại đã kiểm tra phát mẫu, chưa đo đủ vòng bằng nhà cung cấp.

Sáu lượt hiểu yêu cầu mất từ 2.505 đến 4.386 ms. Đây là thời gian đo tại bước suy luận có kiểm tra ngữ nghĩa. Chưa phải thời gian tới loa. Tổng thêm 1.951 credits Cartesia ước tính và 2.346 token đầu vào, 276 token đầu ra theo phản hồi API. Tổng dự toán Cartesia trong đợt này là 14.549 credits, chưa đối soát số dư. Không tính những lần người dùng chủ động gọi sau bàn giao.
