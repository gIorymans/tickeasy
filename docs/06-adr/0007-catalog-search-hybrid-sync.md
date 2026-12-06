# ADR-0007: Đồng bộ chỉ mục tìm kiếm sự kiện theo mô hình Hybrid

> Ghi lại quyết định chuyển đổi đồng bộ MongoDB sang Elasticsearch trong Catalog Service sang mô hình Hybrid (kích hoạt tức thì sau commit kết hợp đối soát định kỳ).

- **Trạng thái**: Accepted
- **Ngày**: 2026-12-06
- **Thay thế**: [ADR-0003](0003-catalog-search-sync-cdc.md)
- **Người quyết định**: Team Tickeasy

---

## 1. Bối cảnh

MongoDB là nguồn sự thật của Catalog Service. Elasticsearch lưu bản chiếu `EventSearchDocument` (index `catalog-events-v2`) cho các sự kiện `APPROVED` và `PUBLISHED`, phục vụ API tìm kiếm công khai `GET /api/v1/events`.

Trước đây, `EventSearchSynchronizer` chỉ chạy polling toàn bộ mỗi 30 giây (`tickeasy.catalog.search.sync-delay: 30s`), dẫn đến độ trễ tối đa 30 giây sau khi duyệt, sửa, ghim nổi bật, tạm dừng bán hoặc hủy sự kiện, đồng thời phải quét lại toàn bộ tập sự kiện mỗi 30 giây dù không có thay đổi. [ADR-0003](0003-catalog-search-sync-cdc.md) từng đề xuất MongoDB Change Stream kèm cơ chế leader lease và resume token, nhưng chi phí triển khai và vận hành phức tạp hơn nhu cầu hiện tại của dự án.

---

## 2. Quyết định

Áp dụng mô hình **Hybrid** chạy nội bộ trong `catalog-service`, kết hợp đồng bộ đơn lẻ tức thì theo `eventId` sau khi commit MongoDB và giữ job polling định kỳ làm lưới đối soát an toàn.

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
    API("Catalog Mutation Services<br/>Ghi dữ liệu sự kiện")
    Publisher("ApplicationEventPublisher<br/>Phát EventSearchSyncRequestedEvent")
    Listener("EventSearchSyncListener<br/>AFTER_COMMIT + Async Executor")
    Sync("EventSearchSynchronizer<br/>synchronizeEvent và synchronize")
    Mongo[("MongoDB<br/>events, event_sessions, categories")]
    ES[("Elasticsearch<br/>catalog-events-v2")]

    API -->|1. Ghi thay đổi| Mongo
    API -->|2. Phát sự kiện nội bộ| Publisher
    Publisher -->|3. Sau khi commit| Listener
    Listener -->|4. Gọi đồng bộ đơn lẻ| Sync
    Sync -->|5. Đọc trạng thái mới nhất| Mongo
    Sync -->|6. Upsert hoặc xóa 1 doc| ES
    Sync -.->|Reconcile mỗi 5 phút| ES

    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;

    class API,Publisher,Listener,Sync service;
    class Mongo,ES data;
```

**2.1. Đồng bộ đơn lẻ tức thì (Event-driven tại chỗ)**

- Tách hàm `EventSearchSynchronizer.synchronizeEvent(UUID eventId)` để đọc `Event` (cùng `EventSession` chưa hủy/xóa và `Category`) từ MongoDB. Nếu sự kiện không tồn tại, đã `deletedAt != null`, hoặc `status` không thuộc `APPROVED`/`PUBLISHED` thì xóa document `eventId` khỏi Elasticsearch; ngược lại map sang `EventSearchDocument` và upsert đúng 1 document.
- Mọi lỗi Elasticsearch trong nhánh tức thì đều được bắt và log ở mức `WARN` (fail-safe), không làm fail hay rollback giao dịch ghi MongoDB.
- Phát `EventSearchSyncRequestedEvent` tại tất cả các điểm thay đổi dữ liệu tìm kiếm công khai (`GuardedEventWriter`, `AdminEventSubmissionServiceImpl`, `EventChangeRequestServiceImpl`, `SalesPauseAndModerationServiceImpl`, `RefundRequestServiceImpl`, `FeaturedEventServiceImpl`, `AdminCategoryServiceImpl`, `EventSaleOpeningScheduler`).
- `EventSearchSyncListener` xử lý với `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)` và `@Async("catalogSearchSyncExecutor")` trên thread pool giới hạn (`core=2, max=4, queue=500`).

**2.2. Đối soát định kỳ (Reconciliation Job)**

- Giữ nguyên `EventSearchSynchronizer.synchronize()` nhưng giãn chu kỳ mặc định `tickeasy.catalog.search.sync-delay` từ `30s` lên `5m` (cấu hình được qua `CATALOG_SEARCH_SYNC_DELAY`).
- Job tiếp tục quét theo batch (`batchSize = 200`) và chạy `removeObsoleteEntries()` để tự động bù lại nếu Elasticsearch tạm thời gián đoạn hoặc service restart giữa lúc chạy async.

---

## 3. Phương án đã cân nhắc

**3.1. Giữ nguyên polling toàn bộ mỗi 30 giây**

- Đơn giản nhưng độ trễ cập nhật tìm kiếm cao (tối đa 30 giây) và quét dư thừa liên tục.

**3.2. MongoDB Change Stream + leader lease (ADR-0003)**

- Bắt được mọi thay đổi trực tiếp ở tầng DB nhưng phải tự vận hành leader election, lease, resume token và bảng retry riêng, quá nặng so với quy mô hiện tại.

**3.3. Hybrid: Event-driven nội bộ + Reconciliation 5 phút (đã chọn)**

- Độ trễ đồng bộ xuống mức 1–2 giây, giảm tải quét toàn bộ từ 30 giây lên 5 phút, tận dụng hoàn toàn hạ tầng Spring hiện có và không phát sinh Kafka topic hay thành phần vận hành mới.

---

## 4. Hệ quả

- Độ trễ phản ánh thay đổi từ MongoDB sang Elasticsearch đạt mức 1–2 giây mà không ảnh hưởng luồng ghi chính khi Elasticsearch gặp sự cố.
- Thao tác ghi trực tiếp vào MongoDB bằng script ngoài ứng dụng (không đi qua service Java) sẽ được đồng bộ ở chu kỳ reconcile tối đa sau 5 phút.
- Nếu quy mô dữ liệu tăng lớn và cần đồng bộ ngoài vòng đời JVM (ví dụ đa instance cần đảm bảo at-least-once khi pod tắt đột ngột), có thể nâng cấp lên CDC hoặc Outbox bằng một ADR mới.
