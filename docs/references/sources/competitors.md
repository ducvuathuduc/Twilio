# Sổ bằng chứng cạnh tranh

Tra cứu 13/12/2026 giờ Việt Nam. Ngày không ghi nghĩa là bản nguồn đã đọc không có ngày công bố đáng tin. `VERIFIED FACT` xác nhận điều tài liệu, mã nguồn hoặc báo cáo công khai ghi nhận. Case study/portfolio tự báo cáo vẫn cần xác minh độc lập hiệu năng, trạng thái triển khai và hành vi kỹ thuật riêng. Xếp hạng đe dọa, willingness to pay và khác biệt VTE là `RESEARCH HYPOTHESIS`. Các giả định về API production là `ENGINEERING ASSUMPTION`. Nhóm này không tạo `MEASURED RESULT` và không gọi các số tác giả tự báo cáo là kết quả của VTE.

### C01 — Twilio

**VERIFIED FACT · cao.** Conversation Relay gửi `interrupt` để ứng dụng biết caller cắt TTS, `utteranceUntilInterrupt` ghi đoạn trước khi bị cắt. Khi bật `applicationReconnect` nó giữ cuộc gọi, mở lại ứng dụng WebSocket và phát lại inbound events theo thứ tự, tối đa 500 sự kiện hoặc 10 giây. Agent Connect liên kết phiên trao đổi với customer profile. **Giới hạn:** các trường này mô tả cuộc gọi và truyền tải, chưa chứng minh ghi vào dispatch hay xác thực người gọi qua số điện thoại. **Hàm ý:** khôi phục transport và tra cứu commit cần trạng thái riêng. [WebSocket messages](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages) · [Reconnect](https://www.twilio.com/docs/voice/conversationrelay/best-practices) · [Agent Connect](https://www.twilio.com/docs/conversations/agent-connect)

### C02 — Vapi

**VERIFIED FACT · cao.** Tài liệu phân biệt API Request đồng bộ và Function webhook có thể `async: true`. Dùng `toolCallId` để khớp output, có thể route nhiều function qua một webhook. Vapi giao việc xác thực giá trị do caller/model kiểm soát cho endpoint thực thi. **Giới hạn:** correlation ID của tool có thể không trùng khóa nghiệp vụ ở lần gọi khác. **Hàm ý:** Vapi đủ làm client khác của cùng transaction API. [So sánh tool](https://docs.vapi.ai/tools/api-request-vs-function)

### C03 — Retell AI

**VERIFIED FACT · cao.** Hướng dẫn custom function theo single/multi-prompt mô tả timeout mặc định 120 giây, `timeout_ms` và automatic retries mặc định tắt, bật bằng `max_retry`. Trang đường dẫn cũ mô tả retry tối đa hai lần, vì vậy cần ghi phiên bản/tính năng cụ thể trong baseline. **Giới hạn:** HTTP timeout không chứng minh backend chưa ghi. **Hàm ý:** tách retry vận chuyển khỏi một lần business effect. [Hướng dẫn hiện hành](https://docs.retellai.com/build/single-multi-prompt/custom-function) · [Đường dẫn cũ](https://docs.retellai.com/build/custom-function)

### C04 — Bland AI

**VERIFIED FACT · cao.** Webhook node tùy biến header/auth/timeout/retries, map JSON thành variables và route theo HTTP status nếu bật Response Data. **Giới hạn:** công cụ điều phối request và kiểm sơ đồ chưa xác định hiệu lực của approval đối với business revision. **Hàm ý:** webhook, side effects và routing khi lỗi là baseline phổ biến. [Webhooks](https://docs.bland.ai/tutorials/webhooks)

### C05 — ElevenLabs Agents

**VERIFIED FACT · cao.** Webhook tools cho model tạo request và dùng Workspace Auth Connections, gồm OAuth2, custom headers và cơ chế khác tùy cấu hình. Ví dụ chính thức có đặt lịch và trả đơn. **Giới hạn:** credential của hệ thống gọi API là phạm vi khác với quyền của con người trên một đơn. **Hàm ý:** token theo caller/resource và kiểm policy ở adapter cần test riêng. [Webhook tools](https://elevenlabs.io/docs/eleven-agents/customization/tools/webhook-tools)

### C06 — LiveKit Agents

**VERIFIED FACT · cao về bề mặt SDK, trung bình về tái hiện lỗi.** SDK có function tools/MCP, `on_user_turn_completed`, lưu phần lời đã phát khi interruption. Issue #3702 ngày 22/10/2025 mô tả mất tool result dù order đã tạo, tạo lần hai, đã đóng. Issue #8827 ngày 28/11/2026 mô tả lời báo kết quả tool/delegation bị cắt, đóng ngày 04/12/2026 qua #8858. Docs hiện hành nói tool đã xong giữ kết quả trong history và gợi ý disallow interruption cho tác vụ không rollback được. PR sửa nhiều nhánh báo lại nhưng liệt kê giới hạn ở thời điểm handoff và Gemini Live. **Giới hạn:** issue là repro theo cấu hình. Mã vừa merge không chứng minh mọi bản phát hành đã tích hợp. **Hàm ý:** test riêng effect ghi trùng và receipt chưa tới. [Tool definitions](https://docs.livekit.io/agents/logic/tools/definition/) · [Hooks](https://docs.livekit.io/agents/logic/nodes/) · [#3702](https://github.com/livekit/agents/issues/3702) · [#8827](https://github.com/livekit/agents/issues/8827) · [PR #8858](https://github.com/livekit/agents/pull/8858)

### C07 — Pipecat

**VERIFIED FACT · cao về code, trung bình về issue.** Doc và code ghim theo commit cho thấy interruption có thể hủy task có `cancel_on_interruption=True`. Issue #6383 ngày 26/10/2026 (mở khi tra cứu) tách ba thời điểm trước gửi, đang gửi, sau commit. #6505 ngày 31/10/2026 (đóng, “not planned”) cung cấp repro ledger thử nghiệm và workaround, gồm bỏ tự động hủy tool với đánh đổi không xử lý được lệnh dừng như trước. Tác giả #6505 công khai đang xây tellr kiểm phê duyệt ở commit cho thanh toán voice. **Giới hạn:** mô phỏng bằng text/TTS/ledger thử nghiệm, tác giả có sản phẩm liên quan và đây là kết quả tự báo cáo. **Hàm ý:** kiểm tách barge-in xã giao, stop thật và effect đã xảy ra. [Interruption docs](https://docs.pipecat.ai/pipecat/fundamentals/interruptions) · [Source ghim](https://github.com/pipecat-ai/pipecat/blob/25ca2964777311d81b955816c7d5ac67da86f793/src/pipecat/services/llm_service.py) · [#6383](https://github.com/pipecat-ai/pipecat/issues/6383) · [#6505](https://github.com/pipecat-ai/pipecat/issues/6505)

### C08 — PolyAI

**VERIFIED FACT · cao.** Agent Studio khai báo API HTTP, auth, xử lý status và trả `utterance` cố định cho tình huống muốn cố định câu. Release tháng 02/2025 thêm điều khiển delay function, nêu ví dụ booking confirmations. **Giới hạn:** booking confirmation ở đây là ví dụ cấu hình, chưa phải contract xác nhận và ghi/version. **Hàm ý:** thị trường đã coi tool latency và confirmation voice UX là tính năng thường. [API integrations](https://docs.poly.ai/integrations/api/introduction) · [Changelog 02/2025](https://docs.poly.ai/releases/notes/25.02)

### C09 — Sierra

**VERIFIED FACT · cao về tài liệu, trung bình về triển khai tự báo cáo.** Case Ramp 15/08/2025 mô tả journeys bằng code để theo dõi thay đổi và auto-hành động như khóa/thay thẻ, kiểm địa chỉ và hành động nhiều bản ghi cho admins. Sierra công bố τ-bench 20/06/2024 đối chiếu kết quả mong muốn trong DB qua các lần chạy. **Giới hạn:** case không chứng minh từng tác vụ Ramp chạy qua điện thoại hoặc điều kiện công bằng khi có lỗi trong source-of-record. τ-bench công bố kết quả của bài toán khác. **Hàm ý:** claims về action, validation và benchmark terminal state đã có tiền lệ. [Ramp](https://sierra.ai/customers/ramp) · [τ-bench](https://sierra.ai/blog/benchmarking-ai-agents)

### C10 — NiCE Cognigy

**VERIFIED FACT · cao.** Release 2026.25 mô tả OAuth2 sign-in connections, Simulator stream traces và Flow Tool dùng API hoặc lookup. Release đánh dấu Flow Tool mới và session start flow là experimental. **Giới hạn:** không dùng experimental làm một cam kết production, các khả năng flow/tích hợp ở cấp nền tảng vẫn là đối chứng. **Hàm ý:** bên đã mua CCaaS có cách xây flow nội bộ và quan sát trace. [Release 2026.25](https://docs.cognigy.com/release-notes/2026.25) · [Endpoints](https://docs.cognigy.com/ai/agents/deploy/endpoint-reference/overview)

### C11 — Voiceflow

**VERIFIED FACT · cao.** Tools dùng OAuth hoặc credentials. Actions có thể thêm cho Agent tự chọn hoặc đặt tại Workflow cố định, như tạo ticket sau khi lấy thông tin hay gửi xác nhận đặt chỗ. **Giới hạn:** docs không đặc tả backend compare-and-set của ví dụ. **Hàm ý:** baseline low-code có thể bao gồm bước review rõ và call action. [Tools](https://voiceflow.com/docs/documentation/build/tools/overview)

### C12 — Amazon Connect

**VERIFIED FACT · cao.** Agentic self-service chạy qua voice/chat, gọi MCP nhiều bước trong cuộc trao đổi, có Return to Control để contact flow xử lý complete/escalate. Tài liệu dùng refund, update record làm ví dụ cho MCP. **Giới hạn:** ví dụ là khả năng kết nối tool, chưa đo điều kiện lỗi của business API. **Hàm ý:** doanh nghiệp dùng AWS có sẵn phương án thay thế và workflow handoff. [AWS agentic self-service](https://docs.aws.amazon.com/connect/latest/adminguide/agentic-self-service.html)

### C13 — Genesys Cloud

**VERIFIED FACT · cao.** Data action có template gọi POST/PUT/PATCH tới HTTP endpoint hoặc function. Release notes mô tả execution timeout cấu hình 1–60 giây, mặc định 60. **Giới hạn:** timeout HTTP không cung cấp bằng chứng kết quả bên nhận. **Hàm ý:** gateway cần poll/lookup commit, và user message khi còn chưa rõ. [Request configuration](https://help.genesys.cloud/articles/request-configuration-data-actions/) · [Data Actions releases](https://help.genesys.cloud/articles/release-notes-web-services-data-actions-integration/)

### C14 — OpenAI Agents SDK

**VERIFIED FACT · cao.** `needs_approval` nhận context, parsed arguments và tool call ID, sinh interruption, cho phép quyết định theo code hoặc người duyệt; dữ liệu không đọc được có thể yêu cầu manual approval. **Giới hạn:** semantics revision và quyết định người gọi thật phụ thuộc ứng dụng. **Hàm ý:** approval trên typed call đã có sẵn. [Human-in-the-loop](https://openai.github.io/openai-agents-python/human_in_the_loop)

### C15 — LangGraph

**VERIFIED FACT · cao.** `interrupt()` lưu graph state qua checkpointer rồi resume, node chạy lại từ đầu. Docs yêu cầu idempotency trước interrupt và gợi ý đọc lại external state sau thời gian chờ, kể cả sau approval vẫn cần xử lý effect trùng nếu node fail sau commit. **Giới hạn:** concurrency và business state ở ERP phụ thuộc tích hợp. **Hàm ý:** baseline engineering có thể gồm checkpoint, approval và re-read giàu tính năng. [Interrupts](https://docs.langchain.com/oss/python/langgraph/interrupts)

### C16 — HappyRobot

**VERIFIED FACT về nội dung case · trung bình.** Case nêu Circle Logistics tích hợp voice với Transport Pro và Highway để báo tải, thương lượng, xác nhận booking và kiểm gian lận. FreightWaves tháng 11/2024 ghi nhận demo voice + TMS. **Giới hạn:** case do vendor công bố và không mô tả edge-case protocol. Demo bên thứ ba không đồng nghĩa đã đo reliability. **Hàm ý:** logistics phone+TMS và carrier booking có đối thủ rất sát. [Circle case](https://happyrobot.ai/customer-story/circle) · [FreightWaves](https://freightwaves.com/news/innovators-showcase-freighttech-in-day-1-rapid-fire-demos-at-f3)

### C17 — FleetWorks

**VERIFIED FACT về mô tả sản phẩm · trung bình.** Supplier guide ghi gọi/email carrier, thương lượng trong bounds, pull load và push booking confirmation qua TMS. **Giới hạn:** vendor guide không cung cấp logs, API contract hay cách khôi phục. **Hàm ý:** khả năng tự xử lý booking freight đã cạnh tranh ở lớp buyer-facing. [Freight Broker Automation](https://www.fleetworks.ai/resources/freight-broker-automation)

### C18 — Command Alkon

**VERIFIED FACT · cao về phạm vi sản phẩm.** Trang Dispatch (metadata 30/03/2023), APIs (metadata 21/02/2025) và bài ConcreteWorks 17/09/2026 mô tả đơn, lịch, fleet, tích hợp, ticket/batch weights và AI điều hành ngôn ngữ tự nhiên trên Command Cloud. **Giới hạn:** nguồn công khai đã đọc chưa cho hợp đồng quyền sửa, atomic CAS hay read-back bảo đảm cho đơn. **Hàm ý:** giai đoạn thương mại phụ thuộc thỏa thuận với hệ thống sở hữu dữ liệu và probe sandbox. [Dispatch](https://commandalkon.com/products/dispatch/) · [APIs](https://commandalkon.com/products/apis) · [ConcreteWorks](https://blog.commandalkon.com/command-alkon-brings-connected-ready-mix-technology-to-nrmcas-concreteworks-2026/)

### C19 — Sysdyne

**VERIFIED FACT về trạng thái công bố · cao.** Bài 19/03/2026 gọi Dispatch Co-Pilot là PoC đang phát triển, lên kế hoạch beta Q2/2026, cho khách dùng giọng nói hoặc text trong mobile app để đặt hoặc sửa đơn. ConcreteGo mô tả bộ dispatch và tích hợp dữ liệu hóa đơn. **Giới hạn:** chưa xác minh beta đã xảy ra, GA, PSTN hay semantics khi ghi. **Hàm ý:** sát ý tưởng đổi đơn nhưng cần mô tả chính xác mức trưởng thành và kênh. [Co-Pilot](https://sysdynetechnologies.com/resources/ai-in-construction-ready-mix-operations/) · [ConcreteGo](https://sysdynetechnologies.com/products/concrete-go)

### C20 — OpenMalo

**VERIFIED FACT về portfolio · trung bình, các semantics riêng vẫn chưa xác minh.** Portfolio nêu khách hàng là US ready-mix producer ẩn danh, outbound AI voice dùng Twilio/OpenAI, parsed transcript gắn với đơn, SMS fallback và “two-phase confirmation flow” khi đơn đổi sau cuộc gọi đầu. **Giới hạn:** không có buyer định danh, API/source hoặc bằng chứng về stale confirmation trong cùng cuộc, downstream CAS, retry sau commit và outcome lookup khi gọi lại. **Hàm ý:** so sánh trực tiếp. Đo correctness trong các tình huống này và công khai simulator. [Portfolio](https://www.openmalo.com/portfolio/ready-mix-dispatch-platform)

### C21 — DSA BetoSys

**VERIFIED FACT về mô tả sản phẩm · trung bình.** Khách đặt ready-mix qua quy trình số, dispatch thấy đơn ngay, xếp sản xuất/vận chuyển và gửi xác nhận. **Giới hạn:** vendor news không đo tỷ lệ chọn phone, ngoại lệ, hoặc stale confirmation. **Hàm ý:** kênh số có thể loại bỏ lý do mua voice ở khách dùng được portal. [BetoSys](https://dsa.de/en/news/news-detail/efficient-and-transparent-paperless-ordering-of-ready-mix-concrete-with-betosys.html)

### C22 — Hubmine

**VERIFIED FACT về định vị · trung bình thấp.** Trang AI Commander mô tả CallDesk tạo đơn/báo giá từ cuộc gọi, cùng điều phối xe, tối ưu route và marketplace ở Mexico. **Giới hạn:** nguồn vendor, không chứng minh hợp đồng giao dịch, phạm vi khách hàng hay khác biệt thực tế. **Hàm ý:** tuyên bố “đầu tiên dùng voice cho ready mix” không có cơ sở. [Hubmine](http://hubmine.app/en/commander/)

### C23 — Choco VoiceAgent

**VERIFIED FACT về công bố · cao, về deployment tự báo cáo · trung bình.** Choco thông báo 04/12/2025 VoiceAgent hỗ trợ đặt qua điện thoại, kiểm hàng, gợi ý thay thế và gửi order vào ERP. OpenAI case ghi VoiceAgent trong platform đa kênh, nói đến SKU/ngữ cảnh theo khách và có ngưỡng human review ở luồng OrderAgent. **Giới hạn:** số lượng đơn công bố bao phủ nền tảng rộng, không quy về riêng voice hay sửa sát cutoff. **Hàm ý:** nhà phân phối/nhà hàng là hướng cạnh tranh cao. [Choco](https://choco.com/us/stories/suppliers/introducing-the-choco-voice-agent-built-by-choco-in-collaboration-with-openai) · [Case OpenAI](https://openai.com/index/choco/)

### C24 — Opendock

**VERIFIED FACT · cao.** Bài kỹ thuật 09/06/2026 mô tả MCP schedule/modify/cancel/query, facility discovery endpoint lấy available slots, rules và required fields. Portal có self-service. **Giới hạn:** chưa xác minh CAS/version checks cho giao dịch VTE theo facility. **Hàm ý:** vertical dock có sẵn endpoint và operator quy mô pipeline, voice layer dễ ghép vào. [MCP và API discovery](https://blog.opendock.com/dock-scheduling-api-mcp-server) · [Portal](https://opendock.com/en/products/dock-scheduling)

### C25 — Loadsmart

**VERIFIED FACT về định vị · trung bình.** Scheduling and Re-Scheduling Agent quảng bá tìm slot theo availability, báo carrier/facility/customer; mô tả book từ email với WMS. **Giới hạn:** use case page chưa công khai failure contract hoặc tỷ lệ thành công. **Hàm ý:** kênh số thay thế nhu cầu reschedule qua điện thoại. [Loadsmart](https://loadsmart.com/ai/scheduling-and-re-scheduling/)

### C26 — Temporal

**VERIFIED FACT · cao.** Guide phê duyệt dùng signal, Event History, deterministic replay và yêu cầu hoạt động ghi ngoài idempotent qua Workflow ID cùng step ID. **Giới hạn:** external side effect và chu kỳ dedup phụ thuộc hệ thống nhận. **Hàm ý:** durable approval là primitive có sẵn, tích hợp vẫn phải giải quyết commit đã xảy ra nhưng activity chưa có kết quả. [Temporal approvals guide](https://docs.temporal.io/guides/reliable-document-approvals)

### C27 — Restate

**VERIFIED FACT · cao.** Harness journal khi `execute` thành công, có stable `callId` qua retry và cancellation `signal`. Docs nêu crash trước journal vẫn re-execute ngay cả khi tắt retry theo lỗi, đề xuất dùng composite key cho external writes. Engineering blog 02/02/2024 mô tả khó khăn khi replay qua phiên bản code khác. **Giới hạn:** key chỉ có hiệu lực nếu phía ghi nhận/đối chiếu nó trong phạm vi phù hợp. **Hàm ý:** chọn Restate chỉ khi cần workflow lâu và nhiều bước, giữ semantics intent/receipt ở ứng dụng. [Harness tools](https://docs.restate.dev/harness/tools) · [Replay và phiên bản](https://restate.dev/blog/solving-durable-executions-immutability-problem)

### C28 — Stripe

**VERIFIED FACT · cao.** API v1 lưu status/body của request đầu đã bắt đầu thực thi kể cả 500 và so parameters; key có thể được loại sau ít nhất 24h. API v2 mô tả retry work chưa hoàn tất với ngữ nghĩa khác. **Giới hạn:** tài liệu Stripe mô tả API Stripe, không mở rộng bảo đảm sang mọi downstream hoặc mọi thời gian. **Hàm ý:** định nghĩa business key, phạm vi và retention, kèm xác minh kết quả riêng. [API idempotency](https://docs.stripe.com/api/idempotent_requests)

### C29 — PostgreSQL

**VERIFIED FACT · cao.** Tài liệu isolation mô tả Read Committed, Repeatable Read và Serializable, có thể phải thực thi lại giao dịch khi serialization failure. **Giới hạn:** isolation chỉ bao phủ những tài nguyên nằm trong DB transaction đó. **Hàm ý:** thực hiện atomic write và receipt trong DB chung ở simulator, thử fault ở ranh giới API bên ngoài tách riêng. [Transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)

### C30 — AWS Step Functions

**VERIFIED FACT · cao.** `StartExecution` Standard idempotent nếu cùng name/input với một execution đang chạy, có quy tắc riêng khi đóng hoặc input khác. EXPRESS không có cam kết tương tự ở API này. **Giới hạn:** workflow-start dedup không phải dedup bước ghi ERP. **Hàm ý:** định nghĩa riêng event ID, retry invocation ID và business operation ID. [StartExecution](https://docs.aws.amazon.com/step-functions/latest/apireference/API_StartExecution.html)

### C31 — Synthflow

**VERIFIED FACT · cao.** Real-Time Booking có lookup slot và xác nhận giữa cuộc gọi, Cal.com có links quản lý, hướng dẫn có follow-up lấy/sửa booking. **Giới hạn:** tài liệu không xác nhận CAS hay recovery khi cut-off. **Hàm ý:** demo booking đơn giản có nhiều sản phẩm thay thế. [Real-Time Booking](https://docs.synthflow.ai/create-a-real-time-booking-action)

### C32 — Hamming

**VERIFIED FACT · cao về phương pháp công bố, trung bình về nguồn trải nghiệm tự báo cáo.** Bài 18/11/2026 đề xuất mock/sandbox, typed arguments, thứ tự tool và terminal backend state. Nêu kịch bản distractor khi có một thực thể nhiễu xuất hiện sát thời điểm ghi. **Giới hạn:** vendor testing, không phải nghiên cứu độc lập về tần suất lỗi và bản thân bài không cung cấp cơ chế chặn production. **Hàm ý:** bộ test phải có fault injection tái lập và asserts vào lịch cuối. [Testing voice agent workflows](https://hamming.ai/resources/testing-voice-agent-tool-call-workflows)

### C33 — Microsoft Copilot Studio

**VERIFIED FACT · cao.** Tool có thể dùng connection theo người dùng, nhắc kết nối đúng account và thử lại nếu chưa có. **Giới hạn:** đăng nhập công cụ không thiết lập danh tính PSTN hoặc nghiệp vụ theo resource trong thiết kế VTE. **Hàm ý:** delegation theo người dùng đã có sẵn trên platform doanh nghiệp. [Configure user authentication for tools](https://learn.microsoft.com/en-us/microsoft-copilot-studio/configure-enduser-authentication)

### C34 — Dialogflow CX

**VERIFIED FACT · cao.** Khi webhook timeout hoặc lỗi thoáng qua, Dialogflow CX tự thử lại một lần. Hai lượt có thể làm tổng thời gian gần gấp đôi timeout từng lượt. **Giới hạn:** response timeout chưa cho biết effect. **Hàm ý:** đưa retry xung đột với playback và đã ghi nhưng mất ACK vào benchmark. [Webhooks](https://docs.cloud.google.com/dialogflow/cx/docs/concept/webhook)

### C35 — Inngest

**VERIFIED FACT · cao.** Completed steps cho kết quả đã lưu. Người triển khai cần đáp ứng trường hợp effect bên ngoài thành công trước khi Inngest ghi kết quả step bằng idempotency hoặc lookup trước khi retry. **Giới hạn:** hướng dẫn không tự thêm dedup vào ứng dụng nhận ghi. **Hàm ý:** journal ≠ kết quả nghiệp vụ được xác minh. [Durable execution best practices](https://www.inngest.com/docs/durable-execution/best-practices)

### C36 — Cartesia

**VERIFIED FACT về định vị · trung bình.** Trang field service mô tả xác thực phạm vi phục vụ, lookup availability, đặt lại lịch và mở work order qua webhook kết nối dispatch API. **Giới hạn:** đây là template/use case, chưa cung cấp khách hàng và semantics lỗi ở API ngoài. **Hàm ý:** hướng field-service chung cũng có sản phẩm thay thế. [AI dispatch for field service](https://www.cartesia.ai/use-cases/ai-dispatch)

### C37 — ClearWire

**VERIFIED FACT về hồ sơ · cao, triển khai tự báo cáo · trung bình.** Devpost 06/12/2026 mô tả demo Twilio ConversationRelay PSTN/WebRTC, state machine Python giữ gate, barge-in và receipt digest liên kết Twilio SID. Tác giả mô tả bước xác minh dữ liệu trước khi cho phép payout. **Giới hạn:** nhóm nghiên cứu không gọi line, không kiểm repo và không kiểm payout thật. Digest chứng minh dữ liệu cụ thể chỉ khi có nguồn đối chiếu và cách xác minh. **Hàm ý:** tuyên bố độc đáo dựa riêng vào “LLM hiểu, luật quyết định”, barge-in hoặc hash receipt sẽ trùng. [Devpost](https://devpost.com/software/clearwire) · [Video tác giả](https://www.youtube.com/watch?v=wXvIt_CIhII)

### C38 — Counter

**VERIFIED FACT về hồ sơ · cao, kết quả tự báo cáo · trung bình.** Devpost metadata 12/11/2026 mô tả voice shop bằng Twilio, readback, PayPal, dedup webhook theo event ID, optimistic locking, transactional outbox và đối soát. Benchmark được phân biệt mock gateway, sandbox và script tùy chọn trong hồ sơ, có ghi chú kiểm tra việc công bố report. **Giới hạn:** chưa tái chạy và chưa kiểm trạng thái các report. **Hàm ý:** payment-safe checkout đã là đối chứng về state machine, replay và reconciliation. [Devpost](https://devpost.com/software/counter-rtd91y)

### C39 — Paddle

**VERIFIED FACT về hồ sơ · cao, kết quả tự báo cáo · trung bình.** Devpost 12/12/2026 mô tả voice auction qua Twilio, resolve giá đã được nghe qua `tokensPlayed` và loại phrase tại thời điểm ngắt. Tác giả mô tả bug tìm thấy ở điện thoại thật và kiểm lại false bids trên tập nhỏ. **Giới hạn:** ca test tác giả, chưa tái chạy. **Hàm ý:** bind hành động vào giá/phrase đã phát và tình huống barge-in là tiền lệ ngay trong cuộc thi. [Devpost](https://devpost.com/software/paddle-zifj7t)

### C40 — Phản hồi người triển khai

**VERIFIED FACT về cuộc thảo luận · thấp về khả năng khái quát.** Reddit 05/06/2026 ghi nhận người dùng cần theo dõi booking status, confirmation và trường hợp hệ thống lịch khác nhau cùng sở hữu availability. **Giới hạn:** nhóm người dùng tự chọn, chỉ một thread, không có tỷ lệ lỗi hay dấu hiệu trả tiền. **Hàm ý:** trong phỏng vấn, hỏi hệ thống nào sở hữu lịch trước khi coi hai nguồn cùng ghi là yêu cầu mặc định. [Reddit thread](https://www.reddit.com/r/AI_Agents/comments/1txm2ik/ai_voice_assistant_that_schedules_appointments/)

### C41 — tellr

**VERIFIED FACT về repo · cao, hiệu năng tự báo cáo · trung bình.** Repo portfolio ghi transcript của hai recognizer, terms và approval, áp dụng deterministic rules trong fenced MongoDB transaction trước khi ghi receipt, đánh giá với oracle độc lập gồm ground truth, expected action và duplicate detection. Repo liên kết artifacts, nêu các trường hợp sai sót còn lại và khác biệt giữa dữ liệu tổng hợp và recordings. **Giới hạn:** đây là receipts MongoDB dùng mô phỏng, chưa cho thấy vận hành trên money movement, downstream dispatch hoặc callback khôi phục. Không tái chạy artifacts. **Hàm ý:** VTE không tuyên bố là giải pháp đầu tiên xác minh agreement tại commit hoặc chấm receipt theo independent truth. [Repo, kiến trúc và artifacts](https://github.com/chrislazar25/tellr)

### C42 — stopbench

**VERIFIED FACT về repo · cao, kết quả tự báo cáo · trung bình.** Repo của cùng tác giả cung cấp runners, JSONL và thao tác `tables.py`, mô tả lượt 22/10/2026 gồm trước send, in-flight và sau commit rồi đối chiếu với fake ledger. So sánh Pipecat, LiveKit và triển khai thử các framework khác. **Giới hạn:** runner phần lớn scripted, ledger thử nghiệm, kết quả phụ thuộc phiên bản và cách gửi interruption. Repo không phải benchmark của nghiên cứu này. **Hàm ý:** dùng làm tiền lệ và ứng viên tái lập, bổ sung PSTN, sửa nhiều đối tượng, retry và callback trong một kịch bản kiểm soát. [Repo và dữ liệu](https://github.com/chrislazar25/stopbench)

### C43 — Telli

**VERIFIED FACT về changelog · cao.** Mục 26/10/2026 công bố agent hoàn tất authorized bookings, orders, callbacks và tool actions sau khi caller cúp máy. Mục cùng kỳ giới thiệu chạy code trong tool hoặc workflow node. **Giới hạn:** changelog không mô tả effect-level dedup, cơ chế xác thực khi gọi lại hay xử lý trạng thái commit chưa rõ. **Hàm ý:** tính năng “xong sau khi caller cúp máy” đã có. Xác nhận trạng thái và giao receipt qua một cuộc gọi mới cần chứng minh riêng. [Telli changelog](https://docs.telli.com/changelog)

### C44 — Twilio/AWS Blueprint

**VERIFIED FACT · cao.** Blueprint 25/11/2026 theo ngày UTC mô tả deterministic front door, caller verification theo cấp, scripted payment readback, gửi lại tool request một lần với cùng idempotency key, handoff và đưa kết quả vào conversation history. **Giới hạn:** Twilio nói rõ đây là mock bank với dữ liệu hư cấu và là reference demo. **Hàm ý:** phân quyền LLM khỏi lúc thực thi, xác minh caller và idempotent retry là tiền lệ công khai. Giá trị đề xuất nằm ở việc chứng minh trạng thái cuối của lệnh sửa nhiều đơn, sau xung đột và mất phản hồi. [Blueprint Twilio x AWS](https://www.twilio.com/en-us/blog/developers/tutorials/integrations/blueprint-voice-ai-agent-guardrails-twilio-aws)

## Mẫu giao diện Yardline · 23/12/2026

Các liên kết dưới đây trỏ đến ảnh hoặc luồng đã xem trong Mobbin. Đây là lựa chọn theo tác vụ của Yardline. Không có dữ liệu xếp hạng thị phần hay đánh giá độ tin cậy của nhà cung cấp. Chỉ xem những màn hình liên quan. Không phát hành ảnh Mobbin, logo hãng hoặc dữ liệu người dùng trong bản demo.

| Mẫu đã xem | Chi tiết quan sát và quyết định |
|---|---|
| [Cartesia](https://mobbin.com/sites/sections/f84356f3-5c58-4bde-9e9a-5b3515d14d6e) | Chọn trang giới thiệu có nền xanh, tiêu đề serif và hai thao tác trên cùng hàng. Màu RGB phổ biến nhất trong vùng nút chính của ảnh là 1, 78, 34. Chọn #014E22 cho Yardline. |
| [ElevenAgents](https://mobbin.com/flows/b2b7790e-7c56-495f-8d9d-8b92d2448546) | Giữ thanh điều hướng, hàng chỉ số và vị trí bảng chính. Dùng lịch giao và trạng thái sổ thay các chỉ số chi phí thiếu dữ liệu. |
| [Vapi](https://mobbin.com/flows/425594d2-6a44-4f67-bbe0-fae34d4f43f2) | Danh sách phiên có nhãn kết quả. Chỉ hiện mã rút gọn, không hiện số điện thoại. |
| [Quo](https://mobbin.com/screens/059586d9-7bc8-47dd-b3e5-2a4d9c16e3ad) | Hội thoại bên cạnh thông tin liên quan, áp dụng cho minh họa cuộc gọi. |
| [Dialpad](https://mobbin.com/screens/b7d1b149-5b31-4c7b-987a-48c90098eb42) | Nhiều thao tác khởi tạo. Bản hướng dẫn của Yardline chỉ có một luồng đổi lịch. |
| [Front](https://mobbin.com/screens/93a5528b-ea4d-459d-95df-a967881c4874) | Hộp thư nhiều cột. Thu gọn sự kiện theo phiên để dùng trên điện thoại. |
| [Intercom](https://mobbin.com/screens/c9b71ba0-6b38-4aeb-96e4-26e9f9a8cab1) | Khung nhập trống phù hợp khi có chatbot. Demo dùng thao tác theo bước để không mời nhập dữ liệu thật. |
| [Calendly](https://mobbin.com/screens/e3f89af4-9711-4a76-b0ed-7d31bd33920f) | Dùng khung giờ đọc nhanh và tên địa điểm. Phân biệt giờ trống, đã có đơn và không khả dụng. |
| [Attio](https://mobbin.com/screens/4adb35f8-087c-4123-90f1-da4620dbe159) | Nhãn nhóm trong thanh điều hướng và vùng thông tin chính thoáng. |
| [Otter AI](https://mobbin.com/screens/aeb8b216-b50d-4520-a779-eb87a2c07a0e) | Lịch và hoạt động trên cùng trang. Bỏ thao tác ghi âm trong bản công khai. |
| [Voiceflow](https://mobbin.com/sites/sections/5a1a4f1d-10db-4f12-8f3b-e47f9fafff1f) | Đã thử trang giới thiệu kiểu này trước khi chọn Cartesia. Giữ ảnh minh họa xe trộn do AI tạo ở phần kịch bản tương tác. |

### Bổ sung giao diện và giọng nói · 23/12/2026

MCP Mobbin cung cấp các ảnh web và luồng tham chiếu sau. Chỉ dùng cấu trúc thao tác. Trang dùng ảnh và nội dung riêng cho Yardline.

* [Grok](https://mobbin.com/sites/sections/a8d43438-943f-4b9f-9642-18bb0d9b3f9d?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) và [PlayAI](https://mobbin.com/sites/sections/2725f4b1-9618-4f61-ac93-d10c300122b8?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) đặt thao tác thử giọng cạnh hình sản phẩm. Bản mới cho nghe ngay trên ảnh công trường.
* [Otter AI](https://mobbin.com/screens/d770d880-e9c3-4b63-a009-a568d821aff3?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) và [ElevenLabs](https://mobbin.com/screens/0ce2e993-4b26-4e04-bfeb-ac0a44dc226c?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) cho thấy phát âm thanh và lời từng bên. Yardline chỉ hiển thị kịch bản mẫu.
* [Vapi](https://mobbin.com/flows/544b0215-0db4-4ae9-8a20-c4cb885dabf8?tab=screens&utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) và [ElevenLabs](https://mobbin.com/screens/0789dbd3-fe46-4b20-8766-4d34449bf9ca?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) tách đầu vào thử với kết quả. Bản mô phỏng có 30 tổ hợp xác định trước.
* [Anchor](https://mobbin.com/sites/sections/977d5ff4-6788-4b46-84db-4a281538dba9?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) cho cấu trúc ví dụ dữ liệu bên cạnh giải thích, [Linear](https://mobbin.com/sites/sections/d6c2b93f-12e3-4d57-88c9-0753507e3abc?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) cho cách nhóm kiểm soát quyền và [V7](https://mobbin.com/sites/sections/bac4b9ac-b6a8-4f6e-bbc8-edf7e3fbc990?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) cho các nhóm điều hướng cuối trang. Không kế thừa chứng nhận hoặc khách hàng của các bên.

### Yardline · Tham chiếu Vapi nền sáng

Đối chiếu ngày 23/12/2026. [Trang chủ Vapi](https://vapi.ai/) tại 1440 px dùng thanh thông báo 40 px, thanh điều hướng 72 px, khối giới thiệu cao 620 px, chữ tiêu đề Avantt 80 px với chiều cao dòng 81,6 px. Bản Yardline đo cùng kích thước ba phần, đầu văn bản x 128 và bộ chọn tại y 549. Bản này dùng Manrope do chưa có tệp và quyền nhúng [Avantt](https://displaay.net/typeface/avantt). Ứng dụng dùng Inter. Các ảnh giao diện tối được chuyển sang giao diện sáng. Không dùng lại logo, tệp ảnh, video hay lời chứng thực của nhà cung cấp.

| Màn hình Mobbin đã xem | Hành vi áp dụng |
|---|---|
| [Vapi Assistants](https://mobbin.com/screens/f6b03c24-1c95-4e8f-b8c9-1260b1583121?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) | Thanh điều hướng 239 px, danh sách 266 px, khu vực cấu hình, chuyển thẻ và thử giọng. |
| [Vapi Voice Library](https://mobbin.com/flows/f2effd69-ad25-4e5d-a923-338758675d30?tab=screens&utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) | Tìm, nghe, dừng và chọn một giọng trong tám giọng sẵn có. |
| [Vapi Call Logs](https://mobbin.com/screens/fe07a1db-3fb1-45ed-ba5e-54aecdc9aed7?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) | Lọc kết quả, mở chi tiết, xuất JSON mẫu. |
| [Vapi Metrics](https://mobbin.com/screens/fbd362c9-f7fe-46a4-a8cf-bc676e25ffdc?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) | Bốn biểu đồ từ 24 cặp đo của dự án. |
| [Vapi Workflows](https://mobbin.com/flows/fbfd8808-914e-49d1-bcc3-b2b0203f32cc?tab=screens&utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) | Sơ đồ thực thi có chi tiết từng bước. Luồng phê duyệt cố định. |
| [Vapi Evaluations](https://mobbin.com/screens/de2ecd9a-738a-4333-b90b-3ce43a12ed14?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) | Chạy kiểm tra trạng thái, lọc và xuất kết quả. |
| [Vapi Tools](https://mobbin.com/screens/cea436b7-66d8-48e6-b6d5-3f2a4cfed022?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) | Đưa công cụ và kiểm thử sự kiện vào cùng sidebar. |
| [Vapi Phone Numbers](https://mobbin.com/screens/5ea9eb1c-22c7-46e5-b362-e0aa8d7c1a8a?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) | Chỉ tham khảo bố cục. Chưa cấp số, gọi ra hoặc lưu thông tin liên hệ từ web. |
