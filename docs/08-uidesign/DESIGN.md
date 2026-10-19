---
version: alpha
name: Tickeasy Cuống Vé
description: Hệ thống thiết kế cho Web App người mua vé Tickeasy. Khung giao diện trung tính để poster sự kiện là thứ có màu, vàng vé là dấu nhận diện duy nhất, hình cuống vé chỉ xuất hiện trên đối tượng là vé.
colors:
  primary: "#FFC629"
  primary-hover: "#F5B800"
  primary-pressed: "#E3A700"
  on-primary: "#16181D"
  ink: "#16181D"
  ink-muted: "#4A4F5A"
  ink-subtle: "#676D7A"
  on-ink: "#FFFFFF"
  neutral: "#F4F5F7"
  surface: "#FFFFFF"
  border: "#E2E4E9"
  border-strong: "#B9BEC8"
  seat-unavailable: "#CDD0D6"
  success: "#157347"
  success-surface: "#E5F3EA"
  warning: "#9A5800"
  warning-surface: "#FDF0E1"
  danger: "#C42B1C"
  danger-surface: "#FCEAE8"
  info: "#1E4FC2"
  info-surface: "#E8EEFC"
  momo: "#A50064"
  on-momo: "#FFFFFF"
  qr-step-1: "#16181D"
  qr-step-2: "#1E4FC2"
  qr-step-3: "#157347"
  qr-step-4: "#8A3FD1"
typography:
  headline-display:
    fontFamily: Plus Jakarta Sans
    fontSize: 40px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: -0.015em
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: 600
    lineHeight: 1.3
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.35
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.65
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.55
  label-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.25
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.3
  label-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.35
  price-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: 700
    lineHeight: 1.25
    fontFeature: '"tnum" 1'
  price-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.3
    fontFeature: '"tnum" 1'
  stub-date:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: 700
    lineHeight: 1
    fontFeature: '"tnum" 1'
  stub-meta:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: 0.01em
    fontFeature: '"tnum" 1'
  timer:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: 600
    lineHeight: 1
    fontFeature: '"tnum" 1'
  code-md:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.4
rounded:
  none: 0px
  sm: 4px
  md: 8px
  notch: 10px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 48px
  4xl: 64px
  gutter-mobile: 16px
  gutter-desktop: 24px
  margin-mobile: 16px
  margin-desktop: 40px
  content-max: 1200px
  reading-max: 720px
  tap-min: 44px
  sticky-bar: 72px
components:
  page:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.sm}"
    padding: 20px
    height: 48px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-primary-pressed:
    backgroundColor: "{colors.primary-pressed}"
  button-primary-disabled:
    backgroundColor: "{colors.border}"
    textColor: "{colors.ink-muted}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.sm}"
    padding: 20px
    height: 48px
  button-tertiary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-md}"
    padding: 8px
    height: 44px
  button-momo:
    backgroundColor: "{colors.momo}"
    textColor: "{colors.on-momo}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.sm}"
    padding: 20px
    height: 48px
  chip-filter:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    padding: 12px
    height: 36px
  chip-filter-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 12px
    height: 48px
  input-helper:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-subtle}"
    typography: "{typography.body-sm}"
  input-helper-error:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    typography: "{typography.body-sm}"
  divider:
    backgroundColor: "{colors.border}"
    height: 1px
  stub-perforation:
    backgroundColor: "{colors.border-strong}"
    height: 2px
  date-stub:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.stub-date}"
    rounded: "{rounded.sm}"
    width: 64px
  event-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.headline-sm}"
    padding: 16px
  event-meta:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-subtle}"
    typography: "{typography.body-sm}"
  session-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.sm}"
    padding: 16px
  session-row-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
  ticket-class-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.price-md}"
    padding: 16px
  quantity-stepper:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.price-md}"
    rounded: "{rounded.sm}"
    height: 44px
    width: 132px
  seat:
    rounded: "{rounded.sm}"
    size: 28px
  seat-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.primary}"
    typography: "{typography.label-sm}"
  seat-unavailable:
    backgroundColor: "{colors.seat-unavailable}"
    textColor: "{colors.ink-muted}"
  hold-timer:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.timer}"
    height: 56px
    padding: 16px
  hold-timer-urgent:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-ink}"
  order-stub:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.price-lg}"
    rounded: "{rounded.md}"
    padding: 20px
  ticket-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.stub-meta}"
    rounded: "{rounded.md}"
    padding: 20px
  qr-frame:
    backgroundColor: "{colors.surface}"
    size: 280px
    padding: 16px
  qr-frame-step-1:
    backgroundColor: "{colors.qr-step-1}"
  qr-frame-step-2:
    backgroundColor: "{colors.qr-step-2}"
  qr-frame-step-3:
    backgroundColor: "{colors.qr-step-3}"
  qr-frame-step-4:
    backgroundColor: "{colors.qr-step-4}"
  status-tag-valid:
    backgroundColor: "{colors.success-surface}"
    textColor: "{colors.success}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-locked:
    backgroundColor: "{colors.info-surface}"
    textColor: "{colors.info}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-used:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-voided:
    backgroundColor: "{colors.danger-surface}"
    textColor: "{colors.danger}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-low-stock:
    backgroundColor: "{colors.warning-surface}"
    textColor: "{colors.warning}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  notice-change:
    backgroundColor: "{colors.info-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: 16px
  notice-cancelled:
    backgroundColor: "{colors.danger-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: 16px
  voucher-applied:
    backgroundColor: "{colors.success-surface}"
    textColor: "{colors.success}"
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    padding: 12px
  waiting-room-position:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.stub-date}"
    padding: 24px
  order-code:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.ink}"
    typography: "{typography.code-md}"
    rounded: "{rounded.sm}"
    padding: 8px
---

# Tickeasy Cuống Vé - Design System cho người mua vé

> Nguồn sự thật về giao diện của Web App phía người mua vé (Guest và Người mua vé): token màu, kiểu chữ, khoảng cách, bo góc, thành phần và quy tắc dùng. Viết theo định dạng DESIGN.md của Google Stitch (bản `alpha`): token YAML ở front matter là giá trị chuẩn, phần văn bản giải thích cách áp dụng. Các mẫu cấm dùng nằm ở [slop-rules.md](slop-rules.md), thư viện triển khai nằm ở [teckstack.md](teckstack.md).

---

## Overview

**Sản phẩm và người dùng**

Tickeasy là marketplace bán vé cho nhiều ban tổ chức, sự kiện từ 50 đến 50.000 người: concert, đêm nhạc, sự kiện quốc gia. Người dùng của design system này là người mua vé Việt Nam, phần lớn dùng điện thoại (thiết kế chuẩn ở 375px, desktop ở 1280px). Có hai thời điểm sử dụng hoàn toàn khác nhau:

- Lúc mua: có thể đang tranh vé giờ mở bán, phải qua phòng chờ ảo, chỉ có 10 phút giữ chỗ, mỗi tài khoản 2 đến 4 vé. Người dùng căng thẳng, cần biết chính xác mình đang ở đâu, còn bao lâu, phải trả bao nhiêu.
- Lúc vào cổng: đứng ngoài trời, ánh sáng mạnh hoặc tối, mạng chập chờn, một tay cầm điện thoại. Cần mở được mã QR ngay, kể cả khi offline.

**Nhiệm vụ chính của giao diện**

1. Tìm được sự kiện và suất diễn đúng (từ khóa, thành phố, ngày, danh mục).
2. Chọn vé hoặc ghế và thanh toán xong trước khi hết giờ giữ chỗ.
3. Xuất trình vé tại cổng trong vài giây.

Mọi quyết định thị giác phải phục vụ ba nhiệm vụ trên theo đúng thứ tự ưu tiên này. Thứ gì không giúp được việc nào trong ba việc đó thì không đưa vào.

**Lời hứa kinh doanh phải nhìn thấy được**

Theo mô hình kinh doanh, người mua được ba cam kết: vé thật từ nguồn chính thức, chỉ trả đúng giá vé, hoàn 100% khi sự kiện bị hủy. Giao diện thể hiện cam kết bằng hành vi chứ không bằng khẩu hiệu: giá hiển thị ở trang sự kiện bằng đúng số tiền ở bước thanh toán (trừ khi người mua áp mã giảm giá), tên ban tổ chức luôn nằm cạnh tên sự kiện, trạng thái hủy và hoàn tiền được báo rõ ngay trên vé.

**Ý tưởng nhận diện: Cuống vé**

Hình ảnh gốc là chiếc vé giấy của phòng vé: nền giấy trắng, chữ mực đen, một dải màu vàng đánh dấu ngày diễn, đường xé răng cưa ngăn thân vé và cuống vé. Từ đó rút ra ba quy tắc nhận diện:

- **UI là khung, poster là tranh.** Banner do ban tổ chức tải lên có màu sắc bất kỳ. Khung giao diện chỉ dùng trắng, xám trung tính, mực đen và đúng một màu vàng, nên không bao giờ "đánh nhau" với poster.
- **Vàng vé là dấu nhận diện duy nhất.** Màu vàng chỉ dùng cho hành động chính (Mua vé, Tiếp tục, Thanh toán) và khối ngày diễn trên cuống vé. Thấy vàng nghĩa là "đây là bước tiếp theo" hoặc "đây là ngày đi xem".
- **Hình cuống vé chỉ dành cho đối tượng là vé.** Đường răng cưa và hai khấc tròn chỉ xuất hiện trên: vé trong Vé của tôi, khối tóm tắt đơn hàng ở bước thanh toán, email xác nhận. Không dùng làm trang trí cho thẻ sự kiện, banner hay section.

**Tính cách**

Phòng vé đáng tin, không phải tờ rơi quán bar. Gọn, rõ, nhanh, bình tĩnh dưới áp lực. Không khoe hiệu ứng, phần hào hứng đến từ hình ảnh sự kiện. Mật độ thông tin trung bình: đủ dày để so sánh suất diễn và hạng vé trên một màn hình điện thoại, không thưa như trang quảng cáo.

---

## Colors

Bảng màu gồm một màu nhận diện, một thang mực trung tính và các màu ngữ nghĩa. Chỉ có giao diện sáng ở phiên bản đầu (xem ghi chú cuối mục).

**Màu nhận diện**

- **Vàng vé - Primary (#FFC629):** Nền nút hành động chính và khối ngày trên cuống vé. Chữ trên nền vàng luôn là mực `on-primary` (#16181D), tương phản 11,3:1. Không dùng vàng làm màu chữ, màu viền trang trí hay nền section. Mỗi màn hình chỉ có một nút vàng.
- **Hover (#F5B800) và Pressed (#E3A700):** Hai sắc đậm dần của vàng cho trạng thái tương tác. Không dùng ở chỗ khác.

**Thang mực trung tính**

- **Ink (#16181D):** Chữ chính, tiêu đề, nền nút phụ dạng đặc khi được chọn (chip, suất diễn đang chọn), ghế đang chọn, thanh đếm ngược.
- **Ink muted (#4A4F5A):** Chữ phụ: mô tả ngắn, nhãn trường nhập.
- **Ink subtle (#676D7A):** Siêu dữ liệu: địa điểm, tên ban tổ chức, ghi chú dưới trường nhập. Tương phản 5,2:1 trên nền trắng, 4,75:1 trên nền `neutral`. Không dùng màu nhạt hơn mức này cho bất kỳ chữ nào.
- **Neutral (#F4F5F7):** Nền trang. Xám lạnh, gần trắng, cố ý tránh tông kem.
- **Surface (#FFFFFF):** Nền vùng nội dung, trường nhập, vé, khung QR.
- **Border (#E2E4E9) và Border strong (#B9BEC8):** Đường chia và viền trường nhập. `border-strong` dùng cho viền trường nhập, viền nút phụ khi hover và đường răng cưa cuống vé.

**Màu ngữ nghĩa**

Mỗi màu ngữ nghĩa có cặp chữ và nền nhạt, chỉ dùng khi có trạng thái thật của dữ liệu:

- **Success (#157347 / #E5F3EA):** Vé hợp lệ, thanh toán thành công, mã giảm giá đã áp dụng.
- **Warning (#9A5800 / #FDF0E1):** Sắp hết vé, sự kiện tạm dừng bán. Cố ý ngả nâu cam để không lẫn với vàng vé.
- **Danger (#C42B1C / #FCEAE8):** Lỗi, vé bị hủy hoặc đã hoàn, sự kiện bị hủy, đếm ngược dưới 60 giây.
- **Info (#1E4FC2 / #E8EEFC):** Thông báo thay đổi từ ban tổ chức (đổi giờ, hướng dẫn vào cổng), vé chưa mở QR. Đồng thời là màu vòng focus bàn phím.

**Màu theo ngữ cảnh**

- **MoMo (#A50064 / chữ trắng):** Chỉ dùng cho nút thanh toán MoMo, theo nhận diện thương hiệu MoMo. Không xuất hiện ở bất kỳ chỗ nào khác.
- **Màu phân khu trên sơ đồ ghế:** Do ban tổ chức chọn (`seat_maps.zones[].color`), không phải token của hệ thống. Vì màu này bất kỳ, trạng thái ghế không được phụ thuộc vào màu sắc (xem mục Components, Sơ đồ ghế).
- **QR step 1 đến 4 (#16181D, #1E4FC2, #157347, #8A3FD1):** Màu khung mã QR động, đổi theo mỗi chu kỳ 30 giây để nhân viên soát vé phân biệt mã đang chạy với ảnh chụp màn hình. Cả bốn màu đều đạt tối thiểu 5:1 so với nền trắng.

**Ghi chú về chế độ tối**

Phiên bản đầu không có chế độ tối. Lý do: mã QR bắt buộc đen trên trắng để máy quét đọc nhanh, poster sự kiện được thiết kế cho nền sáng, và giảm một nửa số trạng thái phải kiểm thử. Khi bổ sung chế độ tối, màn hình QR vẫn giữ nền trắng.

---

## Typography

Hai họ chữ, mỗi họ một vai trò cố định, không dùng chéo vai trò.

**Plus Jakarta Sans - chữ giao diện**

Toàn bộ chữ đọc và số: tiêu đề, nội dung, nhãn, giá, số trên cuống vé, đồng hồ. Font được Tokotype thiết kế cho nhận diện thành phố Jakarta, bản variable có trọng lượng 200 đến 800 và có đủ bộ dấu tiếng Việt. Lý do dùng:

- **Dễ đọc trên điện thoại:** chiều cao chữ thường lớn, nét mở, rõ ở cỡ 12 đến 14px và khi xem ngoài trời ở cổng soát vé.
- **Số rõ, thẳng cột:** có số đều nhau (`tnum`), dùng cho giá, ngày giờ, đồng hồ giữ chỗ và vị trí phòng chờ.
- **Một họ chữ cho mọi vai trò:** thứ bậc tạo bằng cỡ chữ và trọng lượng, không ghép thêm font hiển thị.

Plus Jakarta Sans được dùng nhiều trên web, nên bản sắc Tickeasy không dựa vào font mà dựa vào vàng vé, cuống vé và bố cục lịch diễn.

- **Tiêu đề:** `headline-display` chỉ dùng cho tên sự kiện ở trang chi tiết trên desktop (từ 1024px); trên điện thoại tên sự kiện dùng `headline-lg`. `headline-md` cho tiêu đề vùng nội dung (Lịch diễn, Chính sách hoàn vé). `headline-sm` cho tên sự kiện trong danh sách.
- **Nội dung:** `body-md` 16px là cỡ mặc định, cũng là cỡ tối thiểu cho trường nhập để iOS không tự phóng to. `body-lg` cho mô tả sự kiện (đoạn văn dài). `body-sm` cho siêu dữ liệu và ghi chú.
- **Nhãn:** `label-lg` cho nút, `label-md` cho chip và tab, `label-sm` cho thẻ trạng thái và nhãn ghế.
- **Giá:** `price-lg` cho tổng thanh toán, `price-md` cho giá từng hạng vé. Luôn bật số đều nhau (`tnum`) để cột giá thẳng hàng.

- **Cuống vé:** `stub-date`, `stub-meta`, `timer` chỉ dùng cho con số và mã ngắn mang tính "in trên vé": ngày, giờ diễn, khu, hàng, ghế, cổng, đồng hồ đếm ngược, vị trí trong phòng chờ. Trên điện thoại, dòng "Khu A · Hàng F · Ghế 12" được phép xuống hai dòng, không thu nhỏ chữ để ép vừa. Không dùng cho câu văn.

**JetBrains Mono - chuỗi máy đọc**

Chỉ dùng cho mã đơn hàng, mã vé, mã giảm giá (`code-md`): các chuỗi người mua phải đọc cho tổng đài hoặc nhân viên, cần phân biệt 0 với O, 1 với l.

**Quy tắc chữ**

- Line-height tiêu đề tối thiểu 1,2 vì dấu tiếng Việt chồng hai tầng (ví dụ "Ầ", "Ữ") sẽ bị cắt nếu thấp hơn.
- Không viết IN HOA cho tiêu đề, nhãn, tiêu đề cột bảng hay nút. Viết hoa chữ cái đầu câu. Ngoại lệ duy nhất: mã (`TE7K2Q9`, `EARLYBIRD2026`) và ký hiệu khu, hàng ghế do ban tổ chức đặt.
- Không giãn chữ (letter-spacing dương) cho nhãn. Chỉ `stub-meta` có giãn rất nhẹ 0,01em.
- Tối đa hai trọng lượng chữ trên một vùng nội dung (thường là 400 và 600).
- Đoạn văn dài giới hạn chiều rộng `reading-max` (720px), căn trái. Không căn giữa đoạn văn quá hai dòng.

---

## Layout

**Lưới và breakpoint**

- Thiết kế bắt đầu từ điện thoại 375px, kiểm tra bắt buộc ở 375px và 1280px theo chuẩn dự án.
- Điện thoại: một cột, lề `margin-mobile` 16px, khoảng cách cột `gutter-mobile` 16px.
- Desktop: nội dung tối đa `content-max` 1200px ở giữa, lề `margin-desktop` 40px, lưới 12 cột với `gutter-desktop` 24px.
- Thang khoảng cách bội số 4px: `xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 24, `2xl` 32, `3xl` 48, `4xl` 64. Khoảng cách giữa các vùng nội dung trong cùng trang là `2xl` hoặc `3xl`, không dùng một khoảng đệm khổng lồ giống nhau cho mọi vùng.
- Vùng chạm tối thiểu `tap-min` 44px cho mọi phần tử tương tác.

**Bố cục các màn hình chính**

- **Trang chủ:** Ngay dưới header là banner tìm kiếm tràn viền: ảnh không khí của Tickeasy phủ một lớp `ink` 55% (không dùng gradient), tiêu đề và một dòng mô tả chữ `on-ink`, bên dưới là thẻ `surface` chứa ô tìm kiếm, bộ chọn thành phố và nút "Tìm sự kiện" (nút vàng duy nhất của trang), vì việc đầu tiên là tìm sự kiện. Tiếp theo là dải sự kiện nổi bật (poster 16:9 cuộn ngang, trên điện thoại hé lộ một phần poster kế tiếp), dải chip danh mục, rồi danh sách "Sắp diễn ra" xếp theo ngày dạng lịch diễn: mỗi ngày là một nhóm, mỗi dòng có khối ngày bên trái, poster nhỏ, tên sự kiện, địa điểm, giá từ. Banner tìm kiếm chỉ chứa tiêu đề, mô tả và ô tìm kiếm: không có nội dung quảng cáo, không có khối thống kê hay lời chứng thực.
- **Tìm kiếm:** Bộ lọc (từ khóa, thành phố, khoảng ngày, danh mục) nằm trên kết quả ở điện thoại, mở thành bottom sheet khi cần nhiều tùy chọn; ở desktop nằm cột trái 3/12. Kết quả dùng cùng dạng dòng lịch diễn, hiển thị tổng số kết quả và các bộ lọc đang bật để gỡ nhanh.
- **Chi tiết sự kiện:** Banner 16:9 trên cùng, không chồng chữ lên banner. Bên dưới: tên sự kiện, ban tổ chức, khối thông tin thời gian và địa điểm, giá từ. Danh sách suất diễn là nội dung hạng nhất, đặt trước mô tả. Điện thoại: thanh dính đáy cao `sticky-bar` 72px chứa giá từ và nút "Chọn vé". Desktop: cột nội dung 8/12 (mô tả, quy định, chính sách hoàn vé, FAQ, bản đồ) và cột mua vé 4/12 dính theo cuộn.
- **Phòng chờ ảo:** Một cột hẹp ở giữa: tên sự kiện và suất diễn, vị trí trong hàng chờ, thời gian chờ ước tính, hướng dẫn không tải lại trang. Không có hình minh họa hay hiệu ứng quay vòng.
- **Đặt vé:** Ba bước thật sự nối tiếp nên được đánh số: 1 Chọn vé, 2 Thông tin, 3 Thanh toán. Thanh đếm ngược giữ chỗ dính ngay dưới header từ lúc giữ chỗ đến lúc chuyển sang MoMo. Điện thoại: tóm tắt đơn hàng thu gọn ở thanh dính đáy, chạm để mở. Desktop: tóm tắt đơn hàng dạng cuống vé ở cột phải 4/12.
- **Vé của tôi:** Hai tab Sắp tới và Đã qua. Vé sắp tới xếp theo giờ diễn gần nhất. Vé diễn trong 24 giờ tới nằm trên cùng và hiển thị lối tắt mở QR.
- **Chi tiết vé:** Khung QR ở trên cùng, ngay trong màn hình đầu tiên, không phải cuộn. Bên dưới là thông tin suất diễn, ghế, cổng, mã vé, chính sách hủy vé và nút yêu cầu hủy.

---

## Elevation & Depth

Giao diện phẳng. Thứ bậc thị giác đến từ ba lớp nền và đường viền, không từ đổ bóng:

1. Nền trang `neutral` (#F4F5F7).
2. Vùng nội dung `surface` (#FFFFFF), phân tách bằng khoảng trắng hoặc `divider` 1px.
3. Phần tử được chọn chuyển sang nền `ink` (chip, suất diễn, ghế), không nổi lên.

Đổ bóng chỉ dùng cho lớp thật sự nằm trên nội dung khác, và chỉ có một giá trị: `0 -4px 16px rgba(22, 24, 29, 0.12)` cho thanh dính đáy, `0 8px 24px rgba(22, 24, 29, 0.16)` cho bottom sheet, popover và menu. Thẻ, dòng danh sách, vé, poster không có đổ bóng. Không kết hợp đồng thời viền, đổ bóng và nền màu trên cùng một phần tử.

---

## Shapes

Ngôn ngữ hình khối là "giấy in": góc gần vuông, cạnh rõ ràng.

- `sm` 4px: nút, trường nhập, chip, thẻ trạng thái, ghế, khối ngày.
- `md` 8px: poster, vé, khối tóm tắt đơn hàng, bottom sheet (chỉ hai góc trên).
- `notch` 10px: bán kính hai khấc tròn hai đầu đường răng cưa trên cuống vé.
- `full`: chỉ cho ảnh đại diện và chấm chỉ trạng thái. Không dùng cho nút hay chip.
- `none`: banner tràn viền trên điện thoại.

Không có bo góc 12px trở lên. Trong cùng một màn hình không trộn góc vuông và góc tròn đầy cho cùng loại phần tử.

**Cuống vé**

Gồm thân vé và cuống, ngăn bởi đường `stub-perforation` nét đứt 2px màu `border-strong` (gạch 6px, khoảng 4px), hai đầu đường có khấc bán nguyệt bán kính `notch` khoét vào màu nền phía sau. Điện thoại: đường răng cưa nằm ngang, cuống ở dưới. Desktop: đường răng cưa nằm dọc, cuống ở bên phải. Chỉ dùng cho vé và tóm tắt đơn hàng.

---

## Components

**Nút**

- `button-primary`: nền vàng, chữ mực, cao 48px. Một nút duy nhất mỗi màn hình cho hành động chính. Trên điện thoại, trong thanh dính đáy, nút chiếm toàn bộ chiều rộng còn lại.
- `button-secondary`: nền trắng, viền 1,5px `ink`, chữ mực. Cho hành động thay thế (Đổi suất diễn, Xem sơ đồ).
- `button-tertiary`: chữ mực gạch chân, không nền, vùng chạm 44px. Cho hành động phụ (Xem chính sách hoàn vé).
- `button-momo`: chỉ ở bước thanh toán, có logo MoMo bên trái, nhãn "Thanh toán bằng MoMo".
- Trạng thái tải: nhãn đổi thành động từ đang diễn ra ("Đang giữ chỗ..."), nút khóa để chống bấm lặp. Không thay nhãn bằng vòng quay trống.
- Trạng thái vô hiệu luôn kèm lý do hiển thị gần nút ("Chọn ít nhất 1 vé").

**Chip lọc**

`chip-filter` cho danh mục, thành phố, khoảng ngày nhanh (Hôm nay, Cuối tuần này). Đang chọn chuyển sang `chip-filter-selected` nền mực, có biểu tượng dấu tích. Hàng chip cuộn ngang trên điện thoại, không xuống dòng.

**Trường nhập**

`input-field` cao 48px, viền 1px `border-strong`, focus viền 2px `info`. Nhãn luôn hiển thị phía trên (không dùng placeholder thay nhãn). Ghi chú dùng `input-helper`, lỗi dùng `input-helper-error` kèm nội dung cách sửa. Thông tin người nhận vé (họ tên, email, số điện thoại) được điền sẵn từ hồ sơ và sửa được. Trường CCCD chỉ hiện khi sự kiện yêu cầu.

**Khối ngày**

`date-stub` rộng 64px, nền vàng: dòng trên là ngày (`stub-date`), dòng dưới là tháng và thứ (`stub-meta`), ví dụ "18" và "Th10 · T7" (tiếng Anh: "18" và "Oct · Sat"). Sự kiện nhiều suất diễn hiển thị ngày của suất gần nhất và dòng "+3 suất". Đây là chỗ thứ hai, cùng với nút chính, được phép dùng màu vàng.

**Dòng sự kiện**

`event-row`: khối ngày, poster 16:9 (rộng 112px trên điện thoại, 200px trên desktop), tên sự kiện tối đa 2 dòng rồi cắt bằng dấu ba chấm, dòng `event-meta` (địa điểm · thành phố), giá từ (`price-md`). Trạng thái đặc biệt (Hết vé, Tạm dừng bán, Đã hủy) hiển thị bằng thẻ trạng thái thay cho giá. Không có nút trái tim, không có thẻ "Hot".

**Suất diễn**

`session-row`: thứ, ngày, giờ (`stub-meta`), tình trạng vé bằng chữ (Còn vé, Sắp hết, Hết vé, Tạm dừng bán, Đã hủy). Suất đang chọn chuyển sang `session-row-selected`. Suất hết vé hoặc đã hủy vẫn hiển thị, không chọn được, có lý do. Nhiều hơn 6 suất thì nhóm theo tháng.

**Hạng vé và bộ chọn số lượng**

`ticket-class-row`: tên hạng vé, phân khu áp dụng, giá (`price-md`). Giá ưu đãi theo giai đoạn hiển thị giá mới, giá gốc gạch ngang màu `ink-subtle` và điều kiện kết thúc ("Giá ưu đãi đến 20/10" hoặc "Còn 23 vé giá ưu đãi"). Hạng vé GA dùng `quantity-stepper` (nút trừ, số lượng, nút cộng, rộng 132px); nút cộng khóa khi chạm giới hạn mỗi đơn hoặc giới hạn tài khoản, kèm dòng giải thích "Tối đa 4 vé cho mỗi tài khoản". Hạng vé có ghế dùng nút "Chọn ghế" thay cho bộ đếm.

**Sơ đồ ghế**

- Hai tầng: tầng tổng quan hiển thị các phân khu theo màu ban tổ chức chọn, kèm giá và tình trạng; chạm phân khu để phóng to vào lưới ghế. Ở tầng lưới ghế, `seat` tối thiểu 28px trên điện thoại.
- Trạng thái ghế không phụ thuộc màu: còn trống là ô đặc màu phân khu; đang chọn (`seat-selected`) là ô mực có nhãn ghế màu vàng; không chọn được (`seat-unavailable`, gồm đã bán và người khác đang giữ) là ô xám có dấu gạch chéo nhỏ, không nhận thao tác. Màu phân khu có tương phản dưới 3:1 so với nền trắng thì thêm viền 1px `ink-subtle`.
- Chú giải trạng thái luôn hiển thị phía trên sơ đồ.
- Vi phạm quy tắc ghế lẻ: tô viền `danger` ghế bị bỏ trống và hiện thông báo ngay dưới sơ đồ, ví dụ "Không thể để trống một ghế lẻ: ghế F5".
- Có chế độ chọn ghế bằng danh sách (hàng, ghế, giá) cho bàn phím và trình đọc màn hình.

**Thanh đếm ngược giữ chỗ**

`hold-timer` dính dưới header, nền mực: "Đang giữ chỗ cho bạn" và thời gian `mm:ss` (`timer`). Còn dưới 60 giây chuyển sang `hold-timer-urgent` nền đỏ. Hết giờ ở bước chọn vé hoặc nhập thông tin: thay nội dung trang bằng thông báo "Hết thời gian giữ chỗ" và nút "Chọn lại vé". Hết giờ khi đã chuyển sang MoMo: hiển thị "Đang xác nhận thanh toán với MoMo" (thời gian ân hạn 2 đến 3 phút), không báo thất bại sớm.

**Tóm tắt đơn hàng**

`order-stub` có hình cuống vé. Thân: tên sự kiện, suất diễn, danh sách vé (hạng, ghế, giá). Cuống: các dòng Tạm tính, Giảm giá (nếu có), Tổng thanh toán (`price-lg`). Không có dòng phí nào được cộng thêm vào tiền người mua. Ô nhập mã giảm giá nằm trong khối này; mã hợp lệ hiển thị `voucher-applied` gồm mã (`code-md`), số tiền giảm và nút gỡ.

**Vé**

`ticket-card` có hình cuống vé. Thân: tên sự kiện, ngày giờ suất diễn, địa điểm, hạng vé, khu, hàng, ghế (`stub-meta`). Cuống: khối QR hoặc trạng thái thay thế. Vé thuộc sự kiện vừa đổi giờ hiển thị `notice-change` phía trên; vé thuộc suất bị hủy hiển thị `notice-cancelled` kèm tình trạng hoàn tiền.

**Khung QR động**

- `qr-frame`: mã QR đen trên nền trắng, cạnh tối thiểu 280px trên điện thoại (không gồm khung), vùng trắng quanh mã tối thiểu 16px. Khung viền dày 8px đổi màu theo chu kỳ (`qr-frame-step-1` đến `qr-frame-step-4`).
- Dưới mã: "Mã đổi sau 12 giây" và mã vé (`code-md`). Khi đổi mã, thay ngay lập tức, không chuyển cảnh mờ dần để máy quét không đọc phải khung hình lẫn.
- Khi offline: dòng `info` "Bạn đang offline. Mã vẫn dùng được."
- Trạng thái thay cho QR, mỗi trạng thái là một khối chữ rõ ràng kèm thẻ trạng thái: chưa mở (`status-tag-locked`, "Mã QR mở lúc 19:30, 17/10"), đã sử dụng (`status-tag-used`, kèm thời điểm soát vé), hết hạn (`status-tag-used`), đã hủy hoặc đã hoàn tiền (`status-tag-voided`).

**Thẻ trạng thái**

Chỉ dùng cho trạng thái thật của dữ liệu: vé (Hợp lệ, Chưa mở QR, Đã sử dụng, Đã hủy, Đã hoàn tiền), tình trạng bán (Sắp hết, Hết vé, Tạm dừng bán). Luôn có chữ, không dùng chấm màu đơn lẻ. Không dùng thẻ cho nội dung tiếp thị (Mới, Hot, Bán chạy).

**Phòng chờ ảo**

`waiting-room-position`: số thứ tự trong hàng chờ cỡ `stub-date`, ví dụ "1.284", kèm "người trước bạn", thời gian chờ ước tính cập nhật định kỳ, một thanh tiến độ mảnh màu mực. Câu hướng dẫn: "Giữ trang này mở. Tải lại trang có thể làm bạn mất lượt." Khi đến lượt: chuyển thẳng sang bước chọn vé.

**Mã đơn hàng**

`order-code`: mã trên nền `neutral`, kèm nút "Sao chép". Dùng ở trang xác nhận đơn, chi tiết đơn và chi tiết vé.

**Trạng thái rỗng và lỗi**

Một câu nói rõ chuyện gì đang xảy ra và một hành động tiếp theo. Ví dụ Vé của tôi rỗng: "Bạn chưa có vé nào" và nút "Tìm sự kiện". Không có hình minh họa.

---

## Imagery

- Banner sự kiện tỷ lệ 16:9, khuyến nghị tối thiểu 1280x720, hiển thị `object-fit: cover`. Banner do ban tổ chức tải lên thường có sẵn chữ, vì vậy không bao giờ đặt chữ, lớp phủ gradient hay nút lên trên banner.
- Thiếu banner hoặc ảnh lỗi: khối nền `neutral` cùng tỷ lệ, chỉ có tên danh mục ở góc dưới trái. Không dùng ảnh minh họa đám đông thay thế.
- Không dùng ảnh stock, hình 3D, hình minh họa trang trí ở bất kỳ màn hình nào của người mua. Ngoại lệ duy nhất: ảnh không khí của banner tìm kiếm trang chủ, do Tickeasy quản lý, không bao giờ là banner của ban tổ chức.
- Bản đồ địa điểm: hiển thị ảnh tĩnh trước, chỉ tải bản đồ tương tác khi người dùng chạm.

**Biểu tượng**

Một bộ biểu tượng nét duy nhất (xem TECHSTACK.md), nét 1,75px, cỡ 20px trong nội dung và 24px trên thanh điều hướng. Biểu tượng chỉ dùng khi có chức năng (tìm kiếm, đóng, quay lại, lịch, vị trí, sao chép) hoặc đi kèm nhãn chữ. Không đặt biểu tượng trang trí trước tiêu đề, không đặt biểu tượng trong ô tròn màu.

---

## Motion

Chuyển động chỉ để báo thay đổi trạng thái, không để trang trí.

- 120ms, `ease-out`: chọn hoặc bỏ chọn ghế, chip, suất diễn; hover nút.
- 200ms, `ease-out` khi mở, 160ms `ease-in` khi đóng: bottom sheet, popover.
- Đồng hồ đếm ngược đổi số tức thì, không lật số.
- Đổi mã QR tức thì, không có chuyển cảnh.
- Không có hiệu ứng xuất hiện khi cuộn, không fade-in theo từng section, không parallax, không thẻ nhấc lên khi hover.
- Khung xương tải dữ liệu (skeleton) là khối tĩnh màu `border`, không có hiệu ứng ánh sáng chạy.
- Tôn trọng `prefers-reduced-motion`: tắt mọi chuyển tiếp không bắt buộc.

---

## Content & Voice

- Giao diện có hai ngôn ngữ tiếng Việt (mặc định) và tiếng Anh. Mỗi màn hình chỉ dùng một ngôn ngữ, không trộn, trừ tên riêng và tên miền.
- Câu ngắn, cụ thể, nói điều người dùng cần làm: "Chọn tối đa 4 vé", không phải "Hãy chọn những tấm vé tuyệt vời của bạn".
- Không dùng khẩu hiệu quảng cáo chung chung, không dùng emoji, không dùng dấu chấm than trong thông báo hệ thống.
- Nút là động từ cụ thể: "Chọn vé", "Giữ chỗ và tiếp tục", "Thanh toán bằng MoMo", "Mở mã QR".
- Ngày giờ hiển thị theo giờ địa điểm (Asia/Ho_Chi_Minh), dữ liệu lưu UTC. Tiếng Việt: "T7, 18/10/2026 · 19:30". Tiếng Anh: "Sat, 18 Oct 2026 · 7:30 PM".
- Tiền định dạng bằng `Intl.NumberFormat` theo ngôn ngữ, tiền tệ luôn là VND, ví dụ "500.000 ₫". Giá thấp nhất hiển thị "Từ 350.000 ₫".
- Thông báo lỗi gồm chuyện gì xảy ra và cách xử lý: "Ghế F6 vừa có người chọn. Vui lòng chọn ghế khác."

---

## Accessibility

- Đạt WCAG 2.2 mức AA: chữ thường tương phản tối thiểu 4,5:1, thành phần giao diện và chữ lớn tối thiểu 3:1.
- Vòng focus 2px màu `info`, cách phần tử 2px, hiển thị trên mọi phần tử tương tác kể cả nút vàng.
- Trạng thái không bao giờ chỉ thể hiện bằng màu: luôn có chữ, hình dạng hoặc biểu tượng đi kèm.
- Đồng hồ giữ chỗ thông báo qua `aria-live` ở các mốc 5 phút, 1 phút và khi hết giờ, không đọc mỗi giây.
- Sơ đồ ghế có chế độ danh sách, điều hướng được bằng bàn phím.
- Hỗ trợ phóng to chữ 200% mà không vỡ bố cục ở 375px.

---

## Do's and Don'ts

- Do: mỗi màn hình đúng một nút vàng cho hành động chính.
- Do: để giá ở trang sự kiện bằng đúng số tiền phải trả ở bước thanh toán khi không có mã giảm giá.
- Do: thiết kế và kiểm thử với dữ liệu thật: tên sự kiện dài 120 ký tự có dấu, địa điểm dài, 1 và 20 suất diễn, 1 và 12 hạng vé, giá từ 50.000 ₫ đến 10.000.000 ₫, banner thiếu, sự kiện hết vé, tạm dừng bán, đã hủy.
- Do: đặt danh sách suất diễn và giá trước phần mô tả sự kiện.
- Do: giữ QR đen trên trắng, đủ lớn, hiển thị ngay khi mở vé.
- Don't: dùng hình cuống vé cho bất kỳ thứ gì không phải vé hoặc đơn hàng.
- Don't: đặt chữ, gradient hay nút lên banner sự kiện.
- Don't: thêm phí, dòng phí hay chi phí ẩn vào bước thanh toán.
- Don't: viết IN HOA cho tiêu đề, nhãn, tiêu đề cột bảng; không giãn chữ cho nhãn.
- Don't: dùng đổ bóng cho thẻ, bo góc từ 12px trở lên, gradient, glow, kính mờ.
- Don't: đánh số 01/02/03 cho nội dung không phải chuỗi bước. Chỉ ba bước đặt vé được đánh số.
- Don't: thêm hiệu ứng xuất hiện khi cuộn hoặc chuyển động trang trí.
- Danh sách đầy đủ các mẫu cấm: [slop-rules.md](slop-rules.md).
