## Tài khoản test (môi trường dev)

Mật khẩu chung: `P@ssw0rd`.

| Email | Vai trò |
|---|---|
| `admin@tickeasy.test` | Quản lý nền tảng (`PLATFORM_ADMIN`) |
| `rep@tickeasy.test` | Quản lý tổ chức (`ORG_MANAGER`) |
| `manager@tickeasy.test` | Quản lý tổ chức (`ORG_MANAGER`) |
| `event-manager@tickeasy.test` | Nhân viên quản lý sự kiện (`EVENT_MANAGER`) |
| `checker@tickeasy.test` | Nhân viên soát vé (`CHECKIN_STAFF`) |
| `other-org-owner@tickeasy.test` | Quản lý của một tổ chức khác (`ORG_MANAGER`)|
| `user@tickeasy.test`, `test@tickeasy.test`, `other-user@tickeasy.test` | Người mua vé |
| `org@tickeasy.test`, `other-org@tickeasy.test`, `invitee@tickeasy.test` | Chưa thuộc tổ chức nào|

## Kiểm thử thanh toán ZaloPay (sandbox)

Thanh toán thật đi qua ZaloPay sandbox;

### 1. Cấu hình

Thêm vào file `.env`:

```properties
ZALOPAY_ENABLED=true
ZALOPAY_APP_ID=2554
ZALOPAY_KEY1=sdngKKJmqEMzvh5QQcdD2A9XBSKUNaYn
ZALOPAY_KEY2=trMrHtvjo6myautxDUiAcYsVtaeQ8nhf
```



### 2. Thẻ test

| Loại | Số thẻ | Tên chủ thẻ | Hạn / ngày phát hành | CVV / OTP | Ghi chú |
|---|---|---|---|---|---|
| Visa (Thẻ quốc tế) | `4111 1111 1111 1111` | `NGUYEN VAN A` | hạn bất kỳ trong tương lai, ví dụ `12/30` | CVV `123` | **Dùng thẻ này.** Đã chạy được |
| ATM nội địa (SBI) | `9704 5400 0000 0062` | `NGUYEN VAN A` | phát hành `10/18` | | Sandbox ZaloPay đang báo "Hệ thống đang có lỗi", giao dịch chuyển thất bại sau vài phút |


### 3. Lỗi thường gặp

| Hiện tượng | Nguyên nhân và cách xử lý |
|---|---|
| Không thấy ZaloPay trong danh sách phương thức | Chưa đặt `ZALOPAY_ENABLED=true` hoặc chưa khởi động lại Payment |
| Bấm thanh toán báo lỗi tạo thanh toán | Sai khóa trong `.env`, hoặc máy không ra được Internet tới `sb-openapi.zalopay.vn` |
| Trang ZaloPay đứng lâu ở "THANH TOÁN THÀNH CÔNG" | Bình thường khi không có URL callback public (mục 2); đơn vẫn được xác nhận |
| Đơn ở trạng thái "Đang xác nhận thanh toán với ZaloPay" quá 1 phút | Payment chưa chạy hoặc chạy bằng code cũ; xem log Payment |
| Payment của người khác lỗi khi đọc phương thức `ZALOPAY` | DB dùng chung đã có dòng `ZALOPAY` nhưng máy đó chạy code cũ; pull code mới nhất |
