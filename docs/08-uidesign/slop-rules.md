# SLOPRULES

Các mẫu giao diện "AI làm" bị cấm trong Web App người mua vé. Khu vực Quản lý nền tảng áp dụng cùng danh sách này, trừ các ngoại lệ ghi trong mục Do's and Don'ts của [ADMIN_DESIGN.md](ADMIN_DESIGN.md).
**Bố cục**
- Hero khổng lồ kèm khẩu hiệu quảng cáo chung chung.
- Mọi khu vực đều là thẻ bo tròn giống hệt nhau, cùng đổ bóng xám.
- Bento grid; lưới thẻ đồng đều làm bố cục duy nhất.
- Sidebar dashboard, bố cục SaaS mẫu cho trang người mua.
- Section kiểu landing page: tính năng 3 cột có icon, "cách hoạt động", lời chứng thực, tường logo, dải CTA cuối trang.
- Căn giữa đoạn văn dài; khoảng đệm dọc khổng lồ giống nhau cho mọi section.
- Footer độn liên kết không tồn tại.
- Giấu thông tin quyết định mua (chính sách hoàn vé, giới hạn số vé) trong accordion.

**Màu và chất liệu**
- Nền kem + chữ serif + màu đất nung.
- Nền đen + một màu nhấn chói, neon.
- Gradient tím/xanh, chữ gradient, glow, glassmorphism, kính mờ.
- Khối màu loang, quả cầu mờ, mesh gradient, nền chấm lưới, lớp nhiễu hạt.
- Tô màu nhấn hoặc gradient cho một từ trong tiêu đề.
- Viền màu dày bên trái cho thẻ hoặc khối thông báo.
- Rải màu nhấn lên viền, icon, chữ, nền section; nhiều hơn một nút màu nhấn trên một màn hình.
- Dùng màu ngữ nghĩa để trang trí.
- Bo góc từ 12px trở lên; vừa viền vừa bóng vừa nền trên cùng một phần tử.
- Màu, font, bo góc, khoảng cách không có trong DESIGN.md.

**Chữ**
- Nhãn IN HOA giãn chữ đặt trên mọi tiêu đề.
- Tiêu đề cột bảng IN HOA; nút IN HOA.
- Giữ font mặc định của template (Geist, Inter); serif hiển thị để tạo vẻ "cao cấp".
- Font ngoài design system của khu vực (DESIGN.md: Plus Jakarta Sans, JetBrains Mono; ADMIN_DESIGN.md: IBM Plex Sans, IBM Plex Mono), kể cả Be Vietnam Pro, Montserrat, Roboto, Poppins, Manrope, Space Grotesk.
- Line-height tiêu đề dưới 1,2 (cắt dấu tiếng Việt).
- Số lớn trang trí ("10K+", "99%").

**Thành phần và trang trí**
- Đánh số 01/02/03 khi nội dung không phải chuỗi bước.
- Icon trong ô tròn hoặc vuông màu đặt trên mỗi tiêu đề; icon trang trí không có chức năng.
- Emoji làm icon, emoji trong nút và tiêu đề; trộn nhiều bộ icon.
- Badge "Mới", "Hot", "Bán chạy", "Xu hướng" không gắn với quy tắc dữ liệu.
- Trạng thái chỉ thể hiện bằng màu hoặc chấm màu.
- Tim, chia sẻ, bookmark hay tính năng khác ngoài yêu cầu.
- Tooltip và icon "i" khắp nơi; toast cho mọi thao tác; breadcrumb trên mọi trang.
- Hình cuống vé, răng cưa dùng làm trang trí cho thứ không phải vé.
- Hình 3D, người isometric, ảnh stock đám đông, hình minh họa trang trí.
- Chữ, lớp gradient, nút đặt chồng lên banner sự kiện.
- Khối trang trí không có mục đích.

**Chuyển động**
- Fade-in, trượt lên ở mọi section khi cuộn.
- Parallax, chuyển động theo con trỏ, thẻ nhấc lên khi hover.
- Skeleton có ánh sáng chạy; spinner ở mọi chỗ.
- Đồng hồ lật số, hiệu ứng nhịp tim khi sắp hết giờ; chuyển cảnh khi đổi mã QR.
- Lottie và animation trang trí.
- Bỏ qua `prefers-reduced-motion`.

**Câu chữ**
- Khẩu hiệu rỗng: "Trải nghiệm đỉnh cao", "Khám phá thế giới sự kiện".
- Bộ ba nhịp điệu ("Nhanh. An toàn. Tiện lợi."), "Không chỉ... mà còn...", lạm dụng gạch ngang dài và dấu chấm than.
- Số liệu giả, đánh giá giả, lời chứng thực bịa.
- Lorem ipsum, tên sự kiện mẫu, ảnh placeholder đẹp.
- Trộn tiếng Việt và tiếng Anh trên một màn hình ("Book ngay", "Sold out").
- Nút mơ hồ: "Khám phá ngay", "Bắt đầu", "Tìm hiểu thêm".
- Lỗi chung chung: "Đã có lỗi xảy ra".

**Dữ liệu**
- Thiết kế chỉ với nội dung mẫu đẹp, không chịu được dữ liệu thực tế: tên sự kiện 120 ký tự có dấu, 0 hoặc 50 kết quả, 20 suất diễn, 12 hạng vé, giá 10.000.000 ₫, hết vé, tạm dừng bán, đã hủy, banner thiếu hoặc sai tỷ lệ, offline.
