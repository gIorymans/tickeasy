-- Dev-only idempotent SQL script to grant PLATFORM_ADMIN to the fixed E2E admin account.
-- Decision: .fe-verification/decisions/D-01-admin-test-account.md (CHOT)
--
-- Usage (invoked by apps/web/e2e/scripts/seed-accounts.mjs):
--   psql "$E2E_IDENTITY_DB_URL" -v ON_ERROR_STOP=1 -v admin_email="e2e.admin@tickeasy.test" -f grant-platform-admin.sql

BEGIN;

SELECT set_config('e2e.admin_email', :'admin_email', true);

DO $$
DECLARE
  v_db TEXT := current_database();
  v_email TEXT := lower(trim(coalesce(current_setting('e2e.admin_email', true), '')));
  v_account_id UUID;
  v_role_id UUID;
BEGIN
  IF v_db NOT IN ('identity', 'identity_dev', 'tickeasy_identity_dev') THEN
    RAISE EXCEPTION 'Refusing to run grant-platform-admin.sql on database "%". Dev identity DB only.', v_db;
  END IF;

  IF v_email !~ '^e2e\.[a-z0-9-]+@tickeasy\.test$' THEN
    RAISE EXCEPTION 'Refusing to grant PLATFORM_ADMIN to non-E2E email "%". Expected e2e.<role>@tickeasy.test.', v_email;
  END IF;

  SELECT id INTO v_account_id
  FROM accounts
  WHERE lower(email) = v_email AND status = 'ACTIVE'
  LIMIT 1;

  IF v_account_id IS NULL THEN
    RAISE EXCEPTION 'Active E2E account "%" not found in accounts table. Register & verify OTP via API first.', v_email;
  END IF;

  SELECT id INTO v_role_id
  FROM roles
  WHERE code = 'PLATFORM_ADMIN'
  LIMIT 1;

  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Role PLATFORM_ADMIN not found in roles table (check V003__seed_rbac.sql).';
  END IF;

  INSERT INTO platform_staff_roles (account_id, role_id, assigned_at)
  VALUES (v_account_id, v_role_id, NOW())
  ON CONFLICT (account_id, role_id) DO NOTHING;
END $$;

COMMIT;
