CREATE TABLE tickets (
    id UUID PRIMARY KEY,
    order_id UUID NOT NULL,
    order_item_id UUID NOT NULL,
    event_id UUID NOT NULL,
    session_id UUID NOT NULL,
    ticket_class_name VARCHAR(100),
    seat_label VARCHAR(50),
    customer_name VARCHAR(255),
    customer_phone VARCHAR(50) NOT NULL,
    customer_email VARCHAR(255),
    qr_secret_hash VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL,
    issued_at TIMESTAMP WITH TIME ZONE,
    checked_in_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE checkin_scans (
    id UUID PRIMARY KEY,
    ticket_id UUID NOT NULL,
    staff_account_id UUID NOT NULL,
    method VARCHAR(20) NOT NULL,
    scanned_at TIMESTAMP WITH TIME ZONE NOT NULL,
    result VARCHAR(50) NOT NULL,
    sync_batch_id VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE
);
