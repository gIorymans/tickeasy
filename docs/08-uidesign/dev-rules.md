1. Tách component khi cần thiết: Không viết toàn bộ màn hình vào một component lớn. Tách các phần có chức năng độc lập hoặc được sử dụng nhiều lần.
2. Responsive bắt buộc: Giao diện phải hoạt động tốt trên điện thoại, tablet và desktop; không tràn nội dung hoặc xuất hiện thanh cuộn ngang ngoài chủ đích.
3. Thống nhất ngôn ngữ giao diện: Dùng ngôn ngữ được chỉ định cho toàn bộ nội dung, thông báo lỗi và placeholder; không trộn tiếng Việt và tiếng Anh tùy tiện.
4. Tuân thủ design system: Sử dụng thống nhất màu sắc, font chữ, spacing, bo góc và component đã quy định; không tự ý tạo phong cách mới.
5. Không lặp mã: Tái sử dụng component, hook và hàm xử lý khi có cùng mục đích; không sao chép nguyên khối rồi sửa từng bản.
6. Tách logic khỏi giao diện: Không nhồi logic nghiệp vụ hoặc gọi API trực tiếp vào phần JSX; tổ chức thành hook, service hoặc hàm riêng khi cần.
7. Đầy đủ trạng thái: Các khu vực có dữ liệu bất đồng bộ phải xử lý loading, empty và error; thao tác gửi dữ liệu phải có trạng thái đang xử lý.
8. Không để tương tác giả: Nút, liên kết, bộ lọc và form phải hoạt động đúng yêu cầu; phần chưa triển khai phải được thể hiện rõ.
9. Form có validation: Kiểm tra dữ liệu đầu vào, hiển thị lỗi dễ hiểu tại vị trí phù hợp và ngăn gửi lặp khi đang xử lý.
10. Hỗ trợ nội dung thực tế: Xử lý tên dài, văn bản dài, ảnh lỗi và dữ liệu thiếu mà không làm vỡ bố cục.
11. HTML đúng ngữ nghĩa: Dùng button cho hành động, a cho điều hướng và label cho trường nhập; hỗ trợ bàn phím và hiển thị focus.
12. Không hardcode dữ liệu nghiệp vụ: Không cố định ID, thông tin tài khoản hoặc dữ liệu API trong component. Dữ liệu mock phải được tách riêng.
13. Quy ước mã nguồn thống nhất: Tên biến, hàm, component và comment viết bằng tiếng Anh; tuân thủ cấu trúc thư mục, linter và formatter của dự án.
Không che lỗi để hoàn thành: Không tùy tiện dùng any, tắt lint, bỏ kiểm tra kiểu hoặc nuốt lỗi.