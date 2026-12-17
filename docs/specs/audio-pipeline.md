# Âm thanh, phát lại và phòng thử Cartesia

Subject: audio-pipeline

17/12/2026 · Staging sử dụng Media Streams hai chiều với signed HTTP/WSS và giao dịch SQLite. Conversation Relay là phương án khác, cần xác minh onboarding riêng. Các phần lab ban đầu ghi nhận cấu hình 14/12. Mỗi kết quả phải ghi rõ lớp loopback, provider hay PSTN.

## Biên codec và transport

| Hướng | Truyền qua mạng | State được phép tác động |
|---|---|---|
| Relay ↔ ứng dụng | WSS JSON, final/partial prompt, interrupt, DTMF và tokens played/speaker events khi đã đăng ký. Voice provider do Twilio quản. | Gateway xác minh Twilio, relay điều phối generation, compiler chỉ đề xuất và engine giữ auth/revision/receipt. Giữ nguyên transport trong một challenge đang chờ. |
| Twilio → Media Streams adapter | Kết nối bidirectional, mono audio/x-mulaw 8000 Hz, raw bytes trong base64 của media.payload. Nhận DTMF inbound. Bỏ header WAV khỏi payload. | Validate signature, streamSid và định dạng start. Tách media với sự kiện phiên. Chỉ app dispatch hợp lệ mới chạm transaction. |
| Media Streams → Ink | Decode base64 wire thành raw binary μ-law gửi qua WSS. API version 2026-08-14, encoding pcm_mulaw, sample_rate 8000. Manual flush bằng text finalize. | Ghi nhận transcript partial/final. Khoá đề nghị cũ khi caller bắt đầu sửa, chỉ final đủ ngữ cảnh mới đi compiler. |
| Cartesia Sonic → Media Streams | Sonic raw pcm_mulaw/8000. Bọc bytes base64 thành media.payload, tránh encode lại audio. Dùng mark giữa các boundary đã định. | Chỉ generation đang hoạt động được enqueue. Lỗi hoặc queue đầy dẫn tới cancellation và handoff/lookup. |

Codec tương thích theo tài liệu. Phát thử qua PSTN, chi phí resampling và độ rõ **NOT RUN** ở thời điểm lập spec. [Twilio wire messages](https://www.twilio.com/docs/voice/media-streams/websocket-messages) · [Relay messages](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages) · [Cartesia Twilio example](https://docs.cartesia.ai/integrations/twilio) · [Versioned Ink wire contract](https://docs.cartesia.ai/2026-08-14/api-reference/stt/websocket.md)

## Semantics generation, hủy và recovery

1. Gắn generation/revision/lượt cho từng câu đáp. Quan sát trạng thái text generated → audio provider accepted → first frame → sent → ack hoặc cleared. Mark phải truy về đoạn đã enqueue và generation. Mốc phát không chứng minh người nghe đồng ý.
2. Có tiếng ngắt, input sửa mới hoặc disconnect, vô hiệu challenge/generation cũ trước khi await. Hủy inference/Cartesia context, dừng lấy chunk, clear Twilio playback queue. Mark đang treo trở thành cleared về mặt nghiệp vụ vì Twilio trả lại cả mark sau clear. Mark/chunk thuộc generation cũ đều bị loại.
3. Chỉ issue xác nhận khi phát đủ readback đúng revision/operation, tách backchannel và DTMF. Nếu endpoint/ý định chưa rõ thì hỏi lại. Sau mất kết nối, xác thực và tra cứu kết quả theo tham chiếu, đọc từ nguồn và không retry write.
4. Giới hạn queue theo byte và số frame, ưu tiên clear/handoff khi backpressure lỗi. Lưu audio tổng hợp chỉ khi test được phép. Khi provider lỗi, báo chưa rõ hoặc cần người xử lý. Không tự chuyển voice stack trong challenge đã bắt đầu.

## Lab có thể chạy lại

| Lệnh | Phạm vi |
|---|---|
| **node --test tests/cartesia.test.mjs** | Loopback local, 7 tests, không cần key. Kiểm wire version/model/format, context khác, cancel/late chunk, STT manual finalize, quota/concurrency và lỗi auth không retry. |
| **node benchmarks/cartesia.mjs** | Kế hoạch/hard-limit report offline, trạng thái NOT RUN. Không đọc credentials/API. |
| **node benchmarks/cartesia.mjs --live** | Chỉ khi operator được ủy quyền và cấp CARTESIA_API_KEY bằng secret env. Gửi ba câu sửa EN/ES/VI tới hai giọng stock. Lần lượt chạy Ink 2 hoặc Whisper cũ cho VI, rồi Preview trên cùng clip. Trả summary WER, critical slots, timing và chi phí dự toán, bỏ transcript. |
| **node benchmarks/cartesia.mjs --live --output NEW_DIRECTORY** | Như trên, lưu raw .mulaw mono 8 kHz và summary JSON vào thư mục mới. Chỉ audio tổng hợp. Giữ ngoài output công khai tới khi xác nhận quyền phân phối giọng. |

Mỗi lần một request, input/output ≤240.000 byte (30 giây). STT phát từng frame 160 byte/20 ms. TTS giới hạn tổng bytes và WS max payload. Cloud URLs cố định, override endpoint chỉ chấp nhận loopback cho fixture. Lab dành 10.000 model credits dự toán, giữ cả request lỗi/hủy trong dự toán và dùng 0 agent dollars. Corpus hiện ước khoảng 1.287 credits tối đa theo ceiling. Lỗi upgrade/401/403/timeout dừng phiên, không retry. [Voice provenance](../references/language-capabilities.md) · [Cartesia TTS WS](https://docs.cartesia.ai/api-reference/tts/websocket) · [Cartesia STT WS](https://docs.cartesia.ai/api-reference/stt/websocket) · [Cost report](../evidence/economics/cost.md)

## Số đo và giới hạn

Lab ghi elapsed monotonic từ đầu kết nối cho connected, request, first chunk, first decodable μ-law octet, first nonsilence heuristic, finalize, first partial/final, flush và complete. Thử hủy tại chunk đầu ghi thời điểm yêu cầu hủy và enqueue cancel từ máy khách. Đo riêng xác nhận từ provider hoặc playback khi có PSTN. Sonic stock → Ink cùng provider thiên lệch và chỉ chấm sạch với ba câu. WER giữ accent, critical slots có form accent-insensitive riêng. Khi chạy PSTN bổ sung capture cùng đồng hồ ở điểm phát và phía người nghe, P50/P95/P99 kèm số mẫu, end-to-first audible, interruption-to-stop, stale clip và queue. Mốc chưa quan sát được để trống. P95 ngắt tới dừng phát mục tiêu ≤300 ms. Không tính mark bị clear là thành công. Model live, concurrency provider, listening và đầu cuối điện thoại hiện **NOT RUN**. [Kế hoạch đo](../research/voice-runtime.md)

## II.6 · Transport thử nghiệm

Khi nhận dạng báo lỗi, hủy dữ liệu đang chờ và chuyển sang hướng dẫn chọn bằng phím nếu còn phát được. Không chuyển audio sang provider khác. Vẫn theo dõi tín hiệu chen lời để thu hồi mã, kể cả lúc người gọi dùng phím. Khi phát không được, thu hồi bản nháp trước khi đóng phiên, giữ dấu đối soát nếu giao dịch đã ghi. [Kiểm thử lỗi đầu và cuối luồng](../../tests/media-call.test.mjs).

[Bộ đo nền](../../src/activity.mjs) làm việc với mẫu µ-law. Khi có đề xuất, chỉ cần lượng mẫu vượt ngưỡng cố định cũ là thu hồi mã, kể cả khi bộ đo nhận thấy đây có thể là nhiễu nền. Điều này có thể gây phải đọc lại. Khi chưa có quyền duyệt, có thêm bộ ước lượng nhiễu dải rộng và xử lý âm nhỏ. [Đo trên năm điều kiện](../evidence/voice/endpoints-20261217.json)

Đặt `VOICE_TRANSPORT=cartesia` để trả Connect Stream trên webhook đã ký. Mặc định mã nguồn dùng Relay. Kiểm start, AccountSid, CallSid, streamSid, sequence và codec 8 kHz mono. Xem [gateway](../../src/server.mjs) và [media session](../../src/media-call.mjs). Chỉ một socket Media Streams tại một thời điểm. Sau rớt mạng, gọi lại và tra cứu reference. Không nhận dạng trước PIN. Khi âm vượt ngưỡng, thu hồi đề xuất, hủy công việc cũ và phát clear. Thu tối đa 12 giây mỗi lượt, tính cả 240 ms âm đầu dự phòng và thời gian chờ. Chốt sau 600 ms yên hoặc 1.500 ms khi chọn `#3`. Chỉ chuyển frame cho Ink khi người dùng đã xác thực và không nhập menu hoặc tham chiếu. Chuyển luồng ngay khi phát hiện lời nói và gửi finalize sau khi kết thúc. Bản [Nova-3 cho VI](../../src/speech.mjs) đợi hết lượt để upload từ RAM. Không tự chuyển provider khi có lỗi. Chỉ các đường có điều khiển cục bộ hỗ trợ `#3` và `#4`.

TTS phát từng chunk sau kiểm tra nghiệp vụ. [Twilio có thể trả lại mark khi clear](https://www.twilio.com/docs/voice/media-streams/websocket-messages), vì vậy chỉ nhận tên của lượt hiện hành đã gửi đủ byte. Giới hạn 16 lượt, 100 phím, 240 giây và tối đa 10.000 credit dự toán mỗi tiến trình. Cần đối soát nhiều tiến trình riêng. Chưa có VAD ngữ nghĩa, tách người nói hay so sánh hai transport qua PSTN. [Báo cáo](../evidence/voice/cartesia.md)
