# Vòng chọn sản phẩm Voice Transaction Engine

**Quyết định ngày 13/12/2026.** Chọn **PourShift**, trợ lý điện thoại cho bàn điều phối bê tông trộn sẵn tại Mỹ. Một người gọi đã xác thực được đề nghị dời **một đơn đang chờ** sang một khung trống trên **cùng ngày phục vụ cố định** của bản demo. Trọng tâm là xử lý sửa ý, xác nhận đúng phiên bản, ghi có điều kiện và tìm lại kết quả khi mất phản hồi. Bản demo ghi sổ đơn với dữ liệu tổng hợp. Pilot đầu tiên chạy song song để đối chiếu với dispatcher, chỉ quan sát và đề xuất. Các thao tác về lấy hàng, lượng, cấp phối, phí và trộn nằm ngoài phạm vi.

Ba vòng sử dụng đầu vào riêng của nhóm cuộc thi, thị trường, đối thủ, khám phá nghiệp vụ, giao thức và QA. Hình thái ứng viên, giá trị, rủi ro, ước lượng công sức và điểm là nhận định nghiên cứu. Dẫn chứng công khai cho biết workflow và đối thủ nào đã được mô tả. Chưa có mức sẵn sàng trả tiền, quyền ghi API thương mại hoặc kết quả benchmark dùng để xếp hạng. [Luật và khả năng Twilio H04–H11](../references/sources/competition.md) · [Khám phá nghiệp vụ D01–D27](../references/sources/discovery.md) · [Đối thủ C01–C40](../references/sources/competitors.md)

Các đề xuất độc lập ban đầu gồm RouteChange và JobClose từ nhóm cuộc thi, xác nhận điều độ theo phiên bản và biên bản lệch hàng từ nhóm giao thức, đổi lịch kho và AfterCall từ nhóm đối thủ, giao lại B2B và đổi lịch hiện trường từ nhóm thị trường, trả thiết bị thuê và đổi lịch kho từ QA, PourShift và sửa đơn trước cutoff từ nhóm khám phá nghiệp vụ.

## Vòng 1 · 16 ý tưởng

Mức chi phí tương đối dùng cho lát cắt demo. **Thấp** gồm một số điện thoại/luồng thoại và một mô hình dữ liệu nhỏ. **Vừa** thêm ghi có điều kiện hoặc đối soát qua nhiều phiên và một adapter. **Cao** cần nhiều phía, nhiều hệ thống ghi, dữ liệu nhạy cảm hoặc giả lập chuyên ngành sâu. Chi phí vận hành thực tế còn tùy phút thoại, mô hình, số lượt thử lại, lượng người đối soát và chi phí tích hợp.

### 01 · PourShift · Dời khung giao bê tông trộn sẵn

- **Nỗi đau và đối tượng.** Dispatcher và quản lý điều vận nhà cung cấp nhận cuộc gọi đổi giờ trong khi phải tôn trọng năng lực trạm/xe và mốc chốt. Khi đã trộn, quyết định sai có thể tốn tài nguyên và làm trễ công trình.
- **Lợi thế thoại và cải tiến.** Khách đã gọi bàn điều phối để thay đổi. Đề xuất có phiên bản, xác nhận thao tác bằng mã bàn phím ngắn dùng một lần, ghi có điều kiện và đọc kết quả từ sổ đơn.
- **Đối thủ và Twilio.** Command Alkon có portal, Sysdyne công bố Co-Pilot ở mức PoC và OpenMalo mô tả giải pháp xác nhận qua thoại. Twilio PSTN và Conversation Relay cung cấp cuộc gọi, tín hiệu ngắt lời, bàn phím và phiên gọi lại.
- **MVP và khoảnh khắc demo.** Một ngày phục vụ, đơn ở trạng thái pending, một khung trống. Người gọi đổi từ West sang East, xác nhận mã mới, mất phản hồi sau ghi, gọi lại lấy đúng biên nhận. CLI đọc một lần tăng phiên bản ở East và West giữ nguyên.
- **Giá trị, rủi ro, chi phí.** Giả thuyết giảm chép lại và sai khung dẫn đến làm lại. Rủi ro nhận nhầm tên công trình, lịch thay đồng thời và không có quyền ghi vào hệ thống điều phối. Demo vừa, pilot tích hợp cao.
- **Bằng chứng cần và lý do có thể thất bại.** Log cuộc gọi, tần suất sửa sát giờ, khả năng CAS/đối soát, thời gian xác nhận và mức trả pilot. Portal/dispatcher có thể xử lý đủ tốt hoặc lượng ngoại lệ ít. [D01–D13](../references/sources/discovery.md#ready-mix-concrete-tại-hoa-kỳ) · [C18–C22](../references/sources/competitors.md)

### 02 · Sửa đơn cung ứng cho nhà hàng trước giờ chốt

- **Nỗi đau và đối tượng.** Quản lý nhà hàng sửa đơn giao sáng hôm sau trong giờ phục vụ. Bên phân phối phải biết đơn do portal hay EDI tạo, đã soạn hay chưa và ai có quyền sửa.
- **Lợi thế thoại và cải tiến.** Bếp trưởng hoặc người nhận hàng có thể báo sửa khi đang làm việc. Gom SKU, quy cách và số lượng vào phiên bản xác nhận. Kiểm tồn và trạng thái ERP ngay trước ghi.
- **Đối thủ và Twilio.** Choco VoiceAgent đã mô tả đặt qua thoại, kiểm hàng và gửi ERP. Sysco và Dawn có portal với điều kiện cutoff. Twilio nhận cuộc gọi và chuyển dispatcher nếu đơn đã khóa.
- **MVP và khoảnh khắc demo.** Chỉ cho đổi lượng của một dòng trước cutoff trong ERP mô phỏng. Hai SKU có tên gần nhau. Xác nhận ban đầu hết hiệu lực, sau đó ERP khóa đơn và không xuất biên nhận thành công.
- **Giá trị, rủi ro, chi phí.** Có thể giảm hàng soạn lại và thiếu hàng, nhưng tồn, quy cách đóng gói, nguồn EDI và quyền ERP khác giữa nhà phân phối. Demo vừa, thương mại cao.
- **Bằng chứng cần và lý do có thể thất bại.** Có buyer giữ ERP, một nhóm SKU đủ volume, dữ liệu cutoff và tồn đáng tin cậy. Portal hoặc Choco có thể xử lý ca đủ tốt, hoặc EDI cấm ghi dù người dùng xác nhận. [D17–D21](../references/sources/discovery.md) · [C23](../references/sources/competitors.md#c23--choco-voiceagent)

### 03 · Đổi lịch cửa kho

- **Nỗi đau và đối tượng.** Dispatcher kho và hãng vận tải cần đổi lịch khi xe trễ, PO đổi ngày hoặc slot khác chiếm mất. Lịch không khớp gây chờ, gọi lại và phát sinh e-mail.
- **Lợi thế thoại và cải tiến.** Người điều phối thường đang xử lý trễ qua điện thoại. Gắn xác nhận của hãng xe với PO, cửa kho và phiên bản slot. Ghi ở bên sở hữu lịch rồi trả kết quả.
- **Đối thủ và Twilio.** Opendock tự đặt qua portal, Flexbone đã mô tả tự động gọi và ghi lịch TMS, Loadsmart quản hẹn kho. Twilio vào đường gọi hiện có, chuyển người khi kho chưa cấp quyền hoặc thiếu PO.
- **MVP và khoảnh khắc demo.** Một kho, một PO, đổi sang một trong các slot đã mở. Mô phỏng một writer khác lấy slot sau khi đọc lại, và kho từ chối thao tác cũ.
- **Giá trị, rủi ro, chi phí.** Có thể giảm số cuộc trao đổi và thời gian xếp lịch. Detention có nhiều nguyên nhân ngoài điều độ. Chủ kho, carrier và người trả phí có thể khác nhau. Demo vừa, tích hợp liên bên cao.
- **Bằng chứng cần và lý do có thể thất bại.** Time stamps, lý do chờ, tỷ lệ kho/contact dùng thoại và một buyer có quyền ghi lịch. Portal hoặc e-mail có thể ít ma sát hơn. [D14–D16](../references/sources/discovery.md) · [C24–C25](../references/sources/competitors.md)

### 04 · Đổi lịch công việc kỹ thuật tại hiện trường

- **Nỗi đau và đối tượng.** Trưởng điều phối bảo trì phải ghép cửa sổ khách, kỹ năng, vị trí và linh kiện đã giữ. Việc đổi lịch thủ công có thể dẫn đến cử sai người hoặc đi hai lần.
- **Lợi thế thoại và cải tiến.** Người nhận dịch vụ có thể giải thích điều kiện vào công trình khi đang gọi. Engine xác nhận một lệnh trước khi giữ suất kỹ thuật viên đủ điều kiện và ghi lịch.
- **Đối thủ và Twilio.** ServiceTitan có Dispatch Pro, Kakao có ca hẹn dịch vụ đô thị, IVRy có luồng hẹn/chuyển người. Twilio nhận hotline có gián đoạn, bàn phím xác nhận và chuyển dispatcher.
- **MVP và khoảnh khắc demo.** Một work order, hai ca. Ca sớm thiếu người đủ skill, bot gợi đúng ca sau, ghi rồi trả mã công việc để desk theo dõi.
- **Giá trị, rủi ro, chi phí.** Giả thuyết giảm lần cử hụt và thời gian desk. Calendar API có thể phản ánh giờ trống mà thiếu skill hoặc linh kiện. Chi phí vừa đến cao.
- **Bằng chứng cần và lý do có thể thất bại.** Dữ liệu có quyền về ca thiếu kỹ năng/linh kiện và chi phí chuyến làm lại. Đơn vị nhỏ có thể chỉ cần SMS/web, đơn vị lớn có thể dùng incumbent. [D22–D23](../references/sources/discovery.md) · [G09–G13](../references/sources/regions.md)

### 05 · AfterCall · Đối soát giao dịch sau cuộc gọi

- **Nỗi đau và đối tượng.** Trưởng QA contact center khó phát hiện transcript/CRM ghi “đã đổi” trong khi đích chưa đổi hoặc đổi đối tượng khác.
- **Lợi thế thoại và cải tiến.** Robot phải đọc trạng thái thoại, hành động tool và kết quả hệ thống theo thời gian. Ghép bằng mã tác vụ/đối tượng, phân biệt sai, đúng và thiếu chứng cứ.
- **Đối thủ và Twilio.** Hamming và Cekura là đối chứng QA. Twilio cung cấp kênh thoại và các sự kiện cuộc gọi, sự kiện nghiệp vụ lấy từ hệ thống gốc theo quyền cấp riêng.
- **MVP và khoảnh khắc demo.** Một nguồn cuộc gọi và một hệ thống đơn sandbox. Detector mở ca review khi bot nói “đã đổi” mà bản ghi nguồn còn nguyên.
- **Giá trị, rủi ro, chi phí.** Giảm rà soát thủ công và phát hiện bỏ sót. Rủi ro giả dương, retention, quyền đọc hai bên. Demo vừa.
- **Bằng chứng cần và lý do có thể thất bại.** Ghép được cuộc gọi có nhãn với khóa nghiệp vụ, precision/recall hữu dụng và thời gian QA tiết kiệm. Dữ liệu có thể không ghép được; phiên bản hậu kiểm có lợi thế realtime yếu cho cuộc thi. [C01, C32](../references/sources/competitors.md) · [H04, H15](../references/sources/competition.md)

### 06 · RouteChange · Đổi điểm dừng đang điều phối

- **Nỗi đau và đối tượng.** Tài xế và bàn điều độ cần xử lý điểm giao thay đổi khi lộ trình đã phát hành. Sửa sai điểm hoặc hủy muộn có thể làm lệch nhiều giao hàng.
- **Lợi thế thoại và cải tiến.** Điều phối xử lý trường hợp đã phát sinh qua điện thoại, ưu tiên caller ở nơi an toàn. Chỉ cập nhật stop có phiên bản đúng, kiểm trạng thái và trả biên nhận cho bên yêu cầu.
- **Đối thủ và Twilio.** HappyRobot, FleetWorks và Cainiao đã công bố tự động hóa thoại logistics. Dùng Twilio nhận cuộc gọi, gửi kết quả hoặc bàn giao cho điều độ.
- **MVP và khoảnh khắc demo.** Chỉ một điểm chưa đóng. Caller tự sửa mã stop, một phiên cập nhật đồng thời khiến bản ghi cũ bị từ chối.
- **Giá trị, rủi ro, chi phí.** Giả thuyết giảm chạy nhầm/chuyến rỗng; ảnh hưởng cả tuyến khó suy ra nếu không đọc TMS. Demo vừa, tích hợp cao.
- **Bằng chứng cần và lý do có thể thất bại.** Điều phối xác minh quy tắc tuyến, quyền actor, failure case thường gặp và mức giảm làm lại. TMS hoặc ứng dụng thông báo cho tài xế có thể giải quyết hết ca. [C16–C17](../references/sources/competitors.md) · [G04–G05](../references/sources/regions.md)

### 07 · JobClose · Kết thúc công việc bằng cuộc gọi

- **Nỗi đau và đối tượng.** Đội dịch vụ và giám sát phải đổi trạng thái, ghi thiếu vật tư và lập phiếu tái khám trước khi rời hiện trường.
- **Lợi thế thoại và cải tiến.** Kỹ thuật viên tóm tắt việc đã làm khi rảnh tay, engine kiểm điều kiện đóng và xác nhận lệnh công việc theo phiên bản.
- **Đối thủ và Twilio.** Phần mềm quản lý công việc và dispatch như ServiceTitan đã nắm hồ sơ. Twilio cung cấp số nội bộ, bàn phím xác nhận và đường gọi lại.
- **MVP và khoảnh khắc demo.** Một lệnh bảo trì, một tiêu chí bàn giao, một lý do cần quay lại. Người gọi sửa “đã xong” thành “thiếu linh kiện”, hệ thống giữ hồ sơ mở và thêm yêu cầu kiểm tra.
- **Giá trị, rủi ro, chi phí.** Giảm nhập liệu trở lại văn phòng, nhưng ghi bằng thoại thiếu ảnh hoặc chữ ký. Demo vừa.
- **Bằng chứng cần và lý do có thể thất bại.** Đo lỗi đóng sớm và thời gian nhập tại hiện trường, đánh giá nhu cầu bằng chứng vật lý. Biểu mẫu trên app có thể vừa nhanh vừa đầy đủ hơn. [D23, D26](../references/sources/discovery.md)

### 08 · Điều độ xác nhận hai phía

- **Nỗi đau và đối tượng.** Broker ghép tải, tài xế và người gửi có thể mỗi bên hiểu một cửa sổ hoặc một chuyến khác nhau.
- **Lợi thế thoại và cải tiến.** Gọi hai bên đang phân tán. Chỉ hiệu lực khi cả hai xác nhận cùng một mã phiên bản trước hạn giữ chỗ.
- **Đối thủ và Twilio.** Cainiao có ca tìm xe/xác nhận hai phía. HappyRobot và FleetWorks tham gia tự động hóa giao tiếp vận tải. Twilio nối hai cuộc gọi được phép và đưa hai xác nhận về cùng hồ sơ.
- **MVP và khoảnh khắc demo.** Hai phiên gọi vào test, một job. Khi hãng vận tải đổi giờ, phê duyệt cũ của người gửi hết hiệu lực. "Đã ghép" chỉ xuất hiện sau vòng xác nhận mới.
- **Giá trị, rủi ro, chi phí.** Có thể giảm số cuộc truy đồng thuận. Rủi ro cuộc gọi không bắt máy, tranh chấp trách nhiệm và trạng thái giữ chỗ quá hạn. Chi phí cao.
- **Bằng chứng cần và lý do có thể thất bại.** Tần suất hai bên hiểu khác, quyền giữ slot, tỷ lệ bắt máy và đối chứng incumbent. Nền tảng ghép tải đã có mạng mới là tài sản cạnh tranh. [G04](../references/sources/regions.md) · [C16–C17](../references/sources/competitors.md)

### 09 · Biên bản lệch nhận hàng qua thoại

- **Nỗi đau và đối tượng.** Nhân viên nhận hàng tại bến phát hiện sai kiện/lô và cần ghi khác biệt có truy vết trước khi người giao rời đi.
- **Lợi thế thoại và cải tiến.** Nhân viên đọc mã và đếm khi kiểm hàng. Ghi sự kiện sai khác bổ sung có tham chiếu đến biên nhận gốc, yêu cầu đọc lại mã hàng/kiện.
- **Đối thủ và Twilio.** SAP EWM và tiêu chuẩn GS1 có công cụ nhận, đảo và sửa sự kiện. Twilio nhận cuộc gọi desk kho, chuyển ca mã chưa rõ cho quản lý.
- **MVP và khoảnh khắc demo.** Một PO, hai dòng. Sau khi nói nhầm số lượng, nhân viên sửa trong cùng phiên. Quan sát một biên bản chênh lệch được ghi, không tự điều chỉnh tồn.
- **Giá trị, rủi ro, chi phí.** Có thể giảm gõ lại và tranh chấp ngắn hạn. Tiếng ồn, quét mã có thể vượt thoại, chứng cứ chữ ký/ảnh có thể vẫn bắt buộc. Chi phí vừa.
- **Bằng chứng cần và lý do có thể thất bại.** Ca lệch nhận, tỷ lệ đọc đúng mã và đối chứng quét barcode cộng nhập tay. Nếu bến đã quét đầy đủ thì phần thoại chỉ thêm ma sát. [P15–P16](../references/sources/protocol.md)

### 10 · Yêu cầu giao lại ngoại lệ B2B

- **Nỗi đau và đối tượng.** Người gửi xử lý đơn giao thất bại trước khi tự chuyển hoàn. Thao tác tốn phí có quyền, thời hạn, và chỉ có số lần hữu hạn.
- **Lợi thế thoại và cải tiến.** Tiếp tục ngay từ cuộc gọi xử lý ngoại lệ. Kiểm quyền người gửi và cửa sổ, phân loại kết quả theo từng mã, giữ trạng thái chưa rõ để đối soát.
- **Đối thủ và Twilio.** GHN có web/API, WIZ.AI/Vbee/AI Rudder có xác nhận hoặc gọi lại. Twilio có thể làm kênh thoại thử nghiệm đã xác minh, nhưng số +84/định tuyến cần kiểm tra riêng trước pilot.
- **MVP và khoảnh khắc demo.** Simulator dựa trên hợp đồng GHN. Một request trả HTTP 200 gồm một mã bị từ chối. Hiển thị hai kết quả riêng và không hứa giờ giao cụ thể.
- **Giá trị, rủi ro, chi phí.** Có thể giảm thao tác bỏ sót và khiếu nại. Quyền ghi, tính phí và quy kết sau mất ACK là rủi ro. Demo vừa, pilot Việt Nam cần kiểm tuyến.
- **Bằng chứng cần và lý do có thể thất bại.** Log tần suất từng shop, thời gian sử dụng portal, phí thực, quyền API và tỷ lệ bắt máy. Chủ shop có thể tự bấm web đủ nhanh. [G14, G17, G20–G22, G25](../references/sources/regions.md)

### 11 · Gia hạn hoặc đổi lịch trả thiết bị thuê

- **Nỗi đau và đối tượng.** Rental desk phải phân biệt gia hạn một máy, đổi giờ lấy tại công trình và xung đột với người thuê kế tiếp.
- **Lợi thế thoại và cải tiến.** Người thuê ở công trình thường cần trao đổi ngoại lệ bằng miệng. Xác nhận mã máy và giờ, chỉ gia hạn nếu chưa có booking tiếp theo và người gọi có quyền.
- **Đối thủ và Twilio.** Cổng đặt chỗ và chuỗi rental là đối chứng mua hàng, tương tự mô hình giữ lịch của TableCheck ở ngành liền kề. Twilio làm hotline xử lý sửa đổi và bàn giao dispatcher.
- **MVP và khoảnh khắc demo.** Một hợp đồng, một máy, hai khung trả. Hệ thống từ chối slot bị đặt sau khi đọc lại và trả ca để desk xử lý.
- **Giá trị, rủi ro, chi phí.** Có thể giảm máy giao trễ cho khách sau. Điều khoản hợp đồng, hóa đơn và lịch xe lấy máy có thể gắn sâu. Demo vừa.
- **Bằng chứng cần và lý do có thể thất bại.** Ca trả muộn, ảnh hưởng đặt kế tiếp và giá trị tránh được mỗi lần. Chưa có case thuê máy đủ để kết luận buyer trả tiền và portal có thể đủ. [G06, G10](../references/sources/regions.md) · [D21, D23](../references/sources/discovery.md)

### 12 · Middleware bảo toàn giao dịch cho voice agent

- **Nỗi đau và đối tượng.** Đội làm voice agent phải tự xử lý stale intent, retry và lỗi callback cho từng backend.
- **Lợi thế thoại và cải tiến.** Gắn barge-in và vòng đời đề xuất vào chương trình ghi có điều kiện, adapter và journal. Tín hiệu kết thúc cuộc gọi chỉ dùng để quản phiên thoại.
- **Đối thủ và Twilio.** Twilio, Retell, Vapi có tool và luồng thoại. Temporal/Restate có durable execution. Twilio Conversation Relay là bề mặt tham chiếu.
- **MVP và khoảnh khắc demo.** Hai tool sandbox và một schema adapter. Tiêm mất ACK và resend. Journal trả cùng kết quả trước đó mà không tạo bản ghi lần hai.
- **Giá trị, rủi ro, chi phí.** Giảm tự xây cho đội tích hợp. Rủi ro adapter tùy biến và độ trễ, marketing ngang rộng khó. Demo vừa, sản phẩm đa adapter cao.
- **Bằng chứng cần và lý do có thể thất bại.** Đo công triển khai adapter thứ hai và lỗi so với workflow engine cấu hình chuẩn. Incumbent có thể đóng gói đủ chức năng. [C01–C04, C26–C30](../references/sources/competitors.md) · [P08–P11](../references/sources/protocol.md)

### 13 · Hệ điều hành nghiệp vụ ưu tiên thoại

- **Nỗi đau và đối tượng.** Đội điều hành nhỏ chuyển tay giữa gọi điện, chat, sổ đơn và bảng ca. Workflow thường đứt ở lúc chuyển người.
- **Lợi thế thoại và cải tiến.** Một số điện thoại gọi vào chung, ánh xạ hành động sang hồ sơ có quyền và workflow dài hạn liên kết với đối tượng nghiệp vụ.
- **Đối thủ và Twilio.** KT Agent Connector, Microsoft Copilot Studio và Genesys cung cấp các công cụ điều phối cho doanh nghiệp. Twilio dùng ở các bàn tiếp nhận và chuyển người.
- **MVP và khoảnh khắc demo.** Một desk, hai tool đọc và một tool ghi, sau đó một chuyển người có ngữ cảnh. Quản lý nghe yêu cầu và mở đúng hồ sơ bằng ID.
- **Giá trị, rủi ro, chi phí.** Có thể giảm chuyển app và chép lỗi. Tích hợp, quyền, đào tạo và bảo trì cho nhiều workflow khiến chi phí cao.
- **Bằng chứng cần và lý do có thể thất bại.** Desk chứng minh chi phí chuyển kênh và có nhiều hành động voice tốt hơn UI. Ý tưởng ngang quá rộng, nhiều tác vụ phù hợp portal. [C13, C33](../references/sources/competitors.md) · [G11](../references/sources/regions.md)

### 14 · Khôi phục giao dịch giữa hai cuộc gọi

- **Nỗi đau và đối tượng.** Đội contact center phải nói rõ giao dịch trước đã thành công hay đang đợi khi caller bị rớt cuộc gọi và gọi lại.
- **Lợi thế thoại và cải tiến.** Phiên thoại thường kết thúc ngoài ý muốn. Khôi phục dựa vào danh tính đã xác minh và mã giao dịch, giữ kết quả theo bốn trạng thái commit/reject/chưa xác định/chưa gửi.
- **Đối thủ và Twilio.** IVRy/KT đã nối ngữ cảnh, OpenMalo mô tả xác nhận lại. Twilio làm điểm tái xác minh khi gọi lại, đọc kết quả được phép.
- **MVP và khoảnh khắc demo.** Commit sandbox, mất phản hồi, gọi lại bằng số khác với mã xác minh thử nghiệm. Không tiết lộ ghi nhận trước khi xác minh. Sau xác minh thấy biên nhận.
- **Giá trị, rủi ro, chi phí.** Giảm yêu cầu lặp và chờ người đối soát. Rủi ro nhầm danh tính, token bị dùng lại, khóa thiếu khả năng quy kết. Chi phí vừa.
- **Bằng chứng cần và lý do có thể thất bại.** Tỷ lệ gọi lại hợp lệ, chi phí khôi phục và dữ liệu định danh sẵn có. Có thể là tính năng trong vertical, khó bán riêng. [C20](../references/sources/competitors.md#c20--openmalo) · [G11](../references/sources/regions.md) · [P06, P08–P11](../references/sources/protocol.md)

### 15 · SDK đối chiếu tác dụng giao dịch

- **Nỗi đau và đối tượng.** Kỹ sư tool khó ghi một bằng chứng đủ xác minh tác dụng khi hệ thống gốc chỉ trả ACK tổng.
- **Lợi thế thoại và cải tiến.** Agent cần câu trả lời ngắn và chính xác ngay trong cuộc gọi. SDK liên kết trước/sau, mã tác vụ và bằng chứng có thể quy kết, để agent phát ngôn theo trạng thái.
- **Đối thủ và Twilio.** Stripe, Temporal và Restate cung cấp primitive mạnh. ClearWire công bố receipt và kiểm định deterministic. Twilio cung cấp phiên thoại mẫu nơi biên nhận đúng/sai được nghe trực tiếp.
- **MVP và khoảnh khắc demo.** Một adapter giả lập, một SDK verifier. Hai lịch sử đưa đến cùng trạng thái cuối, nhưng chỉ lần có mã tác vụ phù hợp được xác minh.
- **Giá trị, rủi ro, chi phí.** Giảm lời báo thành công thiếu căn cứ. API đọc có thể không cấp mã đủ mạnh. Chi phí demo thấp đến vừa.
- **Bằng chứng cần và lý do có thể thất bại.** Hợp đồng của ít nhất hai adapter, độ giảm công tích hợp và ca lỗi thực. SDK có thể bị xem là tập mẫu triển khai hữu ích nhưng khó thu phí. [P07–P11](../references/sources/protocol.md) · [H12](../references/sources/competition.md) · [G22](../references/sources/regions.md)

### 16 · Cổng quyền thực thi và biên dịch lệnh thoại

- **Nỗi đau và đối tượng.** Chủ hệ thống và đội bảo mật muốn hiểu agent định làm gì, trên đối tượng nào và dựa trên quyền nào trước mỗi lệnh ghi.
- **Lợi thế thoại và cải tiến.** Sự ngập ngừng và tự sửa tạo nghĩa thay đổi theo thời gian. Compiler tạo command có kiểu và nguồn gốc trường. Policy gateway ràng quyền, đối tượng, phiên bản và xác nhận cuối.
- **Đối thủ và Twilio.** Voiceflow có flow, Amazon Connect/Genesys có policy tích hợp; IVRy có sáng chế về chọn thực thể trong hội thoại. Twilio cung cấp sự kiện nói xen và DTMF cho readback/approval.
- **MVP và khoảnh khắc demo.** Parser một schema đổi lịch, khóa hai loại hành động. Caller nói “đổi đơn A… giữ A và chuyển B”; AST mới hiển thị và lệnh của caller thiếu quyền bị từ chối.
- **Giá trị, rủi ro, chi phí.** Có thể giảm sai tác vụ và làm audit dễ đọc. Độ trễ và false reject chặn công việc bình thường. Demo vừa.
- **Bằng chứng cần và lý do có thể thất bại.** So compiler với structured tool calling cùng backend, đo sai hành động và tỷ lệ từ chối nhầm. Nếu cải thiện chỉ đến từ policy miền đơn giản, nên dùng như thành phần của vertical. [C11–C13](../references/sources/competitors.md) · [G07](../references/sources/regions.md) · [P05–P07](../references/sources/protocol.md)

**Kết quả sàng lọc.** Giữ 01–05. Ý tưởng 06, 08 và 10 có đối thủ logistics sát cùng quy trình, và khó xác lập quyền ghi trong thời gian thi. Ý tưởng 07, 09 và 11 cần bằng chứng ngoài cuộc gọi hoặc chưa có nguồn đủ sát buyer. Ý tưởng 12 và 14–16 nên được kiểm nghiệm trong một tác vụ có hậu quả rõ trước khi bán độc lập. Ý tưởng 13 có phạm vi xây rộng và lợi thế thoại thay đổi giữa tác vụ.

## Vòng 2 · Năm ứng viên vào nghiên cứu sâu

Chấm từ 1–5 theo bằng chứng tương đối của nhóm. Điểm tổng bằng điểm mỗi cột nhân trọng số rồi chia 5. **Nhu cầu 25%**, **lợi thế thoại 15%**, **khác biệt có thể kiểm chứng 20%**, **khả năng xây demo 25%**, **đường vào pilot 15%**. Mức 5 là có cơ sở rõ cho quyết định chọn trong nhóm. Điểm khác biệt thể hiện khả năng tạo phép thử có sức phân biệt, không định lượng độ mới trên toàn thị trường. Điểm pilot là khả năng tìm một ca thử có điều kiện, không phải số khách hàng cam kết.

| Ứng viên | Nhu cầu | Thoại | Khác biệt | Xây demo | Pilot | Điểm /100 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| PourShift | 5 | 5 | 4 | 5 | 3 | **90** |
| Sửa đơn cung ứng nhà hàng | 5 | 4 | 3 | 4 | 3 | **78** |
| Đổi lịch cửa kho | 5 | 3 | 3 | 4 | 3 | **75** |
| Đổi lịch kỹ thuật hiện trường | 3 | 4 | 3 | 4 | 3 | **68** |
| AfterCall | 3 | 2 | 4 | 4 | 3 | **66** |

| Ứng viên | Thị trường và mức cạnh tranh | Kiến trúc và phạm vi thử | Khả năng triển khai và demo quyết định |
| --- | --- | --- | --- |
| PourShift | Tài liệu nhiều producer Mỹ nói gọi dispatch để đổi. Sysdyne, Command Alkon, Spitch và OpenMalo sát đề xuất. | Inbound Twilio, compile một lần đổi, revision tăng khi sửa, lập challenge mới, điều kiện SQL về đơn/slot, ghi receipt chung và đối chiếu về đúng giao dịch. | SQLite với fixtures kiểm soát cho demo. Hai đơn xuất hiện, chỉ East đổi một lần. Cắt phản hồi sau ghi và gọi lại, đọc sổ bằng CLI. Pilot kiểm tra thẩm quyền lịch, mã local time, cutoff, thao tác dispatcher và quyền tích hợp. [D01–D13](../references/sources/discovery.md#ready-mix-concrete-tại-hoa-kỳ) · [C18–C22](../references/sources/competitors.md) |
| Sửa đơn cung ứng nhà hàng | Dawn/All Food/Sysco cho thấy cutoff, soạn hàng và nguồn EDI tạo ràng buộc. Choco có thoại và ERP. | Một dòng đơn đã tồn tại, ánh xạ SKU có đơn vị, đọc trạng thái tồn/cutoff tại điểm ghi và dùng quyền theo tài khoản. | Demo giả lập ERP thực hiện được. Thể hiện caller sửa quy cách và thao tác bị khóa khi đơn bắt đầu soạn. Pilot cần cùng một nhà phân phối giữ OMS và dữ liệu tồn có quyền. [D17–D19](../references/sources/discovery.md) · [C23](../references/sources/competitors.md#c23--choco-voiceagent) |
| Đổi lịch cửa kho | Detention được ghi nhận, còn mức đóng góp của lỗi hẹn chưa xác định. Flexbone và Opendock đã đi vào ca hẹn. | Một địa điểm sở hữu lịch, một PO được phép dời ngày, một slot có điều kiện cạnh tranh, phục hồi khi bên kho nhận mà carrier chưa nghe kết quả. | Demo mô phỏng hai writer dễ thấy. Pilot cần kho có quyền ghi, carrier chịu thử và số liệu lý do chờ để quy kết. [D14–D16](../references/sources/discovery.md) · [C24–C25](../references/sources/competitors.md) |
| Đổi lịch kỹ thuật tại hiện trường | Một số website dịch vụ công bố cửa sổ hẹn và phí muộn. ServiceTitan tự xếp nhiều ca, nhân viên vẫn xử lý đổi sang khung khác trong cấu hình công bố. | Đọc work order, kỹ năng, giờ và linh kiện. Thử một khóa hợp lệ, các ca đa lịch hoặc doanh nghiệp thiếu dữ liệu chuyển người. | Demo vừa sức nếu giả lập kỹ năng. Tìm đội dịch vụ có buyer và lịch biết truy vấn, thử ca kỹ thuật viên bận hoặc không đủ kỹ năng. [D22–D23](../references/sources/discovery.md) · [G13](../references/sources/regions.md) |
| AfterCall | Contact center có đối chứng QA/monitoring, giá trị nằm ở liên kết được trạng thái nguồn. Khoảng trống doanh thu và dữ liệu liên thông chưa xác thực. | Ingest call events và business events theo khóa, chỉ đánh dấu chênh có căn cứ và đưa ca thiếu source sang review. | Trình diễn được việc phát hiện lời báo sai, nhưng bản hậu kiểm chính ít dựa vào tương tác realtime hơn bốn hướng còn lại. Giữ làm phép đo hoặc sản phẩm thử nếu có quyền đọc mà thiếu quyền ghi. [C01, C32](../references/sources/competitors.md) · [Q01–Q06](../references/sources/qa.md) |

## Vòng 3 · Phản biện và pre-mortem

Ba lăng kính phản biện được đưa vào độc lập. **QA** ưu tiên quyền quyết định, tính phân xử của benchmark và phân biệt lỗi lịch với nguyên nhân vận hành khác. **Cạnh tranh** đánh vào feature đã có và chi phí tái tạo. **Khám phá nghiệp vụ** kiểm tra liệu có người trả tiền, thực sự dùng điện thoại và cấp quyền chạm dữ liệu. Bảng tổng hợp theo từng finalist giữ nguyên các điểm phủ quyết.

| Finalist và giả sử thất bại | Phản biện độc lập | Phép kiểm và ngưỡng đổi quyết định |
| --- | --- | --- |
| **PourShift.** Demo đẹp nhưng người mua dùng portal hoặc đã có gọi xác nhận tương tự, và không bên nào cấp quyền ghi có kiểm chứng. | **Cạnh tranh:** OpenMalo tự công bố outbound Twilio, gắn transcript và xác nhận lại khi đơn đổi. Sysdyne xem voice/text là một đầu vào, Command Alkon có portal. **Khám phá:** chính sách gọi không chứng minh volume, giá hoặc API quyền ghi. **QA:** mất phản hồi có thể xảy ra trước hoặc sau commit, phải chứng minh hai trạng thái bằng sổ độc lập. | Chạy cùng input và adapter đối chứng có readback, tiêm sửa giữa chừng và mất phản hồi trước/sau commit. Khi thực địa, chỉ pilot ghi nếu xử lý được quyền và thao tác có điều kiện. Nếu workflow incumbent ở buyer đạt kết quả tương đương với công vận hành tương đương, hoặc không thể thu được dữ liệu quyền ghi/đối chiếu, dừng bán ở buyer đó. [C18–C22](../references/sources/competitors.md) · [D01–D13](../references/sources/discovery.md#ready-mix-concrete-tại-hoa-kỳ) · [Q01–Q06](../references/sources/qa.md) |
| **Sửa đơn cung ứng.** Robotics demo chọn đúng SKU, nhưng ERP chỉ cho edit một số nguồn đơn. Nhà phân phối không thể cam kết tồn hoặc công nhận phiên bản đọc. | **QA:** bên sở hữu ERP và hàng đã soạn mới quyết được. Không dựa vào check sau khi ghi để hợp thức hóa hành động đã khóa. **Cạnh tranh:** Choco đã chào bán phone + tồn + ERP. **Khám phá:** chưa có mức trả cho một nhánh sửa sát cutoff. | Chỉ quay lại khi một buyer cấp thử dữ liệu trạng thái, cutoff, tồn, nguồn EDI và quyền cho một loại đặt hàng cụ thể. Đo sửa SKU dưới biến động tồn, thời gian sửa lại và phí. Nếu không giữ được ràng buộc tồn/trạng thái ở điểm ghi thì chuyển sang đề xuất có người duyệt. [D17–D19](../references/sources/discovery.md) · [C23](../references/sources/competitors.md#c23--choco-voiceagent) |
| **Đổi lịch cửa kho.** Carrier muốn bớt gọi nhưng kho sở hữu lịch, và chậm tại cổng chủ yếu do năng lực xếp dỡ. | **QA:** quyền kho là điều kiện, tách nguyên nhân hẹn sai khỏi thiếu nhân sự/cửa kho. **Cạnh tranh:** có portal và giải pháp nhận lịch qua thoại chứng minh chênh lệch khó. **Khám phá:** detention là chi phí có thật, nhưng dữ liệu chung không xác định ai hưởng phần lợi ích do sản phẩm tạo ra. | Chỉ quay lại nếu kho đầu mối cùng carrier cung cấp ca đổi nhiều, nhật ký nguyên nhân và quyền thao tác một lịch. Đo tỷ lệ lịch sai, phút xử lý và chờ do lịch ở nhóm so sánh. Bỏ luận điểm detention nếu không quy kết được. [D14–D16](../references/sources/discovery.md) · [C24–C25](../references/sources/competitors.md) |

## Quyết định cuối và độ nhạy

**Xây PourShift cho bài thi, tiếp tục nghiên cứu thương mại qua pilot quan sát.** Các producer Mỹ công bố đổi lịch qua gọi dispatch và điều kiện cụ thể. Demo kiểm soát được một lần ghi và bằng chứng truy xuất. Twilio có vai trò bắt buộc trong trải nghiệm thực tế khi người gọi nói xen, nhập mã và quay lại sau mất kết nối. Kết quả hướng tới phép chứng minh có thể xem được, gồm đề xuất mới vô hiệu đề xuất cũ, chỉ một bản ghi thay đổi có điều kiện và biên nhận được truy theo lần ghi. Chọn scoping này để hoàn tất demo trước kỳ nộp. Cạnh tranh trực tiếp loại bỏ mọi tuyên bố mới tuyệt đối về đặt lịch qua thoại, xác nhận hai bước hoặc biên nhận. [Quy tắc cuộc thi H04–H12](../references/sources/competition.md) · [Bằng chứng thị trường D01–D13](../references/sources/discovery.md#ready-mix-concrete-tại-hoa-kỳ) · [Luồng demo](../hackathon/submission.md)

- **Khi supplier cutoff vượt lên.** Nếu điểm khả năng xây của PourShift giảm từ 5 xuống 3 do không có đường PSTN được kiểm thử hoặc không hoàn tất ghi/đọc nhất quán, tổng còn 80. Nếu đồng thời supplier có một buyer giữ ERP, cấp dữ liệu hợp lệ và cải thiện pilot từ 3 lên 4, supplier đạt 81. So lại khả năng biểu diễn mạnh trong thời gian còn lại.
- **Khi dock đáng chuyển hướng.** Nếu một kho cấp quyền lịch và log ngoại lệ để nâng pilot 3 → 5, và dữ liệu thực cho thấy nhiều ca đến qua điện thoại đủ nâng thoại 3 → 5, dock đạt 87. Đây là ứng viên vượt PourShift khi kênh thoại ready-mix chỉ đủ mức 3 thay vì 5, khiến PourShift còn 84.
- **Khi phải thu hẹp thesis.** Nếu test cho thấy gate phiên bản và đối chiếu cuối không cải thiện lỗi so với agent readback chuẩn trên cùng adapter, giữ bộ kiểm định/phục hồi như kỹ thuật nội bộ. Trong thương mại, nếu chỉ lấy được quyền đọc và người mua chi ngân sách kiểm soát lỗi hậu kỳ, tập trung vào AfterCall dưới giả thuyết mới, sau khi xác minh nối được call với bản ghi nguồn. Khi không đủ căn cứ quyền đọc hoặc ghi, dừng pilot tại buyer đó.
- **Cổng phát hành demo.** Đạt được cuộc gọi PSTN bên ngoài máy phát triển, quan sát độc lập sổ đơn tổng hợp, tra lại đúng giao dịch sau khi mất phản hồi và lặp được ca. Nếu lỗi xảy ra trước điểm commit, nói kết quả đang chờ hoặc chưa thực hiện theo trạng thái thực, rồi đọc lại. Dùng số liệu với đúng môi trường và phạm vi ca đã chạy. [Bằng chứng QA](../references/sources/qa.md) · [Checklist phát hành](../hackathon/submission.md#release-checklist)
