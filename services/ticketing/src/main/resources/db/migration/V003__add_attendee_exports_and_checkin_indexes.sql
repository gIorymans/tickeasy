-- Async CSV export jobs for event attendees stored in MinIO object storage.
CREATE TABLE attendee_exports (
    id UUID PRIMARY KEY,
    event_id UUID NOT NULL,
    org_id UUID NOT NULL,
    requested_by UUID NOT NULL,
    session_id UUID,
    status VARCHAR(30) NOT NULL,
    filters_json JSONB,
    file_key VARCHAR(255),
    file_name VARCHAR(255),
    row_count INTEGER,
    error_message VARCHAR(500),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_attendee_exports_event
    ON attendee_exports (event_id, created_at DESC);

-- Indexes supporting check-in dataset pagination, manual search, order cancellation locking,
-- and First-Scan Wins reconciliation.
CREATE INDEX idx_tickets_session_status
    ON tickets (session_id, status, id);

CREATE INDEX idx_tickets_event_session
    ON tickets (event_id, session_id);

CREATE INDEX idx_tickets_order_id
    ON tickets (order_id);

CREATE INDEX idx_checkin_scans_ticket_result
    ON checkin_scans (ticket_id, result, scanned_at);
