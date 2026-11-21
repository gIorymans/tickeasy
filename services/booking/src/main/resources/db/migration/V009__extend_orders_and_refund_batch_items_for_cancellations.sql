-- Track accumulated refund outcome independently of order lifecycle status
-- (NONE, PENDING, PARTIALLY_REFUNDED, FULLY_REFUNDED).
ALTER TABLE orders
    ADD COLUMN refund_status VARCHAR(30) NOT NULL DEFAULT 'NONE';

-- Capture refund reason snapshot and operator action details on each batch item.
ALTER TABLE refund_batch_items
    ADD COLUMN reason_type VARCHAR(50);

ALTER TABLE refund_batch_items
    ADD COLUMN action_required_reason VARCHAR(500);

-- Indexes supporting organizer refund batch preparation, worker polling,
-- and settlement eligibility checks by event.
CREATE INDEX idx_orders_event_status
    ON orders (event_id, status);

CREATE INDEX idx_orders_session_status
    ON orders (session_id, status);

CREATE INDEX idx_refund_batches_status
    ON refund_batches (status);

CREATE INDEX idx_refund_batches_event_status
    ON refund_batches (event_id, status);
