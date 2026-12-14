# Độ trễ Phase II · Phân tách thời gian đo và mục tiêu

**14/12/2026 · SIMULATED**. Node 22.23.5, Windows, clock đơn điệu performance.now, thứ hạng gần nhất, 100 lần liên tiếp. Mỗi lần dùng Relay, model fixture đồng ý với parser và SQLite trong RAM, một đề xuất East sau câu sửa, event phát lại và phím đến ngay. Không có real-time audio hay sleep cố ý. [Lệnh](../../../benchmarks/lab.mjs) · [Dữ liệu gốc](../../../benchmarks/lab-results.json).

| Đoạn cục bộ, ms | p50 | p95 | p99 |
|---|---:|---:|---:|
| Request tới khi đọc JSON của model giả lập | 0,099 | 0,197 | 1,483 |
| Vào hàm xác nhận đến khi adapter trả đã xác minh | 0,533 | 0,821 | 1,120 |
| Tổng từ prompt final tới phím cuối và kết quả, không thời gian nghe | 1,533 | 2,581 | 3,432 |
| Gửi clear vào hàm giả và hủy generation | 0,062 | 0,119 | 0,318 |

Số này mô tả một microbenchmark trên máy và thay đổi theo lượt chạy. Không dùng chúng so trực tiếp với mục tiêu 800/1.500 ms từ cuối lời tới âm nghe đầu tiên hoặc 300 ms từ ngắt tới im tiếng. Cả hai SLO **NOT RUN**. [Tải song song](load.md) cho thấy ở 100 phiên cùng đến trên nhiều sổ tách biệt, p95 hành trình 4,230 giây. Dịch vụ mẫu chỉ cho 12 lease. SQLite đồng bộ và workload một tiến trình có thể làm chậm vòng lặp. Chưa quy nguyên nhân duy nhất khi chưa có profile.

## Phân bố quan sát

| Mốc | Bản đã chạy | Cần thu khi chạy thật |
|---|---|---|
| audio_ingress, speech_start, speech_end, endpoint_detected | Lịch jitter tổng hợp và điểm trộn waveform. Không có VAD/endpoint thực. | Ghi chung clock của thiết bị tham chiếu, audio có quyền và chú giải onset/offset. Phân biệt ngừng giữa câu, overlap, noise, backchannel. |
| transcript_partial / transcript_final | Có hook clock trong Relay, test event mô phỏng. | Đối chiếu STT, critical slots, tần suất chốt lượt quá sớm. |
| llm_request / llm_complete | Lời gọi JSON một lần, không streaming. | Đo mạng + server, phân cold/warm. Không có llm_first_token trong đường hiện tại. Không lấy thời điểm hoàn tất làm token đầu. |
| tool_start, tool_complete, transaction_verified | Bao quanh Engine.step cho xác nhận. Commit nằm bên trong adapter. | Muốn đo riêng transaction_commit phải gắn clock tại biên DB, không suy từ thời gian phát lời nói. |
| tts_request, tts_first_audio, playback_enqueue | Lab Cartesia có clock theo sự kiện chunk, kiểm thử loopback, Playback thử enqueue. | Đo first byte, chunk hợp lệ, lượng đệm, cold/warm, timeout và chuỗi provider thực. |
| playback_ack, interruption_detected, cancellation_complete | Callback nội bộ. Hủy AbortController chỉ báo ứng dụng đã phát tín hiệu. | Thu audio ở đầu nhận để ước lượng playback_start và xác định âm cuối, xác minh trễ ngắt sau buffer PSTN. Tách latency cảm nhận và latency API. |

## Thử đường codec

`node benchmarks/media.mjs` sau bước tạo audio đọc 308 frame μ-law, giữ đủ 49.196 byte + 84 byte padding, đối chiếu sau đóng/mở base64, hủy generation trước và từ chối ACK cũ. Với lịch jitter tổng hợp này, 0 ms đệm có 116 frame trễ, đệm 20, 40, 60 ms đều không trễ, lượng xếp hàng cực đại lần lượt 2, 3, 4 frame. Đây là một trace không mất gói. Không suy ra giá trị tối ưu cho mạng thật. [Kết quả](../../../benchmarks/media-results.json) · [Bộ âm thanh](../voice/listening.md).

Không so thời gian epoch giữa các máy khác nhau. Mỗi phép thử thật cần ID đã khử định danh, vùng và mạng, cấu hình provider, snapshot, event timeline, mẫu lỗi và cấp quyền. Thử lần lượt 1 cuộc smoke, 5 cuộc kiểm chứng với người đồng ý, 20 cuộc cân bằng nhóm khi đủ ngân sách. Chỉ tiến tới 100 khi đã xác minh giới hạn, lịch, chi phí và không ghi sai.
