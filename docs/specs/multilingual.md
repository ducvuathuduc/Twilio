# Locale và giao dịch xuyên ngôn ngữ

Subject: multilingual

**17/12/2026.** Staging dùng Media Streams. Tiếng Anh là trải nghiệm chính, ES và VI vẫn thử nghiệm. Hỗ trợ yêu cầu lặp lại bằng mã mới, hỏi riêng tên hoặc giờ, menu chọn đơn và giờ, tùy chọn chờ lâu hơn và đọc chậm hơn. Những khả năng này đã kiểm bằng test, chưa xác minh người nghe theo vùng. Cấu hình riêng có thể dùng Nova-3 để nhận dạng tiếng Việt. [So sánh trên cùng byte](../evidence/voice/cartesia.md) · [SDK thoại](audio-pipeline.md) · [Tập câu mới](../evidence/language/models.md). Phần Relay bên dưới mô tả đường Conversation Relay thay thế.

**Phạm vi** Một sổ mẫu Mỹ, ngôn ngữ hội thoại có thể đổi. Chưa có ngôn ngữ nào đạt chuẩn production. [Ma trận provider](../references/language-capabilities.md) tách khả năng TTS, STT ổn định và preview. [Đánh giá](../evidence/language/evaluation.md) đo transcript. Không dùng quốc tịch hoặc số điện thoại để suy đoán ngôn ngữ.

| Biến | Quy tắc của bản trình diễn |
|---|---|
| Ngôn ngữ và locale | [Packs](../../src/locales.mjs) gồm en-US, es-US và vi-VN. Bắt đầu en-US. Nói riêng “Spanish”, “Español”, “Vietnamese”, “Tiếng Việt” hoặc “English” để đổi. [Gateway](../../src/server.mjs) khai báo Language trong TwiML, phát lệnh language thay TTS và STT cho lượt mới. Đã kiểm frame trên loopback. |
| Desk, ngày và múi giờ | US, America/Phoenix là quy ước thử. Fixed day và 24h integer trong sổ, timestamp ISO UTC cho receipt. Không nhận “tomorrow”, ngày số mơ hồ hoặc múi giờ khác. Giờ đọc tiếng Anh AM/PM, ES và VI 24h. |
| Đơn hàng và lượng | Tên West/East là mã mẫu không dịch. Đơn vị tham chiếu yd³. Không đổi sản lượng, không nhận thêm m³, yards, phụ phí hoặc thay thiết kế cấp phối. Khi mở rộng phải có value + unit, xác minh dấu thập phân và quy tắc làm tròn theo ERP trước chuyển đổi. |
| Tiền tệ, địa chỉ, số gọi, địa bàn | USD chỉ trong mô hình chi phí. Không thao tác giá, thẻ, số điện thoại hoặc đổi địa chỉ. Không suy ra quyền kinh doanh hay pháp lý khi đổi locale. |
| Giọng và phát âm | Mặc định provider cho từng locale qua TwiML. English là ưu tiên. Kiểm riêng West/East, mã, noon, 13/14, cách phát âm thanh điệu và ngắt giữa các chữ số. Chưa có từ điển phát âm hoặc thử giọng vùng miền bản ngữ. |

```mermaid
sequenceDiagram
  participant U as Caller
  participant R as Relay
  participant E as Engine
  U->>R: Move West to noon
  R->>E: propose West 12
  E-->>R: reference 1
  U->>R: Español
  R->>E: revoke pending
  R-->>U: language es-US and new guidance
  U->>R: El otro a la una de la tarde
  R->>E: propose East 13 with fresh revision
  U->>R: DTMF after playback
  R->>E: check and commit
  U->>R: Tiếng Việt then *2#
  R->>E: authorized receipt lookup
  E-->>U: East 11 to 13
```

[Session test](../../tests/runtime.test.mjs) đi qua các bước trên với model fixture. [Signed loopback](../../tests/gateway.test.mjs) kiểm chuyển ngữ qua WSS mô phỏng. Đổi locale không đặt lại xác thực, không chuyển tenant hoặc quyền, cũng không mang sang mã cũ. Sau gọi lại luôn bắt đầu xác thực mới. Một số hướng dẫn PIN và lỗi vẫn là tiếng Anh. Nhận diện trong cùng lượt dựa vào từ vựng kết hợp, STT tự chuyển ngữ chưa được bật.

**Gate từng locale.** Đánh giá độc lập từng phương ngữ và nhóm switching, ≥95% trạng thái đúng ở ca thường, ≥90% sửa đúng, không sai quyền hay ghi lặp, kiểm lời đọc mã, chất lượng người bản ngữ, chữ số/giờ và hỗ trợ khi lỗi. Chỉ mở địa bàn sau khi xác minh điều kiện số điện thoại, nơi xử lý dữ liệu, lưu giữ và đồng ý. ES và VI chỉ nên xuất hiện với nhãn thử nghiệm. FR, JA, ZH và HI dừng ở nghiên cứu tài liệu.

## II.6

The gateway advertises en-US, es-US and vi-VN in TwiML. It sends language settings on a supported explicit switch and restores the last locale on an eligible reconnect. A switch cannot restore a pending approval. A redial starts in English. [Signed reconnect checks](../../tests/gateway.test.mjs) and [cross-language receipt verification](../../tests/journey.test.mjs) are synthetic. [Audio results](../evidence/voice/cartesia.md) do not support a production claim for Vietnamese. Keep English primary and do not equate a language identifier with native comprehension.
