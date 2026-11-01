# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@eventManagerEmail = event-manager@tickeasy.test
@checkerEmail = checker@tickeasy.test
@memberEmail = user@tickeasy.test
@memberPassword = P@ssw0rd
@accessToken = {{loginOrganizer.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}
@checkerToken = {{loginChecker.response.body.data.accessToken}}
@otherRoleToken = {{loginMember.response.body.data.accessToken}}
@eventId = 00000000-0000-4000-8000-000000000012
@unassignedEventId = 00000000-0000-4000-8000-000000000013
@otherOrgEventId = 00000000-0000-4000-8000-000000000018
@missingEventId = 00000000-0000-4000-8000-000000000099
@categoryId = 507f1f77bcf86cd799439001
@seatMapId = 507f1f77bcf86cd799439023
@lockedSeatMapId = 507f1f77bcf86cd799439014
@otherOrgSeatMapId = 507f1f77bcf86cd799439015
@missingSeatMapId = 507f1f77bcf86cd799439099
# categoryId phải tồn tại và active. Lưu data.id UUID từ request createDraft để điền các file khác.
# POST không hỗ trợ Idempotency-Key: gửi lặp tạo nháp mới, không gửi lại khi chưa xác định kết quả.

### Đăng nhập quản lý tổ chức
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{organizerEmail}}",
  "password": "{{organizerPassword}}"
}

### Đăng nhập nhân viên quản lý sự kiện
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginEventManager
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{eventManagerEmail}}",
  "password": "{{organizerPassword}}"
}

### Đăng nhập nhân viên soát vé
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginChecker
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{checkerEmail}}",
  "password": "{{organizerPassword}}"
}

### Đăng nhập người mua vé không thuộc tổ chức
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginMember
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{memberEmail}}",
  "password": "{{memberPassword}}"
}

### Tạo nháp
# Tác động: tạo event DRAFT và đăng ký creator bên Identity. Mong đợi 201, Location, data.id UUID.
# @name createDraft
POST {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Sự kiện kiểm tra thủ công",
    "en": "Manual event"
  },
  "categoryId": "{{categoryId}}",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        106.7,
        10.77
      ]
    },
    "maxCapacity": 500
  },
  "description": {
    "vi": "Mô tả",
    "en": "Description"
  },
  "rules": {
    "vi": "Quy định",
    "en": "Rules"
  },
  "faqs": []
}

### Nhân viên quản lý tạo nháp
# EVENT_MANAGER thuộc org active; tự được gán event mới. Tác động: thêm nháp. Mong đợi 201.
POST {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{eventManagerToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Sự kiện kiểm tra thủ công",
    "en": "Manual event"
  },
  "categoryId": "{{categoryId}}",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        106.7,
        10.77
      ]
    },
    "maxCapacity": 500
  },
  "description": {
    "vi": "Mô tả",
    "en": "Description"
  },
  "rules": {
    "vi": "Quy định",
    "en": "Rules"
  },
  "faqs": []
}

### Thiếu tên
# Mong đợi 400 CATALOG_EVENT_NAME_REQUIRED; không tạo dữ liệu.
POST {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "categoryId": "{{categoryId}}",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        106.7,
        10.77
      ]
    },
    "maxCapacity": 500
  }
}

### Tên null
# Mong đợi 400 CATALOG_EVENT_NAME_REQUIRED.
POST {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": null,
  "categoryId": "{{categoryId}}",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        106.7,
        10.77
      ]
    },
    "maxCapacity": 500
  },
  "description": {
    "vi": "Mô tả",
    "en": "Description"
  },
  "rules": {
    "vi": "Quy định",
    "en": "Rules"
  },
  "faqs": []
}

### Sai kiểu sức chứa
# Mong đợi 400 ERR_REQUEST_BODY_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Sự kiện kiểm tra thủ công",
    "en": "Manual event"
  },
  "categoryId": "{{categoryId}}",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        106.7,
        10.77
      ]
    },
    "maxCapacity": "500"
  },
  "description": {
    "vi": "Mô tả",
    "en": "Description"
  },
  "rules": {
    "vi": "Quy định",
    "en": "Rules"
  },
  "faqs": []
}

### Sức chứa bằng 0
# Mong đợi 400 CATALOG_VENUE_CAPACITY_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Sự kiện kiểm tra thủ công",
    "en": "Manual event"
  },
  "categoryId": "{{categoryId}}",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        106.7,
        10.77
      ]
    },
    "maxCapacity": 0
  },
  "description": {
    "vi": "Mô tả",
    "en": "Description"
  },
  "rules": {
    "vi": "Quy định",
    "en": "Rules"
  },
  "faqs": []
}

### Vượt miền số nguyên sức chứa
# Mong đợi 400 ERR_REQUEST_BODY_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Sự kiện kiểm tra thủ công",
    "en": "Manual event"
  },
  "categoryId": "{{categoryId}}",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        106.7,
        10.77
      ]
    },
    "maxCapacity": 2147483648
  },
  "description": {
    "vi": "Mô tả",
    "en": "Description"
  },
  "rules": {
    "vi": "Quy định",
    "en": "Rules"
  },
  "faqs": []
}

### Tọa độ vượt giới hạn
# Mong đợi 400 CATALOG_VENUE_COORDINATES_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Sự kiện kiểm tra thủ công",
    "en": "Manual event"
  },
  "categoryId": "{{categoryId}}",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        181,
        91
      ]
    },
    "maxCapacity": 500
  },
  "description": {
    "vi": "Mô tả",
    "en": "Description"
  },
  "rules": {
    "vi": "Quy định",
    "en": "Rules"
  },
  "faqs": []
}

### Danh mục không tồn tại
# Chuẩn bị ID chưa có. Mong đợi 400 CATALOG_CATEGORY_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Sự kiện kiểm tra thủ công",
    "en": "Manual event"
  },
  "categoryId": "507f1f77bcf86cd799439099",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        106.7,
        10.77
      ]
    },
    "maxCapacity": 500
  },
  "description": {
    "vi": "Mô tả",
    "en": "Description"
  },
  "rules": {
    "vi": "Quy định",
    "en": "Rules"
  },
  "faqs": []
}

### Không được tự mở bán
# Mong đợi 400 ERR_REQUEST_BODY_UNKNOWN_FIELD; status do server quản lý.
POST {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Sự kiện kiểm tra thủ công",
    "en": "Manual event"
  },
  "categoryId": "{{categoryId}}",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        106.7,
        10.77
      ]
    },
    "maxCapacity": 500
  },
  "description": {
    "vi": "Mô tả",
    "en": "Description"
  },
  "rules": {
    "vi": "Quy định",
    "en": "Rules"
  },
  "faqs": [],
  "status": "PUBLISHED"
}

### Soát vé không được tạo
# CHECKIN_STAFF cùng org. Mong đợi 403 ERR_FORBIDDEN.
POST {{baseUrl}}/api/v1/organizations/current/events
Authorization: Bearer {{checkerToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Sự kiện kiểm tra thủ công",
    "en": "Manual event"
  },
  "categoryId": "{{categoryId}}",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        106.7,
        10.77
      ]
    },
    "maxCapacity": 500
  },
  "description": {
    "vi": "Mô tả",
    "en": "Description"
  },
  "rules": {
    "vi": "Quy định",
    "en": "Rules"
  },
  "faqs": []
}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED tại Gateway.
POST {{baseUrl}}/api/v1/organizations/current/events
Content-Type: application/json

{
  "name": {
    "vi": "Sự kiện kiểm tra thủ công",
    "en": "Manual event"
  },
  "categoryId": "{{categoryId}}",
  "venue": {
    "name": {
      "vi": "Nhà hát",
      "en": "Theatre"
    },
    "city": {
      "code": "HCM",
      "name": {
        "vi": "Hồ Chí Minh",
        "en": "Ho Chi Minh City"
      }
    },
    "address": {
      "vi": "Địa chỉ kiểm tra",
      "en": "Manual address"
    },
    "location": {
      "type": "Point",
      "coordinates": [
        106.7,
        10.77
      ]
    },
    "maxCapacity": 500
  },
  "description": {
    "vi": "Mô tả",
    "en": "Description"
  },
  "rules": {
    "vi": "Quy định",
    "en": "Rules"
  },
  "faqs": []
}
