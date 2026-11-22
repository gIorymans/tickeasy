// Organization suspension saga: local suspension state, consumer inbox, and lookup of paused events.
db.organization_sales_suspensions.createIndex(
  { "organizationId": 1, "active": 1 },
  { name: "idx_org_suspension_org_active" }
);

db.events.createIndex(
  { "pausedBySuspensionId": 1 },
  { name: "idx_events_paused_by_suspension", partialFilterExpression: { "pausedBySuspensionId": { $exists: true } } }
);

// The inbox _id is "<consumer>:<eventId>", so no extra unique index is needed.
db.catalog_inbox_messages.createIndex(
  { "processedAt": 1 },
  { name: "idx_catalog_inbox_processed_at" }
);
