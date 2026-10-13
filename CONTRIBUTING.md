# Hướng dẫn đóng góp (Contributing Guide) cho Tickeasy

## 1. Cài đặt môi trường
Dự án sử dụng `pre-commit` để đảm bảo chất lượng code trước khi commit.

### Cài đặt pre-commit
Yêu cầu: Python cài sẵn trên máy (hoặc dùng pipx).
```bash
pip install pre-commit
pre-commit install
```
Sau khi cài đặt, pre-commit sẽ tự động chạy (checkstyle, end-of-file, trailing whitespace...) mỗi khi bạn tạo một commit mới.

## 2. Quy trình làm việc (Branching Strategy)
- `main`: Nhánh production. Code ở đây luôn deploy được.
- `develop`: Nhánh integration (phát triển chính). Mọi PR từ feature branch đều merge vào đây.
- `feature/<name>`: Dùng để phát triển tính năng mới.
- `bugfix/<name>`: Dùng để fix bug.

## 3. Quy chuẩn Commit Message
Sử dụng **Conventional Commits**:
- `feat:`: Thêm một tính năng mới.
- `fix:`: Sửa một bug.
- `chore:`: Các công việc bảo trì (cập nhật dependency, setup project...).
- `docs:`: Thay đổi tài liệu.
- `refactor:`: Cấu trúc lại code nhưng không làm thay đổi logic hoạt động.
- `test:`: Thêm hoặc sửa test.

Ví dụ: `feat(payment): add MoMo gateway integration`

## 4. Hướng dẫn Build
Dự án được cấu trúc theo dạng Maven mono-repo.

Build toàn bộ dự án:
```bash
mvn clean package -DskipTests
```

Build một service cụ thể cùng với các dependencies (ví dụ `libs/tickeasy-common`):
```bash
mvn -pl services/api-gateway -am clean package
```

## 5. Port Assignment
Để tránh xung đột khi chạy local, các service sử dụng cổng theo bảng sau:

| Service | HTTP Port | gRPC Port |
|---------|-----------|-----------|
| api-gateway | 8080 | N/A |
| identity-service | 8081 | 9091 |
| catalog-service | 8082 | 9092 |
| booking-service | 8083 | 9093 |
| payment-service | 8084 | 9094 |
| ticketing-service | 8085 | 9095 |
| analytics-service | 8086 | 9096 |
| notification-service| 8087 | 9097 |
