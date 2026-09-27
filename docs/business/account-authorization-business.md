# Nghiệp vụ tài khoản và phân quyền

> Tài liệu mô tả mô hình tài khoản của Tickeasy, quy trình đăng ký và duyệt hồ sơ ban tổ chức, quan hệ giữa tài khoản và tổ chức, cách mời và quản lý nhân sự, và ma trận quyền chi tiết giữa các vai trò.

---

## 1. Mô hình tài khoản

**1.1. Một tài khoản là một danh tính cá nhân**

Mỗi tài khoản trên Tickeasy đại diện cho đúng một con người, không đại diện cho một tổ chức. Mọi tài khoản sau khi đăng ký đều mặc nhiên có năng lực của người mua vé: mua vé, quản lý ví vé và yêu cầu hoàn vé. Không có loại tài khoản riêng cho ban tổ chức (BTC); một người trở thành thành viên BTC bằng cách được gắn thêm tư cách thành viên vào một tổ chức, trong khi vẫn giữ nguyên tư cách người mua vé.

Tổ chức là một thực thể độc lập, sở hữu thông tin pháp lý, tài khoản nhận tiền, sự kiện, mẫu sơ đồ ghế và các kỳ quyết toán. Các tài khoản chỉ thao tác trên tổ chức thông qua tư cách thành viên và vai trò được gán. Nhờ đó, khi nhân sự thay đổi, dữ liệu và tiền của tổ chức không bị ảnh hưởng.

**1.2. Các vai trò và phạm vi**

| Vai trò | Gắn với | Phạm vi dữ liệu |
|---|---|---|
| Guest | Không đăng nhập | Thông tin công khai của sự kiện |
| Người mua vé | Mọi tài khoản | Đơn hàng, vé và hồ sơ của chính mình |
| Quản lý tổ chức | Tài khoản trong một tổ chức | Toàn bộ tổ chức |
| Nhân viên quản lý sự kiện | Tài khoản trong một tổ chức | Các sự kiện được gán |
| Nhân viên soát vé | Tài khoản trong một tổ chức | Các sự kiện được gán, chỉ trên app soát vé |
| Quản lý nền tảng | Tài khoản nội bộ Tickeasy | Toàn bộ nền tảng |

Trong số các Quản lý tổ chức của một tổ chức, luôn có đúng một người mang tư cách Người đại diện. Đây không phải vai trò riêng mà là một thuộc tính của Quản lý tổ chức, gắn với người chịu trách nhiệm pháp lý trước Tickeasy (mục 4.2).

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

    OrgA("Tổ chức A<br/>Pháp lý, tài khoản nhận tiền")
    OrgB("Tổ chức B<br/>Pháp lý, tài khoản nhận tiền")

    Event("Sự kiện<br/>Thuộc về đúng một tổ chức")
    Wallet[("Ví vé cá nhân<br/>Vé, đơn hàng, hoàn vé")]

    %% Tương tác
    Account -->|Mua vé| Wallet
    Account -->|Có 0..n| Membership
    Membership -->|Thuộc| OrgA
    Membership -->|Thuộc| OrgB
    OrgA -->|Sở hữu| Event
    Membership -.->|Nhân viên được gán| Event
    Admin -.->|Duyệt hồ sơ, duyệt sự kiện| OrgA
    Admin -.->|Duyệt hồ sơ, duyệt sự kiện| OrgB

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Account client;
    class Membership gateway;
    class OrgA,OrgB,Event service;
    class Wallet data;
    class Admin external;
```

---

## 2. Đăng ký, đăng nhập và vòng đời tài khoản

**2.1. Định danh tài khoản**

Tài khoản được định danh bằng email hoặc số điện thoại đã xác thực. Mỗi email và mỗi số điện thoại chỉ gắn với tối đa một tài khoản trên toàn nền tảng.

Người dùng đăng ký theo một trong hai cách:

| Cách đăng ký | Quy trình |
|---|---|
| Email hoặc số điện thoại và mật khẩu | Nhập email hoặc số điện thoại, đặt mật khẩu, rồi xác thực bằng OTP gửi tới email hoặc qua SMS. Tài khoản chỉ được kích hoạt sau khi xác thực OTP thành công |
| Tài khoản Google | Đăng nhập Google; email Google được xem là đã xác thực, không cần OTP |

Người dùng đăng nhập bằng một trong hai cách: tài khoản Google, hoặc tên đăng nhập (email hoặc số điện thoại đã xác thực) kèm mật khẩu. OTP chỉ dùng để xác thực khi đăng ký, khi đặt lại mật khẩu, khi thay đổi email hoặc số điện thoại và khi thực hiện các thao tác nhạy cảm, không dùng để đăng nhập hằng ngày.

Khi đăng nhập bằng Google, nếu email Google trùng với email của một tài khoản đã có, hệ thống đăng nhập vào đúng tài khoản đó thay vì tạo tài khoản mới, vì email Google đã được Google xác thực. Tài khoản tạo bằng Google chưa có mật khẩu; người dùng có thể đặt mật khẩu trong hồ sơ để đăng nhập thêm bằng email hoặc số điện thoại.

Người dùng quên mật khẩu được đặt lại mật khẩu bằng OTP gửi tới email hoặc số điện thoại đã xác thực của tài khoản. Khi đổi hoặc đặt lại mật khẩu, mọi phiên đăng nhập khác của tài khoản bị thu hồi. Người dùng có thể bổ sung email hoặc số điện thoại còn thiếu trong hồ sơ; mọi thay đổi email hoặc số điện thoại đều phải xác thực OTP gửi tới giá trị mới.

Khi đăng ký, người dùng phải đồng ý với điều khoản sử dụng và chính sách xử lý dữ liệu cá nhân. Hệ thống lưu lại phiên bản điều khoản và thời điểm đồng ý.

**2.2. Bắt buộc có tài khoản để mua vé**

Tickeasy không hỗ trợ checkout dưới dạng khách. Người dùng bắt buộc phải đăng nhập trước khi giữ chỗ và thanh toán. Lý do là toàn bộ các nghiệp vụ sau vé đều dựa trên tài khoản: giới hạn số vé theo tài khoản, ví vé xem được khi offline, QR động chỉ hiển thị cho chủ vé và yêu cầu huỷ vé. Nếu cho phép mua không cần tài khoản, giới hạn số vé theo tài khoản bị vô hiệu hóa và không có kênh an toàn để hiển thị QR động.

Để không làm giảm tỷ lệ chuyển đổi, việc đăng nhập được lồng ngay vào luồng mua vé: khi Guest bấm đặt vé, hệ thống hiển thị hộp đăng nhập (Google, hoặc email/số điện thoại và mật khẩu) kèm lựa chọn đăng ký nhanh, rồi quay lại đúng bước chọn vé sau khi đăng nhập hoặc đăng ký thành công.

**2.3. Thông tin liên hệ khi mua vé**

Khi mua vé, người mua bắt buộc nhập đủ cả số điện thoại và email liên hệ cho đơn hàng. Hệ thống điền sẵn từ hồ sơ tài khoản, người mua có thể sửa trước khi thanh toán. Email liên hệ dùng để gửi xác nhận đơn hàng, vé và thông báo từ BTC; số điện thoại là khóa tìm vé thủ công tại cổng soát vé khi người tham dự hết pin.

Hệ thống không yêu cầu xác thực lại số điện thoại hay email khi mua vé. Tài khoản đã được xác thực qua email, số điện thoại hoặc Google ngay khi đăng ký (mục 2.1), nên việc xác thực thêm chỉ làm tăng bước trong luồng mua vé mà không tăng thêm độ tin cậy về danh tính người mua.

**2.4. Khóa tài khoản**

Quản lý nền tảng có thể khóa và mở khóa tài khoản, bắt buộc ghi lý do. Tài khoản bị khóa không đăng nhập được trên cả web lẫn app soát vé, mọi phiên đăng nhập đang hoạt động bị thu hồi ngay, và mọi tư cách thành viên trong các tổ chức bị vô hiệu hóa theo.

Vé đã mua của tài khoản bị khóa vẫn giữ hiệu lực, vì người mua đã trả tiền và quyền tham dự sự kiện không phụ thuộc vào việc vi phạm điều khoản sử dụng. Người bị khóa có thể liên hệ hỗ trợ để được cung cấp vé. Trường hợp khóa do gian lận mua vé, xử lý vé đi kèm do admin quyết định theo điều khoản sử dụng, ngoài hệ thống.

Nếu tài khoản bị khóa là Người đại diện của một tổ chức, admin phải xử lý tổ chức đó theo mục 3.9 hoặc chỉ định lại Người đại diện theo mục 5.4.

**2.5. Xóa tài khoản**

Người dùng có quyền yêu cầu xóa tài khoản và dữ liệu cá nhân. Hệ thống từ chối yêu cầu xóa khi tài khoản còn một trong các ràng buộc sau, và hiển thị rõ ràng buộc nào cần xử lý trước:

| Ràng buộc | Cách giải quyết |
|---|---|
| Còn vé hợp lệ của suất diễn chưa diễn ra | Chờ sự kiện kết thúc hoặc hoàn vé |
| Còn yêu cầu hoàn tiền đang xử lý | Chờ hoàn tiền hoàn tất |
| Là Người đại diện của một tổ chức | Chuyển Người đại diện cho người khác, hoặc đóng tổ chức |

Khi xóa, dữ liệu định danh (họ tên, email, số điện thoại) được ẩn danh hóa và tài khoản không đăng nhập được nữa. Dữ liệu đơn hàng, giao dịch và vé đã phát sinh vẫn được giữ ở dạng ẩn danh vì là chứng từ kế toán và dữ liệu đối soát với MoMo. Email và số điện thoại được giải phóng để có thể đăng ký tài khoản mới.

---

## 3. Đăng ký ban tổ chức và duyệt hồ sơ

**3.1. Điều kiện nộp hồ sơ**

Bất kỳ tài khoản nào đang hoạt động đều có thể đăng ký làm BTC, không yêu cầu xác thực lại số điện thoại. Các thao tác nhạy cảm của tổ chức, như chuyển tư cách Người đại diện, được xác thực bằng OTP gửi qua email hoặc SMS tới email hoặc số điện thoại đã xác thực của tài khoản, do người dùng chọn. Tài khoản Quản lý nền tảng không được đăng ký BTC (mục 4.4). Người nộp hồ sơ sẽ trở thành Quản lý tổ chức và Người đại diện của tổ chức nếu hồ sơ được duyệt.

Một tài khoản có thể là Người đại diện của nhiều tổ chức khác nhau, ví dụ người điều hành nhiều công ty. Tuy nhiên, mỗi mã số thuế chỉ được gắn với một tổ chức trên nền tảng; hồ sơ trùng mã số thuế với một tổ chức đang hoạt động hoặc đang chờ duyệt bị chặn ngay khi nộp.

**3.2. Loại hình và thành phần hồ sơ**

BTC chọn một trong hai loại hình khi đăng ký. Thành phần hồ sơ tương ứng như sau:

| Thông tin | Cá nhân / Hộ kinh doanh | Doanh nghiệp / Tổ chức |
|---|---|---|
| Tên pháp lý | Họ tên cá nhân hoặc tên hộ kinh doanh | Tên doanh nghiệp theo đăng ký kinh doanh |
| Mã số thuế | Mã số thuế cá nhân hoặc hộ kinh doanh | Mã số doanh nghiệp |
| Giấy tờ pháp lý | CCCD hai mặt; giấy chứng nhận đăng ký hộ kinh doanh nếu có | Giấy chứng nhận đăng ký doanh nghiệp |
| Người đại diện | Chính là cá nhân đăng ký | Người đại diện theo pháp luật và CCCD hai mặt |
| Ủy quyền | Không áp dụng | Giấy ủy quyền nếu người nộp không phải người đại diện theo pháp luật |
| Địa chỉ, email và số điện thoại liên hệ | Bắt buộc | Bắt buộc |
| Tài khoản nhận tiền | Ngân hàng, số tài khoản, tên chủ tài khoản | Ngân hàng, số tài khoản, tên chủ tài khoản |
| Tên hiển thị, logo, mô tả | Bắt buộc tên hiển thị | Bắt buộc tên hiển thị |

Người nộp phải đồng ý với hợp đồng dịch vụ BTC bằng hình thức chấp thuận điện tử, trong đó có các điều khoản về giữ tiền, phí nền tảng, phí cổng thanh toán và nghĩa vụ đền bù công nợ khi hủy sự kiện. Hệ thống lưu phiên bản hợp đồng, thời điểm và tài khoản đã chấp thuận.

Ảnh CCCD và giấy tờ pháp lý là dữ liệu nhạy cảm: được mã hóa khi lưu, chỉ Quản lý nền tảng và Người đại diện của tổ chức được xem, mọi lượt xem của admin đều được ghi nhật ký.

**3.3. Tiêu chí duyệt**

Quản lý nền tảng duyệt hồ sơ theo các tiêu chí sau. Hồ sơ chỉ được duyệt khi đạt tất cả tiêu chí.

1. Đầy đủ: mọi thông tin và giấy tờ bắt buộc theo loại hình đã được cung cấp, ảnh giấy tờ rõ nét, còn hạn.
2. Khớp pháp lý: tên pháp lý, mã số thuế và người đại diện khớp với giấy tờ và khớp với tra cứu trên cổng thông tin mã số thuế của cơ quan thuế; mã số thuế đang ở trạng thái hoạt động.
3. Khớp tài khoản nhận tiền: tên chủ tài khoản ngân hàng trùng với tên pháp lý. Với doanh nghiệp, tài khoản nhận tiền bắt buộc là tài khoản đứng tên doanh nghiệp, không chấp nhận tài khoản cá nhân của người đại diện hay nhân viên. Với cá nhân, tài khoản phải đứng tên chính cá nhân đó.
4. Không có dấu hiệu rủi ro: người nộp và người đại diện không liên quan đến tổ chức đã bị tạm khóa vì gian lận hoặc còn công nợ chưa thu hồi; tên hiển thị không mạo danh thương hiệu, nghệ sĩ hay tổ chức khác.

**3.4. Người duyệt và thời gian xử lý**

Mọi Quản lý nền tảng đều có quyền duyệt hồ sơ BTC. Khi mở một hồ sơ để xem xét, admin nhận xử lý hồ sơ đó để tránh hai người cùng xử lý một hồ sơ. Admin nhận xử lý có thể trả hồ sơ lại hàng đợi chung.

Cam kết thời gian xử lý là 2 ngày làm việc kể từ lúc hồ sơ vào trạng thái Chờ duyệt, tính cho mỗi lượt nộp hoặc nộp bổ sung. Hồ sơ quá hạn được đánh dấu nổi bật trong hàng đợi của admin. Thời gian xử lý là tham số hệ thống do admin cấu hình.

**3.5. Trạng thái hồ sơ**

| Trạng thái | Ý nghĩa |
|---|---|
| Nháp | BTC đang điền hồ sơ, chưa nộp |
| Chờ duyệt | Đã nộp, chưa có admin nhận xử lý |
| Đang xem xét | Đã có admin nhận xử lý |
| Cần bổ sung | Admin yêu cầu sửa hoặc bổ sung một số thông tin |
| Đã duyệt | Hồ sơ hợp lệ, tổ chức được kích hoạt |
| Từ chối | Hồ sơ không đạt, kết thúc hồ sơ |
| Hết hạn | Quá hạn bổ sung mà BTC không nộp lại, kết thúc hồ sơ |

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
    Submitted("Chờ duyệt<br/>Vào hàng đợi, bắt đầu tính 2 ngày làm việc")
    Reviewing("Đang xem xét<br/>Một admin nhận xử lý")
    NeedInfo("Cần bổ sung<br/>BTC có 14 ngày để nộp lại")
    Approved("Đã duyệt<br/>Tổ chức được kích hoạt")
    Rejected("Từ chối<br/>Kèm lý do")
    Expired("Hết hạn<br/>Không nộp bổ sung đúng hạn")

    %% Tương tác
    Draft -->|BTC nộp hồ sơ| Submitted
    Submitted -->|Admin nhận xử lý| Reviewing
    Reviewing -.->|Admin trả lại hàng đợi| Submitted
    Reviewing -->|Đạt mọi tiêu chí| Approved
    Reviewing -->|Thiếu hoặc sai có thể sửa| NeedInfo
    Reviewing -->|Không đạt, không thể sửa| Rejected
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

**3.6. Tổ chức trong thời gian chờ duyệt**

Ngay khi hồ sơ được nộp lần đầu, tổ chức được tạo ở trạng thái Chờ kích hoạt, người nộp là Quản lý tổ chức và Người đại diện. Trong trạng thái này, người nộp được soạn nháp sự kiện và dựng mẫu sơ đồ ghế để tận dụng thời gian chờ, nhưng không được mời nhân sự và không được gửi duyệt sự kiện. Khi hồ sơ được duyệt, tổ chức chuyển sang Đang hoạt động và mọi giới hạn trên được gỡ bỏ. Khi hồ sơ bị từ chối hoặc hết hạn, tổ chức chuyển sang Đã đóng cùng các bản nháp của nó.

**3.7. Yêu cầu bổ sung**

Khi chuyển hồ sơ sang Cần bổ sung, admin bắt buộc chỉ rõ từng trường thông tin hoặc giấy tờ cần sửa kèm ghi chú. BTC chỉ sửa được các trường bị yêu cầu; các trường khác bị khóa để admin không phải kiểm tra lại toàn bộ hồ sơ. BTC nhận thông báo qua email và trên web.

BTC có 14 ngày kể từ lúc nhận yêu cầu để nộp bổ sung. Hệ thống nhắc BTC trước hạn 3 ngày. Quá hạn, hồ sơ chuyển sang Hết hạn. Hồ sơ nộp bổ sung quay lại trạng thái Chờ duyệt và được ưu tiên giao lại cho admin đã yêu cầu bổ sung nếu người đó còn hoạt động.

**3.8. Từ chối hồ sơ**

Admin chỉ từ chối khi hồ sơ có vấn đề không thể khắc phục bằng bổ sung, ví dụ mã số thuế không tồn tại hoặc đã ngừng hoạt động, giấy tờ có dấu hiệu giả mạo, hoặc vi phạm tiêu chí rủi ro ở mục 3.3. Lý do từ chối là bắt buộc, chọn từ danh mục lý do có sẵn kèm ghi chú, và được gửi cho người nộp.

Hồ sơ bị từ chối hoặc hết hạn là trạng thái kết thúc. Người dùng có thể nộp một hồ sơ mới, không bị giới hạn số lần. Nếu phát hiện gian lận, admin xử lý bằng cách khóa tài khoản theo mục 2.4 thay vì chặn nộp lại hồ sơ.

**3.9. Thay đổi thông tin sau khi được duyệt**

Thông tin của tổ chức sau khi duyệt được chia thành hai nhóm với cách xử lý khác nhau.

Nhóm thông tin hiển thị gồm tên hiển thị, logo, mô tả, email và số điện thoại liên hệ. Quản lý tổ chức được sửa trực tiếp, có hiệu lực ngay, không cần duyệt. Admin có quyền gỡ nội dung vi phạm.

Nhóm thông tin pháp lý và tài khoản nhận tiền chỉ Người đại diện được yêu cầu thay đổi, phải xác thực OTP gửi qua email hoặc SMS, và phải qua admin duyệt theo đúng tiêu chí ở mục 3.3. Trong thời gian chờ duyệt, thông tin cũ vẫn có hiệu lực. Mã số thuế không được thay đổi; đổi mã số thuế đồng nghĩa với một pháp nhân khác và phải đăng ký tổ chức mới.

Tài khoản nhận tiền quyết định nơi nhận tiền giải ngân nên được bảo vệ thêm. Khi có yêu cầu đổi tài khoản nhận tiền, mọi Quản lý tổ chức đều nhận thông báo. Nếu tổ chức có kỳ quyết toán đang chờ chi, admin không được ghi nhận "đã chi" cho kỳ đó cho đến khi yêu cầu đổi tài khoản được xử lý xong, để tránh chuyển tiền vào tài khoản sắp bị thay thế. Mỗi kỳ quyết toán lưu lại tài khoản nhận tiền thực tế tại thời điểm admin ghi nhận "đã chi".

**3.10. Tạm khóa tổ chức**

Quản lý nền tảng có thể tạm khóa một tổ chức khi phát hiện vi phạm hợp đồng, gian lận, hoặc khi Người đại diện bị khóa tài khoản, bắt buộc ghi lý do. Tổ chức bị tạm khóa không được tạo hay gửi duyệt sự kiện mới, và mọi sự kiện đang mở bán bị tạm dừng bán. Vé đã bán vẫn giữ hiệu lực, người mua vẫn được yêu cầu hoàn vé theo chính sách, và nhân viên soát vé vẫn soát vé bình thường để không ảnh hưởng đến người đã mua. Việc quyết toán các sự kiện đã diễn ra vẫn theo quy trình quyết toán thông thường, trừ khi admin quyết định tạm giữ giải ngân để xử lý tranh chấp.

---

## 4. Quan hệ giữa tài khoản và tổ chức

**4.1. Một tài khoản thuộc nhiều tổ chức**

Quan hệ giữa tài khoản và tổ chức là nhiều-nhiều. Một tài khoản có thể đồng thời là người mua vé và là thành viên của nhiều tổ chức khác nhau, ví dụ vừa là Quản lý tổ chức của công ty mình vừa là Nhân viên soát vé cộng tác cho một công ty khác. Trong mỗi tổ chức, một tài khoản chỉ giữ đúng một vai trò; quyền của các vai trò không cộng dồn giữa các tổ chức.

Thành viên BTC vẫn được mua vé sự kiện của chính tổ chức mình với tư cách người mua vé bình thường, chịu cùng giới hạn số vé theo tài khoản và cùng quy trình thanh toán. Vai trò trong tổ chức không cho phép phát vé miễn phí hay bỏ qua giới hạn số vé.

**4.2. Nhiều Quản lý tổ chức và Người đại diện**

Một tổ chức có thể có nhiều Quản lý tổ chức và luôn có tối thiểu một. Các Quản lý tổ chức có quyền ngang nhau trong vận hành, trừ các quyền dành riêng cho Người đại diện.

Người đại diện là người đã nộp hồ sơ, đứng tên chấp thuận hợp đồng dịch vụ và chịu trách nhiệm trước Tickeasy về thông tin pháp lý, tài khoản nhận tiền và công nợ của tổ chức. Mỗi tổ chức có đúng một Người đại diện tại mọi thời điểm. Các quyền dành riêng cho Người đại diện được liệt kê ở mục 6.3.

**4.3. Không gian làm việc**

Trên web, người dùng chuyển giữa các không gian làm việc: không gian cá nhân (mua vé, ví vé) và không gian của từng tổ chức mà họ là thành viên. Mọi thao tác trong không gian tổ chức được kiểm tra quyền theo vai trò của tài khoản trong đúng tổ chức đó. Dữ liệu giữa các tổ chức được tách biệt tuyệt đối: một người là thành viên của tổ chức A và B không thể thấy dữ liệu của B khi đang làm việc trong A, và không có thao tác nào gộp dữ liệu hai tổ chức.

Trên app soát vé, sau khi đăng nhập, người dùng thấy danh sách sự kiện mình được phép soát vé từ tất cả các tổ chức, mỗi sự kiện hiển thị kèm tên tổ chức.

**4.4. Tách biệt tài khoản Quản lý nền tảng**

Tài khoản Quản lý nền tảng được tạo nội bộ bởi Tickeasy, không đăng ký qua luồng công khai. Để tránh xung đột lợi ích khi duyệt hồ sơ BTC, duyệt sự kiện và xác nhận quyết toán, tài khoản Quản lý nền tảng không được là thành viên của bất kỳ tổ chức nào và không được đăng ký BTC. Nhân sự Tickeasy muốn mua vé dùng một tài khoản cá nhân riêng.

---

## 5. Mời và quản lý nhân sự

**5.1. Mời nhân sự**

Quản lý tổ chức mời nhân sự bằng email hoặc số điện thoại và chọn vai trò ngay khi mời. Nếu người được mời đã có tài khoản với email hoặc số điện thoại đó, họ nhận thông báo trên web và qua email hoặc SMS. Nếu chưa có tài khoản, họ nhận đường dẫn mời, đăng ký tài khoản với đúng email hoặc số điện thoại được mời theo mục 2.1, rồi chấp nhận lời mời.

Người được mời phải chủ động chấp nhận thì mới trở thành thành viên, vì từ đó tên, email và số điện thoại của họ sẽ hiển thị với các Quản lý của tổ chức. Lời mời có hiệu lực 7 ngày, Quản lý tổ chức có thể thu hồi lời mời chưa được chấp nhận hoặc gửi lại lời mời đã hết hạn. Không thể mời một tài khoản đã là thành viên của tổ chức, tài khoản đang bị khóa, hoặc tài khoản Quản lý nền tảng.

**5.2. Gán sự kiện cho nhân viên**

Nhân viên quản lý sự kiện và Nhân viên soát vé chỉ làm việc trên các sự kiện được gán. Một nhân viên có thể được gán nhiều sự kiện, một sự kiện có thể có nhiều nhân viên. Gán theo sự kiện nghĩa là có quyền trên toàn bộ suất diễn của sự kiện đó.

Khi Nhân viên quản lý sự kiện tạo sự kiện mới, họ tự động được gán vào sự kiện đó. Quản lý tổ chức gán được mọi nhân viên vào mọi sự kiện. Nhân viên quản lý sự kiện được gán Nhân viên soát vé sẵn có của tổ chức vào các sự kiện mà chính họ được gán, để chủ động điều phối đội soát vé, nhưng không được gán Nhân viên quản lý sự kiện khác.

**5.3. Đổi vai trò và gỡ nhân sự**

Quản lý tổ chức được đổi vai trò và gỡ Nhân viên quản lý sự kiện và Nhân viên soát vé. Chỉ Người đại diện được hạ vai trò hoặc gỡ một Quản lý tổ chức khác. Thành viên được tự rời tổ chức, trừ Người đại diện phải chuyển tư cách Người đại diện trước.

Mọi thay đổi vai trò và gỡ thành viên có hiệu lực ngay lập tức. Thành viên bị gỡ mất quyền truy cập dữ liệu tổ chức ngay ở thao tác kế tiếp, phiên soát vé đang mở bị đóng, và dữ liệu vé đã tải trước trên app soát vé bị xóa khỏi thiết bị ngay khi thiết bị kết nối mạng. Các lượt quét offline đã thực hiện trước thời điểm bị gỡ vẫn được đồng bộ và ghi nhận, vì chúng phản ánh việc người tham dự đã thực sự vào cổng.

Dữ liệu do thành viên đã tạo, như sự kiện, mẫu sơ đồ ghế và thông báo đã gửi, vẫn thuộc về tổ chức sau khi họ rời đi.

**5.4. Chuyển tư cách Người đại diện**

Người đại diện chỉ được chuyển tư cách này cho một Quản lý tổ chức hiện có. Người đại diện hiện tại xác nhận yêu cầu chuyển bằng OTP gửi qua email hoặc SMS của mình. Người nhận phải chấp nhận, xác thực bằng OTP gửi qua email hoặc SMS của mình, và chấp thuận hợp đồng dịch vụ BTC với tư cách của mình. Nếu việc chuyển kéo theo thay đổi người đại diện theo pháp luật hoặc tài khoản nhận tiền, phải kèm yêu cầu thay đổi thông tin pháp lý và qua admin duyệt theo mục 3.9; việc chuyển chỉ hoàn tất khi yêu cầu đó được duyệt.

Khi Người đại diện không còn khả năng thực hiện, ví dụ bị khóa tài khoản hoặc rời công ty mà không bàn giao, admin có quyền chỉ định Người đại diện mới trong số các Quản lý tổ chức hiện có, dựa trên văn bản xác nhận của tổ chức gửi ngoài hệ thống.

**5.5. Nhật ký thao tác**

Các thao tác sau được ghi nhật ký gồm người thực hiện, thời điểm, giá trị trước và sau: mời, chấp nhận, gỡ thành viên, đổi vai trò, gán và bỏ gán sự kiện, chuyển Người đại diện, yêu cầu thay đổi thông tin pháp lý và tài khoản nhận tiền, hủy sự kiện hoặc suất diễn, tạm dừng bán. Quản lý tổ chức xem được nhật ký của tổ chức mình; Quản lý nền tảng xem được nhật ký của mọi tổ chức.

---

## 6. Ma trận quyền trong ban tổ chức

**6.1. Nguyên tắc phân quyền**

Quyền được cấp theo nguyên tắc tối thiểu: mỗi vai trò chỉ có quyền cần cho công việc của mình. Quyền của Quản lý tổ chức áp dụng trên toàn bộ sự kiện của tổ chức; quyền của hai vai trò nhân viên chỉ áp dụng trên các sự kiện được gán. Mọi thao tác có hệ quả tài chính không thể đảo ngược, như hủy sự kiện hoặc hủy suất diễn, chỉ Quản lý tổ chức được thực hiện và phải xác thực lại bằng OTP gửi qua email hoặc SMS ngay trước khi thực hiện.

Thông tin liên hệ của người mua luôn được che một phần khi hiển thị cho bất kỳ vai trò nào của BTC.

**6.2. Bảng quyền**

Trong bảng dưới, "Tất cả" là mọi sự kiện của tổ chức, "Được gán" là chỉ các sự kiện mà nhân viên được gán.

| Nhóm | Quyền | Quản lý tổ chức | Nhân viên quản lý sự kiện | Nhân viên soát vé |
|---|---|---|---|---|
| Tổ chức | Xem tên, logo và danh sách sự kiện của tổ chức | Có | Có | Có |
| Tổ chức | Sửa thông tin hiển thị của tổ chức | Có | Không | Không |
| Tổ chức | Xem thông tin pháp lý và tài khoản nhận tiền | Có | Không | Không |
| Tổ chức | Yêu cầu thay đổi thông tin pháp lý và tài khoản nhận tiền | Người đại diện | Không | Không |
| Nhân sự | Xem danh sách thành viên | Có | Có | Không |
| Nhân sự | Mời, đổi vai trò, gỡ nhân viên | Có | Không | Không |
| Nhân sự | Hạ vai trò hoặc gỡ Quản lý tổ chức khác | Người đại diện | Không | Không |
| Nhân sự | Gán nhân viên vào sự kiện | Tất cả | Chỉ gán Nhân viên soát vé vào sự kiện được gán | Không |
| Sự kiện | Tạo sự kiện nháp và gửi duyệt | Có | Có | Không |
| Sự kiện | Xem chi tiết sự kiện | Tất cả | Được gán | Được gán |
| Sự kiện | Sửa thông tin, lịch diễn, hạng vé, chính sách hoàn vé | Tất cả | Được gán | Không |
| Sự kiện | Tạo và sửa mẫu sơ đồ ghế của tổ chức | Có | Có | Không |
| Sự kiện | Tạm dừng và mở lại bán vé | Tất cả | Được gán | Không |
| Sự kiện | Xóa sự kiện nháp chưa từng được duyệt | Tất cả | Được gán | Không |
| Sự kiện | Hủy sự kiện hoặc hủy một suất diễn | Tất cả | Không | Không |
| Người tham dự | Gửi thông báo đến người có vé | Tất cả | Được gán | Không |
| Người tham dự | Xuất danh sách người tham dự | Tất cả | Được gán | Không |
| Báo cáo | Dashboard doanh thu gộp, vé bán, tỷ lệ check-in | Tất cả | Được gán | Không |
| Báo cáo | Báo cáo quyết toán, phí, công nợ, doanh thu ròng | Có | Không | Không |
| Check-in | Đăng nhập app soát vé, quét QR, tìm vé thủ công | Tất cả | Được gán | Được gán |
| Check-in | Xem bộ đếm check-in realtime | Tất cả | Được gán | Được gán |
| Quản trị | Xem nhật ký thao tác của tổ chức | Có | Không | Không |

**6.3. Quyền dành riêng cho Người đại diện**

Ngoài toàn bộ quyền của Quản lý tổ chức, Người đại diện có thêm các quyền: yêu cầu thay đổi thông tin pháp lý và tài khoản nhận tiền, hạ vai trò hoặc gỡ Quản lý tổ chức khác, chuyển tư cách Người đại diện, và yêu cầu đóng tổ chức. Tổ chức chỉ được đóng khi không còn sự kiện chưa kết thúc và mọi kỳ quyết toán đã được ghi nhận "đã chi", công nợ đã được xử lý.

**6.4. Lý do phân tách một số quyền**

Nhân viên quản lý sự kiện được xem doanh thu gộp của sự kiện được gán vì đây là chỉ số vận hành cần thiết để điều chỉnh bán vé, nhưng không được xem báo cáo quyết toán vì báo cáo chứa phí, công nợ và doanh thu ròng là thông tin tài chính nội bộ của tổ chức.

Nhân viên quản lý sự kiện được sửa sự kiện và tạm dừng bán vì đó là công việc vận hành thường ngày, và các thay đổi quan trọng vẫn phải qua admin duyệt lại. Ngược lại, hủy sự kiện hoặc hủy suất diễn kéo theo hoàn 100% cho người mua và phát sinh công nợ phí cổng thanh toán cho tổ chức, nên chỉ Quản lý tổ chức được thực hiện.

Nhân viên soát vé chỉ làm việc trên app soát vé, không có quyền truy cập trang quản lý BTC trên web. Quản lý tổ chức và Nhân viên quản lý sự kiện cũng được dùng app soát vé để hỗ trợ tại cổng khi cần, trong phạm vi sự kiện của mình.

---

## 7. Quyền của Quản lý nền tảng

Trong phạm vi dự án hiện tại, Quản lý nền tảng là một vai trò duy nhất, mọi admin có cùng tập quyền: xem dashboard toàn nền tảng, khóa và mở khóa tài khoản, duyệt hồ sơ BTC và yêu cầu thay đổi thông tin pháp lý, tạm khóa tổ chức, chỉ định lại Người đại diện, duyệt sự kiện, cấu hình tỷ lệ phí nền tảng và xác nhận quyết toán.

Admin không thao tác thay BTC trên sự kiện, không mua vé thay người dùng và không sửa trực tiếp dữ liệu vé hay đơn hàng. Mọi thao tác của admin đều được ghi nhật ký theo cùng cách ở mục 5.5.

---


Các con số trong tài liệu gồm thời gian xử lý hồ sơ 2 ngày làm việc, hạn bổ sung 14 ngày, nhắc trước 3 ngày và hạn lời mời 7 ngày là giá trị mặc định, được lưu dưới dạng tham số hệ thống để admin điều chỉnh mà không cần thay đổi mã nguồn.
