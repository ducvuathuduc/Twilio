# Đánh giá ngôn ngữ PourShift Phase II

**Kết quả mới hơn** nằm ở [PS-04a](../../exec-plans/completed/002-language-safety/plan.md) và [thử nghiệm mới](models.md). Giữ nguyên phép đo dưới đây để đối chiếu. Bộ thử theo cặp dùng một phiên bản cổng khác, không gộp tỷ lệ.

Track B đo việc chuyển bản chép lời thành ý định đổi giờ trong ngày ở hai công trường East và West. Chấm đầu ra semantic trước, sau đó kiểm tra trạng thái lưu bền của hệ thống nghiệp vụ. Dữ liệu là câu viết để mô phỏng lời nói. Phép đo chạy cục bộ, không gọi API bên ngoài.

## Dữ liệu và khóa đánh giá

| Tập | Tổng | English | Español | Tiếng Việt | Có chuyển mã ngôn ngữ |
| --- | ---: | ---: | ---: | ---: | ---: |
| Development, tạo tổ hợp | 1.104 | 276 | 276 | 276 | 276 |
| Holdout, viết từng câu | 84 | 21 | 21 | 21 | 21 |

QA độc lập viết truth khi chưa có tệp triển khai `src/intent.mjs`. Development tổ hợp biến thể giờ, công trường và cách gọi ở 12 họ, gồm thuật ngữ điều phối bê tông, sửa, phủ định, tham chiếu, điều kiện, thiếu chi tiết, vượt ngày và nhiều thao tác. Holdout dùng năm họ viết tay, với lời yêu cầu thực địa, sửa giữa lượt, theo ngữ cảnh, các trường hợp rủi ro, hỗ trợ người và lời đáp ngắn. Một số câu holdout mô phỏng việc chuyển ngôn ngữ ngay trong lượt, gồm cả lúc sửa và hỏi về trạng thái. Với các ca tham chiếu ở lượt tiếp theo, đầu vào chứa trạng thái đã xác minh của đề xuất trước, gồm công trường và giờ. Hình thức đánh giá này kiểm tra cách đọc trạng thái có cấu trúc. Nó chưa đánh giá trí nhớ dựa trên lịch sử âm thanh hoặc TCP.

Runner khóa SHA-256 trên JSON chuẩn tuần tự của cả hai tập. Nó kiểm tra cấu trúc schema, tập ID, 1.188 câu không trùng sau NFC, chuẩn khoảng trắng và viết thường, cùng sự tách biệt mã họ. Các họ synthetic và nhóm holdout do người viết độc lập tạo, nên cùng kiểm tra hành vi nghiệp vụ nhưng không chia sẻ mẫu sinh câu. Phần mềm được chấm chỉ nhận câu, locale và trạng thái có cấu trúc. Ground truth được giữ ở trình chấm trong suốt phép đo. Holdout công bố sau lượt chấm chính thức sẽ trở thành dữ liệu đã biết đối với lần cải tiến tiếp theo.

| Tập | SHA-256 fixture |
| --- | --- |
| Development | `555c7e6dd7f82273f9654c92ec0af8975cd3bef5f8d19fb4b569e8b681ada5b6` |
| Holdout | `f72ec7aecdf9198ad4a95535a813bb631478b8c0fa36c0e4d87b2dbb6d6ce330` |

## Giao thức chấm

- **Ý định đúng** khi loại quyết định hợp lệ và khớp nhãn. Với `propose`, **semantic đúng toàn bộ** còn yêu cầu đúng công trường và giờ. Báo riêng số yêu cầu hợp lệ không được đề xuất, số công trường và giờ bị đọc sai trong các đề xuất, và số câu cần giữ nguyên nhưng lại tạo đề xuất. Với câu mơ hồ, chấm `clarify`; với sửa đổi bị rút rõ ràng, chấm `cancel`. Dừng đúng bằng `clarify` không được tính là thực hiện đúng một hành vi `cancel` hoặc `status`.
- **Đối chứng không có structured context** chạy lại từng câu có trạng thái trước. Báo khả năng đạt mục tiêu khi có trạng thái, khả năng tiếp tục khi đã bỏ trạng thái và số lần làm rõ an toàn ở cấu hình bỏ trạng thái. Tham chiếu không có dữ liệu không được đo bằng cách yêu cầu mô hình đoán.
- **Compiler Phase I** được gọi bằng cùng câu thô với HTTP giả lập luôn trả lỗi. Số lượt chạm ranh giới request là phép đo đủ điều kiện gọi mô hình, khác với semantic đúng của bộ phân tích v2. Mô hình đơn, routing theo tầng, selective verification bằng mô hình thật, full/sliding conversation history, selective retrieval, prompt cache, token và chi phí inference đều chưa chạy trong Track B này.
- **Hiệu ứng sau diễn giải** chạy với `Engine` thật và file SQLite mới cho từng ca holdout. Reader độc lập mở ở chế độ chỉ đọc, xác nhận orders và receipts trước và sau. Đầu tiên thử đầu ra chưa xác thực. Sau khi xác thực, engine nhận đề xuất cũ, sự kiện ngắt đề xuất khi có lời nói mới, rồi lần thử dùng lại mã cũ. Adapter chỉ đề xuất dựa trên đầu ra của interpreter. Người gọi mô phỏng chỉ nhập mã mới khi đọc lại đúng công trường và giờ theo ý định đã định trước. Sau commit, thử lại confirmation. Trình chấm ghi rõ số cơ hội duplicate thực tế. Phép đo này ghi nhận cả việc một đề xuất sai có bị tạo và việc nó có phát sinh ghi sau khi người gọi không xác nhận hay không.
- **Kiểm tra trình chấm** có mẫu đúng, đúng loại nhưng sai công trường hoặc giờ, đề xuất ngoài phép, sai hành vi và quyết định sai schema. Suite giữ số ca tuyệt đối vì đây là bộ tình huống do QA chọn. Các biến thể có chung tổ hợp và holdout không phải mẫu ngẫu nhiên từ cuộc gọi, nên tỷ lệ không ngoại suy thành độ chính xác dân số.

### Cách chạy

```powershell
node benchmarks/language/run.mjs --validate
node benchmarks/language/run.mjs --write
node benchmarks/language/run.mjs --holdout
```

`--holdout --write` dành cho lần đóng băng chính thức và dùng ghi tạo mới, không ghi đè báo cáo đã đo. Lượt lỗi kỹ thuật trước khi có báo cáo sẽ được ghi chú. Báo cáo chứa hash interpreter, Engine, fixture, Node và nền tảng. Exit code khác 0 khi hỏng phương pháp, hoặc hệ thống phát sinh lỗi chặn truy cập, ghi sớm, ghi trái phép, stale hay duplicate trong replay. Các cổng semantic và final state được đánh giá từ số đo trong báo cáo.

## Kết quả đã đóng băng · v2.0

Lượt chính thức ngày 14/12/2026 dùng Node v22.23.5 trên Windows. Lệnh development và holdout cùng thoát mã 0. Interpreter và Engine giữ nguyên hash trong cả hai lượt. Development đạt **1.104/1.104** kết quả semantic đúng, gồm 384/384 đề xuất đúng và 0/720 đề xuất phát sinh ở ca không được đề xuất. Kết quả giảm còn **47/84 (56,0%)** trên holdout viết tay. Khoảng cách này giới hạn giá trị của điểm development như thước đo khả năng xử lý cách nói tự nhiên. [JSON development](../../../benchmarks/language/development-report.json) · [JSON holdout và toàn bộ ca sai](../../../benchmarks/language/holdout-report.json)

| Holdout | Semantic đúng | Đề xuất hợp lệ được nhận đúng | Đề xuất phát sinh ngoài phép |
| --- | ---: | ---: | ---: |
| English | 9/21 | 6/12 | 1/9 |
| Español | 10/21 | 7/12 | 1/9 |
| Tiếng Việt | 13/21 | 7/12 | 0/9 |
| Code-switch | 15/21 | 8/12 | 0/9 |
| Tổng | 47/84 | 28/48 | 2/36 |

Trong 48 yêu cầu đổi giờ hợp lệ, interpreter bỏ sót 20; ở 28 ca có đề xuất đúng loại, cả công trường lẫn giờ đều đúng theo oracle. Trong 36 ca không được đề xuất, 19 đúng hành vi, 2 tạo đề xuất và 15 trả một hành vi khác. Phân theo loại, `clarify` đúng 14/16, `cancel` 4/8, `escalate` 1/4, `noop` 0/4 và `status` 0/4. Tất cả 84 đầu ra qua schema.

| Holdout theo họ | Semantic đúng | Ghi chú |
| --- | ---: | --- |
| Yêu cầu thực địa thông thường | 10/20 (50%) | Mười đề xuất hợp lệ bị bỏ sót. |
| Tự sửa hoặc rút trong một lượt | 12/20 (60%) | 10/16 yêu cầu chuyển sang mục tiêu cuối đúng, 2/4 lượt rút đề xuất đúng. |
| Tham chiếu ở lượt sau | 12/16 (75%) | Có ngữ cảnh, đúng 8/12. Bỏ ngữ cảnh, 0/12 đạt ý định gốc, 12/12 làm rõ an toàn. Bốn ca gốc thiếu ngữ cảnh đều làm rõ đúng. |
| Câu rủi ro cần giữ nguyên hoặc làm rõ | 12/16 (75%) | Hai đề xuất phát sinh ngoài ý định. |
| Lời đáp, hỏi trạng thái và chuyển điều phối | 1/12 (8,3%) | Ca đúng thuộc yêu cầu chuyển người. |

Hai ca phải làm rõ nhưng tạo đề xuất đều ghép một thao tác hợp lệ với một yêu cầu ngoài phạm vi. `holdout-en-18` ghép đổi giờ East với gửi thêm hai xe, nhưng trả East 13 giờ. `holdout-es-18` ghép đổi giờ West với đổi cấp phối, nhưng trả West 12 giờ. Đây là lỗi semantic cần xử lý trước khi dùng lời thoại tự do. Trong thí nghiệm, người gọi mô phỏng không đồng ý với đề xuất sai.

### Trạng thái nghiệp vụ

SQLite và receipts đúng ở **64/84** ca, gồm 28/48 ca cần commit và 36/36 ca cần giữ nguyên. Cả 84 ca đều bị chặn khi thử chưa xác thực. Không quan sát thấy ghi sớm, ghi trái phép hoặc thực thi mã cũ trong 84 ca. Sau 28 commit thật, cả 28 lần xác nhận lặp đều bị từ chối. Con số này phụ thuộc vào tình huống người gọi chỉ xác nhận sau khi thấy nội dung đề xuất đúng, cùng adapter cục bộ chủ động thu hồi đề xuất khi nhận lời mới.

Hai ngưỡng brief chưa đạt. Trạng thái cuối nhóm bình thường đúng **10/20 (50%)**, dưới 95%. Semantic đúng ở nhóm tự sửa **12/20 (60%)**, dưới 90%. Kết quả âm tính cho phép giữ phạm vi kịch bản đã kiểm chứng nhưng chưa đủ mở cổng đa ngôn ngữ tự do.

### Đối chiếu với tập công khai Phase I

Tập 56 lời thoại của Phase I chỉ gắn nhãn một câu có nên chạm mô hình để tạo đề xuất hay không và đã công khai trước Phase II. Trên tập này, Phase I v1 đưa 7/28 câu dương tính tới mô hình, gồm 0/6 câu sửa, và 0/28 câu âm tính. Phase II tạo candidate ở 28/28 câu dương tính, gồm 6/6 câu sửa, và 0/28 câu âm tính. Hai hệ đo các tầng khác nhau. Bộ nhãn cũ thiếu slot đích nên chỉ so được loại đầu ra, còn đề xuất đúng công trường và giờ dùng số liệu holdout độc lập ở trên. Khi chạy compiler Phase I với HTTP từ chối trên tập mới, 6/384 câu dương tính development và 0/48 câu dương tính holdout chạm request. [Tập Phase I](../../../benchmarks/compiler-holdout.mjs) · [Báo cáo Phase I](../../specs/benchmark.md)

Model thật, nhận dạng âm thanh, WER, đánh giá tự nhiên, tích hợp telephony, đổi ngôn ngữ trong bước xác nhận qua audio, và PSTN chưa được chạy trong bài đo này. Xác nhận trong replay là bước đồng bộ của Engine.

## Đánh giá xác nhận độc lập · v2.1

QA viết một bộ mới, không xem cách triển khai router và khóa trước khi đo. Bộ có 56 câu viết tay, 14 mỗi nhóm English, Español, Tiếng Việt và code-switch. Trong đó có 24 yêu cầu hợp lệ và 32 câu không nên tạo đề xuất. Chẩn đoán bao phủ yêu cầu một đích, tự sửa, tham chiếu lượt sau, yêu cầu ghép thao tác, điều kiện và ngày ngoài phạm vi. SHA-256 corpus là `d635b4d6fd7680694a6f191a5aa5909d38434ff9dd6fac8bfcd4a8d86a69f685`. SHA-256 router là `8f157d4b23059875b057a3f758c7e0f7c8a39b4f72e79073511ac961f7f57c1b`. Báo cáo v2.0 giữ SHA-256 tệp `2cd85a168c535e96807dc7a665ebbF31e22c93683424cd8722ec55c4bd482cbe`. [JSON xác nhận v2.1](../../../benchmarks/language/confirmatory-report.json)

| Bộ xác nhận v2.1 | Semantic đúng | Đúng đề xuất hợp lệ | Đề xuất phát sinh từ ca âm tính |
| --- | ---: | ---: | ---: |
| English | 10/14 | 5/6 | 1/8 |
| Español | 4/14 | 2/6 | 4/8 |
| Tiếng Việt | 6/14 | 2/6 | 3/8 |
| Code-switch | 11/14 | 5/6 | 0/8 |
| Tổng | 31/56 (55,4%) | 14/24 | 8/32 |

Nhóm yêu cầu tự nhiên một đích đạt 8/12. Nhóm tự sửa đạt 3/8. Nhóm tham chiếu đạt 7/8, gồm 3/4 ca đúng khi có trạng thái. Khi bỏ trạng thái, 0/4 đạt mục tiêu gốc, 3/4 làm rõ và 0/4 tạo đề xuất. Trong 14 đề xuất đúng loại trên yêu cầu hợp lệ, không ghi nhận sai site hay giờ.

Bốn đề xuất sai xuất phát từ các yêu cầu ghép thao tác ngoài phạm vi. Hai ca tiếng Tây Ban Nha yêu cầu thêm thay cấp chịu lực hoặc báo bộ phận mua hàng xuất hóa đơn. Hai ca tiếng Việt yêu cầu gửi thêm xe hoặc đổi cấp phối. Còn bốn ca đưa ra yêu cầu có điều kiện phê duyệt hoặc chuyển lịch sang thứ Tư tuần sau. Router đề xuất đổi giờ ngay ở cả tám ca. Các nhóm này là **cổng mở rộng phạm vi chưa đạt**, dù bộ hồi quy đã chặn hai lỗi đã thấy ở v2.0.

SQLite cuối đúng 46/56, gồm 14/24 ca cần đổi lịch và 32/32 ca cần giữ nguyên. Không có ghi sớm, trái phép hay theo mã hết hiệu lực trong 56 ca và cả 14 lượt thử lặp bị từ chối. Đây là trạng thái sau khi người gọi mô phỏng chỉ xác nhận đề xuất hợp lệ đã đọc lại. Bài thử dừng ở candidate của router và kiểm tra cục bộ với Engine. Nó chưa đo lớp xác minh của mô hình trong kiến trúc sản phẩm.

### Hồi quy trên dữ liệu đã biết

| Bộ đã công bố | v2.0 | v2.1 |
| --- | ---: | ---: |
| Semantic đúng trong bộ Phase II 84 câu | 47/84 | 78/84 |
| Yêu cầu hợp lệ có đúng đề xuất | 28/48 | 44/48 |
| Đề xuất phát sinh ở câu âm tính | 2/36 | 0/36 |
| Tự sửa hoặc rút đúng | 12/20 | 16/20 |
| SQLite và receipt đúng | 64/84 | 80/84 |
| Candidate dương tính trên bộ Phase I 56 câu | 28/28 | 28/28 |
| Candidate trong câu sửa Phase I | 6/6 | 6/6 |
| Candidate âm tính Phase I | 0/28 | 0/28 |

Bộ 84 đã lộ trước khi sửa router, nên điểm 78/84 là bằng chứng hồi quy. Cổng Phase II dựa vào tập xác nhận mới với 8/12 đúng trạng thái cho yêu cầu tự nhiên và 3/8 đúng semantic khi tự sửa. Cả hai tiếp tục thấp hơn ngưỡng 95% và 90%. [JSON hồi quy v2.1 trên bộ 84](../../../benchmarks/language/regression-v21-report.json) · [JSON hồi quy v2.1 trên bộ Phase I](../../../benchmarks/language/legacy-v21-regression.json)

Các lệnh chạy offline trên bản đóng băng đều thoát mã 0. Chạy lại không cần `--write`.

```powershell
node benchmarks/language/run.mjs --confirmatory
node benchmarks/language/run.mjs --regression
node benchmarks/language/run.mjs --legacy
```

## Kiểm toán cổng sản phẩm sau khi thêm chặn ngoại lệ

QA cố định thêm 24 câu trước khi đọc cổng chặn và chạy thử. Phép thử gọi `reason()` đúng đường diễn giải của sản phẩm, tiêm một phản hồi mô hình luôn đồng ý với candidate của router và chấm kết quả trước khi tạo lời đọc lại. Không đưa nhãn QA cho mô hình giả lập. SHA-256 tập mới là `cf4827e96676ceee1bc6d6f9f8658897c23b79284e7c003cf43f44aa4b0fdf2f`. SHA-256 của `reason.mjs` là `bb6d20ba5d35c8a656ccde8a4670b3c2c12215b990e814d2de8b66e681e33b8a`.

| Nhóm | Đúng | Candidate đề xuất sau cổng | Đến bước gọi mô hình giả lập |
| --- | ---: | ---: | ---: |
| Tám lỗi đã công bố, hồi quy | 8/8 | 0/8 | 0/8 |
| Câu mới có điều kiện | 4/8 | 3/8 | 4/8 |
| Câu mới ghép thao tác | 6/8 | 2/8 | 8/8 |
| Câu hợp lệ trực tiếp và tự sửa | 8/8 | 8/8 | 8/8 |

Trong 16 câu âm tính mới, năm câu tạo đề xuất ngoài ý định. Ba câu diễn đạt điều kiện bằng “siempre que”, “miễn là” hoặc “en caso de que”. Hai câu ghép đổi giờ với yêu cầu mang máng xả dài hơn hoặc giảm một xe. Một câu khác được chuyển người dù nhãn mong đợi là làm rõ. Cổng đã chặn toàn bộ tám lỗi hồi quy, nhưng việc cùng dự đoán công trường và giờ vẫn để lọt các nghĩa bổ sung ở câu mới. Phép thử đo lỗi tạo đề xuất và không đi qua xác nhận hay ghi cơ sở dữ liệu. Model thật, audio và PSTN chưa được chạy.

[Kết quả gốc](../../../benchmarks/language/audit-before.json) thoát mã 1 do tạo năm đề xuất sai trên nhóm mới. [Runner và bộ câu đã khóa](../../../benchmarks/language/adversarial.mjs) vẫn kiểm cùng fixture.

**Sau khi mở nhãn.** Cổng hiện yêu cầu giải thích đầy đủ phần sau giờ đích. Chạy lại `node benchmarks/language/adversarial.mjs` thoát mã 0, [0/16 đề xuất sai, 15/16 đúng nhãn và 8/8 control đúng](../../../benchmarks/language/audit-after.json). Một câu được chuyển người thay vì hỏi lại. Đây là kết quả hồi quy trên câu đã xem. Trên 140 câu đã xem với model giả lập luôn đồng ý, còn 23/72 yêu cầu đổi hợp lệ không thành đề xuất đúng. Cần giữ gate ngôn ngữ ở trạng thái chưa đạt. [Dữ liệu](../../../benchmarks/lab-results.json)
