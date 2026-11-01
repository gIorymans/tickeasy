# Kịch bản kiểm thử Catalog — Sprint 1

## 1. Phạm vi và mục đích

- **Sprint / loại test:** Sprint 1 — Unit và Integration, bốn mục Catalog trong [checklist](../../09-apis/sprints.md). Không bao gồm load test, Gateway hay luồng duyệt của sprint 2.
- **Ý nghĩa:** phát hiện tính sai tiền, cấu hình ưu đãi mâu thuẫn, dữ liệu tìm kiếm không đồng bộ và chi tiết sự kiện cũ trong cache.
- **Căn cứ:** [phí, mục 2–3](../../02-business/pricing-fee-business.md), [ưu đãi, mục 1](../../02-business/discount-promotion-business.md), [quản lý sự kiện](../../02-business/event-management-business.md), contract [fee-preview](../../09-apis/requests/catalog/34-get-current-organization-event-fee-preview-request.md), [price tiers](../../09-apis/requests/catalog/23-post-current-organization-event-ticket-type-price-tiers-request.md), [group discounts](../../09-apis/requests/catalog/27-post-current-organization-event-group-discounts-request.md), [GET events](../../09-apis/requests/catalog/35-get-events-request.md), [GET detail](../../09-apis/requests/catalog/37-get-event-request.md).
- Kỳ vọng được xác định trước code test. Phí cổng trong preview là **ước tính theo cấu hình**, không phải phí MoMo thực thu. Preview không tính giảm nhóm/voucher.

## 2. Chuẩn bị

- Unit: JDK 21, Maven, JUnit 5, Mockito; mock loader/repository/writer, dùng mapper và policy thật. Tiền VND nguyên, thời gian UTC cố định. Sau rút gọn theo yêu cầu: 9 ca phí, 12 ca ưu đãi; 34 ca unit khác giữ nguyên, tổng 55 ca Catalog.
- Integration: Spring Boot Test, MockMvc và Testcontainers; MongoDB 7, Elasticsearch 8.17.4, Redis 7 thật, container riêng tự dọn. Chỉ mock ranh giới quyền/Identity; repository, ghi Mongo, đồng bộ, tìm kiếm, serializer Redis và public controller đều thật.
- Tạo/sửa qua service nghiệp vụ; đọc qua HTTP MockMvc vào `GET /api/v1/events` và `GET /api/v1/events/{slug}`. Đây là integration của Catalog, chưa kiểm chứng Gateway hoặc trình duyệt.
- Sự kiện mới là DRAFT, không được tìm thấy công khai. Seed PUBLISHED bằng fixture riêng vì duyệt thuộc sprint 2. Sửa tên/thành phố/danh mục khi còn DRAFT; sau công khai chỉ sửa nội dung được phép như description.
- Đồng bộ Elasticsearch eventual: gọi synchronizer thật và refresh index trong test để có mốc kiểm tra xác định; không chờ bằng sleep và không ghi trực tiếp document tìm kiếm.
- Mỗi ca xóa dữ liệu trong container riêng. Không dùng database, index hay Redis dev chung.

Chạy từ repo root (Java 21 phải có trên PATH hoặc truyền `-JavaHome`):

```powershell
.\docs\04-testing\scripts\run-s1-catalog.ps1 -JavaHome 'C:\Program Files\Eclipse Adoptium\jdk-21.0.12.8-hotspot' -MavenRepository "$PWD\.m2\repository"
```

Dùng `-UnitOnly` hoặc `-IntegrationOnly` khi cần chạy riêng. Script chạy toàn bộ unit Catalog và các module phụ thuộc; integration dùng profile `catalog-sprint1-integration`, không tự skip khi thiếu Docker. Profile dùng Docker API 1.44 như profile `persistence-validation` hiện có để tương thích Docker Desktop mới. Kết quả ở `services/catalog/target/surefire-reports` và `services/catalog/target/failsafe-reports`; mã thoát khác 0 khi một trong hai lượt thất bại.

## 3. Thực hiện và kỳ vọng

### 3.1. Phí — `SprintOneFeePreviewTest`

| Mã | Thực hiện | Kết quả mong đợi |
|---|---|---|
| F01 | Giá 500000, nền tảng 500 bp, cổng 200 bp | Phí 25000 và 10000; ròng 465000; currency VND |
| F02 | Giá vé 0, nền tảng 500 bp, cổng 200 bp | Hai phí và số tiền ròng đều bằng 0 |
| F03 | Giá 5000000000; hai tỷ lệ 500/200 | Phí 250000000/100000000, ròng 4650000000, không tràn int |
| F05 | Giá niêm yết 15 và tier 5; nền tảng 1000 bp, cổng 500 bp | Giá gốc: phí 2/1, ròng 12; tier: phí 1/0, ròng 4; làm tròn half-up riêng từng phí |
| F06 | Phí đã khóa 500 bp; mặc định đổi sang 2000 | Vẫn dùng 500 bp, nguồn và trạng thái khóa đúng |
| F07 | Chưa khóa dù có feeRateBp trên event | Dùng mặc định, không coi phí đã chốt |
| F08 | Thiếu config hoặc thiếu tỷ lệ cổng (2 ca) | `CATALOG_FINANCE_CONFIG_UNAVAILABLE` |
| F10 | Không có ticket classes/tiers | Trả danh sách rỗng, không lỗi |

F01/F02/F03 là ba dữ liệu của cùng test tham số; F06 giữ một nguồn phí khóa EVENT_OVERRIDE. Đã bỏ F04/F09/F11 và các biến thể số/nguồn phí phụ theo phương án rút gọn, không tính các ca đã bỏ là đạt hoặc skipped.

### 3.2. Ưu đãi — `SprintOnePromotionTest`

| Mã | Thực hiện | Kết quả mong đợi |
|---|---|---|
| P01 | Có khoảng [100,200); tạo [50,150) hoặc [150,250) (2 ca) | `CATALOG_PRICE_TIER_TIME_OVERLAP` (409), không gọi writer |
| P02 | PATCH tier thành khoảng giao tier khác, kể cả đổi QUANTITY sang TIME | `CATALOG_PRICE_TIER_TIME_OVERLAP` (409), không ghi |
| P03 | POST và PATCH khoảng [200,300) tiếp giáp [100,200); PATCH chỉ sửa giá của chính tier (3 ca) | Tiếp giáp được phép; bỏ qua chính ID đang sửa |
| P04 | Khoảng [200,100) bị đảo ngược | `CATALOG_PRICE_TIER_TIME_WINDOW_INVALID`, không ghi |
| P05 | Quantity 101 khi tổng vé 100 | `CATALOG_PRICE_TIER_QUANTITY_EXCEEDS_TOTAL`, không ghi |
| P06 | minQuantity 5 khi maxPerOrder 4 | `CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_EXCEEDS_ORDER_LIMIT`, không ghi |
| P07 | Giảm cố định 2000 trên tổng 2000 | `CATALOG_GROUP_DISCOUNT_AMOUNT_EXCEEDS_ORDER_VALUE`, không ghi |
| P12 | Giá Long.MAX_VALUE, minQuantity 2, giảm Long.MAX_VALUE | `fits` trả true do tổng đơn lớn hơn mức giảm; phép nhân không tràn long |
| P10 | Trước/trong/sau thời gian ưu đãi; lượng bán 99/100/101 với quota 100 | Trong thời gian/còn quota dùng giá ưu đãi; hết điều kiện về giá chuẩn |
| P11 | Mua 3/4/5 vé cùng hạng, ngưỡng 4, giảm 10% | 3 chưa giảm; 4 và 5 được giảm; không cộng vé khác hạng để đạt ngưỡng |

P10–P11 cần điểm gọi production để chọn giá/tính giảm, hiện chưa có trong Catalog và Booking. Giữ là ca **chưa tự động hóa do thiếu implementation**, không viết thuật toán trong test rồi tự kiểm tra nó. Người dùng đã chốt khoảng TIME là `[startsAt, endsAt)`: được tiếp giáp, đúng mốc chuyển tiếp chỉ mức sau có hiệu lực. Quy tắc ưu tiên khi TIME và QUANTITY cùng hợp lệ vẫn cần làm rõ khi triển khai chọn giá.

P02 giữ hai ca riêng: PATCH TIME giao khoảng khác và đổi QUANTITY sang TIME gây giao khoảng. Đã bỏ P08/P09, biến thể bao nhau/trùng hoàn toàn, tiếp giáp phía trước và các happy case cấu hình phụ. ID kịch bản giữ ổn định; phần bị bỏ không còn được tuyên bố là tự động kiểm chứng. `EventConfigurationRegressionTest` đã xóa; ca làm tròn chuyển sang F05 và chống tràn số sang P12.

### 3.3. Tìm kiếm — `SprintOneCatalogIT`

| Mã | Thực hiện | Kết quả mong đợi |
|---|---|---|
| I01 | Tạo draft qua service, chạy đồng bộ, GET theo keyword | Mongo có draft; public search không có |
| I02 | PATCH draft đổi tên/city/category; seed published và session, đồng bộ | Tìm thấy bằng từng bộ lọc keyword/city/date/category và phối hợp tất cả; thuộc tính cũ không khớp |
| I03 | Có sự kiện đối chứng khác city/category/ngày, draft và deleted | Mỗi filter chỉ trả ID dự kiến, không lọt dữ liệu đối chứng |
| I04 | Session đúng startsFrom hoặc startsTo; ngoài biên một giây | Hai đầu bao gồm, ngoài biên bị loại |
| I05 | Sửa description của published qua mutation service rồi đồng bộ | Mongo lưu description mới; updatedAt của index khớp Mongo; GET events vẫn tìm thấy theo filter hợp lệ; GET detail trả description mới |

### 3.4. Cache — `SprintOneCatalogIT`

| Mã | Thực hiện | Kết quả mong đợi |
|---|---|---|
| I06 | GET slug lần đầu, đọc key Redis, GET lần hai | Key có TTL dương, deserialize thành DTO đúng; repository chi tiết chỉ được gọi một lần |
| I07 | PATCH description qua mutation service sau khi cache đã có | Key bị xóa; GET tiếp trả description mới và gọi Mongo thêm một lần |
| I08 | Hai phiên bản cùng revision ghi cập nhật | Bản đầu thành công, bản sau conflict; dữ liệu bản đầu còn nguyên |
| I09 | Hai GET đồng thời khi key trống | Cùng nhận dữ liệu đúng; trong một instance chỉ có một lần tải chi tiết Mongo |

- **Đạt khi:** assertions của các ca đã triển khai đều đạt trên dependency thật, không có ca thiếu implementation; chỉ tuyên bố phần đã có bằng chứng. Không xem thiếu Docker là pass hoặc tự bỏ qua.
- **Dọn dữ liệu:** reset collection, index và các key trong container riêng trước mỗi test; Testcontainers dừng/xóa container khi kết thúc.
- Kết quả thực tế ghi ở [s1-catalog.md](../reports/s1-catalog.md).
