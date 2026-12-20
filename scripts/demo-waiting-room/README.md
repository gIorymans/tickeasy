# Demo phòng chờ ảo trên máy local

Chạy toàn bộ trên máy: hạ tầng Docker ở `infra/compose`, service bằng `scripts/local/run-local.sh`, dữ liệu bằng `demo.py`. Không cần máy chủ `tickeasy-dev` hay Tailscale.

## 1. Chuẩn bị (một lần)

```bash
# Hạ tầng (Postgres, Mongo, Redis, Kafka, Elasticsearch, MinIO, Mailpit)
docker compose -f infra/compose/compose.yaml --profile mail up -d

# Build và chạy identity, catalog, booking, payment, api-gateway, web
scripts/local/run-local.sh start --install

# Tài khoản test + 2 sự kiện có phòng chờ
python3 scripts/demo-waiting-room/demo.py seed
```

`.env.local` (gitignored) ghi đè `.env`: mọi host về `localhost`, Gateway ở cổng **8088** (SigNoz UI giữ 8080), và thông số phòng chờ thu nhỏ để thấy hàng đợi chạy: xả **3 người mỗi 10 giây**, SSE cập nhật mỗi 2 giây. Sửa xong thì chạy lại `run-local.sh stop api-gateway` rồi `start api-gateway`.

| Thành phần | Địa chỉ |
|---|---|
| Web App | http://localhost:3000 |
| API Gateway | http://localhost:8088 |
| Mailpit | http://localhost:8025 |
| Log service | `.tools/run-logs/<service>.log` |

## 2. Dữ liệu demo

Tài khoản, mật khẩu chung `P@ssw0rd`:

| Email | Vai trò |
|---|---|
| `admin@tickeasy.test` | `PLATFORM_ADMIN`: bật/tắt phòng chờ |
| `user@tickeasy.test`, `test@tickeasy.test`, `other-user@tickeasy.test` | Người mua |

Sự kiện (đều bật `waitingRoomEnabled`, mở bán từ lúc seed):

| Khóa `-e` | Sự kiện | Tồn kho | Dùng để |
|---|---|---|---|
| `flash` | [Tickeasy Flash Sale Live 2026](http://localhost:3000/events/tickeasy-flash-sale-live-2026) | VIP 30 + Thường 120 | Xếp hàng, vị trí giảm dần, được vào chọn vé |
| `small` | [Đêm nhạc Acoustic - Suất giới hạn](http://localhost:3000/events/dem-nhac-acoustic-suat-gioi-han) | 20 | Bán hết, người còn trong hàng nhận `SOLD_OUT` |

## 3. Kịch bản trình diễn

**A. Hàng chờ trước giờ mở bán và bốc thăm:** cả hai sự kiện bật phòng chờ trong chính sách bán, nên phòng chờ luôn bật (kể cả `AUTO`) và điều tiết ngay từ người đầu tiên.

```bash
python3 scripts/demo-waiting-room/demo.py cleanup
python3 scripts/demo-waiting-room/demo.py seed --sale-in 5          # mở bán sau 5 phút
python3 scripts/demo-waiting-room/demo.py crowd 20 --buy --spread 10   # hoặc --stay: chờ mà không giữ vé
```

Người dùng thật bấm "Chọn vé" trước giờ mở bán: thấy đồng hồ đếm ngược. Đúng giờ mở bán cả nhóm được bốc thứ tự ngẫu nhiên; cuối lượt `crowd` in thứ tự vào phòng theo vị trí sau bốc thăm. Nhịp cho vào chính xác xem ở log Gateway (`Admitted N buyers`); con số "nhiều nhất N người" của `crowd` đo theo lúc người mua hỏi lại trạng thái (2 giây một lần) nên có sai số.

**B. Admin bật trước giờ mở bán, có đám đông:**

```bash
python3 scripts/demo-waiting-room/demo.py mode ON
python3 scripts/demo-waiting-room/demo.py crowd 30      # 30 người mua ảo vào trước
```

Người dùng bấm "Chọn vé" và đứng ở vị trí khoảng #28 (3 người đầu được vào thẳng). Vị trí giảm 3 mỗi 10 giây, khoảng 1,5 phút sau thì được chuyển sang trang chọn vé, rồi giữ chỗ (đếm ngược 10 phút). Bật bằng giao diện: admin vào `/admin/event-reviews/de300000-0000-4000-8000-000000000e01`, mục phòng chờ.

**C. Bán hết vé:**

```bash
python3 scripts/demo-waiting-room/demo.py mode ON -e small
python3 scripts/demo-waiting-room/demo.py crowd 15 -e small --buy &   # được vào là giữ 1-4 vé
```

Mở trang sự kiện `small` bằng người dùng thật và vào hàng: số vé còn lại giảm dần, đến 0 thì mọi người còn trong hàng nhận thông báo hết vé. Tồn kho không bao giờ âm (đối chiếu bằng `status`).

**D. Tự động bật theo cảnh báo SigNoz (giả lập webhook):**

```bash
python3 scripts/demo-waiting-room/demo.py mode AUTO
python3 scripts/demo-waiting-room/demo.py alert firing     # đang bật = CÓ
python3 scripts/demo-waiting-room/demo.py alert resolved   # vẫn bật thêm 1 phút / tới khi xả hết hàng
```

Theo dõi bất cứ lúc nào: `python3 scripts/demo-waiting-room/demo.py status`.

## 4. Làm lại từ đầu

```bash
python3 scripts/demo-waiting-room/demo.py reset -e flash    # xóa hàng đợi, chế độ về AUTO, giữ tồn kho
python3 scripts/demo-waiting-room/demo.py cleanup           # xóa sự kiện, đơn, giữ chỗ, tồn kho demo
python3 scripts/demo-waiting-room/demo.py seed              # tồn kho mới 150 / 20
```

Giữ chỗ chưa thanh toán tự trả vé về kho sau 10 phút. Người mua ảo không có tài khoản thật: script tự ký JWT bằng `JWT_SECRET`, nên chỉ dùng trên môi trường local.

## 5. Dừng

```bash
scripts/local/run-local.sh stop
```
