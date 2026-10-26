CREATE TABLE event_sales_daily (
    event_id UUID NOT NULL,
    ticket_class_id UUID NOT NULL,
    sales_date DATE NOT NULL,
    ticket_class_name VARCHAR(100),
    tickets_sold INTEGER,
    tickets_refunded INTEGER,
    gross_amount BIGINT,
    refunded_amount BIGINT,
    net_amount BIGINT,
    currency VARCHAR(10),
    updated_at TIMESTAMP WITH TIME ZONE,
    PRIMARY KEY (event_id, ticket_class_id, sales_date)
);

CREATE TABLE inbox_events (
    consumer VARCHAR(100) NOT NULL,
    event_id UUID NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    received_at TIMESTAMP WITH TIME ZONE,
    processed_at TIMESTAMP WITH TIME ZONE,
    PRIMARY KEY (consumer, event_id)
);

CREATE TABLE organizer_debts (
    id UUID PRIMARY KEY,
    settlement_id UUID NOT NULL UNIQUE,
    org_id UUID NOT NULL,
    event_id UUID NOT NULL,
    amount BIGINT NOT NULL,
    currency VARCHAR(10),
    reason VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE,
    settled_at TIMESTAMP WITH TIME ZONE,
    note TEXT
);

CREATE TABLE organizer_debt_payments (
    id UUID PRIMARY KEY,
    debt_id UUID NOT NULL,
    amount BIGINT NOT NULL,
    currency VARCHAR(10),
    bank_trans_ref VARCHAR(100) NOT NULL UNIQUE,
    proof_file_key VARCHAR(255) NOT NULL,
    paid_at TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(50) NOT NULL,
    submitted_by UUID NOT NULL,
    verified_by UUID,
    verified_at TIMESTAMP WITH TIME ZONE,
    rejected_reason VARCHAR(255),
    recorded_at TIMESTAMP WITH TIME ZONE,
    note TEXT
);

CREATE TABLE platform_daily_stats (
    report_date DATE PRIMARY KEY,
    gmv BIGINT,
    platform_fee_revenue BIGINT,
    total_orders INTEGER,
    tickets_sold INTEGER,
    tickets_refunded INTEGER,
    new_organizers_count INTEGER,
    new_events_count INTEGER,
    updated_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE session_checkin_stats (
    session_id UUID PRIMARY KEY,
    event_id UUID NOT NULL,
    total_tickets INTEGER,
    checked_in_tickets INTEGER,
    updated_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE settlements (
    id UUID PRIMARY KEY,
    event_id UUID NOT NULL UNIQUE,
    org_id UUID NOT NULL,
    status VARCHAR(50) NOT NULL,
    currency VARCHAR(10),
    gross_amount BIGINT NOT NULL,
    discount_amount BIGINT NOT NULL,
    organizer_discount_amount BIGINT NOT NULL,
    platform_discount_amount BIGINT NOT NULL,
    platform_subsidy_amount BIGINT NOT NULL,
    platform_fee_amount BIGINT NOT NULL,
    gateway_fee_amount BIGINT NOT NULL,
    refunded_amount BIGINT NOT NULL,
    organizer_receivable_amount BIGINT NOT NULL,
    organizer_liability_amount BIGINT NOT NULL,
    org_net_amount BIGINT NOT NULL,
    debt_amount BIGINT NOT NULL,
    calculated_at TIMESTAMP WITH TIME ZONE,
    finalized_at TIMESTAMP WITH TIME ZONE,
    payout_due_at TIMESTAMP WITH TIME ZONE,
    on_hold_reason VARCHAR(255),
    note TEXT,
    created_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE settlement_financial_facts (
    id UUID PRIMARY KEY,
    source_event_id UUID NOT NULL UNIQUE,
    fact_type VARCHAR(50) NOT NULL,
    event_id UUID NOT NULL,
    org_id UUID NOT NULL,
    session_id UUID NOT NULL,
    order_id UUID NOT NULL,
    session_name VARCHAR(255) NOT NULL,
    session_start_at TIMESTAMP WITH TIME ZONE NOT NULL,
    voucher_id UUID,
    payment_transaction_id UUID,
    order_cancellation_id UUID,
    refund_request_id UUID,
    refund_batch_id UUID,
    refund_ids UUID[],
    gross_amount BIGINT NOT NULL,
    organizer_discount_amount BIGINT NOT NULL,
    platform_discount_amount BIGINT NOT NULL,
    payable_amount BIGINT NOT NULL,
    platform_subsidy_amount BIGINT NOT NULL,
    platform_fee_amount BIGINT NOT NULL,
    gateway_payment_fee_amount BIGINT NOT NULL,
    refunded_amount BIGINT NOT NULL,
    retained_amount BIGINT NOT NULL,
    gateway_refund_fee_amount BIGINT NOT NULL,
    organizer_liability_amount BIGINT NOT NULL,
    refund_reason_type VARCHAR(100),
    cancellation_reason_type VARCHAR(100),
    fee_config_version VARCHAR(50) NOT NULL,
    currency VARCHAR(10) NOT NULL,
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE settlement_lines (
    id UUID PRIMARY KEY,
    settlement_id UUID NOT NULL,
    item_type VARCHAR(50) NOT NULL,
    session_id UUID,
    ticket_class_id UUID,
    session_name VARCHAR(255),
    session_start_at TIMESTAMP WITH TIME ZONE,
    ticket_class_name VARCHAR(100),
    quantity INTEGER,
    unit_price BIGINT,
    amount BIGINT NOT NULL,
    currency VARCHAR(10),
    description VARCHAR(255)
);

CREATE TABLE settlement_payouts (
    id UUID PRIMARY KEY,
    settlement_id UUID NOT NULL,
    amount BIGINT NOT NULL,
    currency VARCHAR(10),
    bank_code VARCHAR(50),
    bank_account_no_enc VARCHAR(255),
    bank_account_holder VARCHAR(255),
    bank_trans_ref VARCHAR(100) NOT NULL UNIQUE,
    proof_file_key VARCHAR(255),
    paid_at TIMESTAMP WITH TIME ZONE NOT NULL,
    recorded_by UUID NOT NULL,
    recorded_at TIMESTAMP WITH TIME ZONE,
    note TEXT
);
