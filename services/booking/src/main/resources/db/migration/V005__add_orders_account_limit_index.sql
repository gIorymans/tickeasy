-- Reservations count the tickets an account already bought or is paying for in an event
-- (ticket-reservation-flow.md 2.3) on every hold, so the lookup must stay an index scan.
CREATE INDEX idx_orders_buyer_event_status ON orders (buyer_account_id, event_id, status);

CREATE INDEX idx_order_items_order ON order_items (order_id);
