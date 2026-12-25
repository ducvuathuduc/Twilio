# SDK và hợp đồng adapter VTE

Subject: integration-sdk

**14/12/2026 · Adapter contract v1 · Môi trường kiểm thử cục bộ**

Một ứng dụng cấu hình adapter lúc khởi tạo `Engine`. Mặc định giữ nguyên SQLite và API cũ `new Engine({path,pin,now,disable})`. Môi trường kiểm thử thứ hai dùng file JSON có schema `version: 1`, ghi thật qua hệ tệp, và tạo lại được engine từ cùng file sau khi đóng sạch. Cả hai do repo sở hữu, sử dụng dữ liệu tổng hợp; chưa có tích hợp CRM, ERP hoặc hệ thống nhà máy thực. [Engine](../../src/engine.mjs) · [Hợp đồng có kiểu](../../src/adapters/contract.mjs)

```js
import { Engine } from './src/engine.mjs'
import { JsonAdapter } from './src/adapters/json.mjs'

const adapter = new JsonAdapter(authorizedPath)
const engine = new Engine({ adapter, pin: configuredDemoPin })
// Gọi cùng Engine.step(event) với adapter SQLite mặc định.
// Engine.close() giải phóng adapter và quyền ghi cục bộ.
```

## Capability, quyền sở hữu và dữ liệu

Từ 17/12, adapter dùng với phiên thoại phải hỗ trợ `voiceRecovery()`, `beginVoiceRecovery(revision)`, `clearVoiceRecovery(revision)` và chặn `reserve(digest,{voice:true})` khi còn đối soát. Giữ số phiên bản manifest 1 cho hai adapter nội bộ. Tích hợp cũ ngoài repo chưa được kiểm tra với các phương thức mới. [Hành vi khi mất ACK](transaction-protocol.md) · [Test](../../tests/voice-recovery.test.mjs)

| Capability | API triển khai | Hợp đồng |
|---|---|---|
| Discover | `manifest` | Tĩnh từ code được tin cậy. `version: 1`, `name`, `ownership`, `capabilities`. Adapter khai báo hành vi thực tế. |
| Read | `read(site): Order \| undefined` | Trả bản sao `{site,hour,version,status}`. Site thuộc desk đã cấu hình; engine giữ quyền trước khi gọi adapter. |
| Preview | `available(hour): boolean` và `read` | Preview có thể hết hạn ngay khi trả về. `available` phải được kiểm lại ở điểm ghi. |
| Reserve | `reserve(digest): revision \| undefined` | Lưu dấu challenge theo digest duy nhất và trả revision tăng dần. Digest đã tồn tại trả `undefined`. Không công khai giá trị digest cho model. |
| Validate và execute | `execute(Approved, ExecutionOptions): Outcome` | Mọi adapter ghi phải kiểm revision mới nhất, deadline, phiên bản đơn, giờ trước, trạng thái và khả năng đặt giờ trong vùng commit. `Approved` chỉ do engine nội bộ tạo sau xác thực đúng challenge. Options clock và fault chỉ đến từ QA fixture. |
| Verify | Giá trị `committed` kèm `receipt` | Kiểm nguồn dữ liệu có thẩm quyền. Biên nhận gồm ID, dữ liệu trước/sau, version, revision và UTC. |
| Reconcile | `receipt(revision?): Receipt \| undefined` | Khi truyền revision, tra đúng giao dịch. Bỏ revision trả giao dịch mới nhất phục vụ UX Phase I. Caller và MCP phải kiểm quyền riêng. Kết quả rỗng một mình chưa giải quyết được kết quả chưa biết từ adapter ngoài đang xử lý. |
| Health | Mở kho và chạy synthetic contract test | Kiểm startup quyền đọc/ghi và consistency trong fixture. Production cần tách health của I/O, quyền đọc, quyền ghi và khả năng tra theo `executionId`. |

`Search`, `Compensate`, `Escalate` và subscriber không có trong manifest chạy thật. `Engine.step({type:'escalate'})` chỉ trả trạng thái cho UI/Relay, chưa có connector chuyển cuộc gọi. Config `path` là đường dẫn do ứng dụng nội bộ cung cấp, quyền từ tài khoản OS và PIN demo, không nhận đường dẫn hoặc chính sách từ mô hình. Phạm vi thực tế là một bàn synthetic, một ngày dịch vụ và hai site. Cấm tải adapter không tin cậy trong tiến trình. Đề xuất version tiếp theo dành cho adapter bất đồng bộ phải hỗ trợ `AbortSignal`, timeout, operation ownership và trả bằng chứng đối soát có thời hạn.

| Backend | Đồng nhất và độ bền | Phạm vi lỗi |
|---|---|---|
| `SqliteAdapter` | Schema Phase I nguyên vẹn, `.db` cũ còn phục vụ benchmark. `BEGIN IMMEDIATE` tuần tự hóa ghi; điều kiện version và unique slot trong SQL; cập nhật và receipt cùng commit. | Lượt ghi thứ hai có thể bận hoặc conflict. Trường hợp rollback đã xác định giữ dữ liệu cũ; sau mất ACK phải đọc lại theo revision. [SQLite transactions](https://sqlite.org/lang_transaction.html) |
| `JsonAdapter` | Một owner hợp tác bắt buộc bằng lock file `wx`. Ghi temp vào cùng thư mục, flush file, rename thay file rồi đọc lại bản ghi và receipt. `Engine` cùng API, không có `.db` SQL ở adapter JSON. | Dùng trên file cục bộ và đóng sạch. Không kiểm crash cứng/mất điện, fsync thư mục, client ngoài sửa file, khóa trên shared filesystem hay Windows process chết để lại lock. Quy trình thu hồi lock sau crash phải do operator xác minh owner đã dừng. |

Các kết quả `invalid`, `conflict`, `failed`, `unknown` giữ nguyên cho gateway. `committed` mang receipt có thể kiểm chứng. Lỗi I/O bất ngờ phải được giữ riêng với lỗi nghiệp vụ xác định, không suy ra dữ liệu đã cập nhật từ exception hay từ output ngôn ngữ. Với integration qua mạng, cùng `executionId` và payload chuẩn mới có thể retry nếu vendor hỗ trợ; thăm dò đọc hoặc chuyển người xử lý khi không đủ căn cứ. Khả năng chống ghi trùng xuyên một adapter bên ngoài không được suy ra từ liên tiếp hai code hoặc quy tắc local.

## Đối chiếu công nghệ tích hợp

| Mẫu | Bằng chứng và phạm vi | Quyết định VTE |
|---|---|---|
| Stripe, idempotency và kết quả bất định | API v1 có replay theo key, HTTP 500 cần đối soát vì hiệu ứng có thể đã xảy ra. Hành vi API v2 khác. [Advanced error handling](https://docs.stripe.com/error-low-level) | Lưu execution ID trước khi gửi. Ghi rõ cửa sổ hợp đồng và đường trạng thái có thẩm quyền. |
| Salesforce, REST theo external ID | Upsert xác định record bởi external ID, tạo hoặc cập nhật tùy tình trạng. Điều này chỉ mô tả endpoint record. [sObject Rows by External ID](https://developer.salesforce.com/docs/platform/api-rest/guide/resources-sobject-upsert.html) | Phân biệt định danh record và idempotency nghiệp vụ của một hành động. |
| SAP S/4HANA Cloud, Sales Order | Một số PATCH yêu cầu ETag trong `If-Match`, tài liệu ghi ngoại lệ theo entity. [Sales Order changes](https://help.sap.com/docs/SAP_S4HANA_CLOUD/03c04db2a7434731b7fe21dca77440da/97d39eea3dec42589b58cf48d2b04482.html) | Lấy khả năng theo đúng entity/endpoint. Preview có thể dùng ETag như precondition. |
| Odoo 19, JSON-2 | Mỗi request JSON-2 có giao dịch SQL riêng. Nhiều request độc lập không tạo phạm vi nguyên tử chung. [Odoo 19 External API](https://www.odoo.com/documentation/19.0/developer/reference/external_api.html) | Tìm server method có vùng giao dịch cần thiết, hoặc thiết kế lại quy trình nhiều bước. |
| Microsoft Dynamics, Dataverse ETag | Conditional retrieval/update sử dụng `If-Match` và `If-None-Match` tại endpoint hỗ trợ. [Conditional operations](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/webapi/perform-conditional-operations-using-web-api) | Khai báo update có precondition riêng với khả năng tra cứu hay retry. |
| Twilio webhook | Tài liệu webhook connection overrides có header phân biệt các lần thử. Phạm vi transport khác thao tác nghiệp vụ. [Twilio connection overrides](https://www.twilio.com/docs/usage/webhooks/webhooks-connection-overrides) | Xác thực ingress, gắn lease, dedupe tại transport, và giữ execution ID ở nghiệp vụ. |
| OpenAPI 3.1.1, 24/10/2024 | Mô tả HTTP API, schema, security và webhook. [OpenAPI 3.1.1](https://spec.openapis.org/oas/v3.1.1.html) | Sinh schema interface khi hợp đồng thật có sẵn. Tiếp tục kiểm hành vi auth, retry và commit bằng contract test. |
| Temporal, workflow bền | Activity retry cần thiết kế chịu lặp, đặc biệt khi mất phản hồi ghi kết quả Activity. [Activity Definition](https://docs.temporal.io/encyclopedia/activities/activity-definition) | Dùng khi cần orchestration nhiều bước và nhiều giờ, gắn cùng execution ID, đọc nguồn nghiệp vụ để xác minh. |
| Event streams và transactional outbox | Outbox gắn mutation và event record cùng giao dịch; consumer cần chịu nhận trùng. [AWS Transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) | Dùng cho sự kiện hậu commit cần gửi chắc chắn. Giữ readback trong path trực tiếp. |
| MCP 2025-11-25 | Tools hỗ trợ discovery, input schema, structured result. [MCP Tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) | Chỉ xuất tra receipt cục bộ có scope. Mọi write tương lai cần adapter, policy và confirmation gate tương đương. |

Các nguồn chính thức được kiểm ngày 14/12/2026. Độ tin cậy cao đối với hành vi API được mô tả tại trang liên kết. Không đo SLA, chi phí, quyền, paywall hay bộ cấu hình của tenant doanh nghiệp cụ thể. Với native SDK, ràng buộc version theo tài liệu; thử chính địa chỉ API và quyền thực tế trước pilot. Chọn API chính thức thay cho phụ thuộc giao diện web của nhà cung cấp.

## Contract test kit và công sức tích hợp

`node --test tests/adapters.test.mjs tests/order.test.mjs` dùng cùng pattern cho hai adapter. Thêm backend mới bằng cách triển khai `Adapter` rồi đăng ký constructor vào bộ contract test, giữ fixtures, oracle và trạng thái như cũ. Các ca hiện có kiểm read, proposal, commit, chống lặp, rollback trước publish, mất ACK mô phỏng và receipt qua mở lại sổ. Cần thêm test provider, scope và lease trước khi chạy adapter có quyền bên ngoài.

`node benchmarks/adapter-mcp.mjs` đo khởi tạo và commit đầu tiên bằng cùng mã nghiệp vụ. Một lần chạy Windows Node 22.23.5 đo 42,38 ms cho SQLite và 14,39 ms cho JSON. Mỗi backend có một mẫu thời gian, bao gồm I/O cục bộ. Thay backend chỉ đổi constructor đã cấu hình. Thời gian kỹ sư thiết kế và tích hợp vendor ở trạng thái NOT MEASURED.

## 23/12/2026 · Luồng sự kiện sau khi ghi

[Đầu đọc](../../src/receipt-store.mjs) mở kết nối SQLite chỉ đọc với danh sách công trường do người vận hành cấu hình. MCP giữ đúng một công cụ tra theo tham chiếu. [Chương trình xuất sự kiện](../../src/receipt-feed.mjs) là tiến trình riêng dùng chung lớp đọc. Ví dụ dưới đây chọn đúng sổ do lần chạy demo gần nhất tạo ra.

```powershell
npm.cmd run demo
$sample = (Get-Content -Raw -LiteralPath .samples/latest).Trim()
$env:LEDGER_PATH = (Resolve-Path -LiteralPath ".samples/$sample.sqlite").Path
$env:VTE_MCP_TENANT = 'sample'
$env:VTE_MCP_PRINCIPAL = 'reviewer'
$env:VTE_MCP_SITES = 'East'
node src/receipt-feed.mjs 0 25
```

Đối số đầu là revision cuối bên nhận đã lưu. Đối số sau là số dòng, từ 1 đến 100. Chỉ cấp dữ liệu đã có biên nhận. Revision bị bỏ qua sau hủy, rollback hoặc lọc quyền là hợp lệ. Dùng một cursor cho mỗi sổ và tập quyền cố định. Đổi phạm vi phải kiểm lại điểm bắt đầu. Lưu cursor sau khi phía nhận ghi bền vững. Nếu mất phản hồi, đọc lại cùng cursor.

Dùng trường chuẩn của [CloudEvents 1.0.2](https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/spec.md) với ID biên nhận và nguồn của bàn. [Bộ xử lý mẫu](../../src/dispatch-events.mjs) kiểm phiên bản, thời điểm trước thay đổi và ID gần nhất. Trùng ngay lập tức được bỏ qua. Sự kiện cũ hơn sau một phiên bản mới được đưa về đối soát. [Kiểm thử](../../tests/receipt-feed.test.mjs) bao phủ lặp, sai nguồn, mất ACK, rollback và giới hạn theo công trường. Để tích hợp ERP thật cần xác thực bên gửi, quyền trên từng sổ, lưu quyết định và cursor trong cùng giao dịch, cùng đường xử lý lỗi riêng theo vendor. Không coi ID trong payload là chứng cứ xác thực.
