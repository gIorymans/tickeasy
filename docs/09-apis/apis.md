# Danh sách API Tickeasy

> Danh sách endpoint REST mà Web App và Scanner App gọi qua API Gateway, nhóm theo module và service sở hữu. Mỗi module ghi mức ưu tiên triển khai; các module cùng mức có thể làm song song. Tài liệu chỉ liệt kê endpoint, không mô tả tham số và body.

---

## 1. Quy ước

**1.1. Đường dẫn**
- Mọi endpoint bắt đầu bằng `api/v1`, đi qua API Gateway.
- `organizations/current` là tổ chức của người đang đăng nhập, quyền xét theo vai trò trong tổ chức.
- `admin` là khu vực Quản lý nền tảng.
- `internal` chỉ dùng giữa hạ tầng và Gateway, không mở cho client.

**1.2. Mức ưu tiên**
- Priority 1: nền tảng xác thực và dữ liệu dùng chung, mọi module khác phụ thuộc.
- Priority 2: tổ chức, sự kiện, khám phá sự kiện và các hàng đợi duyệt của admin.
- Priority 3: phòng chờ, giữ chỗ, mã giảm giá, đơn hàng và thanh toán.
- Priority 4: vé, check-in, hủy đơn, hoàn tiền và thông báo.
- Priority 5: báo cáo, quyết toán và công nợ.

**1.3. Endpoint quan trọng**
- Endpoint in đậm kèm `(!Important: ...)` có xử lý phức tạp: giao dịch, idempotent, Kafka, saga, Lua script, xử lý đồng thời hoặc tải cao. Ghi tối đa 3 xử lý chính.

---

## 2. Module: Identity - Xác thực (Priority 1)

* POST api/v1/registrations
* POST api/v1/email-verifications
* POST api/v1/email-verifications/confirm
* **POST api/v1/sessions** (!Important: rate limit, Redis)
* POST api/v1/sessions/current/refresh
* DELETE api/v1/sessions/current
* GET api/v1/oauth/google/authorization
* GET api/v1/oauth/google/callback
* POST api/v1/password-resets
* POST api/v1/password-resets/confirm

---

## 3. Module: Identity - Tài khoản và hồ sơ (Priority 1)

* GET api/v1/accounts/me
* PATCH api/v1/accounts/me
* **DELETE api/v1/accounts/me** (!Important: transaction, outbox, Kafka)
* GET api/v1/accounts/me/profile
* PATCH api/v1/accounts/me/profile
* PUT api/v1/accounts/me/avatar
* DELETE api/v1/accounts/me/avatar
* PUT api/v1/accounts/me/password
* POST api/v1/accounts/me/phone/verification
* POST api/v1/accounts/me/phone/verification/confirm
* POST api/v1/accounts/me/verifications
* POST api/v1/accounts/me/verifications/{verificationId}/confirmation
* GET api/v1/accounts/me/deletion-eligibility

---

## 4. Module: Dữ liệu dùng chung (Priority 1)

* GET api/v1/categories
* GET api/v1/cities
* GET api/v1/banks
* GET api/v1/organizer-contracts/current

---

## 5. Module: Identity - Đăng ký ban tổ chức (Priority 2)

* POST api/v1/organizer-applications
* GET api/v1/organizer-applications/current
* PUT api/v1/organizer-applications/current
* POST api/v1/organizer-applications/current/submit
* POST api/v1/organizer-applications/documents

---

## 6. Module: Identity - Hồ sơ tổ chức (Priority 2)

* GET api/v1/memberships/current
* DELETE api/v1/memberships/current
* GET api/v1/organizations/current
* PATCH api/v1/organizations/current
* GET api/v1/organizations/current/legal-profile
* GET api/v1/organizations/current/documents/{documentId}
* GET api/v1/organizations/current/change-requests
* POST api/v1/organizations/current/change-requests
* POST api/v1/organizations/current/representative-transfers
* POST api/v1/organizations/current/representative-transfers/{transferId}/acceptance
* GET api/v1/organizations/current/closure-eligibility
* POST api/v1/organizations/current/closure-requests

---

## 7. Module: Identity - Nhân sự tổ chức và sự kiện (Priority 2)

**7.1. Thành viên**
* GET api/v1/organizations/current/members
* PATCH api/v1/organizations/current/members/{memberId}
* DELETE api/v1/organizations/current/members/{memberId}

**7.2. Lời mời**
* GET api/v1/organizations/current/invitations
* POST api/v1/organizations/current/invitations
* POST api/v1/organizations/current/invitations/{invitationId}/resend
* DELETE api/v1/organizations/current/invitations/{invitationId}
* POST api/v1/organizations/current/invitations/revocations

**7.3. Phía người được mời**
* GET api/v1/invitations/{invitationToken}
* POST api/v1/invitations/{invitationToken}/acceptance
* POST api/v1/invitations/{invitationToken}/rejection

**7.4. Nhân sự sự kiện**
* GET api/v1/organizations/current/events/{eventId}/staff
* POST api/v1/organizations/current/events/{eventId}/staff
* DELETE api/v1/organizations/current/events/{eventId}/staff/{memberId}

---

## 8. Module: Catalog - Khám phá sự kiện (Priority 2)

* **GET api/v1/events** (!Important: tải cao, Elasticsearch, Redis cache)
* **GET api/v1/events/suggestions** (!Important: tải cao, Elasticsearch)
* **GET api/v1/events/{slug}** (!Important: tải cao, Redis cache)

---

## 9. Module: Catalog - Mẫu sơ đồ ghế (Priority 2)

* GET api/v1/organizations/current/seat-maps
* POST api/v1/organizations/current/seat-maps
* GET api/v1/organizations/current/seat-maps/{seatMapId}
* PUT api/v1/organizations/current/seat-maps/{seatMapId}
* DELETE api/v1/organizations/current/seat-maps/{seatMapId}
* POST api/v1/organizations/current/seat-maps/{seatMapId}/duplicates

---

## 10. Module: Catalog - Quản lý sự kiện của ban tổ chức (Priority 2)

**10.1. Sự kiện và thông tin**
* GET api/v1/organizations/current/events
* POST api/v1/organizations/current/events
* GET api/v1/organizations/current/events/{eventId}
* PATCH api/v1/organizations/current/events/{eventId}
* DELETE api/v1/organizations/current/events/{eventId}
* PUT api/v1/organizations/current/events/{eventId}/banner

**10.2. Suất diễn**
* GET api/v1/organizations/current/events/{eventId}/sessions
* POST api/v1/organizations/current/events/{eventId}/sessions
* PATCH api/v1/organizations/current/events/{eventId}/sessions/{sessionId}
* DELETE api/v1/organizations/current/events/{eventId}/sessions/{sessionId}

**10.3. Sơ đồ, hạng vé và giá ưu đãi**
* PUT api/v1/organizations/current/events/{eventId}/seat-map
* GET api/v1/organizations/current/events/{eventId}/ticket-types
* POST api/v1/organizations/current/events/{eventId}/ticket-types
* PATCH api/v1/organizations/current/events/{eventId}/ticket-types/{ticketTypeId}
* DELETE api/v1/organizations/current/events/{eventId}/ticket-types/{ticketTypeId}
* POST api/v1/organizations/current/events/{eventId}/ticket-types/{ticketTypeId}/price-tiers
* PATCH api/v1/organizations/current/events/{eventId}/ticket-types/{ticketTypeId}/price-tiers/{priceTierId}
* DELETE api/v1/organizations/current/events/{eventId}/ticket-types/{ticketTypeId}/price-tiers/{priceTierId}
* GET api/v1/organizations/current/events/{eventId}/group-discounts
* POST api/v1/organizations/current/events/{eventId}/group-discounts
* PATCH api/v1/organizations/current/events/{eventId}/group-discounts/{groupDiscountId}
* DELETE api/v1/organizations/current/events/{eventId}/group-discounts/{groupDiscountId}

**10.4. Chính sách bán, hoàn vé và phí**
* GET api/v1/organizations/current/events/{eventId}/sales-policy
* PUT api/v1/organizations/current/events/{eventId}/sales-policy
* GET api/v1/organizations/current/events/{eventId}/refund-policy
* PUT api/v1/organizations/current/events/{eventId}/refund-policy
* GET api/v1/organizations/current/events/{eventId}/fee-preview

**10.5. Gửi duyệt và thay đổi sau duyệt**
* GET api/v1/organizations/current/events/{eventId}/review
* POST api/v1/organizations/current/events/{eventId}/submissions
* GET api/v1/organizations/current/events/{eventId}/change-requests
* POST api/v1/organizations/current/events/{eventId}/change-requests

**10.6. Tạm dừng bán**
* **POST api/v1/organizations/current/events/{eventId}/sales-pause** (!Important: Kafka, outbox, Redis)
* **DELETE api/v1/organizations/current/events/{eventId}/sales-pause** (!Important: Kafka, outbox, Redis)

---

## 11. Module: Admin - Khung chung (Priority 2)

* GET api/v1/platform-staff/me
* GET api/v1/admin/queue-counts
* GET api/v1/admin/search
* GET api/v1/admin/audit-logs
* POST api/v1/admin/document-views

---

## 12. Module: Admin - Duyệt hồ sơ ban tổ chức và thay đổi pháp lý (Priority 2)

**12.1. Hồ sơ ban tổ chức**
* GET api/v1/admin/organizer-applications
* GET api/v1/admin/organizer-applications/{applicationId}
* **POST api/v1/admin/organizer-applications/{applicationId}/claim** (!Important: optimistic lock, concurrency)
* POST api/v1/admin/organizer-applications/{applicationId}/release
* **POST api/v1/admin/organizer-applications/{applicationId}/approve** (!Important: transaction, outbox, Kafka)
* POST api/v1/admin/organizer-applications/{applicationId}/supplement-requests
* POST api/v1/admin/organizer-applications/{applicationId}/rejections

**12.2. Thay đổi pháp lý và tài khoản nhận tiền**
* GET api/v1/admin/organization-change-requests
* GET api/v1/admin/organization-change-requests/{changeRequestId}
* **POST api/v1/admin/organization-change-requests/{changeRequestId}/claim** (!Important: optimistic lock, concurrency)
* POST api/v1/admin/organization-change-requests/{changeRequestId}/release
* **POST api/v1/admin/organization-change-requests/{changeRequestId}/approve** (!Important: transaction, outbox, Kafka)
* POST api/v1/admin/organization-change-requests/{changeRequestId}/supplement-requests
* POST api/v1/admin/organization-change-requests/{changeRequestId}/rejections

---

## 13. Module: Admin - Tổ chức và người dùng (Priority 2)

**13.1. Tổ chức**
* GET api/v1/admin/organizations
* GET api/v1/admin/organizations/{organizationId}
* GET api/v1/admin/organizations/{organizationId}/members
* **POST api/v1/admin/organizations/{organizationId}/suspend** (!Important: saga, Kafka, outbox)
* POST api/v1/admin/organizations/{organizationId}/reactivate
* PUT api/v1/admin/organizations/{organizationId}/representative
* POST api/v1/admin/organizations/{organizationId}/content-removals

**13.2. Người dùng**
* GET api/v1/admin/accounts
* GET api/v1/admin/accounts/{accountId}
* **POST api/v1/admin/accounts/{accountId}/lock** (!Important: Kafka, outbox, Redis)
* POST api/v1/admin/accounts/{accountId}/unlock

---

## 14. Module: Admin - Duyệt sự kiện (Priority 2)

**14.1. Sự kiện mới**
* GET api/v1/admin/event-submissions
* GET api/v1/admin/event-submissions/{submissionId}
* **POST api/v1/admin/event-submissions/{submissionId}/claim** (!Important: optimistic lock, concurrency)
* POST api/v1/admin/event-submissions/{submissionId}/release
* **POST api/v1/admin/event-submissions/{submissionId}/approve** (!Important: transaction, outbox, Kafka)
* POST api/v1/admin/event-submissions/{submissionId}/rejections

**14.2. Thay đổi quan trọng**
* GET api/v1/admin/event-change-requests
* GET api/v1/admin/event-change-requests/{changeRequestId}
* **POST api/v1/admin/event-change-requests/{changeRequestId}/claim** (!Important: optimistic lock, concurrency)
* POST api/v1/admin/event-change-requests/{changeRequestId}/release
* **POST api/v1/admin/event-change-requests/{changeRequestId}/approve** (!Important: transaction, outbox, Kafka)
* POST api/v1/admin/event-change-requests/{changeRequestId}/rejections

**14.3. Tra cứu và gỡ nội dung vi phạm**
* GET api/v1/admin/events/{eventId}
* POST api/v1/admin/events/{eventId}/content-removals

---

## 15. Module: Admin - Nội dung và cấu hình (Priority 2)

**15.1. Danh mục**
* GET api/v1/admin/categories
* POST api/v1/admin/categories
* PATCH api/v1/admin/categories/{categoryId}
* PUT api/v1/admin/categories/order

**15.2. Sự kiện nổi bật**
* GET api/v1/admin/featured-events
* POST api/v1/admin/featured-events
* DELETE api/v1/admin/featured-events/{eventId}
* PUT api/v1/admin/featured-events/order

**15.3. Tỷ lệ phí**
* GET api/v1/admin/fee-rates
* PUT api/v1/admin/fee-rates/default
* PUT api/v1/admin/fee-rates/organizations/{organizationId}
* DELETE api/v1/admin/fee-rates/organizations/{organizationId}
* PUT api/v1/admin/fee-rates/events/{eventId}
* DELETE api/v1/admin/fee-rates/events/{eventId}
* GET api/v1/admin/fee-rates/history

**15.4. Tham số hệ thống**
* GET api/v1/admin/system-parameters
* PATCH api/v1/admin/system-parameters
* GET api/v1/admin/system-parameters/history

---

## 16. Module: Gateway - Phòng chờ ảo (Priority 3)

* **POST api/v1/waiting-room-entries** (!Important: tải cao, Redis, Lua script)
* **GET api/v1/waiting-room-entries/{entryId}** (!Important: tải cao, Redis)
* **GET api/v1/waiting-room-entries/{entryId}/events** (!Important: SSE, tải cao, Redis)
* POST api/v1/admin/waiting-room/sessions/{sessionId}/toggle
* **POST api/v1/internal/waiting-room/trigger** (!Important: SigNoz webhook, Redis)

---

## 17. Module: Booking - Giữ chỗ và thông tin đặt vé (Priority 3)

* **GET api/v1/event-sessions/{sessionId}/booking-context** (!Important: tải cao, Redis cache)
* **GET api/v1/event-sessions/{sessionId}/seats** (!Important: tải cao, Redis, realtime)
* **POST api/v1/reservations** (!Important: Lua script, Redis, concurrency)
* GET api/v1/reservations/{reservationId}
* **DELETE api/v1/reservations/{reservationId}** (!Important: Lua script, Redis, idempotent)
* GET api/v1/reservations/{reservationId}/checkout
* PUT api/v1/reservations/{reservationId}/recipient
* **PUT api/v1/reservations/{reservationId}/voucher** (!Important: concurrency, Redis)
* DELETE api/v1/reservations/{reservationId}/voucher

---

## 18. Module: Booking - Mã giảm giá (Priority 3)

**18.1. Mã của ban tổ chức**
* GET api/v1/organizations/current/events/{eventId}/vouchers
* POST api/v1/organizations/current/events/{eventId}/vouchers
* GET api/v1/organizations/current/events/{eventId}/vouchers/{voucherId}
* PATCH api/v1/organizations/current/events/{eventId}/vouchers/{voucherId}
* POST api/v1/organizations/current/events/{eventId}/vouchers/{voucherId}/pause
* POST api/v1/organizations/current/events/{eventId}/vouchers/{voucherId}/activate

**18.2. Mã giảm giá sàn**
* GET api/v1/admin/vouchers
* POST api/v1/admin/vouchers
* GET api/v1/admin/vouchers/{voucherId}
* PATCH api/v1/admin/vouchers/{voucherId}
* POST api/v1/admin/vouchers/{voucherId}/pause
* POST api/v1/admin/vouchers/{voucherId}/activate
* GET api/v1/admin/vouchers/{voucherId}/usages

---

## 19. Module: Booking - Đơn hàng (Priority 3)

* **POST api/v1/orders** (!Important: idempotency key, transaction, outbox)
* GET api/v1/orders
* GET api/v1/orders/{orderId}

---

## 20. Module: Payment - Thanh toán (Priority 3)

* GET api/v1/payment-methods
* **POST api/v1/orders/{orderId}/payment-sessions** (!Important: idempotency key, gRPC, MoMo)
* **POST api/v1/payments/webhook/momo** (!Important: idempotent, saga, Kafka)

---

## 21. Module: Ticketing - Vé của tôi và QR động (Priority 4)

* GET api/v1/accounts/me/tickets
* GET api/v1/tickets/{ticketId}
* GET api/v1/tickets/{ticketId}/qr-credential

---

## 22. Module: Ticketing - Check-in Scanner App (Priority 4)

* GET api/v1/accounts/me/checkin-events
* GET api/v1/accounts/me/checkin-events/{eventId}/sessions
* GET api/v1/tickets
* GET api/v1/tickets/search
* **POST api/v1/checkin-scans** (!Important: idempotent, concurrency, Redis counter)
* **POST api/v1/checkin-scan-batches** (!Important: idempotent, transaction, Kafka)
* **GET api/v1/event-sessions/{sessionId}/checkin-stats** (!Important: realtime, Redis counter)

---

## 23. Module: Ticketing - Người tham dự (Priority 4)

* GET api/v1/organizations/current/events/{eventId}/attendees
* **POST api/v1/organizations/current/events/{eventId}/attendee-exports** (!Important: async job, MinIO)
* GET api/v1/organizations/current/events/{eventId}/attendee-exports/{exportId}

---

## 24. Module: Booking - Hủy đơn của người mua (Priority 4)

* GET api/v1/orders/{orderId}/cancellation-quote
* **POST api/v1/orders/{orderId}/cancellations** (!Important: idempotency key, saga, Kafka)
* GET api/v1/orders/{orderId}/cancellation

---

## 25. Module: Catalog và Booking - Hủy suất, hủy sự kiện và hoàn tiền từ ban tổ chức (Priority 4)

**25.1. Ban tổ chức**
* GET api/v1/organizations/current/events/{eventId}/refund-impact
* GET api/v1/organizations/current/events/{eventId}/refund-requests
* **POST api/v1/organizations/current/events/{eventId}/refund-requests** (!Important: transaction, lock, outbox)
* GET api/v1/organizations/current/events/{eventId}/refund-requests/{refundRequestId}

**25.2. Admin**
* GET api/v1/admin/refund-requests
* GET api/v1/admin/refund-requests/{refundRequestId}
* **POST api/v1/admin/refund-requests/{refundRequestId}/approve** (!Important: saga, Kafka, outbox)
* POST api/v1/admin/refund-requests/{refundRequestId}/rejections
* GET api/v1/admin/refund-batches/{refundBatchId}
* **POST api/v1/admin/refund-batches/{refundBatchId}/items/{itemId}/retry** (!Important: idempotency key, saga, Kafka)

---

## 26. Module: Notification - Thông báo (Priority 4)

**26.1. Thông báo trong ứng dụng**
* GET api/v1/notifications
* PATCH api/v1/notifications
* PATCH api/v1/notifications/{notificationId}
* **POST api/v1/orders/{orderId}/ticket-emails** (!Important: Kafka, rate limit)

**26.2. Thông báo cho người có vé**
* GET api/v1/organizations/current/events/{eventId}/broadcasts
* **POST api/v1/organizations/current/events/{eventId}/broadcasts** (!Important: Kafka, async batch, scheduling)
* GET api/v1/organizations/current/events/{eventId}/broadcasts/audience
* DELETE api/v1/organizations/current/events/{eventId}/broadcasts/{broadcastId}

---

## 27. Module: Analytics - Báo cáo (Priority 5)

**27.1. Ban tổ chức**
* GET api/v1/organizations/current/events/{eventId}/overview
* GET api/v1/organizations/current/events/{eventId}/sales-daily
* GET api/v1/organizations/current/events/{eventId}/checkin-stats

**27.2. Admin**
* GET api/v1/admin/dashboard/summary
* GET api/v1/admin/dashboard/gmv
* GET api/v1/admin/dashboard/top-events

---

## 28. Module: Analytics - Quyết toán và công nợ (Priority 5)

**28.1. Ban tổ chức**
* GET api/v1/organizations/current/settlements
* GET api/v1/organizations/current/settlements/{settlementId}
* GET api/v1/organizations/current/settlements/{settlementId}/statement
* GET api/v1/organizations/current/debts
* GET api/v1/organizations/current/debts/{debtId}
* POST api/v1/organizations/current/debts/{debtId}/payments

**28.2. Admin - Quyết toán**
* GET api/v1/admin/settlements
* GET api/v1/admin/settlements/{settlementId}
* **POST api/v1/admin/settlements/{settlementId}/approve** (!Important: transaction, gRPC)
* **POST api/v1/admin/settlements/{settlementId}/holds** (!Important: transaction, lock)
* DELETE api/v1/admin/settlements/{settlementId}/holds/{holdId}
* **POST api/v1/admin/settlements/{settlementId}/payouts** (!Important: transaction, lock, Kafka)
* POST api/v1/admin/settlements/{settlementId}/notes
* POST api/v1/admin/settlement-exports

**28.3. Admin - Công nợ**
* GET api/v1/admin/debts
* GET api/v1/admin/debts/{debtId}
* POST api/v1/admin/debts/{debtId}/payments
* **POST api/v1/admin/debt-payments/{paymentId}/verify** (!Important: transaction, Kafka)
* POST api/v1/admin/debt-payments/{paymentId}/rejections

---
