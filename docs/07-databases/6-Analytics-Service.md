# 6 Analytics Service Database Design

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

Enum organization_status {
  ACTIVE
  LOCKED
  DELETED
}

Enum settlement_status {
  DRAFT
  CALCULATED
  ON_HOLD
  APPROVED
  PAYOUT_PENDING
  PAID
  CANCELLED
}

Enum payout_status {
  PENDING
  PROCESSING
  SUCCESS
  FAILED
}

Enum debt_status {
  UNPAID
  PARTIALLY_PAID
  PAID
  CANCELLED
}

Table ref_events {
  event_id uuid [pk]
  org_id uuid
  name varchar
  status event_status
  last_session_end_at timestamptz
}

Table ref_organizations {
  org_id uuid [pk]
  display_name varchar
  status organization_status
}

Table ledger_entry_types {
  code varchar [pk]
  description varchar
}

Table ledger_entries {
  id uuid [pk]
  entry_no varchar [unique]
  entry_type varchar [not null]
  org_id uuid [not null]
  event_id uuid [not null]
  session_id uuid
  order_id uuid
  order_item_id uuid
  payment_transaction_id uuid
  refund_id uuid
  promotion_id uuid
  amount bigint [not null]
  currency varchar [not null]
  source_event_id uuid [not null]
  occurred_at timestamptz
  created_at timestamptz
  settlement_id uuid
  metadata jsonb
  Indexes {
    source_event_id [unique]
  }
}

Table settlements {
  id uuid [pk]
  event_id uuid [unique, not null]
  org_id uuid [not null]
  status settlement_status
  currency varchar
  d_date date
  gross_amount bigint
  platform_fee_amount bigint
  gateway_fee_amount bigint
  refunded_amount bigint
  org_net_amount bigint
  calculated_at timestamptz
  report_generated_at timestamptz
  finalized_at timestamptz
  payout_due_at timestamptz
  on_hold_reason varchar
}

Table settlement_lines {
  id uuid [pk]
  settlement_id uuid [not null]
  entry_type varchar [not null]
  ticket_class_id uuid
  description varchar
  ticket_count int
  unit_amount bigint
  amount bigint [not null]
  currency varchar
}

Table settlement_payouts {
  id uuid [pk]
  settlement_id uuid [not null, unique]
  status payout_status
  payout_amount bigint
  payout_method varchar
  bank_code varchar
  bank_account_no_enc varchar
  transaction_ref varchar
  created_at timestamptz
  completed_at timestamptz
  error_message varchar
}

Table organizer_debts {
  id uuid [pk]
  org_id uuid [not null]
  event_id uuid [not null]
  session_id uuid
  amount bigint [not null]
  currency varchar [not null]
  reason varchar
  status debt_status
  created_at timestamptz
}

Table organizer_debt_payments {
  id uuid [pk]
  debt_id uuid [not null]
  amount bigint [not null]
  currency varchar
  payment_reference varchar
  recorded_by uuid
  recorded_at timestamptz
  note text
}

Table event_sales_daily {
  event_id uuid [not null]
  ticket_class_id uuid [not null]
  sales_date date [not null]
  tickets_sold int
  tickets_refunded int
  gross_amount bigint
  refunded_amount bigint
  currency varchar
  updated_at timestamptz
  Indexes {
    (event_id, ticket_class_id, sales_date) [pk]
  }
}

Table session_checkin_stats {
  session_id uuid [pk]
  event_id uuid [not null]
  total_tickets int
  checked_in int
  updated_at timestamptz
}

Table platform_daily_stats {
  d_date date [pk]
  new_organizer_count int
  new_event_count int
  gmv bigint
  order_count int
  ticket_count int
  platform_fee_amount bigint
  updated_at timestamptz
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

Ref: ledger_entries.entry_type > ledger_entry_types.code
Ref: ledger_entries.org_id > ref_organizations.org_id
Ref: ledger_entries.event_id > ref_events.event_id
Ref: settlements.event_id - ref_events.event_id
Ref: settlements.org_id > ref_organizations.org_id
Ref: settlement_lines.settlement_id > settlements.id
Ref: settlement_lines.entry_type > ledger_entry_types.code
Ref: settlement_payouts.settlement_id - settlements.id
Ref: organizer_debts.org_id > ref_organizations.org_id
Ref: organizer_debts.event_id > ref_events.event_id
Ref: organizer_debt_payments.debt_id > organizer_debts.id
Ref: event_sales_daily.event_id > ref_events.event_id
Ref: session_checkin_stats.event_id > ref_events.event_id
```
