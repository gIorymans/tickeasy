# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Webhook do SigNoz gọi, không dùng JWT. Gateway xác thực bằng secret WAITING_ROOM_WEBHOOK_SECRET, gửi dạng
# "Authorization: Bearer <secret>" hoặc Basic auth với password là secret (cấu hình kênh webhook của SigNoz).
# Cảnh báo có label sessionId chỉ áp dụng cho suất diễn đó; không có sessionId thì áp dụng cho mọi suất ở chế độ AUTO.
@baseUrl = http://localhost:8080
@webhookSecret = CHANGE_ME
@sessionId = 6650c2f1a1b2c3d4e5f60001

### SigNoz báo cảnh báo toàn nền tảng đang firing (định dạng Alertmanager)
# Mong đợi: 200, data.processedAlerts = 1, data.skippedAlerts = 0. Mọi suất diễn ở chế độ AUTO bật phòng chờ.
POST {{baseUrl}}/api/v1/internal/waiting-room/trigger
Authorization: Bearer {{webhookSecret}}
Content-Type: application/json

{
  "status": "firing",
  "alerts": [
    {
      "status": "firing",
      "labels": { "alertname": "BOOKING_P95_LATENCY" },
      "fingerprint": "booking-p95-latency"
    }
  ]
}

### SigNoz báo cảnh báo đã hết (resolved)
# Mong đợi: 200. Cảnh báo vẫn được tính thêm WAITING_ROOM_ALERT_RECOVERY_HOLD (mặc định 10 phút), phòng chờ tự tắt sau đó khi hàng chờ đã rỗng.
POST {{baseUrl}}/api/v1/internal/waiting-room/trigger
Authorization: Bearer {{webhookSecret}}
Content-Type: application/json

{
  "status": "resolved",
  "alerts": [
    {
      "status": "resolved",
      "labels": { "alertname": "BOOKING_P95_LATENCY" },
      "fingerprint": "booking-p95-latency"
    }
  ]
}

### Cảnh báo cho một suất diễn, dạng rút gọn
# Mong đợi: 200, data.processedAlerts = 1. Chỉ suất sessionId bật phòng chờ.
POST {{baseUrl}}/api/v1/internal/waiting-room/trigger
Authorization: Bearer {{webhookSecret}}
Content-Type: application/json

{
  "status": "firing",
  "alert": "HIGH_LOAD_OR_LATENCY",
  "sessionId": "{{sessionId}}"
}

### Kết thúc cảnh báo của suất diễn
# Mong đợi: 200, data.processedAlerts = 1.
POST {{baseUrl}}/api/v1/internal/waiting-room/trigger
Authorization: Bearer {{webhookSecret}}
Content-Type: application/json

{
  "status": "resolved",
  "alert": "HIGH_LOAD_OR_LATENCY",
  "sessionId": "{{sessionId}}"
}

### Secret qua Basic auth
# REST Client tự mã hóa base64 cho dạng "Basic user:password".
# Mong đợi: 200.
POST {{baseUrl}}/api/v1/internal/waiting-room/trigger
Authorization: Basic signoz:{{webhookSecret}}
Content-Type: application/json

{
  "status": "resolved",
  "alert": "HIGH_LOAD_OR_LATENCY",
  "sessionId": "{{sessionId}}"
}

### Trạng thái không xác định bị bỏ qua
# Log Gateway ghi "Skipped waiting room alert ..." kèm lý do.
# Mong đợi: 200, data.processedAlerts = 0, data.skippedAlerts = 1.
POST {{baseUrl}}/api/v1/internal/waiting-room/trigger
Authorization: Bearer {{webhookSecret}}
Content-Type: application/json

{
  "status": "pending",
  "alert": "HIGH_LOAD_OR_LATENCY"
}

### Sai secret
# Mong đợi: 401 ERR_WAITING_ROOM_WEBHOOK_UNAUTHORIZED.
POST {{baseUrl}}/api/v1/internal/waiting-room/trigger
Authorization: Bearer wrong-secret
Content-Type: application/json

{
  "status": "firing",
  "alert": "HIGH_LOAD_OR_LATENCY"
}

### Không có secret
# Mong đợi: 401 ERR_WAITING_ROOM_WEBHOOK_UNAUTHORIZED.
# Nếu Gateway chưa đặt WAITING_ROOM_WEBHOOK_SECRET, mọi request (kể cả đúng secret) trả 500 ERR_WAITING_ROOM_WEBHOOK_NOT_CONFIGURED.
POST {{baseUrl}}/api/v1/internal/waiting-room/trigger
Content-Type: application/json

{
  "status": "firing",
  "alert": "HIGH_LOAD_OR_LATENCY"
}
