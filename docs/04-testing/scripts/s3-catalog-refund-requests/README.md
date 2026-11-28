# Kịch bản kiểm thử: API yêu cầu hoàn tiền từ ban tổ chức

> Script và fixture của lần chạy này không được commit; bộ thay thế, bao gồm cả 8 API dưới đây, nằm ở [scripts/s3-catalog](../s3-catalog/README.md).
>
> Kiểm chứng thủ công có tự động hóa cho 8 API hoàn tiền của Catalog qua API Gateway, kèm đối chiếu MongoDB và PostgreSQL. Báo cáo kết quả: [s3-catalog-refund-requests.md](../../reports/s3-catalog-refund-requests.md).

---

## 1. Phạm vi và mục đích

- **Sprint / loại test:** Sprint 3, kiểm tra API thủ công có tự động hóa (không phải integration test JUnit).
- **Checklist:** [Sprint 3, Catalog](../../../09-apis/sprints.md): 8 API `refund-impact`, `refund-requests`, `admin/refund-requests`.
- **Căn cứ:** [organizer-refund-request-flow.md](../../../03-architecture/organizer-refund-request-flow.md), [pricing-fee-business.md mục 6](../../../02-business/pricing-fee-business.md).

---

## 2. Chuẩn bị

- **Môi trường:** Docker hạ tầng local (`.env` trỏ `localhost`), chạy thật Identity, Catalog, Booking, Analytics, API Gateway (`.\run.ps1 api-gateway identity catalog booking analytics -Install`).
- **Dữ liệu:** seed Identity (`docs/09-apis/requests/identity/README.md`), migration Catalog V011. Fixture dùng ID `00000000-0000-4000-8000-00000000f5xx` (Catalog), `...f6xx`/`...f7xx`/`...f9xx` (Booking), `...faxx`/`...fbxx` (Analytics), không đụng dữ liệu khác.
- **Lưu ý:** script tự thêm `FINANCE_DEFAULTS` có `financeConfigVersion = zztest-v1` sau ca I01; cleanup xóa lại bản ghi này. Không chạy trên máy dùng chung.

---

## 3. Cách chạy

Từ thư mục gốc, Git Bash, sau khi các service đã khởi động:

```bash
set -a; . ./.env; set +a
M="docker exec -i tickeasy-infra-mongodb-1 mongosh --quiet -u $MONGO_USER -p $MONGO_PASSWORD --authenticationDatabase admin catalog"
PG="docker exec -i -e PGPASSWORD=$POSTGRES_PASSWORD tickeasy-infra-postgres-1 psql -U $POSTGRES_USER -d"
D=docs/04-testing/scripts/s3-catalog-refund-requests
$M < $D/fixture-catalog.js; $PG booking < $D/fixture-booking.sql; $PG analytics < $D/fixture-analytics.sql
python -I -X utf8 $D/run-api-tests.py $D/results.json
$M < $D/cleanup-catalog.js; $PG booking < $D/cleanup-booking.sql; $PG analytics < $D/cleanup-analytics.sql
echo 'db.platform_configs.deleteMany({financeConfigVersion:"zztest-v1"})' | $M
```

Chạy lại phải dọn dữ liệu trước vì các ca phụ thuộc thứ tự (I01 cần chưa có `FINANCE_DEFAULTS`, các ca tạo yêu cầu cần suất chưa bị khóa).
