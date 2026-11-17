-- Approver of the currently effective approval; revocations copy it into the audit table.
ALTER TABLE settlements ADD COLUMN approved_by UUID;

CREATE TABLE settlement_holds (
    id UUID PRIMARY KEY,
    settlement_id UUID NOT NULL,
    reason_type VARCHAR(50) NOT NULL,
    reference_id UUID NOT NULL,
    status VARCHAR(20) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    released_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uq_settlement_holds_reason_reference UNIQUE (reason_type, reference_id)
);

CREATE INDEX idx_settlement_holds_settlement_status ON settlement_holds (settlement_id, status);

CREATE TABLE settlement_approval_revocations (
    id UUID PRIMARY KEY,
    settlement_id UUID NOT NULL,
    approved_by UUID,
    approved_at TIMESTAMP WITH TIME ZONE,
    revoked_at TIMESTAMP WITH TIME ZONE NOT NULL,
    revoke_reason VARCHAR(255) NOT NULL,
    refund_request_id UUID
);

CREATE INDEX idx_settlement_approval_revocations_settlement
    ON settlement_approval_revocations (settlement_id);
