-- Staff invitations sent by organization managers (account-authorization-business.md 5.1).
CREATE TABLE organization_invitations (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES organizations(id),
    email VARCHAR(255) NOT NULL,                    -- trimmed, lowercase
    role_id UUID NOT NULL REFERENCES roles(id),
    token_hash VARCHAR(64) NOT NULL,                -- SHA-256 hex of the emailed token
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',  -- PENDING, ACCEPTED, REJECTED, REVOKED, EXPIRED
    invited_by UUID NOT NULL REFERENCES accounts(id),
    expires_at TIMESTAMPTZ NOT NULL,
    last_sent_at TIMESTAMPTZ NOT NULL,
    send_count INT NOT NULL DEFAULT 1,
    responded_at TIMESTAMPTZ,
    revoked_by UUID REFERENCES accounts(id),
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ,
    CONSTRAINT uk_organization_invitations_token_hash UNIQUE (token_hash)
);

-- At most one open invitation per organization and email; expired rows are moved to EXPIRED
-- before a new invitation is created for the same email.
CREATE UNIQUE INDEX ux_organization_invitations_pending_email
  ON organization_invitations(org_id, email)
  WHERE status = 'PENDING';
CREATE INDEX idx_organization_invitations_org ON organization_invitations(org_id, created_at DESC);
