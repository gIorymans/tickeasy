# Request REST Client - Ticketing

> Kiểm tra thủ công nhóm API vé của người mua (Vé của tôi, chi tiết vé, khóa QR động) qua Gateway, và consumer phát vé sau thanh toán.

## 1. Chuẩn bị dữ liệu

Bảng `tickets` giữ đúng [ticketing-service.md](../../../07-databases/ticketing-service.md): không lưu chủ vé hay giờ suất diễn. Ticketing hỏi chủ vé qua gRPC Booking `GetOrder`/`ListBuyerOrderIds` và giờ suất diễn qua gRPC Catalog `GetSession` ([dynamic-qr-flow.md](../../../03-architecture/dynamic-qr-flow.md) mục 1.1). Vì vậy cần cả ba nguồn dữ liệu:

1. Ticketing (migration V001-V002, Flyway tự áp khi service khởi động): [seed-test-data.sql](seed-test-data.sql).
2. Booking: [seed-booking-orders.sql](seed-booking-orders.sql) tạo đơn ...0601-...0608 và ...0610 làm chủ vé.
3. Catalog: các suất diễn ...0501-...0507 theo bảng dưới (Catalog cấp qua `GetSession`; seed Catalog do chủ Catalog chuẩn bị).

```bash
docker exec -i tickeasy-infra-postgres-1 psql -U tickeasy -d ticketing -v ON_ERROR_STOP=1 < docs/09-apis/requests/ticketing/seed-test-data.sql
docker exec -i tickeasy-infra-postgres-1 psql -U tickeasy -d booking -v ON_ERROR_STOP=1 < docs/09-apis/requests/ticketing/seed-booking-orders.sql
```

Hai script chạy lại được nhiều lần. Suất diễn trên Catalog phải có mốc giờ tương đối với thời điểm kiểm thử như bảng sau, nếu không qrState và tab sẽ khác mong đợi:

| session_id | startsAt | endsAt | checkinOpensAt | checkinClosesAt |
|---|---|---|---|---|
| `...0501` | now + 2h | now + 5h | now − 1h | now + 3h |
| `...0502` | now + 5d | now + 5d 3h | now + 5d − 2h | now + 5d 1h |
| `...0503` | now + 23h50m | now + 26h50m | now + 21h50m | now + 24h50m |
| `...0504` | now − 1h | now + 2h | now − 3h | now + 30m |
| `...0505` | now + 3h | now + 6h | now + 1h | now + 4h |
| `...0506` | now + 4h | now + 7h | now + 2h | now + 5h |
| `...0507` | now − 3d | now − 3d + 3h | now − 3d − 2h | now − 3d + 1h |

Mọi id đầy đủ dạng `00000000-0000-4000-8000-000000000501`; `event_id` của vé seed là `...0012`.

Tài khoản đăng nhập lấy từ seed Identity (mật khẩu `P@ssw0rd`):

| Email | Vai trò trong kiểm thử |
|---|---|
| `user@tickeasy.test` | Chủ các đơn ...0601-...0607, ...0610 (`00000000-0000-0000-0000-0000000000b1`) |
| `other-user@tickeasy.test` | Có đơn PAID trong Booking nhưng không có vé seed |

Vé seed:

| id | Trạng thái vé | Đơn (trạng thái Booking) | Suất | qrState mong đợi | Tab |
|---|---|---|---|---|---|
| `...0701` | VALID, VIP A1 | `...0601` (PAID) | `...0501` | ACTIVE | UPCOMING |
| `...0702` | VALID, VIP A2 | `...0601` (PAID) | `...0501` | ACTIVE | UPCOMING |
| `...0703` | VALID, GA, không email | `...0602` (PAID) | `...0502` | LOCKED | UPCOMING |
| `...0704` | VALID, Standard C7 | `...0603` (PAID) | `...0503` | ACTIVE | UPCOMING |
| `...0705` | CHECKED_IN, VIP B3 | `...0604` (PAID) | `...0504` | USED | UPCOMING |
| `...0706` | VOIDED, GA | `...0605` (CANCELLED, đã thanh toán) | `...0505` | VOIDED | UPCOMING |
| `...0707` | CANCELLATION_PENDING | `...0606` (CANCELLATION_PENDING) | `...0506` | VOIDED | UPCOMING |
| `...0708` | VALID, chưa quét | `...0607` (PAID) | `...0507` | EXPIRED | PAST |
| `...0709` | VALID | `...0608` (PAID, tài khoản khác) | `...0501` | 403 với `user@tickeasy.test` | |
| `...0710` | VALID | `...0609` (Booking không có) | `...0501` | 403 với `user@tickeasy.test` | |

Đơn `...0610` (PENDING_PAYMENT, chưa có `paid_at`) không được `ListBuyerOrderIds` trả về. `qr_secret_hash` của vé seed là SHA-256 base64 của chuỗi cố định, chỉ dùng kiểm thử.

## 2. Danh sách request

| # | API | File |
|---|---|---|
| 01 | GET api/v1/accounts/me/tickets | [01-get-my-tickets-request.md](01-get-my-tickets-request.md) |
| 02 | GET api/v1/tickets/{ticketId} | [02-get-ticket-request.md](02-get-ticket-request.md) |
| 03 | GET api/v1/tickets/{ticketId}/qr-credential | [03-get-ticket-qr-credential-request.md](03-get-ticket-qr-credential-request.md) |

## 3. Kiểm thử consumer phát vé

Ticketing nghe `ORDER_PAID` trên topic `order-events` (consumer `ticketing.order-events`, group `ticketing-service`), tạo một vé `VALID` cho mỗi phần tử `items` với `qr_secret_hash = Base64(HMAC-SHA256(TICKETING_QR_SECRET_KEY, ticketId + sessionId))`, rồi ghi `TICKETS_ISSUED` vào outbox, relay đẩy lên `ticket-events`. Payload theo [order-paid.v1](../../../../libs/tickeasy-contracts/event-contracts/schemas/order/order-paid.v1.schema.json) và [tickets-issued.v1](../../../../libs/tickeasy-contracts/event-contracts/schemas/ticket/tickets-issued.v1.schema.json).

Gửi một envelope `ORDER_PAID` (một dòng JSON, key là `orderId`):

```bash
docker exec -i tickeasy-infra-kafka-1 /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic order-events --property parse.key=true --property key.separator='|'
```

```text
00000000-0000-4000-8000-000000000621|{"event_id":"00000000-0000-4000-8000-000000000e21","event_type":"ORDER_PAID","event_version":1,"occurred_at":"2026-11-15T08:00:00Z","producer":"booking-service","correlation_id":"manual-test","causation_id":null,"payload":{"orderId":"00000000-0000-4000-8000-000000000621","catalogEventId":"00000000-0000-4000-8000-000000000012","eventName":"Đêm nhạc mùa thu","orgId":"00000000-0000-4000-8000-0000000000a1","sessionId":"00000000-0000-4000-8000-000000000501","sessionNo":1,"sessionStartAt":"2026-12-24T12:00:00Z","buyerAccountId":"00000000-0000-0000-0000-0000000000b1","contact":{"name":"Nguyen Van A","email":"user@tickeasy.test","phone":"0901234567"},"voucherId":null,"paymentTransactionId":"00000000-0000-4000-8000-000000000d21","subtotalAmount":1000000,"organizerDiscountAmount":0,"platformDiscountAmount":0,"payableAmount":1000000,"platformFeeRateBp":500,"platformFeeAmount":50000,"gatewayPaymentFeeAmount":20000,"feeConfigVersion":"finance-v1","currency":"VND","paidAt":"2026-11-15T08:00:00Z","items":[{"orderItemId":"00000000-0000-4000-8000-000000000c21","ticketTypeId":"00000000-0000-4000-8000-000000000302","ticketTypeName":"Vé đứng","seatType":"GA","seatId":null,"seatLabel":null,"quantity":1,"listPrice":500000,"salePrice":500000,"discountAllocated":0,"paidPrice":500000,"platformFeeAmount":25000},{"orderItemId":"00000000-0000-4000-8000-000000000c22","ticketTypeId":"00000000-0000-4000-8000-000000000301","ticketTypeName":"VIP","seatType":"NUMBERED","seatId":"65a000000000000000000601","seatLabel":"A1","quantity":1,"listPrice":500000,"salePrice":500000,"discountAllocated":0,"paidPrice":500000,"platformFeeAmount":25000}]}}
```

Kiểm tra trên database `ticketing`:

| Ca | Thao tác | Mong đợi |
|---|---|---|
| Phát vé | Gửi dòng trên | `tickets` có 2 dòng `order_id = ...0621`, `status = VALID`, `qr_secret_hash` khác nhau; `inbox_events` có `(ticketing.order-events, ...0e21)`; `outbox_events` có 1 dòng `TICKETS_ISSUED`, `aggregate_id = ...0621`, `causation_id = ...0e21`, sau đó chuyển `PUBLISHED` |
| Gửi lặp cùng `event_id` | Gửi lại đúng dòng trên | Không thêm vé, không thêm outbox (inbox chặn) |
| Gửi lặp khác `event_id`, cùng đơn | Đổi `event_id` thành `...0e22` rồi gửi | Inbox ghi `...0e22` nhưng không thêm vé, không thêm `TICKETS_ISSUED` (đơn đã có vé) |
| Sai schema | Bỏ `items` hoặc đặt `sessionId` không phải UUID | Không tạo vé; sau 3 lần thử message sang `order-events-dlt` nguyên `event_id` |
| Sai version | Đặt `event_version` = 2 | Như sai schema |
| Event khác | Đặt `event_type` = `ORDER_CANCELLED` | Bỏ qua, không ghi inbox (xử lý ở sprint sau) |

```sql
SELECT id, order_item_id, ticket_class_name, seat_label, status FROM tickets WHERE order_id = '00000000-0000-4000-8000-000000000621';
SELECT event_type, aggregate_id, causation_id, status FROM outbox_events WHERE aggregate_id = '00000000-0000-4000-8000-000000000621';
SELECT * FROM inbox_events WHERE consumer = 'ticketing.order-events';
```

Hai consumer nhận cùng một `ORDER_PAID` đồng thời không tái hiện được bằng thao tác thủ công đơn lẻ; inbox chống trùng bằng khóa chính `(consumer, event_id)` trong cùng transaction với vé và outbox. Vé phát từ đơn `...0621` không hiện trong "Vé của tôi" cho đến khi Booking có đơn này (`paid_at` khác null).

Dọn dữ liệu sau kiểm thử:

```sql
DELETE FROM tickets WHERE order_id = '00000000-0000-4000-8000-000000000621';
DELETE FROM outbox_events WHERE aggregate_id = '00000000-0000-4000-8000-000000000621';
DELETE FROM inbox_events WHERE consumer = 'ticketing.order-events' AND event_id IN ('00000000-0000-4000-8000-000000000e21', '00000000-0000-4000-8000-000000000e22');
```
