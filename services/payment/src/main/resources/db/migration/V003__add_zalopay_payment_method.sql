-- ZaloPay gateway: one method, the buyer picks wallet, ATM card or credit card on the ZaloPay page.
INSERT INTO payment_methods (code, provider, display_name, display_order, is_active)
VALUES ('ZALOPAY', 'ZALOPAY', 'ZaloPay', 2, TRUE)
ON CONFLICT (code) DO NOTHING;
