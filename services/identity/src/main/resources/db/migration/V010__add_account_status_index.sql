-- Admin account list filters by status and sorts by creation time (account-authorization-business.md 2.3).
CREATE INDEX IF NOT EXISTS idx_accounts_status_created_at ON accounts(status, created_at DESC);
