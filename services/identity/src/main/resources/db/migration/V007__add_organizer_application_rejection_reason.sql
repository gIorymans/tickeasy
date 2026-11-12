-- Rejection reason picked from the fixed catalog (account-authorization-business.md 3.4);
-- the free-text note stays in verification_note.
-- rejection_reason: TAX_CODE_INVALID, FORGED_DOCUMENT, RISK_CRITERIA, IMPERSONATION, OTHER
ALTER TABLE organizations ADD COLUMN rejection_reason VARCHAR(50);

-- Admin queue: filter by status, oldest submission first.
CREATE INDEX idx_organizations_review_queue
  ON organizations(verification_status, submitted_at)
  WHERE verification_status <> 'DRAFT';
