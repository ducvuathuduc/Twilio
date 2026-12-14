# Kiểm tải và khả năng phục hồi PourShift

**Tái kiểm tích hợp cuối.** [Lần chạy riêng sau khi đóng băng code](../../../benchmarks/load/results-final.json) cũng đạt 191/191. Với 100 phiên, p95 hành trình 2,871 giây, p95 đề xuất 1,517 giây, event-loop max 1,592 giây, RSS đỉnh lấy mẫu 80,98 MiB. Giữ cả lượt 4,230 giây bên dưới. Tải nền máy và chu kỳ I/O khác nhau, không quy chênh lệch cho một thay đổi tối ưu cụ thể.

14/12/2026 ICT. **MEASURED RESULT, Track F.** 191/191 hành trình mô phỏng hoàn thành với ledger đúng trong sáu đợt từ 1 đến 100 phiên ở lượt V2. Ở 100 phiên, p95 hành trình đạt 4,23 giây và độ trễ event loop cực đại đạt 2,66 giây. Gateway chỉ dành 12 lease cho demo. Kết quả đủ cho regression offline và xác định nút cổ chai cần đo tiếp. [Runner](../../../benchmarks/load/run.mjs) · [Quyết định hạ tầng](../../operations/infrastructure.md)

## Phương pháp

- Một tiến trình Node v22.23.5, Windows x64, 20 logical CPU sẵn cho tiến trình. Sáu burst chạy tuần tự, mỗi burst khởi chạy đồng thời N hàm phiên. Từng khách mô phỏng có một file SQLite mới với site West/East và cùng fixture. Thao tác SQLite dùng `DatabaseSync` của runtime thật. Độ đồng thời đo được gồm các bước bất đồng bộ cùng tồn tại và queue trên một event loop.
- Mỗi hành trình chạy `Relay`, `Engine` và `reason` theo đường V2. Các lượt trước chuyển routing dùng `compile`. Chỉ thay transport Responses bằng stub với thời gian chờ cấu hình 15 ms. Phát lời sửa East sau khi ngắt West, nhập thử mã stale, nghe toàn bộ readback mô phỏng, xác nhận East và phát lại mã đã dùng. Bỏ giao thông báo thành công cho caller, đóng phiên và tra receipt theo ref sau PIN trong phiên mới. Kết quả được đọc từ DB handle chỉ đọc riêng, yêu cầu East 13h/v2, West 10h/v1 và đúng một receipt. Hai request model stub/phiên. File được giải phóng cuối mỗi burst.
- Độ trễ proposal gồm đợi stub và thực thi luồng tới readback. Approve gồm DTMF và commit. Redial gồm mở engine, PIN và đọc đúng ref. Journey bắt đầu riêng theo thời điểm từng hàm được lập lịch và kết thúc sau khi oracle đối chiếu. Wall time tính toàn burst, gồm startup hàng loạt. Quantile dùng nearest rank. Dòng N thấp suy biến p95/p99 về max vì ít mẫu.
- CPU từ `process.cpuUsage` theo user/system, phần trăm chuẩn hóa theo một logical core. RSS ghi lúc bắt đầu/cuối và lấy mẫu mỗi 10 ms khi loop cho phép. Event-loop delay lấy mẫu 10 ms theo histogram, chủ động cho timer cuối có thời gian chạy sau burst. P95/peak delay từ 3–4 mẫu mỗi burst chỉ là tín hiệu định hướng. ELU là phần thời gian event loop hoạt động, gồm I/O đồng bộ chặn vòng lặp. [Node perf hooks](https://nodejs.org/docs/latest-v22.x/api/perf_hooks.html) · [Node process](https://nodejs.org/docs/latest-v22.x/api/process.html)

## Đo bằng đường hợp nhất V2

Lượt `2026-12-13T17:33:39.492Z`, SHA-256 `032c96adf0592ca179931f54cb547861e15d607537d1c0cbfcd76c40701be0bb`. Mỗi mức có 0 hành trình lỗi. P95 và max tính bằng ms. [Kết quả V2 đầy đủ](../../../benchmarks/load/results-v2-local.json)

| N | Hoàn thành | Journey p95 | Proposal p95 | Approve / redial p95 | CPU một core | RSS đỉnh mẫu MiB | ELU | Delay p95 / max (n) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 174 | 65 | 16,2 / 5,2 | 53,7% | 56,00 | 0,730 | 52 / 52 (4) |
| 5 | 5 | 273 | 133 | 14,3 / 7,0 | 59,6% | 56,96 | 0,967 | 152 / 152 (4) |
| 10 | 10 | 480 | 233 | 12,2 / 6,1 | 75,7% | 58,00 | 0,979 | 267 / 267 (4) |
| 25 | 25 | 1.064 | 580 | 11,9 / 5,9 | 73,5% | 62,45 | 0,978 | 605 / 605 (4) |
| 50 | 50 | 2.166 | 1.241 | 13,1 / 7,0 | 71,9% | 67,54 | 0,994 | 1.325 / 1.325 (3) |
| 100 | 100 | 4.230 | 2.607 | 12,9 / 7,5 | 74,8% | 78,67 | 1,000 | 2.657 / 2.657 (5) |

Lượt V2 chạy cùng thời điểm kiểm gateway và restore trên cùng máy. Không quy chênh lệch thời gian so với các lượt trước cho `reason`. Muốn so sánh causal cần thử hai đường hoặc tách profile như một thí nghiệm đối chứng.

## Kết quả trước khi hợp nhất reason

Lượt ghi `2026-12-13T17:25:09.215Z`, SHA-256 gộp runner, compiler, engine và relay `4a26f8f1ff4faff71e73849b9eeea9255292ac182ca5536ca14b0ed7e28b8037`. Tất cả thời gian dưới đây là ms. [Kết quả JSON gốc](../../../benchmarks/load/results-local.json)

| N | Hoàn thành / lỗi | Journey p50 / p95 / p99 | Proposal p50 / p95 / p99 | Approve p95 | Redial p95 | Wall burst | CPU user + system | CPU một core | RSS đầu → đỉnh mẫu MiB | ELU | Delay p95 / max (n) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1 / 0 | 102 / 102 / 102 | 30 / 31 / 31 | 10,0 | 4,4 | 102 | 15 + 16 | 30,3% | 54,04 → 54,69 | 0,594 | 28 / 28 (4) |
| 5 | 5 / 0 | 160 / 171 / 171 | 40 / 69 / 69 | 6,0 | 3,8 | 233 | 94 + 47 | 60,5% | 54,99 → 56,10 | 0,919 | 80 / 80 (4) |
| 10 | 10 / 0 | 271 / 294 / 294 | 68 / 130 / 139 | 6,7 | 3,7 | 425 | 141 + 125 | 62,6% | 56,06 → 57,43 | 0,956 | 148 / 148 (3) |
| 25 | 25 / 0 | 669 / 693 / 694 | 158 / 399 / 418 | 7,7 | 4,0 | 1.104 | 203 + 437 | 58,0% | 56,37 → 60,91 | 0,985 | 427 / 427 (3) |
| 50 | 50 / 0 | 1.332 / 1.381 / 1.391 | 288 / 811 / 855 | 8,2 | 5,1 | 2.258 | 359 + 969 | 58,8% | 58,41 → 66,79 | 0,990 | 884 / 884 (3) |
| 100 | 100 / 0 | 2.629 / 2.920 / 2.950 | 657 / 1.447 / 1.519 | 8,1 | 4,0 | 4.480 | 734 + 2.078 | 62,8% | 60,91 → 78,54 | 0,994 | 1.533 / 1.533 (4) |

191 lần đóng phiên chủ động và 191 lần tra cứu lại theo script trong mỗi lượt. Đây là failure injection, không dùng để ước lượng tỷ lệ network drop. Có 0 phiên thất bại theo oracle, 0 lần replica/model thật. Audio queue depth, STT/TTFA, backpressure lúc phát âm thanh, mạng/TLS/WSS thực qua internet, hosting và concurrency PSTN **NOT RUN**. Hành trình bỏ thời gian TTS, thời gian người dùng nghe và nhập phím, chia đều các phiên trên ledger riêng để tránh tranh chấp chung. `BEGIN IMMEDIATE`, startup seeding/DDL và read/write đồng bộ đáng profile thêm, chưa đo tỉ trọng riêng. Các lượt cục bộ không định lượng memory leak hoặc p99 dài hạn. Hai lượt lặp đạt lại 191/191. Tại 100 phiên, lượt `17:30:17Z` ghi p95 journey 4,08 giây và event-loop max 2,37 giây, lượt `17:31:03Z` ghi lần lượt 4,15 và 2,24 giây. Lượt cuối gộp thêm hash adapter SQLite và hợp đồng vào fingerprint. [Kết quả retest JSON](../../../benchmarks/load/results-retest-local.json)

## Kiểm gateway và phạm vi vận hành

`node benchmarks/load/gateway.mjs` gửi webhook Twilio-format có chữ ký tự tạo đến `127.0.0.1` dùng SID và token giả, mỗi burst trên startup riêng, không mở client qua mạng ngoài. Đây là đo admission HTTP, khác với load Relay ở phần trên và khác với test signed WSS trong `tests/gateway.test.mjs`. Mức 1/5/10 nhận toàn bộ. Mức 25/50/100 nhận 12 và từ chối 13/38/88 HTTP 429 có chủ đích. Không coi 429 là lỗi SQLite. Không đo hết hạn 240 giây, 429 của số điện thoại thật hoặc hành vi Twilio khi gọi trở lại. [Runner admission](../../../benchmarks/load/gateway.mjs) · [Test gateway](../../../tests/gateway.test.mjs)

**Quyết định capacity.** Giữ cap demo. Để tăng tải, đo lại bằng tiến trình chạy riêng trên host đích với burst đủ dài, một fixture shared-desk và một fixture theo mức cách ly đã chọn, phân biệt 429 kỳ vọng và lỗi bất thường. Các mốc mục tiêu về voice chỉ xét khi đo được từ audio cuối lượt đến audio đầu phản hồi và khi có hàng đợi audio/stream quan sát được. Tại 100 burst cục bộ, ưu tiên giảm công việc SQLite đồng bộ trên đường vào và đánh giá tác động của nó trước khi cân nhắc ngôn ngữ, framework hoặc nhiều replica.

```powershell
node benchmarks/load/run.mjs
node benchmarks/load/gateway.mjs
node benchmarks/load/restore.mjs
node --test tests/gateway.test.mjs tests/readiness.test.mjs
```

Mỗi lệnh tự tạo đường dẫn tạm hoặc bind cổng ephemeral. Không dùng cấu hình nhà cung cấp. Assertion của runner khiến exit khác 0 nếu fixture, khôi phục hoặc kết quả admission sai. Bản chạy cá nhân cần lưu JSON stdout và runtime fingerprint với kết quả. Lệnh `restore.mjs` kiểm snapshot nhất quán và receipt cũ, xem chi tiết ở [đặc tả hạ tầng](../../operations/infrastructure.md).
