# 3 Booking Service Database Design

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

Enum ticket_class_status {
  ACTIVE
  IN_ACTIVE
}

Enum tier_type {
  EARLY_BIRD
  REGULAR
  VIP
}

Enum seat_status {
  AVAILABLE
  HELD
  SOLD
}

Enum reservation_status {
  PENDING
  HELD
  CONFIRMED
  CANCELLED
  EXPIRED
}

Enum order_status {
  DRAFT
  PENDING_PAYMENT
  PAID
  CANCELLED
  REFUNDED
}

Enum order_item_status {
  VALID
  REFUNDED
  CANCELLED
}

Enum promo_type {
  CODE
  AUTOMATIC
}

Enum discount_kind {
  PERCENTAGE
  FIXED_AMOUNT
}

Enum promotion_status {
  ACTIVE
  IN_ACTIVE
  EXPIRED
}

Enum promotion_usage_status {
  APPLIED
  REVERTED
}

Enum cancellation_status {
  PENDING
  APPROVED
  REJECTED
}

Table ref_events {
  event_id uuid [pk]
  org_id uuid
  status event_status
  is_sale_paused boolean
  sale_start_at timestamptz
  sale_end_at timestamptz
  max_tickets_per_account int
}

Table ref_sessions {
  session_id uuid [pk]
  event_id uuid [not null]
  starts_at timestamptz
  status session_status
}

Table ref_ticket_classes {
  ticket_class_id uuid [pk]
  event_id uuid [not null]
  name varchar
  price bigint
  max_per_order int
  sale_start_at timestamptz
  sale_end_at timestamptz
}

Table ref_price_tiers {
  tier_id uuid [pk]
  ticket_class_id uuid [not null]
  tier_type tier_type
  price bigint
  starts_at timestamptz
  ends_at timestamptz
  quantity_limit int
  priority int
  exclusive_with_vouchers boolean
}

Table ref_session_ticket_classes {
  session_ticket_class_id uuid [pk]
  session_id uuid [not null]
  ticket_class_id uuid [not null]
  name varchar
  price bigint
  max_per_order int
  sale_start_at timestamptz
  sale_end_at timestamptz
  status ticket_class_status
  Indexes {
    (session_id, ticket_class_id) [unique]
  }
}

Table session_seats {
  id uuid [pk]
  session_id uuid [not null]
  template_seat_id uuid
  ticket_class_id uuid [not null]
  zone_name varchar
  row_label varchar
  seat_label varchar
  status ticket_class_status
  reservation_id uuid
  version int
  Indexes {
    (session_id, template_seat_id) [unique]
  }
}

Table ga_inventory {
  session_ticket_class_id uuid [pk]
  total_qty int
  held_qty int
  sold_qty int
  version int
}

Table price_tier_counters {
  tier_id uuid [not null]
  session_ticket_class_id uuid [not null]
  sold_qty int
  Indexes {
    (tier_id, session_ticket_class_id) [pk]
  }
}

Table account_event_purchase_counters {
  account_id uuid [not null]
  event_id uuid [not null]
  active_qty int
  Indexes {
    (account_id, event_id) [pk]
  }
}

Table reservations {
  id uuid [pk]
  buyer_account_id uuid
  session_id uuid [not null]
  order_id uuid
  status seat_status
  expires_at timestamptz
  grace_until timestamptz
  created_at timestamptz
}

Table reservation_status_history {
  id uuid [pk]
  reservation_id uuid [not null]
  from_status reservation_status
  to_status reservation_status
  reason varchar
  created_at timestamptz
}

Table reservation_items {
  id uuid [pk]
  reservation_id uuid [not null]
  ticket_class_id uuid [not null]
  session_seat_id uuid
  quantity int [not null]
}

Table orders {
  id uuid [pk]
  order_no varchar [unique]
  buyer_account_id uuid
  event_id uuid [not null]
  session_id uuid [not null]
  reservation_id uuid [not null, unique]
  status order_status
  contact_name varchar
  contact_email_enc varchar
  contact_phone_enc varchar
  contact_phone_hash varchar
  currency varchar
  subtotal_amount bigint
  discount_amount bigint
  payable_amount bigint
  refund_policy_template_id uuid
  refund_policy_snapshot jsonb
  created_at timestamptz
  paid_at timestamptz
  expires_at timestamptz
}

Table order_buyer_identities {
  order_id uuid [pk]
  id_number_enc varchar
}

Table order_items {
  id uuid [pk]
  order_id uuid [not null]
  ticket_class_id uuid [not null]
  price_tier_id uuid [not null]
  session_seat_id uuid
  quantity int [not null]
  list_price bigint
  discount_allocated bigint
  paid_price bigint
  status order_item_status
}

Table order_status_history {
  id uuid [pk]
  order_id uuid [not null]
  from_status reservation_status
  to_status order_status
  reason varchar
  created_at timestamptz
}

Table promotions {
  id uuid [pk]
  name varchar
  promo_type promo_type
  funded_by varchar
  org_id uuid
  event_id uuid
  discount_kind discount_kind
  discount_value bigint
  max_discount_cap bigint
  min_order_amount bigint
  min_quantity int
  starts_at timestamptz
  ends_at timestamptz
  total_usage_limit int
  per_account_limit int
  exclusive_with_price_tiers boolean
  status promotion_status
  created_by uuid
}

Table promotion_codes {
  id uuid [pk]
  promotion_id uuid [not null]
  code varchar [unique]
}

Table promotion_ticket_classes {
  promotion_id uuid [not null]
  ticket_class_id uuid [not null]
  Indexes {
    (promotion_id, ticket_class_id) [pk]
  }
}

Table promotion_usage_counters {
  promotion_id uuid [pk]
  used_qty int
}

Table promotion_account_counters {
  promotion_id uuid [not null]
  account_id uuid [not null]
  used_qty int
  Indexes {
    (promotion_id, account_id) [pk]
  }
}

Table promotion_usages {
  id uuid [pk]
  promotion_id uuid [not null]
  account_id uuid
  order_id uuid [not null]
  status promotion_usage_status
  created_at timestamptz
  updated_at timestamptz
}

Table order_promotion_applications {
  id uuid [pk]
  order_id uuid [not null]
  promotion_id uuid [not null]
  promotion_code_id uuid [not null]
  funded_by varchar
  discount_amount bigint
}

Table order_item_discount_allocations {
  order_item_id uuid [not null]
  application_id uuid [not null]
  amount bigint
  Indexes {
    (order_item_id, application_id) [pk]
  }
}

Table cancellation_requests {
  id uuid [pk]
  order_id uuid [not null]
  requested_by uuid
  cause varchar
  policy_tier_id uuid
  refund_percent int
  status cancellation_status
  requested_at timestamptz
  decided_at timestamptz
  reject_reason varchar
}

Table cancellation_request_items {
  cancellation_request_id uuid [not null]
  order_item_id uuid [not null]
  refund_amount bigint
  penalty_amount bigint
  Indexes {
    (cancellation_request_id, order_item_id) [pk]
  }
}

Table idempotency_keys {
  id uuid [pk]
  account_id uuid
  idempotency_key varchar
  operation varchar
  request_hash varchar
  response_status int
  response_body jsonb
  created_at timestamptz
  expires_at timestamptz
  Indexes {
    (account_id, idempotency_key) [unique]
  }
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

Table audit_logs {
  id uuid [pk]
  actor_type varchar
  actor_id uuid
  action varchar
  object_type varchar
  object_id uuid
  before jsonb
  after jsonb
  reason varchar
  source varchar
  correlation_id varchar
  created_at timestamptz
}

Ref: ref_sessions.event_id > ref_events.event_id
Ref: ref_ticket_classes.event_id > ref_events.event_id
Ref: ref_price_tiers.ticket_class_id > ref_ticket_classes.ticket_class_id
Ref: ref_session_ticket_classes.session_id > ref_sessions.session_id
Ref: ref_session_ticket_classes.ticket_class_id > ref_ticket_classes.ticket_class_id
Ref: session_seats.session_id > ref_sessions.session_id
Ref: session_seats.ticket_class_id > ref_ticket_classes.ticket_class_id
Ref: session_seats.reservation_id > reservations.id
Ref: ga_inventory.session_ticket_class_id - ref_session_ticket_classes.session_ticket_class_id
Ref: price_tier_counters.tier_id > ref_price_tiers.tier_id
Ref: price_tier_counters.session_ticket_class_id > ref_session_ticket_classes.session_ticket_class_id
Ref: account_event_purchase_counters.event_id > ref_events.event_id
Ref: reservations.session_id > ref_sessions.session_id
Ref: reservation_status_history.reservation_id > reservations.id
Ref: reservation_items.reservation_id > reservations.id
Ref: reservation_items.ticket_class_id > ref_ticket_classes.ticket_class_id
Ref: reservation_items.session_seat_id > session_seats.id
Ref: orders.event_id > ref_events.event_id
Ref: orders.session_id > ref_sessions.session_id
Ref: orders.reservation_id - reservations.id
Ref: order_buyer_identities.order_id - orders.id
Ref: order_items.order_id > orders.id
Ref: order_items.ticket_class_id > ref_ticket_classes.ticket_class_id
Ref: order_items.price_tier_id > ref_price_tiers.tier_id
Ref: order_items.session_seat_id > session_seats.id
Ref: order_status_history.order_id > orders.id
Ref: promotion_codes.promotion_id > promotions.id
Ref: promotion_ticket_classes.promotion_id > promotions.id
Ref: promotion_ticket_classes.ticket_class_id > ref_ticket_classes.ticket_class_id
Ref: promotion_usage_counters.promotion_id - promotions.id
Ref: promotion_account_counters.promotion_id > promotions.id
Ref: promotion_usages.promotion_id > promotions.id
Ref: promotion_usages.order_id > orders.id
Ref: order_promotion_applications.order_id > orders.id
Ref: order_promotion_applications.promotion_id > promotions.id
Ref: order_promotion_applications.promotion_code_id > promotion_codes.id
Ref: order_item_discount_allocations.order_item_id > order_items.id
Ref: order_item_discount_allocations.application_id > order_promotion_applications.id
Ref: cancellation_requests.order_id > orders.id
Ref: cancellation_request_items.cancellation_request_id > cancellation_requests.id
Ref: cancellation_request_items.order_item_id > order_items.id
```
