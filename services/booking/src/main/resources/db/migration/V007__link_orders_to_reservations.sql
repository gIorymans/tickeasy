-- An order is created from exactly one reservation (ticket-reservation-flow.md 1.3). The unique
-- reservation id stops a second order for the same hold even with another Idempotency-Key, and
-- lets the expiry worker tell an order whose hold it must keep from a hold left without an order.
ALTER TABLE orders ADD COLUMN reservation_id UUID;
ALTER TABLE orders ADD CONSTRAINT uk_orders_reservation UNIQUE (reservation_id);

-- organizer_discount_amount also holds group discounts, so the voucher part is kept on its own
-- for voucher_usages.discount_amount when the order is paid.
ALTER TABLE orders ADD COLUMN voucher_discount_amount BIGINT NOT NULL DEFAULT 0;

-- The expiry worker picks PENDING_PAYMENT orders whose payment time and grace have ended.
CREATE INDEX idx_orders_status_expires_at ON orders (status, expires_at);

-- "My orders" lists the orders of one buyer, newest first.
CREATE INDEX idx_orders_buyer_created_at ON orders (buyer_account_id, created_at DESC);
