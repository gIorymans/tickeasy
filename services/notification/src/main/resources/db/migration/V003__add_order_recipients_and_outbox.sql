-- Read model of paid orders, built from ORDER_PAID, TICKETS_ISSUED and ORDER_CANCELLED. It answers
-- who may receive an event broadcast and which tickets a resent ticket email lists, without calling
-- Booking or Ticketing per request. Statements are idempotent so a manual dev apply stays safe.
CREATE TABLE IF NOT EXISTS order_recipients (
    order_id UUID PRIMARY KEY,
    org_id UUID,
    event_id UUID NOT NULL,
    session_id UUID NOT NULL,
    buyer_account_id UUID NOT NULL,
    event_name VARCHAR(255),
    session_start_at TIMESTAMP WITH TIME ZONE,
    contact_name VARCHAR(255),
    contact_email VARCHAR(255),
    contact_phone VARCHAR(50),
    status VARCHAR(30) NOT NULL,
    paid_at TIMESTAMP WITH TIME ZONE,
    tickets JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_recipients_audience
    ON order_recipients (org_id, event_id, session_id, status);

-- Transactional outbox used by common-outbox (same layout as other services).
CREATE TABLE IF NOT EXISTS outbox_events (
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

CREATE INDEX IF NOT EXISTS idx_outbox_events_pending
    ON outbox_events (next_attempt_at, created_at) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_outbox_events_published
    ON outbox_events (published_at) WHERE status = 'PUBLISHED';

-- Inbox list and unread count of one account, newest first.
CREATE INDEX IF NOT EXISTS idx_in_app_notifications_account
    ON in_app_notifications (account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_in_app_notifications_unread
    ON in_app_notifications (account_id) WHERE read_at IS NULL;

-- One delivery per campaign recipient, so a redelivered broadcast resumes instead of resending.
CREATE UNIQUE INDEX IF NOT EXISTS uk_notifications_campaign_recipient
    ON notifications (campaign_id, recipient_address_enc) WHERE campaign_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_broadcast_campaigns_event
    ON broadcast_campaigns (org_id, event_id, created_at DESC);
