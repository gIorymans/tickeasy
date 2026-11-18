-- Transactional outbox and consumer inbox used by common-outbox (same layout as other services).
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

-- A repeated CreatePaymentSession must return the same QR code and deeplink, so the provider
-- response is kept next to pay_url.
ALTER TABLE payment_transactions ADD COLUMN qr_code_url TEXT;
ALTER TABLE payment_transactions ADD COLUMN deeplink TEXT;
ALTER TABLE payment_transactions ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE payment_transactions ALTER COLUMN currency SET DEFAULT 'VND';
ALTER TABLE payment_transactions ALTER COLUMN gateway_fee_amount SET DEFAULT 0;
ALTER TABLE payment_transactions ALTER COLUMN created_at SET DEFAULT NOW();
ALTER TABLE payment_methods ALTER COLUMN display_order SET DEFAULT 0;
ALTER TABLE payment_methods ALTER COLUMN is_active SET DEFAULT TRUE;
ALTER TABLE payment_webhooks ALTER COLUMN processed SET DEFAULT FALSE;
ALTER TABLE payment_webhooks ALTER COLUMN received_at SET DEFAULT NOW();

ALTER TABLE payment_transactions
    ADD CONSTRAINT fk_payment_transactions_method
    FOREIGN KEY (method_code) REFERENCES payment_methods (code);
ALTER TABLE payment_webhooks
    ADD CONSTRAINT fk_payment_webhooks_transaction
    FOREIGN KEY (transaction_id) REFERENCES payment_transactions (id);

-- GetOrderPaymentStatus aggregates every transaction of an order.
CREATE INDEX idx_payment_transactions_order ON payment_transactions (order_id, created_at);
