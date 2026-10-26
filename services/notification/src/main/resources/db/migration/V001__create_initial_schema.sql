CREATE TABLE notification_templates (
    id UUID PRIMARY KEY,
    code VARCHAR(100) NOT NULL,
    channel VARCHAR(20) NOT NULL,
    locale VARCHAR(10) NOT NULL,
    subject VARCHAR(255),
    body TEXT NOT NULL,
    description VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uk_notification_templates_code_channel_locale UNIQUE (code, channel, locale)
);

CREATE TABLE broadcast_campaigns (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL,
    event_id UUID NOT NULL,
    session_id UUID,
    created_by UUID NOT NULL,
    channel VARCHAR(20) NOT NULL,
    title VARCHAR(255) NOT NULL,
    subject VARCHAR(255),
    content TEXT NOT NULL,
    status VARCHAR(50) NOT NULL,
    recipient_count INTEGER,
    sent_count INTEGER,
    failed_count INTEGER,
    scheduled_at TIMESTAMP WITH TIME ZONE,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE notifications (
    id UUID PRIMARY KEY,
    campaign_id UUID,
    template_code VARCHAR(100),
    recipient_account_id UUID,
    recipient_address_enc VARCHAR(255) NOT NULL,
    channel VARCHAR(20) NOT NULL,
    event_type VARCHAR(100),
    ref_type VARCHAR(50),
    ref_id UUID,
    params JSONB,
    status VARCHAR(50) NOT NULL,
    attempt_count INTEGER NOT NULL,
    max_attempts INTEGER NOT NULL,
    next_retry_at TIMESTAMP WITH TIME ZONE,
    sent_at TIMESTAMP WITH TIME ZONE,
    provider_message_id VARCHAR(100),
    last_error TEXT,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE in_app_notifications (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    link_url VARCHAR(255),
    ref_type VARCHAR(50),
    ref_id UUID,
    read_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE
);
