# Kịch bản kiểm thử: API Sprint 3 phần Catalog và Analytics BTC

> Kiểm tra thủ công có tự động hóa cho 22 API Sprint 3 của Đạt qua API Gateway, kèm đối chiếu MongoDB và PostgreSQL. Báo cáo kết quả: [s3-catalog.md](../../reports/s3-catalog.md).

---

## 1. Phạm vi và mục đích

- **Sprint / loại test:** Sprint 3, kiểm tra API thủ công có tự động hóa (không phải integration test JUnit).
- **Checklist:** [Sprint 3, Đạt: Catalog, Analytics BTC](../../../09-apis/sprints.md), mục 2 "Triển khai API" (22 API): danh mục và sự kiện nổi bật phía admin, yêu cầu hoàn tiền của BTC, quyết toán và công nợ của BTC.
- **Ý nghĩa:** chạy lại toàn bộ ca trong file request REST Client 39-50 (Catalog) và 01-06 (Analytics) trên service thật, kèm các ca trạng thái, đồng thời và luồng release hold qua Kafka.
- **Căn cứ:** [event-management-business.md](../../../02-business/event-management-business.md), [organizer-refund-request-flow.md](../../../03-architecture/organizer-refund-request-flow.md), [organizer-settlement-flow.md](../../../03-architecture/organizer-settlement-flow.md), [pricing-fee-business.md](../../../02-business/pricing-fee-business.md); mã lỗi và dữ liệu mong đợi lấy từ `docs/09-apis/requests/catalog/39-50` và `docs/09-apis/requests/analytics/01-06`.

---

## 2. Chuẩn bị

- **Môi trường:** Docker hạ tầng local (`infra/compose`, `.env` trỏ `localhost`); chạy thật API Gateway, Identity, Catalog, Booking, Analytics. Không chạy trên máy dùng chung.
- **Tài khoản:** `admin@`, `rep@` (Quản lý tổ chức A), `event-manager@` (tổ chức A, chưa được phân công sự kiện fixture), `other-org-owner@` (tổ chức B), `other-user@` (người mua), mật khẩu `P@ssw0rd`. Script nạp seed Identity nếu có file `docs/09-apis/requests/identity/seed-test-data.sql`, không có thì dùng tài khoản đang có trong database `identity`.
- **Dữ liệu:** script tự nạp lại trước mỗi nhóm ca:
  - [admin-catalog-content.js](../../../../services/catalog/src/main/resources/db/fixtures/admin-catalog-content.js) cho danh mục và sự kiện nổi bật (id `...02xx`, danh mục `fixture-admin-*`);
  - [seed-test-data.sql](../../../09-apis/requests/analytics/seed-test-data.sql) của Analytics cho quyết toán và công nợ (id `...05xx`, `...06xx`, `...07xx`);
  - [fixture-catalog.js](fixture-catalog.js), [fixture-booking.sql](fixture-booking.sql), [fixture-analytics.sql](fixture-analytics.sql) cho hoàn tiền (id `...f5xx` Catalog, `...f6xx`/`f7xx`/`f9xx` Booking, `...faxx` Analytics).
- **Tác động phụ:** ca I11 tạm đổi khóa `FINANCE_DEFAULTS` rồi đổi lại ngay; các ca sắp thứ tự đánh số lại toàn bộ danh mục và sự kiện nổi bật, script ghi lại thứ tự ban đầu và khôi phục khi kết thúc.

---

## 3. Thực hiện và kỳ vọng

Từ thư mục gốc, sau khi các service đã khởi động:

```bash
python -I -X utf8 docs/04-testing/scripts/s3-catalog/run-api-tests.py docs/04-testing/scripts/s3-catalog/results.json
```

| Nhóm | Mã ca | Thực hiện | Kết quả mong đợi |
|---|---|---|---|
| Quyết toán, công nợ | S01-S47 | Ca của file request Analytics 01-06 trên seed Analytics | Đúng mã HTTP, mã lỗi, tập settlement/công nợ, số tiền, bản kê; chứng từ lưu MinIO, lỗi không tạo dòng thanh toán |
| Danh mục | C01-C53 | Ca của file request 39-42 | Đúng slug sinh ra, giới hạn độ dài, thứ tự 1..n, phân quyền |
| Sự kiện nổi bật | F01-F40 | Ca của file request 43-46 | Đúng trạng thái được ghim, `isFeatured`, tên tổ chức từ Identity, thứ tự |
| `refund-impact` | I01-I12 | Ước tính cho sự kiện `f501` (3 suất, 5 đơn) và `f502`, `f503` | Số liệu từng suất và tổng khớp bảng trong báo cáo, bỏ đơn chưa thanh toán, trừ phần đã hoàn |
| Gửi yêu cầu | R01-R13, A14 | Gửi yêu cầu theo suất, theo sự kiện, các ca từ chối | Khóa suất, tạm dừng bán, hold Analytics, outbox, không lưu khi lỗi |
| Xem yêu cầu | L01-L09 | Danh sách, lọc, chi tiết phía BTC | Mới nhất trước, lọc trạng thái, chặn tổ chức khác và người chưa được phân công |
| Duyệt, từ chối | A01-A13 | Hàng đợi, chi tiết, duyệt, từ chối | Suất `CANCELLED`, outbox đủ trường, gỡ khóa khi từ chối; Analytics release hold khi nhận `ORGANIZER_REFUND_REJECTED` |
| Đồng thời | K01, K02 | Duyệt và từ chối cùng lúc (5 vòng); hai yêu cầu cùng suất cùng lúc | Một bên thành công, bên còn lại 409 |

- **Đạt khi:** mọi ca đạt; script trả mã thoát 0.
- **Dọn dữ liệu:** script tự gỡ fixture Catalog, Booking, Analytics và fixture danh mục/sự kiện nổi bật ở cuối lượt chạy, kể cả khi có ca lỗi. Dọn tay: `FIXTURE_CLEANUP=true` khi chạy `fixture-catalog.js`, rồi [cleanup-booking.sql](cleanup-booking.sql), [cleanup-analytics.sql](cleanup-analytics.sql).
