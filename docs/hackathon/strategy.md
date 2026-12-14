# Chiến lược dự thi Twilio Voice AI Hackathon

Đối chiếu ngày 13/12/2026 theo giờ Việt Nam. Mục tiêu là giải nhất Track 1 — The Voice AI Agent. Demo PourShift đề xuất chuyển lịch một đơn bê tông đang chờ qua cuộc gọi thật. Người gọi sửa yêu cầu khi agent đang đọc lại, xác nhận phiên bản mới nhất, rồi ngắt cuộc gọi trước khi nghe kết quả. Sau khi gọi lại và xác thực, người dùng có thể kiểm tra biên nhận. Giám khảo xem trạng thái nghiệp vụ trước và sau. Barge-in, quyết định theo luật và biên nhận đã xuất hiện trong mô tả của một bài dự thi cùng kỳ. [Official Rules](https://twilio.devpost.com/rules), [ClearWire](https://devpost.com/software/clearwire)

## Đối chiếu Phase II

Ngày 14/12/2026, đối chiếu lại Overview, Official Rules, Resources và bài hướng dẫn Voice AI. Các yêu cầu về công nghệ, thời hạn, tiếng Anh, video và quyền thử bên dưới vẫn có căn cứ. Vòng 2 cân bằng năm tiêu chí. Chức danh công khai giúp định hướng loại bằng chứng cần chuẩn bị, còn cách từng giám khảo đánh giá chưa công bố. [Overview](https://twilio.devpost.com/), [Rules](https://twilio.devpost.com/rules), [Resources](https://twilio.devpost.com/resources), [Twilio Voice AI](https://www.twilio.com/en-us/blog/developers/tutorials/building-blocks/getting-started-voice-ai)

- **Nathaniel Okenwa, Rishab Kumar, Lenore Files và Paul Kamp** có tên trong bài hướng dẫn chọn Voice AI stack của Twilio. Bài này phân biệt cascaded text với speech-to-speech và giải thích mức Twilio quản lý media. Tạo sơ đồ cho thấy Conversation Relay xử lý media/lượt nói, ứng dụng sở hữu intent và ledger. [Hướng dẫn ngày 01/12/2026](https://www.twilio.com/en-us/blog/developers/tutorials/building-blocks/getting-started-voice-ai)
- **Lenore Files** được ghi tên trong bài Blueprint Twilio/AWS về xác thực người gọi, độ trễ và guardrails. **Paul Kamp** có tên trong tutorial streaming và barge-in. Cho người xem thấy lần phát readback, lần ngắt, giới hạn xác thực và phần kết quả chứng minh được từ DB. [Twilio/AWS blueprint](https://www.twilio.com/en-us/blog/developers/tutorials/integrations/blueprint-voice-ai-agent-guardrails-twilio-aws), [Tutorial streaming](https://www.twilio.com/en-us/blog/anthropic-conversationrelay-token-streaming-interruptions-javascript)
- **Anni Chen** công khai hướng dẫn kiến trúc đa ngôn ngữ, **Kaelyn Chresfield** hướng dẫn Conversation Relay. Dùng tiếng Anh làm luồng chính và chỉ thêm ví dụ locale khi đã test cho tác vụ dời lịch, gồm cả nhận diện thời gian, sửa ý và xác nhận. [Twilio webinar](https://webinars.twilio.com/twilio/emea-level-up-multi-lingual-voice-ai), [Twilio Level Up](https://developers.twilio.com/Twilio-Developers/Level-Up-Unboxing-Smarter-AI-Assistants)

Trong Phase I, local loopback và SQLite đã có trace. B+ và VTE đạt cùng 108/108 replay ngữ nghĩa. Kết quả này không dùng để tuyên bố ưu thế trên voice thực hoặc tính mới toàn thị trường. Phần cạnh tranh tập trung vào giao thức kiểm tra được. PSTN, chất lượng nghe, model live và hosting vẫn **NOT RUN** tại điểm xuất phát; trạng thái phải được xác minh theo bản phát hành trước khi đưa vào video. [Khoảng trống cạnh tranh](../research/competitive-gaps.md), [Kết quả replay](../../benchmarks/RESULTS.md), [README](../../README.md)

## Thể lệ đã xác minh

| Hạng mục | Quy định và quyết định triển khai |
|---|---|
| Cuộc thi và giải | Online, Twilio tài trợ, Devpost quản lý. Tổng 30.000 USD. Mỗi track có giải nhất 7.500 USD và giải nhì 3.000 USD. Sáu giải Honorable Mention, mỗi giải 1.500 USD. Mỗi dự án tối đa một giải. [Tổng quan](https://twilio.devpost.com/), [Thể lệ §8](https://twilio.devpost.com/rules) |
| Điều kiện người dự thi | Cá nhân đủ tuổi thành niên nơi cư trú, nhóm gồm thành viên đủ điều kiện, hoặc pháp nhân đã hình thành khi dự thi. Nhóm/pháp nhân chỉ định đại diện đủ điều kiện. Việt Nam vắng mặt trong danh sách ví dụ bị loại, song danh sách mở và còn tùy luật áp dụng, tình trạng từng người và xung đột lợi ích. Kiểm tra riêng từng thành viên và tổ chức. [Thể lệ §3–4](https://twilio.devpost.com/rules) |
| Voice thật | Agent tương tác real-time qua số điện thoại Twilio, kết nối AI orchestrator. Bốn đường hợp lệ là Conversation Relay, Agent Connect, Media Streams và Elastic SIP Trunking. Conversation Relay phù hợp với MVP cần quan sát text, turn và barge-in. [Thể lệ §4](https://twilio.devpost.com/rules), [Resources](https://twilio.devpost.com/resources) |
| Repo và mô tả | GitHub/GitLab/Bitbucket công khai, đủ source, asset và cách chạy. Có file giấy phép nguồn mở, được nhận diện và hiện ở đầu trang/About. Mô tả tính năng, đối tượng và cách dùng Twilio. Diagram kiến trúc là tùy chọn. [Thể lệ §4](https://twilio.devpost.com/rules), [Tổng quan](https://twilio.devpost.com/) |
| Video | Public trên YouTube, mục tiêu 2:45–2:55 để đáp ứng mốc dưới ba phút. Có footage dự án chạy trên thiết bị dự kiến. Cần quyền dùng các nhãn hiệu/tác phẩm bên thứ ba xuất hiện trong video. Tổng quan khuyên mở bằng cuộc gọi đang hoạt động trong 10–15 giây. [Thể lệ §4](https://twilio.devpost.com/rules), [Tổng quan](https://twilio.devpost.com/) |
| Kiểm thử | Giám khảo, nhà tổ chức và nhà tài trợ có quyền tự kiểm thử miễn phí và không hạn chế tới hết kỳ chấm. Họ có thể chấm bằng mô tả, ảnh và video. Functionality và Testing cho phép outbound trigger; danh sách Submission Requirements đồng thời yêu cầu số điện thoại đã dùng. Nộp số Twilio có thể gọi trực tiếp, kèm trigger nếu có. Cung cấp thông tin đăng nhập demo nếu website riêng tư. [Thể lệ §4](https://twilio.devpost.com/rules) |
| Ngôn ngữ và ổn định | Toàn bộ tài liệu dự thi bằng tiếng Anh hoặc kèm bản tiếng Anh. Sản phẩm phải vận hành nhất quán như hồ sơ mô tả. Chốt phiên bản dự thi trước deadline. §5 hạn chế sửa hồ sơ sau cutoff và nêu ngoại lệ hẹp theo phép của ban tổ chức. [Thể lệ §4–5](https://twilio.devpost.com/rules) |
| Quyền sở hữu và công khai | Phần sáng tạo của bài thi phải do entrant sở hữu và tôn trọng quyền bên thứ ba. §7 giữ quyền sở hữu cho tác giả, đồng thời cấp quyền sử dụng để chấm và giấy phép quảng bá/giáo dục/marketing rộng cho Twilio. Chọn nội dung có thể công bố và dùng dữ liệu nghiệp vụ tổng hợp. [Thể lệ §4, §7](https://twilio.devpost.com/rules) |

### Mốc theo giờ Việt Nam

PST (UTC−8) và ICT (UTC+7) chênh 15 giờ. §11.4 ưu tiên Official Rules khi tài liệu có điểm khác nhau. [Thể lệ §1, §4, §11](https://twilio.devpost.com/rules), [Lịch Devpost](https://twilio.devpost.com/details/dates)

| Mốc | PST | ICT |
|---|---|---|
| Mở đăng ký và nộp | 01/12/2026 09:00 | **02/12/2026 00:00** |
| Hạn yêu cầu promo credit 25 USD | 22/01/2027 12:00 | **23/01/2027 03:00** |
| Hạn nộp và kích hoạt promo code | 25/01/2027 17:00 | **26/01/2027 08:00** |
| Mở chấm, theo thể lệ | 04/02/2027 09:00 | **05/02/2027 00:00** |
| Hết chấm | 16/02/2027 17:00 | **17/02/2027 08:00** |
| Công bố | 19/02/2027 14:00 | **20/02/2027 05:00** |

Trang Schedule ghi giờ mở chấm muộn hơn một giờ. Vận hành theo mốc sớm hơn và giữ demo từ lúc nộp tới hết kỳ chấm. Promo code có giới hạn, xét theo thứ tự, dự kiến xử lý ba ngày làm việc và ngừng cấp từ 23/12 đến 04/01. Tài khoản đã có vẫn có thể đủ điều kiện nhận credit nếu đang hoạt động và có trạng thái tốt, theo cập nhật §4 ngày 07/12. Trial chưa mở Conversation Relay/Agent Connect theo Resources. Dự phòng ngân sách riêng cho kỳ chấm. [Thể lệ §4](https://twilio.devpost.com/rules), [Lịch](https://twilio.devpost.com/details/dates), [Resources](https://twilio.devpost.com/resources)

### Quyết định về GatherGO, REWA và PourShift

**VERIFIED FACT.** Dự án có trước có thể dự thi nếu entrant sửa đổi đáng kể từ lúc mở và giải thích thay đổi. Thể lệ không quy định ngưỡng dòng code hay tỷ lệ. OSS được dùng theo giấy phép nếu bài thi có phần xây dựng và mở rộng chức năng. Tích hợp, dữ liệu và asset bên thứ ba cần quyền sử dụng. Dự án nhận hỗ trợ tài chính hoặc ưu đãi từ Sponsor/Administrator hay phát sinh từ dự án như vậy có thể vướng điều khoản §4, chẳng hạn tài trợ phát triển, hợp đồng hoặc giấy phép thương mại. Promo code hackathon được chính §4 dành cho bài thi. [Official Rules §4](https://twilio.devpost.com/rules)

**Quyết định giảm rủi ro.** Dùng repo dự thi riêng với phần triển khai VTE mới, tận dụng hiểu biết workflow có sẵn. Với từng đoạn mã, schema, dữ liệu, asset hoặc connector muốn mang sang, lưu nguồn và phiên bản, bên sở hữu, giấy phép, quyền công bố, thay đổi sau mốc mở và tiền sử tài trợ liên quan. Nếu chọn một dự án cũ làm nền, gắn mốc phiên bản trước kỳ thi và liệt kê tập tính năng mới có thể tái hiện qua repo và demo. Tính đủ điều kiện của từng tài sản chưa được xác minh. Yêu cầu xác nhận bằng văn bản theo §11.6 nếu còn cách hiểu quan trọng về nguồn gốc hoặc mức sửa đổi. [Official Rules §4, §11.6](https://twilio.devpost.com/rules)

## Cách ban tổ chức chấm

**VERIFIED FACT.** Vòng 1 xét pass/fail theo độ phù hợp chủ đề và mức sử dụng API/SDK bắt buộc. Vòng 2 cân bằng năm tiêu chí. Hòa điểm xét Technological Implementation trước, rồi Design, Potential Impact, Innovation/Idea, Presentation và biểu quyết nếu vẫn hòa. Sponsor/Devpost có quyền chọn cách sàng lọc, kể cả hội đồng, peer review và phân tích AI. Thành phần và các vòng có thể thay đổi. [Thể lệ §6](https://twilio.devpost.com/rules), [Ma trận bằng chứng](judging-evidence.md)

Trang chính liệt kê 12 giám khảo theo chức danh dưới đây. Dùng thông tin nghề nghiệp để giúp người đọc tìm bằng chứng kỹ thuật và kết quả cho người dùng. Phân công review chưa công bố. [Danh sách giám khảo](https://twilio.devpost.com/), [Thể lệ §6](https://twilio.devpost.com/rules)

| Chuyên môn công khai | Giám khảo | Đường dẫn đến bằng chứng trong bài thi |
|---|---|---|
| Developer Evangelism | Anni Chen, Rishab Kumar, Anthony Dellavecchia, Kaelyn Chresfield, Nathaniel Okenwa | Số điện thoại chạy thực, README chạy lại được, liên kết tới adapter và kiểm thử. Twilio công khai các buổi hướng dẫn Conversation Relay của Chen và Chresfield. [Chen](https://webinars.twilio.com/twilio/emea-level-up-multi-lingual-voice-ai), [Chresfield](https://developers.twilio.com/Twilio-Developers/Level-Up-Unboxing-Smarter-AI-Assistants) |
| Voice Product, Field CTO và Emerging Technologies | Michael Carpenter, Andy O’Dower, Rikki Singh | Vai trò hai lớp thoại và giao dịch, hành vi real-time, trace phục hồi, kết quả ghi dữ liệu và độ trễ. |
| Technical Editorial | Paul Kamp | Video theo dõi được từ lời người gọi tới kết quả. Thuật ngữ nhất quán, có liên kết artifact. Bài viết kỹ thuật của Twilio về streaming và xử lý ngắt lời ghi nhận vai trò của Kamp. [Twilio Developer Blog](https://www.twilio.com/en-us/blog/anthropic-conversationrelay-token-streaming-interruptions-javascript) |
| Product Marketing, Revenue and Growth | Lenore Files, Philip Borden, Vanessa Thompson | Một người dùng cụ thể, việc họ đang làm, lý do dùng điện thoại và một kết quả kiểm chứng được. |

## Tín hiệu về sản phẩm Twilio

**VERIFIED FACT.** Twilio cung cấp nhiều đường tích hợp model. Conversation Relay xử lý STT/TTS, lượt nói và ngắt lời qua WebSocket text. Agent Connect kết nối logic agent với các kênh Twilio. Media Streams cho audio hai chiều thô, còn Elastic SIP Trunking cho kết nối SIP. Hướng dẫn hackathon gợi ý thao tác qua tool, phản hồi nhanh và xử lý lúc người gọi đổi ý. [Resources](https://twilio.devpost.com/resources), [Twilio ngày 01/12/2026](https://www.twilio.com/en-us/blog/developers/tutorials/building-blocks/getting-started-voice-ai), [Agent Connect](https://www.twilio.com/docs/conversations/agent-connect)

**RESEARCH HYPOTHESIS.** Twilio chuyển tín hiệu lượt nói và ngắt lời thành dữ liệu quan sát được ở ứng dụng. VTE có thể dùng tín hiệu đó để hủy bản nháp cũ, xác nhận đúng phiên bản và chứng minh thao tác kết thúc đúng. Kịch bản cho giám khảo tự gây ra một lỗi hội thoại, rồi xem kết quả trong kho nghiệp vụ. So sánh với baseline trên cùng bộ tình huống giúp kiểm tra lợi ích. [Resources](https://twilio.devpost.com/resources), [Conversation Relay WebSocket](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages)

**ENGINEERING ASSUMPTION.** Ưu tiên Conversation Relay, một số Twilio thật và một workflow nghiệp vụ. Các sự kiện prompt cuối lượt và interrupt tạo điểm móc. Trường utteranceUntilInterrupt là phần lời đã phát trước lúc bị ngắt. Twilio có thể thử nối lại WebSocket của một cuộc gọi trong một số trường hợp. Tiếp tục sau cuộc gọi PSTN mới cần trạng thái bền vững và xác thực tại VTE. Xác minh chữ ký Twilio ở webhook và WebSocket theo tài liệu. Đo độ trễ lời đáp riêng với độ trễ commit. [WebSocket messages](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages), [Best practices](https://www.twilio.com/docs/voice/conversationrelay/best-practices), [Twilio request security](https://www.twilio.com/docs/usage/security)

## Giải trước và tín hiệu đối thủ

| Trường hợp | Điều có thể áp dụng | Giới hạn |
|---|---|---|
| **GibberLink**, giải toàn cầu ElevenLabs Worldwide Hackathon 2025. Hai voice agent nhận ra đối phương là AI và đổi giao thức âm thanh ngay trong cuộc gọi. | Một khoảnh khắc âm thanh truyền đạt điểm mới. Với VTE, cho người nghe nghe lời đổi ý cắt ngang câu xác nhận rồi chứng kiến hệ thống chấp nhận đúng phiên bản. | Ban tổ chức, đối tượng và rubric khác. Độ lan truyền không dự báo điểm Twilio. [ElevenLabs, 28/02/2025](https://elevenlabs.io/blog/announcing-the-winners-of-the-elevenlabs-worldwide-hackathon) |
| **Hugo Tour Guide**, giải nhất online cùng kỳ, dùng hội thoại với ngữ cảnh vị trí và hành trình. **Pep**, giải nhì online, cho phản hồi giọng nói và thị giác thời gian thực trong vật lý trị liệu. | Đặt voice vào việc người dùng đang làm và cho thấy hành động có ngữ cảnh. | Bài tổng kết xác nhận giải và mô tả sản phẩm được công bố. [ElevenLabs, 28/02/2025](https://elevenlabs.io/blog/announcing-the-winners-of-the-elevenlabs-worldwide-hackathon) |
| **Twilio AI Startup Searchlight 2025** vinh danh Cekura về thử nghiệm cuộc gọi, Cartesia về hạ tầng voice và Loman AI về workflow nhà hàng. | Chất lượng voice, kiểm thử và hành động theo ngành hiện diện trong hệ sinh thái Twilio. Trình bày VTE bằng tính đúng của một workflow cụ thể. | Giải startup có đối tượng và cách chọn khác hackathon. [Twilio, 18/11/2025](https://www.twilio.com/en-us/press/releases/3rd-annual-startup-awards) |
| **ClearWire**, hồ sơ cùng kỳ, mô tả quy tắc xác minh thanh toán riêng với LLM, Conversation Relay/PSTN, barge-in, DTMF và biên nhận SHA-256. **Berry-Mappemonde Voice AI** công bố định hướng về ngắt lời, tiếp tục phiên và ghi nhớ người gọi. | Đối chiếu đúng chức năng: xác nhận bị vô hiệu theo phiên bản, phục hồi qua cuộc gọi mới và truy vết đúng một ghi nhận khi retry. | Tự công bố, chưa kiểm thử độc lập. Gallery chính thức chưa mở và chưa công bố dự án thắng. [ClearWire](https://devpost.com/software/clearwire), [Berry-Mappemonde](https://devpost.com/software/berry-mappemonde-voice-ai), [Gallery](https://twilio.devpost.com/project-gallery) |

**RESEARCH HYPOTHESIS.** Booking/support, receptionist, dispatcher đơn giản và NPC kể chuyện dễ xuất hiện vì là ví dụ hoặc lối mở trong Starter hoặc Resources. Agent có xác thực và biên nhận cũng đã có hồ sơ tự công bố. Chưa có gallery đầy đủ để định lượng tỷ lệ theo loại. [Resources](https://twilio.devpost.com/resources), [Gallery](https://twilio.devpost.com/project-gallery), [ClearWire](https://devpost.com/software/clearwire)

## Bằng chứng để chốt bản dự thi

1. Video cho thấy cuộc gọi thật ngay 15 giây đầu. Khi agent đọc lại các thay đổi, người gọi cắt lời để rút một mục.
2. Người gọi xác nhận phiên bản vừa đọc lại, rồi mất kết nối trước khi nghe kết quả. Sau khi gọi lại và xác thực, họ truy vấn kết quả đã lưu. Test riêng việc ngắt trước khi xác nhận đủ điều kiện ghi.
3. Giám khảo thấy trạng thái chỉ thay đổi một lần, với biên nhận và trace đối chiếu. Demo ghi dữ liệu tổng hợp vào kho nghiệp vụ thật của môi trường dự thi.
4. Hướng dẫn tự thử dùng số Twilio, dữ liệu demo được cô lập, liên kết repo tới điều kiện commit và kiểm thử có thể chạy lại. Video tự giải thích kết quả kể cả khi người xem không gọi.
5. Xác nhận đường thoại từ ngoài môi trường dev, nguồn gốc tài sản, phiên bản dự thi và ngân sách giữ demo hoạt động hết kỳ chấm. [Thể lệ §4–5](https://twilio.devpost.com/rules)

Xem [sổ bằng chứng cuộc thi](../references/sources/competition.md) để truy nguồn, ngày, giới hạn và mức tin cậy.
