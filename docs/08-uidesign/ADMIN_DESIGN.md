---
version: alpha
name: Tickeasy Sổ Đối Soát
description: Hệ thống thiết kế cho giao diện Quản lý nền tảng Tickeasy. Bàn làm việc của người duyệt và người giữ tiền - mực quyết định, sổ kẻ dòng chứa dữ liệu, bút dạ quang chỉ đánh dấu thứ cần mắt người.
colors:
  primary: "#16181D"
  primary-hover: "#2B2F38"
  primary-pressed: "#0B0C0F"
  on-primary: "#FFFFFF"
  ink: "#16181D"
  ink-muted: "#4A4F5A"
  ink-subtle: "#646A77"
  on-ink: "#FFFFFF"
  canvas: "#F3F4F6"
  surface: "#FFFFFF"
  surface-sunken: "#F7F8FA"
  table-header: "#EEF0F3"
  row-hover: "#F7F8FA"
  row-selected: "#E8EEFC"
  border: "#DFE2E7"
  border-strong: "#B4BAC5"
  marker: "#FFF0B8"
  marker-strong: "#FFC629"
  on-marker: "#16181D"
  success: "#157347"
  success-surface: "#E5F3EA"
  warning: "#9A5800"
  warning-surface: "#FDF0E1"
  danger: "#C42B1C"
  danger-hover: "#A82417"
  danger-surface: "#FCEAE8"
  info: "#1E4FC2"
  info-surface: "#E8EEFC"
  neutral-tag: "#4A4F5A"
  neutral-tag-surface: "#EEF0F3"
  chart-1: "#1E4FC2"
  chart-2: "#16181D"
  chart-3: "#B4BAC5"
  chart-grid: "#E6E8EC"
typography:
  title-lg:
    fontFamily: IBM Plex Sans
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.3
  title-md:
    fontFamily: IBM Plex Sans
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.35
  title-sm:
    fontFamily: IBM Plex Sans
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.4
  body-md:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: IBM Plex Sans
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.45
  label-md:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.3
  label-sm:
    fontFamily: IBM Plex Sans
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.35
  table-head:
    fontFamily: IBM Plex Sans
    fontSize: 13px
    fontWeight: 600
    lineHeight: 1.3
  table-cell:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.4
  number-md:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.4
    fontFeature: '"tnum" 1'
  number-total:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.4
    fontFeature: '"tnum" 1'
  metric-value:
    fontFamily: IBM Plex Sans
    fontSize: 28px
    fontWeight: 600
    lineHeight: 1.2
    fontFeature: '"tnum" 1'
  code-md:
    fontFamily: IBM Plex Mono
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.4
rounded:
  none: 0px
  sm: 4px
  md: 6px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 48px
  app-bar: 48px
  sidebar: 256px
  decision-panel: 360px
  control: 36px
  row: 40px
  row-head: 36px
  tap-min: 44px
  margin-mobile: 16px
  margin-desktop: 24px
  content-max: 1600px
  form-max: 720px
components:
  page:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
  app-bar:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-md}"
    height: 48px
    padding: 16px
  logo-mark:
    backgroundColor: "{colors.marker-strong}"
    textColor: "{colors.on-marker}"
    rounded: "{rounded.sm}"
    size: 24px
  environment-tag:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  sidebar:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-md}"
    width: 256px
  nav-item:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    height: 36px
    padding: 12px
  nav-item-active:
    backgroundColor: "{colors.table-header}"
    textColor: "{colors.ink}"
  nav-count:
    backgroundColor: "{colors.neutral-tag-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.number-md}"
    rounded: "{rounded.sm}"
    padding: 6px
  nav-count-overdue:
    backgroundColor: "{colors.danger-surface}"
    textColor: "{colors.danger}"
  page-header:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.title-lg}"
    padding: 24px
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: 16px
  panel-title:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.title-sm}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    height: 36px
    padding: 16px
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
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    height: 36px
    padding: 16px
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-ink}"
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    height: 36px
    padding: 16px
  button-danger-hover:
    backgroundColor: "{colors.danger-hover}"
  button-danger-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    height: 36px
    padding: 16px
  button-ghost:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    height: 36px
    padding: 8px
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    height: 36px
    padding: 12px
  input-label:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-md}"
  input-helper:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-subtle}"
    typography: "{typography.body-sm}"
  input-helper-error:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    typography: "{typography.body-sm}"
  search-global:
    backgroundColor: "{colors.surface-sunken}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    height: 36px
    width: 420px
  filter-tab:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-md}"
    height: 40px
    padding: 12px
  filter-tab-active:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
  table-head:
    backgroundColor: "{colors.table-header}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.table-head}"
    height: 36px
    padding: 12px
  table-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.table-cell}"
    height: 40px
    padding: 12px
  table-row-hover:
    backgroundColor: "{colors.row-hover}"
  table-row-selected:
    backgroundColor: "{colors.row-selected}"
  table-row-mine:
    backgroundColor: "{colors.marker}"
    textColor: "{colors.on-marker}"
  cell-number:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.number-md}"
  cell-number-negative:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    typography: "{typography.number-md}"
  cell-code:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.code-md}"
  ledger-total:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.number-total}"
    height: 44px
    padding: 12px
  ledger-double-rule:
    backgroundColor: "{colors.border-strong}"
    height: 4px
  status-tag-neutral:
    backgroundColor: "{colors.neutral-tag-surface}"
    textColor: "{colors.neutral-tag}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-info:
    backgroundColor: "{colors.info-surface}"
    textColor: "{colors.info}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-warning:
    backgroundColor: "{colors.warning-surface}"
    textColor: "{colors.warning}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-success:
    backgroundColor: "{colors.success-surface}"
    textColor: "{colors.success}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  status-tag-danger:
    backgroundColor: "{colors.danger-surface}"
    textColor: "{colors.danger}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.sm}"
    padding: 6px
  sla-due:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.number-md}"
  sla-due-soon:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.warning}"
    typography: "{typography.number-total}"
  sla-overdue:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    typography: "{typography.number-total}"
  marker-text:
    backgroundColor: "{colors.marker}"
    textColor: "{colors.on-marker}"
    rounded: "{rounded.sm}"
  metric:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.metric-value}"
    padding: 16px
  metric-label:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label-md}"
  chart-series-primary:
    backgroundColor: "{colors.chart-1}"
  chart-series-compare:
    backgroundColor: "{colors.chart-2}"
  chart-series-secondary:
    backgroundColor: "{colors.chart-3}"
  chart-gridline:
    backgroundColor: "{colors.chart-grid}"
    height: 1px
  decision-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    width: 360px
    padding: 16px
  criteria-item:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    height: 44px
    padding: 12px
  diff-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    padding: 12px
  diff-field-changed:
    backgroundColor: "{colors.marker}"
    textColor: "{colors.on-marker}"
  document-viewer:
    backgroundColor: "{colors.surface-sunken}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: 16px
  notice-info:
    backgroundColor: "{colors.info-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 12px
  notice-warning:
    backgroundColor: "{colors.warning-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 12px
  notice-danger:
    backgroundColor: "{colors.danger-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 12px
  dialog:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    width: 520px
    padding: 24px
  drawer:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    width: 480px
    padding: 24px
  audit-entry:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: 12px
  pagination:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.number-md}"
    height: 44px
  code-inline:
    backgroundColor: "{colors.surface-sunken}"
    textColor: "{colors.ink}"
    typography: "{typography.code-md}"
    rounded: "{rounded.sm}"
    padding: 4px
---

# Tickeasy Sổ Đối Soát - Design System cho Quản lý nền tảng

> Nguồn sự thật về giao diện khu vực Quản lý nền tảng (admin) trong Web App: token màu, kiểu chữ, khoảng cách, bo góc, thành phần và quy tắc dùng. Viết theo định dạng DESIGN.md của Google Stitch (bản `alpha`): token YAML ở front matter là giá trị chuẩn, phần văn bản giải thích cách áp dụng.
>
> Tài liệu này chỉ định nghĩa những gì khác với phía người mua. Các mẫu cấm ở [slop-rules.md](slop-rules.md), quy tắc code ở [dev-rules.md](dev-rules.md) và thư viện ở [techstack.md](techstack.md) vẫn áp dụng nguyên vẹn, trừ các ngoại lệ ghi rõ ở mục Do's and Don'ts. Design system phía người mua: [DESIGN.md](DESIGN.md).
>
> Khi triển khai, mọi token trong file này được export với tiền tố `admin-` (`bg-admin-primary`, `text-admin-body-md`). Cách export xem mục Token admin ở [techstack.md](techstack.md).

---

## Overview

**Sản phẩm và người dùng**

Khu vực Quản lý nền tảng là công cụ nội bộ để nhân sự Tickeasy vận hành marketplace. Người dùng là Quản lý nền tảng: tài khoản do Tickeasy tạo, mọi admin có cùng quyền, không mua vé và không thao tác sự kiện thay ban tổ chức. Họ ngồi bàn làm việc, màn hình 1280px đến 1920px, dùng chuột và bàn phím, mở trang nhiều giờ mỗi ngày và quay lại cùng một hàng đợi nhiều lần. Thiết kế chuẩn ở 1440px, kiểm tra bắt buộc ở 1280px và 375px (điện thoại chỉ để tra cứu nhanh và xử lý việc gấp, không phải nơi làm việc chính).

Đây là chỗ ra quyết định có hậu quả thật: duyệt một hồ sơ là cho một pháp nhân quyền bán vé và nhận tiền; khóa một tổ chức là tạm dừng mọi sự kiện đang bán của họ; ghi nhận "đã chi" là khẳng định tiền đã rời tài khoản tạm giữ. Sai một thao tác có thể mất tiền hoặc mất niềm tin của ban tổ chức.

**Nhiệm vụ chính của giao diện (FR06 đến FR13)**

1. **Xử lý hàng đợi duyệt đúng hạn:** hồ sơ ban tổ chức, thay đổi pháp lý và tài khoản nhận tiền, sự kiện mới, thay đổi quan trọng của sự kiện. Hồ sơ có SLA 2 ngày làm việc, quá hạn phải lộ ra ngay.
2. **Giữ tiền đúng:** đọc báo cáo quyết toán, kiểm tra từng khoản (doanh thu gộp, phí nền tảng, phí cổng, tiền hoàn, doanh thu ròng), duyệt chốt số liệu, tạm giữ khi có tranh chấp, ghi nhận đã chi trước hạn D+15, theo dõi công nợ.
3. **Kiểm soát rủi ro:** tìm và khóa hoặc mở tài khoản, tạm khóa tổ chức, chỉ định lại Người đại diện, gỡ nội dung vi phạm.
4. **Cấu hình nền tảng:** tỷ lệ phí (chung, theo ban tổ chức, theo sự kiện), danh mục, sự kiện nổi bật, mã giảm giá do sàn tài trợ, tham số hệ thống (SLA, thời hạn bổ sung, thời hạn lời mời).
5. **Nắm tình hình:** dashboard toàn nền tảng (GMV, số ban tổ chức, số sự kiện).

Thứ tự trên là thứ tự ưu tiên thị giác. Dashboard xếp cuối vì admin mở trang để làm việc, không để ngắm số. Trang đầu tiên sau khi đăng nhập là danh sách việc cần làm, không phải biểu đồ.

**Ý tưởng nhận diện: Sổ đối soát**

Phía người mua là chiếc vé giấy. Phía admin là cuốn sổ của người kiểm soát ở phòng vé: trang giấy kẻ dòng, chữ mực, cột số thẳng hàng, gạch đôi dưới dòng tổng, và một cây bút dạ quang để đánh dấu chỗ cần xem lại. Từ đó rút ra ba quy tắc nhận diện:

- **Mực giữ quyết định.** Nút hành động chính là nút mực đặc (`primary` #16181D). Admin không có nút vàng: vàng ở phía người mua nghĩa là "mua tiếp", còn ở đây mọi quyết định đều cần cân nhắc, nên màu của quyết định là màu mực ký tên.
- **Sổ kẻ dòng chứa dữ liệu.** Bảng là thành phần hạng nhất, không phải thẻ. Đường kẻ ngang mảnh chia dòng, số căn phải, dòng tổng có gạch đôi. Thứ gì là danh sách bản ghi thì hiển thị thành bảng, không biến thành lưới thẻ.
- **Bút dạ quang chỉ đánh dấu thứ cần mắt người.** Màu `marker` (vàng nhạt, cùng gốc với vàng vé của thương hiệu) chỉ được dùng cho ba việc: trường đã thay đổi trong yêu cầu duyệt, bản ghi đang do chính admin này xử lý, và đoạn chữ khớp từ khóa tìm kiếm. Không có việc thứ tư.

**Tính cách**

Nghiêm túc, chính xác, kín đáo. Giống phần mềm kế toán tốt hơn là trang quản trị SaaS. Mật độ thông tin cao: một màn hình 1440px phải hiện được 15 đến 20 dòng hàng đợi mà không cuộn. Không chào hỏi, không minh họa, không biểu đồ trang trí. Mỗi con số trên màn hình phải truy vết được về dữ liệu nguồn.

---

## Colors

Thang trung tính giữ nguyên gốc mực của phía người mua để hai khu vực cùng một thương hiệu, nhưng nền trang xám hơn để các vùng trắng (bảng, panel) tách rõ trong phiên làm việc dài. Chỉ có giao diện sáng.

**Màu hành động**

- **Primary (#16181D) trên nền trắng:** Nút hành động chính: Duyệt, Lưu cấu hình, Xác nhận đã chi. Tương phản 17,8:1. Mỗi vùng quyết định (trang, panel quyết định, hộp thoại) có tối đa một nút primary.
- **Hover (#2B2F38) và Pressed (#0B0C0F):** Chỉ cho trạng thái tương tác của nút primary.
- **Danger (#C42B1C) và Danger hover (#A82417):** Nền nút xác nhận cuối cùng của thao tác phá hủy hoặc chặn (Khóa tài khoản, Tạm khóa tổ chức, Từ chối hồ sơ) và chỉ xuất hiện trong hộp thoại xác nhận. Ngoài hộp thoại, thao tác này dùng `button-danger-outline`.

**Thang mực và nền**

- **Ink (#16181D):** Chữ chính, tiêu đề, số liệu.
- **Ink muted (#4A4F5A):** Tiêu đề cột bảng, nhãn trường, mục điều hướng chưa chọn.
- **Ink subtle (#646A77):** Siêu dữ liệu: thời điểm, người thực hiện, ghi chú dưới trường. Tương phản 5,3:1 trên trắng, 4,9:1 trên `canvas`. Không dùng chữ nhạt hơn mức này, kể cả cho chữ vô hiệu hóa.
- **Canvas (#F3F4F6):** Nền trang, nền vùng tiêu đề trang và thanh tab lọc.
- **Surface (#FFFFFF):** Bảng, panel, hộp thoại, thanh điều hướng.
- **Surface sunken (#F7F8FA):** Nền khung xem giấy tờ, ô tìm kiếm toàn cục, mã inline.
- **Table header (#EEF0F3):** Nền hàng tiêu đề bảng và mục điều hướng đang chọn.
- **Row hover (#F7F8FA) và Row selected (#E8EEFC):** Dòng đang trỏ chuột và dòng đã chọn (đang mở ở drawer hoặc được tích chọn).
- **Border (#DFE2E7) và Border strong (#B4BAC5):** `border` cho đường kẻ dòng và viền panel; `border-strong` cho viền trường nhập, viền nút phụ và gạch đôi dòng tổng.

**Bút dạ quang**

- **Marker (#FFF0B8), chữ `on-marker` (#16181D):** Nền đánh dấu cho ba trường hợp đã nêu ở Overview. Tương phản chữ 16,1:1.
- **Marker strong (#FFC629):** Chỉ dùng cho logo Tickeasy trên thanh trên cùng. Không dùng làm nền nút, viền hay chữ.

**Màu ngữ nghĩa**

Giữ nguyên giá trị phía người mua để một trạng thái có cùng màu ở mọi nơi. Mỗi màu chỉ dùng khi có trạng thái thật của dữ liệu:

- **Success (#157347 / #E5F3EA):** Đã duyệt, đang hoạt động, đã chi.
- **Warning (#9A5800 / #FDF0E1):** Đang chờ bên khác (Cần bổ sung, chờ ban tổ chức trả công nợ), SLA sắp hết hạn, tạm dừng.
- **Danger (#C42B1C / #FCEAE8):** Bị chặn hoặc kết thúc tiêu cực (Từ chối, Đã khóa, Tạm khóa), quá hạn SLA, số tiền âm (công nợ, tiền hoàn).
- **Info (#1E4FC2 / #E8EEFC):** Đang chờ phía nền tảng xử lý (Chờ duyệt, Đang xem xét, Đã tính quyết toán). Đồng thời là màu vòng focus.
- **Neutral tag (#4A4F5A / #EEF0F3):** Trạng thái kết thúc không cần làm gì thêm (Nháp, Hết hạn, Đã hủy, Hết lượt).

**Màu biểu đồ**

`chart-1` (#1E4FC2) cho chuỗi số liệu chính, `chart-2` (#16181D) cho chuỗi so sánh (kỳ trước), `chart-3` (#B4BAC5) cho chuỗi phụ, `chart-grid` (#E6E8EC) cho lưới. Tối đa ba chuỗi trên một biểu đồ. Chi tiết dựng biểu đồ ở mục Components.

---

## Typography

Phía người mua dùng Plus Jakarta Sans: hình học, thân thiện, hợp với trang bán vé. Khu vực admin cần chữ đọc lâu không mỏi, đậm đặc thông tin, số rõ từng chữ số. Vì vậy admin dùng họ chữ riêng.

**IBM Plex Sans - chữ giao diện**

Toàn bộ chữ đọc, nhãn và số. Lý do dùng:

- **Tính cách kỹ thuật, nghiêm túc:** nét có góc cắt, độ rộng hơi hẹp, đọc như tài liệu nghiệp vụ, không như quảng cáo. Khác hẳn chữ của trang người mua nên nhân sự biết ngay mình đang ở khu vực quản trị.
- **Đọc tốt ở cỡ 13 đến 14px:** hợp với bảng dày đặc.
- **Số phân biệt rõ:** có số đều nhau (`tnum`), số 1, 7 và 0 khó nhầm, cần cho tiền, mã số thuế, số tài khoản.
- **Đủ dấu tiếng Việt:** Google Fonts có subset `vietnamese`.

**IBM Plex Mono - chuỗi máy đọc**

Cùng họ với Plex Sans nên ghép không lệch. Chỉ dùng cho `code-md`: mã đơn hàng, mã vé, mã sự kiện, mã giảm giá, mã số thuế, số tài khoản ngân hàng, mã tham chiếu chuyển khoản. Đây là các chuỗi admin phải đối chiếu từng ký tự với giấy tờ hoặc sao kê ngân hàng.

**Thang chữ**

- **Tiêu đề:** `title-lg` 24px cho tiêu đề trang (một lần mỗi trang). `title-md` 18px cho tiêu đề vùng lớn trong trang chi tiết (Thông tin pháp lý, Bảng kê quyết toán). `title-sm` 16px cho tiêu đề panel, hộp thoại, drawer.
- **Nội dung:** `body-md` 14px là cỡ mặc định của toàn khu vực. `body-sm` 13px cho siêu dữ liệu, nhật ký thao tác, ghi chú dưới trường.
- **Nhãn:** `label-md` cho nút, điều hướng, tab, nhãn trường. `label-sm` 12px chỉ cho thẻ trạng thái.
- **Bảng:** `table-head` 13px đậm 600 cho tiêu đề cột, `table-cell` 14px cho ô chữ, `number-md` cho ô số, `number-total` cho dòng tổng và số cần nhấn (SLA quá hạn).
- **Số tổng quan:** `metric-value` 28px chỉ dùng cho chỉ số trên dashboard và tổng tiền quyết toán ở đầu trang chi tiết quyết toán.

**Quy tắc chữ**

- Line-height tiêu đề tối thiểu 1,2 vì dấu tiếng Việt chồng hai tầng.
- Viết hoa chữ cái đầu câu cho tiêu đề, nhãn, tiêu đề cột, nút. Không IN HOA, không giãn chữ. Ngoại lệ: mã và giá trị enum hiển thị trong nhật ký kỹ thuật.
- Mọi cột tiền, số lượng, tỷ lệ phần trăm bật `tnum` và căn phải. Ngày giờ trong bảng cũng bật `tnum`.
- Tối đa hai trọng lượng trên một vùng (400 và 600; nút và nhãn dùng 500).
- Trường nhập dùng 14px trên desktop, 16px dưới 768px để iOS không tự phóng to.
- Biểu mẫu và đoạn văn dài (lý do từ chối, ghi chú) giới hạn chiều rộng `form-max` 720px.

---

## Layout

**Khung ứng dụng**

- **Thanh trên cùng** (`app-bar`, cao 48px, nền trắng, viền dưới `border`): logo Tickeasy, nhãn môi trường `environment-tag` "Quản trị nền tảng" (nền mực, chữ trắng), ô tìm kiếm toàn cục ở giữa, chuyển ngôn ngữ và tài khoản ở bên phải. Nhãn môi trường luôn hiển thị để admin không nhầm với tab trang người mua đang mở song song.
- **Thanh điều hướng trái** (`sidebar`, rộng 256px, nền trắng, viền phải `border`): nhóm theo công việc, không theo bảng dữ liệu. Mỗi nhóm có tiêu đề nhỏ `label-sm` màu `ink-subtle`, viết hoa chữ đầu:
  - *Việc cần xử lý:* Hồ sơ ban tổ chức, Thay đổi pháp lý, Duyệt sự kiện. Mỗi mục có `nav-count` (số việc chờ); có việc quá hạn thì dùng `nav-count-overdue` và ghi rõ "3 quá hạn".
  - *Tiền:* Quyết toán, Công nợ.
  - *Đối tác:* Tổ chức, Người dùng.
  - *Nội dung:* Danh mục, Sự kiện nổi bật, Mã giảm giá.
  - *Cấu hình:* Tỷ lệ phí, Tham số hệ thống.
  - Mục "Tổng quan" (dashboard) nằm cuối danh sách, không phải đầu.
- **Vùng nội dung:** nền `canvas`, lề `margin-desktop` 24px, rộng tối đa `content-max` 1600px. Bảng chiếm toàn bộ chiều rộng; biểu mẫu cấu hình giới hạn `form-max` 720px, căn trái.

**Lưới và khoảng cách**

- Thang khoảng cách bội số 4px như phía người mua. Admin dày hơn: khoảng cách giữa các vùng trong trang là `xl` 24px, trong panel là `lg` 16px, giữa trường nhập là `lg` 16px.
- Chiều cao điều khiển mặc định `control` 36px (nút, trường nhập, select). Dòng bảng `row` 40px, tiêu đề bảng `row-head` 36px. Trên màn hình cảm ứng và dưới 768px, mọi phần tử tương tác nâng lên `tap-min` 44px.

**Breakpoint**

- **Từ 1280px:** đầy đủ thanh điều hướng, bảng đầy đủ cột, trang duyệt chia hai cột (nội dung và panel quyết định 360px).
- **768px đến 1279px:** thanh điều hướng thu thành drawer mở từ nút menu; bảng ẩn cột phụ (đã khai báo trước cho từng bảng), panel quyết định chuyển xuống dưới nội dung.
- **Dưới 768px:** bảng chuyển thành danh sách dòng xếp chồng, mỗi dòng hiện tối đa bốn trường quan trọng nhất và thẻ trạng thái. Panel quyết định thu thành thanh dính đáy chứa các nút hành động, chạm để mở toàn bộ checklist. Bảng kê quyết toán giữ dạng bảng và cuộn ngang trong khung riêng (cuộn ngang có chủ đích, cột đầu dính trái).

**Mẫu trang**

Mọi trang admin thuộc một trong bốn mẫu. Không tạo mẫu thứ năm khi chưa cập nhật tài liệu này.

1. **Trang hàng đợi / danh sách:** `page-header` (tiêu đề, một dòng mô tả số liệu như "12 hồ sơ chờ, 3 quá hạn", hành động chính nếu có) → thanh `filter-tab` theo trạng thái kèm số đếm → hàng bộ lọc (tìm theo tên, mã số thuế, khoảng ngày) → bảng → phân trang.
2. **Trang duyệt (review workspace):** cột nội dung bên trái (thông tin, giấy tờ, so sánh thay đổi, lịch sử) và `decision-panel` 360px bên phải dính theo cuộn.
3. **Trang chi tiết bản ghi:** tiêu đề và thẻ trạng thái → dải thông tin chính (2 đến 4 cặp nhãn-giá trị) → các vùng nội dung theo thứ tự quan trọng → nhật ký thao tác ở cuối. Hành động lên bản ghi đặt ở góc phải tiêu đề.
4. **Trang cấu hình:** biểu mẫu một cột rộng tối đa 720px, mỗi nhóm có tiêu đề `title-sm` và giải thích ngắn hệ quả của thay đổi, nút Lưu ở cuối nhóm.

**Bố cục các màn hình chính**

- **Việc cần xử lý (trang mặc định sau đăng nhập):** ba bảng ngắn xếp dọc theo thứ tự: hồ sơ và thay đổi pháp lý chờ duyệt, sự kiện chờ duyệt, quyết toán cần xử lý (đã tính chưa duyệt, gần hạn D+15). Mỗi bảng tối đa 10 dòng, sắp quá hạn lên đầu, có liên kết "Xem tất cả 27". Không có lời chào, không có biểu đồ.
- **Hàng đợi hồ sơ ban tổ chức:** tab Chờ duyệt, Đang xem xét, Cần bổ sung, Đã duyệt, Từ chối, Hết hạn. Cột: tên pháp lý, loại (Cá nhân / Doanh nghiệp), mã số thuế (`code-md`), ngày nộp, hạn SLA, người xử lý, trạng thái. Hồ sơ do chính admin đang xử lý dùng `table-row-mine`. Nút "Nhận xử lý" nằm ở cuối dòng của hồ sơ chưa có người nhận.
- **Duyệt hồ sơ ban tổ chức:** cột trái có thông tin pháp lý, liên hệ, tài khoản nhận tiền, khung xem giấy tờ, lịch sử các lần nộp. Panel quyết định có bốn tiêu chí duyệt từ nghiệp vụ dạng checklist, khu vực chọn trường cần bổ sung, và các nút.
- **Duyệt sự kiện và thay đổi quan trọng:** sự kiện mới hiển thị như bản xem trước có cấu trúc (thông tin, suất diễn, hạng vé và giá, chính sách hoàn vé, tỷ lệ phí sẽ được chốt). Thay đổi quan trọng hiển thị dạng so sánh hai cột "Đang hiển thị" và "Đề xuất", chỉ những trường thuộc nhóm phải duyệt lại được đánh dấu `diff-field-changed`. Ghi rõ "Phiên bản đang hiển thị vẫn bán bình thường trong lúc chờ duyệt".
- **Quyết toán:** danh sách cột sự kiện, ban tổ chức, mốc D, hạn giải ngân (D+15), doanh thu ròng, trạng thái. Chi tiết quyết toán là bảng kê dạng sổ: doanh thu gộp, trừ phí nền tảng, trừ phí cổng, trừ tiền hoàn, cộng phần ban tổ chức hưởng từ vé hoàn, dòng tổng doanh thu ròng có gạch đôi. Khối "Tài khoản nhận tiền" hiển thị đúng tài khoản sẽ nhận, kèm cảnh báo nếu có yêu cầu đổi tài khoản đang chờ.
- **Người dùng và Tổ chức:** tìm theo email, tên, mã số thuế. Chi tiết có trạng thái, tư cách thành viên, lịch sử khóa và mở kèm lý do. Nút khóa hoặc tạm khóa ở góc phải tiêu đề dạng `button-danger-outline`.
- **Tỷ lệ phí:** ba vùng theo thứ tự ưu tiên áp dụng: theo sự kiện, theo ban tổ chức, mức chung. Mỗi mức ghi thời điểm hiệu lực. Trên nút Lưu luôn có câu "Mức mới chỉ áp dụng cho sự kiện được duyệt sau khi lưu. Sự kiện đã duyệt giữ nguyên tỷ lệ đã chốt."
- **Danh mục và sự kiện nổi bật:** danh sách có thứ tự, sắp xếp bằng nút Lên / Xuống (kéo thả là phương án phụ, không phải duy nhất). Sự kiện nổi bật hiển thị trạng thái bán hiện tại để admin không ghim sự kiện đã hủy.
- **Mã giảm giá sàn:** bảng cột mã (`code-md`), loại giảm, mức giảm và mức trần, phạm vi, đã dùng trên tổng lượt, hiệu lực, trạng thái. Biểu mẫu tạo mã ghi rõ "Do Tickeasy tài trợ, ban tổ chức nhận đủ doanh thu theo giá niêm yết".
- **Tổng quan:** dải chỉ số một hàng (GMV, số ban tổ chức đang hoạt động, số sự kiện đang bán, số vé bán) theo kỳ chọn, bên dưới là một biểu đồ đường GMV theo thời gian và bảng top sự kiện theo GMV. Không lưới thẻ, không biểu đồ tròn.

---

## Elevation & Depth

Phẳng như trang sổ. Thứ bậc đến từ nền và đường kẻ:

1. Nền trang `canvas` (#F3F4F6).
2. Bảng và panel `surface` (#FFFFFF), viền 1px `border`, không bóng.
3. Dòng hoặc mục đang chọn đổi nền (`row-selected`, `nav-item-active`), không nổi lên.

Đổ bóng chỉ dành cho lớp nằm trên nội dung khác:

- `0 8px 24px rgba(22, 24, 29, 0.16)` cho hộp thoại, drawer, popover, menu.
- `0 -4px 16px rgba(22, 24, 29, 0.12)` cho thanh hành động dính đáy trên điện thoại.

Hộp thoại và drawer có lớp phủ `rgba(22, 24, 29, 0.4)`, không làm mờ nền. Hàng tiêu đề bảng dính khi cuộn dùng viền dưới `border-strong`, không dùng bóng.

---

## Shapes

Góc gần vuông, cạnh rõ, như giấy kẻ ô.

- `sm` 4px: nút, trường nhập, thẻ trạng thái, mục điều hướng, số đếm, khối thông báo, mã inline.
- `md` 6px: panel, bảng (bọc ngoài), hộp thoại, khung xem giấy tờ.
- `none`: drawer (bám mép màn hình), thanh trên cùng, thanh điều hướng.
- `full`: chỉ cho ảnh đại diện admin trong nhật ký thao tác.

Không có bo góc từ 8px trở lên trong khu vực admin. Không dùng hình cuống vé, răng cưa hay khấc tròn của phía người mua; những hình đó thuộc về vé.

**Đường kẻ của sổ**

- Bảng chỉ có đường kẻ ngang 1px `border` giữa các dòng. Không có đường kẻ dọc, trừ bảng kê quyết toán: cột số tiền có đường kẻ dọc 1px `border` bên trái để mắt đi theo cột.
- Dòng tổng (`ledger-total`) có gạch đôi phía trên: hai đường 1px `border-strong` cách nhau 2px. Đây là dấu hiệu kế toán, chỉ dùng cho dòng tổng tiền.

---

## Components

**Nút**

- `button-primary`: nền mực, chữ trắng, cao 36px. Tối đa một nút mỗi vùng quyết định. Nhãn là động từ cụ thể kèm đối tượng nếu cần: "Duyệt hồ sơ", "Lưu tỷ lệ phí", "Xác nhận đã chi".
- `button-secondary`: nền trắng, viền 1px `border-strong`, chữ mực. Cho hành động thay thế: "Yêu cầu bổ sung", "Tạm giữ giải ngân", "Xuất CSV".
- `button-danger-outline`: nền trắng, viền 1px và chữ `danger`. Cho hành động chặn ở ngoài hộp thoại: "Khóa tài khoản", "Tạm khóa tổ chức", "Từ chối". Bấm vào luôn mở hộp thoại xác nhận.
- `button-danger`: nền đỏ, chữ trắng. Chỉ là nút xác nhận cuối trong hộp thoại của thao tác chặn.
- `button-ghost`: không nền, không viền, chữ mực. Cho thao tác phụ trong bảng và thanh công cụ: "Nhận xử lý", "Trả về hàng đợi", "Sao chép".
- Trạng thái đang xử lý: nhãn đổi thành động từ tiếp diễn ("Đang duyệt...") và nút khóa. Không thay nhãn bằng vòng quay.
- Nút vô hiệu luôn kèm lý do bên cạnh ("Đánh dấu đủ 4 tiêu chí để duyệt"). Không dùng tooltip để giấu lý do.

**Ô tìm kiếm toàn cục**

`search-global` rộng 420px trên thanh trên cùng, nền `surface-sunken`. Tìm theo email người dùng, tên hoặc mã số thuế tổ chức, tên hoặc mã sự kiện, mã đơn hàng. Kết quả nhóm theo loại trong popover, đoạn khớp đánh dấu `marker-text`. Phím tắt `/` để focus, hiển thị gợi ý phím tắt ngay trong ô.

**Tab lọc trạng thái**

`filter-tab` nằm trên bảng, mỗi tab có nhãn và số đếm `tnum` ("Chờ duyệt 12"). Tab đang chọn `filter-tab-active` có gạch dưới 2px màu mực. Số tab bằng số trạng thái nghiệp vụ, không gộp tùy tiện. Tab lưu vào URL để chia sẻ được.

**Bảng**

- Bọc ngoài `rounded.md`, viền 1px `border`, nền trắng. Tiêu đề `table-head` dính khi cuộn.
- Căn lề: chữ căn trái, số và tiền căn phải, thẻ trạng thái căn trái, cột hành động căn phải. Tiêu đề cột căn theo nội dung cột.
- Cột đầu tiên là định danh của bản ghi (tên pháp lý, tên sự kiện) và là liên kết mở chi tiết. Tên dài cắt bằng dấu ba chấm sau một dòng, hiển thị đầy đủ khi hover và trong trang chi tiết.
- Sắp xếp: bấm tiêu đề cột, biểu tượng mũi tên cạnh nhãn cột đang sắp xếp. Mặc định của hàng đợi là hạn SLA tăng dần.
- Dòng do admin hiện tại xử lý dùng `table-row-mine` kèm chữ "Bạn đang xử lý" trong cột người xử lý (không chỉ dựa vào màu nền).
- Không có thao tác hàng loạt cho duyệt, từ chối, khóa hay ghi nhận đã chi: mỗi quyết định được xem xét riêng. Chọn nhiều dòng chỉ để xuất dữ liệu.
- Phân trang `pagination` ở cuối: "1-50 trong 1.284", chọn 25, 50, 100 dòng mỗi trang, nút trang trước, trang sau.
- Ô trống hiển thị dấu gạch "-" màu `ink-subtle`, không để ô trắng.

**Ô số và tiền**

- `cell-number`: căn phải, `tnum`, định dạng `Intl.NumberFormat` theo ngôn ngữ, ví dụ "465.000.000 ₫".
- `cell-number-negative`: số trừ (tiền hoàn, phí trừ, công nợ) luôn có dấu trừ "−465.000 ₫" và màu `danger`. Dấu trừ là thông tin chính, màu chỉ bổ trợ.
- Tỷ lệ phần trăm hiển thị một chữ số thập phân khi cần ("5%", "4,5%").
- `cell-code`: `code-md` cho mã, kèm nút sao chép `button-ghost` khi hover hoặc focus dòng.

**Thẻ trạng thái**

Năm tông cố định. Mỗi trạng thái nghiệp vụ gán đúng một tông, dùng nhất quán ở mọi bảng và trang chi tiết:

| Tông | Ý nghĩa | Ví dụ trạng thái |
|---|---|---|
| `status-tag-info` | Đang chờ nền tảng xử lý | Chờ duyệt, Đang xem xét, Đã tính (quyết toán) |
| `status-tag-warning` | Đang chờ bên khác, hoặc tạm dừng | Cần bổ sung, Tạm giữ giải ngân, Đã chi một phần, Tạm dừng (mã giảm giá), Chưa trả (công nợ) |
| `status-tag-success` | Đạt, đang hoạt động, hoàn tất | Đã duyệt, Hoạt động, Đang mở bán, Đã chi, Đã trả |
| `status-tag-danger` | Bị chặn hoặc kết thúc tiêu cực | Từ chối, Đã khóa, Tạm khóa, Đã hủy (sự kiện) |
| `status-tag-neutral` | Kết thúc, không cần làm gì thêm | Nháp, Hết hạn, Hết lượt, Đã kết thúc |

Thẻ luôn có chữ, không dùng chấm màu đơn lẻ. Tên trạng thái lấy theo tài liệu nghiệp vụ và schema, không tự đặt tên mới.

**Hạn SLA**

Cột hạn hiển thị thời gian còn lại theo ngày làm việc, cập nhật khi tải trang (không đếm ngược từng giây):

- `sla-due`: "Còn 2 ngày" màu `ink-muted`.
- `sla-due-soon`: dưới 1 ngày làm việc: "Còn 5 giờ" màu `warning`, đậm.
- `sla-overdue`: "Quá hạn 1 ngày" màu `danger`, đậm, kèm biểu tượng cảnh báo.

Ngưỡng SLA lấy từ tham số hệ thống, không viết cứng trong code.

**Panel quyết định**

`decision-panel` là thành phần trung tâm của trang duyệt, rộng 360px, dính theo cuộn, viền trái 1px `border`:

1. Trạng thái hiện tại và người xử lý. Nếu chưa ai nhận: nút "Nhận xử lý" là hành động duy nhất, mọi nút khác ẩn.
2. Checklist tiêu chí (`criteria-item`), mỗi tiêu chí lấy nguyên từ tài liệu nghiệp vụ, là ô tích có nhãn. Nút Duyệt chỉ bật khi đủ tiêu chí.
3. Các nút theo thứ tự từ trên xuống: `button-primary` Duyệt, `button-secondary` Yêu cầu bổ sung, `button-danger-outline` Từ chối, `button-ghost` Trả về hàng đợi.
4. Yêu cầu bổ sung mở phần chọn trường cần sửa ngay trong panel (danh sách ô tích theo nhóm thông tin) và ô ghi chú bắt buộc.
5. Từ chối mở hộp thoại: chọn lý do từ danh mục, ghi chú bắt buộc, câu nêu hệ quả "Hồ sơ chuyển sang Từ chối và người nộp nhận email kèm lý do".

**So sánh thay đổi**

Dùng cho thay đổi quan trọng của sự kiện và thay đổi pháp lý, tài khoản nhận tiền. Hai cột "Đang hiển thị" và "Đề xuất", mỗi trường một dòng `diff-field`. Trường thay đổi dùng `diff-field-changed` (nền dạ quang) ở cột Đề xuất kèm nhãn chữ "Đã đổi"; giá trị cũ ở cột trái giữ nguyên, không gạch ngang để vẫn đọc được. Có công tắc "Chỉ hiện trường đã đổi", bật sẵn khi có trên 10 trường. Với số tiền và số lượng, hiển thị chênh lệch ("Giá: 500.000 ₫ → 650.000 ₫, +30%").

**Khung xem giấy tờ**

`document-viewer` nền `surface-sunken`, hiển thị CCCD và giấy chứng nhận đăng ký. Giấy tờ chỉ tải khi admin bấm "Xem giấy tờ", không hiển thị ảnh thu nhỏ trong danh sách. Có phóng to, xoay 90 độ, xem từng mặt. Mỗi lượt mở giấy tờ được ghi vào nhật ký thao tác; giao diện ghi rõ điều này ngay trên khung.

**Hộp thoại xác nhận**

`dialog` rộng 520px, dùng cho mọi thao tác chặn hoặc ghi nhận tiền:

- Tiêu đề là hành động và đối tượng: "Tạm khóa tổ chức Công ty TNHH Sân Khấu Việt?".
- Nội dung liệt kê hệ quả cụ thể bằng số liệu thật, không câu chung chung. Ví dụ tạm khóa tổ chức: "4 sự kiện đang bán sẽ tạm dừng. Vé đã bán vẫn có hiệu lực. Không thể tạo hoặc gửi duyệt sự kiện mới."
- Ô lý do bắt buộc khi nghiệp vụ yêu cầu (khóa tài khoản, tạm khóa tổ chức, từ chối, tạm giữ giải ngân).
- Xác nhận đã chi: hiển thị tài khoản nhận (ngân hàng, số tài khoản `code-md`, tên chủ tài khoản), số tiền, ô nhập mã tham chiếu chuyển khoản. Nếu có yêu cầu đổi tài khoản nhận tiền đang chờ, hộp thoại không cho xác nhận và nêu lý do.
- Nút: `button-secondary` "Hủy" bên trái, nút xác nhận bên phải (`button-danger` cho thao tác chặn, `button-primary` cho ghi nhận). Focus ban đầu ở nút Hủy. Không đóng khi bấm ra ngoài lúc đã nhập lý do.

**Drawer**

`drawer` rộng 480px trượt từ phải, dùng để xem nhanh bản ghi từ bảng (người dùng, tổ chức) mà không rời danh sách. Dòng đang mở dùng `table-row-selected`. Trang chi tiết đầy đủ vẫn có URL riêng; drawer có liên kết "Mở trang chi tiết".

**Khối thông báo**

`notice-info`, `notice-warning`, `notice-danger`: nền nhạt toàn khối, chữ mực, biểu tượng ngữ nghĩa bên trái, một câu nói chuyện gì và một hành động nếu có. Ví dụ "Tổ chức này có yêu cầu đổi tài khoản nhận tiền đang chờ duyệt. Xem yêu cầu". Không viền trái dày.

**Chỉ số tổng quan**

`metric`: nhãn `metric-label` ở trên, số `metric-value` ở dưới, dòng so sánh kỳ trước bằng chữ `body-sm` ("Kỳ trước: 3,2 tỷ ₫"). Các chỉ số đặt trên một hàng, phân tách bằng đường kẻ dọc `border`, chung một panel; không mỗi số một thẻ. Không có mũi tên xanh đỏ, không sparkline. Số tiền lớn rút gọn theo đơn vị Việt ("12,4 tỷ ₫") và hiện số đầy đủ khi hover.

**Biểu đồ**

- Chỉ dùng biểu đồ đường (xu hướng theo thời gian) và biểu đồ cột ngang (so sánh giữa các đối tượng). Không biểu đồ tròn, vành khuyên, đồng hồ đo, 3D.
- Trục giá trị bắt đầu từ 0 với biểu đồ cột. Lưới ngang `chart-grid`, không lưới dọc. Nhãn trực tiếp ở cuối đường thay cho chú giải khi có tối đa hai chuỗi.
- Mỗi biểu đồ có bảng dữ liệu tương ứng mở được bằng nút "Xem dạng bảng".

**Nhật ký thao tác**

`audit-entry` ở cuối mọi trang chi tiết: thời điểm (`tnum`), người thực hiện, hành động, lý do hoặc ghi chú. Sắp mới nhất lên đầu. Thao tác của hệ thống (tự động lập quyết toán tại D+3, hồ sơ tự hết hạn) ghi người thực hiện là "Hệ thống".

**Trường nhập và biểu mẫu**

`input-field` cao 36px, viền 1px `border-strong`, focus viền 2px `info`. Nhãn `input-label` luôn ở trên. Lỗi `input-helper-error` nêu cách sửa. Trường tiền có hậu tố "₫" và tự định dạng phân cách hàng nghìn khi rời trường. Trường tỷ lệ có hậu tố "%" và hiển thị giới hạn hợp lệ dưới trường ("Từ 0% đến 30%" nếu có quy định). Biểu mẫu cấu hình có trạng thái "Có thay đổi chưa lưu" và cảnh báo khi rời trang.

**Trạng thái rỗng, đang tải và lỗi**

- Rỗng: một câu và hành động nếu có. Hàng đợi rỗng: "Không còn hồ sơ chờ duyệt". Kết quả lọc rỗng: "Không có kết quả với bộ lọc đang chọn" và nút "Xóa bộ lọc".
- Đang tải: các dòng bảng khung xương tĩnh màu `table-header` đúng chiều cao `row`, giữ nguyên tiêu đề cột.
- Lỗi: thay vùng dữ liệu bằng `notice-danger` có nội dung lỗi cụ thể và nút "Thử lại". Không thay cả trang khi chỉ một vùng lỗi.
- Hành động thành công: cập nhật trạng thái tại chỗ (thẻ trạng thái, dòng chuyển tab). Toast (`sonner`) chỉ dùng cho tác vụ nền như xuất CSV xong.

---

## Imagery

- Không có ảnh minh họa, ảnh stock, hình 3D ở bất kỳ màn hình admin nào.
- Banner sự kiện chỉ xuất hiện trong trang duyệt sự kiện (để kiểm tra nội dung) và trong danh sách sự kiện nổi bật dạng ảnh nhỏ 16:9 rộng 96px. Thiếu banner hiển thị khối `surface-sunken` cùng tỷ lệ với chữ "Chưa có banner".
- Logo tổ chức hiển thị 24px vuông bo `sm` cạnh tên tổ chức trong trang chi tiết; không hiển thị trong bảng.

**Biểu tượng**

Cùng bộ `lucide-react` với phía người mua, nét 1,75px, cỡ 16px trong bảng và nút, 20px trên thanh điều hướng. Biểu tượng chỉ dùng khi có chức năng (tìm kiếm, sắp xếp, sao chép, đóng, menu, cảnh báo trong khối thông báo và SLA quá hạn). Mục điều hướng trái có biểu tượng 20px đi kèm nhãn, không có biểu tượng trước tiêu đề trang hay tiêu đề panel.

---

## Motion

- 100ms `ease-out`: hover dòng bảng, hover nút, đổi tab.
- 180ms `ease-out` khi mở, 140ms `ease-in` khi đóng: drawer, hộp thoại, popover.
- Dòng bị chuyển khỏi hàng đợi sau khi duyệt biến mất ngay, không trượt hay mờ dần.
- Số đếm trên điều hướng và tab đổi tức thì, không chạy số.
- Không có hiệu ứng xuất hiện khi cuộn, không skeleton có ánh sáng chạy, không spinner toàn trang.
- Tôn trọng `prefers-reduced-motion`.

---

## Content & Voice

- Tiếng Việt mặc định, tiếng Anh là bản dịch đầy đủ (NFR07). Không trộn trong một màn hình.
- Giọng văn bản nghiệp vụ: ngắn, chính xác, không cảm thán. "Hồ sơ đã được duyệt. Tổ chức được kích hoạt." không phải "Tuyệt vời! Bạn đã duyệt thành công".
- Dùng đúng thuật ngữ trong tài liệu nghiệp vụ: Ban tổ chức, Quản lý tổ chức, Người đại diện, Hồ sơ, Cần bổ sung, Quyết toán, Đã chi, Công nợ, Phí nền tảng, Phí cổng thanh toán. Không đặt từ đồng nghĩa mới.
- Hệ quả luôn được nói trước khi admin bấm, bằng số liệu thật: "Áp dụng cho sự kiện được duyệt từ hôm nay", "4 sự kiện đang bán sẽ tạm dừng".
- Ngày giờ theo `Asia/Ho_Chi_Minh`, có năm trong bảng: "17/10/2026 14:05". Hạn SLA và mốc D tính theo ngày làm việc và ghi rõ "ngày làm việc".
- Tiền luôn là VND, đầy đủ đến đồng trong bảng kê quyết toán, không làm tròn.

---

## Accessibility

- WCAG 2.2 mức AA: chữ thường tối thiểu 4,5:1, thành phần giao diện tối thiểu 3:1.
- Vòng focus 2px `info`, cách phần tử 2px, trên mọi phần tử tương tác kể cả dòng bảng có thể mở.
- Làm việc hoàn toàn bằng bàn phím: `/` focus tìm kiếm, `j` / `k` di chuyển dòng trong hàng đợi, `Enter` mở chi tiết, `Esc` đóng drawer hoặc hộp thoại. Phím tắt không bao giờ thực hiện quyết định (duyệt, từ chối, khóa) mà chỉ điều hướng.
- Bảng dùng `<table>` đúng ngữ nghĩa, tiêu đề cột `<th scope="col">`, trạng thái sắp xếp qua `aria-sort`.
- Trạng thái không chỉ thể hiện bằng màu: thẻ trạng thái có chữ, số âm có dấu trừ, dòng của mình có chữ "Bạn đang xử lý", trường đã đổi có nhãn "Đã đổi".
- Phóng to chữ 200% không vỡ bố cục ở 1280px; bảng được phép cuộn ngang trong khung khi đó.

---

## Do's and Don'ts

**Ngoại lệ so với slop-rules.md (chỉ trong khu vực admin)**

- Được dùng thanh điều hướng trái và bố cục ứng dụng quản trị: đây là công cụ làm việc hằng ngày, không phải trang người mua.
- Được dùng bảng dữ liệu làm thành phần chính của trang.
- Font là IBM Plex Sans và IBM Plex Mono theo tài liệu này, thay cho Plus Jakarta Sans và JetBrains Mono. Mọi font khác vẫn bị cấm.
- Không có nút vàng; "một nút màu nhấn mỗi màn hình" được hiểu là một nút primary mỗi vùng quyết định.

**Do**

- Do: mở trang bằng việc cần làm, sắp quá hạn lên đầu.
- Do: nói hệ quả bằng số liệu thật trước mọi thao tác chặn hoặc ghi nhận tiền.
- Do: căn phải và bật `tnum` cho mọi cột số; gạch đôi dưới dòng tổng tiền.
- Do: dùng đúng năm tông trạng thái và đúng tên trạng thái của tài liệu nghiệp vụ.
- Do: ghi lý do và nhật ký cho mọi quyết định; hiển thị nhật ký ở trang chi tiết.
- Do: kiểm thử với dữ liệu thật: tên pháp lý 150 ký tự có dấu, 0 và 2.000 hồ sơ trong hàng đợi, quyết toán 50 tỷ ₫, công nợ âm, tổ chức có 30 sự kiện, thay đổi quan trọng 25 trường, giấy tờ ảnh dọc và ngang, mạng chậm.

**Don't**

- Don't: dashboard là trang đầu, lưới thẻ chỉ số kèm mũi tên tăng giảm và sparkline, lời chào "Chào mừng trở lại".
- Don't: thanh điều hướng tối màu có logo gradient, biểu tượng trong ô màu, hay mục điều hướng xếp theo tên bảng dữ liệu.
- Don't: biến danh sách bản ghi thành lưới thẻ; bọc mỗi vùng trong một thẻ có bóng.
- Don't: duyệt, từ chối, khóa hay ghi nhận đã chi hàng loạt.
- Don't: dùng màu dạ quang cho bất cứ thứ gì ngoài trường đã đổi, việc của mình, đoạn khớp tìm kiếm.
- Don't: biểu đồ tròn, vành khuyên, đồng hồ đo; biểu đồ không có bảng dữ liệu tương ứng.
- Don't: giấu lý do vô hiệu hóa nút hay hệ quả thao tác trong tooltip.
- Don't: IN HOA tiêu đề cột, nhãn trạng thái, nút; bo góc từ 8px trở lên; dùng hình cuống vé.
- Don't: số liệu mẫu tròn trịa, tên mẫu "Nguyễn Văn A", "Công ty ABC" khi trình bày thiết kế.
- Danh sách đầy đủ các mẫu cấm: [slop-rules.md](slop-rules.md).
