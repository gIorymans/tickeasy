-- Platform system parameters owned by Identity and their append-only change trail.
-- Keys stay in param_key (camelCase, matching the Java DTOs) and every review value is an
-- integer day count, so param_value is INTEGER instead of a free-form string.
CREATE TABLE system_parameters (
    id UUID PRIMARY KEY,
    param_group VARCHAR(40) NOT NULL,
    param_key VARCHAR(80) NOT NULL,
    param_value INTEGER NOT NULL,
    updated_by UUID REFERENCES accounts(id),
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT uk_system_parameters_group_key UNIQUE (param_group, param_key)
);

CREATE TABLE system_parameter_changes (
    id UUID PRIMARY KEY,
    param_group VARCHAR(40) NOT NULL,
    param_key VARCHAR(80) NOT NULL,
    previous_value INTEGER,
    new_value INTEGER NOT NULL,
    actor_account_id UUID REFERENCES accounts(id),
    occurred_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_system_parameter_changes_group_occurred_at
  ON system_parameter_changes (param_group, occurred_at DESC);

INSERT INTO system_parameters (id, param_group, param_key, param_value, updated_by, updated_at)
VALUES
    ('0b000000-0000-4000-8000-000000000001', 'review',
     'organizerApplicationSlaBusinessDays', 2, NULL, NOW()),
    ('0b000000-0000-4000-8000-000000000002', 'review',
     'supplementDeadlineDays', 14, NULL, NOW()),
    ('0b000000-0000-4000-8000-000000000003', 'review',
     'supplementReminderDays', 3, NULL, NOW()),
    ('0b000000-0000-4000-8000-000000000004', 'review',
     'invitationExpiryDays', 7, NULL, NOW())
ON CONFLICT (param_group, param_key) DO NOTHING;
