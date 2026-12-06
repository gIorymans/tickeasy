# ADR-0003: Đồng bộ chỉ mục tìm kiếm sự kiện bằng MongoDB Change Stream

- **Trạng thái**: Superseded by [ADR-0007](0007-catalog-search-hybrid-sync.md)
- **Ngày**: 2026-11-01
- **Người quyết định**: Team Tickeasy

---

## Bối cảnh

MongoDB là nguồn sự thật của Catalog Service. Elasticsearch chứa bản chiếu của các sự kiện `PUBLISHED`, phục vụ `GET /api/v1/events`, gợi ý và bộ chọn thành phố.

`EventSearchSynchronizer` hiện đồng bộ bằng cách quét toàn bộ mỗi 30 giây: đọc mọi sự kiện `PUBLISHED`, ghi đè sang Elasticsearch, rồi kiểm tra từng document để xóa bản không còn công khai. Cách này không ghi đồng thời hai nơi và tự sửa được sai lệch, nhưng chưa đủ cho môi trường triển khai thật:

- **Độ trễ:** người mua có thể thấy danh sách cũ khoảng 61 giây cộng thời gian chạy một lượt (30 giây chờ quét, 1 giây refresh, 30 giây cache). Mức này khó chấp nhận với việc gỡ nội dung vi phạm ở Sprint 2.
- **Chi phí:** tải tỉ lệ với tổng số sự kiện, không phải số thay đổi. Với 900 sự kiện, mỗi lượt tốn khoảng 916 truy vấn MongoDB và ghi lại 900 document dù không có gì đổi.
- **Nhiều instance:** không có khóa nên mỗi instance đều tự quét, và bản đọc cũ có thể ghi đè bản mới.
- **Xử lý lỗi:** một document lỗi dừng cả lượt, kể cả bước xóa.
- **Quan sát:** chỉ có log lỗi, không có metric về độ trễ hay lần chạy thành công gần nhất.
- **Thiếu index:** API trả danh sách rỗng với mã 200 và kết quả đó còn được cache.

Tài liệu yêu cầu hiện chưa quy định độ mới của dữ liệu tìm kiếm. Booking không dựa vào Elasticsearch để quyết định bán vé, nên độ trễ ngắn không gây bán sai.

## Quyết định

Thay cơ chế quét định kỳ bằng CDC qua MongoDB Change Stream, kèm audit định kỳ để phát hiện sai lệch. Kafka và outbox vẫn dùng cho sự kiện nghiệp vụ gửi sang service khác như `EVENT_APPROVED`, không dùng để đồng bộ Elasticsearch.

```mermaid
flowchart TD
    API["API ghi của Catalog"] -->|Commit| Mongo[("MongoDB")]
    Mongo -->|Change stream| Worker["Search Sync Worker (leader)"]
    Worker -->|Đọc lại trạng thái mới nhất| Mongo
    Worker -->|Bulk upsert hoặc xóa| ES[("Elasticsearch")]
    Worker -->|Lưu lease, token, document lỗi| Mongo
    Audit["Audit định kỳ"] -->|So id và revision| Mongo
    Audit -->|So id và revision, sửa phần lệch| ES
    Worker -->|Metrics, traces, logs| SigNoz["SigNoz"]
    Audit -->|Metrics, logs| SigNoz
```

**Nguồn thay đổi**
- Theo dõi collection `events` và `categories`. Thay đổi session không cần theo dõi riêng vì các lệnh ghi session gọi `GuardedEventWriter.touch` trong cùng transaction, làm event thay đổi theo.
- Thay đổi `categories` được đổi thành danh sách event thuộc category đó.
- Luồng ghi không cần biết Elasticsearch tồn tại.

**Xử lý**
- Gom và loại trùng theo `eventId`, tối đa 200 ms hoặc 200 id cho một lô.
- Chỉ dùng `eventId` từ change stream, rồi đọc lại trạng thái mới nhất từ MongoDB. Xử lý trùng hoặc lặp lại vì thế vô hại.
- Event còn `PUBLISHED` và chưa xóa thì upsert, còn lại thì xóa khỏi index.
- Ghi Elasticsearch với `version_type=external_gte` theo `revision`. Dùng `gte` vì đổi category hoặc cập nhật trường theo thời gian không tăng `revision`.

**Điều phối và phục hồi**
- Chỉ một instance làm leader, xác định bằng lease có thời hạn trong MongoDB. Instance khác chờ và giành lease khi leader chết.
- Resume token được lưu trong MongoDB sau khi lô đã được xử lý xong, và chỉ leader đang giữ lease mới được lưu. Cơ chế đảm bảo at-least-once.

**Xử lý lỗi**

| Tình huống | Cách xử lý |
|---|---|
| Elasticsearch lỗi hoặc chậm | Không lưu token, retry với backoff và jitter |
| Một document lỗi | Ghi vào `search_sync_failures` để retry riêng, sau đó mới cho token đi tiếp; cảnh báo khi quá số lần retry |
| Token đã trôi khỏi oplog | Tự động rebuild index |
| Thiếu index | API trả 503 `CATALOG_EVENT_SEARCH_UNAVAILABLE`, không cache |

**Rebuild và đổi mapping**
- API đọc qua alias, không đọc trực tiếp tên index.
- Lấy mốc change stream trước, dựng index mới từ MongoDB, xử lý các thay đổi từ mốc đó, rồi đổi alias.

**Đối soát**
- Audit chạy mỗi 15 phút, chỉ so `id` và `revision` giữa MongoDB và Elasticsearch, và chỉ sửa phần lệch. Audit chỉ chạy trên leader.
- Lệch khác 0 khi hệ thống ổn định được coi là dấu hiệu có lỗi cần điều tra.
- Job mỗi phút chiếu lại các event có `nextSessionStartsAt` đã qua, vì trường này đổi theo thời gian mà không có lượt ghi nào.

**Cache danh sách**
- Giảm TTL cache danh sách từ 30 xuống 10 giây. Phần này thay đổi quyết định TTL và không xóa chủ động danh sách trong ADR-0002.
- Thêm `generation` vào key cache danh sách. Chỉ tăng sau khi Elasticsearch đã cập nhật xong các chuyển trạng thái quan trọng như gỡ nội dung hoặc hủy sự kiện, để tránh cache stampede.

**Mục tiêu độ mới**
- p99 dưới 5 giây từ commit tới Elasticsearch, dưới 15 giây tới người mua. Đây là mục tiêu thiết kế, cần đo lại trước khi đưa vào requirement.

**Quan sát trên SigNoz**

| Metric | Ý nghĩa | Cảnh báo khi |
|---|---|---|
| `catalog.search.sync.lag` | Từ `clusterTime` của thay đổi đến khi Elasticsearch xác nhận | p99 > 30 giây trong 5 phút |
| `catalog.search.sync.idle_age` | Từ lần đọc stream thành công gần nhất | > 60 giây |
| `catalog.search.sync.leader` | Tổng số leader trên toàn cụm | Khác 1 trong 1 phút |
| `catalog.search.sync.failures.pending` | Số document đang lỗi | > 0 trong 10 phút |
| `catalog.search.audit.drift` | Số document lệch khi audit | > 0 |
| `catalog.search.audit.last_success_age` | Từ lần audit thành công gần nhất | > 1 giờ |
| `mongodb.oplog.window` | Khoảng thời gian oplog còn giữ | < 24 giờ |

Mỗi lô tạo một span riêng, log gắn `eventId` và `revision`.

**Điều kiện và thứ tự triển khai**
1. Kiểm tra đường metric tới SigNoz. `application-observability.yml` có cấu hình OTLP metrics nhưng `common-observability` chưa khai báo `micrometer-registry-otlp`.
2. Chuyển API đọc sang alias, thêm `revision` vào document, trả 503 khi thiếu index.
3. Làm worker, lease, lưu token và `search_sync_failures`. Synchronizer cũ vẫn chạy song song làm lưới an toàn.
4. Bật audit. Chỉ xóa synchronizer cũ khi `drift` bằng 0 ổn định và đã qua test lỗi: kill leader, tắt Elasticsearch, làm mất token.

## Phương án đã cân nhắc

### Phương án A: Giữ quét toàn bộ định kỳ

- **Ưu**: Đơn giản, tự sửa sai lệch, đã chạy được.
- **Nhược**: Giảm chu kỳ thì chi phí tăng, tăng chu kỳ thì dữ liệu cũ hơn; tải tỉ lệ với tổng số sự kiện và nhân theo số instance nếu không có khóa.

### Phương án B: Ghi trực tiếp Elasticsearch trong request

- **Ưu**: Dễ hiểu, độ trễ thấp khi mọi thứ bình thường.
- **Nhược**: Elasticsearch lỗi hoặc chậm kéo theo API ghi; service sập giữa chừng làm MongoDB và Elasticsearch lệch nhau mà không ai biết.

### Phương án C: Tín hiệu after-commit và quét định kỳ

- **Ưu**: Ít code nhất, không cần lease hay token.
- **Nhược**: Tín hiệu nằm trong RAM nên mất khi service sập, dữ liệu cũ tới lượt quét sau; vẫn phải quét toàn bộ định kỳ.

### Phương án D: Outbox và Kafka với tín hiệu kỹ thuật riêng

- **Ưu**: Consumer group lo phân chia xử lý và offset; có sẵn consumer lag; có thể nối trace qua header; dùng chung phần outbox cần làm cho sự kiện nghiệp vụ.
- **Nhược**: Các lượt ghi phải chạy trong transaction để commit cùng outbox; lượt ghi không qua `GuardedEventWriter` (script, migration, code mới bỏ qua writer) phải chờ audit mới được phát hiện; `common-outbox` chỉ hỗ trợ JDBC nên phải có bản cho MongoDB; thêm độ trễ của relay.

### Phương án E: Debezium và Kafka Connect

- **Ưu**: CDC đã được kiểm chứng, không phải tự viết phần lưu vị trí đọc.
- **Nhược**: Thêm một cụm phải vận hành chỉ để phục vụ một service đồng bộ dữ liệu của chính nó.

### Phương án F: MongoDB Change Stream và audit (đã chọn)

- **Ưu**: Không sửa luồng nghiệp vụ; bắt được mọi thay đổi đã commit trên collection được theo dõi, kể cả từ script và migration; đọc tiếp được sau sự cố; tải tỉ lệ với số thay đổi; replica set đã là yêu cầu bắt buộc của Catalog.
- **Nhược**: Phải tự viết lease, lưu token, retry và xử lý mất token; phụ thuộc cửa sổ oplog; một leader giới hạn thông lượng xử lý.

## Hệ quả

- Luồng ghi không cần sửa khi có API mới, và Elasticsearch lỗi không ảnh hưởng API ghi.
- Dữ liệu vẫn là eventual consistency. Thiết kế thu hẹp và đo được độ trễ, không loại bỏ nó.
- Sau khi service sập, đồng bộ tiếp tục từ token thay vì chờ lượt quét. Thời gian phục hồi phụ thuộc lúc có leader mới và khối lượng tồn đọng.
- Nhóm phải tự vận hành và test phần điều phối. Đây là phần phức tạp nhất và cần test lỗi có chủ đích.
- Thời gian Elasticsearch được phép sập mà không phải rebuild phụ thuộc cửa sổ oplog, phải đo lại trên môi trường thật. Máy dev chỉ cấp 768 MB cho MongoDB.
- Production cần replica set ít nhất 3 node. Replica set một node vẫn là điểm chết duy nhất.
- Audit vẫn phải duyệt toàn bộ `id` và `revision` nên chi phí vẫn tăng theo số sự kiện, nhưng nhẹ hơn nhiều so với ghi lại toàn bộ.
- Elasticsearch chỉ giữ dấu xóa khoảng 60 giây (`gc_deletes`), nên một leader cũ ghi quá muộn có thể làm event đã xóa xuất hiện lại. Audit sẽ sửa trường hợp này.
- Change stream không mang trace context của request ghi nên trace bị đứt tại MongoDB. Tra cứu qua `eventId` và `revision`.
- Collection được theo dõi phải cập nhật khi bản chiếu cần dữ liệu từ collection mới. Trường hợp thêm trường từ session cần giữ nguyên quy tắc gọi `touch`.
- Nếu sau này Catalog đã có outbox ổn định và chi phí vận hành lease, token trở thành vấn đề, chuyển sang phương án D bằng ADR mới.
