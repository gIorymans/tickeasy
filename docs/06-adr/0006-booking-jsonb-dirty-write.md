# ADR-0006: Không để Booking ghi ngược bản sao đọc khi đặt vé

- **Trạng thái**: Accepted
- **Ngày**: 2026-12-01
- **Người quyết định**: Team Tickeasy

---

## Bối cảnh

Đợt đo tải giai đoạn 7 trên profile `peak` ngày 2026-11-30 có kết quả TT03 (luồng mua vé: giữ vé, áp voucher, nhập người nhận, đặt đơn) như sau:

- **Mức tải:** chỉ đạt NFR02 (p95 < 500 ms) tới 250 request/giây. Ở 500 request/giây p95 là 0,7–1,5 s, ở 1.000 request/giây là 2–3 s.
- **Theo từng bước:** bước nhập người nhận chỉ ghi Redis nên vẫn 20 ms; ba bước có dùng PostgreSQL đều chậm.
- **Query Insights của database `booking`**, khung 00:19–00:30 (UTC+7):
  - câu tốn tải nhất là `UPDATE catalog_events SET ...` (ghi lại toàn bộ dòng), chạy 96.635 lần, trung bình 159 ms;
  - câu `SELECT` đọc dòng đó chạy 96.630 lần.
- **Database load:** Lock Wait khoảng 38 phiên, CPU 0,3. CPU của Cloud SQL tối đa 28%.
- **Pool kết nối Booking** (`hikaricp`): 16/16 kết nối bận, tới khoảng 185 request chờ mỗi pod.

`catalog_events` là bản sao thông tin sự kiện mà Booking dựng từ Catalog. Luồng mua vé chỉ đọc bảng này. Hai nguyên nhân cộng lại khiến nó bị ghi:

1. **`RefundPolicySnapshot`** (cột `jsonb` của `catalog_events` và `orders`) là lớp Java không có `equals`.
   - Khi flush, Hibernate so giá trị đang giữ với bản chép lúc đọc.
   - Hai đối tượng khác nhau mà không có `equals` thì luôn bị coi là khác, nên **mỗi lần đọc rồi flush sinh một câu UPDATE**, dù dữ liệu không đổi.
2. **Open Session In View** đang bật (mặc định của Spring Boot), nên mọi entity đọc trong một request được giữ chung tới hết request.
   - Bước đặt đơn đọc dòng sự kiện khi tính giỏ hàng (ngoài giao dịch), rồi mở giao dịch lưu đơn.
   - Lần flush đầu tiên của giao dịch này ghi lại dòng sự kiện và **khóa dòng tới khi commit**. Giao dịch còn insert vé và gọi Redis.

Mọi người mua cùng một sự kiện vì vậy phải xếp hàng chờ một dòng. Mỗi đơn đang chờ khóa vẫn chiếm một kết nối, nên pool cạn, và các bước khác cần đọc PostgreSQL (giữ vé, áp voucher) cũng phải chờ. Tăng pool hay tăng pod chỉ đưa thêm người vào hàng chờ khóa trong PostgreSQL. Database dùng chung cho 7 service, nên tăng kết nối còn kéo các service khác chậm theo.

## Quyết định

1. **Mọi kiểu giá trị lưu thành cột JSON** (`@JdbcTypeCode(SqlTypes.JSON)`) **phải so sánh được theo giá trị:** dùng `record`, hoặc `@EqualsAndHashCode` cho lớp và mọi lớp lồng bên trong. Áp dụng ngay cho `RefundPolicySnapshot` và `Tier`; các snapshot khác của Booking (`ZoneSnapshot`, `PriceTierSnapshot`, `GroupDiscountSnapshot`) đã là `record`.
2. **Tắt Open Session In View ở Booking** (`spring.jpa.open-in-view: false`).
   - Entity đọc ngoài giao dịch không còn bị giao dịch sau trong cùng request ghi ngược.
   - Kết nối PostgreSQL chỉ bị giữ trong lúc chạy SQL, không bị giữ trong lúc request chờ Redis hay gRPC.
   - Booking không có quan hệ lazy giữa các entity, nên không có chỗ nào phải nạp dữ liệu sau khi giao dịch đóng.
3. **Có test chặn tái phát:** `RefundPolicySnapshotDirtyCheckTest` đọc một sự kiện và một đơn hàng có chính sách hoàn tiền, flush, rồi kiểm tra không có câu UPDATE nào. Test này thất bại trên code cũ.
4. **Tăng pool kết nối là phương án cuối:** chỉ tăng khi `hikaricp.connections.pending` vẫn cao trong lúc CPU, RAM và Lock Wait của PostgreSQL còn thấp.

## Phương án đã cân nhắc

### Phương án A: Sửa `equals` và tắt Open Session In View (chọn)

- **Ưu**:
  - Bỏ hẳn câu UPDATE thừa, nên không còn khóa dòng sự kiện.
  - Tắt OSIV thêm một lớp chặn cho những lỗi cùng loại sau này, và trả kết nối về pool sớm hơn.
  - Thay đổi nhỏ, có test.
- **Nhược**: code nào sau này dựa vào việc nạp dữ liệu sau khi giao dịch đóng sẽ báo lỗi `LazyInitializationException`. Đây là điều mong muốn: lỗi lộ ra khi phát triển thay vì âm thầm giữ kết nối.

### Phương án B: Chỉ sửa `equals`

- **Ưu**: một thay đổi duy nhất, sửa đúng nguyên nhân trực tiếp.
- **Nhược**: một kiểu JSON khác quên `equals` sẽ gây lại đúng lỗi này; mỗi request vẫn giữ kết nối suốt thời gian chờ Redis và gRPC.

### Phương án C: Tăng pool kết nối hoặc số pod Booking

- **Ưu**: không sửa code.
- **Nhược**: không gỡ được khóa dòng (mỗi dòng chỉ cho một giao dịch sửa tại một thời điểm), nên tốc độ gần như không tăng. Database dùng chung chịu thêm kết nối, kéo các service khác chậm theo.

### Phương án D: Đọc dòng sự kiện bằng projection hoặc đánh dấu entity chỉ-đọc

- **Ưu**: không thể ghi ngược ở luồng mua vé.
- **Nhược**: phải sửa nhiều chỗ đọc; `catalog_events` vẫn cần ghi khi nhận snapshot từ Catalog nên không đánh dấu `@Immutable` được; không giải quyết được trường hợp của `orders`.

### Phương án E: Đưa lời gọi Redis ra khỏi giao dịch đặt đơn

- **Ưu**: rút ngắn thời gian giữ khóa và giữ kết nối.
- **Nhược**: phải viết thêm logic bù trừ khi một bước lỗi giữa chừng. Khi hết UPDATE thừa thì không còn khóa dòng sự kiện, nên chưa đáng với rủi ro.

## Hệ quả

- Luồng đặt đơn không còn ghi `catalog_events`. Đọc đơn hàng trong một giao dịch (thanh toán, hết hạn, hoàn tiền) cũng không còn ghi lại `orders`.
- Kết nối PostgreSQL của Booking được trả về ngay sau mỗi truy vấn. Cùng 16 kết nối mỗi pod phục vụ được nhiều request hơn, vì thời gian giữ kết nối giảm từ khoảng 87 ms (đo ngày 2026-11-30) xuống mức thời gian chạy SQL.
- Khi thêm kiểu JSON mới vào entity, người viết phải dùng `record` hoặc khai báo `equals`. Người review kiểm tra điểm này.
- Cần đo lại TT03 trên `peak` để xác nhận: câu UPDATE biến mất khỏi Query Insights, Lock Wait và Hikari pending về khoảng 0, p95 dưới 500 ms. Nút thắt tiếp theo (CPU Booking và HPA, node `base`) xử lý riêng theo [ADR-0004](0004-production-deployment.md).
