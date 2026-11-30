# Nợ kỹ thuật của hạ tầng kiểm thử

> Ghi lại các khoảng trống của hạ tầng kiểm thử và cổng chất lượng chưa xử lý, kèm cách tái hiện và hướng sửa, để xử lý trong phiên riêng thay vì làm rối phạm vi của một task nghiệp vụ.

---

## 1. Cổng ArchUnit trong pre-commit không chạy luật nào

**1.1. Hiện trạng**

- Phát hiện ngày 2026-11-30 khi commit nhánh `feat/system-parameters-backend`, phạm vi module `libs/tickeasy-common/common-grpc`.
- Hook `architecture-test` trong `.pre-commit-config.yaml` chạy `mvn test -pl libs/tickeasy-common/common-grpc -Dtest=GrpcArchitectureTest`.
- Surefire báo `Tests run: 0` cho `GrpcArchitectureTest` cả khi giữ `-Dtest` lẫn khi bỏ `-Dtest`; build vẫn xanh vì `pom.xml` đặt `failIfNoSpecifiedTests=false`.
- Hệ quả: hai luật `enforce_grpc_adapter_usage` và `no_grpc_in_service_layer` trong `GrpcArchitectureTest` không thực sự được chạy, nên commit vi phạm kiến trúc vẫn có thể đi qua mà không ai biết.
- Classpath đã có `archunit-junit5:1.3.0` (kèm `archunit-junit5-engine`) và JUnit 5.12.2, nên nguyên nhân không phải thiếu engine.

**1.2. Cách tái hiện**

- Chạy `mvn -pl libs/tickeasy-common/common-grpc test` và mở `libs/tickeasy-common/common-grpc/target/surefire-reports/TEST-com.tickeasy.common.grpc.GrpcArchitectureTest.xml`: thuộc tính `tests="0"` dù thời gian chạy vài giây.
- Hoặc commit một thay đổi bất kỳ trong file `.java`: hook `architecture-test` báo `Passed` dù không chạy luật nào.

**1.3. Hướng xử lý dự kiến**

- Xác định nguyên nhân trước khi sửa: khả năng cao do bộ lọc tên class của Surefire áp lên cơ chế tự quét class của ArchUnit engine, hoặc do lệch phiên bản ArchUnit với JUnit Platform hiện dùng.
- Cách kiểm chứng nguyên nhân: tạm thêm một class cố ý vi phạm (ví dụ gọi trực tiếp `AbstractStub` ngoài `BaseGrpcClient` trong một package `..service..`), chạy test bằng JUnit Platform Console và bằng `mvn test`; nếu console bắt lỗi mà Maven không bắt thì lỗi nằm ở cấu hình Surefire.
- Hướng sửa: nâng `archunit.version` hoặc đổi cách chạy test; sau đó sửa hook để không bao giờ xanh khi không có test (bật `failIfNoTests`/`failIfNoSpecifiedTests` cho module này) và kiểm chứng lại bằng class vi phạm tạm thời rồi gỡ bỏ.
- Điều kiện hoàn thành: báo cáo Surefire có đúng 2 test; một vi phạm cố ý làm hook đỏ; gỡ vi phạm thì hook xanh.

**1.4. Mức ưu tiên**

- Không chặn phát hành và không ảnh hưởng nghiệp vụ, nhưng làm mất tác dụng của một cổng chất lượng kiến trúc. Nên xử lý trong một phiên riêng, không gộp vào task tham số hệ thống.

---

## 2. Lỗi đọc file generated của protobuf trên Windows

**2.1. Hiện trạng**

- Trong cùng lần commit ngày 2026-11-30, hook `architecture-test` đỏ một lần với 36 lỗi dạng `error reading .../target/generated-sources/protobuf/java/...java`.
- Đây là lỗi đọc file build artifact của javac, không phải vi phạm luật kiến trúc; chạy lại đúng lệnh hook thì qua.

**2.2. Cách xử lý khi gặp lại**

- Xoá trạng thái build dở của module rồi chạy lại: `mvn -pl libs/tickeasy-common/common-grpc clean test`, sau đó commit lại.
- Nếu lặp lại thường xuyên, cân nhắc loại thư mục `target` khỏi quét virus theo thời gian thực trên Windows.

**2.3. Mức ưu tiên**

- Thấp, chỉ là phiền toái môi trường; ghi lại để lần sau không mất thời gian đoán là lỗi kiến trúc.

---
