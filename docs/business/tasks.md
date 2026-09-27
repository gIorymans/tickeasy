# Danh sách nghiệp vụ cần làm rõ

> Tổng hợp các điểm nghiệp vụ trong Software Requirements Specification (v1.0.1) còn mô tả ở mức yêu cầu chức năng nhưng chưa có quy tắc chi tiết đứng sau. Dùng làm đầu vào để team phân tích và chốt lại nghiệp vụ trước khi thiết kế chi tiết.

---

## 1. Dòng tiền và phí

**1.1. Mốc kết thúc sự kiện để quyết toán**

Mục 1 quy định Tickeasy giữ tiền đến khi sự kiện kết thúc. Với sự kiện có nhiều suất diễn (FR15), cần chốt mốc này là kết thúc suất diễn cuối cùng, hay từng suất được tính tiền và quyết toán riêng.

**1.2. Thời điểm kích hoạt quyết toán**

FR28 và FR32 chưa nêu rõ báo cáo quyết toán được tạo tự động sau một khoảng thời gian cố định kể từ khi sự kiện kết thúc, hay do admin chủ động thực hiện. Cũng cần xác định có khoảng đệm (buffer) để chờ xử lý các yêu cầu hoàn vé phát sinh muộn hay không.

**1.3. Phần lỗ phí giao dịch khi hoàn phí dịch vụ**

BR07 yêu cầu phí dịch vụ luôn được hoàn đầy đủ kể cả khi người mua tự yêu cầu hoàn vé. Cần làm rõ ai chịu phần phí giao dịch MoMo mà Tickeasy đã trả trước đó cho giao dịch bị hoàn này.

**1.4. Cấp độ cấu hình phí dịch vụ**

BR09 cho phép người mua hoặc ban tổ chức chịu phí tùy cấu hình, và FR31 cho phép cấu hình phí theo từng ban tổ chức. Cần chốt cấu hình này áp dụng ở cấp nào: toàn nền tảng, theo ban tổ chức, theo từng sự kiện, hay theo từng hạng vé, và ai được phép thay đổi sau khi sự kiện đã mở bán.

**1.5. Hóa đơn điện tử**

Tài liệu chưa đề cập đến nghiệp vụ xuất hóa đơn điện tử cho người mua vé hoặc cho ban tổ chức theo quy định hiện hành. Cần xác định đây có phải là yêu cầu bắt buộc trong phạm vi dự án hay không.

---

## 2. Tài khoản và phân quyền

**2.1. Quy trình duyệt hồ sơ ban tổ chức**

FR03 yêu cầu ban tổ chức nộp thông tin pháp lý và tài khoản nhận tiền để đăng ký, nhưng chưa mô tả tiêu chí duyệt, người chịu trách nhiệm duyệt, thời gian xử lý, và luồng xử lý khi hồ sơ bị từ chối hoặc cần bổ sung.

**2.2. Ma trận quyền giữa các vai trò trong ban tổ chức**

FR04 chỉ liệt kê tên các vai trò (Quản lý tổ chức, Nhân viên quản lý sự kiện, Nhân viên soát vé) mà chưa có bảng quyền chi tiết, ví dụ ai được tạo sự kiện, ai được xem báo cáo tài chính, ai được mời thêm nhân sự vào tổ chức.

**2.3. Quan hệ nhiều-nhiều giữa tài khoản và tổ chức**

Cần làm rõ một tổ chức có thể có nhiều Quản lý tổ chức hay không, và một tài khoản có thể vừa là người mua vé vừa thuộc về nhiều ban tổ chức khác nhau hay không.

**2.4. Bắt buộc đăng ký tài khoản để mua vé**

Cần xác định người dùng có bắt buộc tạo tài khoản mới mua được vé hay có thể checkout dưới dạng khách, vì điều này ảnh hưởng trực tiếp đến cách áp dụng giới hạn số vé theo tài khoản ở BR03.

---

## 3. Đặt vé, giữ chỗ và thanh toán

**3.1. Thời điểm nhả giữ chỗ trước hạn**

BR01 quy định giữ chỗ trong 10 phút. Cần làm rõ nếu người dùng rời trang hoặc đóng phiên giữa chừng, ghế có được nhả sớm hơn mốc 10 phút hay không, và nếu quay lại trong thời gian còn hiệu lực thì có tiếp tục giữ được ghế cũ hay không.

**3.2. Phạm vi áp dụng giới hạn số vé mỗi tài khoản**

BR03 quy định giới hạn số vé mỗi tài khoản cho mỗi sự kiện, mặc định 4. Cần chốt giới hạn này tính tổng trên toàn bộ sự kiện hay tính riêng theo từng hạng vé.

**3.3. Xử lý ghế trong lúc chờ kết quả thanh toán**

BR05 mô tả cách xử lý khi kết quả thanh toán về sau khi giữ chỗ đã hết hạn. Cần làm rõ thêm trong lúc giao dịch đang ở trạng thái chờ kết quả (chưa hết hạn giữ chỗ, chưa có phản hồi từ MoMo), ghế hoặc số lượng đó có được coi là còn trống để bán cho người khác hay phải chờ có kết quả thanh toán trước.

**3.4. Phương thức thanh toán ngoài MoMo**

FR11 hiện chỉ mô tả thanh toán qua MoMo. Cần xác định có cần hỗ trợ thêm phương thức khác (ví điện tử khác, chuyển khoản ngân hàng, thẻ quốc tế cho sự kiện có khách nước ngoài) hay không.

**3.5. Mã giảm giá và ưu đãi**

Tài liệu chưa đề cập đến nghiệp vụ mã giảm giá, voucher, hoặc giá ưu đãi theo giai đoạn (early bird). Cần xác định đây có nằm trong phạm vi dự án hay không.

**3.6. Cơ chế chống nghẽn khi mở bán quy mô lớn**

Với sự kiện quy mô đến 50.000 người, ngoài CAPTCHA khi phát hiện bot (NFR06), cần xác định có cần thêm cơ chế phòng chờ ảo (virtual queue) khi mở bán vé số lượng lớn cùng lúc hay không.

---

## 4. Hoàn vé

**4.1. Giới hạn cấu hình mẫu chính sách hoàn vé**

BR06 liệt kê các mẫu chính sách hoàn vé nhưng chưa quy định mức phí hoàn và số ngày N mà ban tổ chức được tự do lựa chọn có bị giới hạn trong một khung do nền tảng quy định hay không.

**4.2. Luồng xử lý khi yêu cầu hoàn vé không đúng chính sách**

FR14 mô tả hệ thống tự động xử lý khi yêu cầu hoàn vé đúng chính sách. Cần bổ sung luồng xử lý cho trường hợp yêu cầu không đúng chính sách, cụ thể là có cơ chế xin duyệt thủ công hay không, và nếu có thì ai là người duyệt.

**4.3. Chuyển nhượng hoặc đổi tên vé**

Tài liệu hiện chỉ hỗ trợ hoàn tiền, chưa đề cập đến nghiệp vụ chuyển nhượng vé hoặc đổi tên người sở hữu vé sang người khác.

---

## 5. Quản lý sự kiện và quy trình duyệt

**5.1. Danh sách đầy đủ các thay đổi phải duyệt lại**

BR08 chỉ nêu ví dụ thay đổi giờ, địa điểm, giá là thay đổi quan trọng cần duyệt lại. Cần chốt danh sách đầy đủ các trường thông tin được xem là thay đổi quan trọng.

**5.2. Kết hợp vé có ghế và vé không đánh số trong cùng sự kiện**

FR17 hỗ trợ dựng sơ đồ ghế, trong khi BR05 phân biệt vé có ghế và vé không đánh số. Cần làm rõ một sự kiện có được phép có đồng thời cả hai loại hạng vé hay không, và nếu có thì ràng buộc giữa chúng là gì.

**5.3. Sơ đồ ghế và tồn kho theo từng suất diễn**

Cần xác định sự kiện có nhiều suất diễn sử dụng chung một sơ đồ ghế và tồn kho, hay mỗi suất diễn có sơ đồ và tồn kho vé độc lập.

**5.4. Ảnh hưởng của tạm dừng bán đến giữ chỗ đang hiệu lực**

FR19 cho phép tạm dừng bán vé. Cần làm rõ hành động này có tự động hủy các phiên giữ chỗ đang chờ thanh toán hay không.

---

## 6. Check-in và ứng dụng soát vé

**6.1. Phạm vi hiệu lực của một vé theo suất diễn**

BR04 quy định mỗi vé chỉ check-in thành công một lần cho mỗi suất diễn. Cần làm rõ một vé có thể hợp lệ cho nhiều suất diễn (ví dụ vé gộp nhiều ngày) hay luôn gắn cố định với đúng một suất diễn.

**6.2. Xử lý xung đột khi đồng bộ dữ liệu offline**

FR26 cho phép soát vé hoạt động offline và đồng bộ khi có mạng. Cần xác định quy tắc xử lý khi hai thiết bị offline cùng quét trùng một vé ở hai cổng khác nhau trước khi đồng bộ, cụ thể lượt quét nào được công nhận hợp lệ.

**6.3. Phân biệt kết quả sai sự kiện và sai suất diễn**

FR23 định nghĩa kết quả Sai sự kiện khi quét QR. Cần làm rõ trường hợp quét đúng sự kiện nhưng sai suất diễn có được xử lý như một kết quả riêng biệt hay gộp chung vào Sai sự kiện.

---

