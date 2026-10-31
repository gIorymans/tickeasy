-- Vouchers managed by organizers (discount-promotion-business.md 1.2, 3.1-3.3).
-- event_id and ticket type ids reference Catalog, whose ids are MongoDB ObjectIds (24 hex chars);
-- org_id references Identity organizations (uuid).

ALTER TABLE vouchers ALTER COLUMN event_id TYPE VARCHAR(24) USING event_id::text;

ALTER TABLE vouchers
    ADD COLUMN org_id UUID,
    ADD COLUMN max_discount_amount BIGINT,
    ADD COLUMN per_account_limit INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN min_order_amount BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN ticket_type_ids VARCHAR(24)[] NOT NULL DEFAULT '{}',
    ADD COLUMN exclude_automatic_offers BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    ADD COLUMN created_by UUID,
    ADD COLUMN updated_by UUID,
    ADD COLUMN created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0;

-- Draft, active and paused are stored; exhausted and expired are derived from used_count and
-- valid_until, so they never go stale.
UPDATE vouchers SET status = CASE WHEN is_active IS FALSE THEN 'PAUSED' ELSE 'ACTIVE' END;
ALTER TABLE vouchers DROP COLUMN is_active;

UPDATE vouchers SET used_count = 0 WHERE used_count IS NULL;
ALTER TABLE vouchers ALTER COLUMN used_count SET DEFAULT 0;
ALTER TABLE vouchers ALTER COLUMN used_count SET NOT NULL;

ALTER TABLE vouchers
    ADD CONSTRAINT chk_vouchers_status CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED')),
    ADD CONSTRAINT chk_vouchers_sponsor_type CHECK (sponsor_type IN ('ORGANIZER', 'PLATFORM')),
    ADD CONSTRAINT chk_vouchers_discount_type CHECK (discount_type IN ('PERCENTAGE', 'FIXED_AMOUNT')),
    ADD CONSTRAINT chk_vouchers_discount_value CHECK (
        discount_value > 0 AND (discount_type <> 'PERCENTAGE' OR discount_value <= 100)),
    ADD CONSTRAINT chk_vouchers_percentage_cap CHECK (
        discount_type <> 'PERCENTAGE' OR max_discount_amount > 0),
    ADD CONSTRAINT chk_vouchers_limits CHECK (
        per_account_limit >= 1
        AND (max_usage IS NULL OR max_usage >= 1)
        AND min_order_amount >= 0
        AND used_count >= 0),
    ADD CONSTRAINT chk_vouchers_period CHECK (
        valid_from IS NULL OR valid_until IS NULL OR valid_from < valid_until);

CREATE INDEX idx_vouchers_org_event ON vouchers (org_id, event_id, created_at DESC);
