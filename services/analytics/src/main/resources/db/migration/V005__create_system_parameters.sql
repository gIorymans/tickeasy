-- Platform system parameters owned by Analytics and their append-only change trail.
-- Same DDL as Identity, without the accounts foreign keys: the analytics database has no
-- accounts table, so updated_by and actor_account_id hold the identity UUID only.
CREATE TABLE system_parameters (
    id UUID PRIMARY KEY,
    param_group VARCHAR(40) NOT NULL,
    param_key VARCHAR(80) NOT NULL,
    param_value INTEGER NOT NULL,
    updated_by UUID,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT uk_system_parameters_group_key UNIQUE (param_group, param_key)
);

CREATE TABLE system_parameter_changes (
    id UUID PRIMARY KEY,
    param_group VARCHAR(40) NOT NULL,
    param_key VARCHAR(80) NOT NULL,
    previous_value INTEGER,
    new_value INTEGER NOT NULL,
    actor_account_id UUID,
    occurred_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_system_parameter_changes_group_occurred_at
  ON system_parameter_changes (param_group, occurred_at DESC);

INSERT INTO system_parameters (id, param_group, param_key, param_value, updated_by, updated_at)
VALUES
    ('0b000000-0000-4000-8000-000000000011', 'settlement',
     'settlementReminderBusinessDays', 3, NULL, NOW()),
    ('0b000000-0000-4000-8000-000000000012', 'settlement',
     'payoutDeadlineBusinessDays', 15, NULL, NOW())
ON CONFLICT (param_group, param_key) DO NOTHING;
