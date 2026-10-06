# Nghiệp vụ mã giảm giá và chương trình ưu đãi

> Tài liệu mô tả chi tiết các hình thức ưu đãi, cơ chế phát hành và áp dụng mã giảm giá, cách phân bổ kinh phí tài trợ giữa sàn và ban tổ chức, xử lý sử dụng mã đồng thời, cách tính tiền, phí nền tảng và hoàn vé trên hệ thống Tickeasy.

---

## 1. Các hình thức ưu đãi

Hệ thống Tickeasy hỗ trợ 3 hình thức ưu đãi chính nhằm phục vụ các chiến dịch tiếp thị của ban tổ chức và sàn.

**1.1. Giá ưu đãi theo giai đoạn hoặc số lượng (Early Bird / Flash Sale)**

Ưu đãi tự động được kích hoạt trực tiếp trên từng hạng vé mà không yêu cầu người mua phải nhập mã thủ công. Ban tổ chức cấu hình giá bán ưu đãi gắn liền với điều kiện:
- Theo mốc thời gian: Bán với giá thấp hơn trong khoảng thời gian xác định trước (ví dụ mở bán sớm trước ngày diễn 30 ngày). Hết thời gian cấu hình, giá vé tự động quay về mức giá chuẩn.
- Theo số lượng vé mở bán sớm: Áp dụng giá ưu đãi cho một số lượng vé nhất định đầu tiên (ví dụ 100 vé đầu tiên của hạng vé VIP). Khi số vé này được bán hết, hệ thống tự động chuyển sang mức giá thông thường.

**1.2. Mã giảm giá nhập tay (Voucher / Coupon Code)**

Người mua chủ động nhập chuỗi ký tự định danh (ví dụ `EARLYBIRD2026`, `TICKEASY10`) tại bước đặt vé hoặc màn hình xác nhận đơn. Hình thức giảm giá gồm:
- Giảm theo tỷ lệ phần trăm (%): Giảm một tỷ lệ phần trăm trên tổng giá trị các vé hợp lệ trong đơn hàng, bắt buộc có mức giảm tối đa (Max Discount Cap) để khống chế ngân sách khuyến mãi.
- Giảm theo số tiền cố định: Trừ trực tiếp một khoản tiền xác định trên tổng giá trị đơn hàng (ví dụ giảm 50.000đ cho đơn hàng đạt điều kiện).

**1.3. Ưu đãi mua theo nhóm (Combo / Group Discount)**

Ưu đãi tự động áp dụng khi số lượng vé trong một đơn hàng thỏa mãn điều kiện số lượng tối thiểu do ban tổ chức thiết lập (ví dụ mua từ 4 vé cùng hạng trở lên được giảm 10% hoặc giảm 100.000đ). Mục đích của chính sách này là thúc đẩy khách hàng mua vé theo nhóm bạn bè hoặc gia đình.

---

## 2. Nguồn tài trợ và cách phân bổ tài chính

Mọi chương trình ưu đãi trên nền tảng marketplace Tickeasy đều phải xác định rõ ràng đơn vị tài trợ để ghi nhận doanh thu và tính phí chuẩn xác trong kỳ quyết toán.

**2.1. Ưu đãi do Ban tổ chức tài trợ**

Ban tổ chức chủ động tạo mã giảm giá hoặc cài đặt vé Early Bird để quảng bá cho sự kiện của mình. Toàn bộ số tiền giảm trừ chiết khấu do ban tổ chức chịu và trừ trực tiếp vào doanh thu vé của sự kiện đó.

Quy tắc tính phí nền tảng và quyết toán:
- Giá vé gốc do BTC niêm yết: $P$
- Số tiền chiết khấu do BTC tài trợ: $D_{org}$
- Số tiền người mua thanh toán thực tế: $P_{pay} = P - D_{org}$
- Phí nền tảng ($R_{pf}$): Tính trên số tiền thực thu sau chiết khấu $P_{pay} \times R_{pf}$ nhằm đảm bảo công bằng cho ban tổ chức.
- Phí cổng thanh toán ($F_{gw}$): Ghi nhận theo số phí thực tế MoMo trừ trên giao dịch trị giá $P_{pay}$.
- Doanh thu ròng giải ngân cho BTC: $P_{pay} - (P_{pay} \times R_{pf}) - F_{gw}$

**2.2. Ưu đãi do Nền tảng Tickeasy tài trợ**

Quản trị viên nền tảng phát hành mã giảm giá áp dụng toàn sàn hoặc cho danh mục sự kiện cụ thể trong các chiến dịch tiếp thị của Tickeasy. Số tiền chiết khấu được trích từ ngân sách tiếp thị của Tickeasy. Ban tổ chức vẫn nhận đủ doanh thu theo giá vé ban đầu.

Quy tắc tính toán và quyết toán:
- Giá vé gốc niêm yết: $P$
- Số tiền chiết khấu do Tickeasy tài trợ: $D_{platform}$
- Số tiền người mua thanh toán qua MoMo: $P_{pay} = P - D_{platform}$
- Bù trừ ngân sách: Tickeasy ghi nhận bù khoản tiền $D_{platform}$ từ ngân sách tiếp thị vào tài khoản tạm giữ của sự kiện.
- Phí nền tảng ($R_{pf}$): Thu đủ trên giá niêm yết $P \times R_{pf}$.
- Phí cổng thanh toán ($F_{gw}$): Ghi nhận phí thực tế MoMo thu trên giao dịch $P_{pay}$.
- Doanh thu ròng giải ngân cho BTC: $P - (P \times R_{pf}) - F_{gw}$

**2.3. Bảng so sánh dòng tiền theo nguồn tài trợ**

Bảng minh họa với vé niêm yết 500.000đ, mức giảm giá 50.000đ, tỷ lệ phí nền tảng 5% và phí cổng MoMo giả định 10.000đ:

| Khoản mục | Vé không giảm giá | BTC tài trợ giảm 50.000đ | Sàn tài trợ giảm 50.000đ |
|---|---|---|---|
| Giá niêm yết ($P$) | 500.000đ | 500.000đ | 500.000đ |
| Người mua thanh toán ($P_{pay}$) | 500.000đ | 450.000đ | 450.000đ |
| Sàn bù ngân sách marketing | 0đ | 0đ | 50.000đ |
| Phí nền tảng sàn thu | 25.000đ | 22.500đ | 25.000đ |
| Phí cổng MoMo (giả định) | 10.000đ | 9.000đ | 9.000đ |
| Doanh thu ròng BTC nhận | 465.000đ | 418.500đ | 466.000đ |

## 3. Các quy tắc nghiệp vụ và ràng buộc

**3.1. Điều kiện áp dụng mã**

Mỗi mã giảm giá khi tạo lập phải gắn với các ràng buộc nghiệp vụ cụ thể:
- Khoảng thời gian hiệu lực: Mã chỉ được áp dụng khi thời gian hiện tại nằm trong khoảng từ ngày bắt đầu đến ngày kết thúc.
- Giới hạn tổng số lượt dùng: Tổng số lần mã được áp dụng thành công trên toàn hệ thống không được vượt quá số lượng tối đa đã cấu hình.
- Giới hạn trên mỗi tài khoản: Mỗi tài khoản người mua chỉ được sử dụng thành công mã này một số lần nhất định (mặc định là 1 lần duy nhất).
- Giá trị đơn hàng tối thiểu: Tổng tiền vé trước giảm giá của các vé hợp lệ phải đạt hoặc vượt mức sàn quy định.
- Phạm vi áp dụng: Mã có thể cấu hình áp dụng cho toàn bộ sự kiện, hoặc giới hạn chỉ áp dụng cho một số hạng vé nhất định do ban tổ chức chỉ định.

**3.2. Quy tắc cộng dồn ưu đãi**

Hệ thống quản lý việc kết hợp giữa các hình thức giảm giá theo các quy định sau:
- Giới hạn một mã nhập tay trên mỗi đơn hàng: Người mua chỉ được nhập tối đa 1 mã giảm giá (voucher) cho mỗi lần đặt vé. Không cho phép cộng dồn nhiều mã nhập tay trong cùng một đơn.
- Kết hợp với giá ưu đãi Early Bird: Mã giảm giá nhập tay được phép áp dụng trên giá vé hiện hành (bao gồm cả vé đang bán giá Early Bird), trừ trường hợp ban tổ chức tick chọn cấu hình "Không áp dụng đồng thời với chương trình ưu đãi thời gian/số lượng".
- Vé miễn phí (0đ): Không áp dụng bất kỳ mã giảm giá hay voucher nào cho các giao dịch chỉ gồm vé 0đ.

**3.3. Vòng đời và trạng thái của mã ưu đãi**

Mã giảm giá và chương trình ưu đãi trải qua các trạng thái:
- Bản nháp: Đang được ban tổ chức thiết lập, chưa công bố ra công chúng.
- Hoạt động: Đang trong thời hạn hiệu lực và còn lượt sử dụng.
- Tạm dừng: Ban tổ chức hoặc quản trị viên sàn chủ động tạm ngưng áp dụng.
- Hết lượt: Số lượt sử dụng đã đạt giới hạn tối đa của chương trình.
- Hết hạn: Thời gian hiện tại đã vượt quá ngày kết thúc của mã.

Khi một sự kiện bị hủy hoặc tạm dừng bán vé, tất cả các mã ưu đãi gắn riêng với sự kiện đó sẽ tự động chuyển sang trạng thái tạm dừng tương ứng.

---

## 4. Xử lý hoàn vé khi đơn hàng có mã giảm giá

Nghiệp vụ hoàn vé khi có chiết khấu đảm bảo nguyên tắc: không hoàn tiền mặt cho phần tiền đã được chiết khấu, và chỉ hoàn tiền dựa trên số tiền người mua thực trả.

**4.1. Khi người mua chủ động yêu cầu hoàn vé**

Khi người mua tự yêu cầu hoàn vé theo chính sách hoàn tiền có điều kiện của sự kiện:
- Số tiền hoàn trả cho người mua: Tỷ lệ hoàn vé được nhân với số tiền thực tế người mua đã trả ($P_{pay}$), không nhân trên giá niêm yết gốc. Ví dụ: vé 500.000đ được giảm giá 50.000đ còn 450.000đ, chính sách hoàn 70% thì người mua nhận lại $70\% \times 450.000đ = 315.000đ$.
- Tiền phạt hủy vé giữ lại: Bằng $30\% \times 450.000đ = 135.000đ$. Số tiền này được ưu tiên cấn trừ phí cổng MoMo, phí nền tảng theo quy định tại tài liệu dòng tiền, phần còn lại thuộc về ban tổ chức.
- Lượt sử dụng mã giảm giá: Không được hoàn lại cho người mua. Mã giảm giá đã sử dụng cho đơn hàng được xem như đã tiêu hao và không thể tái kích hoạt, nhằm tránh hành vi đầu cơ hoặc tận dụng mã ưu đãi để trục lợi.

**4.2. Khi Ban tổ chức hủy sự kiện**

Khi sự kiện bị hủy bởi ban tổ chức hoặc theo quyết định của nền tảng:
- Hoàn 100% tiền thực trả: Người mua nhận lại đúng 100% số tiền thực tế đã thanh toán qua MoMo cho đơn hàng đó.
- Hoàn trả lượt dùng mã: Nếu mã giảm giá vẫn còn trong thời hạn hiệu lực chung của chương trình tiếp thị, hệ thống tự động hoàn lại 1 lượt sử dụng cho tài khoản người mua để họ có thể áp dụng cho các lần mua vé sau.
- Tổn thất phí cổng thanh toán: Ban tổ chức chịu trách nhiệm đền bù toàn bộ phí phát sinh cho cả chiều thu và chiều hoàn theo thỏa thuận hợp tác.

