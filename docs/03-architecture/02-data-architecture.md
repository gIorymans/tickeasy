# Kiến trúc dữ liệu và mô hình lưu trữ

> Tài liệu quy định quyền sở hữu dữ liệu, mô hình dữ liệu lõi, các ràng buộc chống sai lệch, chiến lược phân vùng, sao lưu và quản trị vòng đời dữ liệu cho từng service.

---

## 1. Nguyên tắc quản lý dữ liệu

PostgreSQL là nguồn sự thật cho dữ liệu giao dịch; mỗi service có database hoặc ít nhất schema và credential riêng trong giai đoạn đầu. Redis chỉ giữ dữ liệu dẫn xuất hoặc trạng thái ngắn hạn có thể đối chiếu. OpenSearch và reporting store là read model có thể xây lại từ snapshot cộng event. Kafka là nhật ký truyền sự kiện, không thay thế sổ cái nghiệp vụ.

Không dùng foreign key xuyên service. ID dùng UUIDv7 để phân tán việc sinh ID nhưng vẫn có locality khi index. Tiền lưu `bigint` theo đơn vị đồng đối với VND kèm `currency`; không dùng số thực. Tất cả timestamp là UTC có timezone. PII được mã hóa ở application layer, trường phục vụ tìm kiếm dùng keyed hash riêng.

---

## 2. Lựa chọn kho dữ liệu theo service

| Service | Primary store | Cache/read store | Lý do |
|---|---|---|---|
| Identity | PostgreSQL | Redis session/revocation | ACID cho account; TTL nhanh cho session |
| Organization | PostgreSQL | Redis read cache | Quan hệ và audit rõ |
| Event Catalog | PostgreSQL | Redis, CDN | Quan hệ event/show/seat map; đọc nhiều |
| Search | OpenSearch | CDN | Full-text và filter; có thể rebuild |
| Waiting Room | Redis Cluster | Không | Sorted set, counter, TTL, atomic Lua |
| Inventory | PostgreSQL | Redis Cluster | DB là ledger; Redis là hot state atomic |
| Order | PostgreSQL | Redis cache hạn chế | Transaction, unique constraint, snapshot |
| Payment | PostgreSQL | Không | Audit, webhook inbox, refund |
| Ticket | PostgreSQL | Redis cache QR metadata | Vòng đời vé cần bền vững |
| Check-in | PostgreSQL | Redis counter; SQLite mã hóa trên thiết bị | First-write-wins online, offline sync |
| Settlement | PostgreSQL append-only | Warehouse/read replica | Sổ cái tài chính và đối soát |
| Reporting | Columnar warehouse hoặc PostgreSQL replica ở MVP | Redis dashboard | Truy vấn tổng hợp không ảnh hưởng OLTP |

---

## 3. Mô hình dữ liệu lõi

```mermaid
---
config:
  layout: dagre
  theme: neutral
  look: classic
---
erDiagram
    SHOWS ||--o{ INVENTORY_BUCKETS : contains
    SHOWS ||--o{ SEATS : defines
    SHOWS ||--o{ RESERVATIONS : receives
    RESERVATIONS ||--|{ RESERVATION_ITEMS : holds
    RESERVATIONS ||--o| ORDERS : creates
    ORDERS ||--|{ ORDER_ITEMS : contains
    ORDERS ||--o{ PAYMENT_ATTEMPTS : pays
    PAYMENT_ATTEMPTS ||--o{ REFUNDS : may_refund
    ORDERS ||--|{ TICKETS : issues
    TICKETS ||--o| CHECK_INS : admits
    ORDERS ||--o{ SAGA_INSTANCES : coordinated_by

    INVENTORY_BUCKETS {
        uuid id PK
        uuid show_id
        uuid ticket_type_id
        int capacity
        int held
        int sold
        bigint version
    }
    SEATS {
        uuid id PK
        uuid show_id
        uuid ticket_type_id
        string status
        uuid reservation_id
        bigint version
    }
    RESERVATIONS {
        uuid id PK
        uuid show_id
        uuid user_id
        string status
        timestamptz expires_at
        string idempotency_key
        bigint version
    }
    RESERVATION_ITEMS {
        uuid reservation_id
        uuid seat_id
        uuid ticket_type_id
        int quantity
        bigint unit_price_amount
    }
    ORDERS {
        uuid id PK
        uuid reservation_id UK
        uuid user_id
        string status
        bigint total_amount
        string currency
        bigint version
    }
    ORDER_ITEMS {
        uuid id PK
        uuid order_id
        uuid seat_id
        bigint unit_price_amount
        jsonb price_snapshot
    }
    PAYMENT_ATTEMPTS {
        uuid id PK
        uuid order_id
        string gateway_transaction_id UK
        string status
        bigint amount
        timestamptz expires_at
    }
    REFUNDS {
        uuid id PK
        uuid payment_attempt_id
        string reason
        string status
        bigint amount
    }
    TICKETS {
        uuid id PK
        uuid order_item_id UK
        string status
        bytes encrypted_qr_secret
    }
    CHECK_INS {
        uuid id PK
        uuid ticket_id UK
        uuid device_id
        timestamptz scanned_at
        string sync_source
    }
    SAGA_INSTANCES {
        uuid id PK
        uuid order_id
        string state
        jsonb completed_steps
        bigint version
    }
```

Sơ đồ biểu diễn quan hệ logic; các entity ở service khác nhau chỉ tham chiếu bằng ID, không tạo foreign key vật lý xuyên database.

---

## 4. Bất biến và ràng buộc database

**4.1. Inventory ghế định danh**

Một ghế có state machine `AVAILABLE → HELD → SOLD`; `HELD → AVAILABLE` khi hết hạn/hủy; không có chuyển `SOLD → AVAILABLE` trừ workflow hoàn/hủy được kiểm soát. Update luôn có điều kiện state và version:

```sql
UPDATE seats
SET status = 'HELD', reservation_id = :reservation_id, version = version + 1
WHERE id = :seat_id AND show_id = :show_id AND status = 'AVAILABLE';
```

Số dòng update phải đúng bằng số ghế yêu cầu; nếu thiếu, transaction rollback toàn bộ. Unique key `(show_id, seat_code)` và conditional update là lớp chống oversell cuối cùng.

**4.2. Inventory không định danh ghế**

Ràng buộc luôn đúng là `capacity >= held + sold` và các giá trị không âm. Lệnh hold dùng compare-and-set hoặc update có điều kiện `capacity - held - sold >= quantity`. Release giảm `held`; commit chuyển cùng quantity từ `held` sang `sold` trong một transaction.

**4.3. Order, payment và ticket**

Unique partial index bảo đảm một reservation chỉ sinh một order, một order item chỉ sinh một ticket, một gateway transaction chỉ được ghi nhận một lần. Một tài khoản chỉ có một order mở trên mỗi suất diễn bằng unique partial index trên `(user_id, show_id)` với status `HOLDING` hoặc `PAYMENT_PENDING`.

Mỗi transition dùng optimistic version và whitelist nguồn/trạng thái đích. Event cũ không được làm state lùi. Giá, tỷ lệ phí, thông tin liên hệ và chính sách được snapshot vào order để thay đổi catalog không sửa lịch sử.

**4.4. Inbox, outbox và idempotency**

Mỗi database phát event có bảng `outbox_events`; mỗi consumer có `processed_messages` với primary key `(consumer_name, event_id)`. Public command có bảng `idempotency_records` gồm key, request hash, resource ID, status và response snapshot. Cùng key nhưng khác request hash trả `409`.

---

## 5. Phân vùng, index và scale dữ liệu

Inventory và reservation được phân vùng logic theo `show_id`; bảng lịch sử lớn partition theo tháng kết hợp hash sub-partition nếu benchmark chứng minh cần thiết. Payment, check-in, outbox và inbox partition theo `created_at` để archive và vacuum độc lập. Index luôn bắt đầu từ access pattern, không index mọi cột.

Read replica chỉ phục vụ catalog/report và các truy vấn chấp nhận độ trễ. Không đọc replica để quyết định availability, payment state, phát vé hay check-in vì replication lag có thể phá bất biến. PgBouncer transaction pooling bảo vệ database; tổng connection budget được phân bổ cứng theo service, không tăng pool tuyến tính theo pod.

Redis Cluster key dùng hash tag để Lua chỉ chạm cùng slot, ví dụ `inv:{showId}:ticketType`, `seat:{showId}:seatId`. Suất diễn quá nóng với vé tự do được chia bucket nội bộ; tổng bucket vẫn được tạo từ capacity cố định nên không thể vượt tổng tồn kho.

---

## 6. Đồng bộ, reconciliation và sửa sai

Inventory ledger ghi mọi delta gồm `HOLD`, `RELEASE`, `COMMIT`, `REFUND_RESTORE` với operation ID duy nhất. Job reconciliation so sánh `held` với reservation còn hiệu lực, `sold` với ticket/order đã trả tiền, và Redis với PostgreSQL. Sai lệch làm đóng admission của đúng suất diễn, phát cảnh báo và rebuild cache từ database; không tự cộng tồn kho khi chưa xác định nguyên nhân.

Payment reconciliation định kỳ lấy trạng thái giao dịch từ MoMo đối chiếu payment attempt và ledger. Ticket reconciliation kiểm tra mọi order `PAID` có đúng số ticket. Outbox monitor phát hiện bản ghi chưa publish; inbox retention chỉ xóa sau khi Kafka retention và thời gian replay an toàn đã qua.

---

## 7. Bảo vệ và vòng đời dữ liệu

PII được mã hóa AES-256-GCM với envelope encryption; khóa dữ liệu theo tenant hoặc miền và khóa chủ trong KMS. Email/số điện thoại dùng blind index HMAC cho tra cứu chính xác và chỉ hiển thị dạng mask cho BTC/check-in. QR secret mã hóa riêng, rotation và revoke được audit. Log/event không chứa plaintext PII, access token hoặc secret.

Backup PostgreSQL dùng PITR với WAL liên tục, snapshot hằng ngày và diễn tập restore theo quý. Mục tiêu khởi đầu cho dữ liệu giao dịch là RPO tối đa 5 phút và RTO tối đa 30 phút; cần business phê duyệt. Redis dùng replica đa availability zone và AOF; Kafka replication factor 3, min in-sync replicas 2 và producer `acks=all`.

Retention được định nghĩa theo loại dữ liệu và yêu cầu pháp lý. Xóa tài khoản dùng anonymization có kiểm soát, không xóa chứng từ tài chính bắt buộc lưu. Dữ liệu offline trên thiết bị check-in được mã hóa và tự xóa sau khi suất diễn kết thúc cộng cửa sổ đồng bộ.
