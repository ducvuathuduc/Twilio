# Kiểm tra phát hành bản tiếng Việt

Rà soát từ nền `9ec6703` và kiểm tra lại sau khi cập nhật Yardline trên Lightsail ngày 29/12/2026. Phạm vi gồm trang demo, Studio nội bộ và Voice Gateway của Yardline. Trạng thái **Có bằng chứng** xác nhận hạng mục ở phạm vi ghi trong bảng. **Một phần** và **Chưa xác minh** giữ yêu cầu mở khi đánh giá môi trường công khai. **Ngoài phạm vi demo** là tính năng hiện chưa cung cấp trên bề mặt dùng dữ liệu mẫu.

## Bảo mật

| # | Yêu cầu | Trạng thái | Bằng chứng và phần còn thiếu |
| --- | --- | --- | --- |
| 1 | Xác thực | Một phần | Studio kiểm tra bearer token ngẫu nhiên. Thoại dùng PIN DTMF thử nghiệm với số lần thử hữu hạn. Luồng xác thực danh tính khách hàng chưa có. [Quyền truy cập](../../harness/manage/access.mjs) · [Kiểm thử gateway](../../tests/gateway.test.mjs) |
| 2 | Phân quyền và RBAC | Có bằng chứng | Kiểm thử quyền owner, admin, editor, viewer, thu hồi token và cô lập tenant qua API Studio nội bộ. [Kiểm thử workspace](../../tests/org-integration.test.mjs) |
| 3 | Bảo vệ API | Có bằng chứng | Studio thực thi quyền trên từng route, giới hạn phương thức và tải yêu cầu. Ngoài health, webhook và WebSocket thoại, Caddy phục vụ danh sách tệp công khai qua GET và HEAD. Kiểm tra sau triển khai xác nhận cổng quản trị từ chối truy cập thiếu thông tin xác thực. Cấu hình Caddy mẫu trong repo chỉ mô tả gateway. [Studio](../../harness/manage/server.mjs) · [Caddyfile](aws/Caddyfile) |
| 4 | Làm sạch dữ liệu đầu vào | Có bằng chứng | Kiểm tra kiểu, kích thước, trường cho phép và quy tắc từng hành động. Giữ xác nhận độc lập trước khi ghi thay đổi. [Hồ sơ trợ lý](../../src/assistant-profile.mjs) · [Kiểm thử dịch vụ](../../tests/service-orders.test.mjs) |
| 5 | Ngăn SQL injection | Có bằng chứng | Các đường ghi xét trong rà soát dùng tham số SQLite cho giá trị nghiệp vụ. Giới hạn đánh giá ở các store hiện có và bộ kiểm thử local. [SQLite](../../src/adapters/sqlite.mjs) · [Mô hình đe dọa](../security/threat-model.md) |
| 6 | XSS và CSRF | Một phần | Studio có CSP và kiểm tra Host cùng Origin trên yêu cầu ghi. Bản showcase tạo CSP và chặn nhúng bằng frame. Kiểm tra lại header và luồng qua HTTPS cho URL demo mới. [Studio](../../harness/manage/server.mjs) · [Showcase](../../harness/showcase/build.mjs) |
| 7 | Giới hạn tần suất | Một phần | Studio có mức đọc, ghi và lỗi xác thực. Tuyến PSTN có giới hạn theo ngày, đồng thời và thời gian cuộc gọi. Cần đo giới hạn và log cho đường demo web mới nếu đường đó cho dùng mic hoặc gọi API. [Kiểm thử admission](../../tests/public-admission.test.mjs) |
| 8 | Quản lý bí mật | Một phần | Cấu hình vận hành đặt bí mật gateway trong file root mode 0600. Secret scan local đạt theo tập mẫu chỉ báo. Kiểm kê vòng đời khóa và diễn tập xoay khóa còn mở. [Hạ tầng](infrastructure.md) |
| 9 | Băm mật khẩu | Ngoài phạm vi demo | Studio lưu digest của token ngẫu nhiên. Demo thoại dùng PIN thực hành dùng chung và không cung cấp tài khoản bằng mật khẩu. [Access store](../../harness/manage/access.mjs) |
| 10 | Bảo mật phiên | Một phần | Studio khóa sau 15 phút và hỗ trợ token thành viên hết hạn hoặc thu hồi. WebSocket thoại ràng buộc theo phiên và có thời hạn. Cần thử hết hạn và thu hồi trên mọi phiên demo có cấp quyền tạm. [Studio](../../harness/manage/app.mjs) · [Kiểm thử access](../../tests/access.test.mjs) |
| 11 | Xác minh webhook | Có bằng chứng | SDK Twilio xác minh chữ ký theo URL canonical và body. Test gateway bao gồm chữ ký thiếu hoặc không hợp lệ và tài khoản sai. [Gateway](../../src/server.mjs) · [Kiểm thử](../../tests/gateway.test.mjs) |
| 12 | Xác minh thanh toán | Ngoài phạm vi demo | Luồng hoàn tiền ghi đề nghị để nhân viên xử lý. Demo không thu tiền hoặc chấp nhận webhook thanh toán. [Dịch vụ](../../harness/manage/service-orders.mjs) |
| 13 | Lỗ hổng thư viện | Có bằng chứng | `npm audit --omit=dev --json` báo 0 advisory ở lần rà soát lockfile ứng dụng. Hệ điều hành, Caddy và các dịch vụ triển khai cần được kiểm kê riêng. |
| 14 | Mã hóa dữ liệu | Một phần | Đường thoại công khai dùng HTTPS/WSS. Chưa đối chiếu mã hóa lưu trữ SQLite, EBS và bản sao lưu ở phạm vi triển khai mới. [Cấu hình TLS](aws/Caddyfile) |
| 15 | Truy cập cơ sở dữ liệu | Một phần | Gateway chạy bằng user hệ thống riêng, StateDirectory mode 0700, UMASK 0077. Diễn tập quyền backup và truy cập dữ liệu từ tài khoản vận hành còn mở. [Systemd](aws/pourshift.service) |

## Trải nghiệm người dùng

| # | Yêu cầu | Trạng thái | Bằng chứng và phần còn thiếu |
| --- | --- | --- | --- |
| 16 | Tương thích di động | Một phần | Đã kiểm tra 26 trang công khai ở 390 và 1512 px, 28 màn hình Studio ở 320, 390 và 1512 px. Chưa xác minh trên điện thoại vật lý. [Ghi nhận layout](../references/sources/vapi-workspace.md) |
| 17 | Nhiều trình duyệt | Một phần | Đã thử Studio với Edge và WebKit. Bản công khai cuối được duyệt bằng Edge. Cần Firefox, Safari và quyền mic thực nếu bản mới có thoại trực tiếp. |
| 18 | Khả năng tiếp cận | Một phần | Kiểm thử accessibility local cho các thao tác thoại và keypad. Cần rà soát điều hướng bàn phím, focus, trình đọc màn hình và nhãn tiếng Việt trên toàn bộ route phát hành. [Kiểm thử](../../tests/accessible.test.mjs) |
| 19 | Đang tải và lỗi | Một phần | Studio có nhánh báo lỗi đọc API, cấu hình sai, token sai hoặc hết quyền. Cần thử lỗi mạng và timeout bản tiếng Việt. [Studio](../../harness/manage/app.mjs) |
| 20 | Trạng thái trống | Một phần | Call Review và các trang dữ liệu có trạng thái khi thiếu bản ghi. Cần duyệt tổ chức mới và bộ lọc không có kết quả bằng tiếng Việt. [Call Review](../../harness/manage/activity-ui.mjs) |
| 21 | Xác thực biểu mẫu | Có bằng chứng | Studio có kiểm tra quyền, body JSON, kích thước và kiểu dữ liệu bên máy chủ. Kiểm thử đối chiếu lỗi API và quyền ghi. Cần xác minh nội dung lỗi tiếng Việt. [Studio](../../harness/manage/server.mjs) · [Kiểm thử](../../tests/management.test.mjs) |
| 22 | Xóa tài khoản | Ngoài phạm vi demo | Demo không mở đăng ký người dùng. Studio hỗ trợ thu hồi thành viên, còn tự xóa tài khoản và xóa dữ liệu theo yêu cầu chưa được xác minh. [Access store](../../harness/manage/access.mjs) |
| 23 | Phân trang | Một phần | Receipt feed có cursor theo revision. Danh sách case giới hạn tối đa 200 phần tử nhưng không thấy cursor trên UI case. [Receipt store](../../src/receipt-store.mjs) · [Cases API](../../harness/manage/server.mjs) |
| 24 | Tối ưu hình ảnh | Một phần | Showcase dùng WebP và font tự lưu trữ. Cần đo kích thước truyền và kết xuất trên bản tiếng Việt đã deploy. [Bộ dựng showcase](../../harness/showcase/build.mjs) |
| 25 | Hiệu năng | Một phần | Có benchmark voice và báo cáo điểm đầu ra audio. Cần đo lại tiếng Việt qua môi trường mới, đồng thời đo tải DOM và tài nguyên trên điện thoại. [Đo độ trễ](../evidence/performance/latency.md) |

## Backend và hạ tầng

| # | Yêu cầu | Trạng thái | Bằng chứng và phần còn thiếu |
| --- | --- | --- | --- |
| 26 | Chỉ mục DB | Có bằng chứng | Có chỉ mục cho suất thoại theo ngày và deadline, tác vụ chờ, audit theo tổ chức, danh sách case, lịch sử chạy và slot dịch vụ. [Admission](../../src/public-admission.mjs) · [Tác vụ](../../src/post-call.mjs) |
| 27 | Bộ nhớ đệm | Một phần | Studio giữ asset tĩnh và bản nén trong bộ nhớ. Bản demo có audio chuẩn bị sẵn cho câu thoại mẫu. Cần đo cache header và chi phí với bề mặt AWS mới. [Studio](../../harness/manage/server.mjs) · [Audio](../../harness/handset/prepared-voice.mjs) |
| 28 | Tác vụ nền | Có bằng chứng | Gateway lấy tác vụ từ outbox, áp giới hạn và ghi trạng thái gửi. Kiểm thử bao gồm lỗi nhà cung cấp và kết quả gửi chưa rõ. [Gateway](../../src/server.mjs) · [Kiểm thử](../../tests/post-call.test.mjs) |
| 29 | Sao lưu DB | Một phần | Bài diễn tập local `node benchmarks/load/restore.mjs` trả integrity ok, giữ receipt trước mốc backup và loại đúng một giao dịch sau mốc. Lịch backup ngoài máy và kiểm tra khôi phục ở Lightsail chưa được xác minh. [Quy trình](infrastructure.md#backup-diễn-tập-phục-hồi-và-rollback) |
| 30 | Nhật ký lỗi | Một phần | Gateway có sự kiện kỹ thuật và thống kê delivery, tài liệu quy định loại PII khỏi log. Cần xác minh tập trung log, phân quyền đọc và thời gian lưu ở host. [Hạ tầng](infrastructure.md) |
| 31 | Giám sát uptime | Một phần | `/health` và `/ready` có kiểm thử riêng. Hạ tầng ghi chưa có cấu hình cảnh báo tự động. [Readiness](../../tests/readiness.test.mjs) · [Hạ tầng](infrastructure.md) |
| 32 | Giám sát hiệu năng | Một phần | Studio hiện có Call Review và Metrics đo thời điểm đưa audio vào hàng đợi. Cần dashboard và ngưỡng cảnh báo uptime, latency, chi phí trên host. [Tài liệu Studio](console.md) |
| 33 | HTTPS | Một phần | HTTPS hoạt động khi duyệt trang chủ và 26 trang. Gateway health và readiness trả 200, đích webhook khớp. Chưa kiểm tra lại cuộc gọi qua WebSocket bằng PSTN. [Caddyfile](aws/Caddyfile) |
| 34 | Tách biệt môi trường | Một phần | Studio bind loopback, CI dùng fixture, VPS thoại chạy dữ liệu mẫu và cấu hình bí mật riêng. Cần kiểm tra lại danh sách route và quyền ghi khi thêm bản dành cho giám khảo. [Hạ tầng](infrastructure.md) |
| 35 | CI/CD | Một phần | GitHub Actions chạy offline trên Linux và Windows bằng lockfile và Node 22.23.5. Release Lightsail dùng quy trình riêng đã duyệt, chưa tự triển khai từ CI. [Workflow](../../.github/workflows/verify.yml) |
| 36 | Staging | Có bằng chứng | Có Lightsail gateway thoại mẫu đã triển khai và test Voice SDK. Trang tiếng Việt mới cần nghiệm thu riêng theo commit. [Hạ tầng](infrastructure.md) |
| 37 | Rollback | Một phần | Có thư mục release riêng, liên kết `current` và quy trình chuyển về mã tương thích đã kiểm. Cần diễn tập với bản tiếng Việt và dữ liệu sau deploy. [Quy trình](infrastructure.md#backup-diễn-tập-phục-hồi-và-rollback) |
| 38 | Khôi phục thảm họa | Một phần | Đã phục hồi một DB thử offline. Chưa diễn tập dựng lại host, cấp lại chứng chỉ và đổi route Twilio. Chưa đo RPO/RTO thực. [Quy trình](infrastructure.md#backup-diễn-tập-phục-hồi-và-rollback) |

## Kiểm thử và tuân thủ

| # | Yêu cầu | Trạng thái | Bằng chứng và phần còn thiếu |
| --- | --- | --- | --- |
| 39 | Kiểm thử đơn vị | Có bằng chứng | Repo có script `test:unit` và chạy suite ứng dụng trong `verify`. [Package](../../package.json) |
| 40 | Kiểm thử tích hợp | Có bằng chứng | 69 bài qua trên các nhóm access, org integration, management, operator, gateway, readiness, admission, post-call, accessibility, showcase và site handler trong đợt rà soát. |
| 41 | Kiểm thử đầu cuối | Một phần | Có hành trình thử đủ điều phối, xác nhận và khôi phục receipt, cùng lượt Voice SDK riêng. Cần lượt đầu cuối tiếng Việt trên đúng link công khai và điện thoại thật nếu có. [Hành trình](../../tests/journey.test.mjs) · [Voice SDK](../evidence/voice/yardline-sdk-20261224.json) |
| 42 | Kiểm thử tải | Một phần | Từng chạy 191/191 hành trình mô phỏng, có đợt 100 phiên local với p95 từ 2,871 đến 4,230 giây. Cần đo tải riêng cho Yardline công khai và giới hạn provider thực tế. [Báo cáo tải](../evidence/performance/load.md) |
| 43 | Kiểm thử bảo mật | Một phần | Có kiểm thử phòng thủ cục bộ cho webhook, RBAC, readiness, stop và quyền ghi. Cần test lại các cấu hình phát hành mới và duyệt độc lập trước mở dữ liệu thật. [Duyệt bảo mật](../evidence/security/review.md) |
| 44 | Chính sách quyền riêng tư | Một phần | Showcase có Privacy Choices và trang Data handling. Bề mặt có thoại trực tiếp cần xác nhận thông báo tiếng Việt về mic, nhà cung cấp xử lý, lưu giữ và đầu mối yêu cầu dữ liệu. [Trang công khai](../../harness/showcase/pages.mjs) |
| 45 | Điều khoản dịch vụ | Chưa xác minh | Chưa thấy điều khoản dịch vụ công khai được duyệt cho bản tiếng Việt. Cần xác định điều khoản sử dụng trước khi mở cho khách hàng thật. |
| 46 | SEO cơ bản | Một phần | Showcase có title và description. Tiếng Việt là tùy chọn giọng nói trong giao diện tiếng Anh. Cần kiểm tra chính sách lập chỉ mục và URL canonical. [Trang công khai](../../harness/showcase/pages.mjs) |
| 47 | Cấu hình production | Một phần | Unit chạy với NODE_ENV production, root env riêng và user ít quyền. Cần đối chiếu đúng build, route, giới hạn, stop, log, TLS và readiness trên môi trường phát hành bản tiếng Việt. [Unit](aws/pourshift.service) · [Hạ tầng](infrastructure.md) |

## Phạm vi giao cho giám khảo

Mở [Yardline](https://100.30.88.177/), chọn Tiếng Việt trong trình phát, rồi chọn Use this voice. Trong Assistants, thẻ Voice cho chọn ngành, câu hỏi và phát câu trả lời mẫu. Lưu cấu hình chỉ áp dụng trong tab hiện tại. Không cấp tài khoản quản trị từ trang công khai. Cuộc gọi có phí qua Twilio vẫn theo menu hiện hành. Không suy ra chất lượng PSTN từ audio mẫu.

Studio nội bộ đang chạy có thể được mở trên Windows bằng `harness/manage/open.ps1`. Chỉ người có tệp quyền quản trị trên máy mới xin được mã dùng một lần. Mã có hiệu lực 30 giây. Phiên trình duyệt kết thúc sau 15 phút hoặc khi khóa Studio. Giao diện và ngôn ngữ thoại là hai tùy chọn độc lập. Khi đổi ngôn ngữ thoại phải kiểm tra cả lời chào và câu trả lời trong hồ sơ.

## Giọng vùng miền và giới hạn dữ liệu

[VNPT Smart Voice](https://vnptai.io/smartvoice/vi/feature/text-to-speech) mô tả giọng đọc theo vùng và từ điển phát âm. [Tài liệu FPT.AI](https://docs.fpt.ai/docs/vi/speech/documentation/speech-to-text/) nêu tính biến thiên của phát âm và phạm vi câu lệnh. Giọng tổng hợp và độ chính xác nhận dạng cần được đo riêng. Yardline áp dụng đối sánh cụm từ có giới hạn. Khi nhiều câu trả lời mâu thuẫn, hệ thống không tự chọn. Xem [kiểm thử](../../tests/vietnamese-regional-phrasing.test.mjs).

Bộ phát hiện giọng nói nhận ra 6/6 đoạn có nguồn Bắc và Nam. Không dùng kết quả này làm điểm chính xác nhận dạng. Whisper tiny cục bộ mắc 37/64 lỗi token với ba câu FLEURS sạch, 40/64 khi có tiếng bếp và 50/64 khi có tiếng nói xen. Chưa xác minh dữ liệu người thật Bình Định, Nam Định hoặc người phát âm lẫn L/N. Không đưa audio của người tham gia vào bản web.

## Cuộc gọi tiếng Việt trên web

Trên [trang chủ](https://100.30.88.177/) hoặc [Assistants](https://100.30.88.177/assistants), chọn **Talk in Vietnamese**, chọn ngành rồi bấm **Bật mic**. Dùng thông tin giả định. Mỗi lượt gửi tối đa 12 giây âm thanh G.711 đến cổng nhận dạng cùng nguồn. Cartesia Ink Preview chuyển tiếng Việt thành chữ. Nếu trình duyệt chỉ có bộ nhận dạng tích hợp, dịch vụ của trình duyệt có thể xử lý giọng nói. Khi từ chối quyền, vẫn có thể nhập câu hỏi.

Bản đầu tiên đối chiếu câu hỏi theo ngành và dùng giọng tổng hợp sẵn. Bản hội thoại bên dưới thay đổi luồng này. Chưa có đối thoại mở, kết nối nhân viên hay giao dịch từ luồng web này. Nút Ngắt lời dừng phát và mở lại mic. Sau khi phát xong, mic tự mở lại trong phiên tối đa ba phút. Đóng hộp thoại để kết thúc. Giới hạn máy chủ là bốn lượt nhận dạng đồng thời, 40 lượt mỗi phút, 600 lượt hoặc 5.000 đơn vị dự trù mỗi ngày và 120.000 đơn vị dự trù tổng cộng. Cổng lưu bộ đếm theo ngày, không lưu bản ghi hoặc nội dung hội thoại vào bảng này.

Kiểm thử AWS dùng Edge với mic giả lập phát câu tiếng Việt tổng hợp, hai lượt trên trang chủ và một lượt trên Assistants. Cả ba lượt nhận đúng câu hỏi về hạn trả hàng và phát đúng câu trả lời. Thời gian từ lúc gửi audio tới lúc nhận văn bản khoảng 1,8–2,75 giây, chưa gồm thời gian phát hiện hết câu và phát âm thanh. Kiểm tra đủ 51 câu trên 11 ngành bằng cách nhập văn bản. Chưa kiểm thử mic vật lý, Safari trên iPhone hoặc PSTN với người nói thật.

## Hội thoại OpenAI trên cùng đường dẫn

Máy chủ gửi danh sách từ khóa đã lọc của lượt hiện tại và tối đa ba câu hỏi trước, kèm chính sách mẫu theo ngành, đến [OpenAI Responses](https://developers.openai.com/api/reference/resources/responses/methods/create). Không cấp công cụ giao dịch. Cartesia tổng hợp giọng cho câu trả lời mới. Nếu lỗi nhà cung cấp, trang vẫn có thể dùng câu trả lời đã duyệt. Phần lọc từ khóa có thể loại bỏ chi tiết người gọi muốn nói. Không sử dụng thông tin cá nhân hoặc giao dịch thật.

Trên AWS, Edge nhận câu hỏi tổng hợp về thời hạn trả hàng qua mic giả lập và một câu tiếp theo nhập bằng bàn phím về mất hóa đơn. Cả hai phản hồi HTTP 200 có âm thanh mới và được trình duyệt phát. Lượt đầu mất 6,84 giây từ lúc gửi audio đến sự kiện cập nhật phát đầu tiên. Không phải phép đo từ tai người nghe và chưa đạt 500 ms. Cartesia Ink Preview chạy lại ba mẫu Bắc và ba mẫu Nam với 2 lỗi trên 14 token và 5 trên 25 token. Vẫn thiếu mẫu miền Trung có nguồn gốc và quyền sử dụng phù hợp.
