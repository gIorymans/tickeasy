# Giai đoạn 7, đợt đo 2026-11-29: ghi chép và việc cần làm trước khi đo lại

Đây không phải báo cáo chính thức. Đợt này dùng để tìm ra những điểm nghẽn và lỗi đo lường; báo cáo chính thức viết sau lần đo lại. Runbook: [scripts/p7-load/README.md](../scripts/p7-load/README.md).

## Môi trường

- Profile `peak`, image `73608ff`. Commit `531ca3fb` cho lượt 1, `cf3745a4` cho lượt 2 (đã có bản sửa Traefik và NAT, PR #113).
- Cấu hình tạm ([values-loadtest.yaml](../scripts/p7-load/values-loadtest.yaml)): tắt rate limit, JWT 4 giờ. Lượt 2 có thêm cấu hình cho worker trả giữ chỗ: lô 1.000 bản ghi, chạy mỗi 2 giây.
- Máy k6 `tickeasy-k6` (e2-highcpu-4) trong cùng VPC, đi qua Cloud NAT, LB và Traefik.
- Kết quả k6 lưu trên máy cục bộ (không commit): `.tools/p7-load/results/`, dòng thời gian ở `.tools/p7-load/timeline.txt`, trạng thái cụm ở `.tools/p7-load/env/snapshot.txt`.

## Kết quả tóm tắt

Lượt 1 (12:27–14:31 UTC) chạy đủ các mức 100, 250, 500, 750 và 1.000 ×3. Lượt 2 (15:05–16:18 UTC) chỉ chạy 750 và 1.000 ×3.

| Kịch bản | Lượt 1 | Lượt 2 (sau khi sửa Traefik) |
|---|---|---|
| TT01 list, suggestions, detail | Ổn tới 500. Từ 750 lỗi 80–100% | **1.000 ×3: 100%, p95 6–16 ms** |
| TT02 phòng chờ | 1.000: đúng 99,99%, p95 0,5–3,4 s | **1.000 ×3: 100%, p95 8–12 ms** |
| TT03 mua vé | 500 ổn. 750 trở lên chậm, lần 1 ở 1.000 bị NAT cắt | 1.000 ×3: đúng 99,98–100%, nhưng p95 3,1–4,7 s, chỉ đạt khoảng 45% tốc độ yêu cầu |
| TT04 tranh 50 vé | Lần 1 đúng. Lần 2 và 3 không còn vé vì kho bị giữ | **3/3 lần đúng 50 người giữ được vé, không bán quá** |
| TT05 check-in | 500 ổn. Từ 750 lỗi trên 90% (Traefik sập) | **750–1.000: lỗi 40–98%**, Ticketing bị kill. Không vé nào được chấp nhận 2 lần |

## Vấn đề phát hiện

### Đã sửa trong đợt

1. **Traefik 1 bản, giới hạn 256 MiB, bị OOMKilled 19 lần** ở 750–1.000 RPS. Đây là nguyên nhân toàn bộ lỗi ở lượt 1, khi các service vẫn dưới 10% CPU. Bản sửa ở PR #113: 2 bản, 1 GiB, có PDB.
2. **Cloud NAT rớt kết nối khi 1.000 kết nối mở cùng một giây**: cấp cổng động tăng từ 64 lên không kịp. Bản sửa ở PR #113: `min_ports_per_vm` 2048.
3. **Worker trả giữ chỗ không nhanh hơn khi có thêm bản sao**: mọi pod Booking cùng đọc đúng 50 bản ghi cũ nhất mỗi 15 giây, nên chỉ được khoảng 3 lượt/giây. Giữ chỗ của TT03 vì vậy khoá kho TT04 hàng giờ. Đợt này chỉ đi vòng bằng cấu hình tạm (lô 1.000, mỗi 2 giây). **Chưa sửa trong code**; xem mục "Cần làm".

### Chưa sửa: phải làm trước khi đo lại

4. **SigNoz thiếu trace.** Truy vấn ClickHouse cho thấy chỉ `catalog-service` và `api-gateway` có span, kể cả lúc không có tải (gateway khoảng 450 span mỗi 10 phút). Booking, Ticketing, Identity, Payment… không có span nào. Request ép lấy mẫu (`traceparent …-01`) cũng không xuất hiện. Metric thì vẫn đủ (`hikaricp.*`, `jvm.*`, `http.server.requests`), và không bị lấy mẫu.
   - Cần tìm vì sao các service không xuất trace. Các service có cùng cấu hình `application-observability.yml` (endpoint `http://10.10.0.30:4318/v1/traces`, lấy mẫu 0,1 ở `peak`), và log không báo lỗi gửi.
   - Kiểm tra lại ở profile `small` (lấy mẫu 1,0) trước khi bật `peak`.
   - Máy SigNoz không vào được bằng SSH: không có IAP SSH, còn Tailscale SSH chặn user `DELL`. Chỉ truy vấn được qua tab **ClickHouse Query** trong panel dashboard. Nên mở một đường SSH cho người vận hành.
5. **Ticketing không chịu được 750 RPS check-in.**
   - Chỉ có 2 pod, không có HPA, pool DB 8 kết nối mỗi pod.
   - Liveness probe timeout 1 giây, nên pod bận bị kill (mỗi pod 4 lần) và gây lỗi dây chuyền.
   - Đề xuất cho `peak`: tối thiểu 3 bản, HPA tối đa 6, liveness timeout 3 giây với ngưỡng lỗi cao hơn, pool DB lớn hơn. Xem lại cả liveness của các service khác.
6. **Booking chậm ở TT03.** HPA không tăng pod (CPU không phải giới hạn). Nghi vấn là pool DB 8 kết nối mỗi pod, cần metric `hikaricp.connections.pending` để xác nhận. Đề xuất: tăng pool sau khi kiểm tra `max_connections` của Cloud SQL (tổng mọi pod ở mức HPA tối đa).
7. **Traefik đang nằm trên node `burst` (Spot)**, vì `base` hết chỗ. Đo vẫn hợp lệ, nhưng Spot có thể bị thu hồi. Cân nhắc giữ ít nhất 1 bản trên `base`.

### Bẫy khi chạy (đưa vào README)

- Git Bash không gọi được `gcloud compute ssh/scp` qua IAP vì dấu cách trong "Cloud SDK". Dùng đường dẫn ngắn: `PATH=/c/Users/DELL/AppData/Local/Google/CLOUDS~1/GOOGLE~1/bin:$PATH`.
- `k6vm.sh pull` nén cả `metrics.json.gz` (khoảng 500 MB) nên rất chậm qua IAP. Hãy kéo `summary.json`, `report.html`, `k6.log` trước (`--exclude=metrics.json.gz`).
- Mỗi lần Infra hoặc CD chạy `deploy.sh` đều xoá cấu hình tạm: phải chạy lại `deploy.sh gcp <tag> -f values-loadtest.yaml`.
- TT05 ở 1.000 RPS × 120 giây cần khoảng 120.000 vé mỗi lượt: seed `CHECKIN_TICKETS=420000`, hoặc dùng `seed-job.sh reset-checkin` giữa các đợt, và đặt `tt05-offset` trên máy k6 về 0.
- Chạy TT03 sau cùng: giữ chỗ của nó còn sống 10 phút và chiếm hàng chờ trả giữ chỗ.
- Trong SigNoz và Cloud Console, giờ hiển thị theo máy người xem (UTC+7).
- `seed.py cleanup` từng chạy hơn 20 phút với 420.000 vé, vì hai lỗi, cả hai đã sửa trong script (chưa commit):
  - lệnh xoá outbox của Ticketing dùng `OR … IN (subquery)` nên không hash được, nay đổi thành join;
  - bước Redis quét toàn bộ keyspace một lần cho mỗi suất diễn, nay chỉ quét một lần theo tiền tố ID.

  Sau khi sửa, dọn xong trong khoảng 1 phút.

## Cần làm cho lần đo lại

1. Sửa mục 4 (trace) và xác nhận ở `small`: mỗi service đều có span trong ClickHouse.
2. Sửa mục 5 (Ticketing) và mục 6 (pool DB của Booking) trong `values-peak.yaml`, và sửa mục 3 (worker trả giữ chỗ) trong code, ví dụ để mỗi pod lấy một lô riêng.
3. Commit các thay đổi script đang để ngoài (thao tác `reset-checkin`, `expiryBacklog` trong reconcile, cấu hình worker trong `values-loadtest.yaml`), và cập nhật README theo mục "Bẫy".
4. Chạy lại theo README từ bước 1. Thứ tự: TT04 lần 1 → TT01 → TT04 lần 2 → TT02 → TT05 → TT04 lần 3 → TT03. Thu ảnh SigNoz (metric) và Cloud Monitoring **trước** khi tắt `peak`.
5. Viết báo cáo chính thức theo [report-template.md](report-template.md), đưa kết quả đợt này vào làm phần "trước khi sửa".

## Chuẩn bị đo lại (2026-11-30)

| Mục | Trạng thái |
|---|---|
| 3. Worker trả giữ chỗ | Đã sửa trong code: mỗi pod Booking giành lô riêng (lease 1 phút trong Redis) và xử lý liên tục tới khi hết việc tồn (tối đa 10 giây mỗi lượt). Bỏ cấu hình tạm trong `values-loadtest.yaml` |
| 4. Trace | Chưa rõ nguyên nhân trên prod; đã khoanh vùng (bên dưới). Thêm `trace-check.sh` làm cửa kiểm tra ở `small` trước khi bật `peak`, và bật IAP SSH cho VM `signoz` |
| 5. Ticketing | Không còn cần cho đợt đo: TT05 bỏ khỏi phạm vi (2026-11-30), Ticketing giữ 2 bản như ADR-0004. Vẫn áp dụng cho mọi service: probe timeout 3 giây, liveness chịu 5 lần lỗi |
| 6. Booking | `peak`: pool DB 16. Tổng kết nối ở mức HPA tối đa là 192, dưới 80% của 400 |
| 7. Traefik trên Spot | Không đổi. Muốn ép về `base` phải dùng PriorityClass chiếm chỗ pod khác, mà ở `small` pod bị chiếm sẽ Pending |
| Script, README | `reset-checkin`, `expiryBacklog`, `pull --light`, thứ tự chạy mới; TT05 bỏ khỏi runbook, seed của nó chỉ chạy khi `CHECKIN=1` |

Khoanh vùng lỗi trace (mục 4):

- Chạy cục bộ, cả jar build từ `main` lẫn image prod `73608ff` (Docker Linux, biến môi trường như prod, lấy mẫu 0,1): booking gửi `/v1/traces` bình thường, request ép lấy mẫu có span.
- Gateway chạy cục bộ ở 0,1 chuyển `traceparent` đúng: khoảng 10% request mang cờ `01`, request ép lấy mẫu giữ nguyên cờ.
- SigNoz dev (cùng phiên bản) có span của đủ 8 service, kể cả span `task booking-expiry-worker.run` lúc không có tải. Ở `peak`, booking lẽ ra cũng phải có span loại này.

Vậy code, image và SigNoz đều đúng; lỗi nằm ở môi trường prod: đường từ pod tới collector, collector trên VM `signoz`, hoặc truy vấn hôm 29/11. `trace-check.sh` sẽ cho biết là trường hợp nào, và in cấu hình exporter cùng log của service thiếu span.
