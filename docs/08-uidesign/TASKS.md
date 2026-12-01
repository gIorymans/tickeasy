# Task giao diện Web App - Người mua vé

> Danh sách task giao diện Web App cho người mua vé (Guest và Người mua vé). Không gồm màn hình ban tổ chức và quản lý nền tảng.


---

## TASK 01 - KHUNG CHUNG (HEADER, FOOTER, ĐIỀU HƯỚNG)

- [x] **1. Header**
  - [x] Logo về trang chủ
  - [x] Ô tìm kiếm rút gọn ở các trang không phải trang chủ, gửi sang trang Tìm kiếm
  - [x] Guest: nút "Đăng nhập"; người đã đăng nhập: menu tài khoản (Vé của tôi, Đơn hàng, Hồ sơ, Đăng xuất)
  - [x] Biểu tượng chuông thông báo kèm số chưa đọc (chỉ khi đã đăng nhập)
  - [x] Chuyển ngôn ngữ vi/en, giữ nguyên trang đang xem

- [x] **2. Footer**
  - [x] Liên kết Điều khoản sử dụng, Chính sách dữ liệu cá nhân, Chính sách hoàn vé chung
  - [x] Thông tin liên hệ hỗ trợ (đề xuất)
  - [x] Liên kết "Trở thành ban tổ chức" dẫn tới luồng đăng ký BTC (đề xuất, màn hình BTC làm ở task riêng)

- [x] **3. Điều hướng và phiên đăng nhập**
  - [x] Bảo vệ route cần đăng nhập (đặt vé, Vé của tôi, Đơn hàng, Hồ sơ): chuyển sang Đăng nhập và quay lại đúng trang sau khi đăng nhập
  - [x] Xử lý phiên hết hạn hoặc bị thu hồi (đổi mật khẩu, tài khoản bị khóa): đưa về Đăng nhập kèm thông báo lý do
  - [x] Thanh điều hướng dưới cùng trên điện thoại: Khám phá, Tìm kiếm, Vé của tôi, Tài khoản (đề xuất)

- [x] **4. Trang lỗi chung**
  - [x] 404: "Không tìm thấy trang" và nút về trang chủ
  - [x] Lỗi hệ thống: thông báo kèm nút "Thử lại"
  - [x] Báo mất kết nối mạng ở dạng dải thông báo, trừ màn hình vé đã hỗ trợ offline (đề xuất)

---

## TASK 02 - SCREEN HOME

- [x] **1. Tìm kiếm nhanh**
  - [x] Ô tìm kiếm theo từ khóa ngay dưới header
  - [x] Bộ chọn thành phố, ghi nhớ thành phố đã chọn cho lần sau (đề xuất)
  - [x] Gửi tìm kiếm chuyển sang trang Tìm kiếm với bộ lọc tương ứng trên URL

- [ ] **2. Sự kiện nổi bật**
  - [x] Dải poster 16:9 cuộn ngang, trên điện thoại hé lộ một phần poster kế tiếp
  - [ ] Chạm poster mở trang Chi tiết sự kiện
  - [x] Dữ liệu lấy theo cấu hình sự kiện nổi bật của admin (isFeatured)
  - [x] Ẩn cả dải khi không có sự kiện nổi bật

- [x] **3. Danh mục**
  - [x] Dải chip danh mục cuộn ngang, lấy từ danh mục admin cấu hình
  - [x] Chạm chip chuyển sang trang Tìm kiếm đã lọc theo danh mục

- [x] **4. Sắp diễn ra**
  - [x] Danh sách nhóm theo ngày, mỗi dòng gồm khối ngày, poster nhỏ, tên sự kiện, địa điểm · thành phố, "Từ ... ₫"
  - [x] Sự kiện nhiều suất hiển thị ngày suất gần nhất và dòng "+N suất"
  - [x] Trạng thái Hết vé, Tạm dừng bán, Đã hủy hiển thị bằng thẻ trạng thái thay cho giá
  - [x] Lọc theo thành phố đang chọn ở mục 1
  - [x] Tải thêm khi cuộn hoặc nút "Xem thêm"
  - [x] Empty: "Chưa có sự kiện sắp diễn ra tại [thành phố]" và nút đổi thành phố
  - [x] Xử lý tên sự kiện dài (cắt sau 2 dòng) và banner lỗi (khung giữ chỗ trung tính)

- [x] **5. SEO và hiệu năng (đề xuất)**
  - [x] Render phía server, metadata và Open Graph cho trang chủ
  - [x] Ảnh poster tối ưu kích thước, tải lười ngoài khung nhìn đầu tiên

---

## TASK 03 - SCREEN SEARCH


- [x] **1. Bộ lọc**
  - [x] Từ khóa
  - [x] Thành phố
  - [x] Khoảng ngày: chip nhanh (Hôm nay, Cuối tuần này, Tháng này) và bộ chọn ngày tùy ý
  - [x] Danh mục
  - [x] Lọc theo khoảng giá (đề xuất)
  - [x] Điện thoại: bộ lọc nằm trên kết quả, mở bottom sheet khi cần nhiều tùy chọn; desktop: cột trái 3/12

- [x] **2. Kết quả**
  - [x] Dạng dòng lịch diễn giống trang chủ
  - [x] Hiển thị tổng số kết quả
  - [x] Hiển thị các bộ lọc đang bật, gỡ nhanh từng bộ lọc và "Xóa tất cả"
  - [x] Sắp xếp: ngày gần nhất, giá thấp đến cao (đề xuất)
  - [x] Phân trang hoặc tải thêm
  - [x] Empty: "Không tìm thấy sự kiện phù hợp" và nút gỡ bộ lọc

- [x] **3. Đồng bộ URL**
  - [x] Mọi bộ lọc ghi lên query string để chia sẻ link và quay lại đúng kết quả
  - [x] Debounce khi gõ từ khóa, hủy request cũ khi có request mới
  - [x] Gợi ý từ khóa khi gõ (đề xuất)

---

## TASK 04 - SCREEN EVENT DETAIL


- [x] **1. Thông tin chính**
  - [x] Banner 16:9 không chồng chữ; banner lỗi có khung thay thế
  - [x] Tên sự kiện, tên ban tổ chức (luôn cạnh tên sự kiện)
  - [x] Thời gian, địa điểm, địa chỉ, "Từ ... ₫"
  - [x] Thông báo nổi bật khi sự kiện Tạm dừng bán, Đã hủy, Đã kết thúc
  - [x] Thông báo khi chưa mở bán: "Mở bán lúc 10:00, 20/10" (theo saleStartAt) (đề xuất)

- [x] **2. Danh sách suất diễn (đặt trước mô tả)**
  - [x] Mỗi dòng: thứ, ngày, giờ, tình trạng (Còn vé, Sắp hết, Hết vé, Tạm dừng bán, Đã hủy)
  - [x] Suất hết vé hoặc đã hủy vẫn hiển thị, không chọn được, có lý do
  - [x] Nhiều hơn 6 suất thì nhóm theo tháng
  - [x] Chọn suất diễn trước khi bấm "Chọn vé"

- [x] **3. Hạng vé và giá**
  - [x] Danh sách hạng vé: tên, phân khu, giá
  - [x] Giá ưu đãi theo giai đoạn: giá mới, giá gốc gạch ngang, điều kiện kết thúc ("Giá ưu đãi đến 20/10", "Còn 23 vé giá ưu đãi")
  - [x] Ưu đãi mua theo nhóm: hiển thị điều kiện (ví dụ "Mua từ 4 vé giảm 10%")
  - [x] Giới hạn số vé mỗi tài khoản cho sự kiện

- [ ] **4. Nội dung chi tiết**
  - [ ] Mô tả (HTML đã được làm sạch)
  - [x] Quy định sự kiện
  - [x] Chính sách hoàn vé: Không hoàn hoặc bảng mốc thời gian và tỷ lệ hoàn; ghi rõ hoàn 100% khi sự kiện hoặc suất bị hủy
  - [x] FAQ dạng mở/đóng
  - [ ] Bản đồ: ảnh tĩnh, chỉ tải Google Maps khi người dùng chạm; nút "Chỉ đường" mở Google Maps
  - [x] Thông tin ban tổ chức: tên, logo, mô tả (đề xuất)

- [x] **5. Hành động mua vé**
  - [x] Điện thoại: thanh dính đáy 72px gồm giá từ và nút "Chọn vé"; desktop: cột mua vé 4/12 dính theo cuộn
  - [x] Nút vô hiệu kèm lý do khi chưa chọn suất, hết vé, tạm dừng bán, chưa mở bán hoặc đã hủy
  - [x] Guest bấm "Chọn vé": mở luồng đăng nhập rồi quay lại đúng suất diễn đã chọn
  - [x] Đã đăng nhập: vào phòng chờ ảo (nếu sự kiện bật) hoặc bước 1 Chọn vé

- [x] **6. Chia sẻ và SEO (đề xuất)**
  - [x] Nút chia sẻ / sao chép link sự kiện
  - [x] Metadata, Open Graph, dữ liệu có cấu trúc Event

---

## TASK 05 - SCREEN AUTH (ĐĂNG NHẬP, ĐĂNG KÝ, QUÊN MẬT KHẨU)


- [x] **1. Đăng nhập**
  - [x] Đăng nhập bằng email và mật khẩu
  - [x] Đăng nhập bằng Google
  - [x] Lỗi sai thông tin, tài khoản bị khóa (kèm hướng dẫn liên hệ hỗ trợ), tài khoản chưa xác thực email (chuyển sang bước OTP)
  - [x] Quay lại trang trước sau khi đăng nhập (returnUrl), nhất là từ luồng đặt vé
  - [x] Hiện/ẩn mật khẩu
  - [-] CAPTCHA chỉ hiện khi hệ thống phát hiện dấu hiệu bot *(hoãn theo D5 — định hướng phát triển với Turnstile + Redis)*

- [x] **2. Đăng ký**
  - [x] Họ tên, email, mật khẩu, xác nhận mật khẩu; chỉ báo độ mạnh mật khẩu (đề xuất)
  - [x] Bắt buộc chấp thuận Điều khoản sử dụng và Chính sách dữ liệu cá nhân, có link xem nội dung
  - [x] Đăng ký bằng Google
  - [x] Báo lỗi email đã tồn tại kèm link sang Đăng nhập

- [x] **3. Xác thực OTP email**
  - [x] Ô nhập OTP, hỗ trợ dán cả mã
  - [x] Đếm ngược và nút "Gửi lại mã"
  - [x] Báo lỗi mã sai, mã hết hạn, nhập sai quá số lần
  - [x] Kích hoạt tài khoản thành công rồi quay lại returnUrl

- [x] **4. Quên và đặt lại mật khẩu**
  - [x] Nhập email nhận OTP
  - [x] Nhập OTP và mật khẩu mới
  - [x] Thông báo các phiên đăng nhập khác đã bị đăng xuất

---

## TASK 06 - SCREEN WAITING ROOM (PHÒNG CHỜ ẢO)


- [x] **1. Hàng chờ**
  - [x] Tên sự kiện và suất diễn
  - [x] Vị trí trong hàng chờ ("1.284 người trước bạn"), thời gian chờ ước tính cập nhật định kỳ, thanh tiến độ mảnh
  - [x] Câu hướng dẫn "Giữ trang này mở. Tải lại trang có thể làm bạn mất lượt."
  - [x] Đến lượt: chuyển thẳng sang bước 1 Chọn vé

- [x] **2. Ngoại lệ**
  - [x] Sự kiện hết vé hoặc tạm dừng bán trong lúc chờ: thông báo và nút về trang sự kiện
  - [x] Mất kết nối: giữ lượt khi kết nối lại, báo trạng thái đang kết nối lại
  - [x] Mở nhiều tab cùng hàng chờ: báo chỉ một tab được giữ lượt (đề xuất)

---

## TASK 07 - SCREEN BOOKING STEP 1 - CHỌN VÉ


- [x] **1. Khung đặt vé**
  - [x] Chỉ báo 3 bước: 1 Chọn vé, 2 Thông tin, 3 Thanh toán
  - [x] Tên sự kiện, suất diễn đang chọn, nút "Đổi suất diễn"
  - [x] Tóm tắt đơn hàng: điện thoại thu gọn ở thanh dính đáy (chạm để mở); desktop ở cột phải 4/12 dạng cuống vé

- [x] **2. Chọn vé không đánh số (GA)**
  - [x] Bộ chọn số lượng theo hạng vé
  - [x] Khóa nút cộng khi chạm giới hạn mỗi đơn (maxPerOrder) hoặc giới hạn tài khoản (tính cả vé đã mua trước đó), kèm dòng giải thích
  - [x] Hiển thị hạng vé hết vé, chưa mở bán hoặc đã hết thời gian bán

- [x] **3. Chọn ghế (vé có ghế)**
  - [x] Sơ đồ hai tầng: tổng quan phân khu (màu, giá, tình trạng) và lưới ghế khi chạm phân khu
  - [x] Phóng to, thu nhỏ, kéo; ghế tối thiểu 28px trên điện thoại
  - [x] Trạng thái ghế: còn trống, đang chọn, không chọn được (đã bán hoặc người khác đang giữ), không phụ thuộc màu
  - [x] Chú giải trạng thái luôn hiển thị phía trên sơ đồ
  - [x] Cập nhật trạng thái ghế gần thời gian thực (ghế người khác vừa giữ chuyển xám)
  - [x] Kiểm tra ghế lẻ: tô viền ghế bị bỏ trống và báo "Không thể để trống một ghế lẻ: ghế F5"
  - [x] Chế độ chọn ghế bằng danh sách (hàng, ghế, giá) cho bàn phím và trình đọc màn hình
  - [x] Danh sách ghế đã chọn, bỏ chọn từng ghế
  - [x] Kết hợp ghế có số và vé GA trong cùng đơn khi sự kiện có cả hai loại

- [x] **4. Giữ chỗ**
  - [x] Nút "Giữ chỗ và tiếp tục", vô hiệu kèm lý do khi chưa chọn vé ("Chọn ít nhất 1 vé")
  - [x] Trạng thái đang xử lý "Đang giữ chỗ...", chống bấm lặp
  - [x] Xung đột ghế: "Ghế F6 vừa có người chọn. Vui lòng chọn ghế khác.", bỏ ghế đó khỏi lựa chọn và làm mới sơ đồ
  - [x] Hết vé, vượt giới hạn tài khoản, sự kiện vừa tạm dừng bán: báo lỗi cụ thể
  - [x] Giữ chỗ thành công: bắt đầu thanh đếm ngược 10 phút dính dưới header, sang bước 2
  - [x] Đã có phiên giữ chỗ còn hiệu lực cho sự kiện này: hỏi tiếp tục phiên cũ hay hủy để chọn lại (đề xuất)

- [x] **5. Thanh đếm ngược giữ chỗ (dùng chung bước 1 đến 3)**
  - [x] "Đang giữ chỗ cho bạn" và mm:ss, đồng bộ theo giờ máy chủ (expiresAt)
  - [x] Dưới 60 giây chuyển sang nền đỏ
  - [x] aria-live ở mốc 5 phút, 1 phút và khi hết giờ
  - [x] Hết giờ: thay nội dung bằng "Hết thời gian giữ chỗ" và nút "Chọn lại vé"
  - [x] Rời trang khi đang giữ chỗ: hỏi xác nhận; nút "Hủy giữ chỗ" để nhả ghế ngay (đề xuất)
  - [x] Lưu trạng thái luồng đặt vé để tải lại trang không mất phiên giữ chỗ

---

## TASK 08 - SCREEN BOOKING STEP 2 - THÔNG TIN


- [x] **1. Thông tin người nhận vé**
  - [x] Họ tên, email, số điện thoại: điền sẵn từ hồ sơ, sửa được
  - [x] Email và số điện thoại bắt buộc; validate định dạng, lỗi hiển thị dưới trường kèm cách sửa
  - [x] Trường CCCD chỉ hiện khi sự kiện yêu cầu kiểm soát danh tính
  - [x] Ghi chú: email nhận vé và xác nhận đơn, số điện thoại dùng để tìm vé tại cổng
  - [x] Tùy chọn "Cập nhật vào hồ sơ của tôi" (đề xuất)

- [x] **2. Mã giảm giá**
  - [x] Ô nhập mã trong khối tóm tắt đơn hàng, nút "Áp dụng" có trạng thái đang xử lý
  - [x] Mã hợp lệ: hiển thị mã, số tiền giảm và nút gỡ
  - [x] Mỗi đơn chỉ một mã; áp mã khác thì thay mã cũ
  - [x] Báo lỗi cụ thể: mã không tồn tại, chưa đến hoặc đã hết hạn, hết lượt, tài khoản đã dùng, chưa đạt giá trị tối thiểu, không áp dụng cho hạng vé đã chọn, không áp dụng cùng giá ưu đãi
  - [x] Ẩn ô nhập mã khi đơn chỉ gồm vé 0 ₫

- [x] **3. Tóm tắt đơn hàng**
  - [x] Tên sự kiện, suất diễn, danh sách vé (hạng, ghế, giá)
  - [x] Tạm tính, Giảm giá (ưu đãi nhóm, mã giảm giá), Tổng thanh toán; không có dòng phí cộng thêm
  - [x] Tổng tiền lấy từ máy chủ, không tự tính ở client

- [x] **4. Tiếp tục**
  - [x] Nút "Tiếp tục" sang bước 3, quay lại bước 1 vẫn giữ lựa chọn
  - [x] Hiển thị lại chính sách hoàn vé rút gọn trước khi thanh toán (đề xuất)

---

## TASK 09 - SCREEN BOOKING STEP 3 - THANH TOÁN

- [x] **1. Xác nhận đơn**
  - [x] Tóm tắt đơn hàng cuối cùng và thông tin người nhận vé, có link sửa về bước 2
  - [x] Chấp thuận điều khoản mua vé và chính sách hoàn vé của sự kiện

- [x] **2. Phương thức thanh toán**
  - [x] Danh sách phương thức lấy từ API (chỉ phương thức đang bật)
  - [x] Nút "Thanh toán bằng MoMo", trạng thái "Đang tạo thanh toán...", chống bấm lặp
  - [x] Tạo đơn kèm idempotency key để bấm lặp hoặc mạng chập chờn không tạo giao dịch trùng
  - [x] Chuyển hướng sang trang thanh toán MoMo; thanh đếm ngược dừng hiển thị khi đã chuyển

- [x] **3. Lỗi trước khi chuyển sang MoMo**
  - [x] Giữ chỗ vừa hết hạn, giá hoặc mã giảm giá thay đổi, sự kiện bị hủy: báo rõ và hướng dẫn chọn lại
  - [x] Không tạo được giao dịch: cho thử lại trong thời gian giữ chỗ

---

## TASK 10 - SCREEN PAYMENT RESULT (KẾT QUẢ THANH TOÁN)

- [x] **1. Trang chờ xác nhận**
  - [x] Sau khi MoMo chuyển về, không tin tham số redirect; hỏi trạng thái đơn từ máy chủ định kỳ
  - [x] "Đang xác nhận thanh toán với MoMo", không báo thất bại sớm trong thời gian ân hạn 2 đến 3 phút
  - [x] Quá thời gian chờ mà chưa có kết quả: báo đơn đang được xử lý, sẽ gửi email khi có kết quả, kèm link Đơn hàng

- [x] **2. Thành công**
  - [x] Mã đơn hàng kèm nút "Sao chép"
  - [x] Tóm tắt vé đã mua, email đã nhận vé
  - [x] Nút "Xem vé của tôi"; ghi chú QR mở trước giờ diễn 24 giờ
  - [x] Thêm vào lịch (file .ics / Google Calendar) (đề xuất)

- [x] **3. Thất bại hoặc hủy**
  - [x] Báo giao dịch không thành công hoặc đã hủy, ghế đã được nhả
  - [x] Còn thời gian giữ chỗ: nút thanh toán lại; hết thời gian: nút "Chọn lại vé"

- [x] **4. Thanh toán về trễ**
  - [x] Ghế không còn: báo đơn sẽ được hoàn 100% tự động, kèm link theo dõi đơn hàng

---

## TASK 11 - SCREEN MY TICKETS (VÉ CỦA TÔI)


- [x] **1. Danh sách vé**
  - [x] Hai tab Sắp tới và Đã qua
  - [x] Sắp tới xếp theo giờ diễn gần nhất; vé diễn trong 24 giờ tới nằm trên cùng kèm lối tắt "Mở mã QR"
  - [x] Thẻ vé dạng cuống vé: tên sự kiện, ngày giờ, địa điểm, hạng vé, khu, hàng, ghế, thẻ trạng thái
  - [x] Thẻ trạng thái: Hợp lệ, Chưa mở QR, Đã sử dụng, Đã hủy, Đã hoàn tiền
  - [x] Vé thuộc sự kiện vừa đổi giờ hoặc địa điểm: hiển thị thông báo thay đổi phía trên thẻ
  - [x] Vé thuộc suất bị hủy: thông báo hủy kèm tình trạng hoàn tiền
  - [x] Nhóm nhiều vé cùng đơn và cùng suất diễn (đề xuất)
  - [x] Empty: "Bạn chưa có vé nào" và nút "Tìm sự kiện"

- [ ] **2. Ví vé offline**
  - [x] Lưu vé và khóa QR của vé sắp tới vào thiết bị (idb-keyval + service worker)
  - [ ] Mở được danh sách vé và QR khi mất mạng, kèm dòng "Bạn đang offline"
  - [x] Xóa dữ liệu vé offline khi đăng xuất

---

## TASK 12 - SCREEN TICKET DETAIL (CHI TIẾT VÉ VÀ QR ĐỘNG)


- [x] **1. Khung QR động**
  - [x] Nằm trên cùng, thấy ngay không cần cuộn; QR đen trên trắng, cạnh tối thiểu 280px trên điện thoại
  - [x] Sinh mã tại client từ qrKey theo chu kỳ 30 giây, đồng bộ theo serverTime; viền khung đổi màu theo bước
  - [x] "Mã đổi sau 12 giây" và mã vé; đổi mã tức thì, không hiệu ứng mờ
  - [x] Offline: "Bạn đang offline. Mã vẫn dùng được."
  - [x] Tăng độ sáng / giữ màn hình sáng khi đang hiển thị QR (Wake Lock API) (đề xuất)
  - [x] Không ghi log qrKey

- [x] **2. Trạng thái thay cho QR**
  - [x] LOCKED: "Mã QR mở lúc 19:30, 17/10"
  - [x] USED: Đã sử dụng kèm thời điểm soát vé
  - [x] EXPIRED: Hết hạn
  - [x] VOIDED: Đã hủy hoặc Đã hoàn tiền
  - [x] Lỗi không tìm thấy vé, không có quyền xem vé

- [x] **3. Thông tin vé**
  - [x] Suất diễn, địa điểm, hạng vé, khu, hàng, ghế, cổng vào, mã vé, mã đơn hàng (sao chép được)
  - [x] Tên người nhận vé, số điện thoại đã che một phần
  - [x] Hướng dẫn vào cổng, giờ mở soát vé
  - [x] Nút chỉ đường đến địa điểm (đề xuất)

- [x] **4. Hủy vé**
  - [x] Chính sách hủy vé của sự kiện
  - [x] Nút "Yêu cầu hủy vé" chỉ hiện khi vé còn hợp lệ và chính sách cho phép; ẩn hoặc kèm lý do khi không được hủy

---

## TASK 13 - SCREEN CANCEL TICKET (YÊU CẦU HỦY VÉ)

- [x] **1. Xem trước số tiền hoàn**
  - [x] Hủy theo cả đơn: liệt kê mọi vé trong đơn sẽ bị hủy, không hủy riêng từng vé
  - [x] Số tiền đã trả, tỷ lệ hoàn theo mốc thời gian hiện tại, số tiền được hoàn (tính trên số tiền thực trả, do máy chủ trả về)
  - [x] Mốc tiếp theo tỷ lệ hoàn sẽ giảm (đề xuất)
  - [x] Lưu ý: mã giảm giá đã dùng không được hoàn lượt
  - [x] Chính sách Không hoàn hoặc đã qua mốc cuối: không cho gửi yêu cầu, giải thích lý do

- [x] **2. Xác nhận**
  - [x] Hộp xác nhận nêu rõ vé sẽ mất hiệu lực ngay và không khôi phục được
  - [x] Trạng thái đang xử lý, chống gửi lặp
  - [x] Kết quả: vé chuyển Đã hủy, tiền hoàn về MoMo; hiển thị trạng thái hoàn tiền (Đang hoàn, Đã hoàn, Thất bại)

---

## TASK 14 - SCREEN ORDERS (LỊCH SỬ VÀ CHI TIẾT ĐƠN HÀNG)

- [x] **1. Lịch sử đơn hàng**
  - [x] Danh sách: mã đơn, sự kiện, suất diễn, ngày đặt, tổng tiền, trạng thái (Chờ thanh toán, Đã thanh toán, Đã hủy, Đã hoàn tiền)
  - [x] Lọc theo trạng thái (đề xuất)
  - [x] Phân trang; empty kèm nút "Tìm sự kiện"

- [x] **2. Chi tiết đơn hàng**
  - [x] Mã đơn (sao chép được), thời điểm đặt và thanh toán, phương thức thanh toán, mã giao dịch
  - [x] Danh sách vé: hạng, ghế, giá niêm yết, giá bán, giảm giá phân bổ, giá thực trả, trạng thái từng vé; link sang chi tiết vé
  - [x] Tạm tính, giảm giá, tổng thanh toán
  - [x] Thông tin người nhận vé
  - [x] Lịch sử hoàn tiền: số tiền, lý do (hủy vé, sự kiện bị hủy, thanh toán về trễ), trạng thái, thời điểm
  - [x] Đơn Chờ thanh toán còn hạn: nút tiếp tục thanh toán (đề xuất)
  - [x] Gửi lại email vé (đề xuất)

---

## TASK 15 - SCREEN PROFILE (HỒ SƠ VÀ BẢO MẬT TÀI KHOẢN)


- [x] **1. Hồ sơ cá nhân**
  - [x] Ảnh đại diện (tải lên, đổi, xóa), tên hiển thị, họ tên
  - [x] Số điện thoại: thêm, đổi, xác minh bằng OTP SMS
  - [x] Ngôn ngữ ưa thích (đề xuất)

- [x] **2. Bảo mật**
  - [x] Đổi mật khẩu; tài khoản Google đặt thêm mật khẩu
  - [x] Đổi email: xác thực OTP email mới
  - [x] Thông báo các phiên khác bị đăng xuất sau khi đổi mật khẩu
  - [x] Hiển thị phương thức đăng nhập đã liên kết (Email, Google)

- [x] **3. Xóa tài khoản**
  - [x] Hiển thị hậu quả: dữ liệu ẩn danh hóa, không đăng nhập được nữa
  - [x] Kiểm tra ràng buộc và liệt kê việc cần xử lý trước: vé hợp lệ của suất chưa diễn ra, yêu cầu hoàn tiền đang xử lý, là Người đại diện tổ chức
  - [x] Xác thực lại bằng OTP email trước khi xóa

---

## TASK 16 - SCREEN NOTIFICATIONS (THÔNG BÁO)


- [x] **1. Danh sách thông báo**
  - [x] Popover từ chuông trên desktop, trang riêng trên điện thoại
  - [x] Loại: đơn hàng, thay đổi sự kiện, nhắc lịch 24 giờ, hoàn tiền, thông báo từ ban tổ chức
  - [x] Chưa đọc / đã đọc; đánh dấu một hoặc tất cả là đã đọc
  - [x] Chạm thông báo đi tới trang liên quan (vé, đơn hàng, sự kiện)
  - [x] Phân trang; empty "Chưa có thông báo"
