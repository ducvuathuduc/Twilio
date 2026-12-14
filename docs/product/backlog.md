# Backlog triển khai PourShift

**Cập nhật II.6** · PS-04a vẫn mở. [Kế hoạch 003](../exec-plans/active/003-use-case-completion/plan.md) bổ sung kiểm chứng model và âm thanh thật, console chỉ đọc và đóng gói triển khai. Tiếp theo PS-01 cần quyền dùng Relay và số Voice, PS-03 cần gọi vào cụ thể, PS-05 cần phê duyệt Lightsail. [Gate thực tế](../evidence/releases/phase-ii-6.md) có ưu tiên cao hơn trạng thái ban đầu bên dưới.

**Lát cắt giao hàng.** Một người gọi đã xác thực có thể dời giờ cho một đơn bê tông còn chờ trong fixture Mỹ. Cuộc gọi thực đi qua Twilio Conversation Relay, xử lý yêu cầu cuối lượt rồi đọc lại dự thảo. SQLite chỉ ghi đúng đề nghị đang có hiệu lực sau lần xác nhận đủ điều kiện. Người gọi có thể xác thực lại ở một cuộc gọi mới và truy vấn biên nhận đã lưu. [Yêu cầu sản phẩm](requirements.md), [Giao thức](../specs/transaction-protocol.md), [Lộ trình](roadmap.md)

**Trạng thái ngày 13/12/2026.** Có scaffold cục bộ và lần chạy đầu 108 replay ngữ nghĩa. Đã đối chiếu B+ và ablation trên bản cục bộ. Kiểm tra lại bản nộp, LLM live, PSTN, deploy và bằng chứng pilot còn mở. Giờ dưới đây là ước lượng phần việc còn lại của một founder với người thử hỗ trợ và không bao gồm thời gian chờ quyền tài khoản hoặc bên ngoài.

## Thứ tự phụ thuộc

```mermaid
flowchart LR
    T01["PS-01 · Quyền và chi phí"] --> T03["PS-03 · Twilio/PSTN"]
    T01 --> T04["PS-04 · Compiler live"]
    T01 --> T05["PS-05 · Deploy bền vững"]
    T02["PS-02 · Seed, CLI, smoke"] --> T04
    T02 --> T05
    T02 --> T06["PS-06 · Replay và oracle"]
    T02 --> T08["PS-08 · Đối chiếu ngành"]
    T03 --> T07["PS-07 · Xác nhận và bảo mật"]
    T04 --> T06
    T04 --> T07
    T05 --> T07
    T06 --> T09["PS-09 · Rehearsal và hồi quy"]
    T07 --> T09
    T09 --> T10["PS-10 · Video và hồ sơ"]
    T08 -. "bằng chứng cho impact" .-> T10
    T10 --> T11["PS-11 · Vận hành kỳ chấm"]
    T08 --> T12["PS-12 · Shadow và WTP sau cuộc thi"]
```

PS-03, PS-07, PS-09 và PS-10 là đường găng. Khả năng chạy local giúp đẩy tiếp PS-02 và PS-06 khi quyền cloud hoặc voice còn chờ. PS-08 không khóa việc quay demo, nhưng claim tác động trong hồ sơ phải theo mức bằng chứng đã có.

## Việc cần hoàn thành trước khi nộp

| Việc, owner và giờ | Phụ thuộc | Đầu ra | Nghiệm thu và cách kiểm tra |
|---|---|---|---|
| **PS-01 · Tư cách, quyền và ngân sách. Founder, 4–6h. 18/12.** | Không | Bảng nguồn gốc tài sản và quyền công bố, đại diện, tài khoản có quyền Twilio/OpenAI/hosting, người duyệt chi và trần ngân sách đến 17/02. | Founder ký quyết định về phạm vi công bố, quyền dùng, chi và người giữ account. Đối chiếu yêu cầu §4, trạng thái account/number, khả năng live API, lịch credit, cơ chế theo dõi chi. Mở khóa chi hoặc công khai sau khi có phê duyệt phù hợp. [Thể lệ](https://twilio.devpost.com/rules), [chi phí](economics.md) |
| **PS-02 · Local demo, seed và observer. Engineering, 3–4h. 25/12.** | Scaffold | Fixture West 10:00, East 11:00, khung mở 12:00/13:00/14:00 trên ngày dịch vụ cố định; Node 22, script demo và CLI inspect chỉ đọc. | Trên checkout sạch, dùng npm ci, npm test, npm run demo, npm run inspect. So phiên bản và biên nhận. Kiểm tra observer dùng đúng DB của demo và không ghi. README có cách seed lại giữa các phiên. |
| **PS-03 · Twilio Voice và sự kiện thật. Engineering, 8–10h. 25/12, nếu account sẵn sàng.** | PS-01 | Số US inbound, HTTPS webhook và WSS /relay/<nonce> có xác minh chữ ký, setup/turn/interrupt/DTMF, status callback đúng phạm vi. | Gọi từ mạng ngoài dev, nghe câu chào, nói chen, nhập DTMF và lưu trace redacted ở bốn điểm. Tại test fixture và endpoint của dự án, xác nhận request không hợp lệ bị từ chối và kết nối đúng vẫn chạy sau reverse proxy. Giữ riêng quan sát cuộc gọi thật và unit test. |
| **PS-04 · Compiler grammar và OpenAI. Engineering, 7–9h. 05/01.** | PS-01, PS-02 | Với prompt cuối lượt, dùng grammar cho lệnh rõ. Dùng GPT-5.4 mini strict structured output cho phần được chuyển qua model. Trả về đề nghị/thiếu dữ liệu; policy giữ quyền ghi. | npm test và fixture cho câu rõ, sửa ý, hai thực thể, đề nghị mơ hồ, ứng đáp ngoài schema, timeout, dữ liệu cũ. Kiểm tra request live được cấp quyền với mẫu câu đã chọn. Ghi latency theo scope thực đo và xử lý lỗi an toàn. |
| **PS-05 · Deploy demo và lưu trữ bền vững. Founder/Engineering, 6–8h. 05/01.** | PS-01, PS-02 | Một dịch vụ HTTPS + WSS, volume SQLite, cấu hình secret, healthcheck, phương án backup/restore và đường tắt ghép với PSTN. | Tuân theo [README](../../README.md). Chạy deploy đã duyệt, kiểm tra gọi được qua endpoint public sau restart, DB và biên nhận còn đúng, observer dùng volume thật, logs không lộ PIN hoặc token. Thử nguồn backup và đối chiếu receipt sau restore trong môi trường riêng. |
| **PS-06 · Replay benchmark và phản chứng. QA, 7–9h. 12/01.** | PS-02, PS-04 | Báo cáo VTE Transaction Replay Suite trên fixture khóa. Baseline proxy và B+ có cùng oracle, cùng điều kiện. Ablation tắt từng cơ chế độc lập và hiển thị biến thay đổi. | npm run bench với commit/hash fixture lưu kèm raw case, aggregate và tooling. Kiểm tra ít nhất một case mỗi nhóm nguy cơ và tái chạy ngoại lệ theo oracle. Nêu n, completion, ghi sai, ghi trùng, stale, recovery, false success. Gắn nhãn riêng PSTN/model/chi phí thật theo tình trạng đã đo. |
| **PS-07 · Giao dịch và an toàn end-to-end. Engineering + người thử QA, 5–7h. 12/01.** | PS-03, PS-04, PS-05 | Xác thực sáu chữ số qua keypad. Sau readback, mã mới bốn chữ số ràng buộc phiên bản. Hành vi đổi ý, thu hồi proposal cũ, treo hoặc ngắt trước/sau commit, retry và status mới. | Qua npm test, thử lặp sự kiện trong fixture, restart app và thêm hai đường kiểm tra PSTN. Cũ hoặc thiếu quyền không ghi, một lần xác nhận hợp lệ ghi East đúng một lần, West giữ phiên bản, ledger và biên nhận đồng bộ. Trace che định danh và secrets. Kiểm tra explicit fail/pending nếu không có bằng chứng commit. |
| **PS-08 · Đối chiếu ngành và người dùng. Founder/Discovery, 4–7h. 12/01.** | PS-02 và nguồn công khai | Bản đối chiếu workflow, assumptions, câu hỏi giá và 1–2 lượt diễn script với người hiểu dispatch nếu có thể sắp lịch và được phép liên hệ. | Lưu câu hỏi, lý do dùng thoại, việc sửa ý và điều kiện khung hợp lệ. Điền phần nào đã xác minh và phần còn thiếu. Không dùng một rehearsal hoặc phản hồi tích cực làm bằng chứng WTP. [Go-to-market](go-to-market.md) |
| **PS-09 · Rehearsal và regression trước khóa. QA + Founder, 4–6h. 18/01.** | PS-06, PS-07 | Hai người thử theo hướng dẫn judge từ thiết bị ngoài dev. Bản thu thử kịch bản West/East, mất cuộc gọi và tra cứu biên nhận. | Verify npm ci/test/demo/inspect/bench theo README. So log đã che với observer và fixture. Test đường gọi hoặc giải thích hao phí mạng. Thử mất cuộc gọi trước xác nhận và sau ghi, giữ nhãn dự kiến/quan sát. Đóng lỗi chấm hoặc kích hoạt contingency roadmap. |
| **PS-10 · Gói dự thi, phát hành và nộp. Founder, 7–11h. 24/01 23:00 ICT.** | PS-09; PS-08 cho luận điểm impact | Video YouTube Public 170 giây, repo public detect license, diagram, Devpost tiếng Anh, số thử, hướng dẫn test và artifact benchmark của đúng phiên bản. | Mở video và repo trong phiên đăng xuất; thử số và fixture bằng thông tin chính xác của giám khảo; xem các khung 0:00–0:15 và cuối song song với matrix. Ghi commit, digest và trạng thái nộp. Chỉ founder hoặc người được ủy quyền đăng/nộp. [Demo và submission](../hackathon/submission.md), [ma trận](../hackathon/judging-evidence.md) |

## Sau nộp

| Việc, owner | Phụ thuộc | Đầu ra | Nghiệm thu và kiểm tra |
|---|---|---|---|
| **PS-11 · Vận hành kỳ chấm. Founder/Operations.** | PS-10 | Test access từ lúc nộp tới 17/02 08:00 ICT, cảnh báo tài nguyên, hướng dẫn xử lý sự cố số, WSS, volume và fixture. | Smoke định kỳ theo [README](../../README.md) với observer. Kiểm tra khả năng lấy biên nhận qua phiên mới. Nếu phát hiện sự cố, phục hồi đúng bản nộp và ghi sự cố. Xử lý sửa hồ sơ sau hạn theo §5. [Thể lệ §4–5](https://twilio.devpost.com/rules) |
| **PS-12 · Shadow pilot và WTP. Founder/Growth, QA khi có đối tác.** | PS-08; có sự đồng ý của bên tham gia, dữ liệu được phép, ngân sách | Shadow ở một desk, log so với dispatcher và phạm vi đề nghị trả phí. Pilot có người duyệt chỉ khi qua gate được mô tả trong kế hoạch GTM. | Đối chiếu các đề nghị đúng đơn/khung/quyền và thời gian xử lý. Ghi điều kiện pilot, chủ ngân sách và bằng chứng trả phí. Quyền ghi nguồn chỉ xem xét khi có adapter đã đối chiếu, thỏa thuận và owner bên producer. [Go-to-market](go-to-market.md) |

## Definition of Done

1. Owner liên kết điều kiện nghiệm thu với code hoặc tài liệu để reviewer kiểm được. Chốt node/runtime, commit, fixture hash và môi trường với mọi số liệu.
2. Với thay đổi engine, làm rõ invariant trong [giao thức](../specs/transaction-protocol.md) và [playbook](../../AGENTS.md). npm test pass, failure/retry đi qua entrypoint đúng, dữ liệu demo cũ hoặc phiên trước được xử lý theo spec.
3. Replay phát sinh đúng một trạng thái quan sát được cho mỗi lần ghi đã xác nhận. Dữ liệu nhật ký đủ để đối chiếu nhưng đã che PIN, secrets và dữ liệu người gọi. Lỗi bảo mật và sai trạng thái có reproducer phòng thủ trong fixture của dự án.
4. Phân loại đúng bằng chứng local, replay ngữ nghĩa, cuộc gọi PSTN, LLM live và pilot. Một task live chỉ đóng sau khi có quan sát live. Mục không thực hiện ghi trạng thái cùng lý do và điều kiện mở.
5. Bàn giao [README](../../README.md) như điểm vào cài đặt, seed, mount volume, test, inspect và deploy; [AGENTS.md](../../AGENTS.md) như playbook engine. Kèm test instructions, đường dẫn kết quả, kế hoạch xem số dư và phương án khôi phục theo đúng release.
