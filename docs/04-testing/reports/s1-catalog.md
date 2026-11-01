# Báo cáo kiểm thử Catalog — Sprint 1

**Ngày kiểm thử: 31/10/2026–01/11/2026 · Unit/integration: local; load: ứng dụng local + hạ tầng EC2 dev.**

**Kết luận: Unit test đạt; NFR01 chưa được chứng minh trên dev, integration cần chạy lại sau sửa serializer cache và phần chọn giá chưa được triển khai.**

## Kết quả

| Loại kiểm thử | Tổng ca | Đạt | Sai kỳ vọng | Lỗi thực thi | Bỏ qua | Tỷ lệ đạt | Thời gian test |
|---|---:|---:|---:|---:|---:|---:|---:|
| Unit | 55 | 55 | 0 | 0 | 0 | 100% | 18,134 giây |
| Integration | 8 | 6 | 1 | 1 | 0 | 75% | 76,865 giây |

**Chi tiết unit**

| Nhóm kiểm tra | Tổng ca | Đạt | Thời gian |
|---|---:|---:|---:|
| Tính phí | 9 | 9 | 0,130 giây |
| Cấu hình ưu đãi và giảm nhóm | 12 | 12 | 0,046 giây |
| Cơ chế cache | 11 | 11 | 9,947 giây |
| Truy vấn tìm kiếm | 5 | 5 | 0,509 giây |
| Đọc sự kiện công khai | 10 | 10 | 6,489 giây |
| Sửa cấu hình vé, ưu đãi và khu vực | 4 | 4 | 0,899 giây |
| Sơ đồ ghế | 4 | 4 | 0,114 giây |

**Chi tiết integration**

| Nhóm kiểm tra | Tổng ca | Đạt | Chưa đạt |
|---|---:|---:|---:|
| Lưu, đồng bộ và tìm kiếm sự kiện | 4 | 4 | 0 |
| Đọc cache, xóa cache và đọc đồng thời | 3 | 1 | 2 |
| Chặn cập nhật từ dữ liệu phiên bản cũ | 1 | 1 | 0 |

Hai ca chưa đạt: đọc lại cache gặp lỗi chuyển đổi dữ liệu; đọc đồng thời gọi MongoDB **2 lần**, kỳ vọng **1 lần**. Ca xóa cache sau khi sửa sự kiện đã đạt.

Unit chạy lại lúc **23:21**, sau khi giảm từ 105 xuống 55 ca. Integration chạy lúc **22:48**, dùng MongoDB, Elasticsearch và Redis thật; chưa chạy lại trong đợt rút gọn. Các thời điểm thuộc ngày 31/10/2026, giờ Việt Nam.

Thời gian trên là thời gian các bộ test, không phải độ trễ API. Toàn bộ lệnh build và test mất khoảng **1 phút 4 giây** cho unit, **1 phút 46 giây** cho integration.

## Nội dung đã đạt

- Tính phí nền tảng, phí cổng dự kiến và số tiền ban tổ chức nhận.
- Từ chối khoảng ưu đãi chồng nhau khi tạo/sửa; cho phép hai khoảng tiếp giáp.
- Tạo/sửa sự kiện và tìm kiếm theo từ khóa, thành phố, ngày, danh mục.
- Xóa cache khi sửa sự kiện, lần đọc tiếp theo trả nội dung mới.

## Việc còn lại

- **Redis:** lỗi serializer đã được sửa và xác nhận cache hit với Redis dev thật; đợt bổ sung có 56 unit test đạt. Suite integration chưa chạy lại thành công do Docker Desktop không hoạt động. Khi có tải vẫn xuất hiện Redis command timeout/bypass, khác với lỗi serializer cũ; xem [báo cáo chuẩn bị](s1-catalog-load-preflight.md) và [báo cáo load](s1-catalog-load.md).
- **Chọn giá và giảm nhóm:** chưa có logic áp dụng theo thời điểm, lượng vé đã bán và số vé trong đơn, nên chưa thể kiểm chứng tự động.
- **Tải cao:** đã chạy smoke, khảo sát và baseline 5 phút/API ngày 01/11; chưa chứng minh 1.000 RPS/API. Baseline 10 RPS có p95 list/suggestions/detail lần lượt 291,92 / 114,32 / 344,81 ms, không lỗi HTTP/drop. Các mức tải cao hơn có timeout/drop nên dừng tăng; số liệu, CSV và bằng chứng ở [báo cáo load test](s1-catalog-load.md). Chưa đánh dấu đạt NFR01.
