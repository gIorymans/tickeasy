# High-Concurrency Ticketing Engine

> Tài liệu thiết kế đường nóng đặt vé, Virtual Waiting Room, rate limiting, reservation có TTL, cơ chế chống overselling và kế hoạch thực nghiệm ba chiến lược kiểm soát đồng thời.

---

## 1. Bất biến và mô hình tải

**1.1. Bất biến bắt buộc**

- `available + held + sold = capacity` cho từng inventory bucket.
- Một ghế định danh chỉ ở một trong các trạng thái `AVAILABLE`, `HELD`, `SOLD`.
- Một reservation chỉ được commit hoặc release một lần; thao tác lặp trả cùng kết quả.
- TTL được tính bằng thời gian máy chủ, tuyệt đối từ mốc giữ chỗ đầu tiên và không gia hạn.
- Một user chỉ có một order mở trên mỗi show; tổng vé đã mua cộng đang giữ không vượt purchase limit.
- Admission không đồng nghĩa có vé; Inventory luôn thực hiện kiểm tra cuối.

**1.2. Dạng tải**

Tải mở bán có fan-in rất lớn vào một `show_id`, khác hẳn tải web bình thường. Hệ thống không cố cho toàn bộ request cùng tranh connection/lock; Waiting Room biến spike thành dòng vào có tốc độ giới hạn. Mục tiêu là giữ Inventory ở vùng throughput ổn định, không tối đa hóa số request chạm database.

---

## 2. Virtual Waiting Room

**2.1. Vòng đời queue**

```mermaid
---
config:
  layout: dagre
  theme: neutral
  look: classic
  flowchart:
    nodeSpacing: 100
    rankSpacing: 80
    curve: basis
    diagramPadding: 20
    wrappingWidth: 180
---
flowchart TD
    Request("Người dùng vào trang mở bán")
    Edge("CDN/WAF<br/>IP reputation và bot rule")
    Limit{"Vượt rate limit?"}
    Challenge("CAPTCHA thích ứng")
    Queue("Queue theo show<br/>Redis sorted set")
    Admit{"Còn admission budget?"}
    Token("Admission token ký số<br/>user, show, exp, nonce")
    Reserve("Inventory reserve")
    Requeue("Token hết hạn<br/>quay lại queue theo policy")
    Reject("HTTP 429<br/>Retry-After")

    Request --> Edge --> Limit
    Limit -->|Bot nghi vấn| Challenge
    Challenge -->|Đạt| Queue
    Limit -->|Không| Queue
    Limit -->|Vượt cứng| Reject
    Queue --> Admit
    Admit -->|Chưa| Queue
    Admit -->|Có| Token --> Reserve
    Token -->|Hết hạn chưa dùng| Requeue

    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef reject fill:#ffebee,stroke:#e53935,stroke-width:2px,color:#b71c1c;
    class Request client;
    class Edge,Limit,Challenge,Admit gateway;
    class Queue,Token,Reserve,Requeue service;
    class Reject reject;
```

Queue entry có `queue_id`, `show_id`, `user_id`, thời điểm server, random tie-breaker và trạng thái. Trước giờ mở bán có thể randomize người đã vào pre-queue trong một cửa sổ công bố trước để công bằng; sau giờ mở bán dùng FIFO. WebSocket/SSE chỉ truyền cập nhật vị trí ước tính, polling có jitter là fallback.

Admission controller dùng AIMD: tăng chậm khi Inventory P95, error rate và pool saturation an toàn; giảm mạnh khi vượt ngưỡng. Budget theo show và global, ví dụ cấu hình khởi đầu 200 admission/giây/show nhưng phải hiệu chỉnh bằng benchmark. Queue state không quyết định inventory nên mất queue không gây oversell; chỉ ảnh hưởng công bằng và trải nghiệm.

**2.2. Admission token**

Token ngắn hạn 2–5 phút, ký bằng khóa xoay vòng, chứa `user_id`, `show_id`, `issued_at`, `expires_at`, `nonce`, `queue_id`. Inventory kiểm chữ ký, audience, expiry và chống reuse nonce theo chính sách. Token không được chuyển nhượng; browser binding chỉ là tín hiệu phụ vì IP/device có thể đổi.

---

## 3. Rate limiting nhiều tầng

| Tầng | Key và thuật toán | Mục đích |
|---|---|---|
| CDN/WAF | IP/ASN/device fingerprint; sliding window | Chặn flood và bot thô trước origin |
| Gateway | user ID + IP + route; token bucket | Bảo vệ API và login/payment |
| Waiting Room | show ID; leaky bucket/adaptive budget | Làm phẳng spike vào Inventory |
| Inventory | user + show + idempotency key | Chặn giữ hàng loạt và retry storm |
| Dependency | concurrency limiter/circuit breaker | Bảo vệ DB, Redis, MoMo |

Rate limit phân biệt endpoint: catalog rộng; join queue vừa; reserve rất chặt; payment status có polling interval. Phản hồi `429` luôn có `Retry-After`. CAPTCHA chỉ bật khi risk score cao, đúng yêu cầu không gây ma sát đại trà. Counter phân tán dùng Redis Lua; khi Redis rate-limit cluster lỗi, endpoint nhạy cảm fail closed, catalog có thể degrade theo local limit.

---

## 4. Reservation và TTL

**4.1. Luồng giữ chỗ**

Client gửi `show_id`, seat IDs hoặc quantity, admission token và idempotency key. Inventory xác thực quyền mua, order mở và purchase limit; chạy atomic hold; tạo reservation `HELD` với `expires_at = server_now + 10 phút`; ghi durable record và outbox; trả reservation cùng thời gian server. UI chỉ hiển thị đếm ngược, không tự quyết định hết hạn.

TTL có ba lớp:

- Redis key expiration giúp giải phóng nhanh và phát candidate event, nhưng keyspace notification không được coi là tin cậy.
- Delayed expiry worker dùng sorted set/time wheel quét `expires_at <= now`, gọi release idempotent.
- Database sweeper định kỳ là safety net, dùng `FOR UPDATE SKIP LOCKED` để nhiều worker chạy song song.

Release dùng operation ID và state transition `HELD → EXPIRED/CANCELLED`; sau đó trả inventory đúng một lần. Payment bắt đầu không kéo dài TTL. Tại biên hết hạn, commit và expire cạnh tranh bằng CAS/state transition; chỉ một bên thắng.

**4.2. Thanh toán về trễ**

Nếu callback thành công đến sau TTL, Saga thử commit reservation. Nếu inventory vẫn chứng minh reservation chưa release và chưa bị tái cấp, có thể hoàn tất; nếu chỗ đã cấp lại hoặc không thể chứng minh, không tự đổi ghế và tạo refund 100% với reason `LATE_PAYMENT_INVENTORY_UNAVAILABLE`. Đây là luồng tài chính riêng do nền tảng chịu phí theo nghiệp vụ.

---

## 5. Ba chiến lược kiểm soát đồng thời

**5.1. Database pessimistic locking**

Transaction khóa row inventory bằng `SELECT ... FOR UPDATE`, kiểm tra rồi cập nhật. Với ghế định danh, khóa theo thứ tự seat ID để tránh deadlock. Với vé tự do, khóa một bucket row tạo điểm tuần tự hóa.

Ưu điểm là dễ chứng minh tính đúng, durability cùng transaction và ít thành phần. Nhược điểm là lock wait, connection exhaustion và throughput giảm mạnh trên hot row. Đây là baseline và fallback an toàn, phù hợp tải vừa hoặc ghế phân tán.

**5.2. Distributed lock**

Acquire lock theo `show_id/ticket_type_id` hoặc seat với owner token, lease ngắn và fencing token tăng đơn điệu; cập nhật database chỉ chấp nhận fencing token mới hơn. Release chỉ khi owner token khớp. Không dùng lock Redis đơn giản không fencing vì pause/network partition có thể tạo hai owner hợp lệ theo thời gian.

Ưu điểm là giảm tranh chấp DB và áp dụng được quanh nhiều bước. Nhược điểm là thêm network hop, quản lý lease/fencing khó, lock granularity ảnh hưởng throughput, và lock không thay thế constraint database. Chiến lược này được thực nghiệm nhưng không ưu tiên làm mặc định.

**5.3. Redis Atomic/Lua Script**

Lua chạy một lần trên các key cùng hash slot: kiểm tra admission nonce, idempotency, purchase limit, availability; trừ available; tạo hold metadata và index expiry; trả kết quả. Với seat map, script kiểm toàn bộ seat đều available rồi đổi state atomically. Không gọi network hay database trong script; giới hạn số ghế mỗi lệnh để tránh block Redis.

Ưu điểm là latency thấp và throughput cao vì thao tác atomic tại memory. Nhược điểm là durability/phục hồi phức tạp và hot shard vẫn có giới hạn. Thiết kế đề xuất dùng chiến lược này cho hot path, kết hợp PostgreSQL ledger, AOF, synchronous durability policy phù hợp, write-through durable reservation và reconciliation. Nếu durable write thất bại, hold được release; nếu kết quả mơ hồ, API trả trạng thái pending và resolve bằng idempotency key, không báo thất bại giả để client tạo hold mới.

**5.4. Ma trận lựa chọn**

| Tiêu chí | DB locking | Distributed lock | Redis Lua |
|---|---:|---:|---:|
| Dễ chứng minh đúng | Cao | Trung bình | Trung bình |
| Latency hot key | Cao dần theo contention | Trung bình | Thấp |
| Throughput | Thấp–trung bình | Trung bình | Cao |
| Độ phức tạp vận hành | Thấp | Cao | Cao |
| Durability mặc định | Cao | Phụ thuộc DB | Cần ledger/reconciliation |
| Phương án sử dụng | Baseline/fallback | Phương án đối chứng | Mặc định sau khi đạt test |

Quyết định cuối không dựa trên benchmark throughput đơn thuần. Một chiến lược chỉ đạt nếu overselling bằng 0, không mất hold đã trả thành công, phục hồi được sau crash và P99 không tạo tail latency mất kiểm soát.

---

## 6. Cơ chế chống overselling nhiều lớp

Lớp admission hạn chế concurrency; Redis Lua/CAS đảm bảo atomic ở hot state; idempotency chặn retry trùng; database conditional update và constraint là hàng rào bền vững; state machine chặn transition lùi; Saga chỉ phát ticket sau commit; reconciliation phát hiện sai lệch; circuit breaker đóng reserve khi dependency không đủ bằng chứng.

Đối với lỗi không xác định như timeout sau khi gửi lệnh, hệ thống trả `202 PROCESSING` cùng operation ID. Client truy vấn kết quả, không được tự tạo request mới. Tinh thần chung là fail closed với inventory: thà tạm thời không bán còn hơn bán khi không chứng minh được chỗ.

---

## 7. Thực nghiệm concurrency

Mỗi chiến lược chạy cùng dataset và API contract: 100 vé tự do và một case 100 ghế; lần lượt 1.000, 5.000 và 10.000 virtual users cùng tranh trong 1–10 giây. Mỗi cấu hình lặp tối thiểu 5 lần sau warm-up, tài nguyên cố định, database/cache reset về snapshot giống nhau.

Các assertion bắt buộc sau mỗi run:

- Số reservation thành công không vượt capacity.
- `sold + held + available = capacity`, không số âm.
- Không có hai reservation thắng cho cùng ghế.
- Số ticket bằng tổng quantity của order đã commit.
- Request lặp cùng idempotency key trả cùng reservation.
- Sau TTL cộng grace period, mọi hold chưa trả tiền được release đúng một lần.

Thu thập throughput, P50/P95/P99, error/timeout, lock wait, deadlock, DB connections, Redis CPU/script duration, network, retry, overselling rate và recovery time sau kill process/failover. Báo cáo phải kèm confidence interval hoặc ít nhất median/min/max giữa các lần chạy, không chỉ chọn run đẹp nhất.
