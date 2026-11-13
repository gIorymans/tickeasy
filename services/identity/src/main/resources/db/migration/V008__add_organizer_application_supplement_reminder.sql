-- Supplement deadline job (account-authorization-business.md 3.4): remind the applicant once,
-- 3 days before the deadline, then move NEED_INFO to EXPIRED when the deadline passes.
-- Reset to null by every new supplement request.
ALTER TABLE organizations ADD COLUMN supplement_reminded_at TIMESTAMPTZ;

CREATE INDEX idx_organizations_supplement_deadline
  ON organizations(supplement_deadline_at)
  WHERE verification_status = 'NEED_INFO';
