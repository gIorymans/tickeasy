---
name: docs-writing
description: Quy tắc viết tài liệu markdown (.md) cho dự án Tickeasy. Dùng khi tạo hoặc chỉnh sửa bất kỳ tài liệu markdown nào trong docs/, hoặc khi vẽ sơ đồ mermaid trong tài liệu.
---

Luôn viết tài liệu theo quy tắc sau:
- Tuyệt đói không dựa vào cách viết markdown của bất kỳ tài liệu .md nào khác. 
- Sử dụng # cho tên tài liệu
- Sử dụng ## cho tên đề mục lớn kèm đánh số mục (1., 2., 3...) (Không sử dụng ### trở xuống)
- Sử dụng **<Tiêu đề>** cho tiêu đề / mục nhỏ (kèm đánh số 1.1., 1.2.,..)
- sử dụng line (---) để phân cách các đề mục lớn (## và #)
- Hạn chế tối đa sử dụng Icon
- Mỗi tài liệu phải có mô tả tài liệu ngay dưới tên tài liệu (Mô tả ngắn về tài liệu), đặt trong note (>) nhé.
- Sơ đồ sử dụng mermaid code (Ưu tiên sử dụng flowchart dạng sơ đồ kiến trúc)
- Tham khảo và áp dụng theme từ sơ đồ mermaid mẫu sau nhé:

---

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
    %% Thành phần
    Client1("Tên Client 1<br/>Mô tả ngắn")
    Client2("Tên Client 2<br/>Mô tả ngắn")

    Gateway("Tên Gateway<br/>Mô tả ngắn")

    Service1("Tên Service 1<br/>Mô tả ngắn")
    Service2("Tên Service 2<br/>Mô tả ngắn")
    Service3("Tên Service 3<br/>Mô tả ngắn")
    Service4("Tên Service 4<br/>Mô tả ngắn")
    Service5("Tên Service 5<br/>Mô tả ngắn")

    DB[("Tên CSDL<br/>Loại DB")]
    Cache[("Tên Cache<br/>Loại Cache")]

    External1("Dịch vụ bên ngoài 1")
    External2("Dịch vụ bên ngoài 2")

    %% Tương tác
    Client1 -->|Mô tả tương tác| Gateway
    Client2 -->|Mô tả tương tác| Gateway

    Gateway -->|Mô tả tương tác| Service1
    Gateway -->|Mô tả tương tác| Service2
    Gateway -->|Mô tả tương tác| Service3
    Gateway -->|Mô tả tương tác| Service4

    Service3 <-->|Mô tả tương tác| Cache
    Service3 -->|Mô tả tương tác| DB

    Service1 -->|Mô tả tương tác| DB
    Service2 -->|Mô tả tương tác| DB
    Service4 -->|Mô tả tương tác| DB

    Service3 -.->|Mô tả tương tác| Service4
    Service3 -.->|Mô tả tương tác| Service5
    Service4 -.->|Mô tả tương tác| External1
    Service5 -.->|Mô tả tương tác| External2

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Client1,Client2 client;
    class Gateway gateway;
    class Service1,Service2,Service3,Service4,Service5 service;
    class DB,Cache data;
    class External1,External2 external;

```
---
