# Báo cáo kiểm thử: API yêu cầu hoàn tiền từ ban tổ chức - Sprint 3

> Kết quả kiểm tra 8 API hoàn tiền của Catalog (refund impact, gửi yêu cầu, danh sách và chi tiết phía BTC, hàng đợi, chi tiết, duyệt và từ chối phía admin) chạy thật qua API Gateway, đối chiếu dữ liệu MongoDB, PostgreSQL và outbox Kafka.

---

## 1. Thông tin chung

| Mục | Giá trị |
|---|---|
| Ngày tạo báo cáo | 2026-11-22 |
| Ngày chạy test | 2026-11-22 |
| Sprint | Sprint 3 |
| Người thực hiện | Claude Code (coding agent) |
| Phạm vi | Catalog Service: 8 API trong [sprints.md](../../09-apis/sprints.md) mục Catalog Sprint 3; RPC `GetSessionRefundImpact` mới của Booking |
| Phiên bản | Branch `feat/catalog-organizer-refund-requests`, nền commit `89ab647`, thay đổi chưa commit |
| Môi trường | Local Windows 11, JDK 21.0.12; Docker hạ tầng local (MongoDB replica set, PostgreSQL, Kafka, Redis); chạy thật Identity, Catalog, Booking, Analytics, API Gateway |

---

## 2. Phương thức và công cụ

| Loại test | Phương thức | Công cụ | Đối tượng |
|---|---|---|---|
| Unit (hồi quy) | Chạy lại toàn bộ unit test có sẵn sau thay đổi | JUnit 5, Mockito, Maven Surefire | Catalog, Booking |
| API thủ công tự động hóa | Gọi HTTP qua Gateway bằng token thật, kiểm mã HTTP, `code`, nội dung `data`, rồi đọc MongoDB/PostgreSQL để xác nhận trạng thái | Python `urllib` ([run-api-tests.py](../scripts/s3-catalog-refund-requests/run-api-tests.py)), `mongosh`, `psql` | 8 API, gRPC Catalog → Booking, Catalog → Analytics, outbox relay |
| Đồng thời | Gửi song song bằng thread pool | Python `ThreadPoolExecutor` | Khóa suất, quyết định của admin |
| Lỗi phụ thuộc | Tắt Analytics hoặc Booking rồi gọi API | `taskkill` | Xử lý 503, rollback |

Dữ liệu kiểm thử là fixture riêng ([kịch bản](../scripts/s3-catalog-refund-requests/README.md)): sự kiện `f501` có 3 suất (`f511` 2 đơn đã thanh toán, trong đó một đơn đã được hoàn 700.000đ do người mua hủy, cộng một đơn chưa thanh toán; `f512` 1 đơn; `f513` đã diễn, 1 đơn), `f502` có quyết toán đã giải ngân một phần, `f503` có quyết toán `CALCULATED`, `f504` bản nháp. Tỷ lệ phí cổng thanh toán và phí hoàn đều 200 bp.

---

## 3. Kết quả

| Loại test | Tổng ca | Đạt | Lỗi | Bỏ qua | Coverage | Thời gian chạy |
|---|---|---|---|---|---|---|
| Unit (Catalog 132, Booking 36) | 168 | 162 | 0 | 6 | Không đo | ~1 phút |
| API, lần chạy 1 | 51 | 49 | 2 | 0 | | ~40 giây |
| API, lần chạy 2 (sau khi sửa) | 52 | 52 | 0 | 0 | | ~45 giây |
| Lỗi phụ thuộc | 3 | 3 | 0 | 0 | | |

6 ca bỏ qua của Booking là test Redis/Testcontainers có sẵn, không liên quan thay đổi này.

**3.1. Kết quả theo API (lần chạy 2)**

| API | Số ca | Đạt | Thời gian phản hồi (ms, min–max) | Nội dung đã kiểm |
|---|---|---|---|---|
| `GET .../refund-impact` | 11 | 11 | 18–123 | Số liệu từng suất và tổng, loại đơn chưa thanh toán, trừ phần người mua đã được hoàn, phí cổng ước tính, thứ tự theo giờ diễn, trạng thái quyết toán, thiếu cấu hình phí, phân quyền |
| `POST .../refund-requests` | 12 | 12 | 24–207 | Validation, sự kiện không đủ điều kiện, quyết toán đã giải ngân, khóa suất, tạm dừng bán, hold Analytics, outbox |
| `GET .../refund-requests` | 4 | 4 | 23–65 | Phân trang, mới nhất trước, lọc trạng thái, tổ chức khác |
| `GET .../refund-requests/{id}` | 4 | 4 | 14–57 | Chi tiết, yêu cầu của sự kiện khác, sai định dạng |
| `GET admin/refund-requests` | 3 | 3 | 20–52 | Mặc định chỉ chờ duyệt, cũ nhất trước, lọc `orgId`, chặn BTC |
| `GET admin/refund-requests/{id}` | 3 | 3 | 17–45 | Chi tiết, không tồn tại, sai định dạng |
| `POST .../approve` | 6 | 6 | 20–142 | `APPROVED`, hủy suất, hủy sự kiện, outbox, duyệt lặp lại |
| `POST .../rejections` | 5 | 5 | 16–93 | `REJECTED`, gỡ khóa suất, vẫn tạm dừng bán, outbox, lý do bắt buộc |
| Đồng thời và outbox | 4 | 4 | 46–298 | Xem 3.3 |

Thời gian là một request đơn lẻ trên máy local, không phải số liệu tải.

**3.2. Đối chiếu số liệu `refund-impact`**

| Chỉ số (sự kiện `f501`) | Kỳ vọng | Thực tế |
|---|---|---|
| Suất `f511`: đơn / vé / đã thu | 2 / 3 / 1.500.000 | 2 / 3 / 1.500.000 |
| Suất `f511`: đã hoàn / cần hoàn | 700.000 / 800.000 | 700.000 / 800.000 |
| Suất `f511`: phí thanh toán / phí hoàn / công nợ | 30.000 / 16.000 / 46.000 | 30.000 / 16.000 / 46.000 |
| Tổng: suất / đơn / vé | 3 / 4 / 5 | 3 / 4 / 5 |
| Tổng: cần hoàn / phí nền tảng được miễn / công nợ BTC | 1.300.000 / 100.000 / 66.000 | 1.300.000 / 100.000 / 66.000 |
| Đơn `PENDING_PAYMENT` 700.000đ | Không tính | Không tính |

**3.3. Giao dịch, khóa và outbox**

| Mã ca | Kiểm chứng | Kết quả |
|---|---|---|
| C09 | Gửi yêu cầu hủy suất `f511`: `PENDING_APPROVAL`, `event_sessions.isSalePaused = true`, bản ghi `refund_request_sessions` của suất, outbox `REFUND_REQUEST_SUBMITTED` trên topic `refund-request-events` | Đạt |
| C10 | Yêu cầu cả sự kiện giao với yêu cầu đang chờ: 409, suất `f512` không bị tạm dừng, chỉ còn 1 khóa | Đạt, rollback đúng |
| C11 | Suất `f513` đã diễn có trong phạm vi nhưng không bị tạm dừng | Đạt |
| C12 | Quyết toán `CALCULATED`: Analytics tạo hold `ACTIVE`, quyết toán chuyển `ON_HOLD` | Đạt |
| C08 | Quyết toán đã giải ngân một phần: 409, không lưu yêu cầu | Đạt |
| P03 | Duyệt: suất `f511` thành `CANCELLED`, khóa giữ đến khi hoàn tất, payload `ORGANIZER_REFUND_APPROVED` có `sessionIds`, `reasonType`, `announcementText`, `feeConfigVersion`, `currency` | Đạt |
| P06 | Duyệt `EVENT_CANCELLED`: sự kiện và suất thành `CANCELLED` | Đạt |
| R04 | Từ chối: khóa suất bị gỡ, suất vẫn tạm dừng bán và giữ `SCHEDULED`, outbox `ORGANIZER_REFUND_REJECTED` có lý do | Đạt |
| K01 | 8 yêu cầu song song cùng chứa suất `f512` | 1 × 201, 7 × 409 `SCOPE_CONFLICT` |
| K02 | Duyệt và từ chối cùng một yêu cầu cùng lúc | 1 × 200, 1 × 409, đúng 1 outbox |
| K03 | Hai admin cùng từ chối một yêu cầu, 10 vòng | 10/10 vòng: 1 × 200, 1 × 409, đúng 1 outbox |
| O01 | Relay outbox đẩy toàn bộ 28 bản ghi lên Kafka | 28/28 `PUBLISHED` |

**3.4. Lỗi phụ thuộc**

| Mã ca | Tình huống | Kỳ vọng | Thực tế |
|---|---|---|---|
| X01 | Analytics dừng, BTC gửi yêu cầu | 503 `CATALOG_ANALYTICS_UNAVAILABLE`, không lưu yêu cầu, không giữ khóa suất | Đạt (503, 0 yêu cầu, 0 khóa) |
| X02 | Analytics dừng, gọi `refund-impact` | 200, `settlement = null` | Đạt |
| X03 | Booking dừng, gọi `refund-impact` | 503 `CATALOG_BOOKING_UNAVAILABLE` | Đạt |

**3.5. Ca lỗi**

| Mã ca | Mô tả | Nguyên nhân | Xử lý |
|---|---|---|---|
| K02 (lần 1) | Admin duyệt và từ chối cùng lúc: bên thua nhận 500 `ERR_INTERNAL` thay vì 409 | MongoDB hủy transaction thứ hai với `WriteConflict` (mã 112) khi hai transaction cùng sửa một yêu cầu; lỗi chưa được chuyển thành lỗi nghiệp vụ | Đã sửa: `transition()` trong [RefundRequestServiceImpl.java](../../../services/catalog/src/main/java/com/tickeasy/catalog/service/impl/RefundRequestServiceImpl.java) chuyển `WriteConflict` thành 409 `CATALOG_REFUND_REQUEST_STATUS_INVALID`. Chạy lại K02 và K03 (10 vòng) đều đạt |
| L03 (lần 1) | `size=101` trả `ERR_PAGE_SIZE`, test kỳ vọng `INVALID_PAGE_SIZE` | Kỳ vọng sai: `INVALID_PAGE_SIZE` là tên enum, mã trả về là `ERR_PAGE_SIZE` | Đã sửa kỳ vọng và file request 49 |

---

## 4. Kết luận

- **Kết quả: đạt.** Cả 8 API hoạt động đúng nghiệp vụ trên service thật: 52/52 ca API và 3/3 ca lỗi phụ thuộc đạt sau khi sửa một lỗi đồng thời. 168 unit test có sẵn và checkstyle vẫn sạch.
- **Chưa kiểm được:**
  - Bù trừ hold khi transaction Catalog lỗi *sau khi* Analytics đã tạo hold: khó tái hiện bằng request thật; mới có kiểm chứng gián tiếp ở X01 (lỗi trước khi tạo hold thì rollback sạch).
  - Phía nhận event: Booking, Ticketing chưa consume `ORGANIZER_REFUND_APPROVED`, nên saga hoàn tiền chưa chạy được. Hold của C12 vẫn `ACTIVE` sau khi duyệt, đúng thiết kế hiện tại.
  - Release hold khi từ chối: bổ sung sau (2026-11-28), Analytics consume `ORGANIZER_REFUND_REJECTED`. Kiểm thủ công trên Analytics chạy local, Kafka và PostgreSQL dev, consumer group riêng: `APPROVED` bị bỏ qua, hold giữ `ACTIVE`; `REJECTED` đưa hold `...0531` sang `RELEASED` và settlement `...0502` từ `ON_HOLD` về `CALCULATED`; gửi lại cùng `event_id` không ghi thêm inbox. Fixture đã được gỡ khỏi `tickeasy-dev` sau khi kiểm.
  - Tạm dừng bán theo suất mới ghi ở Catalog (`isSalePaused` trên `event_sessions`); Booking chưa đọc cờ này nên vẫn có thể giữ chỗ ở suất đã tạm dừng.
- **Ghi chú môi trường:** lần đầu tôi lỡ nạp fixture và migration V011 lên máy `tickeasy-dev` (trong khi service dùng Docker local theo `.env`); đã xóa sạch ở đó ngay, không có service nào chạy trên dữ liệu đó. Fixture đầu thiếu `categoryId` làm job đồng bộ Elasticsearch báo `NullPointerException` (`EventSearchSynchronizer` gọi `Map.get(null)`); đã bổ sung trong fixture, lần 2 không còn lỗi. Job này sẽ gặp lại lỗi tương tự với bất kỳ sự kiện thật nào thiếu `categoryId`.
- **Tài liệu đính kèm:** [kịch bản và fixture](../scripts/s3-catalog-refund-requests/README.md), [kết quả lần 2 (JSON)](../scripts/s3-catalog-refund-requests/results-2026-11-22.json), file request REST Client 47–50 trong `docs/09-apis/requests/catalog/`.
