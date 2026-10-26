CREATE TABLE orders (
    id UUID PRIMARY KEY,
    buyer_account_id UUID NOT NULL,
    event_id UUID NOT NULL,
    org_id UUID NOT NULL,
    session_id UUID NOT NULL,
    session_start_at TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(50) NOT NULL,
    contact_name VARCHAR(255),
    contact_email VARCHAR(255),
    contact_phone VARCHAR(50),
    subtotal_amount BIGINT NOT NULL,
    platform_discount_amount BIGINT,
    organizer_discount_amount BIGINT,
    voucher_id UUID,
    payable_amount BIGINT NOT NULL,
    refund_policy_snapshot JSONB NOT NULL,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    paid_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE order_items (
    id UUID PRIMARY KEY,
    order_id UUID NOT NULL,
    session_id UUID NOT NULL,
    ticket_class_id UUID NOT NULL,
    ticket_class_name VARCHAR(255),
    session_seat_id VARCHAR(100),
    seat_label VARCHAR(50),
    quantity INTEGER NOT NULL,
    list_price BIGINT NOT NULL,
    sale_price BIGINT NOT NULL,
    paid_price BIGINT NOT NULL,
    discount_allocated BIGINT,
    platform_fee_rate_bp INTEGER NOT NULL,
    platform_fee_amount BIGINT NOT NULL,
    status VARCHAR(50)
);

CREATE TABLE order_cancellations (
    id UUID PRIMARY KEY,
    order_id UUID NOT NULL UNIQUE,
    requested_by UUID NOT NULL,
    status VARCHAR(50) NOT NULL,
    reason VARCHAR(255),
    applied_min_hours_before_session INTEGER,
    refund_rate_bp INTEGER NOT NULL,
    refund_base_amount BIGINT NOT NULL,
    refund_amount BIGINT NOT NULL,
    retained_amount BIGINT NOT NULL,
    payment_refund_id UUID,
    idempotency_key VARCHAR(255) NOT NULL UNIQUE,
    failure_code VARCHAR(100),
    requested_at TIMESTAMP WITH TIME ZONE NOT NULL,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE vouchers (
    id UUID PRIMARY KEY,
    event_id UUID,
    code VARCHAR(50) NOT NULL UNIQUE,
    sponsor_type VARCHAR(50) NOT NULL,
    discount_type VARCHAR(50) NOT NULL,
    discount_value BIGINT NOT NULL,
    max_usage INTEGER,
    used_count INTEGER,
    valid_from TIMESTAMP WITH TIME ZONE,
    valid_until TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN
);

CREATE TABLE voucher_usages (
    id UUID PRIMARY KEY,
    voucher_id UUID NOT NULL,
    account_id UUID NOT NULL,
    order_id UUID NOT NULL,
    discount_amount BIGINT NOT NULL,
    sponsor_type VARCHAR(50) NOT NULL,
    used_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE refund_batches (
    id UUID PRIMARY KEY,
    refund_request_id UUID NOT NULL UNIQUE,
    event_id UUID NOT NULL,
    org_id UUID NOT NULL,
    session_ids UUID[] NOT NULL,
    reason_type VARCHAR(50) NOT NULL,
    fee_config_version VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL,
    total_items INTEGER NOT NULL,
    total_target_refund_amount BIGINT NOT NULL,
    total_additional_refund_amount BIGINT NOT NULL,
    currency VARCHAR(3) NOT NULL,
    prepared_at TIMESTAMP WITH TIME ZONE,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    version BIGINT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE refund_batch_items (
    id UUID PRIMARY KEY,
    refund_batch_id UUID NOT NULL,
    refund_request_id UUID NOT NULL,
    order_id UUID NOT NULL,
    session_id UUID NOT NULL,
    target_refund_amount BIGINT NOT NULL,
    previous_refunded_amount BIGINT NOT NULL,
    refund_amount BIGINT NOT NULL,
    currency VARCHAR(3) NOT NULL,
    status VARCHAR(50) NOT NULL,
    idempotency_key VARCHAR(255) NOT NULL UNIQUE,
    payment_refund_id UUID,
    payment_attempt_count INTEGER NOT NULL,
    manual_retry_count INTEGER NOT NULL,
    next_retry_at TIMESTAMP WITH TIME ZONE,
    processing_started_at TIMESTAMP WITH TIME ZONE,
    succeeded_at TIMESTAMP WITH TIME ZONE,
    failed_at TIMESTAMP WITH TIME ZONE,
    last_error_code VARCHAR(100),
    last_error_message VARCHAR(500),
    version BIGINT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_refund_batch_items_request_order UNIQUE (refund_request_id, order_id)
);

CREATE INDEX idx_refund_batch_items_worker
    ON refund_batch_items (refund_batch_id, status, created_at);
