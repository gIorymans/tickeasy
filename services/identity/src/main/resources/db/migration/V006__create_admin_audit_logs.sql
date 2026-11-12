-- Append-only trail of platform staff actions (account-authorization-business.md 3.1, 7.1).
-- Every opening of identity or legal documents is recorded here before the URL is issued.
CREATE TABLE admin_audit_logs (
    id UUID PRIMARY KEY,
    actor_account_id UUID REFERENCES accounts(id), -- null for automatic system actions
    action VARCHAR(80) NOT NULL,                   -- DOCUMENT_VIEWED, ...
    target_type VARCHAR(50) NOT NULL,              -- ORGANIZER_APPLICATION, ORGANIZATION_CHANGE_REQUEST, ...
    target_id VARCHAR(100) NOT NULL,
    note TEXT,
    metadata JSONB,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_admin_audit_logs_target
  ON admin_audit_logs(target_type, target_id, occurred_at DESC);
CREATE INDEX idx_admin_audit_logs_actor
  ON admin_audit_logs(actor_account_id, occurred_at DESC);
CREATE INDEX idx_admin_audit_logs_occurred_at ON admin_audit_logs(occurred_at DESC);
