-- Transactional outbox for common-outbox domain event publication
-- (REFUND_FUNDING_AVAILABLE, SETTLEMENT_*, ORGANIZER_DEBT_*).
CREATE TABLE outbox_events (
    id UUID PRIMARY KEY,
    aggregate_type VARCHAR(100) NOT NULL,
    aggregate_id VARCHAR(100) NOT NULL,
    topic VARCHAR(255) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    event_version INTEGER NOT NULL,
    payload JSONB NOT NULL,
    producer VARCHAR(100) NOT NULL,
    correlation_id VARCHAR(100),
    causation_id VARCHAR(100),
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(20) NOT NULL,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMP WITH TIME ZONE NOT NULL,
    last_error VARCHAR(500),
    published_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_outbox_events_pending
    ON outbox_events (next_attempt_at, created_at) WHERE status = 'PENDING';

CREATE INDEX idx_outbox_events_published
    ON outbox_events (published_at) WHERE status = 'PUBLISHED';

-- Internal accounting notes attached to a settlement by platform admins.
CREATE TABLE settlement_notes (
    id UUID PRIMARY KEY,
    settlement_id UUID NOT NULL,
    author_id UUID NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_settlement_notes_settlement_created
    ON settlement_notes (settlement_id, created_at DESC);

-- Async settlement report export jobs stored in MinIO.
CREATE TABLE settlement_exports (
    id UUID PRIMARY KEY,
    requested_by UUID NOT NULL,
    status VARCHAR(30) NOT NULL,
    filters_json JSONB,
    file_key VARCHAR(255),
    file_name VARCHAR(255),
    row_count INTEGER,
    error_message VARCHAR(500),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_settlement_exports_requested_created
    ON settlement_exports (requested_by, created_at DESC);

-- Optimistic locking version column on settlements (additive with default).
ALTER TABLE settlements
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0;

-- Optional metadata for manual admin settlement holds without altering existing refund holds.
ALTER TABLE settlement_holds
    ADD COLUMN note VARCHAR(500);

ALTER TABLE settlement_holds
    ADD COLUMN created_by UUID;

-- Index supporting event-level check-in aggregation queries.
CREATE INDEX idx_session_checkin_stats_event_id
    ON session_checkin_stats (event_id);
