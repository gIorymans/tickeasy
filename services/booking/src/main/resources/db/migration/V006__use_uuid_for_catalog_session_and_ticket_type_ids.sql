-- Catalog event, session and ticket type ids are UUIDs (booking-service.md: orders.session_id,
-- order_items.ticket_class_id, vouchers.event_id). Seats, seat maps, categories, price tiers and
-- group discounts keep MongoDB ObjectIds (24 hex characters).
-- Ids written before the switch were ObjectIds; they are kept by prefixing eight zeros, which turns
-- 24 hex characters into a valid UUID, so existing rows stay readable until Catalog re-approves.

-- Read model: the seat foreign key is dropped while both sides change type.
ALTER TABLE catalog_session_seats DROP CONSTRAINT catalog_session_seats_session_id_fkey;

ALTER TABLE catalog_event_sessions
    ALTER COLUMN id TYPE UUID USING ('00000000' || id)::uuid;

ALTER TABLE catalog_ticket_types
    ALTER COLUMN id TYPE UUID USING ('00000000' || id)::uuid;

ALTER TABLE catalog_session_seats
    ALTER COLUMN session_id TYPE UUID USING ('00000000' || session_id)::uuid,
    ALTER COLUMN ticket_type_id TYPE UUID USING ('00000000' || ticket_type_id)::uuid;

ALTER TABLE catalog_session_seats
    ADD CONSTRAINT catalog_session_seats_session_id_fkey
        FOREIGN KEY (session_id) REFERENCES catalog_event_sessions (id) ON DELETE CASCADE;

-- Organizer vouchers: event and ticket type scope.
ALTER TABLE vouchers
    ALTER COLUMN event_id TYPE UUID USING ('00000000' || event_id)::uuid;

-- ALTER ... USING cannot run a subquery, so the array moves through a new column.
ALTER TABLE vouchers ADD COLUMN ticket_type_uuids UUID[] NOT NULL DEFAULT '{}';

UPDATE vouchers
SET ticket_type_uuids = ARRAY(
    SELECT ('00000000' || ticket_type_id)::uuid FROM unnest(ticket_type_ids) AS ticket_type_id)
WHERE cardinality(ticket_type_ids) > 0;

ALTER TABLE vouchers DROP COLUMN ticket_type_ids;
ALTER TABLE vouchers RENAME COLUMN ticket_type_uuids TO ticket_type_ids;

-- Platform vouchers: CATEGORY targets stay ObjectIds, EVENT targets become UUID text.
ALTER TABLE vouchers ALTER COLUMN target_ids TYPE VARCHAR(36)[];

UPDATE vouchers
SET target_ids = ARRAY(
    SELECT (('00000000' || target_id)::uuid)::text FROM unnest(target_ids) AS target_id)
WHERE target_type = 'EVENT' AND cardinality(target_ids) > 0;
