# Nghiệp vụ dòng tiền và phí

> Tài liệu mô tả cách Tickeasy thu, giữ, hoàn và quyết toán tiền bán vé; cách tính phí nền tảng, phí cổng thanh toán và cách phân chia tiền khi hoàn vé, khi sự kiện bị hủy hoặc khi thanh toán về trễ.

---

## 1. Mô hình tài khoản tạm giữ

Tickeasy áp dụng mô hình tài khoản tạm giữ. Toàn bộ tiền người mua thanh toán đều chảy vào tài khoản merchant của nền tảng, không chuyển thẳng cho ban tổ chức (BTC). Nền tảng giữ 100% số tiền này cho đến khi sự kiện kết thúc, sau đó mới quyết toán và giải ngân doanh thu ròng cho BTC.

Mục đích của việc giữ tiền là đảm bảo nền tảng luôn có sẵn tiền để hoàn cho người mua khi họ yêu cầu hoàn vé hoặc khi BTC hủy sự kiện. Cổng thanh toán duy nhất là MoMo, dùng cho cả chiều thu tiền và chiều hoàn tiền.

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
    Buyer("Người mua<br/>Trả đúng giá vé P")
    MoMo("MoMo<br/>Cổng thanh toán")
    Holding[("Tài khoản tạm giữ<br/>Merchant của Tickeasy")]
    Settlement("Quyết toán<br/>D+3 đến D+15 ngày làm việc")
    Platform("Tickeasy<br/>Doanh thu phí nền tảng")
    Organizer("Ban tổ chức<br/>Nhận doanh thu ròng")

    %% Tương tác
    Buyer -->|Thanh toán giá vé| MoMo
    MoMo -->|Chuyển tiền, thu phí cổng| Holding
    Holding -.->|Lệnh hoàn tiền| MoMo
    MoMo -.->|Hoàn tiền| Buyer
    Holding -->|Sau khi sự kiện kết thúc| Settlement
    Settlement -->|Phí nền tảng| Platform
    Settlement -->|Doanh thu ròng| Organizer

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Buyer,Organizer client;
    class Settlement gateway;
    class Platform service;
    class Holding data;
    class MoMo external;
```

---

## 2. Các khoản tiền và phí

**2.1. Giá vé ($P$)**

Giá vé do BTC thiết lập cho từng hạng vé và đã bao gồm thuế GTGT của sự kiện. Người mua chỉ trả đúng giá vé $P$, nền tảng không cộng thêm bất kỳ khoản phí nào vào tiền người mua phải trả. Mọi khoản phí đều do BTC chịu và được trừ vào doanh thu khi quyết toán.


**2.2. Phí nền tảng ($R_{pf}$)**

Phí nền tảng là tỷ lệ phần trăm trên giá vé mà nền tảng thu của BTC, ví dụ 5%. Admin nền tảng thiết lập một mức phí chung cho toàn bộ nền tảng, thỏa thuận riêng với từng BTC, riêng với từng tự kiện.

Tỷ lệ phí được chốt tại thời điểm sự kiện được duyệt lần đầu và áp dụng cho toàn bộ vé của sự kiện đó trong suốt vòng đời sự kiện, kể cả khi sự kiện phải duyệt lại do thay đổi giờ, địa điểm hoặc giá. Khi admin thay đổi tỷ lệ phí, mức mới chỉ áp dụng cho các sự kiện được duyệt sau thời điểm thay đổi.

**2.3. Phí cổng thanh toán ($F_{gw}$)**

Phí cổng thanh toán là khoản MoMo thu trên mỗi giao dịch, thường gồm một tỷ lệ phần trăm và một khoản phí cố định. Hệ thống không tự tính khoản phí này mà ghi nhận đúng số tiền phí thực tế MoMo đã thu (`gateway_fee_amount`). Khi có giao dịch hoàn tiền, phí MoMo thu cho lệnh hoàn cũng được ghi nhận theo cách tương tự.

Phí cổng thanh toán do BTC chịu hoàn toàn. Nền tảng trừ đúng số phí thực tế vào doanh thu của BTC, không thu thêm hay cộng lãi trên khoản phí này. Ngoại lệ duy nhất là trường hợp hệ thống tự động hoàn tiền do thanh toán về trễ, khi đó nền tảng tự chịu phí (mục 7).

---

## 3. Công thức tính trên mỗi vé

Với một vé bán thành công và không bị hoàn, các khoản tiền được tính như sau:

| Khoản | Công thức | Ví dụ |
|---|---|---|
| Người mua trả | $P$ | 500.000đ |
| Doanh thu gộp của BTC | $P$ | 500.000đ |
| Phí nền tảng | $P \times R_{pf}$ | 25.000đ |
| Phí cổng thanh toán | $F_{gw}$ (số thực tế MoMo thu) | 10.000đ |
| Doanh thu ròng giải ngân cho BTC | $P - P \times R_{pf} - F_{gw}$ | 465.000đ |

Ví dụ trên dùng giá vé 500.000đ, tỷ lệ phí nền tảng 5% và giả định MoMo thu 10.000đ phí cổng.

---

## 4. Giữ tiền và quyết toán

**4.1. Mốc thời gian**

Mốc D là ngày kết thúc suất diễn cuối cùng không bị hủy của sự kiện. Mọi mốc sau D đều tính theo ngày làm việc.

Trước mốc D, nền tảng giữ 100% tiền bán vé của sự kiện. Đến D+3, hệ thống tự động tạo báo cáo quyết toán và thông báo cho admin. Admin chủ động chọn thời điểm giải ngân, nhưng chậm nhất là D+15.

**4.2. Nội dung quyết toán**

Báo cáo quyết toán tổng hợp toàn bộ vé của sự kiện, gồm doanh thu gộp, tổng phí nền tảng, tổng phí cổng thanh toán, tổng tiền đã hoàn cho người mua và doanh thu ròng của BTC.

Doanh thu ròng của BTC bằng tổng doanh thu ròng của các vé không bị hoàn (theo công thức ở mục 3) cộng với phần tiền BTC được hưởng từ các vé bị hoàn (theo mục 5.2).

Việc chuyển khoản giải ngân cho BTC được thực hiện ngoài hệ thống. Sau khi chuyển khoản, admin ghi nhận trạng thái "đã chi" cho kỳ quyết toán trên hệ thống.

---

## 5. Huỷ vé khi người mua chủ động yêu cầu

**5.1. Chính sách huỷ vé**

Khi người mua tự huỷ vé, quy định hoàn tiền do BTC quyết định. BTC chọn một trong các mẫu chính sách nền tảng cung cấp khi tạo sự kiện:

- Không hoàn: người mua đã thanh toán thì không được hoàn tiền với bất kỳ lý do nào.
- Hoàn có điều kiện thời gian: tỷ lệ hoàn phụ thuộc vào thời điểm người mua yêu cầu so với giờ diễn. Ví dụ hoàn 70% nếu yêu cầu trước 14 ngày, hoàn 50% nếu yêu cầu trước 7 ngày, sát ngày diễn hơn thì không hoàn.

Tỷ lệ hoàn ở mọi mức trong chính sách không được vượt quá 80% giá vé (admin có thể cấu hình). Yêu cầu huỷ vé đúng chính sách được hệ thống tự động xử lý và hoàn tiền qua MoMo từ tài khoản tạm giữ, không cần người duyệt.

**5.2. Phân chia phần tiền giữ lại**

Phần tiền không hoàn cho người mua (tối thiểu 20% giá vé) là tiền phạt hủy vé, dùng để bù đắp các tổn thất phát sinh khi hoàn vé. Tiền phạt được phân chia theo thứ tự ưu tiên sau:

1. Trả phí cổng thanh toán. MoMo không trả lại phí đã thu khi người mua thanh toán, đồng thời nền tảng còn mất thêm phí cho lệnh hoàn tiền. Cả hai khoản phí thực tế này được trừ trước tiên từ tiền phạt.
2. Thu phí nền tảng. Nền tảng đã cung cấp hạ tầng, gửi thông báo và xử lý lệnh hoàn vé, vì vậy vẫn thu đủ phí nền tảng $P \times R_{pf}$ tính trên giá vé ban đầu.
3. Phần còn lại thuộc về BTC. Sau khi trừ hai khoản trên, số tiền còn dư được ghi nhận vào doanh thu của BTC trong kỳ quyết toán.

Mức trần hoàn 80% đảm bảo tiền phạt luôn đủ để trả phí cổng thanh toán và phí nền tảng, nên không có trường hợp thiếu hụt.

Ví dụ với vé 500.000đ, tỷ lệ phí nền tảng 5%, người mua được hoàn 70%: người mua nhận lại 350.000đ, tiền phạt là 150.000đ. Giả định tổng phí MoMo cho lần thanh toán và lần hoàn là 12.000đ, tiền phạt được chia thành 12.000đ phí cổng, 25.000đ phí nền tảng và 113.000đ cho BTC.

---

## 6. Hoàn tiền khi ban tổ chức hủy sự kiện

Khi BTC hủy sự kiện hoặc hủy một suất diễn, quyền quyết định hoàn tiền không còn thuộc về BTC. Nền tảng bắt buộc can thiệp để bảo vệ người mua và hạn chế khiếu nại, tranh chấp với cổng thanh toán.

**6.1. Hoàn 100% cho người mua**

Ngay khi sự kiện bị hủy, nền tảng đóng băng toàn bộ tiền đang giữ của sự kiện. BTC bắt buộc phải ra thông báo chính thức về việc hủy, và toàn bộ người mua được hoàn 100% giá vé qua MoMo, bất kể chính sách hoàn vé BTC đã chọn.

**6.2. Xử lý phí và tổn thất**

Nền tảng miễn phí nền tảng cho toàn bộ vé của sự kiện bị hủy.

Vì người mua nhận lại 100% tiền, phí cổng thanh toán (gồm phí thu khi thanh toán và phí cho lệnh hoàn tiền) trở thành khoản lỗ không có nguồn bù. Theo hợp đồng, BTC phải đền bù toàn bộ khoản lỗ này cho nền tảng. Hệ thống ghi nhận khoản đền bù thành công nợ của BTC; việc thu hồi công nợ được thực hiện ngoài hệ thống theo hợp đồng.

Ví dụ sự kiện đã bán 1.000 vé giá 500.000đ bị hủy: nền tảng hoàn 500.000.000đ cho người mua. Nếu tổng phí MoMo cho các lần thanh toán và hoàn tiền là 12.000.000đ, BTC ghi nhận công nợ 12.000.000đ với nền tảng.

**6.3. Hủy một suất diễn**

Với sự kiện có nhiều suất diễn, BTC có thể hủy riêng một suất. Toàn bộ quy định ở mục 6.1 và 6.2 được áp dụng cho các vé thuộc suất bị hủy: đóng băng tiền của các vé này, BTC ra thông báo chính thức, hoàn 100% cho người mua, miễn phí nền tảng và ghi nhận công nợ phí cổng thanh toán cho BTC. Vé của các suất còn lại không bị ảnh hưởng và được quyết toán bình thường. Nếu suất bị hủy là suất diễn cuối cùng, mốc D được tính lại theo suất diễn cuối cùng không bị hủy.

---

## 7. Hoàn tiền tự động do thanh toán về trễ

Khi kết quả thanh toán từ MoMo về sau khi giữ chỗ đã hết hạn (do timeout hoặc webhook bị trễ) và ghế hoặc số lượng vé không còn, hệ thống tự động hoàn 100% cho người mua. Trường hợp này phát sinh từ phía hệ thống, không do người mua hủy vé hay BTC hủy sự kiện.

Nền tảng tự chịu toàn bộ phí cổng thanh toán, gồm phí thu khi thanh toán và phí cho lệnh hoàn tiền. Giao dịch này không phát sinh doanh thu, phí nền tảng hay công nợ nào cho BTC và không xuất hiện trong khoản trừ của báo cáo quyết toán.
