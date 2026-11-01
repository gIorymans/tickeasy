# common-outbox

Transactional outbox để phát domain event lên Kafka, và inbox để consumer chống xử lý trùng theo `event_id`. Dùng cho service PostgreSQL (Identity, Booking, Payment, Ticketing, Analytics, Notification). Catalog dùng MongoDB nên chưa áp dụng được.

---

## 1. Cơ chế

- `OutboxWriter.write(...)` chèn event vào bảng `outbox_events` trong cùng transaction với thay đổi nghiệp vụ. Gọi ngoài transaction sẽ ném `IllegalStateException`.
- `OutboxRelay` chạy nền: khóa lô event `PENDING` bằng `FOR UPDATE SKIP LOCKED`, gửi lên Kafka, rồi đánh dấu `PUBLISHED`. Lỗi thì thử lại với backoff tăng dần; quá `max-attempts` thì chuyển `FAILED` và ghi log `ERROR`.
- Message Kafka có key là `aggregate_id`, value là envelope chuẩn (`event_id`, `event_type`, `event_version`, `occurred_at`, `producer`, `correlation_id`, `causation_id`, `payload`), header gồm `event_id`, `event_type`, `event_version`. `correlation_id` mặc định lấy `traceId` hiện tại.
- Giao hàng at-least-once và không bảo đảm thứ tự tuyệt đối, nên consumer bắt buộc chống trùng bằng `InboxService`.
- Event `PUBLISHED` quá `cleanup.retention` sẽ bị xóa định kỳ.

## 2. Cài đặt

```xml
<dependency>
    <groupId>com.tickeasy</groupId>
    <artifactId>common-outbox</artifactId>
</dependency>
```

```yaml
tickeasy:
  outbox:
    enabled: true
  inbox:
    enabled: true
```

Các thuộc tính khác và giá trị mặc định: `tickeasy.outbox.table-name` (`outbox_events`), `producer` (`spring.application.name`), `relay.poll-interval` (`500ms`), `relay.batch-size` (`100`), `relay.send-timeout` (`10s`), `relay.max-attempts` (`10`), `relay.initial-backoff` (`1s`), `relay.max-backoff` (`5m`), `cleanup.retention` (`7d`), `cleanup.interval` (`1h`); `tickeasy.inbox.table-name` (`inbox_events`).

Service tự thêm migration Flyway cho bảng mình dùng:

```sql
CREATE TABLE outbox_events (
    id UUID PRIMARY KEY,
    aggregate_type VARCHAR(100) NOT NULL,
    aggregate_id VARCHAR(100) NOT NULL,
    topic VARCHAR(255) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    event_version INTEGER NOT NULL,
    payload JSONB NOT NULL,
    producer VARCHAR(100) NOT NULL,
    correlation_id VARCHAR(100),
    causation_id VARCHAR(100),
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(20) NOT NULL,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMP WITH TIME ZONE NOT NULL,
    last_error VARCHAR(500),
    published_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_outbox_events_pending
    ON outbox_events (next_attempt_at, created_at) WHERE status = 'PENDING';
CREATE INDEX idx_outbox_events_published
    ON outbox_events (published_at) WHERE status = 'PUBLISHED';

CREATE TABLE inbox_events (
    consumer VARCHAR(100) NOT NULL,
    event_id UUID NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    received_at TIMESTAMP WITH TIME ZONE,
    processed_at TIMESTAMP WITH TIME ZONE,
    PRIMARY KEY (consumer, event_id)
);
```

## 3. Sử dụng

Phát event cùng transaction:

```java
@Transactional
public OrderResponse createOrder(CreateOrderRequest request) {
  Order order = orderRepository.save(...);
  outboxWriter.write(
      OutboxMessage.builder()
          .topic(KafkaTopics.ORDER_TOPIC)
          .aggregateType("ORDER")
          .aggregateId(order.getId().toString())
          .eventType("ORDER_CREATED")
          .payload(new OrderCreatedPayload(...))
          .build());
  return ...;
}
```

Consumer chống trùng:

```java
@KafkaListener(topics = KafkaTopics.ORDER_TOPIC, groupId = "notification")
public void onOrderEvent(String message) throws JsonProcessingException {
  EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
  inboxService.processOnce("notification.order-events", envelope, this::handle);
}
```

Handler ném exception thì inbox và mọi thay đổi database của handler cùng rollback, error handler của Kafka sẽ retry rồi đẩy sang DLT với nguyên `event_id`.
