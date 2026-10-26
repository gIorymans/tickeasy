CREATE TABLE accounts (
    id UUID PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255),
    google_id VARCHAR(255) UNIQUE,
    display_name VARCHAR(255),
    full_name VARCHAR(255),
    phone VARCHAR(255),
    avatar_key VARCHAR(255),
    status VARCHAR(255) NOT NULL,
    terms_accepted_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE organizations (
    id UUID PRIMARY KEY,
    owner_account_id UUID NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    logo_key VARCHAR(255),
    description VARCHAR(255),
    org_type VARCHAR(255) NOT NULL,
    legal_name VARCHAR(255) NOT NULL,
    tax_code VARCHAR(255),
    address VARCHAR(255),
    id_card_number_enc VARCHAR(255),
    id_card_front_key VARCHAR(255),
    id_card_back_key VARCHAR(255),
    business_license_key VARCHAR(255),
    bank_name VARCHAR(255),
    bank_account_no_enc VARCHAR(255),
    bank_account_holder VARCHAR(255),
    platform_fee_rate_bp INTEGER,
    platform_fee_note VARCHAR(255),
    platform_fee_updated_by UUID,
    platform_fee_updated_at TIMESTAMP WITH TIME ZONE,
    contact_email VARCHAR(255),
    contact_phone VARCHAR(255),
    verification_status VARCHAR(255) NOT NULL,
    verification_note VARCHAR(255),
    verified_by UUID,
    verified_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE permissions (
    code VARCHAR(255) PRIMARY KEY,
    module VARCHAR(255) NOT NULL,
    description VARCHAR(255) NOT NULL
);

CREATE TABLE roles (
    id UUID PRIMARY KEY,
    code VARCHAR(255) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    scope VARCHAR(255) NOT NULL,
    org_id UUID,
    description VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE organization_memberships (
    id UUID PRIMARY KEY,
    org_id UUID NOT NULL,
    account_id UUID NOT NULL,
    role_id UUID NOT NULL,
    is_representative BOOLEAN NOT NULL,
    status VARCHAR(255) NOT NULL,
    joined_at TIMESTAMP WITH TIME ZONE NOT NULL,
    left_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uk_organization_memberships_org_account UNIQUE (org_id, account_id)
);

CREATE TABLE role_permissions (
    role_id UUID NOT NULL,
    permission_code VARCHAR(255) NOT NULL,
    PRIMARY KEY (role_id, permission_code)
);

CREATE TABLE platform_staff_roles (
    account_id UUID NOT NULL,
    role_id UUID NOT NULL,
    assigned_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (account_id, role_id)
);

CREATE TABLE event_staff_assignments (
    membership_id UUID NOT NULL,
    event_id UUID NOT NULL,
    assigned_by UUID,
    assigned_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (membership_id, event_id)
);
