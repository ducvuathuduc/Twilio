# Nghe mù ngoại tuyến · PourShift

**Trạng thái 14/12/2026.** Đã tạo và kiểm tra bộ âm thanh tổng hợp tiếng Anh trên Windows. Chưa có người tham gia hay điểm nghe. Các số dưới đây là phép đo trên tệp cục bộ. Bộ này cung cấp một phần Track C và dụng cụ cho đánh giá người nghe của §21.

## Tái tạo

Yêu cầu Node 22, `ffmpeg`, `ffprobe` trong PATH, Windows PowerShell 5.1 với System.Speech và hai giọng **Microsoft David Desktop**, **Microsoft Zira Desktop**. PowerShell 7 có thể gọi trình tạo từ thư mục gốc. Node chạy một tiến trình PowerShell 5.1 để tổng hợp, rồi chuyển mã và kiểm lại bằng FFmpeg. Quá trình sinh mẫu không cần API key, tài khoản, dịch vụ thoại hoặc mạng.

```powershell
node benchmarks/audio/build.mjs build 20261214
node benchmarks/audio/build.mjs verify 20261214
node benchmarks/audio/build.mjs kit 20261215
```

`build` sinh lại bộ tệp và một gói nghe. `verify` chỉ kiểm sản phẩm của seed tương ứng. `kit` tạo thứ tự mới trên bộ tệp sẵn có. Tất cả tệp được sinh dưới `artifacts/audio/`. Runtime kiểm tên hai giọng đã cài trước khi tổng hợp và dừng với lỗi có chẩn đoán nếu thiếu. Seed cố định tái tạo thứ tự trình bày trên cùng phiên bản mã. Máy có bản voice engine hoặc FFmpeg khác có thể tạo waveform khác. [Trình tạo](../../../benchmarks/audio/build.mjs) · [Cầu nối System.Speech](../../../benchmarks/audio/speak.ps1) · [Microsoft SpeechSynthesizer](https://learn.microsoft.com/en-us/dotnet/api/system.speech.synthesis.speechsynthesizer)

## Mẫu và số đo cục bộ

Tám nội dung gốc hư cấu, mỗi nội dung với hai giọng hệ thống và bốn điều kiện. Các trường hợp gồm mã 4821, giờ nói dạng 2:15, ngập ngừng giữa lượt, phủ định, sửa West sang East, dừng giữa câu, nêu điều kiện batching và hai ca thoại chồng nhau bằng hai giọng tổng hợp. Người thiết kế gắn câu hỏi và business truth theo từng ca. Trong hai ca chồng lời, kênh người gọi được trộn sau 700 hoặc 1.200 ms tính theo đầu bản ghi agent. Đây là mốc trộn tín hiệu. Mốc âm đầu tiên nghe được còn phụ thuộc khoảng lặng của máy tổng hợp. [Kịch bản và ground truth](../../../benchmarks/audio/fixtures.json)

| Điều kiện | Số WAV | Định dạng nghe và biến đổi | Kết quả đo |
| --- | ---: | --- | --- |
| Clean | 16 | PCM signed 16-bit, mono, 24 kHz. | 3,8945–7,7545 giây. |
| Phone | 16 | PCM mono 8 kHz phục hồi từ μ-law mono 8 kHz. | 3,8945–7,7545 giây. Tỷ số tham chiếu/phần sai khác 37,16–37,49 dB. |
| Noise | 16 | Pink noise tổng hợp có seed, amplitude cấu hình 0,04 trước chuyển sang μ-law, rồi giải mã WAV để nghe. | 3,8945–7,7545 giây. Tỷ số tham chiếu/phần sai khác 18,54–20,80 dB. |
| Fast | 16 | `atempo=1.18` trước chuyển μ-law. WAV nghe mono 8 kHz. | 3,28175–6,55425 giây. Dài bằng 84,27–84,52% bản clean cùng nội dung. |

Tỷ số đo bằng `10 × log10(∑x² / ∑(y − x)²)`, với `x` là PCM 8 kHz lấy từ bản clean và `y` là bản phone hoặc noise đã giải mã. Hai tín hiệu được so tại cùng mốc mẫu trên băng tần 8 kHz, vì vậy phép đo bỏ qua phần mất tần số từ bản 24 kHz. Ca fast thay đổi trục thời gian nên bỏ qua chỉ số này. Phép đo ghi nhận 0 mẫu chạm biên 16-bit trên các waveform 8 kHz đã phân tích. Số đo xuất trong `artifacts/audio/measurements.json` từ Node 22.23.5, FFmpeg 9.1 và Windows PowerShell 5.1.

Có **48 tệp μ-law thuần không header** để replay. Tệp `artifacts/audio/timing-replay.json` chia mẫu overlap thành **308 frame** 160 byte, mỗi frame biểu diễn 20 ms. Tệp nguồn 49.196 byte, frame cuối đệm 84 byte silence μ-law. Ghép payload base64 đã giải mã và bỏ phần đệm khôi phục đúng bytes nguồn. Khoảng cách đến giả lập **7–34 ms**, không mất hay đảo frame. Lịch này mô tả input cho một harness playback hay STT trong tương lai, chưa chạy qua runtime voice. Twilio Media Streams yêu cầu payload μ-law 8 kHz mã hóa base64 không header; fixture này đối chiếu yêu cầu media, không thay handshake hoặc bằng chứng cuộc gọi. [Twilio Media Streams](https://www.twilio.com/docs/voice/media-streams/websocket-messages) · [FFmpeg audio filters](https://ffmpeg.org/ffmpeg-filters.html)

## Gói nghe mù và câu trả lời

1. **Người điều phối.** Định trước seed và ghi vào nhật ký vận hành. Mở `artifacts/audio/listen-20261214/index.html` với trình duyệt cục bộ, cùng thư mục với 16 tệp WAV nhãn `01A.wav` đến `08B.wav`. Mỗi gói có tám cặp cùng nội dung và giọng, so clean với một trong ba biến thể, bốn lần clean ở A và bốn lần ở B. Tám ngữ cảnh được tráo và cân bằng hai giọng, mỗi giọng bốn cặp. Dùng seed khác để thay thứ tự giữa người tham gia. Đây là che nhãn điều kiện, người nghe có thể nhận ra khác biệt định dạng hoặc nhiễu bằng tai. Trong Edge headless, trang dựng **8 cặp và 16 trình phát**. Bản kiểm tra từ cùng trang đã nạp thành công metadata và thời lượng dương cho **16/16** tệp qua URI cục bộ.
2. **Người nghe.** Chỉ mở thư mục `listen-<seed>`. Giữ cùng tai nghe, mức âm lượng và tốc độ phát. Sau một lần nghe A/B, nhập chi tiết nghiệp vụ đã hiểu, tự chấm tự nhiên 1–5 và công sức nghe 1–5, ghi lượt nghe lại và clip ưu tiên. Giao diện dùng trình phát có bàn phím, không thu microphone, không submit, không gửi request và không lưu câu trả lời. Khi đóng trang, phiên đánh giá kết thúc. Nếu cần chạy nghiên cứu chính thức, phải có đồng ý và quy trình lưu bảng trả lời đã được phê duyệt trước khi thu bất kỳ kết quả nào.
3. **Chấm giải mù.** Người điều phối giữ `artifacts/audio/facilitator/key-<seed>.json` bên ngoài gói nghe. Key chứa thứ tự, điều kiện, giọng và câu trả lời chuẩn. Khóa câu trả lời trước khi reveal. Chấp nhận cách ghi giờ/số tương đương về nghĩa; chấm các slot **đơn**, **giờ**, **phủ định**, **sửa ý** và **phê duyệt** khi áp dụng, mỗi trường đúng/sai hoặc thiếu. Tách câu hỏi phát hiện khoảng dừng/chồng lời ra khỏi thang tự nhiên. Để giảm hiệu ứng nhớ cùng nội dung, báo riêng độ đúng ở clip phát đầu. Nếu cần đo khả năng hiểu độc lập theo điều kiện, trình bày một bản của mỗi kịch bản cho từng người và xoay điều kiện giữa người nghe.
4. **Báo cáo được phép sau khi có người nghe.** Nêu số người, số trial và seed, thiết bị, giọng tổng hợp, phiên bản tạo mẫu và loại môi trường. Báo số vắng/rớt file/lần nghe lại và quy tắc loại. Tóm tắt tỷ lệ đúng chi tiết, lỗi phủ định/sửa ý, phân bố điểm tự nhiên/nỗ lực và ưu tiên theo nhóm điều kiện. Phân tích ghép cặp theo người nghe nếu đủ mẫu, báo khoảng tin cậy và giới hạn của thiết kế. Không suy diễn ưu thế thống kê từ một vài người hoặc dùng thời gian tệp làm độ trễ thoại.

## Quyền sử dụng và giới hạn

- Toàn bộ kịch bản là dữ liệu giả do nhóm viết, nền pink noise do bộ lọc sinh và tiếng đọc từ giọng mặc định của hệ thống. Không thu tiếng người thật, không clone, không dùng nhạc/phát âm tải từ ngoài hoặc thông tin đơn thật. Giữ tệp sinh trong workspace cục bộ. Phạm vi này không xác định quyền phân phối bản thu từ giọng đi kèm Windows. Chỉ dùng audio trong bản công khai sau khi người sở hữu kiểm tra điều khoản giọng/Windows tương ứng hoặc tạo lại với giọng được cấp quyền phân phối rõ.
- Hai giọng tổng hợp không đại diện cho hai nhóm dân số hay hai accent. Bộ hiện tại thiếu bản ghi người thật có đồng ý, accent vùng, danh mục đa ngôn ngữ và code-switching. Mốc jitter là lịch tổng hợp. Chưa đo nhận diện lượt, chất lượng STT, tốc độ stream/cancel, uptime, PSTN hay khả năng tương thích trực tiếp Cartesia. Chưa kết luận phát âm dễ hiểu, nghe tự nhiên hoặc nói xen được nhận biết chính xác.
