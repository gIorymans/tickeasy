# Request REST Client theo service

> Mục lục các request HTTP dùng để kiểm tra thủ công API qua Gateway.

Mỗi service có một thư mục riêng, trùng tên service trong `services/`.
Các file giữ đuôi `.md` và nội dung HTTP thuần; chọn language mode **HTTP** để dùng Send Request.

| Service | Hướng dẫn và danh sách request | Số API |
|---|---|---|
| Analytics | [analytics/README.md](analytics/README.md) | 6 |
| Catalog | [catalog/README.md](catalog/README.md) | 46 |
| Identity | [identity/README.md](identity/README.md) | 22 |
| Ticketing | [ticketing/README.md](ticketing/README.md) | 3 |

Quy ước tên file: `<NN>-<method>-<name-api>-request.md`, ví dụ
`01-get-categories-api-request.md`. Đánh số riêng trong từng service, bắt đầu từ `01`,
theo thứ tự API của service đó trong [sprints.md](../sprints.md).
Khi thêm service mới, tạo thư mục tương ứng và bổ sung vào mục lục này.

Số thứ tự phản ánh danh sách API; các bước chuẩn bị dữ liệu và phụ thuộc nằm trong
README của từng service. Tất cả request đi qua Gateway; chỉ dùng dữ liệu dành cho
kiểm tra thủ công và không ghi token hoặc mật khẩu thật vào repo.
