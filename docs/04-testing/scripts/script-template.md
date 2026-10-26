# Kịch bản kiểm thử: <Tên ca test>

> Mô tả ngắn điều cần kiểm chứng. Copy thành `<name-test-case>-case.md`, điền nội dung và bỏ dòng không áp dụng. Chỉ viết ca test thuộc checklist sprint.

---

## 1. Phạm vi và mục đích

- **Sprint / loại test:** Sprint <n> — Unit / Integration / End to end / Load.
- **Checklist:** [Sprint <n>, nhóm <tên>](../../09-apis/sprints.md) — <chép nguyên văn mục kiểm thử>.
- **Ý nghĩa:** <Kiểm chứng điều gì, giúp phát hiện lỗi gì?>
- **Căn cứ:** <Link business rule hoặc NFR quy định kết quả mong đợi>.

---

## 2. Chuẩn bị

- **Môi trường:** <Module/service, công cụ; phụ thuộc nào chạy thật hoặc được mock>.
- **Điều kiện và dữ liệu:** <Trạng thái ban đầu, tài khoản và dữ liệu đầu vào cần có; không ghi secret thật>.
- **Chỉ dành cho load test:** <Endpoint/luồng, RPS hoặc VU, ramp-up, thời lượng và ngưỡng theo sprint/NFR>.

---

## 3. Thực hiện và kỳ vọng

| Bước | Thực hiện | Kết quả mong đợi |
|---|---|---|
| 1 | <Thao tác hoặc lời gọi với dữ liệu cụ thể> | <Kết quả quan sát được> |
| 2 | <Bước tiếp theo nếu cần> | <Kết quả quan sát được> |

- **Đạt khi:** <Điều kiện cụ thể phải thỏa mãn; không đạt nếu vi phạm>.
- **Dọn dữ liệu (nếu cần):** <Cách đưa dữ liệu kiểm thử về trạng thái ban đầu>.

Chỉ mô tả kịch bản tại đây; ghi kết quả chạy và số liệu vào [báo cáo tương ứng](../reports/<name-test-case>-case.md).
