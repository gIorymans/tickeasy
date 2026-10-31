-- Vouchers funded by Tickeasy (discount-promotion-business.md 2.2): they apply to every event, to
-- some categories or to some events. target_ids hold Catalog category or event ids (MongoDB
-- ObjectIds). Organizer vouchers keep using event_id and leave target_type null.

ALTER TABLE vouchers
    ADD COLUMN target_type VARCHAR(20),
    ADD COLUMN target_ids VARCHAR(24)[] NOT NULL DEFAULT '{}';

UPDATE vouchers
SET target_type = CASE WHEN event_id IS NULL THEN 'ALL' ELSE 'EVENT' END,
    target_ids = CASE WHEN event_id IS NULL THEN '{}' ELSE ARRAY[event_id]::VARCHAR(24)[] END,
    event_id = NULL
WHERE sponsor_type = 'PLATFORM';

ALTER TABLE vouchers
    ADD CONSTRAINT chk_vouchers_target_type CHECK (
        target_type IS NULL OR target_type IN ('ALL', 'CATEGORY', 'EVENT')),
    ADD CONSTRAINT chk_vouchers_platform_target CHECK (
        (sponsor_type = 'PLATFORM') = (target_type IS NOT NULL)),
    ADD CONSTRAINT chk_vouchers_target_ids CHECK (
        target_type IS NULL
        OR (target_type = 'ALL' AND cardinality(target_ids) = 0)
        OR (target_type <> 'ALL' AND cardinality(target_ids) > 0));

CREATE INDEX idx_vouchers_platform_created ON vouchers (created_at DESC)
    WHERE sponsor_type = 'PLATFORM';

CREATE INDEX idx_voucher_usages_voucher_used ON voucher_usages (voucher_id, used_at DESC);
