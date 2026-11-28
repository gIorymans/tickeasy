# Event contracts

> Hợp đồng domain event trên Kafka cho luồng duyệt sự kiện, giữ chỗ, đơn hàng, thanh toán và phát vé (Sprint 2). Mỗi event có một JSON Schema (draft 2020-12) trong `schemas/`, kèm ví dụ trong từ khóa `examples`.

---

## 1. Envelope

Mọi message dùng envelope chuẩn của `common-kafka` (`EventEnvelope`) do `common-outbox` sinh ra, schema tại [schemas/envelope.schema.json](schemas/envelope.schema.json):

- Trường envelope viết snake_case: `event_id`, `event_type`, `event_version`, `occurred_at`, `producer`, `correlation_id`, `causation_id` (có thể null), `payload`.
- Header Kafka: `event_id`, `event_type`, `event_version`.
- Trường trong `payload` viết camelCase. ID sự kiện bán vé luôn tên `catalogEventId` để không nhầm với `event_id` của envelope.
- Thời gian là chuỗi ISO 8601 UTC. Tiền là số nguyên VND (đơn vị nhỏ nhất) kèm `currency` ISO 4217.
- Consumer chống trùng theo `event_id` bằng `InboxService`; event lỗi schema hoặc `event_version` không hỗ trợ được retry rồi chuyển sang `<topic>-dlt` nguyên `event_id`.
- Thay đổi không tương thích (đổi tên, đổi kiểu, bỏ trường bắt buộc) phải tăng `event_version` và thêm file `*.v<N>.schema.json`; thêm trường tùy chọn thì giữ version.

## 2. Topic và key

| Topic (`KafkaTopics`) | Kafka key (`aggregate_id`) | `aggregate_type` | Event |
|---|---|---|---|
| `event-lifecycle-events` (`EVENT_LIFECYCLE_TOPIC`) | `catalogEventId` | `EVENT` | `EVENT_APPROVED` |
| `order-events` (`ORDER_TOPIC`) | `orderId` / `refundRequestId` | `ORDER` / `REFUND_BATCH` | `ORDER_PAID`, `ORDER_CANCELLED`, `ORDER_AUTO_REFUND_REQUESTED`, `ORDER_REFUND_REQUESTED`, `ORGANIZER_ORDER_REFUND_COMPLETED`, `REFUND_BATCH_COMPLETED` |
| `payment-events` (`PAYMENT_TOPIC`) | `orderId` | `PAYMENT` | `PAYMENT_SUCCEEDED`, `PAYMENT_FAILED`, `PAYMENT_REFUNDED`, `REFUND_SUCCEEDED`, `REFUND_FAILED` |
| `ticket-events` (`TICKET_TOPIC`) | `orderId` | `TICKET` | `TICKETS_ISSUED`, `TICKET_CHECKED_IN` |
| `refund-request-events` (`REFUND_REQUEST_TOPIC`) | `refundRequestId` | `REFUND_REQUEST` | `REFUND_REQUEST_SUBMITTED`, `ORGANIZER_REFUND_APPROVED`, `ORGANIZER_REFUND_REJECTED` |
| `settlement-events` (`SETTLEMENT_TOPIC`) | `settlementId` / `debtId` | `SETTLEMENT` / `ORGANIZER_DEBT` | `SETTLEMENT_APPROVED`, `ORGANIZER_DEBT_CREATED`, `ORGANIZER_DEBT_PAID` |

Event thanh toán và vé dùng `orderId` làm key để mọi event của một đơn nằm cùng partition và giữ thứ tự tương đối.

## 3. Danh sách event

| Event | v | Producer | Consumer chính | Schema |
|---|---|---|---|---|
| `EVENT_APPROVED` | 1 | Catalog | Booking | [event-approved.v1](schemas/event-lifecycle/event-approved.v1.schema.json) |
| `ORGANIZER_REFUND_APPROVED` | 1 | Catalog | Booking, Ticketing, Analytics | [organizer-refund-approved.v1](schemas/event-lifecycle/organizer-refund-approved.v1.schema.json) |
| `ORDER_PAID` | 1 | Booking | Ticketing, Notification, Analytics | [order-paid.v1](schemas/order/order-paid.v1.schema.json) |
| `ORDER_CANCELLED` | 1 | Booking | Ticketing, Notification, Analytics | [order-cancelled.v1](schemas/order/order-cancelled.v1.schema.json) |
| `ORDER_AUTO_REFUND_REQUESTED` | 1 | Booking | Payment | [order-auto-refund-requested.v1](schemas/order/order-auto-refund-requested.v1.schema.json) |
| `ORDER_REFUND_REQUESTED` | 1 | Booking | Payment | [order-refund-requested.v1](schemas/order/order-refund-requested.v1.schema.json) |
| `ORGANIZER_ORDER_REFUND_COMPLETED` | 1 | Booking | Analytics, Notification, Ticketing | [organizer-order-refund-completed.v1](schemas/order/organizer-order-refund-completed.v1.schema.json) |
| `REFUND_BATCH_COMPLETED` | 1 | Booking | Analytics, Notification | [refund-batch-completed.v1](schemas/order/refund-batch-completed.v1.schema.json) |
| `PAYMENT_SUCCEEDED` | 1 | Payment | Booking | [payment-succeeded.v1](schemas/payment/payment-succeeded.v1.schema.json) |
| `PAYMENT_FAILED` | 1 | Payment | Booking | [payment-failed.v1](schemas/payment/payment-failed.v1.schema.json) |
| `PAYMENT_REFUNDED` | 1 | Payment | Booking, Notification | [payment-refunded.v1](schemas/payment/payment-refunded.v1.schema.json) |
| `REFUND_SUCCEEDED` | 1 | Payment | Booking | [refund-succeeded.v1](schemas/payment/refund-succeeded.v1.schema.json) |
| `REFUND_FAILED` | 1 | Payment | Booking | [refund-failed.v1](schemas/payment/refund-failed.v1.schema.json) |
| `TICKETS_ISSUED` | 1 | Ticketing | Notification, Analytics | [tickets-issued.v1](schemas/ticket/tickets-issued.v1.schema.json) |
| `TICKET_CHECKED_IN` | 1 | Ticketing | Analytics | [ticket-checked-in.v1](schemas/ticket/ticket-checked-in.v1.schema.json) |
| `REFUND_REQUEST_SUBMITTED` | 1 | Catalog | Read model | Chưa có schema; payload `RefundRequestSubmittedPayload` |
| `ORGANIZER_REFUND_REJECTED` | 1 | Catalog | Analytics (release hold theo `refundRequestId`), Notification | Chưa có schema; payload `OrganizerRefundRejectedPayload` |
| `SETTLEMENT_APPROVED` | 1 | Analytics | Notification | [settlement-approved.v1](schemas/settlement/settlement-approved.v1.schema.json) |
| `ORGANIZER_DEBT_CREATED` | 1 | Analytics | Notification | [organizer-debt-created.v1](schemas/settlement/organizer-debt-created.v1.schema.json) |
| `ORGANIZER_DEBT_PAID` | 1 | Analytics | Notification | [organizer-debt-paid.v1](schemas/settlement/organizer-debt-paid.v1.schema.json) |

`EVENT_APPROVED` là đề xuất từ phía nhận (Booking), cần chủ Catalog xác nhận trước khi phát bản thật.

Trường tùy chọn đã thêm vào `EVENT_APPROVED` v1 (tương thích ngược, đều lấy từ dữ liệu Catalog): `venueName`, `venueAddress`, `cityName` (`{vi, en}`), `venueLocation` (`{lat, lng}`), `sessions[].zones[].color`, `sessions[].seats[].x`, `sessions[].seats[].y`. Chưa có nguồn nên chưa đưa vào: `organizerName`, `gateName`, `entryInstructions`, `sessions[].seatMap {width, height, stage}`, `zones[].shape`.

## 4. Quy ước ID

- `catalogEventId`, `orgId`, `orderId`, `orderItemId`, `paymentTransactionId`, `refundId`, `ticketId`, `buyerAccountId`: UUID.
- `sessionId`, `ticketTypeId`: UUID do Catalog cấp (thống nhất UUID trong Sprint 2).
- `seatId`, `priceTierId`, `groupDiscountId`, `seatMapId`, `categoryId`: MongoDB ObjectId 24 ký tự hex do Catalog cấp.
- `zoneId`: mã phân khu chuỗi tự do do BTC đặt trên sơ đồ ghế.
