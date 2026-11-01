# Báo cáo load test Catalog — Sprint 1

**Ngày đo: 01/11/2026, khoảng 00:21–00:56 giờ Việt Nam. Đã hoàn tất chiến dịch trên dev.**

**Kết luận: chưa chứng minh đạt NFR01 ở 1.000 RPS/API.** Các mức khảo sát thấp hơn đã vượt ngưỡng dừng; không chạy tiếp 1.000 RPS và không ngoại suy số liệu. Baseline 5 phút ở 10 RPS/API không lỗi HTTP/drop; chỉ suggestions giữ p95 <200 ms trong lượt baseline này. Đây là kết quả của cấu hình local + EC2 dev, không phải năng lực production.

## Mục tiêu và môi trường

Mục tiêu [NFR01](../../01-requirement/software-requirement.md): **p95 < 200 ms ở 1.000 RPS cho từng API**, chạy tuần tự qua Gateway: `GET /api/v1/events`, `/api/v1/events/suggestions`, `/api/v1/events/{slug}`. Kịch bản: [s1-catalog-load-case.md](../scripts/s1-catalog-load-case.md).

- Generator: k6 v2.3.0 Windows amd64, cùng máy với Gateway/Catalog/Identity. CIM trên máy thực thi báo Intel Core i7-10610U @1,80 GHz, 4 nhân/8 luồng, RAM vật lý 16.831.668.224 byte (khoảng 15,68 GiB); Java 21.0.12+8-LTS.
- Hạ tầng MongoDB/Redis/Elasticsearch/SigNoz trên EC2 dev, 2 vCPU, khoảng 8 GB RAM, qua Tailscale. Không dùng staging/production hoặc mock.
- Bộ seed cố định ngày 2026-11-01: 1.000 event, 2.000 session, 900 event public/upcoming, 64 tổ hợp list, 44 query suggestions, 900 slug detail. Phân bố `uniform`; không flush cache. Warmup chạy riêng.
- Branch `feat/forming-catalog`, HEAD `58f9f339bfca7466420ac81a8f3e810654c92aaa`, working tree có thay đổi chưa commit. Kết quả phản ánh JAR thực chạy và nguồn script được sao chép kèm artifact, không chỉ HEAD.
- SHA256 JAR Catalog: `69C729040106F30B4767ABFC1F58C5CF3F69891B41DBED78E6981A0FB28FEDE5`.
- SHA256 manifest: `F043E9143A88E2F7ACB150CFC1646CF52110CDF53863FF8A35D1EE09199EC935`.
- Giữ nguyên cấu hình/logging dev trong cả chiến dịch. Không sửa ứng dụng, pool, TTL hoặc sampling giữa các lượt đo.
- Đồng hồ EC2 chậm hơn local khoảng 80 giây tại kiểm tra đầu; resource sample dùng timestamp local của monitor kèm thời gian EC2 gốc. Không so sánh timestamp EC2 trực tiếp với local mà bỏ qua chênh lệch.

Trước đo, cả ba service UP, tổng public fixture đúng 900. EC2 available khoảng 3.688 MiB, ClickHouse khoảng 9,84% CPU. Chỉ số này là snapshot trước đo.

## Quy trình thực hiện

Kế hoạch: smoke 10 RPS ×30 giây/API, rồi khảo sát 100 →250 →500 →750 →1.000 RPS. Mỗi mức khảo sát giữ 60 giây sau warmup riêng 30 giây, nghỉ ít nhất 10 giây giữa các mức. Các mức cao chỉ được chạy nếu mức trước còn kiểm soát được. Thực tế dừng ở list 250 RPS, suggestions 100 RPS và warmup detail 100 RPS; sau đó đo 25 RPS ×60 giây và baseline 10 RPS ×300 giây cho từng API. Không thực hiện kế hoạch ba lần xác nhận 1.000 RPS do môi trường không đáp ứng điều kiện tăng tải.

Ngưỡng dừng tăng tải được đặt trước khảo sát: HTTP error >1%, response correctness <100%, p95 >2.000 ms, dropped arrivals >1%, RAM local available <1 GiB hoặc giám sát không đầy đủ. **Đây là ngưỡng bảo vệ môi trường**, không thay ngưỡng đạt p95 <200 ms / HTTP error <0,1% / dropped=0. Vượt ngưỡng bảo vệ thì không tiếp tục đẩy API đó lên mức cao hơn; ghi rõ phần mục tiêu chưa kiểm chứng thay vì ngoại suy.

## Kết quả smoke

Run `20261031T172157Z-fe09cd` (UTC; ngày 01/11 giờ Việt Nam), tổng **902 request**, 100% đúng nội dung, 0 HTTP error, 0 dropped iteration, giám sát đầy đủ cho cả ba API. Chế độ Smoke không áp ngưỡng latency.

| API | Tổng request | p95 (ms) | Kết quả chức năng |
|---|---:|---:|---|
| events | 300 | 252,40 | Đạt |
| suggestions | 301 | 94,17 | Đạt |
| detail | 301 | 394,13 | Đạt |

Các request thứ 301 là sai số lịch tại biên kết thúc đã mô tả trong kịch bản. Không dùng các percentile smoke làm kết luận NFR01.

## Khảo sát và đo xác nhận

Đã chạm ngưỡng dừng tăng tải và chuyển sang khảo sát mức thấp hơn; không tiếp tục đẩy lên 1.000 RPS khi lượt trước không kiểm soát được.

Lượt đầu list 100 RPS dừng ở warmup vì chỉ phát 2.904/3.000 request, dropped=96; không lỗi HTTP, p95 warmup khoảng 842 ms. Khi đó preallocate 50 VU và k6 cấp thêm VU trong khi chạy; CPU/RAM còn dư. Lượt này không có measurement và được giữ riêng. Chạy lại với preallocate=max VU=200 đã phát đủ 6.001 request trong 60 giây, không drop, phù hợp giả thuyết preallocation thấp ban đầu. Cache cũng đã được làm nóng thêm giữa hai lượt, nên không coi đây là thí nghiệm chỉ thay đúng một biến; không dùng lượt warmup thiếu tải để kết luận trần năng lực server.

Các lượt khảo sát sau cố định preallocate=max VU=max(200,2×RPS), giữ nguyên SUT. VU là giới hạn generator, không phải số người dùng được chứng minh. RPS thực đạt khi có drop không được gọi là trần năng lực server.

| API | RPS đặt | Request bắt đầu / giây theo cửa sổ phát tải | p95 (ms) | HTTP lỗi | Dropped | Kết quả |
|---|---:|---:|---:|---:|---:|---|
| events | 100 | 100,02 | 521,06 | 0% | 0 | Đủ tải; vi phạm ngưỡng latency |
| events | 250 | 117,00 | 7.615,98 | 0% | 7.981 | Không đủ tải; dừng tăng |
| suggestions | 100 | 44,42 | 10.000,73 | 18,27% | 3.336 | Timeout/drop; dừng tăng |

Detail ở bước warmup 100 RPS chỉ phát 1.164 request/30 giây, dropped=1.837, lỗi HTTP 14,09%, p95 khoảng 10.000,63 ms; **không khởi chạy measurement**. Không đưa percentile warmup này vào bảng measurement. Đã chuyển sang mức 25 RPS để tìm baseline có thể duy trì, sau đó mới chọn lượt xác nhận dài hơn.

Mức 25 RPS ×60 giây/API (`20261031T173354Z-e4d83f`) phát đủ 1.500 request/API, 100% đúng nội dung, 0 lỗi HTTP/drop, giám sát đầy đủ. p95 lần lượt **447,34 / 1.438,51 / 1.539,41 ms** cho list/suggestions/detail. Đã chọn tiếp baseline **10 RPS ×300 giây/API, warmup riêng 60 giây**, giữ 200 VU cấp sẵn, uniform, có raw gzip để quan sát theo thời gian. Đây là điều chỉnh kế hoạch theo môi trường: không thực hiện ba lần xác nhận 1.000 RPS khi các lượt thấp hơn đã vượt ngưỡng dừng.

Trong các lượt bão hòa có scrape timeout, vì vậy cờ giám sát không đầy đủ được giữ nguyên trong kết quả. Không thay bằng metric từ thời điểm khác để lấp chỗ thiếu.

`HTTP lỗi` trong bảng là `http_req_failed` của k6, gồm cả client timeout/status=0; không đồng nghĩa mọi request lỗi đều nhận HTTP 5xx từ server. RPS theo cửa sổ phát tải khác RPS k6 tính trên cả thời gian chờ request cuối hoàn tất; CSV giữ cả hai mẫu số.

## Baseline 5 phút ở 10 RPS/API

Run `20261031T173736Z-19a59e`, mỗi API warmup riêng 60 giây, giữ tải 300 giây. **9.001/9.001 response đúng**, 0 request lỗi và 0 dropped iteration. Cả ba monitor có đủ 30 mẫu trong cửa sổ measurement và kết thúc không báo lỗi. Không trộn warmup vào percentile.

| API | Request | RPS phát thực tế | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Độ trễ ở 10 RPS |
|---|---:|---:|---:|---:|---:|---:|---|
| events | 3.001 | 10,003 | 64,88 | 291,92 | 1.007,77 | 2.887,66 | p95 >200 ms |
| suggestions | 3.000 | 10,000 | 67,59 | 114,32 | 373,30 | 1.283,11 | p95 <200 ms |
| detail | 3.000 | 10,000 | 64,47 | 344,81 | 400,60 | 567,84 | p95 >200 ms |

Mỗi API chỉ có **một lượt giữ 5 phút**, chưa phải ba lần lặp hoặc soak dài hạn. Suggestions đạt ngưỡng độ trễ ở 10 RPS không đồng nghĩa đạt NFR01 1.000 RPS. Percentile của từng lượt/cửa sổ được giữ riêng, không lấy trung bình p95.

Các khoảng giờ Việt Nam: list 00:38:38–00:43:39; suggestions 00:44:40–00:49:41; detail 00:50:42–00:55:43. Thời gian bao ngoài có khởi tạo/drain; tải phát danh định vẫn 300 giây.

### Tài nguyên và cache trong baseline

CPU trong bảng là tỷ lệ đã chuẩn hóa theo toàn máy local; heap tính bằng MiB. Đây là **cực đại đã lấy mẫu**, không phải peak liên tục.

| Lượt | CPU host max | CPU k6 max | CPU Catalog max | Heap Catalog max | Heap Gateway max | RAM host available min |
|---|---:|---:|---:|---:|---:|---:|
| list | 14,98% | 0,48% | 0,88% | 239,61 | 104,19 | 8.429 MiB |
| suggestions | 20,48% | 0,54% | 1,59% | 245,26 | 102,19 | 8.467 MiB |
| detail | 17,71% | 0,32% | 1,83% | 225,81 | 101,96 | 8.445 MiB |

Trong các lượt khảo sát 60 giây, CPU host max lấy mẫu khoảng 14–37%, k6 dưới 3% toàn máy; chưa thấy bão hòa CPU/RAM toàn máy phát tải. Điều này không loại trừ nghẽn một thread, pool hoặc đường I/O. Chưa thu được metric connection pool hoặc distributed span chi tiết, nên không gán nguyên nhân duy nhất cho một thành phần.

Counter cache tăng giữa mẫu đầu/cuối trong cửa sổ đo:

| Cache / lượt | Hit | Miss | Error | Bypass | Load |
|---|---:|---:|---:|---:|---:|
| event_list / list | 2.020 | 996 | 15 | 832 | 921 |
| event_detail / detail | 2.528 | 734 | 1 | 101 | 418 |

Đây là **số thao tác cache**, có kiểm tra lại sau lock; không cộng các cột thành tổng HTTP request hoặc coi đó là tỷ lệ hit theo request. Delta cũng không bao phủ các khoảng nhỏ trước mẫu đầu/sau mẫu cuối. Cache miss/bypass vẫn trả dữ liệu đúng từ nguồn nhưng kéo dài tail latency; log timeout được giữ riêng với lỗi serializer đã sửa. Tổng GC pause Catalog tăng trong khoảng lấy mẫu chỉ khoảng 0,032 / 0,051 / 0,068 giây theo ba lượt; chưa thấy heap/GC là áp lực chính ở baseline.

EC2 có spike CPU nền: Kafka đến khoảng 166% và MongoDB khoảng 95% trong mẫu baseline (Docker CPU tính theo số core; host có 2 vCPU). ClickHouse max lấy mẫu khoảng 33%, không còn vòng lặp thiếu bộ nhớ trước đây. Không coi môi trường dev dùng chung là máy đo cô lập.

### Diễn biến theo thời gian

Raw gzip cho phép tính cửa sổ 30 giây. Ở lượt list, cửa sổ khoảng giây 60–90 có p95 **2.054,20 ms** trong khi p95 toàn lượt là 291,92 ms. Detail tăng tail latency về sau lượt; cache load/miss được ghi đồng thời, nhưng chưa đủ trace để quy mọi spike cho TTL. Đây là lý do giữ đủ thời lượng và công bố cả time series, không chỉ chụp một con số tổng. Cửa sổ cuối có thể ngắn/ít mẫu; CSV ghi số request và độ dài quan sát thực tế.

## Phát hiện và giới hạn suy luận

- Log Catalog xác nhận Redis `QueryTimeoutException`, nguyên nhân `RedisCommandTimeoutException: Command timed out after 300 millisecond(s)`, kích hoạt bypass cache 5 giây. Không đồng nhất lỗi timeout này với lỗi serializer đã sửa trước chiến dịch.
- Ở một snapshot backend, Redis GET trung bình khoảng 14,38 microsecond, 0 failed/rejected calls, blocked_clients=0; Elasticsearch search queue=0/rejected=0. Đây là thống kê tích lũy/snapshot, không đủ loại trừ mọi đợt nghẽn server.
- Snapshot trạng thái Tailscale trong chiến dịch: peer online/active, `CurAddr` trống, relay=`sin`. Theo [tài liệu Tailscale](https://tailscale.com/docs/reference/connection-types), DERP thường có độ trễ/throughput kém hơn kết nối direct. Kết hợp timeout Redis và CPU local chưa đầy là cơ sở **nghi ngờ giới hạn đường truyền/đường gọi từ local tới EC2**, chưa phải phép đo đối chứng chứng minh mạng là nguyên nhân duy nhất. Không đổi route hoặc firewall giữa chiến dịch.
- Hạ tầng dùng chung còn có các spike CPU nền; số liệu được giữ trong resource artifact, không quy mọi biến động cho Catalog.

## Kết luận và việc tiếp theo

1. Đã thực hiện smoke, khảo sát tăng tải, dừng theo điều kiện, đo baseline đủ 5 phút/API và thu bằng chứng. **Chưa có lượt 1.000 RPS/API phát đủ tải, nên không đánh dấu NFR01 đạt hoặc dùng số RPS cấu hình làm thành tích.** Những lượt 250/100 RPS bị drop là các lượt không phát đủ tải, không phải phép đo hợp lệ ở RPS mục tiêu và cũng không chứng minh hard capacity 117/44 RPS của server.
2. Trước phép đo chuẩn tiếp theo, ưu tiên đồng bộ đồng hồ, kiểm tra đường direct/relay, đặt generator riêng gần Gateway và ứng dụng gần Redis/MongoDB/Elasticsearch. Đây là thí nghiệm đối chứng cần thực hiện trên môi trường mới; không tuyên bố nó chắc chắn giúp đạt 1.000 RPS.
3. Sau khi tách ảnh hưởng môi trường, kiểm tra thêm pool/client I/O, trace dependency, logging/sampling và cache timeout/bypass. Không tăng timeout/TTL hoặc tài nguyên giữa các lượt rồi so sánh như cùng cấu hình; mỗi thay đổi phải có baseline trước/sau.
4. Giữ nguyên script/manifest contract để chạy lại trên staging: khảo sát lại, giữ 1.000 RPS từng API 5–10 phút và lặp độc lập ba lần khi môi trường đáp ứng. Uniform, bộ seed tổng hợp và query mix hiện tại là giả định thực nghiệm, không phải traffic người dùng thực tế; không gồm tải ảnh hoặc browser rendering.

Sau đo: Gateway/Identity/Catalog đều `UP`, fixture public vẫn 900, hash JAR không đổi. EC2 available khoảng 3.602 MiB; ClickHouse healthy, CPU snapshot khoảng 6,51%, **0 `MEMORY_LIMIT_EXCEEDED` trong 30 phút cuối**. Đã truy vấn SigNoz xác nhận mỗi hậu tố run `-list/-suggestions/-detail` có metric của cả Gateway và Catalog, cùng datapoint thực trong `samples_v4`; không chỉ kiểm tra receiver HTTP 200. Các tiến trình k6/monitor đã kết thúc; giữ seed cho lần đo tiếp theo, chưa cleanup.

## Bằng chứng

- Smoke: `.tools/catalog-load/results/20261031T172157Z-fe09cd/`.
- Chiến dịch: `.tools/catalog-load/campaign/` gồm baseline, log thực thi, kế hoạch khảo sát, các thư mục kết quả và metric giám sát.
- Mỗi lượt lưu manifest/source script, metadata, k6 summary/HTML, timestamp và metric local/EC2, các lần gửi OTLP hoặc lỗi monitor.
- CSV được version control cùng báo cáo: [kết quả từng lượt](s1-catalog-load-results.csv), [tài nguyên lấy mẫu](s1-catalog-load-resources.csv), [cửa sổ 30 giây](s1-catalog-load-windows.csv).
- Các raw artifact trong `.tools/` không được version control; gói bằng chứng và SHA256 được ghi bên dưới. Script tổng hợp có thể chạy lại trên artifact để kiểm tra CSV.

| Run ID (UTC) | Vai trò |
|---|---|
| `20261031T172157Z-fe09cd` | Smoke 10 RPS, 30 giây/API |
| `20261031T172406Z-7b0e31` | Warmup list 100 RPS thiếu tải, preallocate 50 VU |
| `20261031T172608Z-e769c2` | List 100 RPS, 60 giây, VU cấp sẵn 200 |
| `20261031T172755Z-637e19` | List 250 RPS, không phát đủ tải |
| `20261031T172938Z-282cee` | Suggestions 100 RPS, timeout/drop |
| `20261031T173140Z-2c3a6f` | Warmup detail 100 RPS thất bại; không có measurement |
| `20261031T173354Z-e4d83f` | Ba API ở 25 RPS, 60 giây/API |
| `20261031T173736Z-19a59e` | Ba API ở 10 RPS, 300 giây/API + warmup riêng 60 giây |

Các run ID chứa ngày UTC 31/10 nhưng tất cả phép đo ở đây thuộc ngày 01/11 theo giờ Việt Nam. File postcheck, network-route, backend diagnostic, kế hoạch thực thi và manifest file/hash nằm trong gói bằng chứng.

Gói bằng chứng: [s1-catalog-load-evidence-2026-11-01.zip](../../../.tools/catalog-load/s1-catalog-load-evidence-2026-11-01.zip), 4.843.915 byte (khoảng 4,62 MiB), 611 file bằng chứng + index/README. `evidence-index.json` trong ZIP lưu SHA256 của từng file; không đóng gói `.env` hoặc credential. SHA256 ZIP:

```text
9ce5292aa4129ebc85734a95d26b9056e6bfeecc0032e6572a3249d5ace5c99b
```

ZIP nằm trong `.tools/` nên không đi theo Git; cần lưu ZIP cùng bản báo cáo khi nộp hoặc chia sẻ. Các CSV cạnh báo cáo được version control và giữ số gốc chưa làm tròn, tổng 9 lượt measurement; bảng Markdown chỉ làm tròn để đọc.
