-- Milestone D of the settlement: end of the last session that was not cancelled. Existing rows are
-- filled by the settlement scheduler from Catalog, since only Catalog knows the session schedule.
ALTER TABLE settlements ADD COLUMN last_session_ends_at TIMESTAMPTZ;
