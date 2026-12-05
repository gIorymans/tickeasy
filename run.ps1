<#
.SYNOPSIS
  Chạy backend Tickeasy (toàn bộ hoặc từng service) và Web App (fe).

.EXAMPLE
  .\run.ps1                       # chạy tất cả service backend (không gồm fe)
  .\run.ps1 fe                    # chạy Web App; thêm -Install để npm install trước
  .\run.ps1 catalog               # chạy riêng catalog
  .\run.ps1 api-gateway identity  # chạy nhiều service chọn lọc
  .\run.ps1 catalog -Install      # build/install Catalog và các module phụ thuộc trước khi chạy
  .\run.ps1 -List                 # liệt kê service và cổng
  .\run.ps1 -d                    # chạy ngầm, chờ khởi động xong và báo service lỗi
  .\run.ps1 -Stop                 # dừng các service đang chạy ngầm (có thể kèm tên service)
  .\run.ps1 -t                    # mỗi service một tab mới trong Windows Terminal
#>
param(
  [Parameter(Position = 0, ValueFromRemainingArguments = $true)]
  [string[]]$Services,
  [Alias('i')]
  [switch]$Install,
  [switch]$List,
  [Alias('d')]
  [switch]$Detach,
  [Alias('t')]
  [switch]$Tab,
  [switch]$Stop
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
  'fe'           = 3000
}
$webDir = Join-Path $root 'apps\web'

if ($List) {
  $all.GetEnumerator() | ForEach-Object { '{0,-14} http://localhost:{1}' -f $_.Key, $_.Value }
  return
}

# Không nêu tên: chạy toàn bộ backend; riêng -Stop thì dừng cả fe.
if (-not $Services -or $Services.Count -eq 0) { $Services = @($all.Keys | Where-Object { $Stop -or $_ -ne 'fe' }) }
$unknown = $Services | Where-Object { -not $all.Contains($_) }
if ($unknown) { throw "Service không hợp lệ: $($unknown -join ', '). Dùng -List để xem danh sách." }
if ($Detach -and $Tab) { throw 'Chỉ chọn một trong hai cờ -d hoặc -t.' }
if ($Tab -and -not (Get-Command wt.exe -ErrorAction SilentlyContinue)) { throw 'Không tìm thấy Windows Terminal (wt.exe).' }

# Log và PID của các service chạy ngầm.
$logDir = Join-Path $root '.tools\run-logs'

# Lệnh chạy một mục: fe dùng npm, còn lại dùng Maven.
function Get-RunCommand($svc) {
  if ($svc -eq 'fe') { return 'npm run dev' }
  "mvn spring-boot:run -pl services/$svc `"$repositoryArgument`" `"-Dspring-boot.run.jvmArguments=$jvmArgs`""
}

function Get-WorkDir($svc) {
  if ($svc -eq 'fe') { $webDir } else { $root }
}

# Trả về tiến trình cmd chạy ngầm của service, hoặc $null nếu không còn chạy.
function Get-DetachedProcess($svc) {
  $pidFile = Join-Path $logDir "$svc.pid"
  if (-not (Test-Path $pidFile)) { return $null }
  $id = [int](Get-Content $pidFile)
  # So cả dòng lệnh để không giết nhầm tiến trình khác được cấp lại PID cũ.
  Get-CimInstance Win32_Process -Filter "ProcessId = $id" |
    Where-Object {
      $marker = if ($svc -eq 'fe') { 'npm run dev' } else { "spring-boot:run -pl services/$svc " }
      $_.CommandLine -like "*$marker*"
    }
}

function Test-Port($port) {
  [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

if ($Stop) {
  foreach ($svc in $Services) {
    $proc = Get-DetachedProcess $svc
    if ($proc) {
      taskkill /PID $proc.ProcessId /T /F | Out-Null
      Write-Host "Đã dừng $svc"
    }
    Remove-Item (Join-Path $logDir "$svc.pid") -ErrorAction SilentlyContinue
  }
  return
}

# Chỉ backend mới cần JDK, .env gốc và Maven; Next.js tự đọc apps/web/.env.local.
$backend = @($Services | Where-Object { $_ -ne 'fe' })
if ($backend) {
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

  # Build và chạy phải dùng cùng Maven cache, kể cả khi Java nhận user.home khác USERPROFILE.
  $mavenRepository = Join-Path $env:USERPROFILE '.m2\repository'
  $repositoryArgument = "-Dmaven.repo.local=$mavenRepository"

  # -Install cập nhật cả JAR dùng chung đã có, tránh chạy service với enum/contract cũ.
  $installed = Test-Path (Join-Path $mavenRepository 'com\tickeasy\common-web')
  if ($Install -or -not $installed) {
    Write-Host 'Build/install service và các module phụ thuộc...' -ForegroundColor Cyan
    $projects = ($backend | ForEach-Object { "services/$_" }) -join ','
    Push-Location $root
    try {
      mvn -pl $projects -am '-Dmaven.test.skip=true' $repositoryArgument install
      if ($LASTEXITCODE -ne 0) { throw 'Build/install service và các module phụ thuộc thất bại.' }
    } finally { Pop-Location }
  }
}

if ($Services -contains 'fe' -and ($Install -or -not (Test-Path (Join-Path $webDir 'node_modules')))) {
  Write-Host 'Cài dependency cho Web App...' -ForegroundColor Cyan
  Push-Location $webDir
  try {
    npm install
    if ($LASTEXITCODE -ne 0) { throw 'npm install cho Web App thất bại.' }
  } finally { Pop-Location }
}

# -t: mỗi service một tab trong cửa sổ Windows Terminal hiện tại.
if ($Tab) {
  foreach ($svc in $Services) {
    # Tab mới không chắc kế thừa biến môi trường, nên gọi lại script để tự nạp .env và JDK 21.
    wt.exe -w 0 new-tab --title "tickeasy-$svc" --suppressApplicationTitle -d $root powershell -NoExit -ExecutionPolicy Bypass -File $PSCommandPath $svc
    Write-Host ("Đã mở tab {0,-14} http://localhost:{1}" -f $svc, $all[$svc])
  }
  return
}

# -d: chạy ngầm, ghi log ra file, chờ tới khi service mở cổng hoặc thất bại.
if ($Detach) {
  New-Item -ItemType Directory -Force $logDir | Out-Null
  $pending = [ordered]@{}
  $failed = @()
  foreach ($svc in $Services) {
    if (Test-Port $all[$svc]) {
      Write-Host "Bỏ qua ${svc}: cổng $($all[$svc]) đang được dùng." -ForegroundColor Yellow
      continue
    }
    $log = Join-Path $logDir "$svc.log"
    $cmd = "$(Get-RunCommand $svc) > `"$log`" 2>&1"
    $proc = Start-Process cmd.exe -ArgumentList '/c', $cmd -WorkingDirectory (Get-WorkDir $svc) -WindowStyle Hidden -PassThru
    Set-Content (Join-Path $logDir "$svc.pid") $proc.Id
    $pending[$svc] = $proc
    Write-Host "Đang khởi động $svc..."
  }

  $deadline = (Get-Date).AddMinutes(5)
  while ($pending.Count -gt 0 -and (Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 2
    foreach ($svc in @($pending.Keys)) {
      $log = Join-Path $logDir "$svc.log"
      if ($pending[$svc].HasExited -or (Select-String -Path $log -Pattern 'BUILD FAILURE|APPLICATION FAILED TO START' -Quiet)) {
        $reason = if (Select-String -Path $log -Pattern 'COMPILATION ERROR' -Quiet) { 'build lỗi' } else { 'khởi động lỗi' }
        Write-Host "`n[LỖI] ${svc}: $reason. Log: $log" -ForegroundColor Red
        $errors = Select-String -Path $log -Pattern '\[ERROR\]|\bERROR\b|APPLICATION FAILED|Caused by:' |
          Select-Object -First 15 -ExpandProperty Line
        if (-not $errors) { $errors = Get-Content $log -Tail 20 }
        $errors | ForEach-Object { Write-Host "  $_" }
        $failed += $svc
        $pending.Remove($svc)
      } elseif (Test-Port $all[$svc]) {
        Write-Host ("[OK] {0,-14} http://localhost:{1}" -f $svc, $all[$svc]) -ForegroundColor Green
        $pending.Remove($svc)
      }
    }
  }

  foreach ($svc in $pending.Keys) {
    Write-Host "[CHỜ] $svc chưa mở cổng sau 5 phút, vẫn đang chạy. Log: $(Join-Path $logDir "$svc.log")" -ForegroundColor Yellow
  }
  Write-Host "`nLog: $logDir. Dừng: .\run.ps1 -Stop"
  if ($failed) {
    Write-Host "Service lỗi: $($failed -join ', ')" -ForegroundColor Red
    exit 1
  }
  return
}

# Một service: chạy ngay trong cửa sổ này. Nhiều service: mỗi service một cửa sổ riêng.
if ($Services.Count -eq 1) {
  $svc = $Services[0]
  Push-Location (Get-WorkDir $svc)
  try {
    if ($svc -eq 'fe') { npm run dev }
    else { mvn spring-boot:run -pl "services/$svc" $repositoryArgument "-Dspring-boot.run.jvmArguments=$jvmArgs" }
  } finally { Pop-Location }
  return
}

foreach ($svc in $Services) {
  $run = (Get-RunCommand $svc).Replace('"', "'")
  $cmd = "`$Host.UI.RawUI.WindowTitle = 'tickeasy-$svc'; Set-Location '$(Get-WorkDir $svc)'; $run"
  # Cửa sổ con kế thừa biến môi trường (.env, JAVA_HOME) đã nạp ở trên.
  Start-Process powershell -ArgumentList '-NoExit', '-Command', $cmd
  Write-Host ("Đã mở {0,-14} http://localhost:{1}" -f $svc, $all[$svc])
}
