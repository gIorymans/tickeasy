# Kiến trúc hệ thống Tickeasy

> Tài liệu thiết kế kiến trúc mức tổng thể cho nền tảng bán vé Tickeasy: lựa chọn công nghệ, sơ đồ kiến trúc toàn hệ thống và mô tả trách nhiệm của từng service.

---

## 1. Lựa chọn công nghệ

| Nhóm | Công nghệ | Phiên bản | Vai trò trong hệ thống |
| --- | --- | --- | --- |
| Frontend | Next.js | 16.x | Web App cho người mua vé, ban tổ chức và quản trị |
| Mobile | Flutter | 3.38.x | Scanner App quét vé check-in tại cổng |
| Backend | Spring Boot | 3.5.x | Nền tảng cho API Gateway và toàn bộ service nghiệp vụ |
| Backend | Java | 21 LTS | Ngôn ngữ và runtime của backend |
| Backend | gRPC | Spring gRPC 0.12.x | Giao tiếp đồng bộ giữa các service |
| Database | PostgreSQL | 17.x | Dữ liệu giao dịch của các service, mỗi service một database riêng trên cùng một server |
| Database | MongoDB | 8.0.x | Dữ liệu sự kiện của Catalog Service |
| Database | SQLite | sqflite 2.4.x | Lưu cục bộ trên Scanner App để check-in khi mất mạng |
| Cache | Redis | 7.4.x | Phòng chờ, rate limit, giữ chỗ nguyên tử, cache đường đọc, bộ đếm check-in |
| Event bus | Kafka | 3.9.x, chế độ KRaft | Giao tiếp bất đồng bộ giữa các service, điều phối saga |
| Search và log | Elasticsearch | 8.18.x | Chỉ mục tìm kiếm ngữ nghĩa sự kiện và kho log tập trung |
| Search và log | Logstash | 8.18.x | Thu thập, chuẩn hóa log từ các service rồi ghi vào Elasticsearch |
| Search và log | Kibana | 8.18.x | Tra cứu và trực quan hóa log |
| Giám sát | Prometheus | 3.5.x LTS | Thu thập metrics từ gateway và các service |
| Giám sát | Grafana | 12.x | Dashboard và cảnh báo trên metrics |
| Object storage | MinIO | RELEASE.2025-09-07 | Lưu ảnh sự kiện và giấy tờ đã mã hóa |

Phiên bản ghi theo dòng minor, bản vá lấy bản mới nhất của dòng đó tại thời điểm cài đặt. Elasticsearch, Logstash và Kibana luôn dùng cùng một phiên bản.

---

## 2. Sơ đồ kiến trúc tổng thể

```mermaid
---
config:
  layout: dagre
  theme: neutral
  look: classic
  flowchart:
    nodeSpacing: 40
    rankSpacing: 55
    curve: basis
    diagramPadding: 8
    wrappingWidth: 100
---
flowchart LR
    %% Thành phần
    subgraph ClientLayer["Client"]
        WebApp("Web App<br/>Next.js")
        MobileApp("Scanner App<br/>Flutter")
        Sqlite[("SQLite")]
    end

    subgraph EdgeLayer["Lớp biên"]
        Edge("API Gateway")
    end

    subgraph ServiceLayer["Dịch vụ nghiệp vụ"]
        Identity("Identity Service")
        Catalog("Catalog Service")
        Booking("Booking Service")
        Payment("Payment Service")
        Ticket("Ticketing Service")
        Analytics("Analytics Service")
        Notify("Notification Service")
    end

    subgraph DataLayer["Hạ tầng dữ liệu"]
        Redis[("Redis")]
        Pg[("PostgreSQL")]
        Mongo[("MongoDB")]
        Search[("Elasticsearch")]
        Blob[("MinIO")]
    end

    subgraph BusLayer["Event bus"]
        Kafka[("Kafka")]
    end

    subgraph ExtLayer["Hệ thống bên ngoài"]
        MoMo("MoMo")
        MailSms("Mail and SMS")
    end

    subgraph OpsLayer["Giám sát"]
        Prom("Prometheus")
        Graf("Grafana")
        Logstash("Logstash")
        Kibana("Kibana")
    end

    %% Client vào lớp biên
    WebApp -->|HTTPS REST| Edge
    MobileApp -->|HTTPS REST| Edge
    MobileApp -->|Dữ liệu check-in offline| Sqlite

    %% Lớp biên định tuyến xuống dịch vụ
    Edge -->|Định tuyến| Identity
    Edge -->|Định tuyến| Catalog
    Edge -->|Có vé vào| Booking
    Edge -->|Webhook thanh toán| Payment
    Edge -->|Định tuyến| Ticket
    Edge -->|Định tuyến| Analytics

    %% Gọi đồng bộ giữa dịch vụ
    Booking -->|gRPC: tạo phiên thanh toán| Payment

    %% Dịch vụ dùng hạ tầng dữ liệu
    Edge -->|Phòng chờ, rate limit| Redis
    Booking -->|Lua script nguyên tử| Redis
    Catalog -->|Cache đường đọc| Redis
    Ticket -->|Bộ đếm check-in| Redis

    Identity -->|Danh tính, tổ chức| Pg
    Booking -->|Đơn hàng, outbox| Pg
    Payment -->|Giao dịch, outbox| Pg
    Ticket -->|Vé, lượt quét| Pg
    Analytics -->|Sổ tiền, báo cáo| Pg
    Notify -->|Lịch sử gửi| Pg

    Catalog -->|Dữ liệu sự kiện| Mongo
    Catalog -->|Chỉ mục tìm kiếm ngữ nghĩa| Search
    Identity -->|Giấy tờ mã hóa| Blob
    Catalog -->|Ảnh sự kiện| Blob

    %% Luồng bất đồng bộ qua Kafka
    Identity -.->|account, org| Kafka
    Catalog -.->|event lifecycle| Kafka
    Booking -.->|order, reservation| Kafka
    Payment -.->|payment| Kafka
    Ticket -.->|ticket, checkin| Kafka

    Kafka -.->|Đền bù saga| Booking
    Kafka -.->|Phát vé| Ticket
    Kafka -.->|Ghi sổ, tổng hợp| Analytics
    Kafka -.->|Gửi thông báo| Notify

    %% Hệ thống bên ngoài
    Payment -->|Phiên, lệnh hoàn| MoMo
    MoMo -.->|Webhook kết quả| Edge
    Notify -->|Email, SMS| MailSms

    %% Giám sát
    Prom -.->|Thu thập metrics| EdgeLayer
    Prom -.->|Thu thập metrics| ServiceLayer
    Prom -->|Nguồn dữ liệu| Graf
    ServiceLayer -.->|Đẩy log| Logstash
    Logstash -->|Ghi chỉ mục log| Search
    Kibana -->|Truy vấn log| Search

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;
    classDef layer fill:#fafafa,stroke:#bdbdbd,stroke-width:1px,color:#424242;

    class WebApp,MobileApp client;
    class Edge gateway;
    class Identity,Catalog,Booking,Payment,Ticket,Analytics,Notify service;
    class Kafka,Redis,Pg,Mongo,Search,Blob,Sqlite data;
    class Prom,Graf,Logstash,Kibana,MoMo,MailSms external;
    class ClientLayer,EdgeLayer,ServiceLayer,DataLayer,BusLayer,ExtLayer,OpsLayer layer;
```

Các service dùng chung một server PostgreSQL nhưng mỗi service sở hữu một database riêng, không truy cập chéo database của nhau. Nét liền là gọi đồng bộ, nét đứt là luồng bất đồng bộ. Client gọi vào API Gateway bằng REST; các service gọi đồng bộ lẫn nhau bằng gRPC và trao đổi bất đồng bộ qua Kafka.

---

## 3. Mô tả các service

| Service | Trách nhiệm chính |
| --- | --- |
| API Gateway | Điểm vào duy nhất: xác thực token, định tuyến, rate limit, phòng chờ ảo cấp vé vào trước khi cho phép đặt chỗ, nhận webhook từ MoMo |
| Identity Service | Đăng ký, đăng nhập, phân quyền; quản lý tài khoản, tổ chức và hồ sơ xác minh ban tổ chức |
| Catalog Service | Quản lý sự kiện, suất diễn, hạng vé và vòng đời công bố; phục vụ đường đọc và tìm kiếm sự kiện |
| Booking Service | Giữ chỗ và trừ tồn kho vé nguyên tử; tạo và quản lý vòng đời đơn hàng; điều phối đặt vé và đền bù khi thanh toán thất bại hoặc hết hạn |
| Payment Service | Tạo phiên thanh toán, xử lý kết quả webhook theo cơ chế idempotent, thực hiện lệnh hoàn tiền |
| Ticketing Service | Phát hành vé điện tử sau khi thanh toán thành công; xác thực vé và ghi nhận lượt quét check-in, đồng bộ lượt quét offline từ Scanner App |
| Analytics Service | Ghi sổ dòng tiền từ sự kiện đơn hàng và thanh toán; tổng hợp doanh thu, đối soát, quyết toán và báo cáo thống kê cho ban tổ chức |
| Notification Service | Gửi email và SMS theo sự kiện nghiệp vụ như xác nhận đơn, phát vé, hoàn tiền; lưu lịch sử gửi và thử lại khi lỗi |

---
