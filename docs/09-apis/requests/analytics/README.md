# Request REST Client - Analytics

> Kiểm tra thủ công nhóm API quyết toán và công nợ của ban tổ chức (Analytics) qua Gateway.

## 1. Chuẩn bị dữ liệu

1. Chạy seed Identity ([identity/README.md](../identity/README.md) mục 1) để có tài khoản và tổ chức A `...00a1`, B `...00b1`.
2. Chạy [seed-test-data.sql](seed-test-data.sql) trên database `analytics` local (cần migration V001-V003). Script chạy lại được nhiều lần và đưa dữ liệu về trạng thái ban đầu:

```bash
docker exec -i tickeasy-infra-postgres-1 psql -U tickeasy -d analytics -v ON_ERROR_STOP=1 < docs/09-apis/requests/analytics/seed-test-data.sql
```

3. Analytics gọi Identity qua gRPC (`IDENTITY_GRPC_TARGET`) để kiểm tra vai trò hiện tại; Identity phải đang chạy. API gửi thanh toán công nợ cần `MINIO_ENABLED=true`.

Tài khoản (mật khẩu `P@ssw0rd`): `rep@tickeasy.test` là Quản lý tổ chức A; `event-manager@tickeasy.test` là Nhân viên quản lý sự kiện tổ chức A, không được xem quyết toán.

Id đầy đủ có dạng `00000000-0000-4000-8000-000000000501`.

| Settlement | Tổ chức | Trạng thái | Ghi chú |
|---|---|---|---|
| `...0501` | A | PARTIALLY_PAID | Có bảng kê 5 dòng, đã chi 5.000.000 trên 9.200.000 |
| `...0502` | A | ON_HOLD | Hold `REFUND_REQUEST` tham chiếu `...0d01` |
| `...0503` | A | APPROVED | Không giải ngân, công nợ `...0601` |
| `...0504` | B | CALCULATED | Công nợ `...0602`, tổ chức A không thấy |
| `...0505` | A | APPROVED | Công nợ `...0603` đã trả |
| `...0506` | A | APPROVED | Công nợ `...0604` có lần gửi chờ xác minh |

| Công nợ | Trạng thái | Thanh toán đã gửi |
|---|---|---|
| `...0601` | UNPAID, 150.000 | `TEST-DEBT-REJECTED` bị từ chối, được gửi lại |
| `...0602` | UNPAID, tổ chức B | |
| `...0603` | PAID, 30.000 | `TEST-DEBT-VERIFIED` đã xác minh |
| `...0604` | UNPAID, 90.000 | `TEST-DEBT-PENDING` đang chờ xác minh |

## 2. Danh sách request

| # | API | File |
|---|---|---|
| 01 | `GET api/v1/organizations/current/settlements` | [01-get-current-organization-settlements-request.md](01-get-current-organization-settlements-request.md) |
| 02 | `GET api/v1/organizations/current/settlements/{settlementId}` | [02-get-current-organization-settlement-request.md](02-get-current-organization-settlement-request.md) |
| 03 | `GET api/v1/organizations/current/settlements/{settlementId}/statement` | [03-get-current-organization-settlement-statement-request.md](03-get-current-organization-settlement-statement-request.md) |
| 04 | `GET api/v1/organizations/current/debts` | [04-get-current-organization-debts-request.md](04-get-current-organization-debts-request.md) |
| 05 | `GET api/v1/organizations/current/debts/{debtId}` | [05-get-current-organization-debt-request.md](05-get-current-organization-debt-request.md) |
| 06 | `POST api/v1/organizations/current/debts/{debtId}/payments` | [06-post-current-organization-debt-payments-request.md](06-post-current-organization-debt-payments-request.md) |

## 3. Hành vi đi kèm, không có API REST

gRPC `tickeasy.analytics.v1.SettlementHold` (cổng `ANALYTICS_GRPC_PORT`, mặc định 9096) cho Catalog gọi khi tiếp nhận yêu cầu hoàn tiền của BTC: `CheckRefundEligibility`, `PlaceRefundHold`, `ReleaseRefundHold`. Hợp đồng nằm ở `libs/tickeasy-common/common-grpc/src/main/proto/analytics/settlement_hold.proto`. Thử nhanh bằng grpcurl (server không bật reflection nên phải trỏ tới file proto):

```bash
grpcurl -plaintext -import-path libs/tickeasy-common/common-grpc/src/main/proto -proto analytics/settlement_hold.proto -d '{"organization_id":"00000000-0000-4000-8000-0000000000a1","event_id":"00000000-0000-4000-8000-000000000e03","refund_request_id":"00000000-0000-4000-8000-000000000d02"}' localhost:9096 tickeasy.analytics.v1.SettlementHold/PlaceRefundHold
```

Với `...0503` (APPROVED, chưa chi), lệnh trên thu hồi approval: `settlement_approval_revocations` có một dòng, settlement chuyển ON_HOLD. Gọi `ReleaseRefundHold` với `...0d02` đưa settlement về CALCULATED (không trở lại APPROVED). Với `...0501` (đã chi), `PlaceRefundHold` trả FAILED_PRECONDITION, trailer `error-code` = `ANALYTICS_SETTLEMENT_ALREADY_PAID_OUT`.

**Consumer `refund-request-events`** (`analytics.refund-request-events`): khi nhận `ORGANIZER_REFUND_REJECTED` v1, Analytics release hold `REFUND_REQUEST` theo `payload.refundRequestId`; settlement chỉ về `CALCULATED` khi không còn hold `ACTIVE` nào khác. `ORGANIZER_REFUND_APPROVED` và `REFUND_REQUEST_SUBMITTED` được bỏ qua vì hold phải giữ tới khi refund batch hoàn tất. Chống xử lý trùng theo `event_id` qua `inbox_events`; sai version hoặc payload thiếu `refundRequestId`/`orgId` thì retry rồi sang `refund-request-events-dlt`.

| Event | Điều kiện | Kết quả mong đợi |
|---|---|---|
| `ORGANIZER_REFUND_REJECTED` | Hold `...0531` (`...0d01`) đang `ACTIVE` trên `...0502` | Hold `RELEASED`, `...0502` về `CALCULATED`, 1 dòng inbox |
| `ORGANIZER_REFUND_REJECTED` gửi lại cùng `event_id` | Đã xử lý | Không đổi gì, vẫn 1 dòng inbox |
| `ORGANIZER_REFUND_REJECTED` | Sự kiện chưa có settlement nên không có hold | Ghi inbox, log `No settlement hold` |
| `ORGANIZER_REFUND_APPROVED` | Bất kỳ | Bỏ qua, hold giữ `ACTIVE` |

## Phụ lục: consumer ghi sổ tài chính (Sprint 2)

Kiểm tra thủ công consumer ghi sổ tài chính của Analytics cho luồng mua vé Sprint 2. Sprint này Analytics chưa có API REST; dữ liệu vào bằng message Kafka.

### 1. Chuẩn bị

Analytics nghe topic `order-events` (consumer `analytics.order-events`, group `analytics-service`) và ghi `settlement_financial_facts` theo [analytics-service.md](../../../07-databases/analytics-service.md) mục 2.1 và [organizer-settlement-flow.md](../../../03-architecture/organizer-settlement-flow.md) mục 3. Payload theo [order-paid.v1](../../../../libs/tickeasy-contracts/event-contracts/schemas/order/order-paid.v1.schema.json) và [order-cancelled.v1](../../../../libs/tickeasy-contracts/event-contracts/schemas/order/order-cancelled.v1.schema.json).

- Flyway tự áp V001-V003 khi service khởi động (`spring.flyway.enabled=true`); V003 chỉ thêm index.
- Không cần seed: fact lấy toàn bộ từ snapshot trên event, Analytics không gọi Booking hay Payment.
- Chạy service: `.\run.ps1 analytics`.

Mở producer (mỗi dòng là `key|envelope`, key là `orderId`):

```bash
docker exec -i tickeasy-infra-kafka-1 /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic order-events --property parse.key=true --property key.separator='|'
```

### 2. Quy tắc ghi sổ

| Event | Điều kiện | Kết quả |
|---|---|---|
| `ORDER_PAID` v1 | Đơn chưa có fact `ORDER_PAID` | 1 dòng `fact_type = ORDER_PAID` |
| `ORDER_PAID` v1 | Đơn đã có fact `ORDER_PAID` (gửi lại với `event_id` khác) | Ghi inbox, không thêm fact |
| `ORDER_CANCELLED` v1 | `wasPaid = false`, lý do `PAYMENT_FAILED` hoặc `PAYMENT_EXPIRED` | Ghi inbox, không có fact: đơn chưa thanh toán không phát sinh dòng tiền |
| `ORDER_CANCELLED` v1 | `wasPaid = true` (người mua hủy đơn đã thanh toán) | Chưa hỗ trợ ở Sprint 2: thử lại rồi sang `order-events-dlt` nguyên `event_id` để phát lại khi luồng hủy đơn có đủ phí refund |
| `ORDER_AUTO_REFUND_REQUESTED` | | Bỏ qua, không ghi inbox |

Ánh xạ cột của fact `ORDER_PAID`:

| Cột | Nguồn |
|---|---|
| `source_event_id` | `event_id` của envelope |
| `event_id`, `org_id`, `session_id`, `order_id`, `voucher_id`, `payment_transaction_id` | `catalogEventId`, `orgId`, `sessionId`, `orderId`, `voucherId`, `paymentTransactionId` |
| `session_name`, `session_start_at` | `"Suất " + sessionNo`, `sessionStartAt` |
| `gross_amount` | `subtotalAmount` |
| `organizer_discount_amount`, `platform_discount_amount`, `payable_amount` | Cùng tên trên payload; `payableAmount` phải bằng `subtotalAmount - organizerDiscountAmount - platformDiscountAmount` |
| `platform_subsidy_amount` | `platformDiscountAmount` (sàn bù ngân sách marketing) |
| `platform_fee_amount`, `gateway_payment_fee_amount` | `platformFeeAmount`, `gatewayPaymentFeeAmount` |
| `refunded_amount`, `retained_amount`, `gateway_refund_fee_amount`, `organizer_liability_amount` | 0 |
| `fee_config_version`, `currency`, `occurred_at` | `feeConfigVersion`, `currency`, `paidAt` |

`contact` và `items` không được đọc, nên Analytics không lưu thông tin cá nhân của người mua.

### 3. Message mẫu

Đơn đã thanh toán, có voucher do sàn tài trợ (`ORDER_PAID`, `event_id` `...0f01`):

```text
00000000-0000-4000-8000-000000000f61|{"event_id":"00000000-0000-4000-8000-000000000f01","event_type":"ORDER_PAID","event_version":1,"occurred_at":"2026-11-15T08:00:00Z","producer":"booking-service","correlation_id":"manual-test","causation_id":null,"payload":{"orderId":"00000000-0000-4000-8000-000000000f61","catalogEventId":"00000000-0000-4000-8000-000000000012","eventName":"Đêm nhạc mùa thu","orgId":"00000000-0000-4000-8000-0000000000a1","sessionId":"00000000-0000-4000-8000-000000000501","sessionNo":1,"sessionStartAt":"2026-12-24T12:00:00Z","buyerAccountId":"00000000-0000-0000-0000-0000000000b1","contact":{"name":"Nguyen Van A","email":"user@tickeasy.test","phone":"0901234567"},"voucherId":"00000000-0000-4000-8000-000000000f91","paymentTransactionId":"00000000-0000-4000-8000-000000000f71","subtotalAmount":1000000,"organizerDiscountAmount":0,"platformDiscountAmount":50000,"payableAmount":950000,"platformFeeRateBp":500,"platformFeeAmount":50000,"gatewayPaymentFeeAmount":19000,"feeConfigVersion":"finance-v1","currency":"VND","paidAt":"2026-11-15T08:00:00Z","items":[{"orderItemId":"00000000-0000-4000-8000-000000000f81","ticketTypeId":"00000000-0000-4000-8000-000000000302","ticketTypeName":"Vé đứng","seatType":"GA","seatId":null,"seatLabel":null,"quantity":1,"listPrice":500000,"salePrice":500000,"discountAllocated":25000,"paidPrice":475000,"platformFeeAmount":25000},{"orderItemId":"00000000-0000-4000-8000-000000000f82","ticketTypeId":"00000000-0000-4000-8000-000000000302","ticketTypeName":"Vé đứng","seatType":"GA","seatId":null,"seatLabel":null,"quantity":1,"listPrice":500000,"salePrice":500000,"discountAllocated":25000,"paidPrice":475000,"platformFeeAmount":25000}]}}
```

Đơn hủy vì thanh toán thất bại (`ORDER_CANCELLED`, `event_id` `...0f02`):

```text
00000000-0000-4000-8000-000000000f62|{"event_id":"00000000-0000-4000-8000-000000000f02","event_type":"ORDER_CANCELLED","event_version":1,"occurred_at":"2026-11-15T08:12:00Z","producer":"booking-service","correlation_id":"manual-test","causation_id":null,"payload":{"orderId":"00000000-0000-4000-8000-000000000f62","catalogEventId":"00000000-0000-4000-8000-000000000012","orgId":"00000000-0000-4000-8000-0000000000a1","sessionId":"00000000-0000-4000-8000-000000000501","buyerAccountId":"00000000-0000-0000-0000-0000000000b1","orderStatus":"CANCELLED","cancellationReasonType":"PAYMENT_FAILED","wasPaid":false,"voucherId":null,"paymentTransactionId":"00000000-0000-4000-8000-000000000f72","orderCancellationId":null,"refundId":null,"payableAmount":500000,"refundedAmount":0,"totalRefundedAmount":null,"retainedAmount":0,"feeConfigVersion":null,"currency":"VND","cancelledAt":"2026-11-15T08:12:00Z","items":[{"orderItemId":"00000000-0000-4000-8000-000000000f83","ticketTypeId":"00000000-0000-4000-8000-000000000302","seatType":"GA","seatId":null}]}}
```

### 4. Các ca kiểm thử

| Ca | Thao tác | Mong đợi trên database `analytics` |
|---|---|---|
| Ghi sổ `ORDER_PAID` | Gửi message `...0f01` | 1 fact `ORDER_PAID`, `order_id = ...0f61`, `session_name = 'Suất 1'`, `gross_amount = 1000000`, `platform_discount_amount = 50000`, `payable_amount = 950000`, `platform_subsidy_amount = 50000`, `platform_fee_amount = 50000`, `gateway_payment_fee_amount = 19000`, các cột refund và liability bằng 0; inbox có `(analytics.order-events, ...0f01)` |
| Gửi lặp cùng `event_id` | Gửi lại đúng message `...0f01` | Không thêm fact; log `Skipped duplicate event` |
| Gửi lặp khác `event_id`, cùng đơn | Đổi `event_id` thành `...0f03` rồi gửi | Inbox ghi `...0f03`, không thêm fact (đơn đã có `ORDER_PAID`) |
| Không có voucher | Đổi `orderId`/key thành `...0f63`, `event_id` `...0f04`, `voucherId` = null, `platformDiscountAmount` = 0, `payableAmount` = 1000000 | Fact mới có `voucher_id` null, `platform_subsidy_amount = 0` |
| Biên số tiền 0 | Đơn `...0f64`, `event_id` `...0f05`, mọi số tiền và phí = 0 | Fact ghi đủ các cột bằng 0 |
| Số tiền lệch | Đơn `...0f65`, `event_id` `...0f06`, `payableAmount` = 900000 (không bằng subtotal trừ giảm giá) | Không có fact, không có inbox; sau 3 lần thử message sang `order-events-dlt` |
| Thiếu trường bắt buộc | Đơn `...0f66`, `event_id` `...0f07`, bỏ `feeConfigVersion` | Như số tiền lệch |
| Sai định dạng ID | Đơn `...0f67`, `event_id` `...0f08`, `sessionId` = `65a000000000000000000501` | Như số tiền lệch |
| Số tiền âm | Đơn `...0f68`, `event_id` `...0f09`, `platformFeeAmount` = -1 | Như số tiền lệch |
| Sai `currency` | Đơn `...0f69`, `event_id` `...0f0a`, `currency` = `USD` | Như số tiền lệch |
| Sai version | `event_version` = 2 với `event_id` `...0f0b` | Như số tiền lệch |
| Hủy trước thanh toán | Gửi message `...0f02` | Không có fact cho `...0f62`; inbox có `...0f02` |
| Hủy do hết hạn | Message `...0f02` đổi `event_id` thành `...0f0c`, `cancellationReasonType` = `PAYMENT_EXPIRED` | Như trên, inbox có `...0f0c` |
| Lý do mâu thuẫn | `event_id` `...0f0d`, `wasPaid` = false, `cancellationReasonType` = `BUYER_CANCELLED` | Không có fact, không có inbox; sang DLT |
| Hủy đơn đã thanh toán | `event_id` `...0f0e`, `wasPaid` = true, `cancellationReasonType` = `BUYER_CANCELLED` | Không có fact, không có inbox; sang DLT để phát lại ở sprint có luồng hủy đơn |
| Event khác | `event_type` = `ORDER_AUTO_REFUND_REQUESTED`, `event_id` `...0f0f` | Bỏ qua, không ghi inbox |

```sql
SELECT fact_type, order_id, session_name, gross_amount, organizer_discount_amount, platform_discount_amount,
       payable_amount, platform_subsidy_amount, platform_fee_amount, gateway_payment_fee_amount,
       refunded_amount, retained_amount, gateway_refund_fee_amount, organizer_liability_amount,
       voucher_id, payment_transaction_id, fee_config_version, occurred_at, source_event_id
FROM settlement_financial_facts
WHERE order_id::text LIKE '00000000-0000-4000-8000-000000000f6%';

SELECT * FROM inbox_events WHERE consumer = 'analytics.order-events' ORDER BY received_at;
```

Xem message trong DLT:

```bash
docker exec -it tickeasy-infra-kafka-1 /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic order-events-dlt --from-beginning --property print.key=true
```

Giới hạn: hai instance nhận cùng một event đồng thời không tái hiện được bằng thao tác thủ công đơn lẻ; inbox chống trùng bằng khóa chính `(consumer, event_id)` và `source_event_id` duy nhất, cùng transaction với fact. Analytics dùng group riêng nên vẫn nhận `order-events` khi Ticketing và Notification đã đọc.

Dọn dữ liệu sau kiểm thử:

```sql
DELETE FROM settlement_financial_facts WHERE order_id::text LIKE '00000000-0000-4000-8000-000000000f6%';
DELETE FROM inbox_events WHERE consumer = 'analytics.order-events' AND event_id::text LIKE '00000000-0000-4000-8000-000000000f0%';
```
