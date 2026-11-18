-- Display data of the EVENT_APPROVED snapshot (event-approved.v1 optional fields). All columns are
-- nullable or defaulted: older snapshots without them keep working until Catalog re-approves.

-- Venue of the event: localized name, address and city, plus the map point.
ALTER TABLE catalog_events
    ADD COLUMN venue_name_vi VARCHAR(500),
    ADD COLUMN venue_name_en VARCHAR(500),
    ADD COLUMN venue_address_vi VARCHAR(1000),
    ADD COLUMN venue_address_en VARCHAR(1000),
    ADD COLUMN city_name_vi VARCHAR(500),
    ADD COLUMN city_name_en VARCHAR(500),
    ADD COLUMN venue_lat DOUBLE PRECISION,
    ADD COLUMN venue_lng DOUBLE PRECISION;

-- Zones of the per-session seat map: [{"id","name","color","type","capacity"}].
ALTER TABLE catalog_event_sessions
    ADD COLUMN zones JSONB NOT NULL DEFAULT '[]';

-- Editor canvas position of a seat; null for seats created before layouts were stored.
ALTER TABLE catalog_session_seats
    ADD COLUMN x INTEGER,
    ADD COLUMN y INTEGER;
