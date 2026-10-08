# 1 Identity Service Database Design

## 1. DBML
```dbml

Enum account_status {
  IN_ACTIVE
  ACTIVE
  LOCKED
  DELETED
}

Enum platform_staff_status {
  ACTIVE
  IN_ACTIVE
}

Enum account_deletion_status {
  PENDING
  BLOCKED
  COMPLETED
}

Enum organization_status {
  ACTIVE
  LOCKED
  DELETED
}

Enum application_status {
  PENDING
  REVIEWING
  NEED_INFO
  APPROVED
  REJECTED
}

Enum legal_change_status {
  PENDING
  APPROVED
  REJECTED
}

Enum membership_status {
  ACTIVE
  IN_ACTIVE
}

Enum invitation_status {
  PENDING
  ACCEPTED
  EXPIRED
  CANCELLED
}

Enum transfer_status {
  PENDING
  COMPLETED
  CANCELLED
}

Table accounts {
  id uuid [pk]
  email varchar [unique]
  email_verified_at timestamptz
  password_hash varchar
  display_name varchar
  full_name varchar
  phone_enc varchar
  phone_verified_at timestamptz
  locale varchar
  status account_status
  created_at timestamptz
  anonymized_at timestamptz
}

Table account_auth_providers {
  id uuid [pk]
  account_id uuid [not null, ref: > accounts.id]
  provider varchar
  provider_user_id varchar
}

Table platform_staff {
  account_id uuid [pk, ref: - accounts.id]
  status platform_staff_status [not null]
  joined_at timestamptz
  left_at timestamptz
}

Table platform_staff_roles {
  account_id uuid [not null, ref: > platform_staff.account_id]
  role_code varchar [not null, ref: > roles.code]
  
  Indexes {
    (account_id, role_code) [pk]
  }
}

Table auth_sessions {
  id uuid [pk]
  account_id uuid [not null, ref: > accounts.id]
  refresh_token_hash varchar [unique]
  device_info varchar
  ip varchar
  created_at timestamptz
  expires_at timestamptz
  revoked_at timestamptz
  revoked_reason varchar
}

Table legal_documents {
  id uuid [pk]
  doc_type varchar
  version varchar
  published_at timestamptz
  content_key varchar
}

Table consent_records {
  id uuid [pk]
  account_id uuid [not null, ref: > accounts.id]
  legal_document_id uuid [not null, ref: > legal_documents.id]
  org_id uuid
  accepted_at timestamptz
  ip varchar
}

Table account_status_history {
  id uuid [pk]
  account_id uuid [not null, ref: > accounts.id]
  from_status varchar
  to_status varchar
  reason varchar
  admin_id uuid
  created_at timestamptz
}

Table account_deletion_requests {
  id uuid [pk]
  account_id uuid [unique, not null, ref: - accounts.id]
  status account_deletion_status
  blocked_reason_code varchar
  requested_at timestamptz
  completed_at timestamptz
}

Table banks {
  code varchar [pk]
  name varchar
}

Table roles {
  code varchar [pk]
  name varchar
  scope varchar
}

Table permissions {
  code varchar [pk]
  module varchar [not null]
  description varchar [not null]
}

Table role_permissions {
  role_code varchar [not null, ref: > roles.code]
  permission_code varchar [not null, ref: > permissions.code]
  Indexes {
    (role_code, permission_code) [pk]
  }
}

Table rejection_reasons {
  code varchar [pk]
  name varchar
}

Table legal_profiles {
  id uuid [pk]
  org_type varchar
  legal_name varchar
  tax_code varchar
  address varchar
  legal_rep_name varchar
  legal_rep_id_enc varchar
  contact_email varchar
  contact_phone_enc varchar
  bank_code varchar [not null, ref: > banks.code]
  bank_account_no_enc varchar
  bank_account_holder varchar
  created_at timestamptz
}

Table legal_profile_documents {
  id uuid [pk]
  legal_profile_id uuid [not null, ref: > legal_profiles.id]
  doc_type varchar
  object_key varchar
  expires_on timestamptz
}

Table organizations {
  id uuid [pk]
  current_legal_profile_id uuid [unique, not null, ref: - legal_profiles.id]
  display_name varchar
  logo_key varchar
  description varchar
  contact_email varchar
  contact_phone varchar
  status organization_status
  created_at timestamptz
}

Table organizer_applications {
  id uuid [pk]
  applicant_account_id uuid [not null, ref: > accounts.id]
  legal_profile_id uuid [not null, ref: > legal_profiles.id]
  org_display_name varchar
  status application_status
  assigned_admin_id uuid [not null, ref: > accounts.id]
  submitted_at timestamptz
  sla_due_at timestamptz
  need_info_deadline_at timestamptz
  rejection_reason_code varchar [not null, ref: > rejection_reasons.code]
  rejection_note varchar
  resulting_org_id uuid [unique, ref: - organizations.id]
  created_at timestamptz
}

Table application_info_requests {
  id uuid [pk]
  application_id uuid [not null, ref: > organizer_applications.id]
  field_key varchar
  note varchar
  resolved_at timestamptz
}

Table application_status_history {
  id uuid [pk]
  application_id uuid [not null, ref: > organizer_applications.id]
  from_status varchar
  to_status varchar
  actor_id uuid
  note varchar
  created_at timestamptz
}

Table legal_change_requests {
  id uuid [pk]
  org_id uuid [not null, ref: > organizations.id]
  requested_by_account_id uuid [not null, ref: > accounts.id]
  new_legal_profile_id uuid [unique, ref: - legal_profiles.id]
  status legal_change_status
  assigned_admin_id uuid
  otp_verified_at timestamptz
  submitted_at timestamptz
  decided_at timestamptz
}

Table organization_memberships {
  id uuid [pk]
  org_id uuid [not null, ref: > organizations.id]
  account_id uuid [not null, ref: > accounts.id]
  role_code varchar [not null, ref: > roles.code]
  is_representative boolean
  status membership_status
  joined_at timestamptz
  left_at timestamptz
}

Table organization_invitations {
  id uuid [pk]
  org_id uuid [not null, ref: > organizations.id]
  email varchar
  role_code varchar [not null, ref: > roles.code]
  invited_by_membership_id uuid [not null, ref: > organization_memberships.id]
  token_hash varchar [unique]
  status invitation_status
  expires_at timestamptz
  accepted_account_id uuid [not null, ref: > accounts.id]
  created_at timestamptz
}

Table event_staff_assignments {
  membership_id uuid [not null, ref: > organization_memberships.id]
  event_id uuid [not null]
  assigned_by_membership_id uuid [not null, ref: > organization_memberships.id]
  assigned_at timestamptz
  Indexes {
    (membership_id, event_id) [pk]
  }
}

Table representative_transfers {
  id uuid [pk]
  org_id uuid [not null, ref: > organizations.id]
  from_membership_id uuid [not null, ref: > organization_memberships.id]
  to_membership_id uuid [not null, ref: > organization_memberships.id]
  status transfer_status
  from_otp_verified_at timestamptz
  to_otp_verified_at timestamptz
  to_contract_consent_id uuid [not null, ref: > consent_records.id]
  legal_change_request_id uuid [unique, ref: - legal_change_requests.id]
  created_at timestamptz
  completed_at timestamptz
}

Table organization_status_history {
  id uuid [pk]
  org_id uuid [not null, ref: > organizations.id]
  from_status varchar
  to_status varchar
  reason varchar
  admin_id uuid
  created_at timestamptz
}

Table system_parameters {
  key varchar [pk]
  value varchar
  description varchar
  updated_by uuid
  updated_at timestamptz
}

Table ref_events {
  event_id uuid [pk]
  org_id uuid
  status varchar
  name varchar
}

// Bảng dùng chung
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

```
