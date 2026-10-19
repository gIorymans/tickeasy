---
version: alpha
name: Tickeasy Cuống Vé - Sổ bán vé
description: Hệ thống thiết kế cho không gian làm việc của ban tổ chức trên Web App Tickeasy. Cùng khung Cuống Vé với phía người mua (trắng, xám lạnh, mực đen, đúng một màu vàng cho hành động chính), nhưng bố cục theo kiểu sổ bán vé - các dòng số liệu thẳng cột, mỗi sự kiện là một hồ sơ có trạng thái - để BTC dựng sự kiện, theo dõi bán vé và đối soát tiền.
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
  danger-hover: "#A52317"
  danger-surface: "#FCEAE8"
  info: "#1E4FC2"
  info-surface: "#E8EEFC"
  data-1: "#16181D"
  data-2: "#3A4256"
  data-3: "#5E6880"
  data-4: "#878FA3"
  zone-preset-1: "#7A3FC4"
  zone-preset-2: "#1F7A8C"
  zone-preset-3: "#C2410C"
  zone-preset-4: "#2E6BD6"
  zone-preset-5: "#2E7D32"
  zone-preset-6: "#B8327A"
  zone-preset-7: "#8A6D1F"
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
  figure-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1.2
    fontFeature: '"tnum" 1'
  figure-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 20px
    fontWeight: 600
    lineHeight: 1.25
    fontFeature: '"tnum" 1'
  table-cell:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.45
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
  workspace-max: 1360px
  reading-max: 720px
  inspector-width: 320px
  header-height: 56px
  table-row: 48px
  tap-min: 44px
  sticky-bar: 72px
components:
  page:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
  workspace-header:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-md}"
    height: 56px
  org-nav-item:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-md}"
    height: 56px
    padding: 12px
  org-nav-item-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
  event-header:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.headline-lg}"
    padding: 24px
  event-tab:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-md}"
    height: 44px
    padding: 12px
  event-tab-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.sm}"
    padding: 20px
    height: 44px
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
    height: 44px
  button-tertiary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-md}"
    padding: 8px
    height: 44px
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-ink}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.sm}"
    padding: 20px
    height: 44px
  button-danger-hover:
    backgroundColor: "{colors.danger-hover}"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 12px
    height: 44px
  input-helper:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-subtle}"
    typography: "{typography.body-sm}"
  input-helper-error:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    typography: "{typography.body-sm}"
  field-review-flag:
    backgroundColor: "{colors.info-surface}"
    textColor: "{colors.info}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 4px
  divider:
    backgroundColor: "{colors.border}"
    height: 1px
  date-stub:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.stub-date}"
    rounded: "{rounded.sm}"
    width: 64px
  event-ledger-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.headline-sm}"
    padding: 16px
  stat-strip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.body-sm}"
    padding: 20px
  stat-value:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.figure-lg}"
  sales-meter-track:
    backgroundColor: "{colors.border}"
    height: 6px
    rounded: "{rounded.full}"
  sales-meter-fill:
    backgroundColor: "{colors.ink}"
    height: 6px
    rounded: "{rounded.full}"
  data-table-head:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-md}"
    height: 44px
    padding: 12px
  data-table-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.table-cell}"
    height: 48px
    padding: 12px
  data-table-row-hover:
    backgroundColor: "{colors.neutral}"
  data-table-total:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.price-md}"
    height: 52px
    padding: 12px
  data-table-total-rule:
    backgroundColor: "{colors.border-strong}"
    height: 2px
  stepper-step:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-md}"
    height: 44px
  stepper-step-current:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
  stepper-step-done:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
  change-diff:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: 16px
  notice-review-pending:
    backgroundColor: "{colors.info-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: 16px
  notice-review-rejected:
    backgroundColor: "{colors.danger-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: 16px
  notice-sale-paused:
    backgroundColor: "{colors.warning-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: 16px
  impact-summary:
    backgroundColor: "{colors.danger-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.price-md}"
    rounded: "{rounded.sm}"
    padding: 16px
  otp-input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.figure-md}"
    rounded: "{rounded.sm}"
    size: 48px
  status-tag-positive:
    backgroundColor: "{colors.success-surface}"
    textColor: "{colors.success}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-waiting:
    backgroundColor: "{colors.info-surface}"
    textColor: "{colors.info}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-attention:
    backgroundColor: "{colors.warning-surface}"
    textColor: "{colors.warning}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-negative:
    backgroundColor: "{colors.danger-surface}"
    textColor: "{colors.danger}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-neutral:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  code-chip:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.ink}"
    typography: "{typography.code-md}"
    rounded: "{rounded.sm}"
    padding: 8px
  chart-series-1:
    backgroundColor: "{colors.data-1}"
  chart-series-2:
    backgroundColor: "{colors.data-2}"
  chart-series-3:
    backgroundColor: "{colors.data-3}"
  chart-series-4:
    backgroundColor: "{colors.data-4}"
  zone-swatch:
    rounded: "{rounded.sm}"
    size: 28px
  zone-swatch-preset-1:
    backgroundColor: "{colors.zone-preset-1}"
  zone-swatch-preset-2:
    backgroundColor: "{colors.zone-preset-2}"
  zone-swatch-preset-3:
    backgroundColor: "{colors.zone-preset-3}"
  zone-swatch-preset-4:
    backgroundColor: "{colors.zone-preset-4}"
  zone-swatch-preset-5:
    backgroundColor: "{colors.zone-preset-5}"
  zone-swatch-preset-6:
    backgroundColor: "{colors.zone-preset-6}"
  zone-swatch-preset-7:
    backgroundColor: "{colors.zone-preset-7}"
  seat-preview-unavailable:
    backgroundColor: "{colors.seat-unavailable}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.sm}"
    size: 20px
  seat-editor-canvas:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.ink}"
    typography: "{typography.label-sm}"
  inspector-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    width: 320px
    padding: 16px
---

# Tickeasy Cuống Vé - Design System cho ban tổ chức

> Nguồn sự thật về giao diện của không gian tổ chức trên Web App: token, bố cục, thành phần và quy tắc dùng cho Quản lý tổ chức và Nhân viên quản lý sự kiện. Viết theo định dạng DESIGN.md của Google Stitch (bản `alpha`). Đây là phần mở rộng của [DESIGN.md](../../docs/08-uidesign/DESIGN.md) phía người mua: mọi token trùng tên phải giữ đúng giá trị bên đó, muốn đổi thì đổi ở DESIGN.md trước. Mẫu cấm dùng: [slop-rules.md](../../docs/08-uidesign/slop-rules.md). Quy tắc code: [dev-rules.md](../../docs/08-uidesign/dev-rules.md). Thư viện: [techstack.md](../../docs/08-uidesign/techstack.md).

---

## Overview

**Sản phẩm và người dùng**

Ban tổ chức (BTC) cũng là khách hàng của Tickeasy: họ đăng sự kiện miễn phí, chỉ trả phí khi bán được vé, không cần đội kỹ thuật và không phải tự đối soát chuyển khoản. Không gian tổ chức là nơi họ kiểm tra lời hứa đó có đúng không.

Người dùng của design system này:

| Người dùng | Việc làm chính | Thiết bị |
|---|---|---|
| Quản lý tổ chức (kể cả Người đại diện) | Toàn bộ tổ chức: sự kiện, nhân sự, hồ sơ tổ chức, quyết toán, hủy sự kiện | Máy tính văn phòng; điện thoại khi đi lại và ngày diễn |
| Nhân viên quản lý sự kiện | Các sự kiện được gán: dựng sự kiện, sửa, tạm dừng bán, khuyến mãi, gửi thông báo, xuất danh sách | Máy tính; điện thoại ngày diễn |
| Người đang đăng ký BTC | Nộp hồ sơ pháp lý, bổ sung theo yêu cầu admin | Máy tính hoặc điện thoại |

Nhân viên soát vé không dùng Web App (chỉ dùng app soát vé), nên không nằm trong phạm vi tài liệu này.

Thiết kế chuẩn ở 1280px (máy tính văn phòng), kiểm tra bắt buộc ở 375px. Đây là công cụ làm việc nhiều giờ liền với bảng biểu và biểu mẫu dài, khác với phía người mua chủ yếu dùng điện thoại.

**Ba thời điểm sử dụng**

- **Dựng sự kiện (nhiều ngày trước mở bán):** biểu mẫu dài, sơ đồ ghế, hạng vé, giá, chính sách hoàn vé. Sai một con số là sai tiền thật. Người dùng cần thấy rõ trường nào bắt buộc, trường nào sửa sau sẽ phải chờ admin duyệt lại.
- **Mở bán và vận hành (vài tuần):** theo dõi vé bán theo hạng và theo ngày, chạy mã giảm giá, tạm dừng bán khi có sự cố. Mở màn hình, nhìn số, ra quyết định trong vài giây.
- **Ngày diễn và sau diễn:** gửi thông báo đổi cổng, xem tỷ lệ vào cổng theo thời gian thực từ điện thoại; sau đó đối soát quyết toán và công nợ.

**Nhiệm vụ chính của giao diện, theo thứ tự ưu tiên**

1. Đưa một sự kiện từ nháp đến lúc được duyệt, đúng ngay lần đầu.
2. Cho biết sự kiện đang bán thế nào và việc gì đang chờ mình xử lý.
3. Giải thích rõ từng đồng: doanh thu gộp, phí, hoàn tiền, doanh thu ròng, công nợ.
4. Thực hiện các thao tác ảnh hưởng tới người mua (tạm dừng, hủy, gửi thông báo) mà không bấm nhầm.

Thứ gì không giúp được bốn việc trên thì không đưa vào.

**Lời hứa kinh doanh phải nhìn thấy được**

- **"Chỉ trả phí khi bán được vé":** tỷ lệ phí nền tảng của sự kiện luôn hiển thị kèm ngày chốt ("Phí nền tảng 5% · chốt ngày 02/09/2026"). Bản kê quyết toán ghi từng khoản trừ, kèm công thức tính.
- **"Không phải tự đối soát":** mỗi số tổng đều mở được ra thành bản kê chi tiết. Không có con số nào chỉ để trang trí.
- **Minh bạch với người mua:** khi BTC sửa giá, đổi giờ hay hủy suất diễn, giao diện nói trước ảnh hưởng tới người đã mua vé (bao nhiêu vé, bao nhiêu tiền hoàn, ai nhận thông báo) rồi mới cho xác nhận.

**Ý tưởng nhận diện: Sổ bán vé**

Phía người mua là chiếc vé giấy. Phía BTC là cuốn sổ bán vé của phòng vé: các dòng kẻ ngang, cột số thẳng hàng, mỗi trang là một suất diễn, cuối trang có dòng cộng. Giữ nguyên vật liệu của Cuống Vé (giấy trắng, mực đen, đúng một màu vàng) và thêm ba quy tắc:

- **Một sự kiện là một hồ sơ.** Mọi màn hình làm việc với sự kiện đều có cùng phần đầu: khối ngày vàng, tên sự kiện, thẻ trạng thái, một hành động chính. BTC luôn biết mình đang sửa sự kiện nào và nó đang ở trạng thái nào.
- **Số liệu viết như sổ sách.** Số căn phải, số đều nhau (`tnum`), khoản trừ ghi dấu trừ chứ không tô đỏ, dòng tổng có đường kẻ đậm phía trên. Màu không được dùng để làm số trông "tốt" hay "xấu".
- **Vàng vẫn là bước tiếp theo.** Nút vàng là việc nên làm tiếp trên màn hình này ("Gửi duyệt", "Lưu thay đổi", "Gửi thông báo"). Thao tác phá hủy không bao giờ màu vàng.

**Tính cách**

Như một kế toán phòng vé có kinh nghiệm: chính xác, ít lời, báo trước rủi ro, không tô vẽ. Mật độ thông tin cao hơn phía người mua: một màn hình máy tính phải thấy được toàn bộ hạng vé của một suất diễn mà không cần cuộn.

**Phân quyền hiển thị trên giao diện**

Quyền theo [account-authorization-business.md](../../docs/02-business/account-authorization-business.md) (mục 6.2) quyết định thứ người dùng nhìn thấy:

- Không hiển thị module và cột mà vai trò không bao giờ có quyền. Ví dụ: Nhân viên quản lý sự kiện không thấy mục Quyết toán, không thấy cột phí và doanh thu ròng; chỉ thấy sự kiện được gán.
- Quyền có nhưng đang bị chặn vì trạng thái dữ liệu thì hiển thị nút vô hiệu kèm lý do. Ví dụ: "Không sửa được sơ đồ: suất diễn đã mở bán".
- Quyền riêng của Người đại diện (đổi pháp lý, đổi tài khoản nhận tiền, gỡ Quản lý tổ chức, chuyển Người đại diện, đóng tổ chức) có ghi chú "Chỉ Người đại diện" cạnh tiêu đề vùng chức năng; Quản lý tổ chức khác thấy được nội dung nhưng không thấy nút.
- Thông tin liên hệ người mua luôn ở dạng đã che với mọi vai trò (090****123, ng***@gmail.com). Không có nút "hiện đầy đủ".

---

## Colors

Giữ nguyên bảng màu của [DESIGN.md](../../docs/08-uidesign/DESIGN.md) (vàng vé, thang mực, màu ngữ nghĩa). Mục này chỉ ghi phần khác hoặc phần thêm cho BTC. Không có màu MoMo và màu khung QR, vì BTC không thanh toán và không xuất trình vé trên giao diện này.

**Vàng vé - Primary (#FFC629)**

- Một nút vàng cho mỗi màn hình hoặc mỗi hộp thoại. Hộp thoại mở ra được tính là một màn hình riêng.
- Khối ngày `date-stub` ở phần đầu hồ sơ sự kiện và ở dòng sự kiện là chỗ thứ hai được dùng vàng.
- Không dùng vàng cho cột biểu đồ, thanh tiến độ, tab đang chọn, mục điều hướng đang chọn.

**Thang mực trung tính**

Dùng như phía người mua. Bổ sung:

- `ink` cho thanh tiến độ bán vé, cột biểu đồ chính, bước hiện tại của trình tạo sự kiện.
- `neutral` làm nền dòng bảng khi rê chuột và nền khung dựng sơ đồ ghế.
- `border-strong` cho đường kẻ trên dòng tổng của bảng số liệu (2px).

**Màu ngữ nghĩa**

Cặp chữ và nền nhạt giống phía người mua, áp dụng cho các nhóm trạng thái của BTC (bảng đầy đủ ở mục Components, Thẻ trạng thái):

- **Success (#157347 / #E5F3EA):** đang bán, mã giảm giá đang hoạt động, đã chi quyết toán, đã gửi thông báo xong.
- **Info (#1E4FC2 / #E8EEFC):** đang chờ bên khác xử lý (chờ admin duyệt, lời mời chờ chấp nhận, thông báo đã hẹn giờ), nhãn "Cần duyệt lại" cạnh trường nhập. Đồng thời là màu vòng focus.
- **Warning (#9A5800 / #FDF0E1):** BTC cần chú ý nhưng chưa phải lỗi: tạm dừng bán, quyết toán đang tạm giữ, sắp hết vé.
- **Danger (#C42B1C / #FCEAE8):** bị từ chối, đã hủy, công nợ chưa trả, lỗi biểu mẫu, và nút phá hủy trong hộp thoại xác nhận.
- **Danger hover (#A52317):** trạng thái rê chuột của `button-danger`. Không dùng ở chỗ khác.

Màu ngữ nghĩa không dùng cho số tiền. Doanh thu giảm, khoản hoàn, khoản phí vẫn là chữ `ink` có dấu trừ (−). Chỉ khi số tiền gắn với trạng thái thật (công nợ chưa trả) thì thẻ trạng thái bên cạnh mới mang màu.

**Màu dữ liệu (data-1 đến data-4)**

Bốn sắc của cùng một tông mực, từ đậm đến nhạt: #16181D, #3A4256, #5E6880, #878FA3. Dùng cho biểu đồ có nhiều chuỗi, chủ yếu là hạng vé.

- Hạng vé có thứ bậc theo giá, nên dùng thang một tông: hạng đắt nhất đậm nhất. Không dùng bảng màu cầu vồng.
- Cả bốn sắc đạt tối thiểu 3:1 trên nền `surface` (sắc nhạt nhất 3,24:1). Biểu đồ luôn đặt trên nền `surface`, không đặt trên `neutral`.
- Hai sắc kề nhau chỉ chênh khoảng 1,8:1, nên biểu đồ nhiều chuỗi bắt buộc có nhãn trực tiếp hoặc chú giải chữ, không chỉ dựa vào màu.
- Quá 4 chuỗi: giữ 3 chuỗi lớn nhất, gộp phần còn lại thành "Hạng khác" (`data-4`), chi tiết xem ở bảng ngay dưới biểu đồ.

**Màu gợi ý cho phân khu (zone-preset-1 đến zone-preset-7)**

Màu phân khu do BTC chọn và hiển thị trên sơ đồ ghế phía người mua (`seat_maps.zones[].color`). Bộ chọn màu đưa ra 7 màu gợi ý: #7A3FC4, #1F7A8C, #C2410C, #2E6BD6, #2E7D32, #B8327A, #8A6D1F. Cả 7 màu đạt tối thiểu 4:1 trên nền trắng và 3:1 so với màu ghế không chọn được (`seat-unavailable`), nên không lẫn với ghế đã bán. Bộ gợi ý cố ý không có vàng (trùng nhãn ghế đang chọn), không có mực hoặc xám đậm (trùng ghế đang chọn), không có đỏ (trùng viền lỗi ghế lẻ).

BTC vẫn được nhập mã hex tùy ý. Nếu màu tự chọn dưới 3:1 so với nền trắng hoặc so với `seat-unavailable`, bộ chọn hiện cảnh báo bằng chữ ngay dưới ô nhập và vẫn cho lưu, vì phía người mua đã có viền bổ sung cho trường hợp này.

**Chế độ tối**

Không có, giống phía người mua.

---

## Typography

Cùng hai họ chữ của phía người mua: Plus Jakarta Sans cho mọi chữ giao diện và số, JetBrains Mono cho chuỗi máy đọc. Lý do chọn font và quy tắc chữ (không IN HOA, không giãn chữ cho nhãn, line-height tiêu đề tối thiểu 1,2, tối đa hai trọng lượng mỗi vùng) giữ nguyên như [DESIGN.md](../../docs/08-uidesign/DESIGN.md).

**Khác biệt so với phía người mua**

- Không dùng `headline-display`, `body-lg`, `timer`. Không gian làm việc không có trang giới thiệu hay đoạn văn quảng bá.
- `headline-lg` cho tên sự kiện ở phần đầu hồ sơ sự kiện và tiêu đề trang cấp tổ chức (Sự kiện, Nhân sự, Quyết toán). `headline-md` cho tiêu đề vùng nội dung. `headline-sm` cho tên sự kiện trong danh sách và tiêu đề hộp thoại.
- Cỡ chữ mặc định trong bảng là `table-cell` 14px có `tnum`. Trường nhập vẫn 16px (`body-md`) để iOS không tự phóng to.

**Token thêm cho số liệu**

- `figure-lg` (28px, 700, `tnum`): con số chính trong dải chỉ số: vé đã bán, doanh thu gộp, số người đã vào cổng. Chỉ dùng cho số thật của dữ liệu, không dùng cho số trang trí.
- `figure-md` (20px, 600, `tnum`): số phụ trong dải chỉ số trên điện thoại, từng ô của ô nhập OTP.
- `table-cell` (14px, 400, `tnum`): mọi ô bảng. Cột số căn phải để hàng nghìn thẳng hàng.
- `price-md` và `price-lg`: dòng tổng của bảng và số tiền cuối của bản kê quyết toán.

**Quy tắc viết số**

- Tiền: `Intl.NumberFormat` theo ngôn ngữ, VND, số nguyên, ví dụ "1.250.000.000 ₫". Không viết tắt thành "1,25 tỷ" trong bảng và bản kê. Chỉ trục biểu đồ được viết gọn ("1,2 tỷ", "500 tr").
- Khoản trừ: dấu trừ chuẩn U+2212, ví dụ "−62.500.000 ₫". Không dùng ngoặc đơn kiểu kế toán, không tô đỏ.
- Tỷ lệ: một chữ số thập phân khi dưới 10% ("4,5%"), số nguyên khi từ 10% trở lên ("70%").
- Số lượng vé luôn đi với mẫu số khi có ý nghĩa: "8.412 / 12.000 vé".

**JetBrains Mono**

`code-md` cho mã giảm giá, mã đơn hàng, mã vé, mã số thuế, số tài khoản ngân hàng đã che, mã tham chiếu chuyển khoản. Đây là các chuỗi BTC phải đối chiếu với ngân hàng, tổng đài hoặc giấy tờ.

---

## Layout

**Lưới và breakpoint**

- Kiểm tra bắt buộc ở 375px và 1280px, thêm 1440px cho các trang có bảng rộng.
- Điện thoại: một cột, lề 16px. Desktop: lề 40px, nội dung tối đa `workspace-max` 1360px cho trang có bảng, `content-max` 1200px cho trang khác. Lưới 12 cột, `gutter-desktop` 24px.
- Thang khoảng cách bội số 4px như phía người mua. Khoảng cách giữa các vùng trong một trang là `2xl` 32px. Mật độ cao hơn phía người mua: không dùng `3xl` và `4xl` giữa các vùng trong trang làm việc.
- Biểu mẫu dài giới hạn `reading-max` 720px, căn trái. Không kéo trường nhập tràn hết chiều ngang 1360px.

**Khung không gian tổ chức**

Không dùng sidebar dashboard. Không gian tổ chức chỉ có 5 mục cấp tổ chức, và đối tượng làm việc chính là từng sự kiện, nên điều hướng có hai tầng:

1. **Header cấp tổ chức** (`workspace-header`, cao 56px, nền `surface`, `divider` dưới): bên trái là logo Tickeasy, đường chia dọc, logo và tên hiển thị tổ chức kèm vai trò của người dùng ("Quản lý tổ chức"). Giữa là 5 mục điều hướng chữ `org-nav-item`: Sự kiện, Mẫu sơ đồ ghế, Nhân sự, Quyết toán, Tổ chức. Mục đang chọn có chữ `ink` và gạch chân 2px `ink`. Bên phải là thông báo và menu tài khoản; menu tài khoản có lối "Chuyển sang mua vé" để về không gian cá nhân. Nhân viên quản lý sự kiện chỉ thấy Sự kiện, Mẫu sơ đồ ghế, Nhân sự.
2. **Hồ sơ sự kiện:** khi mở một sự kiện, dưới header là `event-header` rồi hàng tab `event-tab`: Tổng quan, Thông tin, Suất diễn, Hạng vé và sơ đồ, Khuyến mãi, Người tham dự, Thông báo, Nhân sự sự kiện, Quyết toán (chỉ Quản lý tổ chức, chỉ hiện khi đã có quyết toán). Tab đang chọn có gạch chân 2px `ink`. Hàng tab dính dưới header khi cuộn.

Trên điện thoại: header thu còn logo tổ chức, tên trang hiện tại và nút menu; menu mở thành bottom sheet chứa 5 mục. Hàng tab sự kiện cuộn ngang, tab đang chọn luôn cuộn vào vùng nhìn thấy.

**Bố cục các màn hình chính**

- **Danh sách sự kiện (trang mặc định của không gian tổ chức):** tiêu đề "Sự kiện" và nút vàng "Tạo sự kiện" cùng một hàng. Dưới là hàng chip lọc trạng thái kèm số lượng ("Đang bán 3", "Nháp 2"). Danh sách chia nhóm theo việc cần làm, không theo thời gian tạo: "Cần xử lý" (bị từ chối, thay đổi bị từ chối, quyết toán tạm giữ) luôn ở trên cùng nếu có; tiếp đến "Đang bán và sắp diễn" xếp theo suất diễn gần nhất; rồi "Nháp và chờ duyệt"; cuối là "Đã kết thúc" và "Đã hủy" thu gọn. Mỗi sự kiện là một `event-ledger-row`.
- **Tổng quan sự kiện:** trên cùng là `stat-strip` gồm tối đa 4 chỉ số: vé đã bán trên tổng phát hành, doanh thu gộp, vé đã hoàn, tỷ lệ vào cổng (chỉ hiện từ khi mở soát vé suất đầu tiên). Dưới là bảng hạng vé có thanh tiến độ bán, rồi biểu đồ vé bán theo ngày, rồi bảng suất diễn. Desktop: bảng hạng vé 8/12, cột phải 4/12 chứa "Việc cần làm" (các mục đang chờ xử lý, đã có liên kết đến chỗ sửa) và thông tin phí đã chốt. Điện thoại: một cột theo đúng thứ tự trên, "Việc cần làm" lên đầu nếu có.
- **Ngày diễn:** khi một suất diễn đang trong khung soát vé, tab Tổng quan chèn khối vào cổng thời gian thực lên đầu: số đã vào trên tổng vé (`figure-lg`), thanh tiến độ, thời điểm cập nhật cuối ("Cập nhật lúc 19:42:10"), lối tắt "Gửi thông báo cho người có vé". Khối này được thiết kế cho điện thoại trước.
- **Tạo sự kiện:** trình tạo năm bước có đánh số, vì các bước phụ thuộc nhau thật: 1 Thông tin, 2 Suất diễn, 3 Sơ đồ và hạng vé, 4 Chính sách bán và hoàn vé, 5 Xem lại và gửi duyệt. Desktop: biểu mẫu 720px bên trái, bên phải là cột 4/12 "Xem trước trên trang người mua" (dùng chính component của phía người mua). Điện thoại: một cột, xem trước là nút mở toàn màn hình. Nháp tự lưu sau mỗi lần rời trường, kèm dòng "Đã lưu nháp lúc 14:02".
- **Sửa sự kiện đã duyệt:** không dùng trình tạo. Các tab Thông tin, Suất diễn, Hạng vé và sơ đồ là biểu mẫu từng vùng, không đánh số. Trường thuộc nhóm thay đổi quan trọng có nhãn `field-review-flag` "Cần duyệt lại". Khi lưu có trường loại này, hiện hộp thoại `change-diff` trước khi gửi.
- **Dựng sơ đồ ghế:** màn hình công cụ duy nhất trong hệ thống. Desktop từ 1024px: thanh công cụ trên, khung dựng `seat-editor-canvas` ở giữa, `inspector-panel` 320px bên phải để sửa phân khu hoặc ghế đang chọn. Dưới 1024px chỉ có chế độ xem sơ đồ và danh sách phân khu, kèm câu "Mở trên máy tính để dựng hoặc sửa sơ đồ ghế".
- **Khuyến mãi:** bảng mã giảm giá và chương trình giá ưu đãi của sự kiện. Tạo hoặc sửa mã mở trang biểu mẫu riêng, không dùng hộp thoại, vì có nhiều điều kiện.
- **Người tham dự:** bảng vé theo suất diễn, lọc theo hạng vé và trạng thái, tìm theo mã đơn. Nút "Xuất danh sách" kèm dòng nói rõ số điện thoại và email đã được che.
- **Thông báo:** danh sách các lần gửi kèm trạng thái và số người nhận. Soạn thông báo: chọn suất diễn (hoặc toàn sự kiện), kênh, tiêu đề, nội dung; bên phải là bản xem trước email và số người nhận dự kiến.
- **Quyết toán:** cấp tổ chức là bảng các kỳ quyết toán theo sự kiện, kèm dòng tổng công nợ chưa trả nếu có. Chi tiết một kỳ là bản kê dạng sổ (xem Components, Bản kê quyết toán), giới hạn 960px để đọc như một chứng từ.
- **Nhân sự:** bảng thành viên (tên, email, vai trò, sự kiện được gán) và bảng lời mời đang chờ. Nút vàng "Mời nhân sự".
- **Hồ sơ tổ chức:** hai vùng tách bạch: "Thông tin hiển thị" sửa trực tiếp, và "Pháp lý và tài khoản nhận tiền" chỉ đọc kèm nút yêu cầu thay đổi (Chỉ Người đại diện) và trạng thái yêu cầu đang chờ.
- **Đăng ký BTC:** biểu mẫu nhiều bước có đánh số (thông tin pháp lý, người đại diện, tài khoản nhận tiền, hiển thị, hợp đồng). Khi hồ sơ đang chờ duyệt, không gian tổ chức chỉ có một trang trạng thái hồ sơ: trạng thái, hạn xử lý dự kiến, và khi "Cần bổ sung" thì liệt kê đúng các trường admin yêu cầu sửa kèm ghi chú, các trường còn lại khóa.

---

## Elevation & Depth

Giữ nguyên quy tắc phẳng của phía người mua: thứ bậc đến từ nền `neutral`, vùng `surface` và `divider`, không từ đổ bóng.

- Header cấp tổ chức và hàng tab sự kiện khi dính không có bóng, chỉ có `divider` dưới.
- Đổ bóng chỉ dùng cho lớp nằm trên nội dung: `0 8px 24px rgba(22, 24, 29, 0.16)` cho hộp thoại, popover, menu, bottom sheet; `0 -4px 16px rgba(22, 24, 29, 0.12)` cho thanh hành động dính đáy trên điện thoại.
- Hộp thoại có lớp phủ `ink` 40%, không làm mờ nền.
- Bảng, dải chỉ số, dòng sự kiện không có bóng. Bảng không vừa có viền ngoài vừa có nền xen kẽ vừa có bóng: chỉ dùng đường kẻ ngang `divider` giữa các dòng.

---

## Shapes

Giữ nguyên ngôn ngữ "giấy in" của phía người mua: `sm` 4px cho nút, trường nhập, chip, thẻ trạng thái, khối ngày, ô màu phân khu; `md` 8px cho hộp thoại, bottom sheet (hai góc trên), khung xem trước; `full` chỉ cho ảnh đại diện, chấm trạng thái và hai đầu thanh tiến độ. Không có bo góc từ 12px trở lên.

- Vùng nội dung lớn (bảng, dải chỉ số, biểu mẫu) là khối `surface` góc vuông (`none`) trên nền `neutral`, giống trang sổ, không phải thẻ bo tròn.
- Hình cuống vé (răng cưa, khấc tròn) không xuất hiện trong không gian tổ chức, trừ khung "Xem trước trên trang người mua" khi đang hiển thị đúng component vé hoặc tóm tắt đơn của phía người mua. Bản kê quyết toán, dải chỉ số, dòng sự kiện không dùng hình cuống vé.

---

## Components

Các component dùng chung với phía người mua (nút, trường nhập, chip lọc, khối ngày, đường chia) giữ hành vi như [DESIGN.md](../../docs/08-uidesign/DESIGN.md). Mục này ghi điểm khác và component riêng của BTC.

**Nút**

- Cao 44px thay vì 48px, vì không gian làm việc dày hơn và chủ yếu dùng chuột. Vùng chạm vẫn đạt `tap-min` 44px.
- `button-primary`: một nút mỗi màn hình hoặc hộp thoại, cho việc tiếp theo nên làm.
- `button-secondary`: Tạm dừng bán, Mở bán lại, Xuất danh sách, Xem trước.
- `button-tertiary`: thao tác phụ trong dòng bảng (Sửa, Gửi lại lời mời, Thu hồi).
- `button-danger`: chỉ xuất hiện bên trong hộp thoại xác nhận phá hủy (Hủy sự kiện, Hủy suất diễn, Gỡ thành viên, Xóa nháp). Ở trang bình thường, lối vào các thao tác này là `button-tertiary` chữ `danger`, đặt ở cuối trang hoặc trong vùng "Thao tác khác", không đặt cạnh nút vàng.
- Trạng thái tải và vô hiệu như phía người mua: nhãn đổi thành động từ đang diễn ra ("Đang gửi duyệt..."), vô hiệu luôn kèm lý do.

**Phần đầu hồ sơ sự kiện**

`event-header`, nền `surface`, đệm 24px (16px trên điện thoại):

- Bên trái là `date-stub` của suất diễn gần nhất chưa diễn ra, kèm "+N suất" nếu có nhiều suất. Sự kiện đã kết thúc dùng suất cuối.
- Giữa: tên sự kiện (`headline-lg`, tối đa 2 dòng), thẻ trạng thái, một dòng `body-sm` `ink-subtle`: địa điểm · thành phố · số suất diễn · tỷ lệ phí đã chốt (chỉ Quản lý tổ chức).
- Bên phải: một hành động chính theo trạng thái. Nháp: vàng "Gửi duyệt". Bị từ chối: vàng "Sửa và gửi lại". Đang bán: `button-secondary` "Tạm dừng bán" và lối "Xem trang sự kiện". Tạm dừng bán: vàng "Mở bán lại".
- Ngay dưới là thông báo trạng thái nếu có: `notice-review-pending` ("Thay đổi giá hạng VIP đang chờ duyệt. Trang bán vé vẫn hiển thị giá cũ."), `notice-review-rejected` (kèm ghi chú của admin, nguyên văn), `notice-sale-paused` ("Đã tạm dừng bán lúc 10:15 bởi Nguyễn An. Người đang giữ chỗ vẫn thanh toán được trong 10 phút."). Các thông báo này là khối nền nhạt, không có viền trái dày.

**Dòng sự kiện**

`event-ledger-row`, là dạng sổ của `event-row` phía người mua:

- Khối ngày, ảnh banner 16:9 (rộng 96px trên điện thoại, 160px trên desktop), tên sự kiện tối đa 2 dòng, thẻ trạng thái.
- Cột số căn phải trên desktop: vé đã bán / tổng phát hành kèm `sales-meter`, doanh thu gộp (chỉ vai trò có quyền xem).
- Dòng "việc tiếp theo" bằng chữ khi có: "Admin yêu cầu sửa 2 mục", "Còn thiếu chính sách hoàn vé", "Quyết toán sẵn sàng".
- Trên điện thoại, cột số xuống dưới tên sự kiện thành một dòng `table-cell`.
- Cả dòng là một liên kết đến tab Tổng quan. Không có menu ba chấm trên từng dòng.

**Dải chỉ số**

`stat-strip`: một khối `surface` duy nhất chia thành tối đa 4 ô bằng đường chia dọc `divider`, không phải 4 thẻ rời. Mỗi ô có nhãn (`body-sm`, `ink-muted`), giá trị (`stat-value`, `figure-lg`), và một dòng ngữ cảnh khi có ý nghĩa ("trên 12.000 vé phát hành", "đã hoàn 38 vé"). Không có mũi tên tăng giảm, phần trăm so với kỳ trước, sparkline hay biểu tượng: dữ liệu nghiệp vụ không có kỳ so sánh. Trên điện thoại chia lưới 2 x 2, giá trị dùng `figure-md`.

**Thanh tiến độ bán vé**

`sales-meter-track` nền `border`, `sales-meter-fill` nền `ink`, cao 6px. Luôn đi kèm số bằng chữ ("812 / 1.000"), không đứng một mình. Khi hạng vé dưới 10% vé còn lại, thêm thẻ `status-tag-attention` "Sắp hết" cạnh số, thanh vẫn màu `ink`. Hết vé: thanh đầy và thẻ `status-tag-neutral` "Hết vé".

**Bảng số liệu**

Thành phần dùng nhiều nhất của không gian tổ chức.

- `data-table-head`: chữ `label-md` `ink-muted`, viết hoa chữ cái đầu, không IN HOA. Đường kẻ dưới 1px `border-strong`. Dính trên đầu khi cuộn bảng dài.
- `data-table-row`: cao 48px, `table-cell`, đường kẻ dưới 1px `border`, rê chuột đổi nền `neutral`. Không dùng nền xen kẽ.
- Cột chữ căn trái, cột số và tiền căn phải, cột trạng thái căn trái. Tên dài cắt bằng dấu ba chấm sau 2 dòng, rê chuột hoặc focus hiện đầy đủ.
- `data-table-total`: dòng tổng cuối bảng, đường kẻ trên 2px `border-strong`, số `price-md`.
- Sắp xếp: bấm tiêu đề cột có thể sắp xếp, mũi tên nhỏ cạnh tiêu đề đang sắp xếp. Không phải cột nào cũng sắp xếp được.
- Chọn nhiều dòng chỉ có ở bảng cần thao tác hàng loạt thật (thu hồi nhiều lời mời). Bảng báo cáo không có ô chọn.
- Phân trang 50 dòng, hiển thị "1-50 trên 12.000 vé".
- Trên điện thoại: bảng đối tượng (sự kiện, thành viên, mã giảm giá, lần gửi thông báo) chuyển thành danh sách dòng xếp chồng: dòng 1 là tên và trạng thái, dòng 2 là các số chính. Bảng số liệu nhiều cột (bản kê quyết toán, vé bán theo ngày) giữ dạng bảng, cuộn ngang trong khung của bảng, cột đầu dính trái. Đây là cuộn ngang có chủ đích, trang không bị tràn ngang.

**Trình tạo nhiều bước**

Chỉ dùng cho tạo sự kiện mới và đăng ký BTC, nơi các bước phụ thuộc nhau thật.

- Hàng bước nằm trên biểu mẫu: `stepper-step` gồm số thứ tự và tên bước. Bước hiện tại `stepper-step-current` nền `ink`; bước xong `stepper-step-done` có dấu tích; bước chưa tới chữ `ink-muted`. Trên điện thoại chỉ hiện "Bước 3/5 · Sơ đồ và hạng vé" và thanh tiến độ mảnh.
- Được quay lại bước trước mà không mất dữ liệu. Không cho nhảy tới bước sau khi bước hiện tại còn lỗi; nút "Tiếp tục" vô hiệu kèm danh sách lỗi.
- Bước "Xem lại và gửi duyệt" liệt kê từng vùng kèm liên kết "Sửa", các mục còn thiếu ghi thành danh sách chữ `danger` ở đầu trang.

**Biểu mẫu**

- Trường nhập như phía người mua, cao 44px, nhãn luôn nằm trên. Đánh dấu trường không bắt buộc bằng chữ "(không bắt buộc)" thay vì rải dấu sao khắp nơi.
- Nhóm trường theo vùng có tiêu đề `headline-sm` và một câu giải thích khi vùng đó có hệ quả nghiệp vụ.
- `field-review-flag` "Cần duyệt lại" đặt ngay sau nhãn của trường thuộc nhóm thay đổi quan trọng (tên sự kiện, địa điểm, ngày giờ suất diễn, tăng giá, giảm tổng số vé, thêm hạng vé, chính sách hoàn vé). Chỉ hiện khi sự kiện đã từng được duyệt.
- Trường tiền có hậu tố "₫", tự định dạng phân cách hàng nghìn khi rời trường, bàn phím số trên điện thoại.
- Trường ngày giờ luôn ghi rõ múi giờ địa điểm ("Giờ Việt Nam, GMT+7").
- Ràng buộc được nói ngay cạnh trường bằng `input-helper`, không đợi bấm gửi: "Tối đa 80% giá vé", "Không nhỏ hơn 1.284 vé đã bán", "Sức chứa địa điểm: 15.000".
- Tải tệp (banner, CCCD, giấy phép): vùng thả tệp có viền đứt 1px `border-strong`, ghi rõ định dạng, dung lượng, tỷ lệ khuyến nghị. Sau khi tải hiện tên tệp, ảnh thu nhỏ và nút "Thay tệp". Banner có khung xem trước cắt 16:9 đúng như phía người mua.

**Hạng vé**

Bảng hạng vé trong tab "Hạng vé và sơ đồ": tên, loại (Có ghế / Không đánh số), phân khu áp dụng (ô màu `zone-swatch` nhỏ kèm tên), giá, tổng số vé, tối đa mỗi đơn, thời gian bán. Giá ưu đãi theo giai đoạn hoặc số lượng là dòng con thụt vào dưới hạng vé, ghi điều kiện bằng chữ ("Giá 350.000 ₫ cho 100 vé đầu" hoặc "đến 20/10/2026"). Hạng vé không đánh số không có cột ghế.

**Dựng sơ đồ ghế**

- `seat-editor-canvas` nền `neutral`, có thể phóng to, kéo. Ghế cỡ tối thiểu 20px khi thu nhỏ hết, nhãn ghế chỉ hiện từ mức phóng 100%.
- Công cụ: tạo phân khu, thêm dãy ghế (số hàng, số ghế mỗi hàng, cách đánh số), chọn nhiều ghế, xóa ghế, đổi nhãn. Mỗi công cụ là nút có biểu tượng kèm nhãn chữ, không có biểu tượng đứng một mình.
- `inspector-panel` 320px bên phải hiển thị thuộc tính của phân khu hoặc ghế đang chọn: tên, loại (Có ghế / Không đánh số), màu (bộ chọn `zone-swatch` gồm 7 màu gợi ý và ô nhập hex), sức chứa với phân khu không đánh số, số ghế với phân khu có ghế.
- Phần tử đang chọn có viền 2px `info`, không đổi màu phân khu.
- Chế độ "Xem như người mua" tô thử vài ghế bằng `seat-preview-unavailable` cạnh màu phân khu, để BTC kiểm tra màu đã chọn có lẫn với ghế đã bán không.
- Sơ đồ đã gắn với suất diễn đang bán ở trạng thái khóa: công cụ ẩn, đầu khung hiện "Sơ đồ đã khóa vì suất diễn đã mở bán. Tạo mẫu mới để dùng cho sự kiện khác."
- Luôn có bảng tóm tắt dưới khung: số phân khu, tổng ghế, sức chứa không đánh số, cảnh báo nếu tổng sức chứa vượt sức chứa địa điểm.

**Xem lại thay đổi trước khi gửi duyệt**

`change-diff` trong hộp thoại: mỗi trường thay đổi là một dòng gồm tên trường, giá trị cũ (gạch ngang, `ink-subtle`) và giá trị mới (`ink`, đậm 600). Không dùng nền đỏ và xanh kiểu so sánh mã nguồn. Dưới danh sách là ô "Lý do thay đổi" (bắt buộc, gửi kèm cho admin) và câu "Trang bán vé tiếp tục hiển thị thông tin cũ đến khi admin duyệt". Nút vàng "Gửi duyệt thay đổi".

**Xác nhận thao tác ảnh hưởng người mua**

Áp dụng cho Hủy sự kiện, Hủy suất diễn và Tạm dừng bán. Hộp thoại gồm:

- Tiêu đề nói đúng việc sẽ làm: "Hủy suất diễn 19:30, T7 18/10/2026?".
- `impact-summary` với Hủy: số vé bị ảnh hưởng, tổng tiền sẽ hoàn 100% cho người mua, phí cổng thanh toán ước tính sẽ thành công nợ của BTC, câu "Không thể khôi phục sau khi hủy". Với Tạm dừng bán dùng nền `warning-surface` và nói rõ người đang giữ chỗ vẫn thanh toán được.
- Ô "Nội dung thông báo gửi người mua" (bắt buộc với hủy), có sẵn mẫu để sửa.
- Bước xác thực OTP (`otp-input`, 6 ô 48px, `figure-md`) cho hủy sự kiện, hủy suất diễn và các yêu cầu của Người đại diện. Có đếm ngược gửi lại mã bằng chữ ("Gửi lại mã sau 45 giây").
- Nút `button-danger` với động từ cụ thể ("Hủy suất diễn và hoàn tiền"), nút phụ "Giữ suất diễn". Không có nút vàng trong hộp thoại phá hủy.

**Thẻ trạng thái**

Năm kiểu thẻ theo nhóm ý nghĩa, luôn có chữ, không dùng chấm màu đơn lẻ:

| Kiểu | Ý nghĩa | Dùng cho |
|---|---|---|
| `status-tag-positive` | Đang chạy bình thường hoặc đã xong | Sự kiện đang bán; mã giảm giá hoạt động; quyết toán đã chi; thông báo đã gửi xong; công nợ đã trả; hồ sơ đã duyệt |
| `status-tag-waiting` | Đang chờ bên khác | Chờ duyệt; thay đổi chờ duyệt; lời mời chờ chấp nhận; thông báo đã hẹn giờ, đang gửi; quyết toán đã chốt, đã chi một phần |
| `status-tag-attention` | BTC cần chú ý | Tạm dừng bán; sắp hết vé; mã giảm giá tạm dừng; quyết toán tạm giữ; công nợ trả một phần; hồ sơ cần bổ sung |
| `status-tag-negative` | Bị chặn hoặc kết thúc bất lợi | Bị từ chối; đã hủy; thông báo gửi thất bại; công nợ chưa trả; tổ chức bị tạm khóa |
| `status-tag-neutral` | Trạng thái tĩnh | Nháp; chờ mở bán; đã kết thúc; hết vé; mã hết lượt, hết hạn; lời mời hết hạn; quyết toán đang lập |

Nhãn chữ lấy đúng thuật ngữ nghiệp vụ, không đặt tên mới. Không dùng thẻ cho nội dung tiếp thị hay đánh giá ("Bán chạy", "Hiệu quả").

**Biểu đồ**

- Chỉ ba loại: cột theo ngày (vé bán, doanh thu gộp theo ngày), cột chồng hoặc thanh ngang theo hạng vé, thanh tiến độ cho tỷ lệ vào cổng. Không dùng biểu đồ tròn, biểu đồ vành khuyên, đồng hồ đo hay bản đồ nhiệt.
- Chuỗi đơn dùng `chart-series-1` (`ink`). Nhiều hạng vé dùng `chart-series-1` đến `chart-series-4` theo thứ tự giá giảm dần.
- Trục và lưới: chữ `label-sm` `ink-subtle`, đường lưới ngang 1px `border`, không có lưới dọc. Trục giá trị bắt đầu từ 0.
- Không tô vùng dưới đường, không gradient, không bóng, không bo đầu cột quá 2px.
- Rê chuột hoặc focus một cột hiện popover: ngày, số vé, doanh thu gộp của ngày đó.
- Mỗi biểu đồ có nút chuyển "Xem dạng bảng" hiển thị đúng số liệu đó, phục vụ trình đọc màn hình và người cần số chính xác.
- Ngày chưa có dữ liệu vẫn hiển thị trên trục với giá trị 0, không bỏ qua.

**Bản kê quyết toán**

Trang chi tiết một kỳ quyết toán, đọc như chứng từ:

- Đầu trang: tên sự kiện, thẻ trạng thái quyết toán, các mốc bằng chữ: "Ngày kết thúc suất cuối (D): 18/10/2026 · Lập quyết toán: 23/10/2026 · Hạn giải ngân: 06/11/2026".
- Bảng khoản mục theo thứ tự cố định: Doanh thu bán vé (theo từng hạng: số lượng, đơn giá, thành tiền), Giảm giá do BTC tài trợ, Phí nền tảng (ghi tỷ lệ đã chốt), Phí cổng thanh toán, Hoàn tiền cho người mua, Phần BTC được hưởng từ vé hoàn, Điều chỉnh. Khoản cộng không có dấu, khoản trừ có dấu −.
- Dòng tổng "Doanh thu ròng của BTC" dùng `price-lg`, đường kẻ trên 2px `border-strong`. Ngay dưới là công thức bằng chữ thường: "Doanh thu ròng = Doanh thu gộp − Giảm giá do BTC tài trợ − Phí nền tảng − Phí cổng thanh toán − Hoàn tiền + Phần được hưởng từ vé hoàn".
- Giảm giá do Tickeasy tài trợ hiển thị ở dòng chú thích riêng, nói rõ không trừ vào doanh thu của BTC.
- Lịch sử giải ngân: bảng ngày chuyển, số tiền, tài khoản nhận (số tài khoản che, `code-md`), mã tham chiếu.
- Công nợ (nếu có) là vùng riêng phía dưới: lý do, số tiền, trạng thái, đã trả, còn lại. Không cấn trừ ngầm vào doanh thu ròng trên giao diện.
- Nút "Tải bản kê" (PDF hoặc CSV) là `button-secondary`. Trang này không có nút vàng vì BTC không có hành động bắt buộc.

**Mã giảm giá**

Bảng mã: mã (`code-chip`), loại giảm (phần trăm kèm mức tối đa, hoặc số tiền cố định), phạm vi (toàn sự kiện hoặc hạng vé), đã dùng / tối đa kèm thanh tiến độ, hiệu lực từ đến, trạng thái. Biểu mẫu tạo mã có vùng "Ví dụ trên một đơn" tự tính lại theo dữ liệu đang nhập: giá vé gốc, số tiền giảm, người mua trả, phí nền tảng tính trên số thực thu. BTC thấy ngay mã này lấy bao nhiêu từ doanh thu của mình.

**Gửi thông báo**

Biểu mẫu soạn gồm: phạm vi (toàn sự kiện hoặc một suất diễn), kênh (Email, SMS), tiêu đề, nội dung, gửi ngay hoặc hẹn giờ. Bên phải là bản xem trước và số người nhận dự kiến cập nhật theo phạm vi ("Sẽ gửi tới 3.204 người có vé suất 19:30, T7 18/10"). SMS hiển thị số ký tự và số tin. Nút vàng "Gửi thông báo" mở hộp thoại xác nhận nhắc lại số người nhận. Lịch sử gửi hiển thị đã gửi, thất bại trên tổng.

**Nhân sự**

Bảng thành viên: ảnh đại diện tròn chữ cái đầu, tên, email, vai trò, sự kiện được gán (tối đa 2 tên rồi "+N sự kiện"), thao tác trong dòng. Người đại diện có ghi chú "Người đại diện" sau tên, không dùng biểu tượng vương miện. Lời mời đang chờ là bảng riêng phía dưới, có hạn còn lại ("Hết hạn sau 5 ngày").

**Trạng thái rỗng, đang tải, lỗi**

- Rỗng: một câu nói rõ tình trạng và một hành động tiếp theo. Ví dụ: "Chưa có sự kiện nào" và nút vàng "Tạo sự kiện"; "Chưa có vé nào được bán. Biểu đồ sẽ hiển thị từ ngày mở bán 01/10/2026". Không có hình minh họa, không dùng dữ liệu mẫu để lấp chỗ trống.
- Đang tải: khung xương tĩnh màu `border` đúng hình dạng bảng và dải chỉ số, không có ánh sáng chạy.
- Lỗi: nói điều gì xảy ra và cách xử lý, giữ nguyên dữ liệu đã nhập trong biểu mẫu.
- Số liệu đến chậm (read-model): ghi "Số liệu cập nhật lúc 14:05" dưới dải chỉ số, thay vì giả vờ thời gian thực.

---

## Imagery

- Banner sự kiện do BTC tải lên: chỉ xuất hiện ở dòng sự kiện và khung xem trước, cùng quy tắc tỷ lệ 16:9 và không đặt chữ lên trên như phía người mua.
- Giấy tờ pháp lý (CCCD, giấy chứng nhận) chỉ hiển thị cho Người đại diện, mở trong khung xem riêng, không có ảnh thu nhỏ trong danh sách.
- Không có ảnh không khí, ảnh minh họa, hình 3D trong không gian tổ chức, kể cả trang trống và trang đăng ký BTC.
- Biểu tượng: cùng bộ `lucide-react`, nét 1,75px, 20px trong nội dung. Mục điều hướng cấp tổ chức và tab sự kiện là chữ, không có biểu tượng.

---

## Motion

Giữ nguyên quy tắc chuyển động của phía người mua. Thêm:

- Số trong dải chỉ số và bộ đếm vào cổng đổi giá trị ngay lập tức, không chạy số từ 0 lên.
- Biểu đồ hiện ngay khi có dữ liệu, không mọc cột lần lượt.
- Hàng tab và trình tạo nhiều bước đổi trạng thái trong 120ms `ease-out`; không trượt nội dung qua lại khi chuyển bước.
- Khung dựng sơ đồ ghế: phóng to và kéo theo thao tác, không có quán tính trang trí.

---

## Content & Voice

Giữ quy tắc của phía người mua: hai ngôn ngữ, không trộn trên một màn hình; câu ngắn, cụ thể; nút là động từ; lỗi nói cách sửa; không emoji, không dấu chấm than, không khẩu hiệu.

**Thuật ngữ thống nhất**

Dùng đúng một từ cho một khái niệm trên toàn không gian tổ chức, lấy theo tài liệu nghiệp vụ:

| Dùng | Không dùng |
|---|---|
| Sự kiện, Suất diễn | Show, Buổi, Session |
| Hạng vé, Phân khu, Sơ đồ ghế | Loại vé, Khu vực, Seatmap |
| Vé không đánh số | Vé GA, Vé đứng (trừ khi BTC tự đặt tên hạng vé) |
| Tạm dừng bán, Mở bán lại | Pause, Ngừng bán |
| Gửi duyệt, Chờ duyệt, Cần duyệt lại | Submit, Review |
| Doanh thu gộp, Doanh thu ròng | Doanh số, Lợi nhuận, Tiền về |
| Phí nền tảng, Phí cổng thanh toán | Phí dịch vụ, Phí MoMo (trừ khi ghi chú nguồn phí) |
| Quyết toán, Giải ngân, Công nợ | Thanh toán cho BTC, Nợ |
| Tổng quan | Dashboard |
| Thông báo cho người có vé | Campaign, Chiến dịch |

**Giọng văn theo tình huống**

- Hệ quả trước, hành động sau: "Tăng giá hạng VIP cần admin duyệt lại. Giá cũ vẫn áp dụng đến khi được duyệt."
- Khi admin từ chối hoặc yêu cầu bổ sung: hiển thị nguyên văn ghi chú của admin, kèm tên trường cần sửa, không diễn giải lại.
- Không chào hỏi kiểu "Chào mừng trở lại" trên đầu trang, không câu cổ vũ khi bán được vé.
- Ngày giờ theo giờ địa điểm như phía người mua. Bảng và bản kê dùng dạng đầy đủ "18/10/2026 19:30"; dòng ngữ cảnh dùng dạng tương đối khi dưới 24 giờ ("Cập nhật 3 phút trước").

---

## Accessibility

Giữ nguyên các yêu cầu của phía người mua (WCAG 2.2 AA, vòng focus 2px `info`, trạng thái không chỉ bằng màu, phóng to chữ 200%). Thêm:

- Bảng dùng `<table>` đúng ngữ nghĩa, có `<caption>` (có thể ẩn), `scope` cho tiêu đề, `aria-sort` cho cột đang sắp xếp.
- Biểu đồ có tên bằng chữ mô tả nội dung chính và chế độ "Xem dạng bảng".
- Khung dựng sơ đồ ghế có thao tác bàn phím cho chọn, di chuyển (phím mũi tên), xóa; mọi thuộc tính sửa được qua `inspector-panel` mà không cần kéo thả.
- Bộ đếm vào cổng không đọc mỗi lần cập nhật; thông báo qua `aria-live` ở các mốc 25%, 50%, 75%, 90%.
- Hộp thoại giữ focus bên trong, phím Esc đóng hộp thoại không phá hủy; hộp thoại phá hủy đặt focus ban đầu vào nút "Giữ", không vào nút phá hủy.
- Ô nhập OTP nhận dán cả chuỗi 6 số và hỗ trợ `autocomplete="one-time-code"`.

---

## Do's and Don'ts

- Do: mỗi màn hình đúng một nút vàng cho việc tiếp theo; thao tác phá hủy chỉ màu đỏ và chỉ trong hộp thoại xác nhận.
- Do: nói trước ảnh hưởng tới người mua (số vé, số tiền hoàn, số người nhận) trước mọi thao tác hủy, tạm dừng, gửi thông báo.
- Do: đánh dấu "Cần duyệt lại" ngay ở trường nhập, không đợi lúc lưu mới báo.
- Do: căn phải cột số, dùng `tnum`, ghi khoản trừ bằng dấu trừ, mỗi số tổng mở được ra bản kê.
- Do: ẩn hẳn module và cột ngoài quyền của vai trò; chỉ vô hiệu kèm lý do khi bị chặn vì trạng thái dữ liệu.
- Do: thiết kế và kiểm thử với dữ liệu thật: tổ chức có 0 và 40 sự kiện, sự kiện có 1 và 20 suất diễn, 12 hạng vé, 50.000 vé, doanh thu 25.000.000.000 ₫, tên sự kiện 120 ký tự có dấu, ngày chưa bán được vé nào, quyết toán có công nợ, Nhân viên quản lý sự kiện không được gán sự kiện nào.
- Don't: dùng sidebar dashboard, lưới thẻ chỉ số (KPI card) có mũi tên tăng giảm và sparkline, bento grid.
- Don't: dùng biểu đồ tròn, vành khuyên, bảng màu cầu vồng cho hạng vé, hoặc biểu đồ không có chế độ xem dạng bảng.
- Don't: tô đỏ, tô xanh số tiền; viết tắt "tỷ", "tr" trong bảng và bản kê.
- Don't: viết IN HOA tiêu đề cột bảng; dùng nền xen kẽ cùng viền và bóng cho bảng.
- Don't: đánh số bước cho các tab sửa sự kiện. Chỉ trình tạo sự kiện mới và đăng ký BTC được đánh số.
- Don't: hiển thị số điện thoại hoặc email người mua đầy đủ ở bất kỳ đâu, kể cả tệp xuất.
- Don't: dùng hình cuống vé cho bản kê, dải chỉ số hay bất kỳ thứ gì không phải vé.
- Don't: lấp màn hình trống bằng dữ liệu mẫu, lời chào, hình minh họa.
- Danh sách đầy đủ các mẫu cấm: [slop-rules.md](../../docs/08-uidesign/slop-rules.md).
