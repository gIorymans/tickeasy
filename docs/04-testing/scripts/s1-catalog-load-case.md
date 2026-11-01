# Kịch bản load test Catalog — Sprint 1

## 1. Phạm vi và mục đích

- **Sprint / loại:** Sprint 1 — Load, theo [checklist](../../09-apis/sprints.md): `GET events`, `events/suggestions`, `events/{slug}` với dữ liệu seed, mục tiêu NFR01: p95 < 200ms ở 1000 RPS.
- Người thực hiện đã chốt **1.000 RPS cho từng API**, chạy tuần tự. Không cộng traffic của ba API để tuyên bố đạt.
- Căn cứ: [NFR01](../../01-requirement/software-requirement.md), contract [list](../../09-apis/requests/catalog/35-get-events-request.md), [suggestions](../../09-apis/requests/catalog/36-get-event-suggestions-request.md), [detail](../../09-apis/requests/catalog/37-get-event-request.md).
- Mục đích: đo giới hạn cấu hình dev, tương quan latency/lỗi với cache, CPU, heap/GC và tải hạ tầng; tái sử dụng kịch bản trên staging. Không đánh giá luồng giữ/mua vé hoặc SSE.

## 2. Chuẩn bị

Ứng dụng Gateway, Catalog, Identity chạy local; MongoDB, Redis, Elasticsearch, SigNoz trên EC2. Dependency thật, không mock. k6 và ứng dụng dùng chung máy Windows 4 nhân/8 luồng, khoảng 16 GB RAM. Ghi rõ đường đi local–Tailscale–EC2 trong báo cáo, không khái quát kết quả thành production.

### Dữ liệu

`seed-s1-catalog-load.js` tạo namespace cố định `loadtests1-*`, ID cố định, marker `loadTestFixture=s1-catalog-load-v1`. Seed dùng MongoDB `catalog` hiện tại, **không phải database tách riêng**: dữ liệu test có thể xuất hiện trong danh sách công khai dev cho tới khi cleanup. Bộ test lọc danh sách theo danh mục riêng để không phụ thuộc dữ liệu của nhóm. Trao đổi với nhóm khi chọn cửa sổ đo chính.

Mặc định 1.000 event, 2.000 session, bốn danh mục riêng và bốn thành phố; 900 event PUBLISHED sắp diễn ra, 50 DRAFT và 50 PUBLISHED chỉ có suất đã qua. Mỗi event có 1–3 ticket type/session, giá và kích thước description khác nhau. Không tạo tài khoản/tổ chức thật và không tải ảnh từ URL mẫu. PUBLISHED là fixture cho phạm vi Sprint 1, chưa kiểm chứng luồng duyệt Sprint 2.

- Ngày seed UTC được chốt bằng `-SeedDate`, lịch diễn tương đối +7..+68 ngày. Nếu dữ liệu đã cũ, cleanup rồi seed lại trước khi đo. Không trộn kết quả hai bộ seed khác nhau.
- Chạy lại cùng count/date ghi đè đúng fixture, không tạo thêm bản sao. Đổi count/date yêu cầu cleanup trước. Collision ID/slug ngoài marker làm seed dừng.
- 64 truy vấn list có city/category, hai cách sort giá, hai trang size=20. Manifest chứa tổng kết quả kỳ vọng.
- 44 truy vấn suggestions với bộ mặc định, gồm từ khóa chung và tiền tố số tên sự kiện; 900 slug detail.
- Manifest được tải về `.tools/catalog-load/data.json`. Các query hợp lệ đều có kết quả, không dùng response rỗng làm workload chính.
- Elasticsearch dùng synchronizer thật; script chờ tổng public đúng manifest rồi kiểm tra filter, suggestions và detail. Không trực tiếp ghi search index, không flush Redis. Readiness làm nóng một phần cache, được ghi trong metadata.

Từ repo root (cần SSH đang truy cập được EC2; script dùng credential sẵn có trong container Mongo, không in secret):

```powershell
.\docs\04-testing\scripts\prepare-s1-catalog-load.ps1 -Count 1000 -SeedDate 2026-11-01
```

Có thể dùng `-Count 10000` sau cleanup để đo quy mô khác. `-SshTarget`, `-Container`, `-DataFile`, `-BaseUrl`, `-SyncTimeoutSeconds` là tham số. Nếu dùng môi trường khác, tạo dữ liệu cùng schema và manifest bằng script trên đúng hạ tầng; runner k6 không cần truy cập database hay secret. Script seed chỉ chấp nhận database tên `catalog` để tránh ghi nhầm.

### Bộ tạo tải

`s1-catalog-load.js` dùng `constant-arrival-rate`, **một iteration = một request**, không retry/redirect/sleep. Một endpoint cho mỗi tiến trình k6. Tải đều theo RPS; không mô phỏng số người dùng hoặc think time.

- `uniform` mặc định phân bố theo chuỗi số cố định, độc lập việc phân lịch VU.
- `hot`: khoảng 80% lựa chọn vào 20% phần tử đầu, 20% vào phần còn lại; đây là giả định thí nghiệm, chưa có analytics thực tế.
- Cache giữ nguyên cấu hình thật/TTL, không tự xóa trước test. Warmup là lượt k6 riêng, không trộn latency vào measurement. Không gọi warmup là trạng thái mọi key đều cache hit.
- `Smoke` kiểm tra correctness/tải phát, không áp ngưỡng 200 ms. `Measure` bổ sung p95 < 200 ms cho toàn bộ response và response đúng.
- Cả hai mode yêu cầu 100% response khớp nội dung fixture, HTTP error <0,1%, dropped iterations =0. Ngưỡng correctness/lỗi bổ sung này chặt hơn NFR01 và được công bố trước đo.
- Tổng request bắt đầu nằm trong `[RPS × số giây, RPS × số giây + 1]`: k6 có thể phát thêm một request đúng tại biên kết thúc. Không cho phép thiếu tải. Đếm và báo RPS thực tế, không dùng giá trị cấu hình làm số liệu thực đo.
- Response được parse/kiểm tra trong generator: list đúng tổng/page/size/city/category/status; detail đúng ID và slug; suggestions không rỗng, tối đa 10, thuộc namespace test. CPU parse JSON là chi phí generator cần theo dõi.

Runner `run-s1-catalog-load.ps1` mặc định an toàn: **Smoke, 10 RPS, 30 giây/API**. `-Endpoint all` chạy ba API tuần tự. Mỗi lần chạy tạo thư mục UTC+suffix riêng, lưu commit, trạng thái dirty, hash manifest, k6 version, URL và cấu hình. K6 chạy từ bản sao script/manifest trong thư mục kết quả.

```powershell
# Kiểm tra bộ script; không dùng kết quả này để tuyên bố đạt NFR01.
.\docs\04-testing\scripts\run-s1-catalog-load.ps1 -Endpoint all -Mode Smoke -Rate 10 -DurationSeconds 30

# Các lệnh dưới chỉ thực hiện trong cửa sổ đo đã thống nhất và sau khi xem tài nguyên.
# Khảo sát: gọi riêng từng mức 100, 250, 500, 750, 1000, xem kết quả trước khi tăng tiếp.
.\docs\04-testing\scripts\run-s1-catalog-load.ps1 -Endpoint list -Mode Measure -Rate 100 -DurationSeconds 120 -WarmupSeconds 120

# Xác nhận từng API, lặp nguyên lệnh ít nhất ba lần độc lập khi môi trường đáp ứng.
.\docs\04-testing\scripts\run-s1-catalog-load.ps1 -Endpoint all -Mode Measure -Rate 1000 -DurationSeconds 600 -WarmupSeconds 120
```

Không tự động tăng tải sau lỗi HTTP/nội dung, thiếu tải hoặc giám sát không đầy đủ. Với riêng latency vượt SLO nhưng chưa bão hòa, có thể tiếp tục khảo sát nếu đã ghi rõ ngưỡng dừng bảo vệ môi trường trong kế hoạch/báo cáo; ngưỡng đó không thay p95 <200 ms để đánh giá đạt. Runner giữ kết quả threshold fail và trả exit code khác 0; với `all`, vẫn thu kết quả từng API độc lập ở cùng mức cấu hình. Dừng thủ công nếu tài nguyên bão hòa/timeout kéo dài. Không kết luận 1.000 RPS nếu lượt chạy không phát đủ tải hoặc bị dừng giữa chừng.

`-PreAllocatedVUs`, `-MaxVUs` điều chỉnh giới hạn generator. Mặc định preallocate max(20, ceil(RPS×0,5)), max VU max(40, RPS×2). Theo dõi RAM trước khi tăng. `dropped_iterations` có thể do generator hoặc server chậm; không mặc định quy lỗi cho server.

### Giám sát

`watch-s1-catalog-load.ps1` chạy trong tiến trình PowerShell nền riêng, lấy mẫu khoảng 10 giây:

| Đầu ra trong `monitor/` | Nội dung |
|---|---|
| `N-api-gateway.prom`, `N-catalog-service.prom` | Snapshot Prometheus gốc |
| `application-metrics.ndjson` | CPU process/system, heap theo pool, GC, thread, HTTP timer count/sum/max và cache counter |
| `local-host.ndjson` | RAM vật lý tổng/available; Windows CPU idle/kernel/user tích lũy |
| `local-processes.ndjson` | PID, CPU giây tích lũy, working set/private bytes của Java và k6 |
| `ec2-samples.ndjson` | CPU Linux tích lũy, RAM và docker stats từng container qua SSH |
| `otlp-deliveries.ndjson` | Các lần OTLP được receiver chấp nhận |
| `monitor-errors.ndjson` | Lỗi scrape, SSH, OTLP hoặc metric host; có file này thì đánh giá mức thiếu bằng chứng |
| `monitor-complete.json` | Monitor kết thúc có kiểm soát |

Counter Prometheus được chuyển sang OTLP cumulative Sum với startTime lấy từ process thật; gauge giữ nguyên. Metric được gửi tới `/v1/metrics` với resource `service.name`, `deployment.environment`, `loadtest.run_id`; scope `tickeasy.loadtest.prometheus-snapshot`. Đây là bridge **chỉ hoạt động khi runner/monitor chạy**, không phải monitoring agent triển khai thường trực. Không chạy thêm một bridge cho cùng run ID/service.

Trong SigNoz Metrics Explorer, lọc theo `loadtest.run_id` ghi trong `environment.json` kèm hậu tố `-list`, `-suggestions` hoặc `-detail`. Các biểu đồ cần xem:

- `process_cpu_usage` / `system_cpu_usage`: gauge 0..1, nhân 100 ra phần trăm.
- `jvm_memory_used_bytes`, lọc `area=heap`, cộng các pool; so với max heap thích hợp, bỏ giá trị max=-1.
- `jvm_gc_pause_seconds_sum` và `_count`: lấy rate/delta của cumulative counter để xem thời gian GC và số lần GC.
- `catalog_read_cache_total`: tách `cache` và `result`, lấy delta/rate trong đúng cửa sổ measurement. Tính hit/(hit+miss) chỉ là tỷ lệ thao tác cache, **không phải tỷ lệ request**; công bố riêng error/bypass/load.
- `http_server_requests_seconds_count` và `_sum`: rate để xem server traffic/độ trễ trung bình. **p95 chính lấy từ k6**; không suy ra percentile từ sum/count/max.

OTLP HTTP 200 chưa đủ chứng minh lưu thành công: xác nhận tên metric/resource trong Metrics Explorer hoặc bảng metadata/time series SigNoz. Việc ingest các metric trên không chứng minh distributed tracing đã hoạt động; bridge không tạo span truy vấn Mongo/Redis/Elasticsearch. Log dev và sampling hiện tại phải được ghi trong môi trường khi đo; chưa tự đổi cấu hình/restart các service ở bước chuẩn bị này.

Tính CPU host Windows giữa hai mẫu: `100 × (1 − Δidle/(Δkernel+Δuser))`; kernel đã bao gồm idle. CPU từng process: `100 × ΔcpuSeconds/ΔwallSeconds`, có thể >100% khi dùng nhiều nhân; chia số logical processor nếu muốn tỷ lệ toàn máy. CPU `/proc/stat` dùng delta tổng/idle tương ứng. Lưu timestamp UTC của cả local và EC2 để nhận biết lệch đồng hồ.

Trên staging, đổi đồng thời `-BaseUrl`, `-GatewayMetricsUrl`, `-CatalogMetricsUrl`, `-OtlpEndpoint`, `-SshTarget`, `-EnvironmentName` và manifest. Đừng scrape ứng dụng local rồi gắn nhãn staging. Nếu hạ tầng không dùng SSH hoặc OTLP, truyền chuỗi rỗng cho tham số tương ứng, vẫn lưu số liệu local; `-NoMonitoring` chỉ dùng chẩn đoán script, không coi là bộ bằng chứng đầy đủ.

## 3. Thực hiện và kỳ vọng

| Bước | Thực hiện | Kết quả mong đợi |
|---|---|---|
| 1 | Seed, chờ sync | Đúng số fixture, không collision, không thay đổi dữ liệu không có marker |
| 2 | Smoke từng API | Nội dung đúng, không HTTP error, không dropped iteration, đủ tải phát |
| 3 | Xem artifacts/metric | Có HTML, summary, monitor kết thúc; kiểm tra ingest thực tế |
| 4 | Khảo sát tăng tải | Tìm mức bắt đầu vi phạm; xác định generator/server/network, không che lỗi |
| 5 | Giữ 1.000 RPS riêng từng API | Đánh giá p95 <200 ms trong cửa sổ giữ tải 5–10 phút, không gộp warmup |
| 6 | Lặp và so sánh | Công bố từng lần, không chọn riêng lần tốt, không lấy trung bình p95 thành p95 chung |

Đầu ra ở `.tools/catalog-load/results/<run-id>/`: `environment.json`, `data.json`, bản sao script, `results.json/csv`, thư mục riêng mỗi API. Measurement có `summary.json`, `console.log`, **HTML tự chứa có biểu đồ 5 giây** khi thời lượng >15 giây. `-RawMetrics` bổ sung `metrics.json.gz` từng sample, có thể lớn ở tải cao. Tổng request/RPS trong summary k6 có thời gian drain; `scheduledWindowRps` tính số request bắt đầu chia cửa sổ phát tải, không nhầm hai mẫu số. Request lỗi vẫn nằm trong latency tổng.

`nfr01ThresholdsMet` chỉ nói threshold của một lượt Measure 1.000 RPS đạt, **không tự kết luận khả năng production**, không thay cho kiểm tra môi trường ổn định, thời lượng đủ, monitoring đầy đủ và các lần lặp. `monitoringComplete` kiểm tra artifact/lỗi collector, không tự chứng minh lưu ở SigNoz. Ghi kết quả thật vào [báo cáo chuẩn bị](../reports/s1-catalog-load-preflight.md) và báo cáo load khi thực hiện phép đo chính; chưa đánh dấu hoàn tất checklist NFR01.

Tổng hợp artifact sau khi chạy (Python 3.11+, chỉ dùng thư viện chuẩn):

```powershell
python .\docs\04-testing\scripts\summarize-s1-catalog-load.py --runs .tools/catalog-load/campaign/runs --output .tools/catalog-load/campaign/analysis
```

Script giữ từng lượt riêng trong CSV/JSON, thêm max latency, tóm tắt tài nguyên trong cửa sổ measurement và các lần lỗi trước measurement. Khi có raw gzip, `windows-30s.csv` tính percentile từng cửa sổ theo thời điểm response kết thúc; cửa sổ cuối có thể ngắn/ít request, phải xem cột số mẫu. Không gộp/average percentile; peak CPU chỉ là giá trị cao nhất **đã lấy mẫu**, không phải cực đại liên tục. Counter delta chỉ bao phủ khoảng giữa các mẫu trong cửa sổ, không giả định là tổng chính xác của mọi request trong lượt.

Dọn fixture khi kết thúc cửa sổ sử dụng:

```powershell
.\docs\04-testing\scripts\prepare-s1-catalog-load.ps1 -Action cleanup
```

Cleanup chỉ xóa document có marker trong bốn collection liên quan. Elasticsearch được reconciler xóa sau lượt đồng bộ; Redis giữ dữ liệu cũ đến TTL (list 30 giây, detail 5 phút). Không gọi cleanup giữa phép đo; không flush cache/database/index dùng chung.
