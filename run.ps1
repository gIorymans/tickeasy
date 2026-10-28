<#
.SYNOPSIS
  Chạy backend Tickeasy: toàn bộ service hoặc từng service.

.EXAMPLE
  .\run.ps1                       # chạy tất cả service
  .\run.ps1 catalog               # chạy riêng catalog
  .\run.ps1 api-gateway identity  # chạy nhiều service chọn lọc
  .\run.ps1 catalog -Install      # build lại thư viện chung trước khi chạy
  .\run.ps1 -List                 # liệt kê service và cổng
#>
param(
  [Parameter(Position = 0, ValueFromRemainingArguments = $true)]
  [string[]]$Services,
  [switch]$Install,
  [switch]$List
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

$all = [ordered]@{
  'identity'     = 8081
  'catalog'      = 8082
  'booking'      = 8083
  'payment'      = 8084
  'ticketing'    = 8085
  'analytics'    = 8086
  'notification' = 8087
  'api-gateway'  = 8080
}

if ($List) {
  $all.GetEnumerator() | ForEach-Object { '{0,-14} http://localhost:{1}' -f $_.Key, $_.Value }
  return
}

if (-not $Services -or $Services.Count -eq 0) { $Services = @($all.Keys) }
$unknown = $Services | Where-Object { -not $all.Contains($_) }
if ($unknown) { throw "Service không hợp lệ: $($unknown -join ', '). Dùng -List để xem danh sách." }

# Dự án yêu cầu Java 21; tự chọn JDK 21 của Adoptium nếu JAVA_HOME đang trỏ bản khác.
$jdk21 = Get-ChildItem 'C:\Program Files\Eclipse Adoptium' -Directory -Filter 'jdk-21*' -ErrorAction SilentlyContinue |
  Select-Object -First 1
if ($jdk21) {
  $env:JAVA_HOME = $jdk21.FullName
  $env:Path = "$($jdk21.FullName)\bin;$env:Path"
}

# Windows báo múi giờ cũ "Asia/Saigon" mà PostgreSQL từ chối; ép dùng tên chuẩn.
$jvmArgs = '-Duser.timezone=Asia/Ho_Chi_Minh'

# Nạp .env gốc vào biến môi trường (service chạy từ thư mục con nên không tự thấy file này).
$envFile = Join-Path $root '.env'
if (-not (Test-Path $envFile)) { throw "Thiếu .env. Sao chép .env.example thành .env rồi điền giá trị." }
foreach ($line in Get-Content $envFile) {
  if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$') {
    [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim(), 'Process')
  }
}

# Thư viện dùng chung phải có trong ~/.m2 thì spring-boot:run từng service mới tìm thấy.
$installed = Test-Path (Join-Path $HOME '.m2\repository\com\tickeasy\common-web')
if ($Install -or -not $installed) {
  Write-Host 'Build thư viện dùng chung...' -ForegroundColor Cyan
  Push-Location $root
  try {
    mvn -q install -N -DskipTests
    if ($LASTEXITCODE -ne 0) { throw 'Cài parent pom thất bại.' }
    mvn -q install -DskipTests -f libs/tickeasy-common/pom.xml
    if ($LASTEXITCODE -ne 0) { throw 'Build thư viện dùng chung thất bại.' }
  } finally { Pop-Location }
}

# Một service: chạy ngay trong cửa sổ này. Nhiều service: mỗi service một cửa sổ riêng.
if ($Services.Count -eq 1) {
  Push-Location $root
  try { mvn spring-boot:run -pl "services/$($Services[0])" "-Dspring-boot.run.jvmArguments=$jvmArgs" } finally { Pop-Location }
  return
}

foreach ($svc in $Services) {
  $cmd = "`$Host.UI.RawUI.WindowTitle = 'tickeasy-$svc'; Set-Location '$root'; mvn spring-boot:run -pl services/$svc '-Dspring-boot.run.jvmArguments=$jvmArgs'"
  # Cửa sổ con kế thừa biến môi trường (.env, JAVA_HOME) đã nạp ở trên.
  Start-Process powershell -ArgumentList '-NoExit', '-Command', $cmd
  Write-Host ("Đã mở {0,-14} http://localhost:{1}" -f $svc, $all[$svc])
}
