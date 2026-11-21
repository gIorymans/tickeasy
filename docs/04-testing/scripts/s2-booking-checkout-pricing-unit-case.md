# Kịch bản kiểm thử: Tính tiền checkout (S2-BK-U3)

- **Sprint / loại test:** Sprint 2, Unit, nhóm Nguyên.
- **Checklist:** [sprints.md](../../09-apis/sprints.md): "Tính tiền checkout: giá ưu đãi, giảm nhóm, voucher, phí, giá trị biên".
- **Ý nghĩa:** Phát hiện sai số tiền khách phải trả: áp nhầm tier, giảm nhóm sai ngưỡng, voucher vượt trần hoặc sai tối thiểu đơn, làm tròn sai, số âm.
- **Căn cứ:** booking-reservation-business.md, pricing-fee-business.md mục 2.1 (người mua không trả phí), ticket-reservation-flow.md.
- **Môi trường:** `services/booking`, JUnit 5, không mock hạ tầng (logic thuần `CheckoutPricing`); `CheckoutServicePricingTest` mock repository/cache.
- **Ca:** P1-P6 (giá ưu đãi: thời gian, số lượng, biên, hạng vé), G1-G5 (giảm nhóm: biên số lượng, làm tròn xuống, chọn mức lớn nhất, trần theo tạm tính), V1-V8 (voucher: phần trăm có trần, cố định, tối thiểu đơn, phạm vi hạng vé, loại trừ ưu đãi, đơn 0 đồng), `CheckoutServicePricingTest` (tổng, phí người mua bằng 0).
- **Đạt khi:** mọi assertion đúng; số tiền không âm, làm tròn xuống đồng, biên đúng bằng ngưỡng được áp.
- **Code test:** `services/booking/src/test/java/com/tickeasy/booking/service/support/CheckoutPricingTest.java`, `.../service/impl/CheckoutServicePricingTest.java`.
- **Báo cáo:** [s2-booking-payment.md](../reports/s2-booking-payment.md).
