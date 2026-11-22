# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: như 47-get-current-organization-event-refund-impact-request.md; Analytics
# (gRPC 9096) phải chạy. Đưa dữ liệu về ban đầu trước mỗi lượt:
#   db.refund_requests.deleteMany({}); db.refund_request_sessions.deleteMany({});
#   db.event_sessions.updateMany({}, {$unset: {isSalePaused: "", salePausedAt: "",
#     salePausedByRefundRequestId: ""}})
# và xóa hold REFUND_REQUEST trong analytics.settlement_holds nếu có.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}
@eventId = 00000000-0000-4000-8000-000000000201
@sessionId1 = 00000000-0000-4000-8000-000000000301
@sessionId2 = 00000000-0000-4000-8000-000000000302
@paidOutEventId = 00000000-0000-4000-8000-000000000202
@draftEventId = 00000000-0000-4000-8000-000000000205

### Đăng nhập: Quản lý tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "rep@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Quản lý sự kiện (không được gửi yêu cầu)
# Điền tài khoản EVENT_MANAGER của tổ chức A trong seed Identity.
# @name loginEventManager
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "event-manager@tickeasy.test",
  "password": "{{password}}"
}

### Hoàn tiền cho một suất do hủy suất
# Mong đợi 201, data.status PENDING_APPROVAL, data.scope SESSIONS, data.sessions một phần tử,
# data.pausedSessionIds chứa sessionId1 nếu suất còn SCHEDULED và chưa diễn. event_sessions của suất có
# isSalePaused true. refund_request_sessions có _id = sessionId1. catalog_outbox_messages có bản ghi
# REFUND_REQUEST_SUBMITTED topic refund-request-events, aggregateId là refundRequestId.
# data.settlement.settlementExists false khi chưa lập quyết toán; khi đã có quyết toán CALCULATED thì
# Analytics tạo hold và settlement chuyển ON_HOLD; APPROVED chưa chi thì approvalRevoked true.
# @name createSessionRefund
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "scope": "SESSIONS",
  "sessionIds": ["{{sessionId1}}"],
  "reasonType": "SESSION_CANCELLED",
  "reason": "Nghệ sĩ không thể biểu diễn do lý do sức khỏe",
  "announcementText": "Suất diễn 19:30 ngày 18/10 bị hủy. Bạn được hoàn 100% số tiền đã thanh toán."
}

### Yêu cầu giao phạm vi với yêu cầu đang chờ
# Gửi sau ca trên. Toàn bộ sự kiện chứa sessionId1. Mong đợi 409
# CATALOG_REFUND_REQUEST_SCOPE_CONFLICT; không tạo hold mới, không đổi trạng thái suất.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "scope": "EVENT",
  "reasonType": "EVENT_CANCELLED",
  "reason": "Hủy toàn bộ sự kiện",
  "announcementText": "Sự kiện bị hủy, bạn được hoàn 100%."
}

### Suất còn lại, bồi thường
# Mong đợi 201; ORGANIZER_COMPENSATION không đổi trạng thái suất khi được duyệt.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "scope": "SESSIONS",
  "sessionIds": ["{{sessionId2}}"],
  "reasonType": "ORGANIZER_COMPENSATION",
  "reason": "Âm thanh gặp sự cố trong suất diễn",
  "announcementText": "Ban tổ chức hoàn 100% tiền vé để xin lỗi về sự cố âm thanh."
}

### EVENT_CANCELLED với phạm vi SESSIONS
# Mong đợi 400 CATALOG_REFUND_REQUEST_REASON_TYPE_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "scope": "SESSIONS",
  "sessionIds": ["{{sessionId2}}"],
  "reasonType": "EVENT_CANCELLED",
  "reason": "Sai lý do",
  "announcementText": "Nội dung"
}

### Phạm vi EVENT kèm sessionIds
# Mong đợi 400 CATALOG_REFUND_REQUEST_SCOPE_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "scope": "EVENT",
  "sessionIds": ["{{sessionId2}}"],
  "reasonType": "EVENT_INTERRUPTED",
  "reason": "Mưa bão",
  "announcementText": "Nội dung"
}

### Thiếu nội dung thông báo
# Mong đợi 400 CATALOG_REFUND_REQUEST_ANNOUNCEMENT_REQUIRED.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "scope": "SESSIONS",
  "sessionIds": ["{{sessionId2}}"],
  "reasonType": "SESSION_CANCELLED",
  "reason": "Lý do",
  "announcementText": "   "
}

### Sự kiện có quyết toán đã giải ngân
# Mong đợi 409 CATALOG_REFUND_REQUEST_SETTLEMENT_PAID_OUT, không lưu yêu cầu.
POST {{baseUrl}}/api/v1/organizations/current/events/{{paidOutEventId}}/refund-requests
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "scope": "EVENT",
  "reasonType": "EVENT_CANCELLED",
  "reason": "Hủy",
  "announcementText": "Sự kiện bị hủy."
}

### Sự kiện bản nháp
# Mong đợi 409 CATALOG_REFUND_REQUEST_EVENT_NOT_ELIGIBLE.
POST {{baseUrl}}/api/v1/organizations/current/events/{{draftEventId}}/refund-requests
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "scope": "EVENT",
  "reasonType": "EVENT_CANCELLED",
  "reason": "Hủy",
  "announcementText": "Sự kiện bị hủy."
}

### Quản lý sự kiện gửi yêu cầu
# Mong đợi 403 ERR_FORBIDDEN.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-requests
Authorization: Bearer {{eventManagerToken}}
Content-Type: application/json

{
  "scope": "SESSIONS",
  "sessionIds": ["{{sessionId2}}"],
  "reasonType": "SESSION_CANCELLED",
  "reason": "Lý do",
  "announcementText": "Nội dung"
}

# Giới hạn: hai yêu cầu đồng thời chứa cùng suất: một lệnh 201, lệnh còn lại 409
# CATALOG_REFUND_REQUEST_SCOPE_CONFLICT (khóa theo _id của refund_request_sessions, chèn theo thứ tự
# sessionId). Analytics dừng: 503 CATALOG_ANALYTICS_UNAVAILABLE. Lỗi sau khi Analytics đã tạo hold:
# transaction rollback và Catalog gọi ReleaseRefundHold theo refundRequestId.
