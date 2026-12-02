# ADR-0002: Cache Redis và khóa theo key cho API đọc sự kiện

- **Trạng thái**: Accepted
- **Ngày**: 2026-10-31
- **Người quyết định**: Team Tickeasy

---

## Bối cảnh

Hai API công khai của Catalog Service chịu lưu lượng đọc cao nhất, nhất là khi một sự kiện hot mở bán và nhiều người cùng vào xem:

- Danh sách và tìm kiếm sự kiện: truy vấn Elasticsearch.
- Chi tiết sự kiện theo `slug`: truy vấn PostgreSQL (event, category, session, seat map).

Nếu mỗi request đều chạm nguồn dữ liệu thì tải tăng theo số người xem. Khi cache hết hạn, nhiều request đồng thời cùng miss và cùng truy vấn nguồn (cache stampede), đúng lúc tải đang cao nhất. Ngoài ra Redis có thể chậm hoặc mất kết nối; cache không được làm hỏng API đọc.

## Quyết định

Dùng Redis làm cache read-through cho hai endpoint trên, kèm khóa theo key để chỉ một request nạp lại cache cho mỗi key. Cài đặt tại `PublicEventCache` và `PublicEventServiceImpl`.

**Cache**
- Chi tiết: key `catalog:event:detail:v1:{slug}`, TTL 5 phút.
- Danh sách: key `catalog:event:list:v2:{sha256(truy vấn đã chuẩn hóa)}`, TTL 30 giây. Băm để key có độ dài cố định dù người dùng gửi tham số tùy ý.
- Gợi ý tìm kiếm (`GET /api/v1/events/suggestions`, thêm 2026-12-02): key `catalog:event:suggestion:v1:{sha256(limit|từ khóa đã chuẩn hóa, chữ thường)}`, TTL 30 giây như danh sách, L1 5 giây. Kết quả rỗng cũng được cache, để từ khóa không khớp gì không chạm Elasticsearch ở mỗi lần gõ. Lý do: đo tải giai đoạn 7 ngày 2026-12-02, mọi request gợi ý đều truy vấn Elasticsearch; ở 1.000 request/giây, VM chạy Elasticsearch lên 79% CPU và có truy vấn mất 16,8 giây ([báo cáo](../04-testing/reports/p7-load-production.md)).
- Key có số phiên bản schema; tăng phiên bản khi response thay đổi không tương thích.
- Giá trị `null` (sự kiện không tồn tại) không được cache.
- TTL đặt trong `tickeasy.catalog.read-cache`, có cờ `enabled` để tắt cache.

**Khóa theo key chống stampede (single-flight)**
- Khi miss, request lấy khóa của key đó (`ReentrantLock` trong bộ nhớ của từng instance, không phải khóa phân tán trên Redis). Request giữ khóa truy vấn nguồn và ghi lại cache; request khác cùng key chờ khóa.
- Sau khi có khóa, request kiểm tra lại Redis trước khi truy vấn nguồn; nếu request trước đã nạp xong thì dùng luôn kết quả đó.
- Chờ tối đa 3 giây. Hết thời gian vẫn không có khóa thì request tự kiểm tra lại cache rồi truy vấn nguồn, không trả lỗi.
- Khóa luôn được giải phóng ở `finally`; khóa không còn ai dùng được xóa khỏi map để không rò bộ nhớ.

**Xóa cache khi ghi**
- Mọi thay đổi ảnh hưởng nội dung người mua nhìn thấy (nội dung, suất, loại vé, giá, tạm dừng bán, công bố, hủy) gọi `evictDetail(slug)` sau khi ghi, hiện qua `GuardedEventWriter`.
- Trong transaction, việc xóa chạy sau commit để request khác không nạp lại trạng thái cũ vào cache giữa lúc xóa và commit.
- TTL là cận trên của độ trễ dữ liệu nếu lỡ một lần xóa. Danh sách không xóa chủ động vì đã eventually consistent với việc đồng bộ chỉ mục tìm kiếm.

**Chịu lỗi Redis (fail-open)**
- Lỗi đọc, ghi, xóa Redis chỉ được ghi log, request vẫn đi thẳng tới nguồn.
- Sau lỗi, bỏ qua Redis 5 giây (`redis-retry-after`) để sự cố Redis chỉ tốn một lần timeout thay vì mỗi request một lần.
- Entry không đọc được (đổi cấu trúc) bị xóa và coi như miss.

**Quan sát**
- Counter `catalog.read.cache` với nhãn `cache` (`event_detail`, `event_list`, `event_suggestion`) và `result` (`hit`, `miss`, `load`, `coalesced`, `bypass`, `error`), gửi qua SigNoz.

## Phương án đã cân nhắc

### Phương án A: Không cache, chỉ dựa vào Elasticsearch và PostgreSQL

- **Ưu**: Đơn giản, dữ liệu luôn mới.
- **Nhược**: Tải nguồn tăng tuyến tính theo lượng xem; PostgreSQL phải chịu tải đọc lặp lại của chi tiết sự kiện hot.

### Phương án B: Cache Redis chỉ có TTL, không khóa

- **Ưu**: Ít code nhất.
- **Nhược**: Khi key hết hạn, mọi request đồng thời cùng nạp lại, tải đột biến lên nguồn đúng lúc đông người xem.

### Phương án C: Cache Redis và khóa trong tiến trình theo key (đã chọn)

- **Ưu**: Mỗi instance chỉ gửi một truy vấn nguồn cho mỗi key miss; không thêm round trip Redis cho việc khóa; không lo khóa mồ côi khi instance chết, vì khóa nằm trong bộ nhớ.
- **Nhược**: Khóa không liên instance nên N instance có thể cùng nạp một key (tối đa N truy vấn thay vì 1); dữ liệu có thể cũ tới hết TTL nếu lỡ lần xóa.

### Phương án D: Khóa phân tán trên Redis (`SET NX PX`, Redisson)

- **Ưu**: Đúng một lần nạp trên toàn cụm.
- **Nhược**: Thêm round trip và logic xử lý khóa mồ côi, hết hạn khóa giữa chừng; khi Redis lỗi thì chính cơ chế khóa cũng lỗi. Lợi ích nhỏ vì số instance Catalog ít và nguồn chịu được vài truy vấn trùng.

## Hệ quả

- Tải lên PostgreSQL và Elasticsearch từ các endpoint này gần như không đổi dù lượng xem tăng; cache hit không chạm nguồn.
- Người mua có thể thấy dữ liệu cũ tối đa 30 giây với danh sách và gợi ý, 5 phút với chi tiết nếu việc xóa cache bị lỡ.
- Code mới thay đổi dữ liệu hiển thị cho người mua bắt buộc gọi `evictDetail(slug)`; quên bước này sẽ gây dữ liệu cũ tới hết TTL.
- Redis lỗi chỉ làm tăng tải nguồn, không làm API đọc lỗi.
- Nếu số instance Catalog tăng đáng kể và truy vấn trùng thành vấn đề, chuyển sang phương án D bằng ADR mới.
- Cache theo key này không áp dụng cho luồng giữ chỗ, đặt vé, thanh toán; các luồng đó cần nhất quán mạnh và có ADR riêng khi triển khai.
