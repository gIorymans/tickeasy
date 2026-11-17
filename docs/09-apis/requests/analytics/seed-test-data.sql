-- Manual test data for the organizer settlement and debt APIs (Analytics, migrations V001-V002).
-- Re-runnable: removes the fixed ids below, then inserts them again.
-- Organization A ...a1 and B ...b1 come from docs/09-apis/requests/identity/seed-test-data.sql.
BEGIN;

DELETE FROM organizer_debt_payments WHERE id::text LIKE '00000000-0000-4000-8000-0000000007%';
DELETE FROM organizer_debt_payments WHERE bank_trans_ref LIKE 'TEST-DEBT-%';
DELETE FROM organizer_debts WHERE id::text LIKE '00000000-0000-4000-8000-0000000006%';
DELETE FROM settlement_holds WHERE settlement_id::text LIKE '00000000-0000-4000-8000-0000000005%';
DELETE FROM settlement_approval_revocations
    WHERE settlement_id::text LIKE '00000000-0000-4000-8000-0000000005%';
DELETE FROM settlement_payouts WHERE settlement_id::text LIKE '00000000-0000-4000-8000-0000000005%';
DELETE FROM settlement_lines WHERE settlement_id::text LIKE '00000000-0000-4000-8000-0000000005%';
DELETE FROM settlements WHERE id::text LIKE '00000000-0000-4000-8000-0000000005%';

-- 501 A PARTIALLY_PAID, 502 A ON_HOLD, 503 A APPROVED with debt 601,
-- 504 B CALCULATED with debt 602, 505 A APPROVED with paid debt 603, 506 A APPROVED with debt 604.
INSERT INTO settlements (id, event_id, org_id, status, currency, gross_amount, discount_amount,
    organizer_discount_amount, platform_discount_amount, platform_subsidy_amount,
    platform_fee_amount, gateway_fee_amount, refunded_amount, organizer_receivable_amount,
    organizer_liability_amount, org_net_amount, debt_amount, calculated_at, finalized_at,
    approved_by, payout_due_at, created_at)
VALUES
    ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000e01',
     '00000000-0000-4000-8000-0000000000a1', 'PARTIALLY_PAID', 'VND', 10000000, 500000, 300000,
     200000, 200000, 500000, 200000, 0, 9200000, 0, 9200000, 0,
     NOW() - INTERVAL '10 days', NOW() - INTERVAL '8 days', NULL, NOW() + INTERVAL '2 days',
     NOW() - INTERVAL '10 days'),
    ('00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000e02',
     '00000000-0000-4000-8000-0000000000a1', 'ON_HOLD', 'VND', 4000000, 0, 0, 0, 0, 200000,
     80000, 0, 3720000, 0, 3720000, 0, NOW() - INTERVAL '5 days', NULL, NULL,
     NOW() + INTERVAL '7 days', NOW() - INTERVAL '5 days'),
    ('00000000-0000-4000-8000-000000000503', '00000000-0000-4000-8000-000000000e03',
     '00000000-0000-4000-8000-0000000000a1', 'APPROVED', 'VND', 6000000, 0, 0, 0, 0, 0, 150000,
     6000000, 0, 150000, 0, 150000, NOW() - INTERVAL '4 days', NOW() - INTERVAL '3 days', NULL,
     NOW() + INTERVAL '8 days', NOW() - INTERVAL '4 days'),
    ('00000000-0000-4000-8000-000000000504', '00000000-0000-4000-8000-000000000e04',
     '00000000-0000-4000-8000-0000000000b1', 'CALCULATED', 'VND', 2000000, 0, 0, 0, 0, 0, 50000,
     2000000, 0, 50000, 0, 50000, NOW() - INTERVAL '2 days', NULL, NULL,
     NOW() + INTERVAL '10 days', NOW() - INTERVAL '2 days'),
    ('00000000-0000-4000-8000-000000000505', '00000000-0000-4000-8000-000000000e05',
     '00000000-0000-4000-8000-0000000000a1', 'APPROVED', 'VND', 1000000, 0, 0, 0, 0, 0, 30000,
     1000000, 0, 30000, 0, 30000, NOW() - INTERVAL '30 days', NOW() - INTERVAL '28 days', NULL,
     NOW() - INTERVAL '15 days', NOW() - INTERVAL '30 days'),
    ('00000000-0000-4000-8000-000000000506', '00000000-0000-4000-8000-000000000e06',
     '00000000-0000-4000-8000-0000000000a1', 'APPROVED', 'VND', 3000000, 0, 0, 0, 0, 0, 90000,
     3000000, 0, 90000, 0, 90000, NOW() - INTERVAL '6 days', NOW() - INTERVAL '5 days', NULL,
     NOW() + INTERVAL '6 days', NOW() - INTERVAL '6 days');

INSERT INTO settlement_lines (id, settlement_id, item_type, session_id, session_name,
    session_start_at, ticket_class_id, ticket_class_name, quantity, unit_price, amount, currency,
    description)
VALUES
    ('00000000-0000-4000-8000-000000000511', '00000000-0000-4000-8000-000000000501',
     'TICKET_SALE', '00000000-0000-4000-8000-000000000f01', 'Đêm 1', NOW() - INTERVAL '13 days',
     '00000000-0000-4000-8000-000000000c01', 'VIP', 10, 600000, 6000000, 'VND', 'Vé VIP'),
    ('00000000-0000-4000-8000-000000000512', '00000000-0000-4000-8000-000000000501',
     'TICKET_SALE', '00000000-0000-4000-8000-000000000f01', 'Đêm 1', NOW() - INTERVAL '13 days',
     '00000000-0000-4000-8000-000000000c02', 'Thường', 20, 200000, 4000000, 'VND', 'Vé thường'),
    ('00000000-0000-4000-8000-000000000513', '00000000-0000-4000-8000-000000000501',
     'PLATFORM_FEE', NULL, NULL, NULL, NULL, NULL, NULL, NULL, -500000, 'VND', 'Phí nền tảng 5%'),
    ('00000000-0000-4000-8000-000000000514', '00000000-0000-4000-8000-000000000501',
     'ORGANIZER_FUNDED_DISCOUNT', NULL, NULL, NULL, NULL, NULL, NULL, NULL, -300000, 'VND',
     'Giảm giá do BTC tài trợ'),
    ('00000000-0000-4000-8000-000000000515', '00000000-0000-4000-8000-000000000501',
     'GATEWAY_PAYMENT_FEE', NULL, NULL, NULL, NULL, NULL, NULL, NULL, -200000, 'VND',
     'Phí cổng thanh toán');

INSERT INTO settlement_payouts (id, settlement_id, amount, currency, bank_code,
    bank_account_no_enc, bank_account_holder, bank_trans_ref, paid_at, recorded_by, recorded_at)
VALUES
    ('00000000-0000-4000-8000-000000000521', '00000000-0000-4000-8000-000000000501', 5000000,
     'VND', 'VCB', 'test-encrypted-value', 'CONG TY TICKEASY TEST', 'TEST-PAYOUT-0001',
     NOW() - INTERVAL '7 days', '00000000-0000-4000-8000-000000000001', NOW() - INTERVAL '7 days');

INSERT INTO settlement_holds (id, settlement_id, reason_type, reference_id, status, created_at)
VALUES
    ('00000000-0000-4000-8000-000000000531', '00000000-0000-4000-8000-000000000502',
     'REFUND_REQUEST', '00000000-0000-4000-8000-000000000d01', 'ACTIVE',
     NOW() - INTERVAL '1 day');

INSERT INTO organizer_debts (id, settlement_id, org_id, event_id, amount, currency, reason,
    status, created_at, settled_at)
VALUES
    ('00000000-0000-4000-8000-000000000601', '00000000-0000-4000-8000-000000000503',
     '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000e03', 150000,
     'VND', 'EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION', 'UNPAID', NOW() - INTERVAL '4 days', NULL),
    ('00000000-0000-4000-8000-000000000602', '00000000-0000-4000-8000-000000000504',
     '00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-000000000e04', 50000,
     'VND', 'EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION', 'UNPAID', NOW() - INTERVAL '2 days', NULL),
    ('00000000-0000-4000-8000-000000000603', '00000000-0000-4000-8000-000000000505',
     '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000e05', 30000,
     'VND', 'BUYER_CANCELLATION_FEE_SHORTFALL', 'PAID', NOW() - INTERVAL '30 days',
     NOW() - INTERVAL '20 days'),
    ('00000000-0000-4000-8000-000000000604', '00000000-0000-4000-8000-000000000506',
     '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000e06', 90000,
     'VND', 'EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION', 'UNPAID', NOW() - INTERVAL '6 days', NULL);

-- 701 REJECTED for debt 601 (can resubmit), 702 VERIFIED for debt 603, 703 PENDING for debt 604.
INSERT INTO organizer_debt_payments (id, debt_id, amount, currency, bank_trans_ref,
    proof_file_key, paid_at, status, submitted_by, verified_by, verified_at, rejected_reason,
    recorded_at)
VALUES
    ('00000000-0000-4000-8000-000000000701', '00000000-0000-4000-8000-000000000601', 150000,
     'VND', 'TEST-DEBT-REJECTED', 'debt-payments/test/rejected.pdf', NOW() - INTERVAL '3 days',
     'REJECTED', '00000000-0000-4000-8000-000000000001', NULL, NULL,
     'Không tìm thấy giao dịch trên sao kê', NOW() - INTERVAL '3 days'),
    ('00000000-0000-4000-8000-000000000702', '00000000-0000-4000-8000-000000000603', 30000,
     'VND', 'TEST-DEBT-VERIFIED', 'debt-payments/test/verified.pdf', NOW() - INTERVAL '21 days',
     'VERIFIED', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
     NOW() - INTERVAL '20 days', NULL, NOW() - INTERVAL '21 days'),
    ('00000000-0000-4000-8000-000000000703', '00000000-0000-4000-8000-000000000604', 90000,
     'VND', 'TEST-DEBT-PENDING', 'debt-payments/test/pending.pdf', NOW() - INTERVAL '1 day',
     'PENDING_VERIFICATION', '00000000-0000-4000-8000-000000000001', NULL, NULL, NULL,
     NOW() - INTERVAL '1 day');

COMMIT;
