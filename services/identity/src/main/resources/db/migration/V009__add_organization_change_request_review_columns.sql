-- Admin review of legal and payout changes (account-authorization-business.md 3.5, reviewed as 3.2-3.4).
-- supplement_fields: payload field names the representative must fix while the request is NEED_INFO.
-- rejection_reason: TAX_CODE_INVALID, FORGED_DOCUMENT, RISK_CRITERIA, IMPERSONATION, OTHER;
-- the reviewer's free-text note stays in note.
-- applied_fields: fields that differed from the organization when the request was approved; after
-- approval the proposal equals the organization, so this is the lasting record of what changed.
ALTER TABLE organization_change_requests ADD COLUMN supplement_fields JSONB;
ALTER TABLE organization_change_requests ADD COLUMN supplement_deadline_at TIMESTAMPTZ;
ALTER TABLE organization_change_requests ADD COLUMN rejection_reason VARCHAR(50);
ALTER TABLE organization_change_requests ADD COLUMN applied_fields JSONB;

-- Admin queue: filter by type and status, oldest submission first.
CREATE INDEX idx_org_change_requests_review_queue
  ON organization_change_requests(request_type, status, created_at);
