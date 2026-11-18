// 1. Index phục vụ Admin lọc danh sách Event Submissions (status = PENDING_APPROVAL)
db.events.createIndex(
  { "status": 1, "approval.status": 1, "approval.submittedAt": 1 },
  { name: "idx_events_admin_submission_queue", partialFilterExpression: { "deletedAt": null } }
);

// 2. Index phục vụ EventChangeRequest theo sự kiện và hàng đợi Admin
db.event_change_requests.createIndex(
  { "eventId": 1, "status": 1, "submittedAt": -1 },
  { name: "idx_cr_event_status_submitted" }
);

db.event_change_requests.createIndex(
  { "status": 1, "submittedAt": 1 },
  { name: "idx_cr_admin_queue" }
);

// 3. Index phục vụ tra cứu FeeRateOverride theo scope + targetId đang hoạt động
db.fee_rate_overrides.createIndex(
  { "scope": 1, "targetId": 1, "deletedAt": 1 },
  { name: "idx_fee_override_scope_target_active" }
);

// 4. Index phục vụ CatalogOutboxRelay quét các bản ghi cần gửi lên Kafka
db.catalog_outbox_messages.createIndex(
  { "status": 1, "nextAttemptAt": 1, "occurredAt": 1 },
  { name: "idx_catalog_outbox_relay_poll" }
);
