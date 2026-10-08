# 5 Ticketing Service Database Design

## 1. DBML (Dán vào dbdiagram.io)
```dbml

Enum event_status {
  DRAFT
  PENDING_APPROVAL
  APPROVED
  PUBLISHED
  CANCELLED
  COMPLETED
}

Enum session_status {
  SCHEDULED
  ONGOING
  COMPLETED
  CANCELLED
}

Enum access_status {
  ACTIVE
  IN_ACTIVE
}

Enum ticket_status {
  VALID
  CHECKED_IN
  VOIDED
}

Enum device_status {
  ACTIVE
  IN_ACTIVE
}

Enum batch_status {
  PENDING
  PROCESSING
  COMPLETED
  FAILED
}

Enum scan_result {
  ACCEPTED
  ALREADY_CHECKED_IN
  INVALID
  VOIDED
  WRONG_SESSION
  EXPIRED
  DUPLICATE_SYNC
}

Table ref_events {
  event_id uuid [pk]
  org_id uuid
  status event_status
}

Table ref_sessions {
  session_id uuid [pk]
  event_id uuid [not null]
  starts_at timestamptz
  status session_status
}

Table ref_staff_event_access {
  account_id uuid [not null]
  event_id uuid [not null]
  status access_status
  Indexes {
    (account_id, event_id) [pk]
  }
}

Table tickets {
  id uuid [pk]
  order_id uuid
  order_item_id uuid
  event_id uuid [not null]
  session_id uuid [not null]
  ticket_class_id uuid
  owner_account_id uuid
  ticket_class_name varchar
  ticket_price bigint
  currency varchar
  seat_label varchar
  status ticket_status
  issued_at timestamptz
}

Table ticket_qr_credentials {
  ticket_id uuid [pk]
  secret_hash varchar
  key_version int
  rotated_at timestamptz
}

Table ticket_status_history {
  id uuid [pk]
  ticket_id uuid [not null]
  from_status ticket_status
  to_status ticket_status
  source varchar
  correlation_id varchar
  reason varchar
  created_at timestamptz
}

Table ticket_order_contact_snapshots {
  order_id uuid [pk]
  contact_name varchar
  contact_phone_hash varchar
  contact_phone_enc varchar
  contact_email_enc varchar
}

Table scanner_devices {
  id uuid [pk]
  event_id uuid [not null]
  assigned_to_account_id uuid
  device_name varchar
  app_version varchar
  registered_at timestamptz
  status device_status
  last_active_at timestamptz
}

Table device_sync_batches {
  id uuid [pk]
  device_id uuid [not null]
  client_batch_id varchar [not null]
  status batch_status
  scan_count int
  error_count int
  received_at timestamptz
  processed_at timestamptz
  Indexes {
    (device_id, client_batch_id) [unique]
  }
}

Table checkin_scans {
  id uuid [pk]
  ticket_id uuid [not null]
  device_id uuid [not null]
  batch_id uuid
  scanned_at timestamptz
  received_at timestamptz
  processed_at timestamptz
  result scan_result
  gate_name varchar
}

Table outbox_events {
  id uuid [pk]
  aggregate_type varchar
  aggregate_id uuid
  event_type varchar
  payload jsonb
  created_at timestamptz
  published_at timestamptz
}

Table inbox_events {
  consumer varchar [pk]
  event_id uuid [pk]
  received_at timestamptz
}

Ref: ref_sessions.event_id > ref_events.event_id
Ref: ref_staff_event_access.event_id > ref_events.event_id
Ref: tickets.event_id > ref_events.event_id
Ref: tickets.session_id > ref_sessions.session_id
Ref: ticket_qr_credentials.ticket_id - tickets.id
Ref: ticket_status_history.ticket_id > tickets.id
Ref: scanner_devices.event_id > ref_events.event_id
Ref: device_sync_batches.device_id > scanner_devices.id
Ref: checkin_scans.ticket_id > tickets.id
Ref: checkin_scans.device_id > scanner_devices.id
Ref: checkin_scans.batch_id > device_sync_batches.id
```
