ALTER TABLE orders
    ADD COLUMN payment_transaction_id UUID;

ALTER TABLE orders
    ADD COLUMN gateway_payment_fee_amount BIGINT NOT NULL DEFAULT 0;

ALTER TABLE orders
    ADD COLUMN fee_config_version VARCHAR(50);

ALTER TABLE order_cancellations
    ADD COLUMN gateway_refund_fee_amount BIGINT NOT NULL DEFAULT 0;

ALTER TABLE order_cancellations
    ADD COLUMN fee_config_version VARCHAR(50);

ALTER TABLE refund_batch_items
    ADD COLUMN gateway_refund_fee_amount BIGINT NOT NULL DEFAULT 0;

ALTER TABLE refund_batch_items
    ADD COLUMN fee_config_version VARCHAR(50);
