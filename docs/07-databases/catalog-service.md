# Thiết kế cơ sở dữ liệu Catalog Service

> Tài liệu mô tả thiết kế cơ sở dữ liệu MongoDB cho Catalog Service, bao gồm danh mục sự kiện, cấu hình vận hành nền tảng, sơ đồ chỗ ngồi tĩnh, thông tin sự kiện, suất diễn và yêu cầu thay đổi sự kiện.

---

## 1. Bảng/Collections tổng hợp

| Bảng/Collections | Trách nhiệm chính |
|---|---|
| `categories` | Danh mục thể loại sự kiện chung của hệ thống |
| `platform_configs` | Tham số vận hành mặc định do admin nền tảng cấu hình |
| `platform_config_changes` | Nhật ký thay đổi tham số hệ thống (`FINANCE`, `OPERATIONS`) và tỷ lệ phí (`FEE_RATE`) |
| `seat_maps` | Cấu hình mặt bằng và các phân khu của sự kiện |
| `seats` | Danh sách từng ghế trong các phân khu ghế ngồi có số |
| `events` | Thông tin sự kiện, chính sách, phí nền tảng đã khóa, quy trình duyệt và hạng vé |
| `event_sessions` | Cấu hình tĩnh của suất diễn và khung giờ soát vé |
| `event_change_requests` | Yêu cầu sửa đổi thông tin sự kiện cần admin duyệt |
| `featured_events` | Sự kiện nổi bật trên trang chủ do admin ghim và thứ tự hiển thị |

---

## 2. Giải thích chi tiết các bảng / collection

**2.1. Collection categories**

Lưu danh mục thể loại sự kiện chung của hệ thống.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `_id` | `ObjectId` | Có | Khóa chính |
| `slug` | `String` | Có | Định danh thân thiện URL (ví dụ `am-nhac`) |
| `name` | `Object` | Có | Tên thể loại đa ngôn ngữ |
| `name.vi` | `String` | Có | Tên tiếng Việt |
| `name.en` | `String` | Có | Tên tiếng Anh |
| `displayOrder` | `Number` | Có | Thứ tự hiển thị |
| `isActive` | `Boolean` | Có | Bật/tắt danh mục |

**2.2. Collection platform_configs**

Lưu tham số vận hành mặc định do admin nền tảng cấu hình, được snapshot vào sự kiện hoặc đơn hàng khi phát sinh nghiệp vụ.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `_id` | `ObjectId` | Có | Khóa chính |
| `key` | `String` | Có | Mã nhóm cấu hình (ví dụ `FINANCE_DEFAULTS`) |
| `defaultFeeRateBp` | `Number` | Có | Tỷ lệ phí nền tảng mặc định, tính theo basis point |
| `buyerCancellationMaxRefundRateBp` | `Number` | Có | Tỷ lệ refund tối đa BTC được cấu hình cho người mua hủy order, tính theo basis point; giá trị khởi tạo 8000 |
| `refundPolicyConfigVersion` | `String` | Có | Phiên bản giới hạn chính sách refund để snapshot vào event/order |
| `eventReviewSlaBusinessDays` | `Number` | Có | (Trong document `SYSTEM_PARAMETERS`) Ngưỡng SLA duyệt sự kiện tính theo ngày làm việc ICT, mặc định 2 |
| `gatewayPaymentFeeRateBp` | `Number` | Có | Tỷ lệ phí cổng cho giao dịch thanh toán, tính theo basis point |
| `gatewayRefundFeeRateBp` | `Number` | Có | Tỷ lệ phí cổng cho giao dịch refund, tính theo basis point |
| `financeConfigVersion` | `String` | Có | Phiên bản cấu hình phí dùng để snapshot vào giao dịch |
| `currency` | `String` | Có | Đơn vị tiền tệ (`VND`) |
| `updatedBy` | `ObjectId` | Có | Admin cập nhật cấu hình |
| `updatedAt` | `Date` | Có | Thời điểm cập nhật |

**2.3. Collection seat_maps**

Lưu cấu hình mặt bằng và các phân khu ghế ngồi có số (`SEATED`) hoặc vé đứng tự do (`GA`) của sự kiện.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `_id` | `ObjectId` | Có | Khóa chính |
| `eventId` | `UUID` (BSON Binary subtype 4) | Có | UUID sự kiện Catalog |
| `name` | `String` | Có | Tên sơ đồ mặt bằng |
| `zones` | `Array<Object>` | Có | Danh sách phân khu |
| `zones[].id` | `String` | Có | Mã phân khu (ví dụ `ZONE_VIP`) |
| `zones[].name` | `String` | Có | Tên phân khu |
| `zones[].color` | `String` | Có | Màu hiển thị phân khu (mã hex) |
| `zones[].type` | `String` | Có | `SEATED`, `GA` |
| `zones[].capacity` | `Number?` | Không | Sức chứa tối đa, chỉ dùng cho phân khu `GA` |
| `isLocked` | `Boolean` | Có | Đánh dấu sơ đồ đã bị khóa chỉnh sửa |
| `createdAt` | `Date` | Có | Thời điểm tạo |

**2.4. Collection seats**

Lưu tọa độ và nhãn của từng ghế, chỉ tạo cho các phân khu `SEATED`.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `_id` | `ObjectId` | Có | Khóa chính |
| `seatMapId` | `ObjectId` | Có | Khóa ngoại |
| `zoneId` | `String` | Có | Mã phân khu chứa ghế (`seat_maps.zones[].id`) |
| `row` | `String` | Có | Hàng ghế (ví dụ `A`) |
| `col` | `Number` | Có | Cột ghế (ví dụ `1`) |
| `label` | `String` | Có | Nhãn ghế hiển thị (ví dụ `A1`) |

**2.5. Collection events**

Lưu nội dung, chính sách, phí nền tảng đã khóa, quy trình duyệt và hạng vé của sự kiện.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `_id` | `UUID` (BSON Binary subtype 4) | Có | UUID sự kiện, dùng thống nhất với event_staff_assignments của Identity |
| `orgId` | `UUID` (BSON Binary subtype 4) | Có | UUID của `organizations.id` do Identity cấp; ban tổ chức sở hữu sự kiện |
| `categoryId` | `ObjectId` | Có | Khóa ngoại |
| `slug` | `String` | Có | Định danh thân thiện URL |
| `name` | `Object` | Có | Tên sự kiện đa ngôn ngữ (`vi`, `en`) |
| `venue` | `Object` | Có | Thông tin địa điểm tổ chức |
| `venue.name` | `Object` | Có | Tên địa điểm đa ngôn ngữ (`vi`, `en`) |
| `venue.city` | `Object` | Có | Thành phố tổ chức |
| `venue.city.code` | `String` | Có | Mã thành phố (ví dụ `HCM`) |
| `venue.city.name` | `Object` | Có | Tên thành phố đa ngôn ngữ (`vi`, `en`) |
| `venue.address` | `Object` | Có | Địa chỉ đa ngôn ngữ (`vi`, `en`) |
| `venue.location` | `Object` | Có | Tọa độ GeoJSON |
| `venue.location.type` | `String` | Có | `Point` |
| `venue.location.coordinates` | `Array<Number>` | Có | Tọa độ `[kinh độ, vĩ độ]` |
| `venue.maxCapacity` | `Number?` | Không | Sức chứa theo giấy phép của địa điểm. Có giá trị thì tổng vé phát hành mỗi suất không được vượt; để trống thì chỉ giới hạn theo sức chứa các phân khu |
| `description` | `Object` | Có | Mô tả chi tiết đa ngôn ngữ (`vi`, `en`), dạng HTML |
| `bannerUrl` | `String` | Có | URL ảnh banner |
| `saleStartAt` | `Date` | Có | Thời điểm bắt đầu mở bán |
| `saleEndAt` | `Date` | Có | Thời điểm kết thúc mở bán |
| `status` | `String` | Có | `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `PUBLISHED`, `COMPLETED`, `CANCELLED` |
| `isSalePaused` | `Boolean` | Có | Tạm dừng mở bán mà không đổi vòng đời chính của sự kiện |
| `pausedBy` | `ObjectId?` | Không | Người tạm dừng mở bán |
| `pausedAt` | `Date?` | Không | Thời điểm tạm dừng mở bán |
| `isFeatured` | `Boolean` | Có | Đánh dấu sự kiện nổi bật; bản sao của việc có bản ghi trong `featured_events`, cập nhật cùng transaction |
| `minPrice` | `Number` | Có | Giá vé thấp nhất |
| `maxPrice` | `Number` | Có | Giá vé cao nhất |
| `feeRateBp` | `Number?` | Không | Tỷ lệ phí nền tảng đã khóa, tính theo basis point; có giá trị từ lần duyệt đầu tiên |
| `feeSource` | `String?` | Không | `EVENT_OVERRIDE`, `ORGANIZATION_OVERRIDE`, `PLATFORM_DEFAULT` |
| `feeLockedAt` | `Date?` | Không | Thời điểm khóa phí nền tảng |
| `firstApprovedAt` | `Date?` | Không | Thời điểm sự kiện được duyệt lần đầu |
| `rules` | `Object` | Có | Quy định sự kiện đa ngôn ngữ (`vi`, `en`) |
| `refundPolicy` | `Object` | Có | Chính sách hủy toàn bộ order được BTC cấu hình |
| `refundPolicy.type` | `String` | Có | `NON_REFUNDABLE`, `TIERED` |
| `refundPolicy.version` | `String` | Có | Phiên bản bất biến của chính sách sau khi được duyệt |
| `refundPolicy.configVersion` | `String` | Có | Snapshot `refundPolicyConfigVersion` của nền tảng |
| `refundPolicy.description` | `Object` | Có | Mô tả hiển thị đa ngôn ngữ (`vi`, `en`) |
| `refundPolicy.tiers` | `Array<Object>` | Có | Danh sách tier, rỗng khi `type = NON_REFUNDABLE` |
| `refundPolicy.tiers[].minHoursBeforeSession` | `Number` | Có | Số giờ tối thiểu còn lại trước giờ diễn để áp dụng tier |
| `refundPolicy.tiers[].refundRateBp` | `Number` | Có | Tỷ lệ refund theo basis point, không vượt giới hạn nền tảng |
| `faqs` | `Array<Object>` | Có | Danh sách câu hỏi thường gặp |
| `faqs[].question` | `Object` | Có | Câu hỏi đa ngôn ngữ (`vi`, `en`) |
| `faqs[].answer` | `Object` | Có | Câu trả lời đa ngôn ngữ (`vi`, `en`) |
| `ticketClasses` | `Array<Object>` | Có | Danh sách hạng vé |
| `ticketClasses[].id` | `String` (UUID, chữ thường) | Có | Mã hạng vé; Booking và Ticketing lưu cùng giá trị làm `ticket_type_id` |
| `ticketClasses[].name` | `Object` | Có | Tên hạng vé đa ngôn ngữ (`vi`, `en`) |
| `ticketClasses[].price` | `Number` | Có | Giá vé niêm yết |
| `ticketClasses[].totalQuantity` | `Number` | Có | Tổng số vé phát hành |
| `ticketClasses[].seatType` | `String` | Có | `NUMBERED`, `GA` |
| `ticketClasses[].zones` | `Array<String>` | Có | Danh sách mã phân khu áp dụng (`seat_maps.zones[].id`) |
| `ticketClasses[].maxPerOrder` | `Number` | Có | Không do BTC nhập. Bằng `salesPolicy.maxTicketsPerAccount` nếu có, không vượt `totalQuantity`; giới hạn mua duy nhất là hạn mức vé mỗi tài khoản, dùng để kiểm tra số lượng tối thiểu của ưu đãi nhóm |
| `ticketClasses[].saleStartAt` | `Date?` | Không | Bản sao `saleStartAt` của sự kiện; mọi hạng vé mở bán cùng lúc, BTC không cấu hình riêng. Null khi nháp chưa có thời gian bán |
| `ticketClasses[].saleEndAt` | `Date?` | Không | Bản sao `saleEndAt` của sự kiện; mọi hạng vé dừng bán cùng lúc. Null khi nháp chưa có thời gian bán |
| `approval` | `Object?` | Không | Thông tin duyệt lần đầu |
| `approval.submittedAt` | `Date` | Có | Thời điểm gửi duyệt |
| `approval.submittedBy` | `ObjectId` | Có | Người gửi duyệt |
| `approval.reviewedBy` | `ObjectId?` | Không | Admin duyệt |
| `approval.reviewedAt` | `Date?` | Không | Thời điểm duyệt |
| `approval.status` | `String` | Có | `APPROVED`, `REJECTED` |
| `approval.reviewNote` | `String?` | Không | Ghi chú duyệt hoặc lý do từ chối |
| `cancellation` | `Object?` | Không | Thông tin hủy sự kiện, null khi chưa hủy |
| `cancellation.cancelledBy` | `ObjectId` | Có | Người hủy sự kiện |
| `cancellation.cancelledAt` | `Date` | Có | Thời điểm hủy |
| `cancellation.reason` | `String` | Có | Lý do hủy |
| `cancellation.announcementText` | `String` | Có | Nội dung thông báo hủy gửi người mua |
| `createdBy` | `UUID` (BSON Binary subtype 4) | Có | UUID tài khoản Identity tạo sự kiện |
| `createdAt` | `Date` | Có | Thời điểm tạo |
| `updatedAt` | `Date` | Có | Thời điểm cập nhật |

Với `TIERED`, `minHoursBeforeSession` phải duy nhất và không âm; càng gần giờ diễn thì `refundRateBp` không được tăng. Mọi tier phải nằm trong khoảng từ 0 đến `buyerCancellationMaxRefundRateBp`. Thay đổi `refundPolicy` là thay đổi quan trọng và chỉ áp dụng cho order tạo sau khi phiên bản mới được duyệt.

**2.6. Collection event_sessions**

Lưu cấu hình tĩnh của suất diễn và khung giờ soát vé.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `_id` | `String` (UUID, chữ thường) | Có | Khóa chính; Booking và Ticketing lưu cùng giá trị làm `session_id` |
| `eventId` | `UUID` (BSON Binary subtype 4) | Có | UUID sự kiện Catalog |
| `sessionNo` | `Number` | Có | Số thứ tự suất diễn |
| `startsAt` | `Date` | Có | Thời điểm bắt đầu |
| `endsAt` | `Date` | Có | Thời điểm kết thúc |
| `checkinOpensAt` | `Date` | Có | Thời điểm mở soát vé |
| `checkinClosesAt` | `Date` | Có | Thời điểm đóng soát vé |
| `seatMapId` | `ObjectId` | Có | Khóa ngoại |
| `status` | `String` | Có | `SCHEDULED`, `CANCELLED`, `COMPLETED` |
| `cancellation` | `Object?` | Không | Thông tin hủy suất diễn, null khi chưa hủy |

**2.7. Collection event_change_requests**

Lưu yêu cầu sửa đổi thông tin sự kiện cần admin duyệt.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `_id` | `ObjectId` | Có | Khóa chính |
| `eventId` | `UUID` (BSON Binary subtype 4) | Có | UUID sự kiện Catalog |
| `status` | `String` | Có | `PENDING`, `APPROVED`, `REJECTED` |
| `submittedBy` | `ObjectId` | Có | Người gửi yêu cầu |
| `reason` | `String` | Có | Lý do thay đổi |
| `changes` | `Object` | Có | Nội dung thay đổi đề xuất (ví dụ `changes.ticketClasses`) |
| `submittedAt` | `Date` | Có | Thời điểm gửi yêu cầu |
| `reviewedBy` | `ObjectId?` | Không | Admin duyệt |
| `reviewedAt` | `Date?` | Không | Thời điểm duyệt |
| `reviewNote` | `String?` | Không | Ghi chú duyệt |

**2.8. Collection featured_events**

Lưu sự kiện nổi bật do admin ghim lên trang chủ và thứ tự hiển thị. Thêm hoặc gỡ một bản ghi luôn cập nhật `events.isFeatured` trong cùng transaction, vì tìm kiếm công khai và Elasticsearch đọc trường đó.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `_id` | `ObjectId` | Có | Khóa chính |
| `eventId` | `UUID` (BSON Binary subtype 4) | Có | UUID sự kiện Catalog, duy nhất |
| `displayOrder` | `Number` | Có | Thứ tự hiển thị, tăng dần |
| `featuredAt` | `Date` | Có | Thời điểm ghim |
| `featuredBy` | `UUID?` (BSON Binary subtype 4) | Không | UUID tài khoản admin ghim; null với dữ liệu chuyển từ `events.isFeatured` cũ |

Chỉ ghim được sự kiện `PUBLISHED`. Sự kiện đã ghim mà sau đó bị hủy hoặc kết thúc vẫn giữ bản ghi để admin thấy cảnh báo và tự gỡ.

**2.9. Collection platform_config_changes**

Lưu nhật ký append-only lịch sử thay đổi cho nhóm tham số `FINANCE`, `OPERATIONS` và thay đổi tỷ lệ phí (`FEE_RATE`, gồm mặc định và ghi đè theo tổ chức/sự kiện; bản ghi xóa ghi đè vẫn lưu dấu vết với `newValue = null`).

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `_id` | `ObjectId` | Có | Khóa chính |
| `group` | `String` | Có | Nhóm cấu hình: `FINANCE`, `OPERATIONS`, `FEE_RATE` |
| `scope` | `String?` | Không | Phạm vi áp dụng cho `FEE_RATE`: `PLATFORM`, `ORGANIZATION`, `EVENT` |
| `targetId` | `UUID?` | Không | ID tổ chức hoặc sự kiện khi `scope` là `ORGANIZATION`/`EVENT` |
| `key` | `String` | Có | Tên tham số hoặc khóa tỷ lệ phí thay đổi |
| `previousValue` | `Number?` | Không | Giá trị trước khi đổi (`null` khi tạo ghi đè mới) |
| `newValue` | `Number?` | Không | Giá trị sau khi đổi (`null` khi xóa ghi đè) |
| `note` | `String?` | Không | Lý do thay đổi (khi cập nhật ghi đè phí) |
| `actorAccountId` | `UUID?` | Không | UUID tài khoản admin thực hiện |
| `occurredAt` | `Date` | Có | Thời điểm thay đổi |

---

## 3. Trạng thái & State Machine.

**3.1. Sự kiện (events.status)**

Danh sách trạng thái: `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `PUBLISHED`, `COMPLETED`, `CANCELLED`

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> DRAFT: BTC tạo sự kiện

    DRAFT --> PENDING_APPROVAL: BTC gửi duyệt
    PENDING_APPROVAL --> APPROVED: Admin duyệt
    PENDING_APPROVAL --> REJECTED: Admin từ chối

    APPROVED --> PUBLISHED: Mở bán

    PUBLISHED --> COMPLETED: Sự kiện kết thúc
    PUBLISHED --> CANCELLED: Sự kiện bị hủy

    COMPLETED --> [*]
    CANCELLED --> [*]
```
