CREATE TABLE payment_methods (
    code VARCHAR(50) PRIMARY KEY,
    provider VARCHAR(50) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    icon_url VARCHAR(255),
    display_order INTEGER,
    is_active BOOLEAN
);

CREATE TABLE payment_transactions (
    id UUID PRIMARY KEY,
    order_id UUID NOT NULL,
    buyer_account_id UUID NOT NULL,
    method_code VARCHAR(50) NOT NULL,
    provider VARCHAR(50) NOT NULL,
    amount BIGINT NOT NULL,
    gateway_fee_rate_bp INTEGER NOT NULL,
    fee_config_version VARCHAR(50) NOT NULL,
    gateway_fee_amount BIGINT NOT NULL,
    net_amount BIGINT NOT NULL,
    currency VARCHAR(10),
    status VARCHAR(50) NOT NULL,
    provider_trans_id VARCHAR(100),
    pay_url TEXT,
    idempotency_key VARCHAR(255) UNIQUE,
    failure_reason VARCHAR(255),
    expires_at TIMESTAMP WITH TIME ZONE,
    paid_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uk_payment_transactions_provider_id UNIQUE (provider, provider_trans_id)
);

CREATE TABLE payment_webhooks (
    id UUID PRIMARY KEY,
    transaction_id UUID,
    provider VARCHAR(50) NOT NULL,
    provider_event_id VARCHAR(100),
    raw_payload JSONB NOT NULL,
    signature_valid BOOLEAN NOT NULL,
    processed BOOLEAN,
    received_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE refunds (
    id UUID PRIMARY KEY,
    transaction_id UUID NOT NULL,
    order_id UUID NOT NULL,
    event_id UUID NOT NULL,
    session_id UUID NOT NULL,
    org_id UUID NOT NULL,
    order_cancellation_id UUID,
    refund_request_id UUID,
    refund_batch_id UUID,
    source_type VARCHAR(50) NOT NULL,
    provider VARCHAR(50) NOT NULL,
    refund_amount BIGINT NOT NULL,
    currency VARCHAR(3) NOT NULL,
    gateway_fee_rate_bp INTEGER NOT NULL,
    fee_config_version VARCHAR(50) NOT NULL,
    gateway_fee_amount BIGINT NOT NULL,
    net_refund_amount BIGINT NOT NULL,
    status VARCHAR(50) NOT NULL,
    idempotency_key VARCHAR(255) NOT NULL UNIQUE,
    provider_refund_id VARCHAR(100),
    reason_type VARCHAR(50) NOT NULL,
    reason VARCHAR(255),
    attempt_count INTEGER NOT NULL,
    max_attempts INTEGER NOT NULL,
    next_retry_at TIMESTAMP WITH TIME ZONE,
    last_attempt_at TIMESTAMP WITH TIME ZONE,
    last_error_code VARCHAR(100),
    last_error_message VARCHAR(500),
    superseded_by_refund_id UUID,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    completed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_refunds_retry ON refunds (status, next_retry_at);
CREATE INDEX idx_refunds_batch ON refunds (refund_batch_id);
