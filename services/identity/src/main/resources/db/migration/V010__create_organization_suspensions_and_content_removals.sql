-- Admin organization management (account-authorization-business.md 3.5, 3.6, 5.4).
-- A suspension is also the state of its saga: Identity commits SUSPENDED and the outbox event,
-- then Catalog confirms it paused the events on sale (sales_pause_status). Reactivation lifts the
-- suspension and asks Catalog to resume only the events that this suspension paused.
CREATE TABLE IF NOT EXISTS organization_suspensions (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES organizations(id),
    status VARCHAR(20) NOT NULL,                -- IN_FORCE, LIFTED
    reason TEXT NOT NULL,
    suspended_by UUID NOT NULL REFERENCES accounts(id),
    suspended_at TIMESTAMPTZ NOT NULL,
    sales_pause_status VARCHAR(20) NOT NULL,    -- PENDING, CONFIRMED
    sales_paused_event_count INT,
    sales_paused_at TIMESTAMPTZ,
    lifted_reason TEXT,
    lifted_by UUID REFERENCES accounts(id),
    lifted_at TIMESTAMPTZ,
    sales_resume_status VARCHAR(20),            -- null until lifted, then PENDING, CONFIRMED
    sales_resumed_event_count INT,
    sales_resumed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_org_suspensions_org ON organization_suspensions(org_id, suspended_at DESC);
-- At most one suspension is in force per organization.
CREATE UNIQUE INDEX IF NOT EXISTS ux_org_suspensions_in_force
  ON organization_suspensions(org_id) WHERE status = 'IN_FORCE';

-- Public display content taken down by platform staff, kept so the takedown can be traced.
CREATE TABLE IF NOT EXISTS organization_content_removals (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL REFERENCES organizations(id),
    field VARCHAR(30) NOT NULL,                 -- DISPLAY_NAME, LOGO, DESCRIPTION
    reason TEXT NOT NULL,
    removed_value TEXT,                         -- value shown before the takedown
    removed_by UUID NOT NULL REFERENCES accounts(id),
    removed_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_org_content_removals_org
  ON organization_content_removals(org_id, removed_at DESC);

-- Consumers deduplicate Kafka events per consumer by event_id (common-outbox InboxService).
CREATE TABLE IF NOT EXISTS inbox_events (
    consumer VARCHAR(100) NOT NULL,
    event_id UUID NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    received_at TIMESTAMP WITH TIME ZONE,
    processed_at TIMESTAMP WITH TIME ZONE,
    PRIMARY KEY (consumer, event_id)
);
