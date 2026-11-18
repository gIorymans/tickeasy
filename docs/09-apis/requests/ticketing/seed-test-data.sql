-- Dữ liệu kiểm thử thủ công cho nhóm API vé của người mua (Ticketing), chạy trên database ticketing.
-- Cần migration V001 của ticketing. Chủ vé không lưu trong tickets: chạy kèm seed-booking-orders.sql
-- trên database booking (đơn ...0601-...0608). Giờ suất diễn lấy từ Catalog qua gRPC GetSession
-- theo session_id (...0501-...0507), xem README.md mục 1.
-- Chạy lại được nhiều lần: xóa rồi tạo lại vé seed.

BEGIN;

DELETE FROM checkin_scans
WHERE ticket_id BETWEEN '00000000-0000-4000-8000-000000000701' AND '00000000-0000-4000-8000-000000000799';
DELETE FROM tickets
WHERE id BETWEEN '00000000-0000-4000-8000-000000000701' AND '00000000-0000-4000-8000-000000000799';

INSERT INTO tickets (
    id, order_id, order_item_id, event_id, session_id,
    ticket_class_name, seat_label, customer_name, customer_phone, customer_email,
    qr_secret_hash, status, issued_at, checked_in_at)
VALUES
    -- 701: VALID, suất 501 (diễn sau 2 giờ): qrState ACTIVE, tab UPCOMING.
    ('00000000-0000-4000-8000-000000000701', '00000000-0000-4000-8000-000000000601',
     '00000000-0000-4000-8000-000000000651', '00000000-0000-4000-8000-000000000012',
     '00000000-0000-4000-8000-000000000501',
     'VIP', 'A1', 'Nguyễn Văn A', '0901234567', 'user@tickeasy.test',
     encode(sha256('seed-qr-key-701'::bytea), 'base64'), 'VALID', NOW() - INTERVAL '3 days', NULL),
    -- 702: cùng đơn 601, ghế A2: kiểm tra nhóm vé cùng đơn trên danh sách.
    ('00000000-0000-4000-8000-000000000702', '00000000-0000-4000-8000-000000000601',
     '00000000-0000-4000-8000-000000000652', '00000000-0000-4000-8000-000000000012',
     '00000000-0000-4000-8000-000000000501',
     'VIP', 'A2', 'Nguyễn Văn A', '0901234567', 'user@tickeasy.test',
     encode(sha256('seed-qr-key-702'::bytea), 'base64'), 'VALID', NOW() - INTERVAL '3 days', NULL),
    -- 703: VALID, suất 502 (diễn sau 5 ngày): qrState LOCKED, availableAt = startsAt - 24h.
    ('00000000-0000-4000-8000-000000000703', '00000000-0000-4000-8000-000000000602',
     '00000000-0000-4000-8000-000000000653', '00000000-0000-4000-8000-000000000012',
     '00000000-0000-4000-8000-000000000502',
     'GA', NULL, 'Nguyễn Văn A', '0901234567', NULL,
     encode(sha256('seed-qr-key-703'::bytea), 'base64'), 'VALID', NOW() - INTERVAL '2 days', NULL),
    -- 704: VALID, suất 503 (diễn sau 23 giờ 50 phút): vừa vào khung 24 giờ, qrState ACTIVE.
    ('00000000-0000-4000-8000-000000000704', '00000000-0000-4000-8000-000000000603',
     '00000000-0000-4000-8000-000000000654', '00000000-0000-4000-8000-000000000012',
     '00000000-0000-4000-8000-000000000503',
     'Standard', 'C7', 'Nguyễn Văn A', '0901234567', 'user@tickeasy.test',
     encode(sha256('seed-qr-key-704'::bytea), 'base64'), 'VALID', NOW() - INTERVAL '1 day', NULL),
    -- 705: CHECKED_IN, suất 504 (đang diễn): qrState USED kèm checkedInAt.
    ('00000000-0000-4000-8000-000000000705', '00000000-0000-4000-8000-000000000604',
     '00000000-0000-4000-8000-000000000655', '00000000-0000-4000-8000-000000000012',
     '00000000-0000-4000-8000-000000000504',
     'VIP', 'B3', 'Nguyễn Văn A', '0901234567', 'user@tickeasy.test',
     encode(sha256('seed-qr-key-705'::bytea), 'base64'), 'CHECKED_IN', NOW() - INTERVAL '4 days',
     NOW() - INTERVAL '70 minutes'),
    -- 706: VOIDED (sự kiện bị hủy), suất 505: qrState VOIDED.
    ('00000000-0000-4000-8000-000000000706', '00000000-0000-4000-8000-000000000605',
     '00000000-0000-4000-8000-000000000656', '00000000-0000-4000-8000-000000000012',
     '00000000-0000-4000-8000-000000000505',
     'GA', NULL, 'Nguyễn Văn A', '0901234567', NULL,
     encode(sha256('seed-qr-key-706'::bytea), 'base64'), 'VOIDED', NOW() - INTERVAL '6 days', NULL),
    -- 707: CANCELLATION_PENDING, suất 506: không cấp khóa, qrState VOIDED.
    ('00000000-0000-4000-8000-000000000707', '00000000-0000-4000-8000-000000000606',
     '00000000-0000-4000-8000-000000000657', '00000000-0000-4000-8000-000000000012',
     '00000000-0000-4000-8000-000000000506',
     'Standard', 'D1', 'Nguyễn Văn A', '0901234567', 'user@tickeasy.test',
     encode(sha256('seed-qr-key-707'::bytea), 'base64'), 'CANCELLATION_PENDING',
     NOW() - INTERVAL '5 days', NULL),
    -- 708: VALID, suất 507 (đã diễn 3 ngày trước), chưa quét: qrState EXPIRED, tab PAST.
    ('00000000-0000-4000-8000-000000000708', '00000000-0000-4000-8000-000000000607',
     '00000000-0000-4000-8000-000000000658', '00000000-0000-4000-8000-000000000012',
     '00000000-0000-4000-8000-000000000507',
     'VIP', 'A9', 'Nguyễn Văn A', '0901234567', 'user@tickeasy.test',
     encode(sha256('seed-qr-key-708'::bytea), 'base64'), 'VALID', NOW() - INTERVAL '10 days', NULL),
    -- 709: vé của đơn 608 thuộc tài khoản khác: user@tickeasy.test nhận 403 TICKET_ACCESS_DENIED.
    ('00000000-0000-4000-8000-000000000709', '00000000-0000-4000-8000-000000000608',
     '00000000-0000-4000-8000-000000000659', '00000000-0000-4000-8000-000000000012',
     '00000000-0000-4000-8000-000000000501',
     'VIP', 'A3', 'Trần Thị B', '0912345678', 'other@tickeasy.test',
     encode(sha256('seed-qr-key-709'::bytea), 'base64'), 'VALID', NOW() - INTERVAL '3 days', NULL),
    -- 710: vé của đơn 609 mà Booking không có: 403 TICKET_ACCESS_DENIED (không chứng minh được chủ vé).
    ('00000000-0000-4000-8000-000000000710', '00000000-0000-4000-8000-000000000609',
     '00000000-0000-4000-8000-000000000660', '00000000-0000-4000-8000-000000000012',
     '00000000-0000-4000-8000-000000000501',
     'VIP', 'A4', 'Nguyễn Văn A', '0901234567', 'user@tickeasy.test',
     encode(sha256('seed-qr-key-710'::bytea), 'base64'), 'VALID', NOW() - INTERVAL '3 days', NULL);

COMMIT;
