# 2 Catalog Service Database Design

## 1. DBML (Dán vào dbdiagram.io)
\\dbml
Table cities {
  id uuid [pk]
  name varchar
}

Table categories {
  id uuid [pk]
  slug varchar [unique]
  name_vi varchar
  name_en varchar
  display_order int
  is_active boolean
}

Table venues {
  id uuid [pk]
  name varchar
  address varchar
  city_id uuid [not null]
  latitude float
  longitude float
  google_place_id varchar
  max_capacity int
}

Table ref_organizations {
  org_id uuid [pk]
  display_name varchar
  logo_key varchar
  status organization_status
}

Table seat_map_templates {
  id uuid [pk]
  org_id uuid [not null]
  name varchar
  version int
  locked_at timestamptz
  created_by uuid
}

Table seat_map_zones {
  id uuid [pk]
  template_id uuid [not null]
  name varchar
  zone_type zone_type
  ga_capacity int
  geometry text
  display_order int
}

Table seat_map_rows {
  id uuid [pk]
  zone_id uuid [not null]
  label varchar
  display_order int
}

Table seat_map_seats {
  id uuid [pk]
  row_id uuid [not null]
  seat_label varchar
  seat_no int
  x float
  y float
}

Table events {
  id uuid [pk]
  org_id uuid [not null]
  category_id uuid [not null]
  venue_id uuid [not null]
  name varchar
  status event_status
  is_sale_paused boolean
  paused_by uuid
  paused_at timestamptz
  sale_start_at timestamptz
  sale_end_at timestamptz
  fee_rate_bp int
  fee_locked_at timestamptz
  first_approved_at timestamptz
  created_by uuid
  created_at timestamptz
}

Table event_contents {
  event_id uuid [pk]
  description text
  banner_key varchar
}

Table event_faqs {
  id uuid [pk]
  event_id uuid [not null]
  question text
  answer text
  display_order int
}

Table event_sessions {
  id uuid [pk]
  event_id uuid [not null]
  session_no int
  starts_at timestamptz
  ends_at timestamptz
  checkin_opens_at timestamptz
  checkin_closes_at timestamptz
  seat_map_template_id uuid [not null]
  status session_status
  approval_status approval_status
}

Table ticket_classes {
  id uuid [pk]
  event_id uuid [not null]
  name varchar
  price bigint
  total_quantity int
  max_per_order int
  sale_start_at timestamptz
  sale_end_at timestamptz
  display_order int
  approval_status approval_status
}

Table ticket_class_zones {
  ticket_class_id uuid [not null]
  zone_id uuid [not null]
  Indexes {
    (ticket_class_id, zone_id) [pk]
  }
}

Table ticket_class_price_tiers {
  id uuid [pk]
  ticket_class_id uuid [not null]
  tier_type tier_type
  price bigint
  starts_at timestamptz
  ends_at timestamptz
  quantity_limit int
  priority int
  exclusive_with_vouchers boolean
}

Table event_change_requests {
  id uuid [pk]
  event_id uuid [not null]
  status change_request_status
  submitted_by uuid
  submitted_at timestamptz
  reviewed_by uuid
  reviewed_at timestamptz
  review_note text
}

Table event_change_items {
  id uuid [pk]
  change_request_id uuid [not null]
  entity_type varchar
  entity_id uuid
  operation varchar
  field_name varchar
  old_value text
  new_value text
}

Table event_status_history {
  id uuid [pk]
  event_id uuid [not null]
  session_id uuid [not null]
  action varchar
  from_status varchar
  to_status varchar
  actor_id uuid
  reason text
  created_at timestamptz
}

Table event_cancellations {
  id uuid [pk]
  event_id uuid [not null]
  session_id uuid [not null]
  cancelled_by uuid
  otp_verified_at timestamptz
  reason text
  announcement_text text
  cancelled_at timestamptz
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

Ref: venues.city_id > cities.id
Ref: seat_map_templates.org_id > ref_organizations.org_id
Ref: seat_map_zones.template_id > seat_map_templates.id
Ref: seat_map_rows.zone_id > seat_map_zones.id
Ref: seat_map_seats.row_id > seat_map_rows.id

Ref: events.org_id > ref_organizations.org_id
Ref: events.category_id > categories.id
Ref: events.venue_id > venues.id

Ref: event_contents.event_id - events.id
Ref: event_faqs.event_id > events.id
Ref: event_sessions.event_id > events.id
Ref: event_sessions.seat_map_template_id > seat_map_templates.id
Ref: ticket_classes.event_id > events.id
Ref: ticket_class_zones.ticket_class_id > ticket_classes.id
Ref: ticket_class_zones.zone_id > seat_map_zones.id
Ref: ticket_class_price_tiers.ticket_class_id > ticket_classes.id
Ref: event_change_requests.event_id > events.id
Ref: event_change_items.change_request_id > event_change_requests.id
Ref: event_status_history.event_id > events.id
Ref: event_status_history.session_id > event_sessions.id
Ref: event_cancellations.event_id > events.id
Ref: event_cancellations.session_id > event_sessions.id

\