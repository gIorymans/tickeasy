-- Transactional outbox (TICKETS_ISSUED) and consumer inbox (ORDER_PAID deduplication) of
-- common-outbox; see libs/tickeasy-common/common-outbox/README.md.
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
