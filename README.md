### We are writing one, wait for it!

## Tài khoản test (môi trường dev)

Mật khẩu chung: `P@ssw0rd`.

| Email | Vai trò |
|---|---|
| `admin@tickeasy.test` | Quản lý nền tảng (`PLATFORM_ADMIN`) |
| `rep@tickeasy.test` | Quản lý tổ chức (`ORG_MANAGER`) |
| `manager@tickeasy.test` | Quản lý tổ chức (`ORG_MANAGER`) |
| `event-manager@tickeasy.test` | Nhân viên quản lý sự kiện (`EVENT_MANAGER`) |
| `checker@tickeasy.test` | Nhân viên soát vé (`CHECKIN_STAFF`) |
| `other-org-owner@tickeasy.test` | Quản lý của một tổ chức khác (`ORG_MANAGER`), dùng test phân quyền chéo tổ chức |
| `user@tickeasy.test`, `test@tickeasy.test`, `other-user@tickeasy.test` | Người mua vé |
| `org@tickeasy.test`, `other-org@tickeasy.test`, `invitee@tickeasy.test` | Chưa thuộc tổ chức nào (`invitee` dùng test lời mời) |

## Kiểm thử thanh toán ZaloPay (sandbox)

Thanh toán thật đi qua ZaloPay sandbox; tiền và thẻ đều là dữ liệu test. Code nằm ở `services/payment` (`provider/zalopay`).

### 1. Cấu hình

Thêm vào file `.env` ở thư mục gốc (file đã nằm trong `.gitignore`, không commit):

```properties
ZALOPAY_ENABLED=true
ZALOPAY_APP_ID=2554
ZALOPAY_KEY1=sdngKKJmqEMzvh5QQcdD2A9XBSKUNaYn
ZALOPAY_KEY2=trMrHtvjo6myautxDUiAcYsVtaeQ8nhf
```

- Đây là bộ khóa sandbox **công khai** của ZaloPay ([zalopay-samples/test-apps](https://github.com/zalopay-samples/test-apps)), dùng chung cho mọi người, không phải tài khoản riêng của nhóm.
- Không đặt `ZALOPAY_ENABLED=true` thì Payment vẫn chạy, chỉ không có ZaloPay.
- Khởi động lại Payment sau khi sửa `.env`: `.\run.ps1 payment`. Lần chạy đầu Flyway tạo phương thức `ZALOPAY` (migration V003).
- Cần chạy ít nhất: Identity, Catalog, Booking, Payment, Ticketing, API Gateway và Web App (`apps/web`).

### 2. Có cần Tailscale Funnel không?

**Không.** Mỗi thành viên chỉ cần Tailscale như bình thường để vào máy chủ dev (`tickeasy-dev`).

- Payment tự hỏi ZaloPay trạng thái giao dịch mỗi 10 giây, nên đơn vẫn được xác nhận và phát vé sau khoảng 10 đến 25 giây, không cần ZaloPay gọi callback về máy mình.
- Điểm khác duy nhất: sau khi trả tiền, trang của ZaloPay đứng ở "THANH TOÁN THÀNH CÔNG" khoảng hơn 1 phút rồi mới chuyển về Tickeasy. Có thể tự mở `http://localhost:3000/orders/<mã đơn>/payment-result` thay vì chờ.
- Muốn chuyển về ngay thì phải có URL public cho callback. Tự mở trên máy mình (cần quyền bật Funnel của tailnet):

  ```powershell
  tailscale funnel --bg --set-path /api/v1/payments/webhook/zalopay http://127.0.0.1:8080/api/v1/payments/webhook/zalopay
  ```

  Lệnh in ra địa chỉ `https://<tên-máy>.<tailnet>.ts.net/...`; thêm `ZALOPAY_CALLBACK_URL=<địa chỉ đó>` vào `.env` rồi khởi động lại Payment. Lệnh trên chỉ mở đúng đường dẫn callback, các API khác vẫn kín. Tắt: `tailscale funnel --https=443 off`.
- Không dùng URL Funnel của máy người khác: callback sẽ về Payment trên máy họ chứ không phải máy mình.

### 3. Các bước mua vé

1. Mở `http://localhost:3000`, đăng nhập `user@tickeasy.test` / `P@ssw0rd`.
2. Chọn một sự kiện đang bán, ví dụ "Acoustic Đêm Sài Gòn" hoặc "Hòa nhạc Giao hưởng Mùa đông", chọn vé, bấm **Giữ chỗ và tiếp tục**.
3. Điền số điện thoại người nhận, bấm **Tiếp tục**.
4. Ở bước Thanh toán chọn **ZaloPay**, tick đồng ý điều khoản, bấm **Thanh toán bằng ZaloPay**.
5. Trên trang ZaloPay chọn **Thẻ quốc tế** và nhập thẻ ở mục 4. Nếu hiện hộp "Bạn có muốn thanh toán nhanh...", bấm **Tiếp tục thanh toán**.
6. ZaloPay báo "THANH TOÁN THÀNH CÔNG", sau đó chuyển về trang kết quả của Tickeasy: "Thanh toán thành công", vé có trong **Vé của tôi**.

### 4. Thẻ test

| Loại | Số thẻ | Tên chủ thẻ | Hạn / ngày phát hành | CVV / OTP | Ghi chú |
|---|---|---|---|---|---|
| Visa (Thẻ quốc tế) | `4111 1111 1111 1111` | `NGUYEN VAN A` | hạn bất kỳ trong tương lai, ví dụ `12/30` | CVV `123` | **Dùng thẻ này.** Đã chạy được ngày 22/11/2026 |
| ATM nội địa (SBI) | `9704 5400 0000 0062` | `NGUYEN VAN A` | phát hành `10/18` | | Sandbox ZaloPay đang báo "Hệ thống đang có lỗi", giao dịch chuyển thất bại sau vài phút |

Thẻ khác và kịch bản lỗi (hết tiền, thẻ bị khóa...): [tài liệu test của ZaloPay](https://docs.zalopay.vn/docs/developer-tools/test-instructions/testing/).

### 5. Kiểm tra kết quả

- DB `payment`, bảng `payment_transactions`: giao dịch `ZALOPAY` chuyển `PENDING` → `SUCCESS`, có `provider_trans_id` (mã giao dịch ZaloPay).
- Bảng `payment_webhooks`: có dòng `ZALOPAY` khi ZaloPay gọi callback (chỉ khi có URL public ở mục 2).
- Log Payment: `Reconciled ZALOPAY transaction ... as SUCCESS` khi trạng thái được chốt bằng cách hỏi ZaloPay.
- Kiểm thử endpoint callback bằng REST Client: [docs/09-apis/requests/payment/02-post-webhook-zalopay-request.md](docs/09-apis/requests/payment/02-post-webhook-zalopay-request.md).

### 6. Lỗi thường gặp

| Hiện tượng | Nguyên nhân và cách xử lý |
|---|---|
| Không thấy ZaloPay trong danh sách phương thức | Chưa đặt `ZALOPAY_ENABLED=true` hoặc chưa khởi động lại Payment |
| Bấm thanh toán báo lỗi tạo thanh toán | Sai khóa trong `.env`, hoặc máy không ra được Internet tới `sb-openapi.zalopay.vn` |
| Trang ZaloPay đứng lâu ở "THANH TOÁN THÀNH CÔNG" | Bình thường khi không có URL callback public (mục 2); đơn vẫn được xác nhận |
| Đơn ở trạng thái "Đang xác nhận thanh toán với ZaloPay" quá 1 phút | Payment chưa chạy hoặc chạy bằng code cũ; xem log Payment |
| Payment của người khác lỗi khi đọc phương thức `ZALOPAY` | DB dùng chung đã có dòng `ZALOPAY` nhưng máy đó chạy code cũ; pull code mới nhất |

Chưa hỗ trợ: hoàn tiền qua ZaloPay (thuộc sprint 3).
