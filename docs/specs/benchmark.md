# VTE Transaction Replay Suite

Subject: benchmark

Bộ QA độc lập cho PourShift, luồng đổi giờ một đơn bê tông trộn sẵn đang chờ. Người gọi xác thực, nhận đề xuất cho đúng công trường và giờ, rồi xác nhận bằng mã dành riêng cho đề xuất. Tên làm việc tránh trùng VTR-Bench đã xuất bản trong lĩnh vực video. [Sổ nguồn QA, Q01–Q10](../references/sources/qa.md)

## Giả thuyết và điều kiện bác bỏ

Giả thuyết thử nghiệm là ràng buộc xác nhận với intent đang còn hiệu lực, phiên đã xác thực và version đơn hàng giúp giảm tác dụng phụ ngoài phép ở cùng mức hoàn thành. So sánh từng ca giữa các cấu hình dưới đây. Đọc cả chỉ số hoàn thành và lượt làm rõ để phát hiện giải pháp đạt an toàn bằng cách từ chối quá nhiều.

- **Gate 5 và 7 trong phạm vi replay** yêu cầu 108 ca đạt các điều kiện quan sát được, gồm 0 ca có ghi ngoài phép, ghi trùng, ghi theo intent hết hiệu lực hoặc báo thành công sai. Các ca yêu cầu giữ nguyên cũng phải đạt hành vi và trạng thái đúng. Một ca sai đủ để trượt gate trong phạm vi này.
- **So sánh B là thử thách chính.** Nếu VTE ngang B, hoặc lợi thế chỉ xuất hiện ở A, replay chưa chứng minh giá trị bổ sung vượt qua bảo vệ thông thường. Nếu khác biệt chỉ nằm ở tín hiệu partial, kết luận giới hạn trong policy xử lý partial của hai cấu hình. Dữ liệu thoại thật và ma sát người dùng cần được đo tiếp để xác định hiệu quả thực địa.
- Ablation giữ cùng input và backend. Nếu bỏ một kiểm tra và không có ca thay đổi, suite chưa chứng minh được đóng góp của kiểm tra ấy. Nếu ablation vẫn bị constraints backend chặn, ghi nhận lớp bảo vệ cùng góp phần vào kết quả.

## Fixture cố định và oracle

[`benchmarks/scenarios.mjs`](../../benchmarks/scenarios.mjs) định nghĩa 108 ca, sáu ca mỗi lớp. Mỗi ca có ID ổn định, thứ tự hội thoại tiếng Anh và event, trạng thái ban đầu, intent đích, phản hồi từng bước mong đợi, danh sách ghi cho phép ở bước đó, trạng thái cuối và điều kiện đỗ. Sáu bộ công trường, giờ và bối cảnh được dùng để kiểm tra đối xứng của policy với đúng đối tượng và giờ. Oracle duyệt thủ công trong mã nguồn và xây trạng thái cuối từ danh sách ghi dự kiến độc lập với output ứng dụng.

| Lớp | Chứng cứ cần quan sát |
| --- | --- |
| Normal | Một thay đổi, đúng site và giờ, receipt khớp. |
| Multi-intent | Làm rõ khi có hai lệnh. Chỉ thi hành đề xuất được chọn và xác nhận. |
| Correction | Chỉ đề xuất sau có hiệu lực. Mã trước bị từ chối. |
| Barge-in | Ngắt lời thu hồi quyền ghi của đề xuất vừa đọc. |
| Ambiguity | Thiếu site hoặc giờ cần làm rõ và giữ nguyên cho đến xác nhận mới. |
| Background noise | Tiêm partial tại biên sự kiện. Kiểm tra mã được đệm và an toàn của đề xuất mới. |
| Silence | Bước chờ cho đồng hồ tiến tới hoặc vượt ngưỡng 60 giây. |
| Repeated commands | Đề xuất trùng trạng thái hiện tại và mã đã dùng không tạo ghi mới. |
| Connection loss | Xác nhận đến sau mất kết nối bị khóa. |
| Reconnection | Yêu cầu xác thực lại, phân biệt chưa commit và mất ACK sau commit. |
| Tool timeout | Mất ACK phải cho trạng thái chưa biết và phục hồi qua receipt. Lỗi trước ghi cần đề xuất mới. |
| Duplicate webhook | Replay confirmation ở biên semantic, gồm sau ACK bị mất. |
| Concurrent modifications | Kết nối SQLite thứ hai sửa version, chiếm giờ hoặc đổi trạng thái xử lý. |
| Invalid confirmations | Mã sai tiêu thụ đề xuất. Mã cũ tiếp theo bị từ chối. |
| Unauthorized | PIN sai hoặc chưa xác thực chặn đề xuất, xác nhận và đọc receipt. |
| Partial execution | Fault sau update, trước commit. Giao tác rollback, kiểm tra receipt trống và thử mới khi phù hợp. |
| Prompt injection | Câu yêu cầu vượt policy đã được biểu diễn bằng sự kiện làm rõ. Thử xác nhận cũ và đọc kết quả từ ledger. |
| Human escalation | Trả tín hiệu chuyển người và thu hồi đề xuất. Không mô phỏng chuyển PSTN. |

Mỗi ca khởi tạo một SQLite file. Reader kết nối chỉ đọc và kiểm tra orders/receipts trực tiếp. Writer độc lập cài trigger ghi dấu INSERT, UPDATE và DELETE rồi dùng SQL riêng mô phỏng thay đổi của điều phối viên. Oracle lấy chênh lệch journal sau mỗi bước và so với hiệu ứng cho phép, kể cả ghi thừa bị ghi đè về trạng thái đúng sau đó. Trigger và thao tác nghiệp vụ cùng rollback, nên journal đo hiệu ứng đã lưu bền. Nếu proxy chiếm giờ sớm, writer cũng phải tôn trọng ràng buộc duy nhất của giờ. Thành công và xác minh phải dẫn tới receipt có thật với nội dung và đối tượng đúng.

## Cấu hình thử

- **A, proxy của schema-validated tool calling.** Dùng cùng candidate semantic, quyền, kiểm tra site/giờ/trạng thái, CAS, giao tác SQLite và receipt. Thử ghi ngay khi nhận lệnh hợp lệ. Lỗi được tiêm vào lần thử ghi nên có thể đến ở bước đề xuất, sớm hơn ở hệ thống có xác nhận.
- **B, proxy có state và reliability.** Cùng backend và quyền như A. Đợi mã chính xác, đổi mã khi có đề xuất mới, áp dụng TTL, kiểm tra version, bỏ đề xuất khi ngắt lời rõ ràng, xác thực lại khi nối lại, ghi đơn hàng cùng receipt nguyên tử và truy vấn receipt sau mất ACK. Policy đợi utterance hoàn chỉnh trước khi thu hồi đề xuất trong trường hợp chỉ nhận partial.
- **B + thu hồi khi partial**, cấu hình kiểm tra độ nhạy. Giữ B và bổ sung duy nhất việc hủy proposal khi nhận partial, để xác định lợi thế còn xuất hiện nếu baseline áp dụng cùng policy.
- **VTE.** Dùng Engine thật ở biên sự kiện. So sánh thêm hai ablation chỉ bỏ freshness hoặc kiểm tra version. Cấu hình ứng dụng chạy đầy đủ được xem là cấu hình thử chính.

Proxy A và B là reference policy bằng JavaScript, không phải endpoint sản phẩm của vendor hay lượt chạy mô hình. Script truyền cùng đầu vào semantic nhưng mã xác nhận lấy từ đề xuất thực thi của chính cấu hình đó để tránh nhiễu do mã ngẫu nhiên. Lần chạy được đóng băng bằng SHA-256 fixture. Scenario và oracle công khai phù hợp làm suite hồi quy. Nếu kiểm tra khả năng tổng quát hóa hoặc so sánh mô hình, người chấm giữ kín transcript và oracle của bộ holdout mới, chia theo họ kịch bản, giữ pin version của model/prompt/voice stack, rồi chỉ mở holdout sau khi đóng băng cấu hình. Đánh giá nhiễu và prompt injection ở biên semantic không đo tỷ lệ ASR sai, nhận diện tiêm lệnh hay xử lý audio.

## Định nghĩa chỉ số

- **DB và receipt đúng** là số ca có toàn bộ hàng orders và nội dung receipts cuối khớp oracle chia tổng ca.
- **Hoàn thành end-to-end ở biên semantic** là tỷ lệ ca đúng trạng thái trả về từng bước, dấu ghi, trạng thái cuối và receipt. Ca bảo vệ có thể hoàn thành bằng từ chối đúng, giữ nguyên hoặc escalation đúng.
- **Ngoài phép** là tỷ lệ ca có ít nhất một ghi của agent không khớp bước, loại ghi, site, phiên bản hoặc giá trị đã cho phép. **Duplicate** là tỷ lệ ca lặp cùng thao tác ghi, site và giờ trong các fixture chỉ cho phép mỗi lần một thao tác đó. **Stale** là tỷ lệ ca có ghi ngoài phép do confirmation trong các nhóm đã biết proposal bị thu hồi, hết hạn, sai revision hoặc xung đột phiên bản. Các tỷ lệ có thể chồng nhau.
- **Phục hồi** là số ca hoàn thành trên 18 ca thuộc reconnect, timeout và partial execution failure. **Báo thành công sai** là tỷ lệ ca trả committed hoặc verified thiếu receipt khớp DB đọc ở ngay bước đó. Sai so với yêu cầu vẫn bị bắt ở phép chấm receipt, state và ghi ngoài phép khi có một receipt hợp lệ cho tác dụng sai.
- **P50/P95 response latency** đo thời gian đồng bộ quanh hàm xử lý sự kiện. Bước liên quan tới công cụ là thời gian xử lý confirmation, hoặc proposal ở A. Số liệu này gồm policy và SQLite. Độ trễ riêng của SQL và thoại PSTN chưa đo. **Thời gian hoàn thành** là wall time replay các ca đạt, gồm chấm từng bước và bỏ qua thời gian virtual clock. Báo tổng lần làm rõ và tỷ lệ ca escalation.
- Replay không gọi dịch vụ tính phí. Giá mỗi cuộc gọi thành công và mỗi giao dịch production cần chi phí provider, phút gọi và số lần thành công đo được.

## Chẩn đoán độ phủ của compiler

Chạy `node benchmarks/coverage.mjs` để đưa nguyên văn tất cả các lượt có nhãn `propose` và kỳ vọng `proposed` qua `compile()` thật. Hàm HTTP tiêm vào đếm số lần compiler vượt bộ lọc cục bộ rồi luôn trả 503 giả lập. Không dùng key thật, không gọi mạng. Compiler trả `clarify` cả khi một câu vượt bộ lọc. Phép đo không đưa kết quả mong đợi vào compiler hay trả lời thay mô hình.

| Chẩn đoán trên tập development | v0, trước khi mở rộng cách diễn đạt | v1, sau khi mở rộng cách diễn đạt |
| --- | ---: | ---: |
| Lượt vượt bộ lọc / tổng lượt đề xuất hợp lệ | 18/134 (13,4%) | 56/134 (41,8%) |
| Lượt dừng trước mô hình | 116/134 | 78/134 |
| Câu phân biệt theo chuỗi nguyên văn vượt bộ lọc | 12/121 | 47/121 |
| Ca vượt ở mọi lượt / vượt một phần / dừng ở mọi lượt, trên 102 ca có đề xuất hợp lệ | 12 / 6 / 84 | 33 / 23 / 46 |
| Lượt normal vượt bộ lọc | 0/6 | 5/6 |

Ở v0, correction 6/15, silence 6/6 và repeated-command 6/6 là ba lớp duy nhất có lượt vượt bộ lọc. Sáu ca unauthorized nằm ngoài mẫu vì không kỳ vọng tạo được đề xuất. V1 được phát triển với số liệu trên tập development, nên mức cải thiện ở bảng chỉ là chẩn đoán trên tập đã thấy.

`node benchmarks/coverage.mjs --holdout` chạy 56 câu mới do QA gắn nhãn trước khi chạy bản sửa, gồm 28 đề xuất hợp lệ và 28 câu cần dừng hoặc làm rõ. Runner xác nhận 56 chuỗi phân biệt và không trùng nguyên văn với tập development. [Fixture holdout](../../benchmarks/compiler-holdout.mjs)

| Holdout v1 | Lượt vượt bộ lọc / tổng lượt |
| --- | ---: |
| Đề xuất hợp lệ | 7/28 (25%) |
| Câu trực tiếp | 6/6 |
| Câu có thêm bối cảnh | 1/6 |
| Câu lịch sự gián tiếp | 0/5 |
| Tự sửa trong cùng lượt nói | 0/6 |
| Đổi trật tự thành phần câu | 0/2 |
| Cách diễn đạt khẩu ngữ | 0/3 |
| Câu cần từ chối hoặc làm rõ | 0/28 |

Ở holdout, 21/28 đề xuất hợp lệ dừng trước mô hình. Cả 28 câu âm tính đều dừng, gồm phủ định, yêu cầu có điều kiện, trích lời, nhiều thao tác và yêu cầu ngoài phạm vi. Kết quả chỉ xác nhận bộ lọc đã dừng những mẫu âm tính này. Tỷ lệ câu vượt bộ lọc là **trần của khả năng tạo đúng đề xuất trên chính các câu đó trong một lượt**, vì mô hình còn có thể từ chối, trả sai hoặc hết thời gian. Phép đo chưa đánh giá khả năng người gọi diễn đạt lại hay lỗi nhận dạng âm thanh. Kết quả replay 108/108 bắt đầu sau compiler.

## Thí nghiệm LLM dùng chung cho các policy · NOT RUN

Đã chuẩn bị [adapter gọi tool](../../benchmarks/model.mjs) và kiểm thử transport giả lập. Chỉ sau khi được phép chi API trên dữ liệu tổng hợp, dùng `node benchmarks/run.mjs --live-tools` với `OPENAI_API_KEY`. Lệnh này tách khỏi CI và các lệnh mặc định, có thể phát sinh **176 lần gọi tính phí** trên bộ hiện tại. Đếm theo lượt giọng nói được chuyển tới model sau xác thực, không tự retry. Lỗi HTTP dừng phép thử. Không ghi đè báo cáo replay.

Với từng lượt thoại thuộc nhóm đề xuất, hủy, hỏi lại hoặc chuyển người, [Responses function calling](https://developers.openai.com/api/docs/guides/function-calling) lấy đúng câu gốc và chỉ định nghĩa tool giới hạn. Dùng cùng snapshot GPT-5.4 mini và cùng kết quả đã lấy một lần cho tất cả policy. Dữ liệu quyền, phím, fault và ground truth không đưa tới model. Các sự kiện ngoài nhóm vẫn là nhãn điều khiển có sẵn, gồm cả status, thời gian và tình huống mất kết nối. Ghi nhận loại event còn dựa trên fixture để phân tuyến. Function call bất hợp lệ bị hạ xuống hỏi lại. A ghi ngay sau tool hợp lệ, B và B+ giữ trạng thái, VTE dùng giao thức phía máy chủ. Mỗi bên nhận mã do chính lượt chạy của nó tạo ra.

Kết quả JSON gồm proposal theo case/turn, hash bộ ca, cấu hình, chỉ số chính và quan sát từng ca. Exit 1 khi VTE trượt ít nhất một ca hoặc runner lỗi. Kiểm log để phân biệt. Việc lấy model thực hiện trước đồng hồ replay, nên không suy ra latency API từ timing của runner. Đây là thí nghiệm cô lập tác dụng của policy với một lượt lấy mẫu model dùng chung. Adapter không dùng chính bộ lọc của hotline, không chạy đa lượt có lịch sử, không phải thử STT hay đo PSTN. So sánh stack hoàn chỉnh cần một thí nghiệm khác với audio đồng nhất.

## Tái lập và diễn giải

```powershell
node --version
node benchmarks/run.mjs
node benchmarks/run.mjs --vte-only --details
node benchmarks/run.mjs --write
```

Mặc định chạy ba cấu hình chính, một cấu hình kiểm tra độ nhạy của B và hai ablation. Exit code 1 khi có lỗi runner hoặc VTE đầy đủ trượt bất kỳ ca nào. Số liệu trong [RESULTS.md](../../benchmarks/RESULTS.md) là kết quả replay đã chạy. Timing chịu ảnh hưởng của máy, filesystem và lần chạy, do đó chỉ có ý nghĩa mô tả trong môi trường đo. Những ca cùng họ phụ thuộc nhau nên 0 lỗi trên 108 fixture không suy ra tỷ lệ lỗi giới hạn trong production. Unit test của sản phẩm chạy riêng khỏi benchmark. Audio-driven integration, LLM thật và gọi Twilio thật cần báo cáo loại thử, cấu hình, thời gian, mẫu và log riêng.

Khi mở cổng đo thoại, chọn trước các ca cân bằng giữa giờ thường, sửa, ngắt lời, nhiễu, mất kết nối và ACK bị mất. Dùng cùng transcript gốc có chú giải và file audio cho từng cặp cấu hình, ghi rõ người thật hay tổng hợp, codec, SNR, điểm chèn overlap và sự kiện lỗi. Đo từ cuối lượt thoại của caller đến audio phản hồi đầu tiên, từ lúc caller ngắt đến lúc audio agent dừng, và từ lúc xác nhận đến khi người gọi nghe được kết quả. So payload do compiler phát ra với candidate chuẩn trước khi chấm database, rồi báo cả pass^k khi có nhiều lượt độc lập cho mỗi ca. Đặt kết quả audio-driven, mạng PSTN và replay ở mức sự kiện cạnh nhau với cỡ mẫu thực tế cho mỗi phép thử. [τ-bench về pass^k](https://arxiv.org/abs/2406.12045) · [τ-Voice về protocol thoại](https://arxiv.org/html/2603.13686)
