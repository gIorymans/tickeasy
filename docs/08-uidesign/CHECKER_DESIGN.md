---
version: alpha
name: Tickeasy Cuống Vé - Cổng soát
description: Hệ thống thiết kế cho Scanner App (Flutter) của nhân viên soát vé Tickeasy. Cùng vật liệu Cuống Vé với phía người mua, nhưng màn hình làm việc như đèn cổng - mỗi lượt quét phủ kín màn hình bằng một trong ba màu hành động (cho vào, chặn, hướng dẫn) để nhân viên đọc được kết quả trong một cái liếc, ở cổng tối hay dưới nắng, có mạng hay không.
colors:
  primary: "#FFC629"
  primary-pressed: "#E3A700"
  on-primary: "#16181D"
  ink: "#16181D"
  ink-muted: "#4A4F5A"
  ink-subtle: "#676D7A"
  on-ink: "#FFFFFF"
  on-ink-muted: "#B9BEC8"
  neutral: "#F4F5F7"
  surface: "#FFFFFF"
  border: "#E2E4E9"
  border-strong: "#B9BEC8"
  success: "#157347"
  success-surface: "#E5F3EA"
  warning: "#9A5800"
  warning-surface: "#FDF0E1"
  danger: "#C42B1C"
  danger-surface: "#FCEAE8"
  info: "#1E4FC2"
  info-surface: "#E8EEFC"
  qr-step-1: "#16181D"
  qr-step-2: "#1E4FC2"
  qr-step-3: "#157347"
  qr-step-4: "#8A3FD1"
typography:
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
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  label-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 17px
    fontWeight: 600
    lineHeight: 1.25
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.3
  label-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 13px
    fontWeight: 600
    lineHeight: 1.3
  verdict:
    fontFamily: Plus Jakarta Sans
    fontSize: 40px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: -0.01em
  verdict-detail:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: 600
    lineHeight: 1.3
    fontFeature: '"tnum" 1'
  figure-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1.2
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
    lineHeight: 1.2
    letterSpacing: 0.01em
    fontFeature: '"tnum" 1'
  code-md:
    fontFamily: JetBrains Mono
    fontSize: 15px
    fontWeight: 500
    lineHeight: 1.4
rounded:
  none: 0px
  sm: 4px
  md: 8px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 48px
  margin-mobile: 16px
  tap-min: 48px
  tap-gate: 56px
  top-bar: 64px
  bottom-bar: 96px
  viewfinder: 260px
components:
  page:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
  page-scan:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.body-md}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.sm}"
    padding: 20px
    height: 56px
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
    height: 56px
  button-on-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.sm}"
    padding: 20px
    height: 56px
  button-tertiary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-md}"
    padding: 8px
    height: 48px
  scan-top-bar:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.stub-meta}"
    height: 64px
    padding: 16px
  scan-top-bar-meta:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink-muted}"
    typography: "{typography.body-sm}"
  checkin-counter:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.figure-lg}"
  network-chip-online:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink-muted}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  network-chip-offline:
    backgroundColor: "{colors.warning-surface}"
    textColor: "{colors.warning}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  network-chip-syncing:
    backgroundColor: "{colors.info-surface}"
    textColor: "{colors.info}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  viewfinder:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.none}"
    size: 260px
  frame-hint:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    padding: 8px
    height: 40px
  frame-hint-step-1:
    backgroundColor: "{colors.qr-step-1}"
    size: 24px
  frame-hint-step-2:
    backgroundColor: "{colors.qr-step-2}"
    size: 24px
  frame-hint-step-3:
    backgroundColor: "{colors.qr-step-3}"
    size: 24px
  frame-hint-step-4:
    backgroundColor: "{colors.qr-step-4}"
    size: 24px
  verdict-accept:
    backgroundColor: "{colors.success}"
    textColor: "{colors.on-ink}"
    typography: "{typography.verdict}"
    padding: 24px
  verdict-stop:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-ink}"
    typography: "{typography.verdict}"
    padding: 24px
  verdict-redirect:
    backgroundColor: "{colors.info}"
    textColor: "{colors.on-ink}"
    typography: "{typography.verdict}"
    padding: 24px
  verdict-checking:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.headline-md}"
    padding: 24px
  verdict-detail:
    textColor: "{colors.on-ink}"
    typography: "{typography.verdict-detail}"
  button-on-verdict:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.sm}"
    padding: 20px
    height: 56px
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
    typography: "{typography.stub-meta}"
    rounded: "{rounded.sm}"
    padding: 16px
  session-row-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
  download-progress:
    backgroundColor: "{colors.border-strong}"
    height: 6px
  download-progress-fill:
    backgroundColor: "{colors.ink}"
    height: 6px
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 12px
    height: 56px
  input-helper-error:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    typography: "{typography.body-sm}"
  lookup-ticket-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-lg}"
    padding: 16px
  lookup-ticket-row-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
  status-tag-valid:
    backgroundColor: "{colors.success-surface}"
    textColor: "{colors.success}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-used:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-rejected:
    backgroundColor: "{colors.danger-surface}"
    textColor: "{colors.danger}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  notice-offline:
    backgroundColor: "{colors.warning-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: 16px
  notice-window:
    backgroundColor: "{colors.info-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: 16px
  notice-revoked:
    backgroundColor: "{colors.danger-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    padding: 16px
  sync-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: 16px
  sync-row-rejected:
    backgroundColor: "{colors.warning-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: 16px
  bottom-sheet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: 16px
  divider:
    backgroundColor: "{colors.border}"
    height: 1px
  ticket-code:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.ink}"
    typography: "{typography.code-md}"
    rounded: "{rounded.sm}"
    padding: 8px
---

# Tickeasy Cuống Vé - Cổng soát: Design System cho app soát vé

> Nguồn sự thật về giao diện của Scanner App (Flutter) dành cho nhân viên soát vé: token màu, kiểu chữ, khoảng cách, bo góc, thành phần, âm thanh, rung và quy tắc dùng. Viết theo định dạng DESIGN.md của Google Stitch (bản `alpha`): token YAML ở front matter là giá trị chuẩn, phần văn bản giải thích cách áp dụng. Vật liệu gốc (vàng vé, thang mực, màu ngữ nghĩa, hai họ chữ) kế thừa từ [DESIGN.md](DESIGN.md); tài liệu này chỉ ghi phần riêng của cổng soát vé. Các mẫu cấm dùng nằm ở [slop-rules.md](slop-rules.md), áp dụng nguyên cho app này cùng các bổ sung ở mục Do's and Don'ts.
>
> Đơn vị `px` trong token tương ứng với logical pixel (dp) của Flutter. Token được ánh xạ sang `ThemeData` và một `ThemeExtension` riêng cho các token không có trong Material (verdict, counter, frame-hint); không dùng màu, cỡ chữ hay bo góc mặc định của Material 3.

---

## Overview

**Sản phẩm và người dùng**

Scanner App là công cụ của ban tổ chức tại cổng vào sự kiện. Người dùng:

| Người dùng | Phạm vi | Ghi chú |
|---|---|---|
| Nhân viên soát vé | Sự kiện được gán | Chỉ dùng app này, không dùng Web App |
| Nhân viên quản lý sự kiện | Sự kiện được gán | Dùng app vào ngày diễn, cùng giao diện với nhân viên soát vé |
| Quản lý tổ chức | Mọi sự kiện của tổ chức | Như trên |

Ba vai trò thấy cùng một giao diện, chỉ khác danh sách sự kiện. App không có chức năng quản trị, báo cáo hay doanh thu.

**Bối cảnh sử dụng**

Đây là yếu tố quyết định mọi lựa chọn thị giác, khác hẳn hai khu vực web:

- **Một tay cầm máy, mắt nhìn khách.** Tay kia đỡ điện thoại của khách, giữ giấy tờ hoặc chỉ đường. Mọi thao tác nằm trong tầm ngón cái, ở nửa dưới màn hình.
- **Ánh sáng cực đoan.** Cổng ngoài trời dưới nắng trưa, hoặc sảnh concert gần như tối. Chữ trên nền nhạt bị nắng xóa; màn hình trắng chói làm lóa mắt trong bóng tối.
- **Ồn và vội.** Hàng người dài, loa sân khấu lớn, nhân viên có thể không nghe được tiếng bíp. Mỗi vé phải xong trong dưới 1 giây (NFR04), nhân viên đọc kết quả bằng khóe mắt.
- **Mạng chập chờn.** Hàng chục nghìn điện thoại chung một trạm phát sóng. App phải chạy bằng dữ liệu đã tải về và nói rõ khi nào kết quả là của máy, khi nào là của server.
- **Ca làm dài.** Vài giờ liền, pin và nhiệt độ máy là vấn đề thật. Màn hình soát vé không được tự tắt.
- **Khách cũng nhìn thấy màn hình.** Kết quả "Hợp lệ" hay "Vé đã sử dụng" thường được xoay cho khách xem. Câu chữ phải trung tính, không buộc tội.

Thiết kế chuẩn ở điện thoại 360 x 800 dp, kiểm tra thêm 320 dp chiều rộng (máy nhỏ) và 412 dp. Chỉ hướng dọc. Không có bố cục máy tính bảng ở phiên bản đầu.

**Nhiệm vụ chính của giao diện, theo thứ tự ưu tiên**

1. Cho biết ngay vé này cho vào hay không, và nếu không thì làm gì tiếp.
2. Giữ cho vòng quét không bị gián đoạn: quét, đọc kết quả, quét tiếp.
3. Xử lý ngoại lệ tại chỗ: khách hết pin (tìm vé thủ công), khách đi nhầm suất, mã bị chụp màn hình.
4. Chuẩn bị trước giờ mở cổng: chọn đúng sự kiện, suất diễn và tải xong dữ liệu vé.
5. Cho biết tình trạng chung: đã vào bao nhiêu người, máy đang online hay offline, còn bao nhiêu lượt chưa đồng bộ.

Thứ gì không giúp được năm việc trên thì không đưa vào.

**Lời hứa kinh doanh phải nhìn thấy được**

Tickeasy hứa với BTC "soát vé nhanh, chống vé giả, chạy được khi mất mạng" và hứa với người mua "vé thật, vào cổng trong vài giây". Ở cổng, lời hứa này thể hiện bằng:

- Kết quả hiện ra ngay khi camera đọc được mã, không có bước bấm xác nhận cho vé hợp lệ.
- Offline không phải lỗi: app vẫn quét, chỉ ghi rõ "Kiểm tra trên máy" để nhân viên biết kết quả chưa được server xác nhận.
- Vé bị dùng lại hiển thị thời điểm vào lần đầu, để nhân viên phân biệt khách quét lại với mã bị chia sẻ.

**Ý tưởng nhận diện: Cổng soát**

Phía người mua là chiếc vé giấy, phía BTC là cuốn sổ bán vé. Ở cổng, Tickeasy là người soát vé xé cuống: nhìn vé, quyết định, xé, mời vào. App làm việc như đèn tín hiệu đặt ở cổng. Bốn quy tắc nhận diện:

- **Kết quả là cả màn hình.** Mỗi lượt quét phủ kín vùng camera bằng một khối màu đặc, chữ trắng cỡ 40. Đọc được ở khoảng cách một sải tay, dưới nắng và trong bóng tối, bởi cả nhân viên lẫn khách.
- **Ba màu là ba hành động, không phải năm kết quả.** Xanh lá: cho vào. Đỏ: chặn lại. Xanh dương: hướng dẫn khách sang đúng chỗ. Năm kết quả nghiệp vụ được gom vào ba hành động này; phân biệt trong cùng một nhóm bằng tiêu đề và biểu tượng.
- **Khung tối quanh camera, giấy trắng cho việc chuẩn bị.** Màn hình soát vé dùng nền mực như khung ngắm máy ảnh: không lóa trong bóng tối, tiết kiệm pin trên màn OLED, để khối kết quả nổi bật hơn. Các màn hình chuẩn bị (đăng nhập, chọn sự kiện, tải dữ liệu, tìm vé, đồng bộ) dùng nền giấy trắng của Cuống Vé.
- **Vàng vé vẫn là "bước tiếp theo", không bao giờ là kết quả.** Vàng chỉ có trên nút hành động chính và khối ngày. Không có kết quả quét nào màu vàng, vì vàng ở cổng dễ bị hiểu là "cảnh báo, tùy bạn".

**Tính cách**

Như một người soát vé lâu năm: dứt khoát, nói ngắn, lịch sự với khách, không hoảng khi mất mạng. Mật độ thông tin thấp nhất trong ba khu vực: mỗi màn hình một việc, chữ to, ít thứ để nhìn.

**Phân quyền hiển thị trên giao diện**

Theo [account-authorization-business.md](../02-business/account-authorization-business.md) (mục 5.3, 6.2):

- Danh sách sự kiện chỉ gồm sự kiện được phép soát. Không hiển thị sự kiện khác của tổ chức dưới dạng khóa.
- Thông tin người mua luôn ở dạng đã che (Ng\*\*\* V\*\*\* A\*\*, 090\*\*\*\*123). Không có nút "hiện đầy đủ".
- Khi bị thu hồi quyền (server trả `CHECKIN_ACCESS_DENIED` hoặc `accessRevoked`), app đóng phiên soát vé ngay, thay toàn bộ màn hình bằng `notice-revoked` và chỉ cho quay về danh sách sự kiện.

---

## Colors

Giữ nguyên giá trị màu của [DESIGN.md](DESIGN.md). Mục này chỉ ghi vai trò riêng ở cổng soát. Không có màu MoMo, màu ghế, màu dữ liệu biểu đồ.

**Vàng vé - Primary (#FFC629)**

- Nút hành động chính của màn hình chuẩn bị và màn hình tìm vé: "Tải dữ liệu vé", "Bắt đầu soát vé", "Check-in 2 vé".
- Khối ngày `date-stub` trong danh sách sự kiện.
- Màn hình soát vé không có nút vàng: hành động chính ở đó là quét, diễn ra tự động.
- Không dùng vàng cho kết quả quét, khung ngắm camera, bộ đếm hay trạng thái mạng.
- Không có trạng thái hover. `primary-pressed` (#E3A700) là trạng thái đang chạm.

**Ba màu hành động (kết quả quét)**

Dùng lại ba màu ngữ nghĩa ở dạng đặc, phủ toàn vùng kết quả, chữ `on-ink` trắng:

| Hành động | Màu | Tương phản chữ trắng | Kết quả nghiệp vụ |
|---|---|---|---|
| Cho vào | `success` #157347 | 5,9:1 | Hợp lệ (`ACCEPTED`) |
| Chặn lại | `danger` #C42B1C | 5,6:1 | Vé đã sử dụng (`ALREADY_CHECKED_IN`), Vé không hợp lệ (`INVALID`) |
| Hướng dẫn | `info` #1E4FC2 | 7,0:1 | Sai suất diễn (`WRONG_SESSION`), Sai sự kiện (`WRONG_EVENT`) |

- Xanh lá, đỏ, xanh dương là ba vùng màu cách xa nhau nhất trên vòng màu. Xanh dương vẫn tách được khỏi hai màu còn lại với người mù màu đỏ-lục, là dạng phổ biến nhất. Đỏ và xanh lá có thể bị nhầm với nhau, nên luôn kèm biểu tượng và tiêu đề khác nhau (xem Components, Kết quả quét).
- Sai suất và sai sự kiện dùng xanh dương chứ không dùng đỏ vì khách có thể cầm vé thật. Nhân viên cần chỉ đường cho khách, không cần nghi ngờ họ.
- Ba màu này chỉ phủ toàn màn hình ở khối kết quả. Ở những chỗ khác chúng quay về vai trò ngữ nghĩa thông thường (cặp chữ và nền nhạt).

**Khung tối của màn hình soát vé**

- **Ink (#16181D):** nền thanh trên, thanh dưới và vùng quanh camera. Đồng thời là nền khối "Đang kiểm tra".
- **On ink (#FFFFFF):** chữ chính trên nền mực: tên suất diễn, bộ đếm, nhãn nút.
- **On ink muted (#B9BEC8):** chữ phụ trên nền mực: tên sự kiện rút gọn, giờ đồng bộ gần nhất. Tương phản 9,3:1. Không dùng màu tối hơn mức này cho chữ trên nền mực.

**Màu ngữ nghĩa ở dạng nhạt**

- **Warning (#9A5800 / #FDF0E1):** máy đang offline, lượt quét bị bác bỏ khi đồng bộ. Cần chú ý nhưng không chặn công việc.
- **Info (#1E4FC2 / #E8EEFC):** đang đồng bộ, suất diễn chưa mở soát vé. Đồng thời là màu vòng focus.
- **Danger (#C42B1C / #FCEAE8):** bị thu hồi quyền, lỗi trường nhập.
- **Success (#157347 / #E5F3EA):** thẻ "Hợp lệ" trong danh sách tìm vé thủ công.

**Màu khung QR (qr-step-1 đến qr-step-4)**

Bốn màu viền QR động của người mua (#16181D Đen, #1E4FC2 Xanh dương, #157347 Xanh lá, #8A3FD1 Tím), dùng ở `frame-hint` để nhân viên so với màn hình của khách. Web App và Scanner App phải dùng cùng một ánh xạ: màu thứ `(step mod 4) + 1`, với `step = floor((thời gian thiết bị + clockOffset) / 30 giây)`.

**Chế độ tối**

Không có chế độ sáng/tối theo hệ thống. Màn hình soát vé luôn tối, các màn hình còn lại luôn sáng, theo lý do ở mục Overview. App không tự chỉnh độ sáng màn hình.

---

## Typography

Cùng hai họ chữ của phía người mua: Plus Jakarta Sans cho mọi chữ giao diện và số, JetBrains Mono cho mã. Font được đóng gói trong app (subset Latin và tiếng Việt), không tải lúc chạy, vì app phải mở được khi offline. Quy tắc chữ giữ nguyên như [DESIGN.md](DESIGN.md): không IN HOA, không giãn chữ cho nhãn, line-height tiêu đề tối thiểu 1,2 cho dấu tiếng Việt chồng tầng, tối đa hai trọng lượng mỗi vùng.

**Khác biệt so với phía người mua**

- Chữ nhỏ nhất là 13px (`label-sm`, chỉ cho thẻ trạng thái và chip mạng). Chữ nội dung nhỏ nhất là 14px. Không có chữ 12px: nhân viên đọc ở khoảng cách xa hơn, dưới ánh sáng xấu.
- `label-lg` là 17px vì nút cao 56px và được bấm vội.
- Không dùng `headline-display`, `body-lg`, `price-*`, `timer`: app không có trang giới thiệu, không có tiền, không có đồng hồ giữ chỗ.

**Token riêng của cổng soát**

- `verdict` (40px, 700): tiêu đề kết quả quét, tối đa hai dòng: "Hợp lệ", "Vé đã sử dụng", "Sai suất diễn". Chỉ dùng trong khối kết quả.
- `verdict-detail` (22px, 600, `tnum`): dòng chi tiết dưới tiêu đề kết quả: hạng vé, ghế, giờ vào lần đầu, suất diễn của vé.
- `figure-lg` (28px, 700, `tnum`): bộ đếm người đã vào. Chỉ dùng cho số thật.
- `stub-meta` (18px, 600, `tnum`): ngày giờ suất diễn trên thanh trên và trong danh sách suất diễn.
- `stub-date` (32px, 700, `tnum`): số ngày trong khối ngày vàng.
- `code-md` (JetBrains Mono 15px): mã vé, mã đơn, mã lượt quét khi cần báo lỗi cho BTC.

**Phóng to chữ**

App phải dùng được ở hệ số phóng chữ hệ thống 1,3 và không vỡ ở 2,0. Khi phóng to, `verdict` được xuống tối đa ba dòng; `verdict-detail` xuống dòng tự do. Không thu nhỏ chữ để ép vừa, không cắt bằng dấu ba chấm ở khối kết quả.

---

## Layout

**Lưới**

- Một cột, lề `margin-mobile` 16px. Thang khoảng cách bội số 4px như phía người mua.
- Vùng chạm tối thiểu `tap-min` 48px. Nút trong màn hình soát vé, khối kết quả và nút chính của mọi màn hình cao `tap-gate` 56px.
- Vùng an toàn (tai thỏ, thanh điều hướng cử chỉ) luôn được chừa, kể cả khi khối kết quả phủ màn hình.

**Vùng ngón cái**

Chia màn hình dọc làm ba phần. Phần trên chỉ để đọc (tên suất, bộ đếm, trạng thái mạng). Phần giữa là camera hoặc nội dung. Phần dưới chứa mọi hành động. Không đặt nút hành động ở góc trên, trừ nút quay lại của hệ điều hành.

**Bố cục các màn hình**

- **Đăng nhập:** nền `neutral`, tên Tickeasy dạng chữ, hai trường nhập, một nút vàng "Đăng nhập". Phương thức đăng nhập theo [account-authorization-business.md](../02-business/account-authorization-business.md). Không có hình minh họa hay khẩu hiệu.
- **Chọn sự kiện:** danh sách `event-row`, chỉ gồm sự kiện được phép soát và còn suất diễn chưa đóng soát vé. Nhóm "Hôm nay" luôn ở trên cùng, sau đó là các ngày tới theo thứ tự thời gian. Không có ô tìm kiếm khi danh sách dưới 8 sự kiện.
- **Chọn suất diễn và tải dữ liệu:** phần đầu gồm khối ngày, tên sự kiện, địa điểm. Bên dưới là danh sách `session-row`. Chọn suất thì hiện khung giờ soát vé ("Soát vé 17:30 đến 21:00"), trạng thái dữ liệu trên máy và nút vàng. Nút vàng đổi theo trạng thái: "Tải dữ liệu vé" khi chưa có dữ liệu, "Bắt đầu soát vé" khi đã tải xong. Đang tải thì hiện `download-progress` kèm số vé ("Đã tải 3.200 / 5.000 vé").
- **Soát vé:** nền `page-scan`. Trên cùng là `scan-top-bar` cao 64px gồm giờ suất diễn, tên sự kiện rút gọn một dòng, chip mạng, và một dòng `checkin-counter` ngay dưới. Giữa là camera tràn chiều ngang, khung ngắm `viewfinder` 260px ở chính giữa, `frame-hint` ngay dưới khung ngắm. Dưới cùng là thanh cao `bottom-bar` 96px gồm nút "Tìm vé thủ công" (`button-on-ink`, chiếm phần lớn chiều ngang), nút đèn pin và lối vào màn hình đồng bộ có số lượt chờ.
- **Kết quả quét:** phủ lên vùng camera và thanh dưới, giữ nguyên `scan-top-bar` để nhân viên luôn thấy mình đang soát suất nào. Thứ tự từ trên xuống: biểu tượng 64px, tiêu đề `verdict`, các dòng `verdict-detail`, dòng nguồn kết quả, rồi nút ở đáy (nếu có).
- **Tìm vé thủ công:** màn hình riêng, nền `neutral`. Trường nhập ở trên, bàn phím số mở sẵn. Kết quả là danh sách `lookup-ticket-row` chọn được nhiều vé. Nút vàng "Check-in N vé" dính ở đáy, phía trên bàn phím.
- **Đồng bộ:** số lượt chờ đồng bộ, thời điểm đồng bộ gần nhất, nút "Đồng bộ ngay" (vàng, chỉ khi có mạng và có lượt chờ), và danh sách "Lượt quét bị bác bỏ khi đồng bộ" nếu có.
- **Tài khoản:** tên và email, tổ chức, ngôn ngữ, bật tắt âm thanh, nút "Đăng xuất". Đăng xuất bị vô hiệu kèm lý do khi còn lượt chưa đồng bộ, vì đăng xuất sẽ xóa dữ liệu trên máy.

**Điều hướng**

Không có thanh tab đáy. Luồng là một chồng màn hình: Chọn sự kiện → Chọn suất → Soát vé, các màn hình còn lại mở từ màn hình soát vé. Thoát màn hình soát vé bằng nút quay lại phải xác nhận bằng bottom sheet ("Dừng soát suất 19:30?"), để chạm nhầm không làm gián đoạn hàng người.

---

## Elevation & Depth

Giao diện phẳng như phía người mua. Thứ bậc đến từ nền:

1. Nền trang `neutral` ở màn hình chuẩn bị, `ink` ở màn hình soát vé.
2. Vùng nội dung `surface`, phân tách bằng `divider` 1px.
3. Khối kết quả là một lớp màu đặc phủ lên camera, không có bóng, không có viền, không có bo góc.
4. Phần tử được chọn (suất diễn, vé trong danh sách tìm thủ công) chuyển sang nền `ink`.

Đổ bóng chỉ dùng cho bottom sheet: `0 8px 24px rgba(22, 24, 29, 0.16)`. Không có thẻ nổi, không có nút nổi (FAB).

---

## Shapes

Giữ ngôn ngữ "giấy in" của Cuống Vé:

- `sm` 4px: nút, trường nhập, chip mạng, thẻ trạng thái, khối ngày, `frame-hint`.
- `md` 8px: bottom sheet (chỉ hai góc trên).
- `none`: khối kết quả, camera, thanh trên và thanh dưới của màn hình soát vé.
- `full`: chỉ cho ô màu tròn trong `frame-hint` và ảnh đại diện.

Không có bo góc 12px trở lên. Không dùng hình cuống vé, đường răng cưa ở bất kỳ đâu trong app: app không hiển thị vé, app soát vé.

**Khung ngắm camera**

`viewfinder` là bốn góc vuông chữ L màu `on-ink`, nét 4px, dài 32px, không có viền liền, không có đường quét chạy lên xuống, không có lớp phát sáng. Vùng camera ngoài khung ngắm phủ lớp `ink` 40% để mắt tập trung vào giữa.

---

## Components

**Nút**

- `button-primary`: nền vàng, chữ mực, cao 56px, chiếm toàn chiều ngang trừ lề. Một nút mỗi màn hình. Không xuất hiện trên màn hình soát vé và khối kết quả.
- `button-secondary`: nền trắng, viền 1,5px `ink`. Hành động thay thế trên nền sáng ("Chọn suất khác").
- `button-on-ink`: nền mực, viền 1,5px `on-ink`, chữ trắng. Hành động trên nền tối của màn hình soát vé ("Tìm vé thủ công").
- `button-on-verdict`: nền trắng, chữ mực, trên khối kết quả đỏ hoặc xanh dương ("Quét vé tiếp"). Một nút duy nhất trong khối kết quả.
- `button-tertiary`: chữ gạch chân, không nền ("Xem lượt bị bác bỏ").
- Trạng thái đang xử lý: nhãn đổi thành động từ đang diễn ra ("Đang tải 3.200 / 5.000 vé...", "Đang check-in..."), nút khóa để chống bấm lặp.
- Trạng thái vô hiệu luôn kèm lý do ngay dưới nút ("Cần tải dữ liệu vé trước khi soát", "Còn 12 lượt chưa đồng bộ").

**Thanh trên màn hình soát vé**

`scan-top-bar`: dòng 1 là giờ suất diễn (`stub-meta`, "T7 18/10 · 19:30") và chip mạng căn phải. Dòng 2 là tên sự kiện rút gọn một dòng (`scan-top-bar-meta`). Ngay dưới là `checkin-counter`: "1.284 / 5.000 đã vào" với số đầu ở `figure-lg`.

- Online: bộ đếm lấy theo server, cập nhật theo chu kỳ.
- Offline: bộ đếm bằng số của server lần đồng bộ gần nhất cộng các lượt hợp lệ trên máy chưa đồng bộ, kèm dòng "Cập nhật 19:40" màu `on-ink-muted`.
- Không có thanh tiến độ, vòng tròn phần trăm hay biểu đồ. Chỉ có hai con số.

**Chip mạng**

Luôn có chữ, không chỉ là chấm màu:

- `network-chip-online`: "Online".
- `network-chip-offline`: "Offline · 12 chờ đồng bộ".
- `network-chip-syncing`: "Đang đồng bộ 40 / 120".

Chạm chip mở màn hình Đồng bộ.

**Gợi ý màu khung QR**

`frame-hint`: khối trắng nhỏ dưới khung ngắm, gồm ô màu tròn 24px (`frame-hint-step-1` đến `frame-hint-step-4`) và tên màu: "Khung QR lúc này: Xanh lá". Đổi tức thì theo chu kỳ 30 giây, cùng nhịp với ví vé của người mua. Nhân viên dùng khối này để nhận ra ảnh chụp màn hình: màu khung trên máy khách khác màu gợi ý, hoặc không đổi màu, thì đề nghị khách mở lại vé. Ở giây đầu của mỗi chu kỳ, máy khách có thể vẫn hiện màu trước đó do lệch đồng hồ; đây là bình thường.

**Kết quả quét**

Khối kết quả xuất hiện ngay khi có kết quả, phủ vùng camera. Mỗi kết quả có màu hành động, biểu tượng, tiêu đề và chi tiết riêng:

| Kết quả | Khối | Biểu tượng | Tiêu đề | Chi tiết | Thoát |
|---|---|---|---|---|---|
| `ACCEPTED` | `verdict-accept` | Dấu tích | Hợp lệ | Hạng vé · Ghế (bỏ ghế nếu là vé GA), tên người nhận đã che | Tự quay lại camera sau 1,5 giây, chạm để quay lại sớm |
| `ALREADY_CHECKED_IN` | `verdict-stop` | Đồng hồ quay ngược | Vé đã sử dụng | "Đã vào lúc 19:42:08 · 6 phút trước", hạng vé · ghế | Nút "Quét vé tiếp" |
| `INVALID` | `verdict-stop` | Dấu nhân | Vé không hợp lệ | "Mã không đọc được, đã hết hạn hoặc vé đã hủy. Mời khách mở lại vé trong ứng dụng." | Nút "Quét vé tiếp" |
| `WRONG_SESSION` | `verdict-redirect` | Lịch | Sai suất diễn | "Vé của suất CN 19/10 · 19:30" khi có dữ liệu, nếu không: "Vé thuộc suất diễn khác của sự kiện này" | Nút "Quét vé tiếp" |
| `WRONG_EVENT` | `verdict-redirect` | Biển chỉ đường | Sai sự kiện | "Vé không thuộc sự kiện đang soát" | Nút "Quét vé tiếp" |

Quy tắc chung:

- Kết quả chặn và hướng dẫn không tự biến mất. Nhân viên phải bấm "Quét vé tiếp", để không ai bỏ lỡ một vé bị từ chối khi đang nhìn khách.
- Trong lúc khối kết quả đang hiện, camera tạm dừng nhận mã mới.
- Sau khi một vé được chấp nhận, camera vẫn còn nhìn thấy cùng mã đó. Máy bỏ qua cùng một `ticketId` trong 10 giây sau lượt chấp nhận trên chính máy này, không gửi lượt quét mới và không hiện "Vé đã sử dụng".
- Dòng nguồn kết quả ở cuối khối, cỡ `body-sm`: online thì không hiện gì; offline hiện "Kiểm tra trên máy · chưa đồng bộ". Không đổi màu khối khi offline: quyết định cho vào hay chặn vẫn như nhau.
- Request online chưa có phản hồi sau 300ms: hiện `verdict-checking` nền mực với "Đang kiểm tra...". Quá 1 giây thì app chuyển sang kiểm tra trên máy theo luồng offline, người dùng không phải làm gì.
- Không hiện mã lỗi kỹ thuật (`WRONG_SESSION`, `409`) trên khối kết quả.

**Suất diễn chưa mở hoặc đã đóng soát vé**

Ngoài khung `checkinOpensAt` đến `checkinClosesAt`, màn hình soát vé thay camera bằng `notice-window`: "Chưa mở soát vé. Mở lúc 17:30, còn 25 phút." hoặc "Đã đóng soát vé lúc 21:00." Không cho quét rồi mới báo lỗi từng vé.

**Dòng sự kiện**

`event-row`: khối ngày vàng `date-stub` (ngày của suất gần nhất), tên sự kiện tối đa 2 dòng rồi cắt bằng dấu ba chấm, `event-meta` gồm địa điểm và số suất ("Nhà thi đấu Phú Thọ · 2 suất hôm nay"). Không có poster: nhân viên nhận ra sự kiện bằng tên và ngày, poster chỉ làm danh sách dài ra và tốn dữ liệu.

**Suất diễn**

`session-row`: giờ diễn (`stub-meta`), khung giờ soát vé, trạng thái dữ liệu trên máy bằng chữ ("Chưa tải", "Đã tải 5.000 vé lúc 17:05"). Suất đang chọn chuyển sang `session-row-selected`. Suất đã hủy hoặc đã đóng soát vé không hiển thị.

**Tải dữ liệu vé**

`download-progress`: thanh mảnh 6px, phần đã tải màu `ink`, kèm số vé đã tải trên tổng. Mất mạng giữa chừng: dừng, giữ phần đã tải, nút vàng đổi thành "Tải tiếp". Tải xong hiện thời điểm tải. Không có phần trăm trang trí, không có hình minh họa đám mây.

**Tìm vé thủ công**

- `input-field` cao 56px, nhãn "Số điện thoại người mua" luôn hiện phía trên, bàn phím số. Tìm theo số điện thoại luôn dùng được, kể cả offline (so khớp bằng hash trên máy). Tìm theo tên hoặc mã đơn (FR32) chỉ hiện khi online; khi offline thì ẩn kèm dòng giải thích.
- Kết quả là danh sách `lookup-ticket-row` gồm các vé hợp lệ của suất đang soát: hạng vé và ghế (`label-lg`), tên đã che, số điện thoại đã che. Mỗi dòng có ô chọn ở bên trái, chọn được nhiều vé vì khách thường đi theo nhóm.
- Dòng đang chọn chuyển sang `lookup-ticket-row-selected`. Nút vàng "Check-in 3 vé" dính ở đáy. Trên nút là dòng nhắc: "Đối chiếu tên với giấy tờ của khách nếu cần."
- Sau khi check-in thủ công, hiện khối kết quả `verdict-accept` như khi quét, tiêu đề "Hợp lệ · 3 vé", chi tiết liệt kê hạng và ghế từng vé.
- Không tìm thấy: "Không có vé hợp lệ của 0901234567 ở suất 19:30." và gợi ý kiểm tra lại số. Không hiện vé của suất khác.

**Thẻ trạng thái**

Chỉ dùng cho trạng thái thật của vé hoặc lượt quét, luôn có chữ: `status-tag-valid` (Hợp lệ), `status-tag-used` (Đã vào), `status-tag-rejected` (Bị bác bỏ).

**Đồng bộ**

- `sync-row`: số lượt chờ, lô đang gửi, thời điểm đồng bộ gần nhất.
- `sync-row-rejected`: mỗi lượt máy đã báo hợp lệ khi offline nhưng server bác bỏ theo quy tắc First-Scan Wins. Gồm giờ quét trên máy, hạng vé · ghế, tên đã che và kết quả server ("Vé đã vào trước đó lúc 19:41:02 trên máy khác"). Nhân viên không cần làm gì thêm; danh sách để báo cáo với BTC khi cần.
- Khi có lượt mới bị bác bỏ, chip mạng hiện thêm "· 2 bị bác bỏ" cho đến khi nhân viên mở danh sách. Không dùng hộp thoại chặn màn hình soát vé.

**Thu hồi quyền**

`notice-revoked` thay toàn bộ nội dung: "Bạn không còn quyền soát vé sự kiện này. Dữ liệu vé trên máy đã được xóa." và nút "Về danh sách sự kiện". Nếu còn lượt quét chưa đồng bộ, app gửi xong trước rồi mới hiện thông báo này.

**Mã**

`ticket-code`: mã vé, mã đơn trên nền `neutral`, dùng trong danh sách tìm vé thủ công và lượt bị bác bỏ, để nhân viên đọc cho BTC.

**Trạng thái rỗng, đang tải, lỗi**

Một câu nói rõ chuyện gì đang xảy ra và một hành động tiếp theo. Ví dụ không có sự kiện: "Bạn chưa được gán sự kiện nào để soát vé. Liên hệ ban tổ chức." Khung xương tải dữ liệu là khối tĩnh màu `border`, không có ánh sáng chạy. Không có hình minh họa.

---

## Imagery & Icons

- App không có ảnh: không poster sự kiện, không ảnh minh họa, không ảnh nền màn hình đăng nhập.
- Một bộ biểu tượng nét duy nhất, cùng bộ với Web App (lucide, bản Flutter). Nét 2px (đậm hơn web để rõ dưới nắng), cỡ 24px trong giao diện, 64px trong khối kết quả.
- Biểu tượng chỉ dùng khi có chức năng (quay lại, đèn pin, tìm, đồng bộ) hoặc là một phần của kết quả quét. Không đặt biểu tượng trong ô tròn màu.
- Năm biểu tượng kết quả (tích, đồng hồ quay ngược, nhân, lịch, biển chỉ đường) chỉ dùng trong khối kết quả, không dùng lại cho chỗ khác để giữ nghĩa.

---

## Motion

Chuyển động chỉ để báo thay đổi trạng thái.

- Khối kết quả hiện tức thì, không mờ dần, không trượt lên, không phóng to. Mỗi mili-giây chuyển cảnh là thời gian khách đứng chờ.
- `verdict-accept` có một thanh mảnh 4px màu `on-ink` ở đáy, co lại trong 1,5 giây, cho biết khi nào camera tự quay lại. Đây là chuyển động duy nhất trong khối kết quả.
- Đổi màu `frame-hint` tức thì.
- Bottom sheet: 200ms `ease-out` khi mở, 160ms `ease-in` khi đóng.
- Không có đường quét chạy trong khung ngắm, không có hiệu ứng nhịp tim, không có pháo hoa hay tích động khi hợp lệ.
- Tôn trọng cài đặt giảm chuyển động của hệ điều hành: tắt thanh co lại và chuyển cảnh bottom sheet.

---

## Sound & Haptics

Âm thanh và rung là một kênh thông tin ngang với màu, không phải trang trí. Nhân viên có thể không nhìn màn hình đúng lúc, hoặc không nghe được tiếng do loa sân khấu, nên mỗi hành động có cả âm thanh lẫn kiểu rung riêng, phân biệt được khi chỉ có một trong hai:

| Hành động | Âm thanh | Rung |
|---|---|---|
| Cho vào | Một tiếng bíp cao, ngắn (khoảng 880Hz, 120ms) | Một nhịp ngắn, nhẹ |
| Chặn lại | Hai tiếng trầm (khoảng 220Hz, 2 x 180ms) | Một nhịp dài, mạnh (khoảng 400ms) |
| Hướng dẫn | Hai tiếng trung (khoảng 520Hz, 2 x 100ms) | Hai nhịp ngắn |

- Rung luôn bật. Âm thanh bật mặc định, tắt được trong Tài khoản (cổng VIP, hội trường yên tĩnh).
- Âm thanh phát theo âm lượng media của máy, không theo chế độ im lặng của chuông, để nhân viên không vô tình tắt tiếng khi gạt nút im lặng.
- Không có âm thanh hay rung cho thao tác khác (bấm nút, mở màn hình), để ba tín hiệu trên không bị lẫn.

---

## Content & Voice

- Hai ngôn ngữ tiếng Việt (mặc định) và tiếng Anh theo cài đặt trong app. Mỗi màn hình một ngôn ngữ, không trộn.
- Câu ngắn nhất có thể. Nhân viên đọc trong vài phần mười giây; khách cũng đọc được.
- Giọng trung tính, không buộc tội khách: "Vé đã sử dụng", không phải "Vé giả" hay "Gian lận".
- Không dùng emoji, không dùng dấu chấm than.
- Ngày giờ theo giờ địa điểm (Asia/Ho_Chi_Minh). Giờ vào lần đầu có giây ("19:42:08") để so giữa các thiết bị.
- Số có dấu chấm ngăn hàng nghìn theo tiếng Việt ("1.284 / 5.000").

**Thuật ngữ thống nhất**

| Khái niệm | Tiếng Việt | Tiếng Anh |
|---|---|---|
| `ACCEPTED` | Hợp lệ | Valid |
| `ALREADY_CHECKED_IN` | Vé đã sử dụng | Already used |
| `INVALID` | Vé không hợp lệ | Invalid ticket |
| `WRONG_SESSION` | Sai suất diễn | Wrong session |
| `WRONG_EVENT` | Sai sự kiện | Wrong event |
| Check-in thủ công | Check-in thủ công | Manual check-in |
| Bộ đếm | Đã vào | Checked in |
| Kết quả offline | Kiểm tra trên máy | Checked on device |
| Lượt bị bác bỏ | Bị bác bỏ khi đồng bộ | Rejected on sync |

"Check-in" giữ nguyên trong tiếng Việt vì là thuật ngữ BTC và nhân viên đã quen dùng, như trong tài liệu nghiệp vụ.

---

## Accessibility

- Đạt WCAG 2.2 mức AA về tương phản: chữ thường tối thiểu 4,5:1, thành phần giao diện và chữ lớn tối thiểu 3:1. Mọi tổ hợp chữ trên nền ở mục Colors đều đạt mức này.
- Kết quả không bao giờ chỉ thể hiện bằng màu: luôn có tiêu đề chữ, biểu tượng riêng, âm thanh và kiểu rung riêng.
- TalkBack và VoiceOver đọc tiêu đề kết quả và dòng chi tiết đầu tiên ngay khi khối kết quả hiện (live region). Bộ đếm không đọc mỗi lần cập nhật.
- Mọi nút có nhãn cho trình đọc màn hình, kể cả nút chỉ có biểu tượng (đèn pin, quay lại).
- Vùng chạm tối thiểu 48dp, nút chính 56dp.
- Màn hình soát vé giữ màn hình luôn sáng (wakelock) trong lúc đang ở màn hình đó; rời màn hình thì trả lại cho hệ thống.

---

## Do's and Don'ts

- Do: hiện kết quả ngay khi đọc được mã, phủ kín vùng camera bằng đúng một trong ba màu hành động.
- Do: bắt nhân viên bấm "Quét vé tiếp" sau mọi kết quả chặn hoặc hướng dẫn; chỉ kết quả hợp lệ tự quay lại.
- Do: luôn cho biết máy đang online hay offline, còn bao nhiêu lượt chờ đồng bộ, và kết quả nào là "Kiểm tra trên máy".
- Do: đặt mọi hành động trong nửa dưới màn hình, trong tầm ngón cái.
- Do: thiết kế và kiểm thử với dữ liệu thật: tên sự kiện 120 ký tự có dấu, suất 50.000 vé, vé GA không có ghế, hạng vé tên dài, một số điện thoại có 4 vé, 1.200 lượt offline chờ đồng bộ, 30 lượt bị bác bỏ, bộ đếm 49.998 / 50.000, nhân viên chưa được gán sự kiện nào, phóng chữ hệ thống 2,0, màn hình 320dp.
- Do: kiểm tra trên máy thật dưới nắng và trong phòng tối trước khi chốt giao diện màn hình soát vé.
- Don't: dùng vàng, cam hoặc màu thứ tư cho kết quả quét; dùng màu kết quả cho bất kỳ khối toàn màn hình nào khác.
- Don't: dùng hộp thoại, toast hay snackbar để báo kết quả quét.
- Don't: thêm chuyển cảnh, đường quét chạy, viền phát sáng, pháo hoa hay tích động cho kết quả.
- Don't: giữ nguyên giao diện Material 3 mặc định: màu seed tím, nút bo tròn đầy, FAB, thẻ bo 12dp trở lên, thanh tab đáy, ripple màu.
- Don't: hiện số điện thoại, email hay tên người mua đầy đủ ở bất kỳ đâu.
- Don't: hiện mã lỗi kỹ thuật, tên trường API hay stack trace cho nhân viên.
- Don't: dùng hình cuống vé, đường răng cưa trong app soát vé.
- Don't: thêm biểu đồ, thống kê, bảng xếp hạng nhân viên hay bất kỳ báo cáo nào ngoài bộ đếm người đã vào.
- Danh sách đầy đủ các mẫu cấm: [slop-rules.md](slop-rules.md).
