# Log nội bộ ClickHouse trên dev

Máy dev dùng chung 2 vCPU/8 GB RAM. Trong đợt chuẩn bị load test Catalog ngày 31/10–01/11/2026, ClickHouse lặp lỗi `MEMORY_LIMIT_EXCEEDED` khi merge `system.metric_log`, chiếm khoảng 100–175% CPU. Bảng này có khoảng 231.000 dòng với schema rất rộng; `system.trace_log` có khoảng 45 triệu dòng.

`dev-logging.xml` ngừng ghi ba log tự chẩn đoán tần suất cao của ClickHouse: `metric_log`, `asynchronous_metric_log`, `trace_log`. Các bảng telemetry của ứng dụng trong database `signoz_*`, query log và error log vẫn giữ nguyên.

Compose override mount file vào **`config-0-0.d`**, tương ứng tên config chính `config-0-0.yaml`. Mọi đường dẫn tương đối trong override được tính từ file Compose đầu tiên `pours/deployment/compose.yaml`, nên nguồn mount dùng `../../clickhouse/dev-logging.xml`. Không sửa các file sinh trong `pours/`.

## Áp dụng

Đồng bộ `clickhouse/dev-logging.xml` và `compose.override.yaml` tới cùng cấu trúc trong `/opt/tickeasy/signoz`, rồi chạy trên EC2:

```bash
cd /opt/tickeasy/signoz
docker compose -f pours/deployment/compose.yaml -f compose.override.yaml config --quiet
docker compose -f pours/deployment/compose.yaml -f compose.override.yaml up -d --no-deps signoz-telemetrystore-clickhouse-0-0
```

ClickHouse sẽ gián đoạn ngắn. Kiểm tra config đã preprocess tại `/var/lib/clickhouse/preprocessed_configs/config-0-0.xml`: ba node trên phải không còn, ngoại trừ các tên khác như `query_metric_log`.

## Dữ liệu log cũ trên EC2 hiện tại

Ngừng ghi mới không ngừng merge các bảng cũ. Đã thử giảm `merge_max_block_size=512` và giới hạn merge thông thường ở 1 MiB cho `system.metric_log` và `system.metric_log_0`; merge TTL vẫn lặp lỗi bộ nhớ. Đã thực hiện tiếp:

```sql
DETACH TABLE system.metric_log PERMANENTLY;
DETACH TABLE system.metric_log_0 PERMANENTLY;
```

Các file dữ liệu và metadata vẫn nằm trong volume; không DROP/TRUNCATE hoặc xóa volume. `PERMANENTLY` giữ trạng thái detach sau restart. Đây là hai bảng tự chẩn đoán đã xác nhận tồn tại trên máy dev, không phải bảng dữ liệu ứng dụng. Trên môi trường mới phải kiểm tra bảng thực tế trước, không giả định luôn có hậu tố `_0`.

Để truy cập lại dữ liệu cũ, có thể `ATTACH TABLE system.metric_log` / `ATTACH TABLE system.metric_log_0`. Chỉ thực hiện trong một cửa sổ bảo trì vì merge nền có thể bắt đầu lại. Khi hoàn tác toàn bộ tuning, các setting đã thay đổi trên hai bảng có thể khôi phục bằng `ALTER TABLE ... RESET SETTING merge_max_block_size, max_bytes_to_merge_at_max_space_in_pool, max_bytes_to_merge_at_min_space_in_pool`.

Để bật lại log tự chẩn đoán mới, bỏ mount override và recreate riêng ClickHouse. Việc đó có thể tái tạo bảng log mới; log cũ đã detach không tự được attach lại. Backup override gốc trên EC2: `/opt/tickeasy/signoz/compose.override.yaml.before-load-fix`.

Sau thay đổi cần kiểm tra health, HTTP SigNoz, CPU qua nhiều mẫu và log `MEMORY_LIMIT_EXCEEDED`; không dùng một mẫu CPU để kết luận năng lực dài hạn.
