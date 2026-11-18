-- Financial facts are grouped per order when a settlement is calculated, and the ORDER_PAID
-- consumer checks that an order is recorded as paid only once.
CREATE INDEX IF NOT EXISTS idx_settlement_financial_facts_order_id_fact_type
    ON settlement_financial_facts (order_id, fact_type);

CREATE INDEX IF NOT EXISTS idx_settlement_financial_facts_event_id
    ON settlement_financial_facts (event_id);
