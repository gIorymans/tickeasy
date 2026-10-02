# Nghiệp vụ đặt vé, giữ chỗ và thanh toán

> Chốt quy tắc nghiệp vụ chi tiết cho luồng đặt vé của người mua, từ lúc chọn vé đến khi phát vé hoặc hủy đơn.

---

## 1. Vòng đời đơn đặt vé

**1.1. Các bước người mua thực hiện**

1. Chọn vé: chọn suất diễn, chọn hạng vé và số lượng, hoặc chọn ghế cụ thể trên sơ đồ ghế. Ở bước này chưa có gì bị chiếm, người mua thay đổi lựa chọn bao nhiêu lần cũng được.
2. Nhấn Đặt vé: hệ thống kiểm tra giới hạn số vé mỗi tài khoản và chiếm tồn kho. Đây là hành động duy nhất tạo ra đơn hàng.
3. Hệ thống giữ chỗ: đơn được ghi nhận là đang giữ chỗ, đồng hồ đếm ngược 10 phút bắt đầu chạy và hiển thị cho người mua. Mốc T là thời điểm này.
4. Nhập thông tin người mua và chọn phương thức thanh toán. Hiện chỉ có MoMo nên bước chọn phương thức chỉ có một lựa chọn, nhưng vẫn giữ thành bước riêng để về sau thêm cổng thanh toán không phải thay đổi luồng.
5. Nhấn Thanh toán: hệ thống tạo phiên thanh toán với MoMo, truyền thời hạn bằng đúng số giây giữ chỗ còn lại. Đơn chuyển sang chờ kết quả thanh toán.
6. Mã MoMo hiển thị: người mua quét mã hoặc mở ứng dụng MoMo để trả tiền. Hệ thống chờ kết quả, đồng hồ đếm ngược vẫn tiếp tục chạy trên cùng mốc T+10.

**1.2. Sơ đồ luồng chính**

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
    Start("Chọn vé<br/>hạng vé, số lượng hoặc ghế")
    Submit("Nhấn Đặt vé")
    CheckLimit{"Kiểm tra giới hạn<br/>vé mỗi tài khoản"}
    Reserve{"Chiếm tồn kho<br/>nguyên tử"}
    Holding("Đơn đang giữ chỗ<br/>bắt đầu đếm ngược 10 phút")
    Info("Nhập thông tin người mua<br/>chọn phương thức thanh toán")
    Pay("Nhấn Thanh toán")
    Gateway("Tạo phiên MoMo<br/>hết hạn bằng thời gian giữ còn lại")
    QR("Mã MoMo hiển thị<br/>người mua quét và trả tiền")
    Pending("Đơn chờ kết quả thanh toán<br/>chỗ vẫn bị khóa")
    Result{"Kết quả từ MoMo"}
    Retry("Thanh toán chưa thành công<br/>vẫn giữ chỗ, còn N phút")
    Paid("Đơn hoàn tất<br/>phát vé và gửi email vé")
    Cancelled("Đơn bị hủy<br/>nhả chỗ ngay")
    Expired("Hết hạn giữ chỗ<br/>nhả tồn kho")
    Late("Kết quả về trễ<br/>xử lý theo mục 4")

    Start --> Submit
    Submit --> CheckLimit
    CheckLimit -->|Vượt hạn mức| Cancelled
    CheckLimit -->|Hợp lệ| Reserve
    Reserve -->|Không đủ vé| Cancelled
    Reserve -->|Đủ vé| Holding
    Holding --> Info
    Info --> Pay
    Pay --> Gateway
    Gateway --> QR
    QR --> Pending
    Pending --> Result
    Result -->|Thành công trong hạn| Paid
    Result -->|Thất bại| Retry
    Result -->|Không có phản hồi| Expired
    Retry -->|Thử lại, còn trong hạn| Pay
    Retry -->|Người mua bấm Hủy đơn| Cancelled
    Retry -->|Hết 10 phút| Expired
    Expired -.-> Late
    Late -.->|Còn đúng ghế hoặc đủ số lượng| Paid
    Late -.->|Không còn| Cancelled

    classDef entry fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gate fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef state fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef fail fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Start,Submit,Info,Pay entry;
    class CheckLimit,Reserve,Result,Gateway gate;
    class Holding,QR,Pending,Paid,Retry state;
    class Cancelled,Expired,Late fail;
```

**1.3. Các tình huống của một đơn hàng**

| Tình huống | Ý nghĩa | Chỗ đã chọn | Thời hạn |
|---|---|---|---|
| Đang giữ chỗ | Đã chiếm chỗ, người mua đang nhập thông tin | Bị khóa | Hết hạn tại T+10 phút |
| Chờ kết quả thanh toán | Đã chuyển sang MoMo, đang chờ kết quả | Bị khóa | Hết hạn cùng mốc T+10 phút |
| Hoàn tất | Thanh toán thành công, vé đã phát | Trừ vĩnh viễn | Không |
| Bị hủy | Người mua tự hủy đơn, hoặc hết 10 phút mà chưa trả tiền | Đã nhả | Không |
| Đã hoàn tiền tự động | Đã thu tiền nhưng không phát được vé, đã hoàn 100% | Không chiếm | Không |

Mốc T là thời điểm chiếm chỗ thành công lần đầu. Toàn bộ đơn dùng chung một mốc hết hạn, không tính riêng theo từng dòng vé, để tránh tình trạng đơn hết hạn từng phần.

---

## 2. Giữ chỗ và quy tắc nhả chỗ

**2.1. Thời hạn giữ chỗ là tuyệt đối và gắn với đơn**

Giữ chỗ có hiệu lực đúng 10 phút kể từ mốc T, không gia hạn, không cộng dồn khi người mua thao tác lại. Thời hạn gắn với đơn hàng trên máy chủ, không gắn với phiên trình duyệt. Nhờ vậy, thời điểm nhả chỗ là xác định và tính được trước, để phiên thanh toán MoMo đặt hết hạn trùng khớp.

**2.2. Rời trang không làm nhả chỗ sớm**

Khi người mua đóng tab, mất mạng hoặc đăng xuất, hệ thống không nhả chỗ trước hạn. Lý do là không thể phân biệt tin cậy giữa mất kết nối tạm thời và từ bỏ thật, trong khi nhả nhầm tạo trải nghiệm tệ hơn nhiều: người mua quay lại thấy ghế đã mất dù chưa hết 10 phút. Chi phí phải trả cho lựa chọn này là ghế có thể bị treo tối đa 10 phút, mức này đã nằm trong cam kết giữ chỗ.

**2.3. Hai trường hợp nhả chỗ trước hạn**

Chỉ hai hành động sau làm nhả chỗ trước mốc T+10: người mua bấm hủy đơn tường minh trên Tickeasy; ban tổ chức hoặc admin hủy suất diễn hoặc hủy sự kiện.

Điểm chung của cả hai là có một người ra quyết định dứt khoát rằng đơn này không đi tiếp nữa. Mọi tín hiệu còn lại đều mang tính suy đoán, và khi đã suy đoán thì hệ thống chọn giữ chỗ cho đến hết 10 phút thay vì nhả sớm.

**2.4. Thanh toán thất bại không làm nhả chỗ**

Khi MoMo trả về kết quả thất bại, hoặc người mua thoát khỏi giao diện MoMo mà chưa trả tiền, hệ thống giữ nguyên chỗ cho đến mốc T+10 và đưa người mua về màn hình báo thanh toán chưa thành công, kèm số phút còn lại và hai lựa chọn: thử lại hoặc hủy đơn. Chọn thử lại thì hệ thống tạo một phiên MoMo mới với thời hạn bằng đúng số giây giữ chỗ còn lại.

Lý do là phần lớn kết quả thất bại đến từ lỗi thao tác chứ không phải người mua từ bỏ: nhập sai mã PIN, số dư không đủ, thao tác quá lâu trong ứng dụng, hoặc thoát ra để kiểm tra lại tài khoản. Nhả chỗ ngay trong các tình huống này là phạt người mua vì một lần bấm nhầm, trong khi đồng hồ vẫn còn vài phút và họ hoàn toàn có khả năng trả tiền thành công ở lần thử tiếp theo.

Đổi lại, số lần tạo phiên thanh toán trên cùng một đơn cần được giới hạn (mặc định là 3) để tránh bị lợi dụng làm cách kéo dài thời gian chiếm chỗ. Dù thử lại bao nhiêu lần, mốc hết hạn vẫn là T+10 và không bao giờ được đẩy lùi.

**2.5. Tạm dừng bán không ảnh hưởng đơn đang chờ**

Thao tác tạm dừng bán vé của ban tổ chức không hủy các đơn đang giữ chỗ hoặc đang chờ kết quả thanh toán. Các đơn này được chạy hết vòng đời tự nhiên vì người mua đã bắt đầu giao dịch hợp lệ trước thời điểm tạm dừng; hệ thống chỉ chặn không cho tạo đơn mới.

**2.6. Quay lại đơn đang dở**

Người mua rời trang giữa chừng rất thường xuyên, nhất là sau khi mã MoMo hiện ra vì họ phải chuyển sang ứng dụng MoMo để trả tiền. Dù họ quay lại bằng cách nào, bấm Back, mở lại tickeasy.vn, hay vào trang sự kiện bấm Đặt vé lần nữa, hệ thống luôn đưa về đúng đơn cũ chứ không tạo đơn mới, và đồng hồ vẫn đếm tiếp theo thời gian còn lại chứ không đặt lại 10 phút.

Nếu chưa nhấn Thanh toán, người mua về lại bước nhập thông tin với đúng ghế cũ và thông tin đã nhập dở. Nếu đã nhấn Thanh toán, người mua về màn hình đơn đang chờ, hiển thị ghế đang giữ, số tiền, thời gian còn lại, kèm ba nút Kiểm tra kết quả thanh toán, Mở lại mã MoMo và Hủy đơn. Nút kiểm tra hỏi thẳng MoMo: đã trả tiền thì phát vé ngay, thất bại thì chuyển sang màn hình thử lại ở mục 2.4, chưa có kết quả thì giữ nguyên màn hình chờ.

Điều quan trọng nhất ở đây là không cho tạo đơn thứ hai. Nếu cho phép, người mua sẽ có hai mã MoMo cùng hiệu lực và có thể trả cả hai, trong khi chỉ một đơn được phát vé.

Nếu đơn đã quá mốc T+10, hệ thống báo rõ chỗ giữ đã hết hạn và đưa người mua trở lại bước chọn ghế, không giữ lại ghế cũ.

**2.7. Mỗi tài khoản chỉ có một đơn đang mở trên mỗi suất diễn**

Tại một thời điểm, một tài khoản chỉ được có tối đa một đơn đang giữ chỗ hoặc đang chờ kết quả thanh toán cho cùng một suất diễn. Ràng buộc này chặn hành vi giữ chỗ hàng loạt bằng cách mở nhiều tab, đồng thời làm cho việc tính hạn mức ở mục 3 trở nên xác định. Với các suất diễn khác nhau của cùng sự kiện, người mua vẫn được phép có đơn song song.

---

## 3. Giới hạn số vé mỗi tài khoản


Hạn mức là trần tổng số vé một tài khoản được sở hữu cho một sự kiện, mặc định 4, do ban tổ chức đặt ở cấp sự kiện. Tính gộp mọi hạng vé và mọi suất diễn của sự kiện đó, gộp qua mọi lần mua.

Hạn mức bị chiếm tại thời điểm người mua nhấn Đặt vé, cùng lúc và cùng giao dịch với việc chiếm chỗ. Đây là lần kiểm tra duy nhất có giá trị ràng buộc. Giao diện có thể cảnh báo sớm ngay khi người mua chọn số lượng, nhưng đó chỉ là hỗ trợ trải nghiệm.

Nguyên tắc trả lại: hạn mức được trả lại đúng vào lúc đơn mất khả năng trở thành vé. Đây là điểm khác biệt cốt lõi so với chỗ ngồi. Chỗ được trả lại ngay khi hết 10 phút vì đó là tài nguyên chung và người mua khác đang chờ. Hạn mức chỉ ràng buộc đúng một tài khoản nên không có ai để phục vụ bằng cách trả sớm, do đó nó được giữ lâu hơn, cho đến khi biết chắc đơn không thể sinh ra vé.

Một đơn mất khả năng trở thành vé tại một trong bốn thời điểm sau:

- Khi người mua tự bấm hủy đơn. Kể cả đang có giao dịch treo, hạn mức vẫn trả lại ngay, vì đơn đã hủy thì tiền về sau sẽ được hoàn chứ không phát vé.

- Khi hết 10 phút mà không có giao dịch thanh toán nào đang treo. Trả cả chỗ lẫn hạn mức cùng lúc.

- Khi giao dịch treo có kết luận cuối cùng là thất bại, bị hủy, hoặc xác định chưa từng phát sinh. Không có tiền nào bị trừ nên không có hoàn tiền, chỉ hủy đơn và trả hạn mức.

- Khi giao dịch treo thành công nhưng chỗ đã vào tay người khác. Hoàn 100% cho người mua rồi trả hạn mức.

Ngược lại, nếu giao dịch treo thành công và chỗ vẫn còn, phần hạn mức đang giữ chuyển thẳng thành vé. Tổng số vé của tài khoản không tăng thêm so với lúc đặt, nên không cần kiểm tra hạn mức lần nữa trước khi phát vé.

Hai quy tắc phụ: 
- Vé đã hoàn tiền thành công được trả lại hạn mức, còn vé đã check-in vẫn tính vào hạn mức vì đã được sử dụng. 
- Nếu ban tổ chức thay đổi hạn mức trong lúc một đơn đang dở, đơn đó đi tiếp theo trần cũ và trần mới chỉ áp dụng cho các đơn tạo sau thời điểm thay đổi.

---

## 4. Kết quả thanh toán về trễ

**4.1. Sơ đồ xử lý**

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
    Callback("Nhận kết quả thanh toán<br/>thành công từ MoMo")
    Idem{"Kết quả này<br/>đã xử lý chưa"}
    Ignore("Bỏ qua, trả lại<br/>kết quả đã có")
    InTime{"Còn trong<br/>hạn giữ chỗ"}
    Kind{"Loại vé"}
    SeatFree{"Ghế đã chọn<br/>còn trống"}
    QtyLeft{"Hạng vé còn đủ<br/>số lượng"}
    Issue("Đơn hoàn tất<br/>phát vé và gửi email vé")
    AutoRefund("Hoàn 100% tự động<br/>nền tảng chịu phí cổng")
    Notify("Gửi email giải thích<br/>và xác nhận hoàn tiền")

    Callback --> Idem
    Idem -->|Đã xử lý| Ignore
    Idem -->|Chưa xử lý| InTime
    InTime -->|Còn hạn| Issue
    InTime -->|Đã hết hạn| Kind
    Kind -->|Vé có ghế| SeatFree
    Kind -->|Vé không đánh số| QtyLeft
    SeatFree -->|Còn trống| Issue
    SeatFree -->|Đã có người giữ| AutoRefund
    QtyLeft -->|Còn đủ| Issue
    QtyLeft -->|Không đủ| AutoRefund
    AutoRefund --> Notify

    classDef entry fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gate fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef state fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef fail fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Callback entry;
    class Idem,InTime,Kind,SeatFree,QtyLeft gate;
    class Issue state;
    class AutoRefund,Notify,Ignore fail;
```

**4.2. Không tự đổi ghế**

Với vé có ghế, nếu ghế đã chọn bị người khác lấy mất thì hệ thống hoàn 100% chứ không tự chuyển sang ghế tương đương. Người mua chọn ghế vì vị trí cụ thể, việc tự đổi ghế tạo ra tranh chấp khó xử lý hơn nhiều so với hoàn tiền.

**4.3. Hệ quả tài chính**

Giao dịch bị hoàn tự động do thanh toán về trễ được ghi nhận là nền tảng tự chịu toàn bộ phí cổng thanh toán của cả lần thu và lần hoàn. Ban tổ chức không ghi nhận doanh thu, không chịu phí nền tảng, không phát sinh công nợ từ giao dịch này. Đây là ngoại lệ duy nhất của nguyên tắc ban tổ chức chịu phí cổng thanh toán, nên cần được đánh dấu riêng để không lẫn vào báo cáo quyết toán của ban tổ chức.

**4.4. Chống xử lý trùng**

Mỗi kết quả thanh toán được định danh theo mã giao dịch của MoMo. Kết quả đã xử lý thành công thì lần nhận lại chỉ trả về trạng thái đã có, không phát thêm vé, không tạo thêm bản ghi hoàn tiền.
