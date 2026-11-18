-- Transactional outbox and consumer inbox of common-outbox (libs/tickeasy-common/common-outbox).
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

CREATE TABLE inbox_events (
    consumer VARCHAR(100) NOT NULL,
    event_id UUID NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    received_at TIMESTAMP WITH TIME ZONE,
    processed_at TIMESTAMP WITH TIME ZONE,
    PRIMARY KEY (consumer, event_id)
);

-- Read model of approved Catalog events, rebuilt from EVENT_APPROVED snapshots so reservations
-- never call Catalog. Catalog event and organization ids are UUIDs; session, ticket type and seat
-- ids are MongoDB ObjectIds (24 hex characters).
CREATE TABLE catalog_events (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL,
    category_id VARCHAR(24),
    slug VARCHAR(255) NOT NULL,
    name_vi VARCHAR(500) NOT NULL,
    name_en VARCHAR(500),
    status VARCHAR(30) NOT NULL,
    sale_start_at TIMESTAMP WITH TIME ZONE NOT NULL,
    sale_end_at TIMESTAMP WITH TIME ZONE NOT NULL,
    sales_paused BOOLEAN NOT NULL DEFAULT FALSE,
    fee_rate_bp INTEGER NOT NULL,
    fee_source VARCHAR(30),
    currency VARCHAR(3) NOT NULL DEFAULT 'VND',
    -- Null keeps the platform default account limit.
    max_tickets_per_account INTEGER,
    waiting_room_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    recipient_identity_required BOOLEAN NOT NULL DEFAULT FALSE,
    refund_policy_snapshot JSONB NOT NULL,
    approved_at TIMESTAMP WITH TIME ZONE NOT NULL,
    -- Catalog revision of the applied snapshot; an older snapshot is ignored.
    catalog_revision BIGINT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_catalog_events_fee_rate CHECK (fee_rate_bp BETWEEN 0 AND 10000),
    CONSTRAINT chk_catalog_events_account_limit CHECK (
        max_tickets_per_account IS NULL OR max_tickets_per_account >= 1)
);

CREATE TABLE catalog_event_sessions (
    id VARCHAR(24) PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES catalog_events (id) ON DELETE CASCADE,
    session_no INTEGER NOT NULL,
    starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
    ends_at TIMESTAMP WITH TIME ZONE NOT NULL,
    checkin_opens_at TIMESTAMP WITH TIME ZONE,
    checkin_closes_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(30) NOT NULL,
    seat_map_id VARCHAR(24),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_catalog_event_sessions_event ON catalog_event_sessions (event_id, session_no);

-- total_quantity is the stock of each session: every session has its own inventory
-- (event-management-business.md 2.2).
CREATE TABLE catalog_ticket_types (
    id VARCHAR(24) PRIMARY KEY,
    event_id UUID NOT NULL REFERENCES catalog_events (id) ON DELETE CASCADE,
    name_vi VARCHAR(500) NOT NULL,
    name_en VARCHAR(500),
    seat_type VARCHAR(20) NOT NULL,
    price BIGINT NOT NULL,
    total_quantity INTEGER NOT NULL,
    max_per_order INTEGER NOT NULL,
    sale_start_at TIMESTAMP WITH TIME ZONE NOT NULL,
    sale_end_at TIMESTAMP WITH TIME ZONE NOT NULL,
    zone_ids VARCHAR(100)[] NOT NULL DEFAULT '{}',
    price_tiers JSONB NOT NULL DEFAULT '[]',
    group_discounts JSONB NOT NULL DEFAULT '[]',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_catalog_ticket_types_seat_type CHECK (seat_type IN ('NUMBERED', 'GA')),
    CONSTRAINT chk_catalog_ticket_types_amounts CHECK (
        price >= 0 AND total_quantity >= 1 AND max_per_order >= 1)
);

CREATE INDEX idx_catalog_ticket_types_event ON catalog_ticket_types (event_id);

-- Seats of the per-session seat map. ticket_type_id is the NUMBERED ticket type selling the
-- seat's zone; null when no ticket type sells it, so the seat is never offered.
CREATE TABLE catalog_session_seats (
    id UUID PRIMARY KEY,
    session_id VARCHAR(24) NOT NULL REFERENCES catalog_event_sessions (id) ON DELETE CASCADE,
    seat_id VARCHAR(24) NOT NULL,
    zone_id VARCHAR(100) NOT NULL,
    ticket_type_id VARCHAR(24),
    row_label VARCHAR(20),
    col_number INTEGER,
    label VARCHAR(50) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_catalog_session_seats_session_seat UNIQUE (session_id, seat_id)
);

CREATE INDEX idx_catalog_session_seats_ticket_type
    ON catalog_session_seats (session_id, ticket_type_id);
