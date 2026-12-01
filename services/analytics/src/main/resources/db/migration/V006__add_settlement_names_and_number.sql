ALTER TABLE settlements ADD COLUMN event_name_vi VARCHAR(500);

ALTER TABLE settlements ADD COLUMN event_name_en VARCHAR(500);

ALTER TABLE settlements ADD COLUMN organizer_name VARCHAR(255);

CREATE SEQUENCE settlement_number_seq START WITH 1 INCREMENT BY 1;

ALTER TABLE settlements ADD COLUMN settlement_number VARCHAR(32);

UPDATE settlements
SET settlement_number = 'STL-'
    || to_char(COALESCE(calculated_at, created_at, NOW()) AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYYMM')
    || '-' || lpad(nextval('settlement_number_seq')::text, 4, '0');

ALTER TABLE settlements ALTER COLUMN settlement_number SET NOT NULL;

ALTER TABLE settlements
    ADD CONSTRAINT uq_settlements_settlement_number UNIQUE (settlement_number);
