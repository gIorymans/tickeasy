# Báo cáo kiểm thử: <Phạm vi> - Sprint <n>

> Kết quả kiểm thử <phạm vi> trong sprint <n>. Copy file này thành `s<sprint>-<phạm vi>.md` (ví dụ `s1-identity.md`), điền số liệu thật, xóa mục và dòng không dùng.

---

## 1. Thông tin chung

| Mục | Giá trị |
|---|---|
| Ngày tạo báo cáo | YYYY-MM-DD |
| Ngày chạy test | YYYY-MM-DD |
| Sprint | Sprint <n> |
| Người thực hiện | |
| Phạm vi | Service, API hoặc luồng được test |
| Phiên bản | Branch `<tên>`, commit `<hash>` |
| Môi trường | Local hoặc `tickeasy-dev`; cấu hình máy chạy test và máy chủ |

---

## 2. Phương thức và công cụ

| Loại test | Phương thức | Công cụ | Đối tượng |
|---|---|---|---|
| Unit | Test logic nghiệp vụ, mock phụ thuộc ngoài | JUnit 5, Mockito | |
| Integration | Chạy service với hạ tầng thật trong container | Spring Boot Test, Testcontainers | |
| End to End | Chạy luồng người dùng qua giao diện và API thật | Playwright, Flutter `integration_test` | |
| Load | Tạo tải theo kịch bản, đo độ trễ, tỷ lệ lỗi và tài nguyên | k6, SigNoz | |

---

## 3. Kết quả unit, integration, end to end

| Loại test | Tổng ca | Đạt | Lỗi | Bỏ qua | Coverage | Thời gian chạy |
|---|---|---|---|---|---|---|
| Unit | | | | | % | |
| Integration | | | | | % | |
| End to End | | | | | | |

**3.1. Ca lỗi**

| Mã ca | Mô tả | Nguyên nhân | Xử lý |
|---|---|---|---|
| | | | Đã sửa / Đang sửa / Chấp nhận |

---

## 4. Kết quả load test

**4.1. Kịch bản**

| Kịch bản | Endpoint | Mô hình tải | Thời lượng | Dữ liệu | NFR |
|---|---|---|---|---|---|
| | | RPS hoặc VU, ramp-up | | Số sự kiện, vé, tài khoản | NFR0x |

**4.2. Số liệu**

| Kịch bản | Tổng request | RPS đạt | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Tỷ lệ lỗi | Mục tiêu | Kết quả |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | % | | Đạt / Không đạt |

**4.3. Tài nguyên**

| Thành phần | CPU max | Heap max | Connection pool max | Ghi chú |
|---|---|---|---|---|
| | % | % | % | |

**4.4. Toàn vẹn dữ liệu**

Chỉ điền cho kịch bản gắn NFR03 hoặc NFR05.

| Chỉ số | Kỳ vọng | Thực tế | Kết quả |
|---|---|---|---|
| Số vé bán ra so với tồn kho ban đầu | Không vượt | | Đạt / Không đạt |
| Số vé phát trùng cho một thanh toán | 0 | | Đạt / Không đạt |

---

## 5. Kết luận

- Kết quả: đạt hoặc không đạt, nêu NFR không đạt và số liệu chênh lệch.
- Việc cần làm tiếp: lỗi tồn đọng, tối ưu, chạy lại.
- Tài liệu đính kèm: file kết quả k6, link dashboard SigNoz, log test.
