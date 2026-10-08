# 7 Notification Service Database Design

## 1. DBML (Dán vào dbdiagram.io)
```dbml

Enum campaign_status {
  DRAFT
  SCHEDULED
  PROCESSING
  COMPLETED
  CANCELLED
  FAILED
}

Enum notification_status {
  PENDING
  SCHEDULED
  PROCESSING
  SENT
  FAILED
  CANCELLED
}

Enum attempt_result {
  SUCCESS
  FAILED
}

Enum notification_channel {
  EMAIL
  SMS
  PUSH
  IN_APP
}

Table notification_templates {
  id uuid [pk]
  code varchar [not null]
  channel notification_channel [not null]
  locale varchar [not null]
  subject varchar
  body text
  version int [not null]
  is_active boolean [not null]
  created_at timestamptz
  updated_at timestamptz
  Indexes {
    (code, channel, locale, version) [unique]
  }
}

Table broadcast_campaigns {
  id uuid [pk]
  org_id uuid
  event_id uuid
  session_id uuid
  created_by uuid
  template_id uuid
  subject_snapshot varchar
  body_snapshot text
  channel notification_channel
  status campaign_status
  recipient_count int
  sent_count int
  failed_count int
  scheduled_at timestamptz
  started_at timestamptz
  completed_at timestamptz
  created_at timestamptz
}

Table notifications {
  id uuid [pk]
  template_id uuid
  campaign_id uuid
  recipient_account_id uuid
  recipient_address_enc varchar
  channel notification_channel [not null]
  event_type varchar
  ref_type varchar
  ref_id uuid
  params jsonb
  status notification_status [not null]
  attempt_count int
  next_retry_at timestamptz
  scheduled_at timestamptz
  sent_at timestamptz
  provider_message_id varchar
  last_error text
  created_at timestamptz
  updated_at timestamptz
}

Table notification_attempts {
  id uuid [pk]
  notification_id uuid [not null]
  attempt_no int [not null]
  started_at timestamptz
  finished_at timestamptz
  result attempt_result
  error_code varchar
  provider_response text
  Indexes {
    (notification_id, attempt_no) [unique]
  }
}

Table in_app_notifications {
  id uuid [pk]
  account_id uuid [not null]
  type varchar
  title varchar
  body text
  ref_type varchar
  ref_id uuid
  read_at timestamptz
  created_at timestamptz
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

Ref: broadcast_campaigns.template_id > notification_templates.id
Ref: notifications.template_id > notification_templates.id
Ref: notifications.campaign_id > broadcast_campaigns.id
Ref: notification_attempts.notification_id > notifications.id
```
