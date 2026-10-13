# Thiết kế cơ sở dữ liệu Catalog Service

> Tài liệu thiết kế CSDL MongoDB cho Catalog Service. Tập trung vào việc lưu trữ, truy vấn danh mục, thông tin cấu hình sự kiện và sơ đồ ghế tĩnh.

---

## 1. Nguyên lý thiết kế

**1.1. Đa ngôn ngữ (Multilingual)**

Mọi trường dữ liệu hiển thị cho người dùng cuối đều áp dụng pattern Object Map: `{ "vi": "...", "en": "..." }`.

**1.2. Phân định rõ Microservice**

Catalog Service chỉ đóng vai trò "Trưng bày". Quản lý cấu hình Sự kiện, Template Sơ đồ ghế và Danh mục. Tuyệt đối không chứa logic khóa ghế, quản lý tồn kho động (inventory) hay khuyến mãi (vouchers/promotions). Những phần này đã được chuyển sang Booking Service.

---

## 2. Dữ liệu Danh mục (Master Data)

**2.1. Collection categories (Thể loại sự kiện)**

Lưu trữ danh mục các thể loại sự kiện chung của hệ thống (Âm nhạc, Thể thao, Hội thảo...).
```json
{
  "_id": "ObjectId",
  "slug": "am-nhac",
  "name": {
    "vi": "Âm nhạc",
    "en": "Music"
  },
  "displayOrder": 1,
  "isActive": true
}
```

**2.2. Collection platform_configs (Cấu hình vận hành nền tảng)**

Lưu các tham số mặc định do admin nền tảng cấu hình. Các giá trị liên quan đến tiền phải được snapshot vào sự kiện hoặc đơn hàng tại thời điểm phát sinh nghiệp vụ, không truy vấn ngược cấu hình hiện tại để tính lại dữ liệu quá khứ.
```json
{
  "_id": "ObjectId",
  "key": "FINANCE_DEFAULTS",
  "defaultFeeRateBp": 500,
  "refundMaxPercent": 80,
  "settlementAfterDays": 3,
  "payoutDueDays": 15,
  "gatewayFeePercentBp": 200,
  "gatewayFeeFixedAmount": 0,
  "currency": "VND",
  "updatedBy": "ObjectId",
  "updatedAt": "ISODate"
}
```

> Trong phạm vi ĐATN, `gatewayFeePercentBp` và `gatewayFeeFixedAmount` dùng để giả lập phí cổng sandbox theo từng giao dịch. Production nên lấy phí cổng từ provider hoặc module đối soát riêng.

---

## 3. Hệ thống Sơ đồ chỗ ngồi (Seat Maps & Seats)

Hệ thống hỗ trợ linh hoạt cả **Khu vực ghế ngồi có số (`SEATED`)** và **Khu vực vé đứng tự do (`GA`)**:
- **Khu ghế ngồi (`SEATED`):** BTC tạo lưới ô vuông theo hàng/cột (A1, A2...). Danh sách từng chiếc ghế được lưu vào collection `seats` để phục vụ chọn vị trí và khóa ghế (lock).
- **Khu vé đứng tự do (`GA`):** BTC chỉ cần định nghĩa khu vực kèm sức chứa tối đa (`capacity`). Tuyệt đối **không sinh ra bản ghi nào trong collection `seats`**, giúp tối ưu dung lượng và tốc độ truy vấn.

**3.1. Collection seat_maps (Sơ đồ mặt bằng sự kiện)**

Lưu cấu hình tổng thể mặt bằng và danh sách các phân khu (Zones).
```json
{
  "_id": "ObjectId",
  "eventId": "ObjectId",
  "name": "Sơ đồ khán đài & Sân khấu",
  "zones": [
    { 
      "id": "ZONE_VIP", 
      "name": "Khu VIP (Ghế ngồi)", 
      "color": "#FFD700",
      "type": "SEATED"
    },
    { 
      "id": "ZONE_THUONG", 
      "name": "Khu Khán đài A (Ghế ngồi)", 
      "color": "#00E5FF",
      "type": "SEATED"
    },
    { 
      "id": "ZONE_FANZ", 
      "name": "Khu Fanzone (Đứng tự do)", 
      "color": "#FF1744",
      "type": "GA",
      "capacity": 800
    }
  ],
  "isLocked": false,
  "createdAt": "ISODate"
}
```

**3.2. Collection seats (Danh sách ghế chi tiết)**

Lưu tọa độ ma trận và nhãn của từng ô ghế. Chỉ tạo bản ghi cho các phân khu dạng `SEATED`.
```json
{
  "_id": "ObjectId",
  "seatMapId": "ObjectId",
  "zoneId": "ZONE_VIP",
  "row": "A",
  "col": 1,
  "label": "A1"
}
```

---

## 4. Nghiệp vụ Sự kiện (Core Event)

**4.1. Collection events (Thông tin Sự kiện)**

Chứa toàn bộ thông tin nội dung, chính sách, các mốc phí sàn, quy trình duyệt lần đầu, và cấu hình hạng vé (Ticket Classes).

- **Các trạng thái `status`:** `DRAFT` (Đang soạn thảo) ➔ `PENDING_APPROVAL` (Chờ duyệt) ➔ `APPROVED` (Đã duyệt) / `REJECTED` (Từ chối) ➔ `PUBLISHED` (Đang mở bán) ➔ `COMPLETED` (Đã kết thúc) / `CANCELLED` (Bị hủy).

```json
{
  "_id": "ObjectId",
  "orgId": "ObjectId",
  "categoryId": "ObjectId",
  "slug": "hoa-nhac-mua-thu-2026",
  "name": {
    "vi": "Hòa nhạc Mùa Thu 2026",
    "en": "Autumn Concert 2026"
  },
  "venue": {
    "name": {
      "vi": "Nhà thi đấu Nguyễn Du",
      "en": "Nguyen Du Stadium"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh"
      }
    },
    "address": {
      "vi": "116 Nguyễn Du, Q1",
      "en": "116 Nguyen Du, D1"
    },
    "location": {
      "type": "Point",
      "coordinates": [106.692, 10.774] 
    },
    "maxCapacity": 5000
  },
  "description": {
    "vi": "<p>Chi tiết...</p>",
    "en": "<p>Details...</p>"
  },
  "bannerUrl": "https://...",
  
  "saleStartAt": "ISODate",
  "saleEndAt": "ISODate",
  
  "status": "PUBLISHED",
  "isSalePaused": false,
  "pausedBy": null,
  "pausedAt": null,
  
  "isFeatured": false,
  "minPrice": 800000,
  "maxPrice": 2000000,
  
  "feeRateBp": 500,
  "feeSource": "PLATFORM_DEFAULT",
  "feeLockedAt": "ISODate",
  "firstApprovedAt": "ISODate",
  
  "rules": {
    "vi": "1. Không quay phim...",
    "en": "1. No recording..."
  },
  "refundPolicy": {
    "vi": "Chỉ hoàn tiền khi sự kiện bị hủy.",
    "en": "Refunds only applicable if event is cancelled."
  },
  "faqs": [
    {
      "question": { "vi": "Mấy giờ mở cửa?", "en": "When do doors open?" },
      "answer": { "vi": "18h00", "en": "18:00" }
    }
  ],

  "ticketClasses": [
    {
      "id": "ObjectId",
      "name": { "vi": "Vé VIP", "en": "VIP Ticket" },
      "price": 2000000,
      "totalQuantity": 200,
      "seatType": "NUMBERED",
      "zones": ["ZONE_A"],
      "maxPerOrder": 4,
      "saleStartAt": "ISODate",
      "saleEndAt": "ISODate"
    },
    {
      "id": "ObjectId",
      "name": { "vi": "Fanzone", "en": "Fanzone" },
      "price": 800000,
      "totalQuantity": 800,
      "seatType": "GA",
      "zones": ["ZONE_FANZ"],
      "maxPerOrder": 10,
      "saleStartAt": "ISODate",
      "saleEndAt": "ISODate"
    }
  ],

  "approval": {
    "submittedAt": "ISODate",
    "submittedBy": "ObjectId",
    "reviewedBy": "ObjectId",
    "reviewedAt": "ISODate",
    "status": "APPROVED",
    "reviewNote": "Đã duyệt thông tin sự kiện và sơ đồ ghế."
  },
  
  "cancellation": null,
  
  "createdBy": "ObjectId",
  "createdAt": "ISODate",
  "updatedAt": "ISODate"
}
```

> **Lưu ý cấu trúc trường `approval` khi bị từ chối duyệt lần đầu:**
```json
{
  "submittedAt": "ISODate",
  "submittedBy": "ObjectId",
  "reviewedBy": "ObjectId",
  "reviewedAt": "ISODate",
  "status": "REJECTED",
  "reviewNote": "Hình ảnh banner không đúng kích thước chuẩn và thiếu giấy phép biểu diễn."
}
```

> **Lưu ý cấu trúc trường `cancellation` khi sự kiện bị hủy:**
```json
{
  "cancelledBy": "ObjectId",
  "cancelledAt": "ISODate",
  "reason": "Thời tiết bất khả kháng do bão",
  "announcementText": "Ban tổ chức rất tiếc phải thông báo sự kiện bị hủy..."
}
```

**4.2. Collection event_sessions (Suất diễn)**

Chỉ lưu thông tin cấu hình suất diễn tĩnh và khung giờ soát vé. Việc quản lý số lượng tồn kho (đã bán, khóa ghế) do Booking Service đảm nhận.
```json
{
  "_id": "ObjectId",
  "eventId": "ObjectId",
  "sessionNo": 1,
  "startsAt": "ISODate",
  "endsAt": "ISODate",
  "checkinOpensAt": "ISODate",
  "checkinClosesAt": "ISODate",
  "seatMapId": "ObjectId",
  "status": "SCHEDULED",
  "cancellation": null
}
```

> **Quy tắc chốt phí nền tảng:** Khi sự kiện được duyệt lần đầu, hệ thống xác định phí theo thứ tự `EVENT_OVERRIDE` -> `ORGANIZATION_OVERRIDE` -> `PLATFORM_DEFAULT`, sau đó snapshot vào `feeRateBp`, `feeSource` và `feeLockedAt`. Admin sửa phí mặc định hoặc phí riêng của BTC chỉ ảnh hưởng các sự kiện được duyệt sau thời điểm sửa.

> **Quy tắc sửa giá vé:** BTC có thể gửi yêu cầu đổi giá vé qua `event_change_requests`. Giá mới chỉ áp dụng cho đơn hàng phát sinh sau khi thay đổi được duyệt; các vé đã bán giữ nguyên giá snapshot trong Booking Service.

---

## 5. Các nghiệp vụ Phụ trợ

**5.1. Collection event_change_requests (Kiểm duyệt)**

Lưu trữ yêu cầu sửa đổi thông tin sự kiện cần qua Admin duyệt (giá vé, đổi giờ, thêm hạng vé,...).
```json
{
  "_id": "ObjectId",
  "eventId": "ObjectId",
  "status": "PENDING",
  "submittedBy": "ObjectId",
  "reason": "Điều chỉnh số lượng vé và cập nhật chính sách",
  "changes": {
    "ticketClasses": []
  },
  "submittedAt": "ISODate",
  "reviewedBy": "ObjectId",
  "reviewedAt": "ISODate",
  "reviewNote": "Đã kiểm tra thay đổi giá."
}
```

> Trạng thái của yêu cầu thay đổi gồm `PENDING`, `APPROVED`, `REJECTED`.

