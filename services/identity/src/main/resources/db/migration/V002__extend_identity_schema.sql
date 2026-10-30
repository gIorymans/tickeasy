-- accounts (status: ACTIVE, INACTIVE, LOCKED, DELETED)
ALTER TABLE accounts ADD COLUMN terms_version VARCHAR(50);
ALTER TABLE accounts ADD COLUMN deleted_at TIMESTAMPTZ;
ALTER TABLE accounts ALTER COLUMN status SET DEFAULT 'ACTIVE';

-- organizations (also stores the organizer application from DRAFT to APPROVED)
ALTER TABLE organizations ALTER COLUMN display_name DROP NOT NULL;
ALTER TABLE organizations ALTER COLUMN org_type DROP NOT NULL;
ALTER TABLE organizations ALTER COLUMN legal_name DROP NOT NULL;
ALTER TABLE organizations ALTER COLUMN description TYPE TEXT;
ALTER TABLE organizations ALTER COLUMN verification_note TYPE TEXT;
ALTER TABLE organizations ALTER COLUMN verification_status SET DEFAULT 'DRAFT';
-- verification_status: DRAFT, PENDING, REVIEWING, NEED_INFO, APPROVED, REJECTED, EXPIRED
ALTER TABLE organizations ALTER COLUMN status SET DEFAULT 'INACTIVE';

ALTER TABLE organizations ADD COLUMN city_code VARCHAR(50);
ALTER TABLE organizations ADD COLUMN legal_representative_name VARCHAR(150);
ALTER TABLE organizations ADD COLUMN bank_code VARCHAR(50);
ALTER TABLE organizations ADD COLUMN contract_version VARCHAR(50);
ALTER TABLE organizations ADD COLUMN contract_accepted_at TIMESTAMPTZ;
ALTER TABLE organizations ADD COLUMN supplement_fields JSONB;
ALTER TABLE organizations ADD COLUMN supplement_deadline_at TIMESTAMPTZ;
ALTER TABLE organizations ADD COLUMN submitted_at TIMESTAMPTZ;
ALTER TABLE organizations ADD COLUMN claimed_by UUID;
ALTER TABLE organizations ADD COLUMN claimed_at TIMESTAMPTZ;
ALTER TABLE organizations ADD COLUMN version BIGINT NOT NULL DEFAULT 0; -- optimistic lock (Sprint 2)

-- foreign keys and indexes missing from V001
ALTER TABLE organizations ADD CONSTRAINT fk_organizations_owner FOREIGN KEY (owner_account_id) REFERENCES accounts(id);
ALTER TABLE organization_memberships ADD CONSTRAINT fk_memberships_org FOREIGN KEY (org_id) REFERENCES organizations(id);
ALTER TABLE organization_memberships ADD CONSTRAINT fk_memberships_account FOREIGN KEY (account_id) REFERENCES accounts(id);
ALTER TABLE organization_memberships ADD CONSTRAINT fk_memberships_role FOREIGN KEY (role_id) REFERENCES roles(id);
ALTER TABLE role_permissions ADD CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE;
ALTER TABLE role_permissions ADD CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_code) REFERENCES permissions(code) ON DELETE CASCADE;
ALTER TABLE platform_staff_roles ADD CONSTRAINT fk_platform_staff_account FOREIGN KEY (account_id) REFERENCES accounts(id);
ALTER TABLE platform_staff_roles ADD CONSTRAINT fk_platform_staff_role FOREIGN KEY (role_id) REFERENCES roles(id);
ALTER TABLE event_staff_assignments ADD CONSTRAINT fk_event_staff_membership FOREIGN KEY (membership_id) REFERENCES organization_memberships(id) ON DELETE CASCADE;

CREATE INDEX idx_organizations_owner ON organizations(owner_account_id);
CREATE INDEX idx_organizations_tax_code ON organizations(tax_code) WHERE tax_code IS NOT NULL;
CREATE UNIQUE INDEX ux_organizations_live_owner ON organizations(owner_account_id)
  WHERE verification_status IN ('DRAFT', 'PENDING', 'REVIEWING', 'NEED_INFO', 'APPROVED');
CREATE UNIQUE INDEX ux_organizations_live_tax_code ON organizations(tax_code)
  WHERE tax_code IS NOT NULL
    AND verification_status IN ('PENDING', 'REVIEWING', 'NEED_INFO', 'APPROVED')
    AND status <> 'CLOSED';
CREATE INDEX idx_organizations_verification_status ON organizations(verification_status);
CREATE UNIQUE INDEX ux_memberships_account_active ON organization_memberships(account_id)
  WHERE status = 'ACTIVE';

-- legal/bank change requests and closure requests
CREATE TABLE organization_change_requests (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES organizations(id),
    requested_by UUID NOT NULL REFERENCES accounts(id),
    request_type VARCHAR(50) NOT NULL,            -- LEGAL_AND_BANK_CHANGE, CLOSURE_REQUEST
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING', -- PENDING, REVIEWING, NEED_INFO, APPROVED, REJECTED
    payload JSONB NOT NULL,
    note TEXT,
    claimed_by UUID REFERENCES accounts(id),
    claimed_at TIMESTAMPTZ,
    reviewed_by UUID REFERENCES accounts(id),
    reviewed_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ
);
CREATE INDEX idx_org_change_requests_org ON organization_change_requests(org_id, created_at DESC);

-- outbox_events: technical table for the common-outbox module
CREATE TABLE outbox_events (
    id UUID PRIMARY KEY,
    aggregate_type VARCHAR(100) NOT NULL,
    aggregate_id VARCHAR(100) NOT NULL,
    topic VARCHAR(150) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    event_version INT NOT NULL DEFAULT 1,
    payload JSONB NOT NULL,
    producer VARCHAR(100) NOT NULL,
    correlation_id VARCHAR(100),
    causation_id VARCHAR(100),
    occurred_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING', -- PENDING, PUBLISHED, FAILED
    attempt_count INT NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL,
    published_at TIMESTAMPTZ,
    last_error VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_outbox_events_pending ON outbox_events(status, next_attempt_at, created_at) WHERE status = 'PENDING';
