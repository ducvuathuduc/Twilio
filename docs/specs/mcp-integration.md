# Tích hợp MCP chỉ đọc cho PourShift

Subject: mcp-integration

**14/12/2026 · MCP 2025-11-25 · Demo cục bộ qua stdio**

MCP phục vụ đọc biên nhận xác minh cho client cục bộ được người vận hành khởi chạy. Lời gọi engine và adapter trực tiếp tiếp tục xử lý hội thoại, điều kiện xác nhận và commit. Server không đăng ký tài nguyên, prompt, backend tự sinh hay tool mutation. [Mã server](../../src/mcp.mjs) · [Kiểm thử stdio](../../tests/mcp.test.mjs)

```mermaid
flowchart LR
    Phone[Gateway và Relay] --> Engine[Engine và adapter ghi]
    Engine --> Ledger[(SQLite)]
    Client[Client MCP do operator mở] -->|stdio JSON-RPC| MCP[MCP chỉ đọc]
    MCP -->|revision và site scope| Ledger
```

## Khởi chạy và gọi công cụ

Client truyền command `node` và args `src/mcp.mjs` với thư mục làm việc là root repo hoặc đường dẫn đầy đủ. Operator đặt các biến sau cho riêng subprocess. Thiếu một biến hoặc cấu hình site ngoài `East`/`West` khiến server từ chối khởi động.

| Biến | Ví dụ nội bộ | Vai trò |
|---|---|---|
| `LEDGER_PATH` | `./pourshift.sqlite` | Đường dẫn tới một sổ SQLite tổng hợp đã tạo. Server mở `readOnly: true`, không tạo hoặc seed file. |
| `VTE_MCP_TENANT` | `synthetic-desk` | Nhãn desk do operator gắn với đúng file. Schema một sổ chưa chứa tenant ID. Operator chịu trách nhiệm ghép đúng file và nhãn trước khi khởi chạy. |
| `VTE_MCP_PRINCIPAL` | `judge` | Nhãn principal được quản lý tại lớp khởi chạy, chỉ dùng cho scope và audit nội bộ. |
| `VTE_MCP_SITES` | `East` hoặc `West,East` | Danh sách site được phép đọc. `get_receipt` không thể mở rộng danh sách. |

Dùng JSON-RPC UTF-8, mỗi dòng một message. Client gửi `initialize` với protocol, `capabilities`, `clientInfo`, rồi gửi `notifications/initialized` sau khi nhận phiên bản server. Nếu client hỗ trợ phiên bản 2025-11-25, `tools/list` trả đúng một capability có `readOnlyHint`. `tools/call` với `name: get_receipt` và `arguments: {"revision": 1}` tra đúng revision theo scope. `ping` trả kết quả rỗng. `structuredContent` gồm `status`, `id`, `site`, `oldHour`, `newHour`, `version`, `revision`, `committedAt` khi tìm thấy receipt. Client cũ có thể đọc bản JSON tương đương trong `content[0].text`. `unavailable` áp dụng giống nhau cho revision chưa có và revision ngoài site scope. [MCP Lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) · [MCP Transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) · [MCP Tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)

## Quyền, nguồn dữ liệu và bề mặt đưa vào model

- Authorizer là operator quản lý file và quyền OS của subprocess. Tenancy được xác định bởi một file, site scope còn kiểm phía server. Client không truyền principal, PIN, ledger path, quyền hoặc version mong muốn. Demo chưa triển khai OAuth, shared host TCP, credentials luân chuyển hoặc tenant routing động.
- Input chỉ chấp nhận positive safe integer `revision` và không có khóa bổ sung. Query bind tham số và chỉ đọc các cột công khai. Kiểm ranh giới chuẩn hóa trước khi công khai tool; một receipt ổn định chưa nói giờ hiện tại của đơn nếu có thay đổi khác. Nếu kết quả công cụ đưa vào LLM, Results là dữ liệu và được giới hạn trường theo scope của query.
- Budget hiện tại là 8 KiB mỗi frame, tối đa 1024 frame đến trong một subprocess, một receipt mỗi truy vấn, không có listing lịch sử hoặc paginated search. SQLite read có busy timeout 500 ms. Lỗi nội bộ tra cứu chỉ trả thông báo chung. Audit ghi principal, tenant, tên operation và kết quả tới stderr. Audit cục bộ chưa là sổ chống sửa, và client có thể bỏ qua stderr.
- Server dev nghiên cứu hoặc xử lý mã không chia quyền với subprocess này. Không gắn repo, web search, runtime shell hoặc callable eval như capability của agent sản xuất. Programmatic composition chỉ có ích khi client cần ghép lookup đã cấp quyền với dữ liệu khác. Chạy sandbox cho đoạn mã do model tạo sẽ thêm bề mặt quyền và độ trễ cho một thao tác tra cứu đơn, nên chưa được triển khai ở đây.
- Progressive discovery hiện là registry tĩnh nhỏ nhất cho scope được cấp. Nếu có thêm capability, lọc theo phase, principal và adapter trước khi route. Danh sách hoặc nội dung biến thiên cần lọc dữ liệu, pagination và audit riêng. Xem `readOnlyHint` như metadata cho client; quyền do SQLite read-only, phép truy vấn và scope kiểm phía server thực thi.

## Đo direct và MCP

Chạy `node benchmarks/adapter-mcp.mjs`. Harness tạo một receipt tổng hợp qua adapter thật trong thư mục tạm, chạy 12 lần làm nóng MCP, sau đó xen kẽ 128 truy vấn trực tiếp và 128 truy vấn qua subprocess. Cả hai đi qua đúng hàm đọc có scope và so receipt từng lần. Windows Node 22.23.5, lần quan sát ngày 14/12/2026.

| Chỉ số | Direct typed reader | MCP stdio |
|---|---:|---:|
| p50 | 0,261 ms | 0,808 ms |
| p95 | 0,672 ms | 1,464 ms |
| Nội dung receipt đã chọn | 172 byte | 172 byte |
| Tool catalog trong phép đo | 0 byte | 377 byte |
| Kết quả tool có cả data và bản JSON text | 172 byte | 428 byte |
| Wire round trip của lần cuối | 0 byte | 573 byte |

Khởi động subprocess, bắt tay và discovery mất 145,78 ms trong lần đo. Kích cỡ là byte UTF-8 serialize, không quy đổi thành token LLM. Chi phí context thực tùy client có nhập cả structured result và text hay chỉ chọn một bản. Direct không gửi catalog hay JSON-RPC qua transport. Kiểm thử không có truy cập mạng, remote client, inference, tải đồng thời, hay đo qua PSTN. Một sample run chưa mô tả độ lệch các máy. Dữ liệu cho thấy trực tiếp phù hợp đường giao dịch nóng, còn MCP phục vụ client cần khả năng phát hiện và đọc công cụ chuẩn. [Harness đo](../../benchmarks/adapter-mcp.mjs)
