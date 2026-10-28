# common-idempotency

Chống tạo trùng cho API REST theo header `Idempotency-Key`, lưu trạng thái trên Redis. Dùng cho các API như `POST orders`, `POST orders/{orderId}/payment-sessions`, `POST orders/{orderId}/cancellations`.

---

## 1. Cơ chế

- Khóa lưu trên Redis theo dạng `idempotency:{scope}:{accountId}:{Idempotency-Key}`, nên hai tài khoản không bao giờ dùng chung khóa.
- Request đầu tiên giành khóa bằng `SET NX` với trạng thái `IN_PROGRESS`, chạy method rồi lưu response (status, header, body) trong `response-ttl`.
- Request lặp lại cùng khóa và cùng nội dung (method, path, query, body) nhận lại đúng response cũ, kèm header `Idempotent-Replayed: true`, không chạy lại method.
- Method ném exception hoặc trả 5xx thì khóa được nhả để client thử lại.

| Trường hợp | HTTP | Mã lỗi |
|---|---|---|
| Thiếu header khi bắt buộc | 400 | `ERR_IDEMPOTENCY_KEY_REQUIRED` |
| Header dài quá 255 ký tự hoặc có ký tự không in được | 400 | `ERR_IDEMPOTENCY_KEY_INVALID` |
| Dùng lại khóa cho request khác nội dung | 422 | `ERR_IDEMPOTENCY_KEY_REUSED` |
| Request đầu tiên với khóa này chưa xử lý xong | 409 | `ERR_IDEMPOTENCY_REQUEST_IN_PROGRESS` |

Redis chỉ chặn trùng trong thời gian `response-ttl`. Thao tác có ràng buộc tiền như hủy đơn, hoàn tiền vẫn phải giữ unique constraint `idempotency_key` trong database theo thiết kế.

## 2. Cài đặt

```xml
<dependency>
    <groupId>com.tickeasy</groupId>
    <artifactId>common-idempotency</artifactId>
</dependency>
```

```yaml
tickeasy:
  idempotency:
    enabled: true
```

Các thuộc tính khác và giá trị mặc định: `header-name` (`Idempotency-Key`), `key-prefix` (`idempotency`), `response-ttl` (`24h`), `lock-timeout` (`1m`, phải lớn hơn thời gian xử lý chậm nhất của API). Service cần cấu hình kết nối Redis (`spring.data.redis.*`).

## 3. Sử dụng

Method phải trả về `ResponseEntity`:

```java
@PostMapping("/api/v1/orders")
@Idempotent(scope = "orders.create")
public ResponseEntity<ApiResponse<OrderResponse>> createOrder(
    @Valid @RequestBody CreateOrderRequest request) {
  return ResponseEntity.status(HttpStatus.CREATED)
      .body(ApiResponse.success(orderService.createOrder(request)));
}
```

`@Idempotent(scope = "...", ttl = "PT1H")` đổi thời gian lưu response cho riêng API đó; `required = false` cho phép gọi không kèm header.
