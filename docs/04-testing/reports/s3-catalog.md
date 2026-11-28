# Báo cáo kiểm thử: Catalog và Analytics BTC - Sprint 3

> Kết quả chạy lại toàn bộ 22 API Sprint 3 phần Đạt (danh mục và sự kiện nổi bật phía admin, yêu cầu hoàn tiền của BTC, quyết toán và công nợ của BTC) trên service thật qua API Gateway, đối chiếu MongoDB, PostgreSQL và luồng Kafka.

---

## 1. Thông tin chung

| Mục | Giá trị |
|---|---|
| Ngày tạo báo cáo | 2026-11-28 |
| Ngày chạy test | 2026-11-28 |
| Sprint | Sprint 3 |
| Người thực hiện | Claude Code (coding agent) |
| Phạm vi | Catalog: 8 API danh mục và sự kiện nổi bật, 8 API hoàn tiền; Analytics: 6 API quyết toán và công nợ của BTC; consumer `ORGANIZER_REFUND_REJECTED` của Analytics |
| Phiên bản | Branch `feat/catalog-organizer-refund-requests`, nền commit `948f5bb`, kèm consumer Analytics chưa commit |
| Môi trường | Local Windows 11, JDK 21.0.12, Python 3.14; Docker hạ tầng local (`infra/compose`: PostgreSQL 17, MongoDB replica set, Redis, Kafka, Elasticsearch, MinIO); chạy thật API Gateway, Identity, Catalog, Booking, Analytics |

---

## 2. Phương thức và công cụ

| Loại test | Phương thức | Công cụ | Đối tượng |
|---|---|---|---|
| Unit (hồi quy) | Chạy lại unit test có sẵn | JUnit 5, Mockito, Maven Surefire | Catalog, Analytics |
| API thủ công tự động hóa | Gọi HTTP qua Gateway bằng token thật, kiểm mã HTTP, `code`, nội dung `data`, rồi đọc database để xác nhận trạng thái | Python `urllib` ([run-api-tests.py](../scripts/s3-catalog/run-api-tests.py)), `mongosh`, `psql` | 22 API, gRPC Catalog → Booking và Catalog → Analytics, outbox relay, Kafka consumer Analytics |
| Đồng thời | Gửi song song bằng thread pool | Python `ThreadPoolExecutor` | Khóa suất, quyết định của admin |

Kịch bản và fixture: [scripts/s3-catalog](../scripts/s3-catalog/README.md). Tỷ lệ phí cổng thanh toán và phí hoàn trong `FINANCE_DEFAULTS` local đều 200 bp.

---

## 3. Kết quả unit, API

| Loại test | Tổng ca | Đạt | Lỗi | Bỏ qua | Coverage | Thời gian chạy |
|---|---|---|---|---|---|---|
| Unit Catalog | 132 | 132 | 0 | 0 | Không đo | ~16 giây |
| Unit Analytics | 0 | 0 | 0 | 0 | | Chỉ có integration test, mặc định bị bỏ qua |
| API, lần chạy 1 | 207 | 192 | 15 | 0 | | 74 giây |
| API, lần chạy 2 | 207 | 202 | 5 | 0 | | 80 giây |
| API, lần chạy 3 và 4 (sau khi sửa script) | 207 | 207 | 0 | 0 | | 68 và 67 giây |

Cả 20 ca lỗi ở lần 1 và 2 đều do script kiểm thử, không phải lỗi của API (xem 3.4). 207 ca gồm 189 lời gọi HTTP và 18 bước đối chiếu trạng thái database.

**3.1. Kết quả theo API (lần chạy 4)**

| API | Số ca | Đạt | Thời gian phản hồi (ms, min–max) | Nội dung đã kiểm |
|---|---|---|---|---|
| `GET admin/categories` | 5 | 5 | 4–34 | Đủ danh mục kể cả đang tắt, theo `displayOrder`, `eventCount` bỏ sự kiện xóa mềm, phân quyền |
| `POST admin/categories` | 18 | 18 | 10–50 | Slug tự sinh (bỏ dấu, `đ`, ký tự đặc biệt, cắt 64 ký tự), slug chỉ định, trùng slug, giới hạn tên 100 ký tự, trường lạ, sai kiểu, `Location`, phân quyền |
| `PATCH admin/categories/{id}` | 20 | 20 | 10–61 | Bật/tắt idempotent, đổi tên giữ slug, đổi slug và trang công khai thấy ngay, patch rỗng hoặc toàn `null`, validation, 404, sai id |
| `PUT admin/categories/order` | 13 | 13 | 4–56 | Đánh số 1..n, GET lại cùng thứ tự, idempotent, thiếu hoặc thừa id, trùng id không phân biệt hoa thường, rỗng, `null`, sai kiểu |
| `GET admin/featured-events` | 4 | 4 | 12–45 | Thứ tự, tên tổ chức từ Identity, `salePaused`, `nextSessionStartsAt`, giữ sự kiện `CANCELLED`/`COMPLETED`, phân quyền |
| `POST admin/featured-events` | 16 | 16 | 10–71 | Ghim `PUBLISHED`, `isFeatured` bật mà `revision` không đổi, ghim trùng, tổ chức không có trong Identity, sự kiện chưa `PUBLISHED`, xóa mềm, không tồn tại, validation |
| `DELETE admin/featured-events/{eventId}` | 11 | 11 | 12–39 | Gỡ, `isFeatured` tắt, mục khác giữ `displayOrder`, gỡ lặp lại, gỡ sự kiện đã hủy, chưa ghim, xóa mềm, sai id |
| `PUT admin/featured-events/order` | 13 | 13 | 5–61 | Như sắp thứ tự danh mục |
| `GET .../refund-impact` | 12 | 12 | 4–226 | Số liệu từng suất và tổng (3.2), thứ tự theo giờ diễn, trạng thái quyết toán, suất đang bị yêu cầu khác giữ, thiếu cấu hình phí, phân quyền |
| `POST .../refund-requests` | 19 | 19 | 4–107 | Khóa suất, tạm dừng bán, outbox, hold Analytics, xung đột phạm vi, validation lý do và phạm vi, quyết toán đã giải ngân, sự kiện nháp, tổ chức khác, gửi lại sau khi bị từ chối, đồng thời |
| `GET .../refund-requests` và `/{id}` | 9 | 9 | 10–45 | Mới nhất trước, lọc trạng thái, giới hạn trang, chi tiết, yêu cầu của sự kiện khác, sai id, chặn tổ chức khác và người chưa được phân công |
| `GET/POST admin/refund-requests` (danh sách, chi tiết, `approve`, `rejections`) | 18 | 18 | 9–66 | Hàng đợi cũ nhất trước, lọc, duyệt, duyệt lặp, từ chối, lý do bắt buộc, release hold qua Kafka, đồng thời |
| `GET organizations/current/settlements` | 10 | 10 | 15–60 | Chỉ tổ chức hiện tại, lọc trạng thái không phân biệt hoa thường, lọc sự kiện, phân trang và sắp xếp, tham số sai, chặn `EVENT_MANAGER` |
| `GET .../settlements/{id}` | 7 | 7 | 12–61 | Số tiền đã chi và còn lại, payout không lộ số tài khoản, hold đang hoạt động, công nợ, settlement tổ chức khác trả 404 |
| `GET .../settlements/{id}/statement` | 5 | 5 | 11–69 | Thứ tự dòng cố định, khoản trừ mang số âm, tổng, bản kê có công nợ |
| `GET organizations/current/debts` | 7 | 7 | 12–62 | `unpaidTotalAmount` không phụ thuộc bộ lọc, lọc và sắp xếp, tham số sai, phân quyền |
| `GET .../debts/{id}` | 5 | 5 | 27–53 | Lịch sử thanh toán bị từ chối, công nợ đã trả, tổ chức khác, sai id |
| `POST .../debts/{id}/payments` | 15 | 15 | 19–114 | Gửi chứng từ lên MinIO, đang chờ xác minh, đã trả, sai số tiền, mã giao dịch đã dùng, thiếu file, file không phải PNG/JPEG/PDF, validation, JSON thay multipart, không tạo dòng khi lỗi |

Thời gian là một request đơn lẻ trên máy local, không phải số liệu tải.

**3.2. Đối chiếu số liệu `refund-impact` (sự kiện `f501`, ca I01)**

| Chỉ số | Kỳ vọng | Thực tế |
|---|---|---|
| Thứ tự suất | `f513` (đã diễn), `f511`, `f512` | Khớp |
| `f511`: đơn / vé / đã thu | 2 / 5 / 2.500.000 | Khớp |
| `f511`: đã hoàn cho người mua / cần hoàn | 700.000 / 1.800.000 | Khớp |
| `f511`: phí nền tảng được miễn / phí thanh toán / phí hoàn / công nợ BTC | 125.000 / 50.000 / 36.000 / 86.000 | Khớp |
| Tổng: suất / đơn / vé / đã thu | 3 / 4 / 7 / 3.900.000 | Khớp |
| Tổng: cần hoàn / phí nền tảng được miễn / công nợ BTC | 3.200.000 / 195.000 / 142.000 | Khớp |
| Đơn `PENDING_PAYMENT` 500.000 của `f511` | Không tính | Không tính |

**3.3. Trạng thái, Kafka và đồng thời**

| Mã ca | Kiểm chứng | Kết quả |
|---|---|---|
| R01b | Gửi yêu cầu hủy suất `f511`: `isSalePaused = true`, có bản ghi `refund_request_sessions`, outbox `REFUND_REQUEST_SUBMITTED` trên `refund-request-events` | Đạt |
| R02b | Yêu cầu cả sự kiện giao phạm vi: 409, suất `f512` không bị tạm dừng | Đạt |
| R10b | Quyết toán `CALCULATED`: Analytics tạo hold `ACTIVE`, settlement `ON_HOLD` | Đạt |
| A05b | Duyệt: suất `CANCELLED`, khóa suất còn giữ, đúng 1 outbox `ORGANIZER_REFUND_APPROVED` đủ 10 trường payload | Đạt |
| A09b | Từ chối: gỡ khóa suất, suất vẫn tạm dừng bán, outbox `ORGANIZER_REFUND_REJECTED` | Đạt |
| A12b | Từ chối yêu cầu đang giữ quyết toán `fa02`: outbox relay đẩy event, Analytics consume và release hold, settlement về `CALCULATED` | Đạt |
| K01 | Duyệt và từ chối cùng một yêu cầu cùng lúc, 5 vòng | 5/5 vòng: 1 × 200, 1 × 409 `CATALOG_REFUND_REQUEST_STATUS_INVALID` |
| K02 | Hai yêu cầu đồng thời chứa cùng suất `f513` | 1 × 201, 1 × 409 `CATALOG_REFUND_REQUEST_SCOPE_CONFLICT`, chỉ 1 yêu cầu được lưu |

**3.4. Ca lỗi**

| Mã ca | Mô tả | Nguyên nhân | Xử lý |
|---|---|---|---|
| 12 ca `...b` và A05 (lần 1) | Bước đọc MongoDB báo `JSONDecodeError` | Script truyền lệnh vào `mongosh` qua stdin nên output lẫn dấu nhắc lệnh | Đã sửa script: dùng `--eval` |
| S11 (lần 1) | Kiểm "payout không lộ số tài khoản" báo sai | Điều kiện tìm chuỗi `enc` trong tên trường khớp nhầm `currency` | Đã sửa điều kiện thành `encrypted`/`accountNo` |
| K02 (lần 1, 2) | Kỳ vọng `code` của ca 201 là rỗng | API trả `code = SUCCESS` cho mọi phản hồi thành công | Đã sửa kỳ vọng |
| L01, L02, A02, A13 (lần 2) | Danh sách có thêm yêu cầu cũ | Fixture chạy qua stdin bị `mongosh` thực thi từng dòng, lệnh xóa yêu cầu của lần 1 không chạy | Đã sửa script: chạy fixture bằng `--eval`; lần 3 dọn sạch dữ liệu cũ |

---

## 4. Kết luận

- **Kết quả: đạt.** Cả 22 API hoạt động đúng nghiệp vụ trên service thật: 207/207 ca ở hai lần chạy liên tiếp. Unit test Catalog 132/132 vẫn đạt. Không phát hiện lỗi API.
- **Consumer mới của Analytics** release hold đúng khi admin từ chối yêu cầu hoàn tiền (A12b), qua đường thật Catalog outbox → Kafka → Analytics.
- **Chưa kiểm được:**
  - Ca lỗi phụ thuộc (Identity, Booking hoặc Analytics dừng) không chạy lại lần này; lần trước đã đạt, xem [s3-catalog-refund-requests.md](s3-catalog-refund-requests.md) mục 3.4.
  - Saga sau khi duyệt: Booking và Ticketing chưa consume `ORGANIZER_REFUND_APPROVED`, nên chưa có refund batch, chưa release hold khi hoàn tất.
  - Mục kiểm thử khác của sprint chưa làm: unit test `refund-impact` (chưa có test nào), integration test saga với Booking, hai load test.
- **Ghi chú:**
  - `docs/09-apis/requests/identity/seed-test-data.sql`, được các file request dẫn tới, chưa có trong repo. Lần này dùng tài khoản test đang có trong database `identity` local.
  - Thư mục `scripts/s3-catalog-refund-requests` của lần trước chỉ có README, script và fixture chưa được commit. Bộ script trong `scripts/s3-catalog` thay thế và bao trùm phần đó.
  - `EVENT_MANAGER` chưa được phân công sự kiện nhận 403 khi xem yêu cầu hoàn tiền của sự kiện đó (L08), đúng quy tắc truy cập theo phân công.
- **Tài liệu đính kèm:** [kịch bản và fixture](../scripts/s3-catalog/README.md), [kết quả lần 4 (JSON)](../scripts/s3-catalog/results-2026-11-28.json).
