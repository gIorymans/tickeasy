# Bài học khi triển khai production lên GCP

> Ghi ngắn các lỗi đã gặp khi dựng và triển khai production theo [kế hoạch](gcp-production-plan.md), kèm nguyên nhân và cách tránh. Thêm mục mới ở cuối mỗi nhóm.

---

## Ứng dụng

| Lỗi | Nguyên nhân | Cách tránh |
|---|---|---|
| Bước "Tài khoản nhận tiền" của form đăng ký BTC báo không tải được ngân hàng (404) | `GET /api/v1/banks` chưa từng được viết. Gateway đã có route, web dev dùng dữ liệu mock nên không ai thấy | Trước khi lên production, chạy web với `NEXT_PUBLIC_API_MOCK=false` và `NEXT_PUBLIC_IDENTITY_MOCK=false` qua hết các luồng chính; đối chiếu `docs/09-apis/sprints.md` |
| Mọi API cần đăng nhập gọi thẳng từ trình duyệt trả 401 `Missing Authorization header` | Cookie phiên chỉ thuộc `tickeasy.io.vn`, còn trình duyệt gọi `api.tickeasy.io.vn`. Dev không lộ vì đi qua `/api/dev-gateway` | Web và API khác host thì đặt `SESSION_COOKIE_DOMAIN`. Thử đăng nhập thật trên production ngay sau lần deploy đầu |
| Duyệt sự kiện, xem trước phí lỗi vì thiếu biểu phí | Bản ghi `FINANCE_DEFAULTS` chỉ được tạo khi bật `CATALOG_FINANCE_SEED_ENABLED`, mặc định tắt | Lập danh sách biến bắt buộc của từng service trước lần deploy đầu (xem mục Cấu hình) |
| Ảnh banner sự kiện và logo tổ chức không hiển thị (optimizer trả 400) | `next/image` chỉ cho phép host MinIO của dev; bucket GCS chưa có trong `remotePatterns` | Đặt `IMAGE_REMOTE_BASE_URLS` lúc build và lúc chạy; sau deploy gọi thử `/_next/image?url=<ảnh thật>` |
| `next start` chạy thiếu cấu hình, trang lỗi `DYNAMIC_SERVER_USAGE` | Image runner không chép `next.config.ts` | Image production phải có `next.config.ts` |
| Đăng nhập Google chuyển về `localhost:3000` | Route handler dựng URL từ `request.url`, trong pod là địa chỉ nội bộ | Dựng URL công khai từ `NEXT_PUBLIC_SITE_URL` |
| CI trên `main` đỏ ở `JwtAuthenticationFilterTest` (chờ 1 lỗi Redis, nhận 2) | Gateway thêm bước kiểm tra tài khoản bị khóa, mỗi request tra Redis hai lần, nhưng test không được sửa cùng commit | Đổi hành vi thì sửa test trong cùng commit; chạy test của module trước khi push |
| Test cache của Catalog lúc đỏ lúc xanh trên CI, trên máy luôn xanh | Cache ghi Redis và L1 ở luồng nền; runner chậm ghi xong *sau* khi test xóa cache, ghi lại dữ liệu cũ | Test chờ lượt ghi nền xong (metric `load`) rồi mới xóa. Code thật có cùng race: sự kiện vừa hủy có thể vẫn hiện "đang bán" đến khi cache hết hạn (chưa sửa) |
| Catalog báo `UP` dù MongoDB không ghi được | Readiness không kiểm tra MongoDB có phải primary; đọc vẫn chạy nên lỗi chỉ lộ khi ghi | Sau mỗi deploy chạy `deploy/helm/data-check.sh gcp verify` (CD đã làm) |

## Cấu hình

| Lỗi | Nguyên nhân | Cách tránh |
|---|---|---|
| Phải build lại web nhiều lần vì thiếu biến | Biến `NEXT_PUBLIC_*` được nhúng lúc build; để trống thì tính năng tắt im lặng (bản đồ Goong, liên hệ hỗ trợ) | Trước khi build, so `process.env.*` trong `apps/web/src` với build arg của `deploy/cloudbuild-web.yaml` và điền đủ một lượt |
| Gửi mail, ZaloPay, Google OAuth không chạy dù code đã có | Thông tin xác thực chỉ nằm trên máy từng thành viên, không có ở cấu hình chung | Gom thông tin xác thực vào `integration_secrets` của stack; thiếu khóa nào thì tích hợp đó tắt rõ ràng |
| Không thấy OAuth client trong Credentials của project production | OAuth client nằm ở một project GCP khác. Số đầu của Client ID chính là project number | Ghi lại project chứa OAuth client; thêm redirect URI production vào đúng client đó |
| Scanner App gọi sai máy chủ | Địa chỉ gateway truyền lúc build (`--dart-define=GATEWAY_URL`) | Build bản phát cho production với `GATEWAY_URL=https://api.<domain>` |
| Job plan trên PR và job build không đọc được biến `GCP_*` | Biến đặt trong Environment `production`; job không khai báo environment đó thì không thấy | Biến và secret dùng chung đặt ở mức repository; environment chỉ để giới hạn nhánh |
| Form Run workflow của Infra hiện `false` thay cho `off` | GitHub đọc YAML theo chuẩn 1.1: `off`, `on`, `yes`, `no` không có nháy thành boolean | Đặt các giá trị đó trong dấu nháy (`"off"`) |

## Hạ tầng

| Lỗi | Nguyên nhân | Cách tránh |
|---|---|---|
| Hóa đơn Atlas vẫn phát sinh khi cụm đang pause | Atlas tính tiền trên tài khoản Atlas, không trừ vào credit GCP | Dùng dịch vụ trả bằng credit của cloud; MongoDB nay tự chạy trên VM `mongo` |
| Không giảm được ổ Cloud SQL 20 → 10 GB | Cloud SQL chỉ cho tăng ổ | Chọn ổ nhỏ từ đầu (bật tự tăng); muốn giảm thì tạo lại instance |
| Apply báo lỗi khi sửa instance Cloud SQL đang dừng | Instance dừng chỉ cho đổi trạng thái bật/tắt | Bật instance rồi mới đổi cấu hình khác |
| Không tạo hay xóa được database trên instance đang dừng | Như trên | Khi tạo lại instance: tạm để `running = true`, `tofu state rm` các database cũ |
| IP tĩnh bị giữ sau khi chuyển `off` | GKE còn giữ forwarding rule của load balancer | `helm uninstall` Traefik và ứng dụng trước khi apply `off` |
| Service không gửi được trace sau khi dựng lại | SigNoz chỉ nhận OTLP sau khi có tài khoản admin đầu tiên | Tạo admin SigNoz ngay sau khi VM `signoz` lên |
| Quota SSD vùng (250 GB) sát giới hạn | `pd-balanced` tính vào quota SSD | Ổ boot của VM không chứa dữ liệu dùng `pd-standard`; tính tổng ổ trước khi thêm VM |
| Upload ảnh lên GCS qua MinIO SDK bị từ chối | SDK cần quyền `storage.buckets.get` ngoài `objectAdmin` | Cấp thêm `legacyBucketReader` cho service account lưu trữ |
| Sau khi bật lại từ `off`, Catalog không sẵn sàng, MongoDB báo `REPLICA_SET_GHOST` | VM `mongo` mới có IP khác; cấu hình replica set trên ổ vẫn ghi IP cũ. `init-replica.js` chỉ bắt lỗi `NotYetInitialized` (94), còn trường hợp này là `InvalidReplicaSetConfig` (93), nên dừng trước bước sửa member | Script xử lý cả mã 93. Sửa tay: `rs.reconfig` với `force: true`, member là `<IP mới>:27017` |
| Sửa mã 93 rồi mà lần bật sau vẫn `REPLICA_SET_GHOST`; log `mongo-init` báo `MongoNetworkError: connection ... closed` | `mongod` chuyển sang `REMOVED` (và chuyển lần nữa sau reconfig) thì đóng mọi kết nối đang mở, cắt ngang script khởi tạo | Container `mongo-init` thử lại tối đa 10 lần; script chạy lại an toàn. Sửa trạng thái thì phải thử lại với đúng tình huống: bật từ `off` một lần nữa |
| Workflow Infra lỗi `storage.hmacKeys.get` denied | `roles/storage.admin` không có quyền HMAC key; trước đó apply bằng tài khoản owner nên không lộ | Thêm `roles/storage.hmacKeyAdmin` cho `github-deployer`. Lần đầu chạy pipeline thì đối chiếu quyền với từng loại resource của stack |
| Lần deploy đầu sau `off`: một service lỗi, Helm gỡ cả release, không còn pod để xem log | `--atomic` (`--rollback-on-failure`) quay về bản trước; lần cài đầu không có bản trước nên gỡ sạch | Trong lúc deploy, theo dõi `kubectl -n tickeasy get pods -w` và `kubectl logs` của pod chưa sẵn sàng; hoặc chạy lại để đọc log khi nó đang khởi động |
| Không build được Web App ngay sau khi bật từ `off` | `next build` prerender trang chủ từ `https://api.<domain>`, mà cụm vừa bật chưa có API | CD tự deploy backend trước, build và deploy Web App sau |

## Công cụ

| Lỗi | Nguyên nhân | Cách tránh |
|---|---|---|
| `tofu apply <plan>` báo `Mismatch between input and plan variable value` | Biến khi apply không khớp biến lúc plan | Apply trực tiếp với cùng `-var profile=<profile>` |
| Mạng chập chờn làm apply không lưu được state | Kết nối dài bị ngắt | Kiểm tra `tofu plan`; có `errored.tfstate` thì `tofu state push` |
| `gcloud compute ssh` qua IAP nuốt mất lệnh gửi qua stdin | Lần đầu plink hỏi lưu host key và đọc stdin | Chạy một lệnh trống với `echo y \|` để lưu host key trước |
| Cloud Build không thay biến mặc định | Giá trị mặc định của substitution không được expand | Viết thẳng project id trong `_REGISTRY` |
| Giá trị substitution có dấu phẩy (địa chỉ) bị cắt | `--substitutions` tách các cặp bằng dấu phẩy | Đổi dấu phân cách: `--substitutions '^;^_A=...;_B=...'` |
| Job CD lỗi `gha-creds-*.json: no such file or directory` | `actions/checkout` dọn thư mục làm việc, xóa file thông tin đăng nhập mà `google-github-actions/auth` vừa ghi vào đó | Luôn checkout trước bước đăng nhập GCP |
| Commit CI đỏ vẫn vào được `main` | Repo private trên gói GitHub Free không có branch protection | `cd.yml` từ chối commit mà lần chạy CI trên `main` không thành công |
| Deploy thất bại mà lệnh vẫn trả exit 0 | Chạy `deploy.sh ... \| tail`: mã thoát của pipeline là của `tail` | Không pipe lệnh cần kiểm tra kết quả; nếu cần thì `set -o pipefail` hoặc đọc `${PIPESTATUS[0]}` |
| `export : The term 'export' is not recognized` | Lệnh viết cho Git Bash, chạy trong PowerShell | PowerShell dùng `$env:PATH = "...;$env:PATH"`; đọc kỹ lệnh dành cho shell nào |
| Lỡ xóa nhánh trên GitHub trước khi mở PR | Nút xóa nhánh sau khi merge PR trước | Nhánh trên máy vẫn còn: `git push -u origin <nhánh>` để tạo lại |
| Sửa secret `GOONG_MAPTILES_KEY`, xóa image `web:<tag>` rồi chạy lại CD, bản đồ vẫn lỗi 403 | Secret trên GitHub bị dán sai. Image build lại mang **cùng tag**: Helm thấy cấu hình không đổi nên không thay pod, và node đã có image cùng tag (`IfNotPresent`) nên không tải bản mới | Không build đè một tag đã deploy; sửa xong thì đưa lên bằng commit mới. Lỡ rồi thì `kubectl set image` trỏ vào digest mới, chỉ để chữa cháy đến lần deploy sau (xem dòng dưới). Sau khi đổi secret của build, mở trang thật kiểm tra (bản đồ, ảnh) |
| CD lỗi `conflict with "kubectl-set" ... containers[name="web"].image`, rollback cũng lỗi, release ở trạng thái `failed` | Helm 4 deploy bằng server-side apply. `kubectl set image` lúc sửa bản đồ biến `kubectl-set` thành chủ của field `image`; Helm không ghi đè field của chủ khác nên mọi lần deploy sau đều dừng | `deploy.sh` chạy Helm với `--force-conflicts`: chart là nguồn sự thật, thay đổi tay bị lấy lại ở lần deploy kế. Kiểm tra chủ của field: `kubectl get deploy <tên> -o yaml --show-managed-fields` |
