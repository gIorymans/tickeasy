# Architecture Decision Records (ADR)

> Chỉ cập nhật khi quyết định kỹ thuật quan trọng (chọn công nghệ, thay đổi kiến trúc, ..) được ghi lại dưới dạng ADR. Xem [template](template.md).

---

## Danh sách ADR

| # | Quyết định | Trạng thái | Ngày |
|---|-----------|-----------|------|
| 0001 | [Dùng SigNoz thay ELK và Prometheus/Grafana](0001-signoz-observability.md) | Accepted | 2026-10-07 |
| 0002 | [Cache Redis và khóa theo key cho API đọc sự kiện](0002-public-event-redis-cache.md) | Accepted | 2026-10-31 |
| 0003 | [Đồng bộ chỉ mục tìm kiếm sự kiện bằng MongoDB Change Stream](0003-catalog-search-sync-cdc.md) | Superseded | 2026-11-01 |
| 0004 | [Hạ tầng production và quy trình triển khai liên tục](0004-production-deployment.md) | Accepted | 2026-11-24 |
| 0005 | [Dựng lại tồn kho vé của Booking khi Redis mất dữ liệu](0005-booking-inventory-rebuild.md) | Proposed | 2026-11-28 |
| 0006 | [Không để Booking ghi ngược bản sao đọc khi đặt vé](0006-booking-jsonb-dirty-write.md) | Accepted | 2026-12-01 |
| 0007 | [Đồng bộ chỉ mục tìm kiếm sự kiện theo mô hình Hybrid](0007-catalog-search-hybrid-sync.md) | Accepted | 2026-12-06 |

---

## Cách tạo ADR mới

1. Copy [template.md](template.md)
2. Đặt tên: `NNNN-short-title.md` (ví dụ `0001-choose-nestjs.md`)
3. Điền nội dung theo template
4. Cập nhật bảng "Danh sách ADR" ở trên
