# Nghiệp vụ tài khoản và phân quyền — bản cô đọng

> Tài liệu mô tả ngắn gọn mô hình tài khoản, đăng ký và duyệt ban tổ chức (BTC), quan hệ tài khoản–tổ chức, quản lý nhân sự và phân quyền trên Tickeasy.

---

## 1. Mô hình tài khoản

**1.1. Nguyên tắc**

Mỗi tài khoản đại diện cho một người và mặc nhiên có quyền của Người mua vé: mua vé, quản lý ví vé và yêu cầu hoàn vé. Tổ chức là thực thể độc lập, sở hữu thông tin pháp lý, tài khoản nhận tiền, sự kiện, mẫu sơ đồ ghế và các kỳ quyết toán.

Không có loại tài khoản BTC riêng. Một tài khoản có thể là thành viên của tối đa một tổ chức tại một thời điểm, với đúng một vai trò; thay đổi nhân sự không làm thay đổi dữ liệu hay tiền của tổ chức. Mỗi tổ chức có thể có nhiều Quản lý tổ chức nhưng luôn có đúng một Người đại diện. Người đại diện là thuộc tính của một Quản lý tổ chức, không phải vai trò riêng.

**1.2. Vai trò và phạm vi**

| Vai trò | Phạm vi |
|---|---|
| Guest | Thông tin sự kiện công khai |
| Người mua vé | Đơn hàng, vé và hồ sơ của chính mình |
| Quản lý tổ chức | Toàn bộ tổ chức |
| Nhân viên quản lý sự kiện | Các sự kiện được gán |
| Nhân viên soát vé | Các sự kiện được gán, chỉ trên app soát vé |
| Quản lý nền tảng | Toàn bộ nền tảng |

**1.3. Sơ đồ quan hệ**

```mermaid
---
config:
  layout: dagre
  theme: neutral
  look: classic
  flowchart:
    nodeSpacing: 100
    rankSpacing: 80
    curve: basis
    diagramPadding: 20
    wrappingWidth: 180
---
flowchart TD
    %% Thành phần
    Account("Tài khoản<br/>Một người, luôn là người mua vé")
    Admin("Quản lý nền tảng<br/>Tài khoản nội bộ Tickeasy")

    Membership("Tư cách thành viên<br/>Một vai trò trong một tổ chức")
    Org("Tổ chức<br/>Pháp lý, tài khoản nhận tiền")
    Event("Sự kiện<br/>Thuộc về đúng một tổ chức")
    Wallet[("Ví vé cá nhân<br/>Vé, đơn hàng, hoàn vé")]

    %% Tương tác
    Account -->|Mua vé| Wallet
    Account -->|Có 0..1| Membership
    Membership -->|Thuộc| Org
    Org -->|Sở hữu| Event
    Membership -.->|Nhân viên được gán| Event
    Admin -.->|Duyệt hồ sơ, duyệt sự kiện| Org

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Account client;
    class Membership gateway;
    class Org,Event service;
    class Wallet data;
    class Admin external;
```

---

## 2. Tài khoản người dùng

**2.1. Đăng ký, đăng nhập và bảo mật**

Tài khoản được định danh bằng email đã xác thực; mỗi email chỉ thuộc một tài khoản. Người dùng đăng ký và đăng nhập bằng email với mật khẩu hoặc bằng Google. Đăng ký bằng email chỉ được kích hoạt sau khi xác thực OTP qua email; email Google được xem là đã xác thực.

Số điện thoại chỉ dùng để liên hệ hoặc xác thực nghiệp vụ, không dùng để đăng ký tài khoản hay đăng nhập. Nếu email Google đã tồn tại, hệ thống đăng nhập vào tài khoản tương ứng. Tài khoản tạo bằng Google có thể đặt thêm mật khẩu để đăng nhập bằng email.

OTP email dùng khi đăng ký, đặt lại mật khẩu, đổi email và xác thực lại thao tác nhạy cảm, không dùng để đăng nhập hằng ngày. Đổi hoặc đặt lại mật khẩu sẽ thu hồi các phiên đăng nhập khác; đổi email phải xác thực email mới. Số điện thoại có thể được bổ sung, thay đổi và xác minh bằng OTP SMS khi nghiệp vụ yêu cầu nhưng không tạo thêm phương thức đăng nhập.

Khi đăng ký, người dùng phải chấp thuận điều khoản sử dụng và chính sách dữ liệu cá nhân; hệ thống lưu phiên bản và thời điểm chấp thuận.

**2.2. Mua vé**

Tickeasy không hỗ trợ mua vé dưới dạng khách. Người dùng phải đăng nhập trước khi giữ chỗ và thanh toán để bảo đảm giới hạn vé theo tài khoản, ví vé offline, QR động và yêu cầu hủy vé. Khi Guest đặt vé, hệ thống mở luồng đăng nhập hoặc đăng ký bằng Google hay email và mật khẩu, sau đó đưa người dùng trở lại bước chọn vé.

Đơn hàng bắt buộc có email và số điện thoại liên hệ, được điền sẵn từ hồ sơ nhưng có thể sửa trước khi thanh toán. Email dùng để nhận xác nhận đơn hàng, vé và thông báo từ BTC; số điện thoại dùng để tìm vé thủ công tại cổng. Hệ thống không xác thực lại thông tin liên hệ khi mua vé và số điện thoại của đơn hàng không phải thông tin đăng nhập.

**2.3. Khóa và xóa tài khoản**

Quản lý nền tảng được khóa hoặc mở khóa tài khoản và phải ghi lý do. Tài khoản bị khóa không thể đăng nhập trên web hoặc app soát vé; các phiên hiện tại bị thu hồi và tư cách thành viên tổ chức bị vô hiệu hóa. Vé đã mua vẫn có hiệu lực và người dùng có thể liên hệ hỗ trợ để nhận vé. Nếu khóa do gian lận mua vé, admin xử lý vé theo điều khoản sử dụng ngoài hệ thống.

Nếu tài khoản bị khóa là Người đại diện, admin tạm khóa tổ chức theo mục 3.6 hoặc chỉ định lại Người đại diện theo mục 5.4.

Người dùng được yêu cầu xóa tài khoản và dữ liệu cá nhân. Nếu còn ràng buộc, hệ thống từ chối và hiển thị nội dung cần xử lý trước:

| Ràng buộc | Cách xử lý trước khi xóa |
|---|---|
| Vé hợp lệ của suất diễn chưa diễn ra | Chờ sự kiện kết thúc hoặc hoàn vé |
| Yêu cầu hoàn tiền đang xử lý | Chờ hoàn tất |
| Là Người đại diện | Chuyển Người đại diện hoặc đóng tổ chức |

Khi xóa, dữ liệu định danh được ẩn danh hóa và tài khoản ngừng đăng nhập. Đơn hàng, giao dịch và vé được giữ ở dạng ẩn danh để phục vụ kế toán và đối soát MoMo; email được giải phóng và số điện thoại xác minh không còn gắn với tài khoản.

---

## 3. Đăng ký và duyệt ban tổ chức

**3.1. Điều kiện và hồ sơ**

Người đăng ký phải có tài khoản đang hoạt động, không phải Quản lý nền tảng, chưa là thành viên tổ chức khác và không có hồ sơ BTC đang được xử lý. Trước khi nộp, người đăng ký phải cung cấp và xác minh số điện thoại bằng OTP SMS; số này chỉ dùng để liên hệ và xác thực nghiệp vụ.

Mã số thuế không được trùng với tổ chức đang hoạt động hoặc hồ sơ đang chờ duyệt. Ngay trước khi duyệt, hệ thống kiểm tra lại người nộp chưa gia nhập tổ chức khác. Người nộp chỉ trở thành Quản lý tổ chức và Người đại diện sau khi hồ sơ được duyệt.

| Thông tin | Cá nhân / Hộ kinh doanh | Doanh nghiệp / Tổ chức |
|---|---|---|
| Tên pháp lý | Họ tên hoặc tên hộ kinh doanh | Tên theo đăng ký doanh nghiệp |
| Mã số thuế | MST cá nhân hoặc hộ kinh doanh | Mã số doanh nghiệp |
| Giấy tờ | CCCD hai mặt; đăng ký hộ kinh doanh nếu có | Giấy chứng nhận đăng ký doanh nghiệp |
| Người đại diện | Cá nhân đăng ký | Người đại diện pháp luật và CCCD hai mặt |
| Liên hệ | Địa chỉ, email, số điện thoại đã xác minh | Địa chỉ, email, số điện thoại đã xác minh |
| Nhận tiền | Ngân hàng, số tài khoản, tên chủ tài khoản | Ngân hàng, số tài khoản, tên chủ tài khoản |
| Hiển thị | Tên hiển thị bắt buộc; logo, mô tả | Tên hiển thị bắt buộc; logo, mô tả |

Người nộp phải chấp thuận điện tử hợp đồng dịch vụ BTC về giữ tiền, phí nền tảng, phí cổng thanh toán và nghĩa vụ đền bù công nợ khi hủy sự kiện. Hệ thống lưu phiên bản, thời điểm và tài khoản chấp thuận. CCCD và giấy tờ pháp lý phải được mã hóa khi lưu; chỉ Quản lý nền tảng và Người đại diện được xem.

**3.2. Tiêu chí và xử lý duyệt**

Hồ sơ chỉ được duyệt khi đạt đủ các tiêu chí:

1. Đủ thông tin và giấy tờ; ảnh rõ nét, giấy tờ còn hạn.
2. Tên pháp lý, mã số thuế và người đại diện khớp giấy tờ và dữ liệu cơ quan thuế; mã số thuế đang hoạt động.
3. Tên chủ tài khoản ngân hàng khớp tên pháp lý. Doanh nghiệp phải dùng tài khoản doanh nghiệp; cá nhân phải dùng tài khoản chính chủ.
4. Kiểm tra thủ công không phát hiện liên quan tới tổ chức bị khóa vì gian lận hoặc công nợ chưa thu hồi, đồng thời không có dấu hiệu mạo danh.

Mọi Quản lý nền tảng được duyệt hồ sơ. Một admin nhận xử lý để tránh trùng lặp và có thể trả hồ sơ về hàng đợi. SLA là 2 ngày làm việc cho mỗi lượt nộp hoặc bổ sung; hồ sơ quá hạn được đánh dấu. SLA là tham số hệ thống.

**3.3. Trạng thái hồ sơ**

| Trạng thái | Ý nghĩa / chuyển tiếp |
|---|---|
| Nháp | Đang điền, chưa nộp |
| Chờ duyệt | Đã nộp, chưa có admin nhận |
| Đang xem xét | Đã có admin nhận xử lý; có thể trả về Chờ duyệt |
| Cần bổ sung | Thiếu hoặc sai có thể sửa; nộp lại về Chờ duyệt |
| Đã duyệt | Đạt đủ tiêu chí; tổ chức được kích hoạt |
| Từ chối | Không đạt và không thể khắc phục; trạng thái kết thúc |
| Hết hạn | Không bổ sung đúng hạn; trạng thái kết thúc |

Trước trạng thái Đã duyệt, chưa có tổ chức hoạt động và người nộp không được tổ chức sự kiện, tạo sự kiện nháp, dựng sơ đồ ghế hay mời nhân sự. Chỉ sau khi duyệt, tổ chức và quyền của Quản lý tổ chức hoặc Người đại diện mới được kích hoạt.

```mermaid
---
config:
  layout: dagre
  theme: neutral
  look: classic
  flowchart:
    nodeSpacing: 100
    rankSpacing: 80
    curve: basis
    diagramPadding: 20
    wrappingWidth: 180
---
flowchart TD
    %% Thành phần
    Draft("Nháp<br/>BTC điền hồ sơ")
    Submitted("Chờ duyệt<br/>Bắt đầu SLA 2 ngày làm việc")
    Reviewing("Đang xem xét<br/>Một admin nhận xử lý")
    NeedInfo("Cần bổ sung<br/>Thời hạn 14 ngày")
    Approved("Đã duyệt<br/>Tổ chức được kích hoạt")
    Rejected("Từ chối<br/>Kèm lý do")
    Expired("Hết hạn<br/>Không bổ sung đúng hạn")

    %% Tương tác
    Draft -->|BTC nộp hồ sơ| Submitted
    Submitted -->|Admin nhận xử lý| Reviewing
    Reviewing -.->|Trả lại hàng đợi| Submitted
    Reviewing -->|Đạt mọi tiêu chí| Approved
    Reviewing -->|Có thể khắc phục| NeedInfo
    Reviewing -->|Không thể khắc phục| Rejected
    NeedInfo -->|BTC nộp bổ sung| Submitted
    NeedInfo -.->|Quá 14 ngày| Expired

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Draft client;
    class Submitted,Reviewing,NeedInfo gateway;
    class Approved service;
    class Rejected,Expired external;
```

**3.4. Bổ sung và từ chối**

Khi yêu cầu bổ sung, admin phải chỉ rõ trường hoặc giấy tờ cần sửa kèm ghi chú. BTC chỉ sửa các trường đó, các trường khác bị khóa, và nhận thông báo qua email lẫn web. Thời hạn bổ sung là 14 ngày, nhắc trước 3 ngày; quá hạn chuyển Hết hạn. Hồ sơ nộp lại được ưu tiên giao cho admin trước đó nếu người này còn hoạt động.

Admin chỉ từ chối lỗi không thể khắc phục, như mã số thuế không tồn tại hoặc ngừng hoạt động, giấy tờ có dấu hiệu giả hay vi phạm tiêu chí rủi ro. Lý do phải chọn từ danh mục, có ghi chú và gửi cho người nộp. Hồ sơ Từ chối hoặc Hết hạn có thể đăng ký lại không giới hạn; nếu có gian lận, admin khóa tài khoản thay vì chặn đăng ký lại.

**3.5. Thay đổi sau duyệt**

| Nhóm thông tin | Cách xử lý |
|---|---|
| Hiển thị: tên, logo, mô tả, email, số điện thoại liên hệ | Quản lý tổ chức sửa trực tiếp, hiệu lực ngay; admin được gỡ nội dung vi phạm |
| Pháp lý và tài khoản nhận tiền | Chỉ Người đại diện được yêu cầu; phải xác thực OTP email hoặc SMS và được admin duyệt theo mục 3.2; thông tin cũ tiếp tục có hiệu lực trong thời gian chờ |

Không được đổi mã số thuế; pháp nhân mới phải đăng ký tổ chức mới. Khi đổi tài khoản nhận tiền, mọi Quản lý tổ chức được thông báo. Kỳ quyết toán chờ chi không được ghi nhận “đã chi” trước khi yêu cầu được xử lý; mỗi kỳ lưu tài khoản thực nhận tại thời điểm ghi nhận đã chi.

**3.6. Tạm khóa tổ chức**

Quản lý nền tảng được tạm khóa tổ chức do vi phạm hợp đồng, gian lận hoặc Người đại diện bị khóa, và phải ghi lý do. Tổ chức bị khóa không được tạo hoặc gửi duyệt sự kiện mới; sự kiện đang bán bị tạm dừng. Vé đã bán vẫn có hiệu lực, người mua vẫn được yêu cầu hoàn theo chính sách và nhân viên vẫn được soát vé. Quyết toán sự kiện đã diễn ra tiếp tục bình thường, trừ khi admin giữ giải ngân để xử lý tranh chấp.

---

## 4. Quan hệ tài khoản–tổ chức

**4.1. Thành viên và vai trò**

Một tổ chức có nhiều thành viên; một tài khoản chỉ thuộc tối đa một tổ chức và giữ một vai trò tại một thời điểm. Quy tắc áp dụng cho mọi vai trò BTC. Muốn làm việc cho tổ chức khác, thành viên phải rời hoặc bị gỡ khỏi tổ chức hiện tại trước khi chấp nhận lời mời hay đăng ký tổ chức mới.

Thành viên BTC vẫn được mua vé của tổ chức mình theo quy trình và giới hạn thông thường; vai trò BTC không cho phép phát vé miễn phí hay bỏ qua giới hạn.

**4.2. Quản lý và không gian làm việc**

Tổ chức luôn có ít nhất một Quản lý tổ chức và đúng một Người đại diện. Các Quản lý tổ chức có quyền vận hành ngang nhau, trừ quyền riêng của Người đại diện. Người đại diện chịu trách nhiệm về hồ sơ pháp lý, tài khoản nhận tiền và công nợ.

Người dùng có không gian cá nhân và, nếu là thành viên BTC, đúng một không gian tổ chức. Mọi thao tác được kiểm tra theo vai trò; tài khoản không thể truy cập dữ liệu tổ chức khác. App soát vé chỉ hiển thị sự kiện được phép soát của tổ chức đó.

**4.3. Tài khoản Quản lý nền tảng**

Tài khoản Quản lý nền tảng do Tickeasy tạo nội bộ, không được đăng ký BTC hoặc tham gia tổ chức. Nhân sự Tickeasy mua vé bằng tài khoản cá nhân riêng.

---

## 5. Nhân sự tổ chức

**5.1. Mời nhân sự**

Quản lý tổ chức chỉ mời bằng email và chọn vai trò khi mời; không hỗ trợ số điện thoại hoặc SMS. Tài khoản đã tồn tại nhận email và thông báo web. Người chưa có tài khoản đăng ký bằng email được mời và mật khẩu, hoặc Google dùng đúng email đó, rồi chấp nhận lời mời.

Người được mời chỉ trở thành thành viên sau khi chủ động chấp nhận; từ đó tên và email hiển thị cho Quản lý tổ chức. Lời mời có hạn 7 ngày, được thu hồi khi chưa chấp nhận hoặc gửi lại khi hết hạn. Không được mời tài khoản đã thuộc tổ chức, đang bị khóa hoặc là Quản lý nền tảng; hệ thống kiểm tra lại điều kiện khi chấp nhận.

**5.2. Gán sự kiện**

Hai vai trò nhân viên chỉ làm việc trên sự kiện được gán; một nhân viên có thể được gán nhiều sự kiện và ngược lại. Việc gán áp dụng cho toàn bộ suất diễn của sự kiện. Nhân viên quản lý sự kiện tạo sự kiện mới sẽ tự được gán.

Quản lý tổ chức được gán mọi nhân viên vào mọi sự kiện. Nhân viên quản lý sự kiện chỉ được gán Nhân viên soát vé có sẵn vào sự kiện mà mình được gán, không được gán Nhân viên quản lý sự kiện khác.

**5.3. Đổi vai trò, gỡ và rời tổ chức**

Quản lý tổ chức được đổi vai trò hoặc gỡ hai vai trò nhân viên. Chỉ Người đại diện được hạ vai trò hoặc gỡ Quản lý tổ chức khác. Thành viên được tự rời tổ chức; Người đại diện phải chuyển tư cách trước.

Thay đổi có hiệu lực ngay. Thành viên bị gỡ mất quyền ở thao tác kế tiếp, phiên soát vé bị đóng và dữ liệu vé offline bị xóa khi thiết bị kết nối mạng; lượt quét offline đã thực hiện vẫn được đồng bộ. Dữ liệu thành viên đã tạo vẫn thuộc tổ chức sau khi họ rời đi.

**5.4. Chuyển Người đại diện**

Chỉ được chuyển cho một Quản lý tổ chức hiện có. Người chuyển và người nhận đều phải xác nhận bằng OTP qua email hoặc SMS; người nhận phải chấp thuận hợp đồng dịch vụ BTC. Nếu thay đổi người đại diện pháp luật hoặc tài khoản nhận tiền, phải kèm yêu cầu thay đổi pháp lý và chỉ hoàn tất sau khi admin duyệt theo mục 3.5.

Nếu Người đại diện không thể thực hiện, admin được chỉ định người mới trong số Quản lý tổ chức hiện có dựa trên văn bản xác nhận gửi ngoài hệ thống.

---

## 6. Phân quyền trong tổ chức

**6.1. Nguyên tắc**

Áp dụng đặc quyền tối thiểu. Quản lý tổ chức có phạm vi toàn tổ chức; hai vai trò nhân viên chỉ có phạm vi sự kiện được gán. Hủy sự kiện hoặc suất diễn chỉ do Quản lý tổ chức thực hiện và phải xác thực lại bằng OTP email hoặc SMS; việc hủy hoàn 100% cho người mua và phát sinh công nợ phí cổng thanh toán.

Thông tin liên hệ người mua luôn được che một phần với mọi vai trò BTC. Trong bảng dưới, “Tất cả” là mọi sự kiện của tổ chức và “Được gán” là các sự kiện nhân viên được gán.

**6.2. Ma trận quyền**

| Nhóm | Quyền | Quản lý tổ chức | NV quản lý sự kiện | NV soát vé |
|---|---|---|---|---|
| Tổ chức | Xem tên, logo, danh sách sự kiện | Có | Có | Có |
| Tổ chức | Sửa thông tin hiển thị | Có | Không | Không |
| Tổ chức | Xem pháp lý và tài khoản nhận tiền | Có | Không | Không |
| Tổ chức | Yêu cầu đổi pháp lý/tài khoản nhận tiền | Người đại diện | Không | Không |
| Nhân sự | Xem danh sách thành viên | Có | Có | Không |
| Nhân sự | Mời, đổi vai trò, gỡ nhân viên | Có | Không | Không |
| Nhân sự | Hạ vai trò/gỡ Quản lý tổ chức | Người đại diện | Không | Không |
| Nhân sự | Gán nhân viên vào sự kiện | Tất cả | Chỉ gán NV soát vé vào sự kiện được gán | Không |
| Sự kiện | Tạo nháp và gửi duyệt | Có | Có | Không |
| Sự kiện | Xem chi tiết | Tất cả | Được gán | Được gán |
| Sự kiện | Sửa thông tin, lịch, hạng vé, chính sách bán vé và hoàn vé | Tất cả | Được gán | Không |
| Sự kiện | Tạo/sửa mẫu sơ đồ ghế | Có | Có | Không |
| Sự kiện | Tạm dừng/mở lại bán vé | Tất cả | Được gán | Không |
| Sự kiện | Xóa nháp chưa từng được duyệt | Tất cả | Được gán | Không |
| Sự kiện | Hủy sự kiện/suất diễn | Tất cả | Không | Không |
| Người tham dự | Gửi thông báo đến người có vé | Tất cả | Được gán | Không |
| Người tham dự | Xuất danh sách người tham dự | Tất cả | Được gán | Không |
| Báo cáo | Doanh thu gộp, vé bán, tỷ lệ check-in | Tất cả | Được gán | Không |
| Báo cáo | Quyết toán, phí, công nợ, doanh thu ròng | Có | Không | Không |
| Check-in | App soát vé, quét QR, tìm vé thủ công | Tất cả | Được gán | Được gán |
| Check-in | Bộ đếm check-in thời gian thực | Tất cả | Được gán | Được gán |

Nhân viên soát vé chỉ truy cập app soát vé. Quản lý tổ chức và Nhân viên quản lý sự kiện cũng được dùng app trong phạm vi của mình.

Nhân viên quản lý sự kiện được sửa và tạm dừng bán trong phạm vi được gán, nhưng thay đổi quan trọng vẫn phải được admin duyệt lại. Vai trò này được xem doanh thu gộp để vận hành nhưng không được xem quyết toán, phí, công nợ hay doanh thu ròng.

**6.3. Quyền riêng của Người đại diện**

Ngoài quyền của Quản lý tổ chức, Người đại diện được yêu cầu đổi thông tin pháp lý hoặc tài khoản nhận tiền, hạ vai trò hoặc gỡ Quản lý tổ chức khác, chuyển tư cách Người đại diện và yêu cầu đóng tổ chức. Chỉ được đóng khi không còn sự kiện chưa kết thúc, mọi kỳ quyết toán đã ghi nhận “đã chi” và công nợ đã xử lý.

---

## 7. Quản lý nền tảng

**7.1. Quyền hạn**

Tất cả Quản lý nền tảng có cùng quyền: xem dashboard toàn nền tảng; khóa hoặc mở tài khoản; cấu hình danh mục và sự kiện nổi bật; duyệt hồ sơ BTC và thay đổi pháp lý; tạm khóa tổ chức; chỉ định lại Người đại diện; duyệt sự kiện; cấu hình tỷ lệ phí; xem báo cáo quyết toán và xác nhận quyết toán.

Quản lý nền tảng không được thao tác sự kiện thay BTC, mua vé thay người dùng hoặc sửa trực tiếp vé hay đơn hàng.

**7.2. Tham số cấu hình**

Các giá trị 2 ngày xử lý, 14 ngày bổ sung, nhắc trước 3 ngày và lời mời 7 ngày là mặc định, được lưu dưới dạng tham số để admin cấu hình mà không cần sửa mã nguồn.
