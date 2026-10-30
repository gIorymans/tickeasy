-- Reference data for RBAC. The implicit CUSTOMER role is intentionally not stored.
INSERT INTO roles (id, code, name, scope, org_id, description, created_at) VALUES
  ('00000000-0000-0000-0000-000000000001', 'PLATFORM_ADMIN', 'Platform administrator', 'PLATFORM', NULL, 'Operates the whole platform', NOW()),
  ('00000000-0000-0000-0000-000000000002', 'ORG_MANAGER', 'Organization manager', 'ORGANIZATION', NULL, 'Manages an organization', NOW()),
  ('00000000-0000-0000-0000-000000000003', 'EVENT_STAFF', 'Event staff', 'EVENT', NULL, 'Operates assigned events', NOW()),
  ('00000000-0000-0000-0000-000000000004', 'CHECKIN_STAFF', 'Check-in staff', 'EVENT', NULL, 'Scans tickets at assigned events', NOW())
ON CONFLICT (code) DO NOTHING;

INSERT INTO permissions (code, module, description) VALUES
  ('ORG_VIEW', 'ORG', 'View organization information'),
  ('ORG_UPDATE', 'ORG', 'Update organization display information'),
  ('ORG_LEGAL_VIEW', 'ORG', 'View legal and bank profile'),
  ('ORG_MEMBER_MANAGE', 'ORG', 'Manage organization members'),
  ('EVENT_VIEW', 'EVENT', 'View events'),
  ('EVENT_CREATE', 'EVENT', 'Create events'),
  ('EVENT_UPDATE', 'EVENT', 'Update events'),
  ('TICKET_CHECKIN', 'TICKET', 'Check in tickets'),
  ('ORDER_VIEW', 'TICKET', 'View orders and attendees'),
  ('SETTLEMENT_VIEW', 'ORG', 'View settlements'),
  ('SYSTEM_ADMIN', 'SYSTEM', 'Platform administration')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code) VALUES
  ('00000000-0000-0000-0000-000000000001', 'SYSTEM_ADMIN'),
  ('00000000-0000-0000-0000-000000000002', 'ORG_VIEW'),
  ('00000000-0000-0000-0000-000000000002', 'ORG_UPDATE'),
  ('00000000-0000-0000-0000-000000000002', 'ORG_LEGAL_VIEW'),
  ('00000000-0000-0000-0000-000000000002', 'ORG_MEMBER_MANAGE'),
  ('00000000-0000-0000-0000-000000000002', 'EVENT_VIEW'),
  ('00000000-0000-0000-0000-000000000002', 'EVENT_CREATE'),
  ('00000000-0000-0000-0000-000000000002', 'EVENT_UPDATE'),
  ('00000000-0000-0000-0000-000000000002', 'ORDER_VIEW'),
  ('00000000-0000-0000-0000-000000000002', 'SETTLEMENT_VIEW'),
  ('00000000-0000-0000-0000-000000000003', 'ORG_VIEW'),
  ('00000000-0000-0000-0000-000000000003', 'EVENT_VIEW'),
  ('00000000-0000-0000-0000-000000000003', 'EVENT_CREATE'),
  ('00000000-0000-0000-0000-000000000003', 'EVENT_UPDATE'),
  ('00000000-0000-0000-0000-000000000003', 'ORDER_VIEW'),
  ('00000000-0000-0000-0000-000000000004', 'ORG_VIEW'),
  ('00000000-0000-0000-0000-000000000004', 'EVENT_VIEW'),
  ('00000000-0000-0000-0000-000000000004', 'TICKET_CHECKIN')
ON CONFLICT (role_id, permission_code) DO NOTHING;
