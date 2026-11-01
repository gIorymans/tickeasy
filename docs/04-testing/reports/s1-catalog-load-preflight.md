# Chuẩn bị load test Catalog — Sprint 1

**Ngày kiểm tra: 31/10/2026, khoảng 23:45–23:50, giờ Việt Nam.** Phạm vi: kiểm kê môi trường, cài k6 và kiểm tra ba API ở tải thấp. Chưa chạy load test, chưa đánh giá đạt NFR01.

Mục tiêu đã được người thực hiện chốt: **p95 < 200 ms ở 1.000 RPS cho từng API**, chạy tuần tự `GET /api/v1/events`, `/api/v1/events/suggestions`, `/api/v1/events/{slug}`. Căn cứ: [Sprint 1](../../09-apis/sprints.md).

## Môi trường đã ghi nhận

| Thành phần | Bằng chứng / cấu hình |
|---|---|
| Máy local | Theo ảnh người dùng cung cấp: 4 nhân/8 luồng, base clock 2,30 GHz; khoảng 16 GB RAM, tốc độ RAM 2.667 MHz; tại thời điểm chụp dùng 7,0 GB, available 8,6 GB. Chưa xác định model CPU. |
| Ứng dụng local | Gateway :8080, Identity :8081, Catalog :8082 đều trả HTTP 200 và health `UP`. |
| Java thực chạy | Prometheus của cả ba service báo Eclipse Adoptium OpenJDK 21.0.12+8-LTS. |
| Heap | Cả ba service báo `jvm_memory_max_bytes{area="heap",id="G1 Old Gen"}` = 4.208.984.064 byte (khoảng 3,92 GiB). Đây là giá trị max được metric báo, không phải RAM đang sử dụng; chưa lấy được JVM flags thực tế. |
| Kết nối | Cấu hình local trỏ MongoDB, Redis, Elasticsearch và OTLP tới `tickeasy-dev`; ứng dụng truy cập hạ tầng qua Tailscale. SSH tới EC2 thành công. |
| EC2 thực tế | Linux báo 2 CPU khả dụng, RAM tổng 7.816 MiB, available 3.623 MiB ở lần chụp đầu, không có swap. Tài liệu hạ tầng quy định t3.large; chưa kiểm tra instance type bằng AWS API. |
| MongoDB | Container dùng khoảng 226 MiB / giới hạn 1,5 GiB. |
| Elasticsearch | Container dùng khoảng 1,489 GiB / giới hạn 2 GiB. |
| Redis | Container dùng khoảng 9,6–9,8 MiB / giới hạn 768 MiB. |
| SigNoz/ClickHouse | Hai mẫu `docker stats --no-stream` báo khoảng 174,91% và 123,09% CPU, RAM 1,276–1,387 GiB / giới hạn 3 GiB. CPU Docker tính theo tổng các nhân; máy có 2 CPU nên mức này chiếm phần lớn năng lực CPU. Load average lần đầu khoảng 3,93 / 3,87 / 4,01. Đây là ảnh chụp tức thời, chưa xác định nguyên nhân hoặc tải nền dài hạn. |

Đường đi: k6 local → Gateway local → Catalog local → hạ tầng EC2. Máy phát tải và ứng dụng sẽ dùng chung tài nguyên local nếu giữ mô hình này. Kết quả sau này phải ghi đúng giới hạn môi trường này.

## k6 đã cài

- Nguồn: [Grafana k6 v2.3.0 chính thức](https://github.com/grafana/k6/releases/tag/v2.3.0).
- Bản portable Windows amd64, đặt trong `.tools/k6/k6-v2.3.0-windows-amd64/k6.exe`; không đổi PATH hệ thống.
- SHA256 ZIP đã khớp digest công bố trong metadata GitHub: `112276d495e5741c968e2bc09ea6196099c1275bd6db9ee0875d173c7148ce43`.
- Lệnh version trả `k6.exe v2.3.0 (commit/e088784614, go1.26.8, windows/amd64)`.
- `.tools/` đã được repo bỏ qua trong Git. Binary, metadata và bằng chứng tạm nằm ở đó, không phải artifact được version control.

Từ thư mục gốc repo:

```powershell
& .\.tools\k6\k6-v2.3.0-windows-amd64\k6.exe version
```

## Kiểm tra API và cache

Tất cả request đều đi qua Gateway, không gửi JWT hoặc header giả danh người dùng.

| Kiểm tra | Kết quả |
|---|---|
| `GET events?size=5` | HTTP 200, success=true, tổng 4 sự kiện fixture sắp diễn ra. |
| `GET events?city=HCM&size=5` | HTTP 200, tổng 2 sự kiện; cả hai có city=HCM, ID kết thúc bằng 101 và 103. |
| `GET events/suggestions?q=trinh%20co` | HTTP 200; có slug `public-dem-nhac-trinh-cong-son`. |
| `GET events/public-dem-nhac-trinh-cong-son` | HTTP 200; slug trả về khớp slug yêu cầu. |
| Cache danh sách | Metric ghi nhận `event_list/hit`; đọc lại cache danh sách hoạt động với truy vấn đã kiểm tra. |
| Cache chi tiết | Chưa ghi nhận hit trong các lượt kiểm tra; xuất hiện `error`, `bypass` và `load`. Không được coi cache chi tiết đã hoạt động đúng chỉ vì HTTP 200. |

Trong một cửa sổ kiểm tra gồm 7 request tuần tự, metric chi tiết thay đổi: error 1 → 2, bypass 1 → 6, load 2 → 5; hit chưa xuất hiện. Bộ đếm là số thao tác cache, **không phải số HTTP request** vì service có thể kiểm tra cache nhiều lần. Chưa có stack trace để kết luận chính xác nguyên nhân; báo cáo integration trước đó đã ghi lỗi deserialize, nhưng không dùng điều đó làm bằng chứng khẳng định nguyên nhân của lỗi runtime hiện tại.

Đã chạy k6 kiểm tra chức năng: 1 VU, 1 iteration, đúng 3 HTTP request (list/filter, suggestions, detail). Kết quả **3/3 checks đạt, 0/3 HTTP request lỗi**, exit code 0. Các percentile từ 3 request không có ý nghĩa đánh giá NFR01 và không được dùng làm số liệu load test.

Bằng chứng tạm local: `.tools/load-preflight/http-checks.json`, `catalog-before.prom`, `catalog-after.prom`, `8080.prom`, `8081.prom`, `k6-summary.json` và `check.js`. Script kiểm tra tạm dùng fixture hiện tại, chưa phải bộ load test tham số hóa cho staging.

## Khả năng giám sát và việc cần xử lý tiếp

- Prometheus endpoint của cả ba ứng dụng truy cập được; Catalog có metric cache và JVM. Chưa xác nhận các metric này đã được ingest vào SigNoz.
- SigNoz UI trên EC2 trả HTTP 200; GET tới OTLP `/v1/traces` trả 405, cho thấy HTTP route phản hồi nhưng không chứng minh ingest trace thành công.
- Repo mặc định bật DEBUG cho `com.tickeasy`, sampling trace 100%. Chưa xác nhận runtime đã override hay chưa; không thay đổi cấu hình hoặc restart service trong đợt này.
- Cần kiểm tra lỗi cache chi tiết trước phép đo chính; nếu đo khi lỗi còn tồn tại, phải ghi rõ baseline có lỗi cache.
- Cần theo dõi CPU ClickHouse và tải nền EC2 trước khi tăng tải. Chưa giảm sampling, thay đổi SigNoz hoặc sửa hạ tầng.
- Bộ fixture hiện chỉ có 4 kết quả công khai sắp diễn ra, đủ kiểm tra kết nối/chức năng; chưa đủ để kết luận hiệu năng với dữ liệu đa dạng.
- Chưa seed, xóa dữ liệu, flush Redis, sửa ứng dụng, deploy hoặc chạy tải 1.000 RPS.

## Xử lý sau kiểm tra — đêm 31/10 đến 01/11/2026

Các số liệu phía trên là baseline trước sửa. Đã xử lý hai vấn đề theo yêu cầu người thực hiện:

**Cache chi tiết:** tái hiện lỗi bằng serializer thật: `Unexpected token (START_OBJECT), expected START_ARRAY ... type information for class java.lang.Object`. Serializer chung dùng `NON_FINAL` không ghi root type cho Java record cuối cùng, nhưng đọc lại dưới dạng Object lại cần type metadata. Đã dùng writer khai báo root `Object.class`, giữ nguyên chính sách typing cho các trường; đổi namespace detail từ `v1` sang `v2` để bỏ qua entry cũ không tương thích. Entry cũ tự hết TTL, không flush Redis. Ca regression kiểm tra round-trip detail có Instant/record lồng nhau, page chứa detail và chuỗi thường.

Đã build và restart **riêng Catalog** bằng JAR tại `services/catalog/target/catalog-service-0.0.1-SNAPSHOT.jar` (thay phiên `spring-boot:run` trước đó), log tại `.tools/load-preflight/catalog-runtime.log` và `catalog-runtime-error.log`. Identity/Gateway tiếp tục chạy. Khi cần chạy lại theo workflow cũ, dừng phiên JAR Catalog hiện tại và build/install dependency mới trước khi dùng `run.ps1 catalog`; không chạy thêm một Catalog trên cùng cổng.

Sau restart, 5 lần GET detail liên tiếp tăng `hit` lên 5, giữ `load=1`, chưa có `error`/`bypass`. Không thấy cảnh báo `Redis cache unavailable` / `Could not read JSON` trong log runtime mới. Hai lần GET list tiếp tục HTTP 200 với 4 kết quả. k6 kiểm tra ba API vẫn **3/3 checks đạt, 0 lỗi HTTP**. Đây là kiểm tra chức năng tải thấp, không phải số liệu NFR01.

**ClickHouse:** log và `system.merges` xác nhận vòng lặp merge `system.metric_log` vượt trần bộ nhớ 2,70 GiB. Đã mount override ngừng ghi ba log nội bộ tần suất cao, recreate riêng container ClickHouse; các bảng `signoz_*` được giữ nguyên. Đã thử giảm kích thước block/merge, nhưng bảng metric cũ vẫn lặp lỗi; sau đó detach vĩnh viễn hai bảng diagnostic `system.metric_log` và `system.metric_log_0`, giữ file và metadata trên đĩa. Chi tiết vận hành/hoàn tác: [dev-logging.md](../../../infra/signoz/clickhouse/dev-logging.md).

Sau detach, ba mẫu cách nhau khoảng 6 giây ghi CPU **7,35% / 6,68% / 6,78%**, RAM khoảng **561–565 MiB**. Không thấy `MEMORY_LIMIT_EXCEEDED` trong cửa sổ log 20 giây cuối; container healthy, SigNoz HTTP 200 và truy vấn kiểm tra không còn merge đang chạy. Đây là bằng chứng ngắn hạn sau khắc phục, cần tiếp tục giám sát khi load test. Việc ingest trace/metric ứng dụng vào SigNoz vẫn cần kiểm tra ở bước chuẩn bị giám sát; không suy ra ingest thành công chỉ từ UI healthy.

**Kiểm chứng tự động:** 56 unit test Catalog đạt, 0 failure/error/skip; build package đạt; Checkstyle common-redis và Catalog có 0 vi phạm; Spotless các file Redis đã sửa đạt. Integration Testcontainers đã thử nhưng **không chạy được do Docker Desktop không có daemon hoạt động**; không tính là đạt hoặc bỏ qua. Xác minh cache với Redis dev thật qua Gateway đã đạt như mô tả trên, nhưng không thay thế toàn bộ suite integration.

Bằng chứng local: `.tools/load-preflight/serializer-before.log`, `serializer-after.log`, `cache-verification.log`, `cache-package.log`, `cache-checkstyle.log`, `cache-spotless.log`, `k6-after-fix.json`, `catalog-fixed.prom`. Không thay đổi ngưỡng NFR01 và chưa chạy tải cao.

## Chuẩn bị dữ liệu, bộ test và giám sát — 01/11/2026

Đã thực hiện công việc 5–7. Kịch bản và lệnh sử dụng: [s1-catalog-load-case.md](../scripts/s1-catalog-load-case.md).

### Dữ liệu thực tế

- Seed `s1-catalog-load-v1`, ngày cố định `2026-11-01`, trên database dev `catalog` hiện tại. Dữ liệu được tách bằng namespace/marker, **không phải database riêng**; giữ nguyên mọi fixture có sẵn.
- 1.000 event, 2.000 session, bốn category: **900 public/upcoming, 50 draft, 50 published chỉ có suất quá khứ**.
- 64 tổ hợp list theo category/city/page/sort, 44 keyword/prefix suggestions, 900 slug detail. Description/ticket/session có kích thước khác nhau.
- Chạy seed lại cùng cấu hình đã thành công, vẫn đúng tổng public 900. Search sync chạy thật; tất cả tổ hợp filter và suggestions kiểm tra readiness thành công; detail hai đầu danh sách đúng ID. Draft `loadtests1-event-00020` trả 404.
- Chỉ kiểm tra index sẵn có, không tạo thêm: `event_slug_unique`, `event_status_sync`, `event_sessions_active_schedule` đều có trên MongoDB dev.
- Manifest local: `.tools/catalog-load/data.json`; dataset vẫn giữ trên dev để dùng cho bước tiếp theo. Cleanup theo marker được cung cấp nhưng chưa chạy xóa bộ dữ liệu này.

### Bộ test đã kiểm chứng

`run-s1-catalog-load.ps1` chạy k6 arrival rate từng API độc lập, mặc định Smoke. Có warmup riêng, tham số URL/RPS/duration/VU/manifest, lựa chọn uniform/hot, lưu metadata/summary/CSV/HTML và tùy chọn raw JSON gzip. Không gộp kết quả ba endpoint hoặc warmup vào percentile.

Lượt xác minh `20261031T171332Z-bdb349` (mã dùng UTC, thuộc ngày **01/11 giờ Việt Nam**): mỗi API 2 RPS ×20 giây, **41 request/API** do một request ở biên lịch phát tải. Tổng **123/123 response khớp contract**, 0 HTTP lỗi, 0 dropped iterations; cả ba tiến trình monitor hoàn tất không ghi nhận lỗi. Đây là Smoke, không áp ngưỡng latency 200 ms và không đánh giá NFR01. p95 list ở lượt này khoảng 387 ms; số liệu ít và cache/query mix chỉ phục vụ xác minh công cụ, không dùng làm kết luận năng lực.

Đã kiểm tra đường thất bại bằng bản sao manifest cố ý tăng expectedTotal, không sửa database: lượt `20261031T171632Z-ce3149` có 3 request HTTP 200 nhưng **validResponseRate=0**, k6 exit 99, runner exit 1. Như vậy response sai nội dung không bị tính thành thành công hiệu năng. Lượt thử đầu tiên đã phát hiện và sửa việc đọc manifest UTF-8 có BOM và điều kiện đếm request tại biên thời gian; không sửa ngưỡng p95/lỗi để làm kết quả đạt.

Lượt xác minh cuối `20261031T171714Z-9b8d79`: 1 RPS ×20 giây/API, phân bố hot và warmup riêng 2 giây/API. **21/21 response/API đúng**, dropped=0, cả ba exit 0 và monitoringComplete=true. Đã kiểm tra thêm thứ tự giá list và tên gợi ý khớp tiền tố keyword. Có đủ summary/HTML và raw gzip cho cả warmup và measurement; script/manifest được sao chép vào thư mục lần chạy rồi thực thi từ bản sao. Kết quả này vẫn chỉ là kiểm tra công cụ ở tải thấp.

PowerShell parser kiểm tra cả ba script không lỗi; Node kiểm tra syntax script mongosh đạt. Bằng chứng ở `.tools/catalog-load/results/`, các thư mục riêng không ghi đè. Artifact tạm được Git bỏ qua; muốn nộp báo cáo cần đóng gói thư mục kết quả được chọn kèm nguồn script và mô tả môi trường.

### Giám sát đã xác nhận lưu dữ liệu

- Collector PowerShell độc lập scrape Prometheus Gateway/Catalog khoảng 10 giây/lần, lưu snapshot gốc và NDJSON; thu CPU/RAM Windows và process Java/k6, RAM/CPU/container EC2 qua SSH.
- Bridge chuyển metric sang OTLP, dùng resource `service.name`, `deployment.environment`, `loadtest.run_id`, scope `tickeasy.loadtest.prometheus-snapshot`.
- Đã truy vấn trực tiếp `signoz_metrics.time_series_v4`, lọc `loadtest.run_id` của lượt trên: có CPU, heap, GC, HTTP cho **cả hai service**, cache cho Catalog. `system_cpu_count` là Gauge; cache/HTTP count/GC count là **Cumulative Sum**, đúng loại metric. Không chỉ dựa vào HTTP 200 từ receiver.
- Chưa tạo dashboard thường trực hoặc cấu hình thêm tracing agent. Metric bridge chỉ chạy trong thời gian runner; chưa xác nhận span truy vấn Mongo/Redis/Elasticsearch. Hướng dẫn các biểu đồ/filter có trong kịch bản. Các metric này đủ quan sát CPU/heap/GC/cache/HTTP; phân tích truy vấn sâu cần thêm trace/log ở bước đo và điều tra nút thắt.
- Chưa thay đổi logging/sampling hay restart service trong đợt công việc 5–7. Giữ cấu hình hiện tại để baseline có thể giải thích; nếu đổi trước đo chính phải ghi rõ và giữ thống nhất giữa các lần so sánh.

**Cập nhật sau chuẩn bị:** công việc 8–10 đã thực hiện ngày 01/11/2026; xem [báo cáo load test và bằng chứng](s1-catalog-load.md). Chưa chứng minh đạt NFR01 1.000 RPS/API; giữ nguyên các số liệu chuẩn bị ở trên như lịch sử kiểm chứng công cụ.
