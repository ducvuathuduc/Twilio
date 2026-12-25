# Voice agent doanh nghiệp · đối chiếu nguồn cho Yardline

**24/12/2026 ICT.** Phạm vi là cuộc gọi Twilio đến bàn điều phối bê tông, quản lý tác tử và số điện thoại, kết nối hệ thống điều phối, chuyển người thật và kiểm thử đầu cuối.

## Quyết định triển khai

| Ưu tiên | Việc cần xây | Tiêu chí xác minh |
|---|---|---|
| P0 · Một cuộc gọi hoàn chỉnh | Giữ đường thoại Twilio Media Streams hai chiều của Yardline. Gắn route tới cấu hình bàn điều phối đã kích hoạt. Phát lại dữ liệu xác nhận rồi mới nhận DTMF. | Gọi số Twilio bằng điện thoại nằm ngoài tài khoản staging. Nói chen trong lúc agent đang đọc lại. Giữ nguyên West, đổi East đúng một lần. Ngắt máy trước khi nghe biên nhận rồi gọi lại và tra đúng tham chiếu. Đối chiếu trực tiếp sổ điều phối ở cuối. |
| P0 · Phân công theo nhiệm vụ | **Intake** xác định công trường và yêu cầu, **Dispatch** kiểm khả dụng và lập đề xuất, **Recovery** tra biên nhận đúng tham chiếu. Chuyển trong cùng cuộc gọi khi có tín hiệu hợp lệ. Bộ xử lý giao dịch giữ quyền ghi cuối cùng. | Dùng cùng tập ca để so với một agent. Đo số lần sửa sai, hoàn thành, chuyển tuyến sai và thời gian từ cuối lời người gọi đến âm phản hồi. Kiểm tra engine là đường ghi duy nhất trong cả hai phương án. |
| P0 · Quyền truy cập và giám khảo | Console riêng quản lý số đã có, route, bộ tác tử và API key của workspace. Phân quyền tài khoản Twilio theo tác vụ. Tách cấu hình webhook khỏi token kiểm chữ ký. | Kiểm key theo phạm vi, tạo–thu hồi, thử phiên hết hạn. Dùng cấu hình staging và số gọi của giám khảo đã thử từ bên ngoài. Chạy qua proxy HTTPS thật và xác nhận luôn webhook đến đúng dự án. |
| P1 · Điều phối doanh nghiệp | Adapter đầu tiên đọc **mã đơn, công trường, giờ và version** trong phần mềm điều phối. Tính khả dụng trước khi xác nhận, đối chiếu version ở lúc ghi. Khi commit thành công, xuất biên nhận và sự kiện với ID ổn định. | Chạy từng ca ghi thành công, trùng, mất phản hồi sau commit, slot hết chỗ và sửa lịch từ bàn điều phối. Bên nhận cập nhật lịch và cursor trong cùng giao dịch khi có thể. |
| P1 · Chuyển cho điều phối viên | Lựa chọn tuyến chuyển có kiểm soát theo giờ và workspace. Gửi ngữ cảnh cần thiết như mã hồ sơ, công trường, yêu cầu chưa xử lý và trạng thái. | Khi bàn điều phối đóng cửa hoặc adapter timeout, người gọi nghe thông báo rõ ràng. Khi chuyển thành công, điều phối viên nhận đúng hồ sơ và người gọi tiếp tục trên cùng cuộc gọi. |
| P1 · Quan sát và đánh giá | Gắn trace với cuộc gọi, turn, chuyển tác tử, thao tác công cụ, approval revision và receipt. Board hiển thị tỷ lệ hoàn thành, fallback, chuyển tuyến, lỗi nhà cung cấp và phân vị thời gian. | Đo riêng end-of-speech → first audible audio, barge-in → stop audio, tool duration và approval → receipt. Đối chiếu log Twilio với trace backend và DB. Đo trên PSTN và trên replay riêng. |
| P2 · Quản trị triển khai | Phiên bản hoá agent và route. Giữ phiên bản tại lúc bắt đầu cuộc gọi. Dùng staging, bộ test bắt buộc và rollback cho phiên mới. | Kích hoạt phiên bản mới khi có cuộc gọi đang chạy. Cuộc gọi hiện tại tiếp tục đúng phiên bản, cuộc gọi tiếp theo nhận phiên bản đã kích hoạt. |

## Bằng chứng và giới hạn

### Twilio và bàn điều phối

- Media Streams hai chiều nhận `media`, `dtmf`, `stop` và `mark` ở gateway. Audio là μ-law 8 kHz đơn kênh. Khi `clear`, Twilio trả mark cho cả audio đã bị xóa khỏi bộ đệm. Yardline cần bỏ qua xác nhận playback cũ sau khi người gọi nói chen. Có thể bám theo `CallSid`, `StreamSid` và generation khi trace. [Twilio WebSocket messages](https://www.twilio.com/docs/voice/media-streams/websocket-messages) · [TwiML Stream](https://www.twilio.com/docs/voice/twiml/stream)
- Tài liệu kiến trúc Twilio khuyến nghị code đảm nhiệm xác thực, công bố bắt buộc và xác nhận thao tác. Khi tool chậm, phát thông báo chờ và có lối chuyển người. Hướng dẫn Agent Connect minh họa cách giữ cuộc gọi bằng Studio và Flex. Đó là một đường tích hợp riêng có phụ thuộc Flex, phiên bản và quyền tài khoản. Kiểm thử cuộc thi vẫn dùng chính đường Media Streams đang vận hành. [Twilio reference architecture](https://www.twilio.com/en-us/blog/developers/best-practices/voice-ai-agent-reference-architecture) · [Twilio AI to human handoff](https://www.twilio.com/docs/conversations/solution-blueprints/ai-to-human-handoff)
- Phân biệt role nội bộ có thể thấy cấu hình định tuyến với key Twilio. Theo Twilio, Standard key vẫn truy cập phần lớn tài nguyên API, còn Restricted key hỗ trợ quyền chi tiết trên tài nguyên được hỗ trợ. Số thoại đã provision có trường Voice URL. Webhook đi qua proxy công khai cần xác minh chữ ký trên URL đúng mà Twilio đã gọi. [Twilio API keys](https://www.twilio.com/docs/iam/api-keys) · [Restricted keys](https://www.twilio.com/docs/iam/api-keys/restricted-api-keys) · [IncomingPhoneNumber](https://www.twilio.com/docs/phone-numbers/api/incomingphonenumber-resource) · [Twilio request security](https://www.twilio.com/docs/usage/security)
- Trial kiểm tra Caller ID đã xác minh cho inbound theo changelog Twilio. Một cuộc gọi từ số đã xác minh chứng minh đường thoại cụ thể. Để chắc chắn giám khảo gọi được, thử trực tiếp từ số chưa có trong tài khoản khi cấu hình và gói cho phép. Dùng số thật của dự án trong hồ sơ và ghi cách tiếp cận đã thử. [Twilio trial caller ID](https://www.twilio.com/en-us/changelog/inbound-calls-to-trial-accounts-must-use-verified-callerid) · [Rules §4 và Testing](https://twilio.devpost.com/rules)

### Tác tử, công cụ và dữ liệu

- Vapi mô tả Squad bằng thành viên, trợ lý đầu tiên, đích chuyển và phạm vi lịch sử/ngữ cảnh. LiveKit cũng có một agent active trong session. Với Yardline, pin revision cấu hình theo cuộc gọi, chỉ chuyển các trường cần thiết và để runtime kiểm quyền, phê duyệt và ownership tại từng thao tác. Dừng hoặc giới hạn số lần chuyển qua lại. [Vapi Squads](https://docs.vapi.ai/squads) · [Vapi handoff context](https://docs.vapi.ai/squads/handoff/context-and-variables) · [LiveKit agents and handoffs](https://docs.livekit.io/agents/logic/agents-handoffs)
- Handoff nội bộ giữ phiên tác tử. Chuyển người thật dùng khả năng thoại hoặc contact center và cần xác nhận nó đã bridge. Retell có event tách lúc yêu cầu chuyển khỏi lúc bridge. SIP UUI có thể chuyển metadata giữa hạ tầng SIP tương thích. Dùng mã hồ sơ ngắn tra ở màn hình điều phối viên và chỉ thêm trường đã ủy quyền. [Retell webhook events](https://docs.retellai.com/features/webhook-overview) · [Twilio SIP REFER and UUI](https://www.twilio.com/en-us/blog/sip-refer-and-uui-header-ga) · [Salesforce Omni-Channel transfer](https://developer.salesforce.com/docs/service/voice-dev-guide/guide/voice-example-omni-amazon-enable-voice-call-transfers.html)
- Tín hiệu như `readOnlyHint` trong MCP giúp client hiểu ý định của tool. Backend vẫn phải tự kiểm tra quyền, tenant, version và nội dung người gọi đã duyệt trước khi ghi. Giữ rule ghi ngoài prompt và giữ dữ liệu cuộc gọi, DTMF, token khỏi log. [MCP tools](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) · [MCP tool annotations](https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/) · [OWASP Excessive Agency](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/)
- Dùng đầu đọc biên nhận và feed CloudEvents sẵn có trong Yardline làm đường tích hợp ban đầu. Hạ tầng downstream cần chịu sự kiện trùng, trễ và thứ tự đến khác kỳ vọng. Stripe nêu cụ thể duplicate handling và idempotency cho các kiểu event của họ. Đây là bằng chứng về điều kiện cần kiểm trong adapter, mỗi vendor có cơ chế riêng. [Đặc tả Yardline](../../specs/integration-sdk.md) · [Stripe duplicate event handling](https://docs.stripe.com/webhooks/thin-event-idempotency)
- Command Alkon công bố API và sản phẩm đám mây cho ready-mix dispatch. Nguồn công khai xác nhận hướng tích hợp. Quyền sandbox, phạm vi ghi sửa delivery và đối soát theo version vẫn cần tài liệu được cấp cùng tài khoản. Lifecycle mong muốn là ánh xạ mã đơn, kiểm tra availability, commit, nhận receipt và đối soát. [Command Alkon APIs](https://commandalkon.com/products/apis) · [Command Alkon Dispatch](https://commandalkon.com/products/dispatch/) · [Thông báo API-first](https://blog.commandalkon.com/command-alkon-leverages-api-first-strategy-to-empower-cloud-based-ready-mix-dispatch-customers-to-make-data-driven-decisions)

### Chất lượng và vận hành

- τ-Voice so sánh cả trạng thái cuối của DB và chất lượng thoại trong audio phức tạp. Khảo sát Real-Time Voice Agents phân biệt độ trễ nhận biết cuối lượt, độ trễ âm thanh thực nghe được, vào sai lượt và khả năng hoàn tất việc. Giữ các chỉ số riêng và ghi rõ mẫu, điều kiện tiếng ồn, codec, locale và phiên bản. Ưu tiên p50/p95 khi mẫu đủ. [τ-Voice](https://arxiv.org/html/2603.13686v1) · [Khảo sát Evaluating Real-Time Voice Agents](https://arxiv.org/html/2609.30798v2)
- Bộ test nên có cặp đối chứng chỉ đổi một yếu tố. Dùng cùng lời nói với tiếng ồn tại công trường, cùng đơn nhưng caller sửa site, và cùng approval nhưng thời gian phát bị ngắt. Cố định DB oracle độc lập và thêm đánh giá nghe mù. Dùng số liệu benchmark hiện tại trong đúng môi trường đo. Tài liệu kiểm thử của Vapi, Retell và Coval mô tả công cụ test, mức độ sát PSTN phải kiểm độc lập. [Vapi voice tests](https://docs.vapi.ai/test/voice-testing) · [Retell audio tests](https://docs.retellai.com/test/text-and-audio-tests) · [Coval simulations](https://docs.coval.dev/concepts/simulations)
- Voice Insights thêm dữ liệu cuộc gọi ở Twilio. OTel hỗ trợ span và metric phía ứng dụng. Ghép hai nguồn để thấy chậm ở mạng, endpointing, agent hay tool. Các metric như first audio time và trạng thái giao dịch đến từ các mốc đo khác nhau. [Twilio Call Insights](https://www.twilio.com/docs/voice/voice-insights/api/call) · [OpenTelemetry GenAI](https://opentelemetry.io/blog/2026/genai-observability)
- Dialogflow CX có draft, version, environment và rollback. Áp dụng nguyên tắc cho cấu hình Yardline trước khi cho phép route chạy với số thật. Theo dõi credential creation, rotation và revoke bằng actor, scope và timestamp. [Dialogflow versions](https://docs.cloud.google.com/dialogflow/cx/docs/concept/version) · [Twilio API key lifecycle](https://help.twilio.com/articles/9318455807771-API-Keys-and-How-to-Change-Them)
- Các case study vendor cho thấy có trường hợp triển khai AI thoại vào contact center và nối workflow. Chúng có selection bias và phương pháp đo riêng. Dùng pilot Yardline để đo tỷ lệ hoàn thành đổi đơn, yêu cầu phải chuyển người, lỗi sửa nhầm và thời gian xử lý theo nhóm ca. Đối chiếu với bàn điều phối hiện tại trong cùng điều kiện. [Amazon Ring qua Vapi](https://vapi.ai/customers/amazon-ring) · [DoorDash qua AWS](https://aws.amazon.com/solutions/case-studies/doordash-bedrock-case-study)

## Hồ sơ cuộc thi

- Hạn đăng ký và nộp **08:00 ngày 26/01/2027 ICT**, tương ứng 17:00 PT ngày 25/01. Chọn Track 1. Dùng tài khoản Devpost miễn phí hoặc đăng nhập tài khoản sẵn có rồi chọn Join Hackathon. Dự án có trước thời gian thi phải có thay đổi đáng kể từ 09:00 PT ngày 01/12/2026. [Official Rules §§1–4](https://twilio.devpost.com/rules)
- Thí sinh hợp lệ đã đăng ký có thể xin mã $25 trước **03:00 ngày 23/01/2027 ICT**, khi chương trình còn mã. Mã hết hạn cùng lúc đóng nộp bài, trước kỳ chấm. Duy trì điều kiện để gọi thử đến **08:00 ngày 17/02/2027 ICT**, giờ kết thúc chấm quy đổi từ PT. [Devpost Resources](https://twilio.devpost.com/resources) · [Biểu mẫu xin mã](https://forms.gle/ovVrkQKSnznaJCSC8) · [Official Rules §§1, 4](https://twilio.devpost.com/rules)
- Nộp mô tả tiếng Anh, repository công khai có giấy phép nguồn mở hiện ở đầu trang, video YouTube public dưới 3 phút, số Twilio đã dùng và hướng dẫn test. Nếu có cổng riêng, cấp credential thử miễn phí theo hướng dẫn cuộc thi đến hết chấm. Có thể đính kèm sơ đồ. [Official Rules §4](https://twilio.devpost.com/rules) · [Devpost project requirements](https://twilio.devpost.com/)
- Vòng 2 chấm đều 5 tiêu chí. Video nên cho thấy gọi thật ngay đầu, người gọi nói chen khi agent trả lời, kết quả chính xác ở bàn điều phối, rồi ngắt và xác minh lại cùng biên nhận. Nhắc Twilio cho phần số thoại, codec, sự kiện DTMF, `mark` và `clear`. Nêu rõ nhà cung cấp giọng và phần mô phỏng nếu có. [Official Rules §6](https://twilio.devpost.com/rules) · [Twilio Media Streams](https://www.twilio.com/docs/voice/media-streams)
- Official Rules quy định quyền sở hữu, giấy phép và tài sản bên thứ ba. Dùng tham khảo sản phẩm để học cách tổ chức tính năng. Giữ nhận diện, bố cục chi tiết và tư liệu của Yardline. [Official Rules §§4 và 7](https://twilio.devpost.com/rules)

## Danh mục tra cứu

TinyFish trả **372 kết quả tìm kiếm qua 40 truy vấn**, gồm các mục lặp. Có **223 lượt tải URL**, trong đó **215 lượt có nội dung đủ đọc** theo ngưỡng tối thiểu. Sau khi gộp URL, nội dung trùng và loại trang quá rộng hoặc không đọc được, danh mục giữ **192 nguồn**. Các phần phân tích bên trên trích nhóm nguồn trực tiếp phục vụ quyết định. Danh mục gồm tài liệu kỹ thuật, bài nghiên cứu, hướng dẫn và các ca tự công bố.

Các liên kết là tài liệu và trang được TinyFish tải phần nội dung. Nội dung chính thức xác nhận mô tả giao diện hoặc phạm vi được ghi tại thời điểm đọc. Các bài nghiên cứu preprint và case study có giới hạn riêng. Tài liệu staging và phiên bản gói của Yardline cần kiểm thực địa.

### Twilio · truyền âm thanh và tín hiệu

- [twilio.com/docs/voice/media-streams.md](https://twilio.com/docs/voice/media-streams.md)
- [Bi-directional Streaming support with Media Streams](https://twilio.com/en-us/changelog/bi-directional-streaming-support-with-media-streams)
- [TwiML™️ Voice:](https://twilio.com/docs/voice/twiml/stream)
- [31924: Stream - Websocket - Protocol Error](https://twilio.com/docs/api/errors/31924)
- [31931: Stream - Media - Media Discarded](https://twilio.com/docs/api/errors/31931)

### Twilio · kiến trúc thoại

- [Media Streams - WebSocket Messages | Twilio](https://www.twilio.com/docs/voice/media-streams/websocket-messages)
- [API keys overview | Twilio](https://www.twilio.com/docs/iam/api-keys)
- [How to Build a Production Voice AI agent: A Reference Architecture](https://www.twilio.com/en-us/blog/developers/best-practices/voice-ai-agent-reference-architecture)
- [Security | Twilio](https://www.twilio.com/docs/usage/security)

### Twilio · điều phối hội thoại

- [Channels](https://twilio.com/docs/conversations/agent-connect/channels)
- [Core concepts](https://twilio.com/docs/conversations/agent-connect/core-concepts)
- [Escalate to a human agent](https://twilio.com/docs/conversations/agent-connect/escalate-to-human-agent)
- [Conversation Relay integration for AI agent observability](https://www.twilio.com/docs/conversation-intelligence-classic/conversation-relay-integration)
- [AI to human handoff](https://twilio.com/docs/conversations/solution-blueprints/ai-to-human-handoff)
- [Conversation Relay](https://www.twilio.com/en-us/products/conversational-ai/conversationrelay)
- [Transform AI Agents into Real-World Solutions with Twilio Agent Connect](https://twilio.com/en-us/blog/products/launches/agent-connect)

### Twilio · số và quyền gọi

- [IncomingPhoneNumber resource](https://www.twilio.com/docs/phone-numbers/api/incomingphonenumber-resource)
- [Programmable Voice: Why Do Test Calls on New Trial Accounts Fail With HTTP 401 Unauthorized?](https://help.twilio.com/articles/53086410432539)
- [An Overview of How Twilio's Free Trial Works](https://support.twilio.com/hc/en-us/articles/223136107-An-Overview-of-How-Twilio-s-Free-Trial-Works)
- [Get started with your Twilio free trial account](https://twilio.com/docs/usage/tutorials/how-to-use-your-free-trial-account)
- [Inbound Calls to Trial Accounts must use Verified CallerID](https://twilio.com/en-us/changelog/inbound-calls-to-trial-accounts-must-use-verified-callerid)
- [Try out Twilio Voice](https://twilio.com/docs/usage/trials/try-out-voice)

### Twilio · giám sát cuộc gọi

- [Call Insights API Overview](https://twilio.com/docs/voice/voice-insights/api/call)
- [Call Insights Event Resource](https://twilio.com/docs/voice/voice-insights/api/call/call-events-resource)
- [Call Insights Event Stream](https://twilio.com/docs/voice/voice-insights/event-streams/call-insights-events)
- [Call Summary Resource](https://twilio.com/docs/voice/voice-insights/api/call/call-summary-resource)
- [Call Summaries Resource](https://twilio.com/docs/voice/voice-insights/api/call/call-summaries-resource)

### Twilio · độ tin cậy của tích hợp

- [Webhook security](https://twilio.com/docs/usage/api-security-reference-guide/webhook)
- [Webhook connection overrides](https://twilio.com/docs/usage/webhooks/webhooks-connection-overrides)
- [Webhooks configuration API](https://twilio.com/docs/usage/webhooks/webhook-configuration)
- [Webhooks configuration API FAQs](https://twilio.com/docs/usage/webhooks/webhook-configuration-faq)
- [Batch Transcription resource](https://twilio.com/docs/voice/api/batch-transcription-resource)
- [Configure webhook settings](https://twilio.com/docs/usage/webhooks/webhook-settings)
- [Migrate to the Webhooks configuration API](https://twilio.com/docs/usage/webhooks/webhook-migration)

### Vapi · tác tử, số và định tuyến

- [Connect a phone line](https://docs.vapi.ai/phone-systems)
- [Transfer Call tool](https://docs.vapi.ai/tools/transfer-call)
- [Phone calls](https://docs.vapi.ai/quickstart/phone)
- [Set up the Transfer Call tool](https://docs.vapi.ai/tools/transfer-call/setup)
- [Get Phone Number](https://docs.vapi.ai/api-reference/phone-numbers/get.md)
- [Introduction to Squads (Multi-Assistant Conversations) | Vapi](https://docs.vapi.ai/squads)
- [Configure handoff destinations | Vapi](https://docs.vapi.ai/squads/handoff/destinations)
- [Pass context and variables | Vapi](https://docs.vapi.ai/squads/handoff/context-and-variables)

### Vapi · vận hành

- [Structured outputs](https://docs.vapi.ai/assistants/structured-outputs)
- [Structured outputs quickstart](https://docs.vapi.ai/assistants/structured-outputs-quickstart)
- [Call analysis](https://docs.vapi.ai/assistants/call-analysis)
- [End-of-call report](https://docs.vapi.ai/server-url/end-of-call-report)
- [Create Scenario](https://docs.vapi.ai/api-reference/simulation-scenarios/scenario-controller-create.md)
- [Simulations advanced](https://docs.vapi.ai/observability/simulations-advanced)
- [Test and improve GPT-Live assistants](https://docs.vapi.ai/gpt-live/testing.md)

### Retell · nền tảng

- [Make outbound calls with Retell agents](https://docs.retellai.com/deploy/outbound-call)
- [Retell webhooks overview](https://docs.retellai.com/features/webhook-overview)
- [Update Voice Agent - Retell AI](https://docs.retellai.com/api-references/update-agent)

### ElevenLabs

- [Post-call webhooks](https://elevenlabs.io/docs/eleven-agents/workflows/post-call-webhooks)
- [Twilio native integration | ElevenLabs Documentation](https://elevenlabs.io/docs/eleven-agents/phone-numbers/twilio-integration/native-integration)
- [Transfer to number](https://elevenlabs.io/docs/eleven-agents/customization/tools/system-tools/transfer-to-number)
- [Connect An AI Phone Agent To A Phone Number: 3 Options](https://elevenlabs.io/blog/connect-an-ai-phone-agent)
- [Voximplant](https://elevenlabs.io/docs/eleven-agents/phone-numbers/telephony/voximplant)
- [System tools](https://elevenlabs.io/docs/eleven-agents/customization/tools/system-tools)
- [Custom LLM integration](https://elevenlabs.io/docs/eleven-agents/phone-numbers/twilio-integration/custom-llm-integration)

### LiveKit

- [Agent dispatch](http://docs.livekit.io/agents/server/agent-dispatch)
- [livekit.agents API documentation](https://docs.livekit.io/reference/python/livekit/agents)
- [Agents and handoffs](https://docs.livekit.io/agents/logic/agents-handoffs)
- [docs.livekit.io/agents/logic/sessions.md](https://docs.livekit.io/agents/logic/sessions.md)
- [docs.livekit.io/agents/logic/workflows](https://docs.livekit.io/agents/logic/workflows)
- [Turn-taking tuning](https://docs.livekit.io/agents/logic/turns/tuning)

### Pipecat

- [Overview of Pipecat](https://docs.pipecat.ai/pipecat/learn/overview)
- [System Frames](https://docs.pipecat.ai/api-reference/server/frames/system-frames)
- [Interruptions](https://docs.pipecat.ai/pipecat/fundamentals/interruptions)
- [Pipecat Evals](https://docs.pipecat.ai/pipecat/evals/overview)
- [Pipeline Termination](https://docs.pipecat.ai/pipecat/learn/pipeline-termination)
- [Events Overview](https://docs.pipecat.ai/api-reference/server/events/overview)

### Google Dialogflow CX

- [Conversational Agents console overview](https://docs.cloud.google.com/dialogflow/cx/docs/concept/console-conversational-agents)
- [docs.cloud.google.com/dialogflow/cx/docs/concept/experiments.md.txt](https://docs.cloud.google.com/dialogflow/cx/docs/concept/experiments.md.txt)
- [docs.cloud.google.com/dialogflow/cx/docs/concept/version.md.txt](https://docs.cloud.google.com/dialogflow/cx/docs/concept/version.md.txt)

### Amazon Connect

- [AI agent traces using Contact search and Contact details](https://docs.aws.amazon.com/connect/latest/adminguide/ai-agent-traces.html)
- [How agent-to-agent collaboration works](https://docs.aws.amazon.com/connect/latest/adminguide/a2a-how-it-works.html)
- [Use AI agents for real-time assistance](https://docs.aws.amazon.com/connect/latest/adminguide/connect-ai-agent.html)
- [Observability for collaborating AI agents](https://docs.aws.amazon.com/connect/latest/adminguide/a2a-observability.html)
- [docs.aws.amazon.com/connect/latest/adminguide/real-time-data-integration-plan.html](https://docs.aws.amazon.com/connect/latest/adminguide/real-time-data-integration-plan.html)
- [docs.aws.amazon.com/connect/latest/adminguide/amazon-connect-release-notes.html](https://docs.aws.amazon.com/connect/latest/adminguide/amazon-connect-release-notes.html?trk=adx_hp_ind_sci)
- [Connect Customer feature overview](https://docs.aws.amazon.com/connect/latest/adminguide/connect-feature-overview.html)

### Salesforce

- [Enable Voice Call Transfers Using Omni-Channel Flows and Amazon Connect](https://developer.salesforce.com/docs/service/voice-dev-guide/guide/voice-example-omni-amazon-enable-voice-call-transfers.html)
- [Unified Routing for Desk Phone](https://developer.salesforce.com/docs/service/voice-pt-dev-guide/guide/voice-pt-unifiedrouting-deskphone.html)
- [Optimize Call Routing with Omni-Channel Flows for Voice](https://trailhead.salesforce.com/content/learn/modules/ai-integration-for-agentforce-contact-center/manage-inbound-call-routing)
- [Configure Callbacks for Salesforce Voice](https://docs.salesforce.com/admin/current/en-us/service/264-0-0/afcc_sv_callbacks.html)
- [Salesforce Developers](https://developer.salesforce.com/docs/service/voice-pt-dev-guide/guide/voice-pt-omni-flow.html)

### Microsoft Dynamics và Copilot Studio

- [Use agent dashboard and call controls in the voice channel](https://learn.microsoft.com/en-us/dynamics365/contact-center/use/voice-channel-agent-experience)
- [Set up consult with AI agents during voice conversations (preview)](https://learn.microsoft.com/en-us/dynamics365/contact-center/administer/set-up-consult-ai-agents)
- [Transfer calls and consult with users](https://learn.microsoft.com/en-us/dynamics365/customer-service/use/voice-channel-transfer-consult)
- [Set up IVR agents in the voice channel using Copilot Studio](https://learn.microsoft.com/en-us/dynamics365/customer-service/administer/voice-channel-pva-bots)
- [Integrate a Copilot agent in Dynamics 365 Contact Center](https://learn.microsoft.com/en-us/dynamics365/customer-service/administer/configure-bot-virtual-agent)
- [Configure basic voice agents - Microsoft Copilot Studio](https://learn.microsoft.com/en-us/microsoft-copilot-studio/voice-configuration)
- [Integrate an Azure agent](https://learn.microsoft.com/en-ca/dynamics365/customer-service/voice-channel-azure-bot-service)

### Đánh giá đầu cuối

- [𝜏-Voice: Benchmarking Full-Duplex Voice Agents on Real-World Domains](https://arxiv.org/html/2603.13686v1)
- [AudioAgentBench: Evaluating Multi-Turn Voice Agents on Real-World Tasks](https://arxiv.org/html/2612.04598)
- [Evaluating Real-Time Voice Agents: A Survey from Component Quality to Grounded Outcomes](https://arxiv.org/html/2609.30798v2)
- [VoiceAgentBench: Are Voice Assistants ready for agentic tasks?](https://arxiv.org/html/2510.07978v3)
- [Evaluating Dynamic Voice Agentsfor Stateful CRM Workflows](https://arxiv.org/html/2612.23753v1)
- [MTVA-Bench: Evaluating the Language Model Inside Cascaded Voice Agents](https://arxiv.org/pdf/2609.20152)
- [APEX-Voice: Can Voice Agents Complete Professional Workflows Through Full-Duplex Interaction](https://arxiv.org/html/2609.34973v1)
- [MM-tau-p$^2$: Persona-Adaptive Prompting for Robust Multi-Modal Agent Evaluation in Dual-Control Settings](https://arxiv.org/pdf/2603.09643)

### Đánh giá lượt thoại

- [Full-Duplex-Bench-v3: Benchmarking Tool Use for Full-Duplex Voice Agents Under Real-World Disfluency](https://arxiv.org/abs/2604.04847)
- [Full-Duplex-Bench: A Benchmark to Evaluate Full-duplex Spoken Dialogue Models on Turn-taking Capabilities](https://arxiv.org/pdf/2503.04721v2)
- [AmphionLive: An Open-Source Full-Duplex Voice Interaction Agent](https://arxiv.org/abs/2612.13684)

### Sự kiện và giao dịch

- [Endpoint Validation Using CloudEvents v1.0 Schema](https://learn.microsoft.com/en-us/azure/event-grid/end-point-validation-cloud-events-schema)
- [Upgrade your integration](https://docs.stripe.com/upgrades)
- [Manage event destinations](https://docs.stripe.com/workbench/webhooks.md)
- [Manage webhook endpoints](https://docs.stripe.com/webhooks/event-notification-handlers?lang=python)
- [Handle duplicate snapshot and thin events](https://docs.stripe.com/webhooks/thin-event-idempotency.md)
- [How events work](https://docs.stripe.com/events/how-events-work?locale=en-GB)

### OpenTelemetry

- [OpenTelemetry for Generative AI](https://opentelemetry.io/blog/2024/otel-generative-ai/)
- [We broke the OTel demo](https://opentelemetry.io/blog/2026/we-broke-the-demo)
- [opentelemetry.io/blog/2026/genai-observability/index.md](https://opentelemetry.io/blog/2026/genai-observability/index.md)
- [Agent Service](https://opentelemetry.io/docs/demo/services/agent)
- [Gen AI](https://opentelemetry.io/docs/specs/semconv/registry/attributes/gen-ai)
- [opentelemetry.io/blog/2026/agent-harness-genai-instrumentation/index.md](https://opentelemetry.io/blog/2026/agent-harness-genai-instrumentation/index.md)

### Kiểm thử thoại

- [Simulated Conversations](https://docs.coval.dev/concepts/simulations)
- [Guided Onboarding](https://docs.coval.dev/agents/onboarding)
- [Testing voice agents](https://docs.vapi.ai/test/voice-testing)
- [Voice Agent Evaluation Framework: Metrics That Matter](https://elevenlabs.io/blog/voice-agent-evaluation-framework-6-pillars-explained)
- [Manage simulations](https://docs.vapi.ai/observability/simulations-manage)
- [Simulations overview](https://docs.vapi.ai/observability/simulations-overview)
- [Chat and audio tests](https://docs.retellai.com/test/text-and-audio-tests)

### Điều phối bê tông

- [Command Alkon Leverages API-First Strategy to Empower Cloud-Based Ready Mix Dispatch Customers to Make Data-Driven Decisions](https://blog.commandalkon.com/command-alkon-leverages-api-first-strategy-to-empower-cloud-based-ready-mix-dispatch-customers-to-make-data-driven-decisions)
- [Dispatch | Cloud Enabled Dispatch Software for Ready Mix](https://commandalkon.com/products/dispatch/)
- [Ready Mix Operations Software Applications and Automation Technology](https://commandalkon.com/production-and-qc)
- [APIs | Command Alkon](https://commandalkon.com/products/apis)
- [TrackIt | GPS Truck Tracking, Logistics Software](https://commandalkon.com/products/trackit/)
- [Dispatch & Scale Ticketing | Command Alkon](https://commandalkon.com/products/dispatch-and-scale-ticketing)

### Ca triển khai do nhà cung cấp công bố

- [Vapi Customers | Amazon Ring - Vapi](https://vapi.ai/customers/amazon-ring)
- [Omilia Success Story](https://aws.amazon.com/solutions/case-studies/omilia-agentic-ai)
- [Customer Contact Week Sessions On Demand - Amazon Connect Customer - AWS](https://aws.amazon.com/products/connect/customer/resources/customer-contact-week)
- [Ansira & Thunder Success Story](https://aws.amazon.com/solutions/case-studies/ansira-thunder)
- [Building a Generative AI Contact Center Solution for DoorDash Using Amazon Bedrock, Amazon Connect Customer, and Anthropic’s Claude | Case Study | AWS](http://aws.amazon.com/solutions/case-studies/doordash-bedrock-case-study)
- [Voice Agents that Turn Your Highest-Stakes CX Channel Into a Competitive Advantage](https://vapi.ai/blog/cx-voice-agents)

### Chuyển người và giao thức SIP

- [Transfers overview](https://docs.livekit.io/telephony/features/transfers)
- [The Session Initiation Protocol (SIP) Refer Method](https://www.rfc-editor.org/info/rfc3515/)
- [Company directory phone assistant](https://docs.livekit.io/reference/recipes/company-directory)
- [Transfer calls with context using SIP Refer from Twilio and SIP UUI Header](https://twilio.com/en-us/blog/sip-refer-and-uui-header-ga)
- [Call forwarding](https://docs.livekit.io/telephony/features/transfers/cold)
- [Inbound SIP REFER to Twilio](https://twilio.com/docs/voice/api/refer-to-twilio)
- [Call Transfer via SIP REFER](https://twilio.com/docs/sip-trunking/call-transfer)

### Nhà cung cấp giọng

- [Changelog 2026](https://docs.cartesia.ai/changelog/2026)
- [Buffering](https://docs.cartesia.ai/use-the-api/tts-websocket/buffering)
- [Contexts and Continuations](https://docs.cartesia.ai/use-the-api/tts-websocket/contexts)
- [Realtime STT (Manual)](https://docs.cartesia.ai/examples/stt-manual-finalize-websocket)
- [Realtime STT (Auto)](https://docs.cartesia.ai/examples/stt-auto-finalize-websocket)
- [Realtime Text-to-Speech Quickstart](https://docs.cartesia.ai/get-started/realtime-text-to-speech-quickstart)

### Quản trị dữ liệu

- [Artificial Intelligence Risk Management Framework: Generative Artificial Intelligence Profile](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=958388)
- [INSTRUCTIONS (16x9 aspect ratio)](https://nist.gov/document/cyber-ai-profile-presentation)
- [SI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework)
- [LLM06:2025 Excessive Agency - OWASP Gen AI Security ...](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/)

### Twilio · API keys và phân quyền

- [API Keys and How to Change Them](https://help.twilio.com/articles/9318455807771-API-Keys-and-How-to-Change-Them)
- [Restricted API keys](https://twilio.com/docs/iam/api-keys/restricted-api-keys)
- [How do I create an API key?](https://help.twilio.com/articles/55716309795355)
- [REST API: Key Resource v2010](https://twilio.com/docs/iam/api-keys/key-resource-v2010)

### ServiceNow

- [ServiceNow Voice](https://www.servicenow.com/docs/r/servicenow-platform/cloud-call-center-overview.html)

### Nền tảng và đối tác điều phối

- [Command Cloud | Command Alkon](https://commandalkon.com/command-cloud)
- [CDWare | Command Alkon Partners](https://partners.commandalkon.com/partner/cdware)
- [The AI-First Blueprint: Reinventing Heavy Building Materials for the Next Generation](https://blog.commandalkon.com/the-ai-first-blueprint-reinventing-heavy-building-materials-for-the-next-generation)
- [Aggregates & Cement | Software and Automation Technology](https://commandalkon.com/aggregate)
- [Command Alkon to Present Cloud Solutions for Heavy Building Materials at bauma 2025](https://blog.commandalkon.com/command-alkon-to-present-cloud-solutions-for-heavy-building-materials-at-bauma-2025)

### Vòng đời phát triển và bảo mật

- [Secure Software Development Framework (SSDF)](https://csrc.nist.gov/projects/ssdf)
- [docs.aws.amazon.com/wellarchitected/latest/framework/sec02.html](https://docs.aws.amazon.com/wellarchitected/latest/framework/sec02.html)
- [Security and permissions](https://docs.aws.amazon.com/he_il/secretsmanager/latest/userguide/mes-security.html)
- [Secrets Management - OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet)

### MCP và công cụ

- [MCP servers | OpenAI API](https://developers.openai.com/api/docs/guides/tools-connectors-mcp)
- [Specification - Model Context Protocol](https://modelcontextprotocol.io/specification/2025-03-26)
- [MCP connections | OpenAI API](https://developers.openai.com/api/docs/guides/agents-api/tools/mcp)
- [Tools - Model Context Protocol](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)
- [Tool Annotations as Risk Vocabulary: What Hints Can and Can't ...](https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/)

### Luồng ghi âm và phạm vi PCI

- [Payment Card Industry Programmable Voice workflows](https://twilio.com/docs/voice/pci-workflows)
- [Recording Configurations resource](https://twilio.com/docs/configurations/recording-configuration-resource)
- [Legal Considerations With Recording Voice and Video Communications](https://support.twilio.com/hc/en-us/articles/360011522553-Legal-Considerations-With-Recording-Voice-and-Video-Communications)
- [How do I enable PCI mode for Programmable Voice?](https://help.twilio.com/articles/55716417366043)

### Chuyển tuyến và duy trì cuộc gọi

- [Warm transfer](https://twilio.com/docs/flex/end-user-guide/warm-transfer)
- [twilio.com/docs/api/errors/45313.md](https://twilio.com/docs/api/errors/45313.md)
- [Warm Transfer with Node.js and Express](https://twilio.com/docs/voice/tutorials/warm-transfer)
- [Core concepts: Voice](https://twilio.com/docs/flex/admin-guide/core-concepts/voice)
- [Voice Conference](https://twilio.com/docs/voice/conference)

### Retell · triển khai

- [Connect Retell voice agents to custom telephony](https://docs.retellai.com/deploy/custom-telephony)
- [Connect a Twilio number to Retell with elastic SIP trunking](https://docs.retellai.com/deploy/twilio)
- [docs.retellai.com/build/single-multi-prompt/transfer-call.md](https://docs.retellai.com/build/single-multi-prompt/transfer-call.md)
- [Add tools to a Retell AI voice agent](https://docs.retellai.com/build/add-function-calling)
- [Multi-prompt agents](https://docs.retellai.com/deprecation-notice/2026/12-15_multi_prompt_agents)

### Audit và quản lý dữ liệu

- [Twilio Trust Center](https://security.twilio.com/)
- [Twilio Editions](https://twilio.com/docs/iam/twilio-editions)
- [Programmable Call Recording | Twilio](https://twilio.com/en-us/call-recording)
- [Twilio Trust Center](https://www.twilio.com/en-us/trust-center)
- [Best AI solutions for contact center in Australia: a 2026 buyer’s guide](https://twilio.com/en-us/blog/insights/Best-AI-Contact-Center-Solutions-in-Australia)

### Thể lệ cuộc thi

- [Twilio Voice AI Hackathon](https://twilio.devpost.com/rules)
- [Twilio Voice AI Hackathon](https://twilio.devpost.com/)
