# 4 Payment Service Database Design

## 1. DBML (Dán vào dbdiagram.io)
```dbml

Enum payment_status {
  PENDING
  SUCCESS
  FAILED
  CANCELLED
}

Enum webhook_status {
  RECEIVED
  PROCESSING
  PROCESSED
  FAILED
  IGNORED
}

Enum refund_status {
  PENDING
  PROCESSING
  SUCCESS
  FAILED
  CANCELLED
}

Enum reconciliation_run_status {
  PENDING
  IN_PROGRESS
  COMPLETED
  FAILED
}

Enum reconciliation_transaction_type {
  PAYMENT
  REFUND
}

Enum reconciliation_result {
  MATCHED
  MISMATCHED
  MISSING_IN_DB
  MISSING_IN_PROVIDER
}

Enum resolution_status {
  UNRESOLVED
  RESOLVED
  IGNORED
}

Table payment_methods {
  code varchar [pk]
  provider varchar
  display_name varchar
  is_active boolean
}

Table payment_transactions {
  id uuid [pk]
  order_id uuid
  buyer_account_id uuid
  method_code varchar [not null]
  amount bigint
  currency varchar
  status payment_status
  provider varchar
  provider_request_id varchar
  provider_trans_id varchar
  idempotency_key varchar [unique]
  gateway_fee_amount bigint
  pay_url varchar
  failure_code varchar
  failure_message varchar
  expires_at timestamptz
  paid_at timestamptz
  created_at timestamptz
  updated_at timestamptz
  Indexes {
    (provider, provider_trans_id) [unique]
  }
}

Table payment_status_history {
  id uuid [pk]
  transaction_id uuid [not null]
  from_status payment_status
  to_status payment_status
  source varchar
  created_at timestamptz
}

Table payment_webhook_events {
  id uuid [pk]
  provider varchar
  provider_event_key varchar
  transaction_id uuid [not null]
  raw_payload jsonb
  signature_valid boolean
  processing_status webhook_status
  received_at timestamptz
  processed_at timestamptz
  Indexes {
    (provider, provider_event_key) [unique]
  }
}

Table refunds {
  id uuid [pk]
  transaction_id uuid [not null]
  order_id uuid
  cancellation_request_id uuid
  cause varchar
  refund_policy_snapshot jsonb
  requested_amount bigint
  refunded_amount bigint
  status refund_status
  idempotency_key varchar [unique]
  provider_refund_id varchar
  gateway_fee_amount bigint
  requested_by uuid
  approved_by uuid
  requested_at timestamptz
  completed_at timestamptz
}

Table refund_items {
  refund_id uuid [not null]
  order_item_id uuid [not null]
  amount bigint
  Indexes {
    (refund_id, order_item_id) [pk]
  }
}

Table refund_status_history {
  id uuid [pk]
  refund_id uuid [not null]
  from_status refund_status
  to_status refund_status
  note varchar
  created_at timestamptz
}

Table reconciliation_runs {
  id uuid [pk]
  provider varchar
  period_from timestamptz
  period_to timestamptz
  status reconciliation_run_status
  started_at timestamptz
  finished_at timestamptz
  file_key varchar
}

Table reconciliation_items {
  id uuid [pk]
  run_id uuid [not null]
  transaction_id uuid
  refund_id uuid
  transaction_type reconciliation_transaction_type
  provider_ref varchar
  internal_amount bigint
  provider_amount bigint
  provider_fee bigint
  result reconciliation_result
  resolution_status resolution_status
  resolved_by uuid
  resolved_at timestamptz
  note text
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

Ref: payment_transactions.method_code > payment_methods.code
Ref: payment_status_history.transaction_id > payment_transactions.id
Ref: payment_webhook_events.transaction_id > payment_transactions.id
Ref: refunds.transaction_id > payment_transactions.id
Ref: refund_items.refund_id > refunds.id
Ref: refund_status_history.refund_id > refunds.id
Ref: reconciliation_items.run_id > reconciliation_runs.id
Ref: reconciliation_items.transaction_id > payment_transactions.id
Ref: reconciliation_items.refund_id > refunds.id
```
