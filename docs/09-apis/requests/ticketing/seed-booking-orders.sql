-- Đơn hàng Booking làm chủ vé seed của Ticketing, chạy trên database booking.
-- Ticketing hỏi chủ vé qua gRPC Booking GetOrder và danh sách đơn đã thanh toán qua ListBuyerOrderIds,
-- nên mỗi order_id của vé seed phải có trong bảng orders. Chạy lại được nhiều lần.
-- Chủ vé: user@tickeasy.test (00000000-0000-0000-0000-0000000000b1, seed Identity).
-- Đơn 609 cố ý không tạo để kiểm thử vé có order_id mà Booking không biết.

BEGIN;

DELETE FROM order_items
WHERE order_id BETWEEN '00000000-0000-4000-8000-000000000601' AND '00000000-0000-4000-8000-000000000699';
DELETE FROM orders
WHERE id BETWEEN '00000000-0000-4000-8000-000000000601' AND '00000000-0000-4000-8000-000000000699';

INSERT INTO orders (
    id, buyer_account_id, event_id, org_id, session_id, session_start_at, status,
    contact_name, contact_email, contact_phone, subtotal_amount, platform_discount_amount,
    organizer_discount_amount, payable_amount, refund_policy_snapshot, cancelled_at, paid_at,
    expires_at, created_at)
VALUES
    ('00000000-0000-4000-8000-000000000601', '00000000-0000-0000-0000-0000000000b1',
     '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000a1',
     '00000000-0000-4000-8000-000000000501', NOW() + INTERVAL '2 hours', 'PAID',
     'Nguyễn Văn A', 'user@tickeasy.test', '0901234567', 3000000, 0, 0, 3000000,
     '{"type": "NON_REFUNDABLE", "tiers": [], "version": "seed", "configVersion": "seed"}',
     NULL, NOW() - INTERVAL '3 days', NULL, NOW() - INTERVAL '3 days'),
    ('00000000-0000-4000-8000-000000000602', '00000000-0000-0000-0000-0000000000b1',
     '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000a1',
     '00000000-0000-4000-8000-000000000502', NOW() + INTERVAL '5 days', 'PAID',
     'Nguyễn Văn A', 'user@tickeasy.test', '0901234567', 500000, 0, 0, 500000,
     '{"type": "NON_REFUNDABLE", "tiers": [], "version": "seed", "configVersion": "seed"}',
     NULL, NOW() - INTERVAL '2 days', NULL, NOW() - INTERVAL '2 days'),
    ('00000000-0000-4000-8000-000000000603', '00000000-0000-0000-0000-0000000000b1',
     '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000a1',
     '00000000-0000-4000-8000-000000000503', NOW() + INTERVAL '23 hours 50 minutes', 'PAID',
     'Nguyễn Văn A', 'user@tickeasy.test', '0901234567', 800000, 0, 0, 800000,
     '{"type": "NON_REFUNDABLE", "tiers": [], "version": "seed", "configVersion": "seed"}',
     NULL, NOW() - INTERVAL '1 day', NULL, NOW() - INTERVAL '1 day'),
    ('00000000-0000-4000-8000-000000000604', '00000000-0000-0000-0000-0000000000b1',
     '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000a1',
     '00000000-0000-4000-8000-000000000504', NOW() - INTERVAL '1 hour', 'PAID',
     'Nguyễn Văn A', 'user@tickeasy.test', '0901234567', 1500000, 0, 0, 1500000,
     '{"type": "NON_REFUNDABLE", "tiers": [], "version": "seed", "configVersion": "seed"}',
     NULL, NOW() - INTERVAL '4 days', NULL, NOW() - INTERVAL '4 days'),
    -- 605: sự kiện bị hủy sau khi đã thanh toán: CANCELLED nhưng paid_at vẫn có, vé VOIDED vẫn hiện.
    ('00000000-0000-4000-8000-000000000605', '00000000-0000-0000-0000-0000000000b1',
     '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000a1',
     '00000000-0000-4000-8000-000000000505', NOW() + INTERVAL '3 hours', 'CANCELLED',
     'Nguyễn Văn A', 'user@tickeasy.test', '0901234567', 500000, 0, 0, 500000,
     '{"type": "NON_REFUNDABLE", "tiers": [], "version": "seed", "configVersion": "seed"}',
     NOW() - INTERVAL '1 day', NOW() - INTERVAL '6 days', NULL, NOW() - INTERVAL '6 days'),
    ('00000000-0000-4000-8000-000000000606', '00000000-0000-0000-0000-0000000000b1',
     '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000a1',
     '00000000-0000-4000-8000-000000000506', NOW() + INTERVAL '4 hours', 'CANCELLATION_PENDING',
     'Nguyễn Văn A', 'user@tickeasy.test', '0901234567', 800000, 0, 0, 800000,
     '{"type": "NON_REFUNDABLE", "tiers": [], "version": "seed", "configVersion": "seed"}',
     NULL, NOW() - INTERVAL '5 days', NULL, NOW() - INTERVAL '5 days'),
    ('00000000-0000-4000-8000-000000000607', '00000000-0000-0000-0000-0000000000b1',
     '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000a1',
     '00000000-0000-4000-8000-000000000507', NOW() - INTERVAL '3 days', 'PAID',
     'Nguyễn Văn A', 'user@tickeasy.test', '0901234567', 1500000, 0, 0, 1500000,
     '{"type": "NON_REFUNDABLE", "tiers": [], "version": "seed", "configVersion": "seed"}',
     NULL, NOW() - INTERVAL '10 days', NULL, NOW() - INTERVAL '10 days'),
    -- 608: đơn của tài khoản khác (không phải user@tickeasy.test).
    ('00000000-0000-4000-8000-000000000608', '00000000-0000-4000-8000-0000000003ff',
     '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000a1',
     '00000000-0000-4000-8000-000000000501', NOW() + INTERVAL '2 hours', 'PAID',
     'Trần Thị B', 'other@tickeasy.test', '0912345678', 1500000, 0, 0, 1500000,
     '{"type": "NON_REFUNDABLE", "tiers": [], "version": "seed", "configVersion": "seed"}',
     NULL, NOW() - INTERVAL '3 days', NULL, NOW() - INTERVAL '3 days'),
    -- 610: đơn chưa thanh toán của user@tickeasy.test: ListBuyerOrderIds không trả đơn này.
    ('00000000-0000-4000-8000-000000000610', '00000000-0000-0000-0000-0000000000b1',
     '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-0000000000a1',
     '00000000-0000-4000-8000-000000000501', NOW() + INTERVAL '2 hours', 'PENDING_PAYMENT',
     'Nguyễn Văn A', 'user@tickeasy.test', '0901234567', 1500000, 0, 0, 1500000,
     '{"type": "NON_REFUNDABLE", "tiers": [], "version": "seed", "configVersion": "seed"}',
     NULL, NULL, NOW() + INTERVAL '10 minutes', NOW());

COMMIT;
