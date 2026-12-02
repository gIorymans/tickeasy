# Báo cáo kiểm thử tải production (giai đoạn 7)

> Kết quả đo tải trên production GCP ở profile `peak`, gồm ba đợt: 30/11/2026; sáng 02/12/2026 sau khi sửa lỗi dirty write và nghẽn node; chiều 02/12/2026 (lần 3, đợt chốt) sau khi sửa các vấn đề của buổi sáng. Đợt chạy thử ngày 29/11 ghi ở [p7-load-2026-11-29-dry-run.md](p7-load-2026-11-29-dry-run.md). Runbook: [scripts/p7-load/README.md](../scripts/p7-load/README.md).

---

## 1. Thông tin chung

| Mục | Đợt 30/11 | Đợt 02/12 sáng | Đợt 02/12 chiều (lần 3) |
|---|---|---|---|
| Ngày chạy | 30/11/2026, 23:05 – 00:30 (giờ VN) | 02/12/2026, 09:47 – 10:45 (giờ VN) | 02/12/2026, 16:15 – 18:10 (giờ VN) |
| Release | `3161507` | `38d8ac7` (có bản sửa ADR-0006 và pool `core`) | `04280ff` (PR #130: các bản sửa ở mục 7) |
| Node chạy ứng dụng | 2 node `base` (e2-standard-2, on-demand) + node `burst` (Spot) | 2 node `core` (e2-standard-4, on-demand) + 2–4 node `burst` (e2-standard-4, Spot) | Như sáng 02/12; suốt đợt có 3 node `burst` |
| Bản sao | Mỗi service 1 Deployment, HPA trên cả Deployment | Mỗi service 1 bản chính trên `core`; gateway, catalog, booking có thêm `-spot` (HPA 2–4); payment `-spot` 1–3; identity `-spot` 1 | Gateway, catalog: 1 + 4 `-spot` cố định; booking: 1 + 2–6 `-spot`; payment, identity như sáng |
| Cloud SQL | **4 vCPU, 16 GB** (`db-custom-4-16384`) | **2 vCPU, 4 GB** (`db-custom-2-4096`); xem mục 7.1 | **4 vCPU, 16 GB**, `max_connections` 400 |
| Pool DB của Booking | 16 kết nối mỗi pod | 16 kết nối mỗi pod | 16 kết nối mỗi pod |
| Máy sinh tải | VM `tickeasy-k6` (e2-highcpu-4), cùng VPC, đi qua Cloud NAT, LB, Traefik | Như đợt 30/11 | Như đợt 30/11; k6 chạy tách rời trên VM |
| Cấu hình tạm | [values-loadtest.yaml](../scripts/p7-load/values-loadtest.yaml): tắt rate limit, JWT 4 giờ | Như đợt 30/11 | Như đợt 30/11 |
| Lấy mẫu trace | 10% (độ trễ trên SigNoz lấy từ metrics, không bị lấy mẫu) | 10% | 10% |

Dữ liệu seed: 1.000 sự kiện công khai (40 sự kiện bán được, mỗi suất 10.000 vé), 1 suất 50 vé cho TT04, 1 suất có phòng chờ cho TT02, 5.000 tài khoản, mã giảm giá `LOADTEST10`.

---

## 2. Phạm vi và tiêu chí đạt

| Mã | Kịch bản | NFR | Chỉ tiêu |
|---|---|---|---|
| TT01 | Xem sự kiện: `list`, `suggestions`, `detail`, đo riêng từng API | NFR01 | p95 < 200 ms |
| TT02 | Vào phòng chờ rồi đọc vị trí | NFR02 | p95 < 500 ms |
| TT03 | Mua vé: giữ chỗ → người nhận → áp mã → tạo đơn | NFR02 | p95 < 500 ms mỗi bước |
| TT04 | 1.000 người cùng giữ 1 vé của suất có 50 vé, rồi đối soát | NFR03 | Không bán vượt |

Một lượt đạt khi: p95 dưới chỉ tiêu, lỗi dưới 0,1%, `dropped_iterations` = 0. Một mức tải đạt khi **cả 3 lần chạy ở 1.000 RPS** đều đạt.

Ngoài phạm vi: TT05 (check-in, bỏ từ 30/11), CAPTCHA (chưa hiện thực), thanh toán (cổng ngoài hệ thống).

---

## 3. Đợt 30/11: kết quả và nguyên nhân

### 3.1. Kết quả

p95 tính bằng ms. ✗ là không đạt.

| Kịch bản | 100 | 250 | 500 | 750 | 1.000 (r1 / r2 / r3) | Kết luận |
|---|---|---|---|---|---|---|
| TT01 list | 28 | 23 | 291 ✗ | 135 | 293 / 352 / 1.143 ✗ | Không đạt ở 1.000 |
| TT01 suggestions | 16 | 13 | 42 | 101 | 224 / 281 / 255 ✗ | Không đạt ở 1.000 |
| TT01 detail | 10 | 10 | 18 | 120 | 399 / 462 / 290 ✗ | Không đạt ở 1.000 |
| TT02 join | 16 | 17 | 41 | 97 | 650 ✗ / 214 / 178 | Không đạt lần 1 ở 1.000 |
| TT02 position | 13 | 14 | 32 | 75 | 492 / 181 / 141 | Đạt |
| TT03 reserve | 40 | 28 | 686 ✗ | 1.925 ✗ | 2.359 / 2.173 / 2.251 ✗ | Chỉ đạt tới 250 |
| TT03 order | 143 | 67 | 1.495 ✗ | 2.654 ✗ | 3.019 / 2.944 / 2.949 ✗ | Chỉ đạt tới 250 |
| TT04 | 3/3 lần: đúng 50 người giữ được vé, 950 người nhận "hết vé", `oversold=false` | | | | | **Đạt** |

Cả đợt có 0% lỗi HTTP và 0 lần pod khởi động lại. Ở các mức không đạt, k6 có `dropped_iterations` > 0. Riêng TT03 ở 1.000 bị rớt khoảng 13.100 lượt mỗi lần chạy.

### 3.2. Nguyên nhân

**TT01 và TT02 ở 1.000: nghẽn ở 2 node `base`, không phải ở service.**
- Gateway có p95 9–25 ms, Catalog khoảng 2 ms. Trong khi đó k6 đo được 290–1.140 ms.
- 2 node `base` (e2-standard-2) lên 82–93% CPU. Trên đó chạy Traefik, 2/3 pod api-gateway và web.
- Các node `burst` lúc đó gần như rảnh.

![CPU node đợt 30/11: 2 node base chạm 0,8–0,9](assets/p7/p7-1130-gcp-node-cpu.png)

**TT03: Booking ghi lại dòng `catalog_events` ở mọi đơn hàng (dirty write).**
- Query Insights: câu `update catalog_events set approved_at=…` chạy **96.635 lần, trung bình 159 ms**, đứng đầu tổng thời gian. Trong khi đó `insert into orders` chỉ mất 0,1 ms.
- Database load: **Lock Wait 37,8** so với CPU 0,3. DB không bận tính toán mà bận chờ khóa dòng: mọi đơn của cùng một sự kiện tranh nhau một dòng.
- Hệ quả: pool DB của Booking cạn. `hikaricp.connections.pending` lên khoảng 186, `active` chạm 16/16.
- Nguyên nhân gốc ([ADR-0006](../../06-adr/0006-booking-jsonb-dirty-write.md)): `RefundPolicySnapshot` (cột jsonb) không có `equals`. Hibernate coi giá trị đọc lên luôn khác giá trị cũ. Thêm vào đó, open-in-view bật nên transaction tạo đơn kéo theo cả việc ghi lại dòng sự kiện.

![Top queries đợt 30/11: UPDATE catalog_events 96.635 lần, 159 ms](assets/p7/p7-1130-cloudsql-qi-top.png)

![Database load đợt 30/11: Lock Wait 37,8, CPU 0,3](assets/p7/p7-1130-cloudsql-qi-load.png)

![Pool DB của Booking đợt 30/11: pending tới 186, active chạm 16](assets/p7/p7-1130-signoz-hikari-tt03.png)

**HPA của Booking không tăng pod.** Booking giữ 3 pod suốt TT03 dù CPU bằng 90–160% request (ngưỡng 70%), và không có sự kiện `SuccessfulRescale` nào. Không tìm ra nguyên nhân, vì GKE không lưu quyết định của HPA.

---

## 4. Đã giải quyết như thế nào

| Vấn đề | Phát hiện | Cách giải quyết | Kiểm chứng ngày 02/12 |
|---|---|---|---|
| Traefik 1 bản 256 MiB bị OOMKilled | 29/11 | PR #113: Traefik 2 bản, có PDB. PR #122 và #128: request 100m ở `small`, 500m ở `peak` | 0 lỗi do Traefik; Traefik dùng tối đa khoảng 0,9 core mỗi pod |
| Cloud NAT rớt kết nối khi 1.000 kết nối mở cùng lúc | 29/11 | PR #113: `min_ports_per_vm` 2048 | Không còn lỗi kết nối |
| Worker trả giữ chỗ chỉ xử lý khoảng 3 lượt/giây | 29/11 | PR #119: mỗi pod giành một lô riêng (lease trong Redis) và xử lý liên tục tới khi hết việc tồn | TT04 đầu đợt có `expiryBacklog` = 0 |
| SigNoz thiếu trace của 6 service | 29/11 | VM SigNoz mới tạo chưa có tổ chức (org), nên collector từ chối mọi dữ liệu cho tới khi admin đăng ký. Thêm `trace-check.sh` làm bước kiểm tra trước khi đo | trace-check PASS, đủ 8 service |
| Probe giết pod bận | 29/11 | PR #120: timeout 3 giây, liveness chịu 5 lần lỗi | 0 pod bị kill vì probe |
| Booking ghi lại dòng `catalog_events` (dirty write) | 30/11 | PR #127 ([ADR-0006](../../06-adr/0006-booking-jsonb-dirty-write.md)): `@EqualsAndHashCode` cho `RefundPolicySnapshot` và `Tier`, tắt open-in-view của Booking, test `RefundPolicySnapshotDirtyCheckTest` | Không còn `UPDATE catalog_events` trong Top queries; Lock Wait 0,001 (mục 5.4) |
| 2 node `base` nghẽn CPU ở 1.000 RPS | 30/11 | PR #128: ở `peak` dùng pool `core` 2 × e2-standard-4; mỗi service có bản `-spot` trên `burst`; cửa sổ tăng của HPA rút từ 180 xuống 60 giây; Traefik và web không chạy trên Spot | CPU node `core` tối đa khoảng 0,6 (mục 5.5) |
| HPA của Booking không tăng pod | 30/11 | Không tìm ra nguyên nhân gốc. Thêm `hpa-watch.sh` ghi trạng thái HPA trong lúc đo. Tách HPA sang các Deployment `-spot` | Booking tăng 2 → 4 lúc 10:17, gateway và catalog 2 → 4 lúc 09:49 (mục 5.5) |

---

## 5. Đợt 02/12 sáng: kết quả và phân tích

### 5.1. Diễn biến

- Trước khi đo, Spot bị thu hồi 6 lần (09:00–09:22) và làm hỏng bước đăng nhập. Đợt đo chờ thêm 15 phút không bị thu hồi rồi mới bắt đầu.
- Kế hoạch rút gọn: TT04 ×1; TT01 chỉ đo ở 1.000 ×3 cho mỗi API; TT03 đủ các mức. **TT02 không đo lại**, giữ kết quả 30/11.
- Hai lượt không chạy được vì kết nối SSH qua IAP tới máy k6 bị đứt trước khi k6 khởi động: suggestions r2 và TT03 1.000 r1. Cả hai đã được chạy bù (suggestions r4, TT03 r4, r5).
- Spot bị thu hồi thêm 2 lần, lúc **10:30:50 và 10:31:03**, giữa lượt TT03 1.000 r3. Lượt này không tính.

![Spot bị thu hồi 8 lần ngày 02/12](assets/p7_0212/p7-0212-gcp-spot-preempted.png)

### 5.2. Kết quả k6

| Lượt | Giờ (VN) | p50 | p95 | p99 | Lỗi | Bỏ lượt | Kết quả |
|---|---|---|---|---|---|---|---|
| TT01 list 1.000 r1 | 09:48 | 5,5 | 88,2 | 800,6 | 0% | 751 | ✗ (bỏ lượt) |
| TT01 list 1.000 r2 | 09:52 | 5,1 | 47,3 | 2.258,7 | 0% | 575 | ✗ (bỏ lượt) |
| TT01 list 1.000 r3 | 09:55 | 4,6 | 7,3 | 13,6 | 0% | 0 | ✅ |
| TT01 suggestions 1.000 r1 | 09:58 | 9,7 | **1.569,6** | 3.499,7 | 0,049% | 2.739 | ✗ |
| TT01 suggestions 1.000 r3 | 10:03 | 9,4 | 174,0 | 695,0 | 0% | 399 | ✗ (bỏ lượt) |
| TT01 suggestions 1.000 r4 (bù) | 10:35 | 9,4 | 20,5 | 47,7 | 0% | 0 | ✅ |
| TT01 detail 1.000 r1 | 10:06 | 5,0 | 8,0 | 17,3 | 0% | 0 | ✅ |
| TT01 detail 1.000 r2 | 10:09 | 5,0 | 12,5 | 115,3 | 0% | 0 | ✅ |
| TT01 detail 1.000 r3 | 10:12 | 4,8 | 7,3 | 13,9 | 0% | 0 | ✅ |

TT03: p95 của từng bước, tính bằng ms.

| Lượt | Giờ (VN) | reserve | recipient | voucher | order | Lỗi | Bỏ lượt | Kết quả |
|---|---|---|---|---|---|---|---|---|
| 100 | 10:16 | 31,3 | 28,2 | 49,5 | 77,6 | 0% | 0 | ✅ |
| 250 | 10:18 | 24,2 | 23,2 | 36,9 | 60,7 | 0% | 0 | ✅ |
| 500 | 10:20 | 19,4 | 18,2 | 31,1 | 51,2 | 0% | 0 | ✅ |
| 750 | 10:22 | 18,7 | 17,8 | 29,3 | 48,6 | 0% | 0 | ✅ |
| 1.000 r2 | 10:26 | 25,3 | 20,5 | 62,6 | **128,3** | 0% | 92 | ⚠️ p95 đạt, bỏ lượt 0,08% |
| 1.000 r3 | 10:29 | 86,3 | 63,9 | 223,1 | 360,9 | 0,97% | 304 | Không tính (Spot bị thu hồi) |
| 1.000 r4 (bù) | 10:38 | 304,9 | 226,4 | 767,4 | **1.205,0** | 0% | 408 | ✗ |
| 1.000 r5 (bù) | 10:41 | 28,9 | 21,2 | 85,2 | **194,0** | 0% | 155 | ⚠️ p95 đạt, bỏ lượt 0,13% |

TT04 (09:47): 1.000 lượt giữ chỗ, đúng **50** người giữ được, **950** người nhận "hết vé", 0 lượt bất thường. Đối soát: `takenPerRedis` = 50, `oversold` = `false`, `expiryBacklog` = 0. 950 lượt "hết vé" bị k6 tính vào `http_req_failed` vì trả mã 409; đó là kết quả đúng mong đợi.

### 5.3. TT01: lượt đầu chậm vì hệ thống còn nguội

**list và detail:**
- Lượt r1 của `list` bắt đầu khi gateway và catalog mới có 2 bản `-spot`, CPU 2–3 lần request. HPA tăng lên 4 lúc 09:49:32, khoảng 1 phút sau khi tải bắt đầu. Trong lúc đó k6 bỏ 751 lượt.
- Từ r3 của `list` và cả 3 lượt `detail`: p95 7–12 ms, không bỏ lượt.

**suggestions r1 không đạt vì Elasticsearch, không phải vì CPU của Catalog.**
- Trace lúc 09:58:01: span `catalog.elasticsearch.search` mất **16,78 s**. Gateway cắt ở 10 s, tương ứng 58 lỗi mà k6 ghi nhận.
- CPU của Catalog lúc đó chỉ khoảng 1,4 lần request.
- CPU VM `data` (chạy Elasticsearch) lên **78,5%** lúc 09:59 và 76% lúc 10:04; ngoài các lượt suggestions chỉ khoảng 10%.
- API gợi ý không có cache: mọi request đều truy vấn Elasticsearch, chỉ danh sách và chi tiết có cache Redis ([ADR-0002](../../06-adr/0002-public-event-redis-cache.md)). Lượt r1 gặp Elasticsearch vừa khởi động; khi cache của chính Elasticsearch đã ấm, r4 chỉ còn 20,5 ms.

![Trace suggestions r1: elasticsearch.search 16,78 s](assets/p7_0212/p7-0212-signoz-trace-suggestions-r1.png)

![CPU VM data trong TT01: đỉnh 78,5% lúc 09:59](assets/p7_0212/p7-0212-gcp-data-cpu-tt01.png)

![Catalog trong TT01](assets/p7_0212/p7-0212-signoz-catalog-tt01.png)

Đỉnh độ trễ của Catalog lúc 10:11 trên biểu đồ là tác vụ nền `event-search-synchronizer` (p50 2,4 s), không phải request: `detail` lúc đó có p95 2,4 ms.

### 5.4. TT03: dirty write đã hết, điểm nghẽn mới là CPU của Cloud SQL

**Bản sửa ADR-0006 có hiệu quả:**
- Top queries không còn `UPDATE catalog_events`. Câu đứng đầu là `insert into orders`, trung bình 0,63 ms, 141.080 lần.
- Lock Wait trung bình **0,001**; đợt 30/11 là 37,8.
- `select … catalog_events` vẫn chạy 705.928 lần nhưng chỉ đọc (0,09 ms), không còn ghi.

![Top queries đợt 02/12](assets/p7_0212/p7-0212-cloudsql-qi-top.png)

![Database load đợt 02/12: Lock Wait 0,001](assets/p7_0212/p7-0212-cloudsql-qi-load.png)

**Ở 1.000 r2, Booking chạy nhẹ:**
- SigNoz: `POST /api/v1/orders` có p95 75,8 ms;
- pool DB: pending bằng 0, active tối đa 3.

![Booking lượt r2](assets/p7_0212/p7-0212-signoz-booking-r2.png)

**1.000 r4 không đạt (bước tạo đơn 1,2 s) vì 4 nguyên nhân chồng lên nhau:**

1. **Giữ chỗ hết hạn trùng lúc đo.**
   - Giữ chỗ của r2 và r3 (10:26–10:32) hết hạn sau 10 phút, rơi đúng vào r4 (10:38–10:41). Kịch bản chỉ nghỉ 60 giây giữa các lượt.
   - Trace `booking-expiry-worker.run` có p95 **10,6 s**.
   - Query Insights ghi 59.648 lệnh `update orders` (hủy đơn) và 59.648 lệnh `INSERT outbox_events` trong khung TT03.
   - Trên Redis, số key hết hạn tăng tới 3.440/s từ 10:35.
2. **Pool DB và Cloud SQL đều căng.**
   - `hikaricp.connections.pending` lên khoảng 95 lúc 10:37–10:38, `active` chạm 16/16.
   - CPU Cloud SQL (2 vCPU) lần lượt: r2 61%, r3 67%, **r4 85%**, r5 77%.
3. **Pod nguội sau khi Spot bị thu hồi.** Hai pod `booking-spot` mới khởi động lúc 10:34 nhận tải ở 4–5 lần request, trong khi các pod cũ chỉ khoảng 2 lần.
4. **HPA của `booking-spot` đã chạm trần 4 bản** (`ScalingLimited=TooManyReplicas`) và CPU bằng 345% request, nên không thêm được pod.

![Booking lượt r4](assets/p7_0212/p7-0212-signoz-booking-r4.png)

![Pool DB của Booking trong TT03: pending khoảng 95 lúc 10:37](assets/p7_0212/p7-0212-signoz-hikari-tt03.png)

![CPU Cloud SQL trong TT03: đỉnh 85% lúc 10:40](assets/p7_0212/p7-0212-cloudsql-cpu-tt03.png)

![CPU so với request của Booking: pod mới sau 10:34 lên 4–5 lần](assets/p7_0212/p7-0212-gcp-booking-cpu-request.png)

![Trace tạo đơn r4: 2,7 s, khoảng trống giữa các lệnh gọi Redis là thời gian chờ DB hoặc CPU](assets/p7_0212/p7-0212-signoz-trace-order-r4.png)

Lượt r5 (10:41) chạy khi đợt hết hạn đã qua và các pod đã ấm, nên đạt lại: p95 194 ms.

### 5.5. Hạ tầng

| Thành phần | Mức cao nhất | Ghi chú |
|---|---|---|
| Node `core` (on-demand) | khoảng 0,6 CPU | Không còn nghẽn như node `base` ngày 30/11 |
| Node `burst` (Spot) | 0,96 CPU lúc 10:39 | Node chứa pod `booking-spot` mới sau khi bị thu hồi |
| Traefik | khoảng 0,9 core mỗi pod | 2 pod trên `core` |
| Cloud SQL | CPU 85%; 80 kết nối booking (5 pod × 16) | `max_connections` 200 |
| Memorystore (Redis) | 0,27 CPU giây, khoảng 3.000 lệnh/s | Không có kết nối bị từ chối |
| VM `data` | 78,5% (TT01 suggestions) | Elasticsearch |
| VM `mongo` | khoảng 21% | Không phải nút thắt |
| Máy k6 | khoảng 58% | Máy sinh tải không phải nút thắt |

HPA đã tăng giảm bản sao theo tải, khớp giữa `hpa-watch.txt` và sự kiện trên GKE:
- 09:49:32: gateway và catalog lên 4;
- 10:17:06: booking lên 4;
- 10:19: catalog và gateway giảm;
- 10:27:07: gateway lên 4;
- 10:35:54: catalog lên 4;
- 10:43:10: giảm về 2.

![Sự kiện HPA ngày 02/12](assets/p7_0212/p7-0212-gcp-hpa-events.png)

![CPU node ngày 02/12](assets/p7_0212/p7-0212-gcp-node-cpu.png)

### 5.6. So sánh hai đợt ở 1.000 RPS

| Chỉ số | 30/11 | 02/12 |
|---|---|---|
| TT01 list p95 | 293 / 352 / 1.143 ms | 88 / 47 / 7 ms |
| TT01 suggestions p95 | 224 / 281 / 255 ms | 1.570 / 174 / 20 ms |
| TT01 detail p95 | 399 / 462 / 290 ms | 8 / 12 / 7 ms |
| TT03 order p95 | 3.019 / 2.944 / 2.949 ms | 128 / 1.205 / 194 ms (r2 / r4 / r5) |
| TT03 bỏ lượt mỗi lần | khoảng 13.100 | 92 – 408 |
| TT03 mức cao nhất đạt trọn | 250 | 750 |
| `UPDATE catalog_events` | 96.635 lần, 159 ms | không còn |
| Lock Wait (Cloud SQL) | 37,8 | 0,001 |
| Pool Booking pending | tới 186 | 0 ở r2; khoảng 95 ở r4 |
| HPA Booking | không tăng | 2 → 4 |
| Cloud SQL | 4 vCPU | 2 vCPU |

---

## 6. Đợt 02/12 chiều (lần 3): kết quả và phân tích

### 6.1. Diễn biến

- Đợt chốt, chạy đủ runbook trên release `04280ff` (PR #130), sau khi CD xanh.
- Trước khi đo:
  - Cloud SQL đúng cỡ `peak`: 4 vCPU, 16 GB, `max_connections` 400;
  - trace-check PASS, đủ 8 service;
  - seed mới, 42/42 suất có tồn kho;
  - smoke TT01, TT02, TT03 đạt 100%.
- Lịch đo:
  1. Làm nóng 2 phút, không tính: 3 API đọc, 300 RPS, mỗi API 40 giây.
  2. Lần lượt TT04 → TT01 (`list`, `suggestions`, `detail`) → TT04 → TT02 → TT04 → TT03.
  3. Mỗi kịch bản chạy các mức 100, 250, 500, 750 (60 giây mỗi mức), rồi 3 lần ở 1.000 (120 giây mỗi lần).
- **Không có lần thu hồi Spot nào**, cả 15 phút trước và suốt đợt đo.
- Không lượt nào bị mất vì đứt SSH, vì k6 chạy tách rời trên VM. `hpa-watch` ghi đủ suốt đợt.
- Mọi lượt có 0% lỗi HTTP, trừ mã 409 "hết vé" có chủ đích của TT04.

![Không có lần thu hồi Spot nào từ 16:00 đến 18:15](assets/p7_0212_C/p7-0212c-gcp-spot-preempted.png)

![Cloud SQL 4 vCPU, 16 GB](assets/p7_0212_C/p7-0212c-cloudsql-cpu.png)

### 6.2. Kết quả k6

TT01 và TT02 ở 1.000 RPS. Thời gian tính bằng ms.

| Lượt | Giờ (VN) | p50 | p95 | p99 | Lỗi | Bỏ lượt | Kết quả |
|---|---|---|---|---|---|---|---|
| TT01 list r1 | 16:30 | 4,4 | 8,7 | 26,7 | 0% | 0 | ✅ |
| TT01 list r2 | 16:34 | 4,3 | 8,0 | 19,9 | 0% | 0 | ✅ |
| TT01 list r3 | 16:37 | 4,4 | 7,7 | 20,6 | 0% | 0 | ✅ |
| TT01 suggestions r1 | 16:50 | 4,0 | 6,2 | 9,9 | 0% | 0 | ✅ |
| TT01 suggestions r2 | 16:54 | 3,9 | 6,7 | 23,6 | 0% | 0 | ✅ |
| TT01 suggestions r3 | 16:58 | 4,1 | 6,9 | 15,5 | 0% | 0 | ✅ |
| TT01 detail r1 | 17:11 | 4,9 | 10,5 | 25,5 | 0% | 0 | ✅ |
| TT01 detail r2 | 17:14 | 4,6 | 8,3 | 16,4 | 0% | 0 | ✅ |
| TT01 detail r3 | 17:19 | 4,6 | 8,3 | 17,6 | 0% | 0 | ✅ |
| TT02 r1: join / position | 17:34 | 5,8 / 5,0 | 8,3 / 7,0 | 11,1 / 9,6 | 0% | 0 | ✅ |
| TT02 r2: join / position | 17:37 | 5,9 / 5,2 | 8,8 / 7,5 | 13,3 / 11,3 | 0% | 0 | ✅ |
| TT02 r3: join / position | 17:42 | 5,9 / 5,1 | 8,3 / 7,2 | 11,5 / 9,9 | 0% | 0 | ✅ |

Ở các mức 100–750: TT01 có p95 5,9–10,2 ms, TT02 có p95 7,1–11,4 ms, không lỗi, không bỏ lượt.

TT03: p95 của từng bước, tính bằng ms.

| Lượt | Giờ (VN) | reserve | recipient | voucher | order | Lỗi | Bỏ lượt | Kết quả |
|---|---|---|---|---|---|---|---|---|
| 100 | 17:47 | 21,2 | 20,2 | 33,8 | 54,2 | 0% | 0 | ✅ |
| 250 | 17:49 | 22,4 | 22,5 | 34,1 | 53,8 | 0% | 0 | ✅ |
| 500 | 17:52 | 19,6 | 20,2 | 28,7 | 45,7 | 0% | 0 | ✅ |
| 750 | 17:54 | 76,6 | 89,0 | 127,0 | 205,5 | 0% | 0 | ✅ |
| 1.000 r1 | 17:57 | 514,6 | 788,2 | 928,4 | **1.342,5** | 0% | 112 (0,37%) | ✗ |
| 1.000 r2 | 18:02 | 62,1 | 68,7 | 97,0 | 142,8 | 0% | 1 (0,003%) | ⚠️ p95 đạt, bỏ 1 lượt |
| 1.000 r3 | 18:06 | 27,5 | 27,5 | 38,1 | 56,1 | 0% | 0 | ✅ |

TT04 (16:21, 17:22, 17:45): cả 3 lần đúng **50** người giữ được vé, **950** người nhận "hết vé", 0 lượt bất thường. Đối soát cả 3 lần: `takenPerRedis` = 50, `oversold` = `false`, `expiryBacklog` = 0.

### 6.3. TT01 và TT02: đạt ngay từ lượt đầu

So với buổi sáng:
- `list` r1 trước đây bỏ 751 lượt, `suggestions` r1 có p95 1,57 s.
- Chiều nay cả 9 lượt TT01 và 3 lượt TT02 ở 1.000 RPS đều có p95 dưới 11 ms, không bỏ lượt nào.

Ba bản sửa đã có tác dụng:

- **4 bản `-spot` cố định cho gateway và catalog, cùng bước làm nóng.**
  - Không còn phải chờ HPA tăng bản sao giữa lượt đo.
  - CPU so với request: bản `-spot` của gateway tối đa khoảng 0,65, bản chính 1,0; catalog tối đa 0,8.
  - Còn dư nhiều so với ngưỡng HPA 70%, xét trên tổng số bản.
- **Cache gợi ý.**
  - Phía Catalog, `GET /api/v1/events/suggestions` có p95 0,94 ms, nhanh nhất trong 3 API đọc (`list` 2,43 ms, `detail` 2,27 ms).
  - Buổi sáng có truy vấn Elasticsearch mất 16,8 s.
  - Biểu đồ của counter `catalog.read.cache` (`cache = event_suggestion`) chỉ có tổng số lần, không tách theo `result`, nên không đọc trực tiếp được tỷ lệ hit.
- **Phía server rất nhẹ.** Toàn TT01, `http get` của gateway có p95 4,36 ms.

Các đỉnh khác trên biểu đồ không phải do TT01 hay TT02:
- **Catalog (1,9–2,5 s lúc 16:40, 16:56, 17:03, 17:21):** là tác vụ nền `event-search-synchronizer` (p50 2,2 s), không phải request, giống buổi sáng.
- **Gateway, ở cuối mỗi khung giờ (17:21, 17:44):** là `http post` của TT04 (106 và 63 lần gọi, p95 1,2–1,5 s). TT04 cho 1.000 người bấm giữ chỗ cùng lúc để kiểm tra bán vượt, không đo độ trễ.

![Gateway trong TT01](assets/p7_0212_C/p7-0212c-signoz-gateway-tt01.png)

![Catalog trong TT01: suggestions p95 0,94 ms phía server](assets/p7_0212_C/p7-0212c-signoz-catalog-tt01.png)

![Gateway trong TT02: join p95 5,3 ms, position 4,2 ms phía server](assets/p7_0212_C/p7-0212c-signoz-gateway-tt02.png)

![CPU so với request của catalog](assets/p7_0212_C/p7-0212c-gcp-catalog-cpu-request.png)

![CPU so với request của gateway](assets/p7_0212_C/p7-0212c-gcp-gateway-cpu-request.png)

### 6.4. TT03: đạt tới 750 RPS; ở 1.000, lượt r1 không đạt vì node `burst` hết CPU

**Diễn biến**, theo sự kiện HPA trên GKE:

| Giờ (VN) | Sự kiện |
|---|---|
| 17:53:26 | `booking-spot` tăng 2 → 3 (TT03 mức 500) |
| 17:55:41 | Tăng 3 → 6, đạt tối đa (mức 750) |
| 17:57:10 | r1 bắt đầu. 3 pod mới vừa khởi động khoảng 1 phút, JVM chưa ấm |
| 18:12:58 – 18:13:43 | Giảm dần 6 → 2 |

![Sự kiện HPA chiều 02/12](assets/p7_0212_C/p7-0212c-gcp-hpa-events.png)

**Nút thắt là CPU của node `burst`, không phải database:**

1. **Node `burst` gần hết CPU.**
   - Lúc 17:58, 2 trong 3 node `burst` lên **0,97 và 0,90** CPU allocatable; node `core` tối đa khoảng 0,8.
   - Pool `burst` cho phép tối đa 4 node nhưng chỉ chạy 3:
     - mỗi pod `booking-spot` chỉ request 500m CPU, nên 6 pod vừa đủ xếp lên 3 node (2 pod mỗi node);
     - cluster autoscaler vì vậy không thêm node;
     - trong khi mỗi pod thực tế dùng 1,5–2,2 core.
2. **Pod Booking dùng gấp nhiều lần request.**
   - CPU so với request lên tới **4,4 lần** ở pod mới `rncft` (17:58), 3,5 lần ở `hchvz` (17:55).
   - Ngưỡng HPA là 0,7, và HPA đã ở mức tối đa.
3. **Trace cho thấy request chờ CPU, không chờ DB.**
   - Một request tạo đơn mất 2,35 s, trong đó lệnh Redis `set` 816 ms. Giữa các lệnh Redis là khoảng trống không có span con.
   - Một request giữ chỗ mất 1,33 s, trong đó khoảng 800 ms trôi qua trước span con đầu tiên.
   - Không có span DB nào chậm.
4. **Database còn dư nhiều.**
   - CPU Cloud SQL tối đa khoảng 32%.
   - Tổng kết nối tối đa khoảng 180/400.
   - Database load tối đa khoảng 0,2 so với capacity 4.
   - Lock wait 0.
   - Mọi câu trong Top queries trung bình ≤ 0,22 ms.
5. **Pool DB của Booking chỉ căng trong khoảng 1 phút.**
   - `active` chạm 16/16 lúc 17:57–17:58.
   - `pending` cao nhất **8**, chỉ trong khoảng 30 giây. Buổi sáng, ở r4, con số này khoảng 95.
   - Từ 18:00 trở đi `pending` bằng 0.

Lượt r2 (18:02) chạy khi 6 pod đã ấm: p95 tạo đơn 143 ms, chỉ bỏ 1 lượt. Lượt r3 (18:06) đạt trọn: 56 ms. Mức 750 tuy đạt (206 ms) nhưng p95 đã tăng 4 lần so với mức 500. Lý do giống r1: tải đến trước khi HPA có đủ pod ấm.

![Booking trong TT03](assets/p7_0212_C/p7-0212c-signoz-booking-tt03.png)

![Booking lượt r1: tạo đơn p95 1,31 s phía server](assets/p7_0212_C/p7-0212c-signoz-booking-r1.png)

![Booking lượt r3: tạo đơn p95 41 ms phía server](assets/p7_0212_C/p7-0212c-signoz-booking-r3.png)

![CPU node chiều 02/12: node burst lên 0,97 lúc 17:58](assets/p7_0212_C/p7-0212c-gcp-node-cpu.png)

![CPU so với request của Booking: pod mới lên 4,4 lần](assets/p7_0212_C/p7-0212c-gcp-booking-cpu-request.png)

![Trace tạo đơn r1: 2,35 s, Redis set 816 ms và khoảng trống chờ CPU](assets/p7_0212_C/p7-0212c-signoz-trace-order-r1.png)

![Trace giữ chỗ r1: 1,33 s](assets/p7_0212_C/p7-0212c-signoz-trace-reserve-r1.png)

![Pool DB của Booking: active chạm 16 và pending 8 trong khoảng 1 phút lúc r1, sau đó pending 0](assets/p7_0212_C/p7-0212c-signoz-hikari-tt03.png)

![CPU JVM trung bình của Booking](assets/p7_0212_C/p7-0212c-signoz-booking-cpu.png)

![Database load chiều 02/12: tối đa khoảng 0,2 so với capacity 4, lock wait 0](assets/p7_0212_C/p7-0212c-cloudsql-qi-load.png)

![Top queries chiều 02/12](assets/p7_0212_C/p7-0212c-cloudsql-qi-top.png)

![Kết nối Cloud SQL: tối đa khoảng 180/400](assets/p7_0212_C/p7-0212c-cloudsql-connections.png)

### 6.5. Worker hủy đơn không còn giành kết nối với người mua

Đơn của TT03 bị hủy 13–15 phút sau khi tạo. Đơn của các mức 250 và 500 bị hủy trong khoảng 18:03–18:09, tức **trùng lượt r2 và r3**. Buổi sáng, đúng tình huống này làm r4 không đạt (tạo đơn 1,2 s).

Chiều nay:
- **Worker chạy nhiều mà không làm chậm người mua.**
  - Query Insights trong khung 17:47–18:30 ghi 113.952 lệnh `update orders` (hủy đơn), trung bình 0,11 ms, cùng số lệnh `INSERT outbox_events` tương ứng.
  - Trong r3 (18:06–18:09), `booking-expiry-worker.run` chạy 9 lần, p50 2,6 s, p95 10,5 s. 10 giây là ngân sách thời gian của một lần chạy (`expiry-run-budget`).
  - Cùng lúc đó, tạo đơn có p95 41 ms phía server, 56 ms theo k6.
- **Pool DB không có request chờ.** `pending` của pool Booking bằng 0 suốt đợt hủy 18:03–18:30.
- **Redis không phải nút thắt:**
  - số key hết hạn tăng tới 4.470/s cuối đợt;
  - CPU tối đa khoảng 0,3 giây;
  - 0 kết nối bị từ chối;
  - bộ nhớ 1,36/5 GB.
- **Sau TT03, đối soát vẫn đúng:** `oversold` = `false`, `expiryBacklog` = 0.

Các đỉnh 6–10 s sau 18:08 trên biểu đồ độ trễ của Booking là span của worker, không phải request. Sau 18:09 không còn request nào.

![Booking 17:47–18:30: worker hủy đơn chạy tới ngân sách 10 s](assets/p7_0212_C/p7-0212c-signoz-expiry-worker.png)

![Memorystore chiều 02/12](assets/p7_0212_C/p7-0212c-gcp-redis.png)

### 6.6. Hạ tầng

| Thành phần | Mức cao nhất | Ghi chú |
|---|---|---|
| Node `core` (on-demand) | khoảng 0,8 CPU | Lúc TT03 |
| Node `burst` (Spot) | **0,97 CPU** lúc 17:58 | 3 node; nút thắt của TT03 r1 |
| Cloud SQL | CPU khoảng 32%; khoảng 180/400 kết nối | Lock wait 0 |
| Memorystore (Redis) | khoảng 0,3 CPU giây; 1,36/5 GB | 0 kết nối bị từ chối, 0 key bị evict |
| Spot | 0 lần thu hồi | |

Chưa chụp CPU của VM `data`, `mongo` và máy k6 cho đợt này. Hai đợt trước, các máy này đều không phải nút thắt.

### 6.7. So sánh ba đợt ở 1.000 RPS

| Chỉ số | 30/11 | 02/12 sáng | 02/12 chiều |
|---|---|---|---|
| TT01 list p95 (r1 / r2 / r3) | 293 / 352 / 1.143 ms | 88 / 47 / 7 ms | 8,7 / 8,0 / 7,7 ms |
| TT01 suggestions p95 | 224 / 281 / 255 ms | 1.570 / 174 / 20 ms | 6,2 / 6,7 / 6,9 ms |
| TT01 detail p95 | 399 / 462 / 290 ms | 8 / 12 / 7 ms | 10,5 / 8,3 / 8,3 ms |
| TT01 bỏ lượt | > 0 cả 3 API | list 751, 575; suggestions 2.739, 399 | 0 |
| TT02 join p95 | 650 / 214 / 178 ms | không đo | 8,3 / 8,8 / 8,3 ms |
| TT03 order p95 | 3.019 / 2.944 / 2.949 ms | 128 / 1.205 / 194 ms | 1.343 / 143 / 56 ms |
| TT03 bỏ lượt mỗi lần | khoảng 13.100 | 92 – 408 | 112 / 1 / 0 |
| TT03 mức cao nhất đạt trọn | 250 | 750 | 750 (và r3 ở 1.000) |
| Pool Booking pending | tới 186 | tới 95 | tới 8, khoảng 30 giây |
| Cloud SQL CPU | | 85% (2 vCPU) | khoảng 32% (4 vCPU) |
| Spot bị thu hồi khi đo | | 2 lần | 0 |

---

## 7. Vấn đề tồn đọng

### 7.1. Cloud SQL không được nâng cỡ khi chuyển từ `off` sang `peak` (nghiêm trọng, đã sửa)

- Profile `peak` khai báo `db-custom-4-16384` với `max_connections` 400. Ngày 02/12 instance lại chạy `db-custom-2-4096` với `max_connections` 200, đúng cỡ của `small`.
- `tofu plan -var profile=peak` vẫn còn đề xuất đổi `tier`, trong khi workflow Infra báo apply thành công.
- Các tài nguyên khác (node, Redis 5 GB, VM `data` e2-standard-4) đều đúng cỡ `peak`.
- Ngày 30/11 cụm đi `small` → `peak` và Cloud SQL được nâng đúng. Ngày 02/12 cụm đi thẳng `off` → `peak` (bật lại instance đang dừng).

Hệ quả: TT03 ngày 02/12 chạy với Cloud SQL chỉ bằng một nửa đợt 30/11, và CPU 85% là một phần nguyên nhân của r4.

**Nguyên nhân gốc.** Audit log và các phiên bản state cho thấy chỉ có một lần apply với profile `peak` (01:08–01:19 UTC). Lần apply đó gọi Cloud SQL hai lần:

| Giờ (UTC) | Nội dung lệnh gọi |
|---|---|
| 01:08:38 | Chỉ có `activationPolicy=ALWAYS`: bật instance đang dừng |
| 01:13:54 | Phần cài đặt còn lại, nhưng mang `tier=db-custom-2-4096` và `max_connections=200`, là giá trị đọc lại từ instance vừa bật, không phải giá trị của profile |

Cấu hình OpenTofu đúng. Lỗi nằm ở cách provider Google xử lý: khi `activation_policy` chuyển sang `ALWAYS`, provider bật instance bằng một lệnh riêng, rồi gửi phần còn lại với cỡ máy cũ. Thay đổi cỡ vì vậy chỉ được áp ở lần apply sau. Lần đi `small` → `peak` không bật instance nên không gặp lỗi này.

**Đã xử lý:**
1. Workflow Infra thêm bước "Converge": apply lần thứ hai, rồi `tofu plan -detailed-exitcode` phải báo không còn thay đổi, nếu không thì job báo đỏ. Runbook [profile-switch.md](../../05-deployment/runbooks/profile-switch.md) ghi lại bẫy này và lệnh kiểm tra cỡ bằng tay.
2. Instance đang chạy đã được apply lại với profile `peak`: `db-custom-4-16384`, `max_connections` 400.

**Kiểm chứng (đợt chiều 02/12):** instance chạy `db-custom-4-16384` với `max_connections` 400. CPU tối đa khoảng 32%, và database không còn là nút thắt của TT03 (mục 6.4).

### 7.2. Các vấn đề khác

Các bản sửa #1–#4 và #6–#8 đã merge trong PR #130 (`04280ff`) và được kiểm chứng ở đợt chiều 02/12.

| # | Vấn đề | Ảnh hưởng | Cách xử lý và trạng thái |
|---|---|---|---|
| 1 | Lượt đầu ở 1.000 RPS chịu cảnh hệ thống nguội: HPA cần khoảng 1 phút để tăng 2 → 4, JVM và Elasticsearch chưa ấm | TT01 list r1, r2 bỏ lượt; suggestions r1 không đạt | **Đã sửa, đã kiểm chứng.** Ở `peak`, gateway và catalog cố định 4 bản `-spot`; thêm bước làm nóng 2 phút vào runbook trước giờ mở bán và vào runbook đo tải (ADR-0004 mục 5, 6). Chiều 02/12: 9/9 lượt TT01 và 3/3 lượt TT02 đạt ngay từ r1 |
| 2 | API gợi ý không có cache, mọi request truy vấn Elasticsearch; VM `data` lên gần 80% CPU | suggestions r1 có truy vấn 16,8 s | **Đã sửa, đã kiểm chứng.** Cache gợi ý trong Redis 30 giây và L1 5 giây như danh sách, cache cả kết quả rỗng (ADR-0002). Chiều 02/12: suggestions có p95 6,2–6,9 ms theo k6, 0,94 ms phía Catalog. Chưa tách Elasticsearch khỏi Kafka |
| 3 | Đợt hủy đơn hết hạn trùng lượt mua mới: khoảng 60.000 lệnh `update orders` và outbox giành kết nối DB với người mua | TT03 r4 không đạt | **Đã sửa, đã kiểm chứng.** Sau lô đầu tiên, worker dừng khi pool kết nối bận (có request chờ hoặc dùng từ 75% pool), phần còn lại để lượt sau; lô đầu luôn chạy để kho vẫn được trả. Không gom lệnh update theo lô, vì mỗi đơn cần khóa dòng và kiểm tra Payment trong transaction riêng. Chiều 02/12: r2 và r3 trùng đợt hủy mà vẫn đạt p95, `pending` 0 (mục 6.5) |
| 4 | HPA `booking-spot` tối đa 4 bản, đã chạm trần ở r4 | Booking không tăng thêm được | **Đã sửa.** `booking-spot` tối đa 6; bản `-spot` rải đều trên node `burst` (tối đa hơn kém 1) thay cho luật mỗi node 1 bản. Tổng kết nối ở trần HPA: 184, dưới 320 (80% của 400). Chiều 02/12 HPA tăng tới 6 nhưng gặp giới hạn mới, xem #11 |
| 5 | Spot ở asia-southeast1-a bị thu hồi 8 lần trong khoảng 1,5 giờ | Lượt r3 lỗi 0,97%; pod mới nguội gây chậm r4 | **Chưa sửa.** Runbook đo tải đã có bước kiểm tra không có lần thu hồi nào trong 15 phút trước khi đo; chiều 02/12 không có lần nào. Về lâu dài: giữ thêm bản Booking trên on-demand ở `peak`, hoặc dùng pool `burst` nhiều zone |
| 6 | Rollout của bản chính bị khóa trên pool `core`: `maxSurge 1` cộng topology spread `DoNotSchedule` khi một node đã đầy | `deploy.sh` treo hơn 10 phút lúc bật cấu hình tạm; phải patch tay `identity` | **Đã sửa, đã kiểm chứng.** Đổi sang `ScheduleAnyway`. Bật cấu hình tạm chiều 02/12 mất 154 giây, không treo |
| 7 | Kết nối SSH qua IAP tới máy k6 bị đứt, mất lượt đo | 2 lượt không chạy được | **Đã sửa, đã kiểm chứng.** `k6vm.sh run` chạy k6 tách rời trên VM. Chiều 02/12 chạy đủ 41 lượt, không mất lượt nào |
| 8 | `hpa-watch.sh` dừng khi một lệnh `kubectl` lỗi (`set -e`) | Thiếu dữ liệu HPA từ 10:41 | **Đã sửa, đã kiểm chứng.** Chiều 02/12 ghi đủ suốt đợt |
| 9 | `catalog.cache.redis.write` lỗi 1,9% (cache danh sách) | Một phần kết quả danh sách không được ghi vào Redis | **Đã rõ nguyên nhân, đã hết.** Pod Catalog quá tải CPU nên không kịp xử lý phản hồi Redis, Redis không lỗi. Chiều 02/12, CPU Catalog dưới 0,8 lần request; `catalog.cache.redis.write` có p95 5,2 ms, 0% lỗi |
| 10 | Nguyên nhân HPA của Booking không tăng ngày 30/11 chưa rõ | Không tái hiện ngày 02/12 sau khi tách Deployment `-spot` | Giữ `hpa-watch.sh` trong mọi đợt đo |
| 11 | **Mới, chiều 02/12.** Request CPU của Booking (500m) thấp hơn nhiều so với mức dùng thật ở 1.000 RPS (1,5–2,2 core mỗi pod). 6 pod `booking-spot` vừa đủ xếp lên 3 node `burst` theo request, nên autoscaler không thêm node thứ 4, dù pool cho phép 4. Bản sao mới tạo lúc 17:55:41 còn nguội khi tải 1.000 RPS đến lúc 17:57 | TT03 1.000 r1 không đạt: node `burst` 0,97 CPU, tạo đơn p95 1,34 s, bỏ 0,37% | **Chưa sửa.** Đề xuất, theo thứ tự ưu tiên: (a) ở `peak`, `booking-spot` tối thiểu 6 bản, như gateway và catalog; (b) tăng request CPU của Booking ở `peak` lên khoảng 1 core, để cụm có đủ node trước khi tải đến; (c) bước làm nóng của runbook gồm cả luồng mua vé. Cần sửa ADR-0004 mục 4 |

---

## 8. Kết quả cuối

Đánh giá theo tiêu chí ở mục 2: một mức tải chỉ đạt khi cả 3 lần ở 1.000 RPS đều có p95 dưới chỉ tiêu, lỗi dưới 0,1% và không bỏ lượt. Kết luận dựa trên đợt chiều 02/12 (lần 3, đợt chốt), vì đây là đợt đầu tiên chạy đủ mọi kịch bản trên release có đủ bản sửa, đúng cỡ hạ tầng và không bị Spot gián đoạn.

| NFR | Chỉ tiêu | Kết quả đợt chốt | Kết luận |
|---|---|---|---|
| **NFR03**: không bán vượt | 0 vé vượt tồn kho | 3/3 lần đúng 50/50, `oversold=false`. Cộng cả ba đợt: 7/7 lần | ✅ **Đạt** |
| **NFR01**: xem sự kiện, p95 < 200 ms | TT01 ở 1.000 RPS | Cả 3 API, 3/3 lần: p95 6,2–10,5 ms, 0 lỗi, 0 bỏ lượt. Các mức 100–750 cũng đạt | ✅ **Đạt** |
| **NFR02**: phòng chờ, p95 < 500 ms | TT02 ở 1.000 RPS | 3/3 lần: join p95 8,3–8,8 ms, position 7,0–7,5 ms, 0 lỗi, 0 bỏ lượt | ✅ **Đạt** |
| **NFR02**: mua vé, p95 < 500 ms mỗi bước | TT03 | Các mức 100–750 đều đạt (tạo đơn p95 ≤ 206 ms). Ở 1.000: r3 đạt trọn (56 ms); r2 p95 đạt (143 ms) nhưng bỏ 1/30.000 lượt; r1 không đạt (tạo đơn 1,34 s, bỏ 0,37%) | ⚠️ **Đạt tới 750 RPS; ở 1.000 RPS chưa đạt theo tiêu chí (1/3 lần đạt trọn)** |

**Tóm lại:**

- **3/4 hạng mục đạt trọn ở 1.000 RPS:** NFR01 (cả 3 API), NFR02 phòng chờ, NFR03.
- **NFR02 mua vé đạt ở 750 RPS.**
  - Ở 1.000 RPS, khi đủ 6 bản Booking đã ấm, p95 tạo đơn chỉ 56–143 ms, dưới chỉ tiêu 3–9 lần.
  - Lượt không đạt là lượt đầu, trùng lúc Booking vừa tăng bản sao và node `burst` hết CPU.
  - Database, Redis và worker hủy đơn không phải nguyên nhân (mục 6.4, 6.5).
- **Tiến triển qua ba đợt:**

  | Đợt | Mức cao nhất đạt trọn |
  |---|---|
  | 30/11 | Mua vé 250 RPS; không API đọc nào đạt ở 1.000 |
  | 02/12 sáng | Mua vé 750 RPS; chỉ `detail` đạt ở 1.000 |
  | 02/12 chiều | Mua vé 750 RPS; mọi API đọc và phòng chờ đạt ở 1.000 |

- **Các bản sửa có hiệu quả đo được:**

  | Bản sửa | Trước | Sau |
  |---|---|---|
  | Dirty write (ADR-0006): p95 tạo đơn ở 1.000 RPS | khoảng 3 s | 56–194 ms |
  | Pool `core`, bản `-spot` cố định, làm nóng: p95 các API đọc ở 1.000 RPS | 290–1.140 ms | 6–11 ms |
  | Cache gợi ý: p95 `suggestions` ở 1.000 RPS | tới 1,57 s | 6–7 ms |
  | Worker hủy đơn nhường pool: `pending` khi trùng đợt hủy | khoảng 95 | 0 |

- **Để mua vé đạt trọn ở 1.000 RPS:** làm mục 7.2 #11, chủ yếu là giữ sẵn 6 bản Booking đã ấm ở `peak`. Sau đó chỉ cần đo lại TT03 ở 1.000 ×3.

---

## 9. Nguồn số liệu

- Kết quả k6 (không commit, nằm trên máy người đo). Mỗi lượt có `summary.json`, `report.html`, `k6.log`, `metrics.json.gz`.
  - 30/11: `.tools/p7-load/results-2026-11-30/`
  - 02/12 sáng: `.tools/p7-load/results-2026-12-02/v3-*`
  - 02/12 chiều: `.tools/p7-load/results/v4-*`
- Dòng thời gian và đối soát:
  - 30/11: `.tools/p7-load/timeline-2026-11-30.txt`, `.tools/p7-load/reconcile-2026-11-30.txt`
  - 02/12 sáng: `.tools/p7-load/timeline-2026-12-02.txt`
  - 02/12 chiều: `.tools/p7-load/timeline.txt`
- Trạng thái HPA mỗi 15 giây: `.tools/p7-load/hpa-watch-2026-12-02.txt` (sáng), `.tools/p7-load/hpa-watch.txt` (chiều).
- Ảnh SigNoz và Google Cloud:
  - 30/11: [assets/p7](assets/p7)
  - 02/12 sáng: [assets/p7_0212](assets/p7_0212)
  - 02/12 chiều: [assets/p7_0212_C](assets/p7_0212_C)
