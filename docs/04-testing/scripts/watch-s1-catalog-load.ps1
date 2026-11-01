param(
  [Parameter(Mandatory = $true)][string]$OutputDirectory,
  [Parameter(Mandatory = $true)][string]$StopFile,
  [string]$GatewayMetricsUrl = 'http://localhost:8080/actuator/prometheus',
  [string]$CatalogMetricsUrl = 'http://localhost:8082/actuator/prometheus',
  [string]$OtlpEndpoint = 'http://tickeasy-dev:4318',
  [ValidatePattern('^[a-zA-Z0-9_.@-]*$')][string]$SshTarget = 'ubuntu@tickeasy-dev',
  [string]$RunId = 'manual',
  [string]$EnvironmentName = 'dev',
  [switch]$NoOtlp,
  [switch]$NoRemote,
  [ValidateRange(5, 60)][int]$IntervalSeconds = 10
)
$ErrorActionPreference = 'Stop'
if ($NoOtlp) { $OtlpEndpoint = '' }
if ($NoRemote) { $SshTarget = '' }
New-Item -ItemType Directory -Force $OutputDirectory | Out-Null
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class LoadtestHostMetrics {
    [StructLayout(LayoutKind.Sequential)]
    public struct Memory {
        public uint Length, Load;
        public ulong TotalPhysical, AvailablePhysical, TotalPageFile, AvailablePageFile;
        public ulong TotalVirtual, AvailableVirtual, AvailableExtendedVirtual;
    }
    [DllImport("kernel32.dll", SetLastError=true)]
    public static extern bool GlobalMemoryStatusEx(ref Memory memory);
    [DllImport("kernel32.dll", SetLastError=true)]
    public static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
}
'@
$sample = 0
$selected = '^(catalog_read_cache_total|process_cpu_usage|system_cpu_usage|system_cpu_count|process_uptime_seconds|process_start_time_seconds|jvm_memory_used_bytes|jvm_memory_max_bytes|jvm_gc_pause_seconds_(count|sum|max)|http_server_requests_seconds_(count|sum|max)|jvm_threads_live_threads)$'
function Append-Json($File, $Value) {
  $Value | ConvertTo-Json -Depth 20 -Compress | Add-Content -Encoding UTF8 (Join-Path $OutputDirectory $File)
}
function Report-Error($Source, $Message) { Append-Json 'monitor-errors.ndjson' @{utc=[DateTime]::UtcNow.ToString('o'); source=$Source; message=$Message} }
while (-not (Test-Path -LiteralPath $StopFile)) {
  $cycle = [Diagnostics.Stopwatch]::StartNew()
  $sample++
  $now = [DateTimeOffset]::UtcNow
  $nanos = [string]$now.ToUnixTimeMilliseconds() + '000000'
  foreach ($service in @(@{name='api-gateway';url=$GatewayMetricsUrl}, @{name='catalog-service';url=$CatalogMetricsUrl})) {
    try {
      $response = Invoke-WebRequest $service.url -UseBasicParsing -TimeoutSec 5
      $raw = if ($response.Content -is [byte[]]) {[Text.Encoding]::UTF8.GetString($response.Content)} else {[string]$response.Content}
      $raw | Set-Content -Encoding UTF8 (Join-Path $OutputDirectory "$sample-$($service.name).prom")
      $processStart = [regex]::Match($raw, '(?m)^process_start_time_seconds\s+(\S+)')
      if (-not $processStart.Success) { throw 'Missing process start time for cumulative metrics' }
      $startNanos = ([decimal]::Parse($processStart.Groups[1].Value, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture) * 1000000000).ToString('0', [Globalization.CultureInfo]::InvariantCulture)
      $groups = @{}
      foreach ($line in $raw -split "`n") {
        if ($line -notmatch '^(?<metric>[a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{(?<labels>[^}]+)\})?\s+(?<value>\S+)') { continue }
        $metric = $Matches.metric; $labels = [string]$Matches.labels; $valueText = $Matches.value
        if ($metric -notmatch $selected) { continue }
        $value = 0.0
        if (-not [double]::TryParse($valueText, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$value) -or [double]::IsInfinity($value) -or [double]::IsNaN($value)) { continue }
        $attributes = @([regex]::Matches($labels, '(\w+)="((?:\\.|[^"])*)"') | ForEach-Object {
          @{key=$_.Groups[1].Value; value=@{stringValue=[regex]::Unescape($_.Groups[2].Value)}}
        })
        if (-not $groups.ContainsKey($metric)) { $groups[$metric] = [Collections.Generic.List[object]]::new() }
        $groups[$metric].Add(@{attributes=$attributes; timeUnixNano=$nanos; asDouble=$value})
        Append-Json 'application-metrics.ndjson' @{utc=$now.ToString('o'); service=$service.name; metric=$metric; labels=$labels; value=$value}
      }
      if ($groups.Count -eq 0) { throw 'No selected application metrics found' }
      if ($OtlpEndpoint) {
        $metrics = @($groups.Keys | ForEach-Object {
          $points = @($groups[$_].ToArray())
          if ($_ -match '^(catalog_read_cache_total|http_server_requests_seconds_(count|sum)|jvm_gc_pause_seconds_(count|sum))$') {
            foreach ($point in $points) { $point.startTimeUnixNano = $startNanos }
            @{name=$_; sum=@{dataPoints=$points; aggregationTemporality=2; isMonotonic=$true}}
          } else { @{name=$_; gauge=@{dataPoints=$points}} }
        })
        $resource = @{attributes=@(@{key='service.name';value=@{stringValue=$service.name}},
          @{key='deployment.environment';value=@{stringValue=$EnvironmentName}},
          @{key='loadtest.run_id';value=@{stringValue=$RunId}})}
        $payload = @{resourceMetrics=@(@{resource=$resource; scopeMetrics=@(@{
          scope=@{name='tickeasy.loadtest.prometheus-snapshot'}; metrics=$metrics})})} | ConvertTo-Json -Depth 20 -Compress
        $result = Invoke-RestMethod "$($OtlpEndpoint.TrimEnd('/'))/v1/metrics" -Method Post -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -TimeoutSec 5
        if ($result.partialSuccess -and ([long]$result.partialSuccess.rejectedDataPoints -gt 0 -or $result.partialSuccess.errorMessage)) { throw "OTLP partial rejection: $($result | ConvertTo-Json -Compress)" }
        Append-Json 'otlp-deliveries.ndjson' @{utc=$now.ToString('o'); service=$service.name; metrics=$metrics.Count; status='accepted'}
      }
    } catch { Report-Error $service.name $_.Exception.Message }
  }
  try {
    $processes = @(Get-Process -Name java,k6 -ErrorAction SilentlyContinue | ForEach-Object {
      @{pid=$_.Id;name=$_.ProcessName;cpuSeconds=$_.CPU;workingSetBytes=$_.WorkingSet64;privateBytes=$_.PrivateMemorySize64}
    })
    Append-Json 'local-processes.ndjson' @{utc=$now.ToString('o');logicalProcessors=[Environment]::ProcessorCount;processes=$processes}
    $memory = New-Object LoadtestHostMetrics+Memory
    $memory.Length = [Runtime.InteropServices.Marshal]::SizeOf($memory)
    $idle = [long]0; $kernel = [long]0; $userTime = [long]0
    if (-not [LoadtestHostMetrics]::GlobalMemoryStatusEx([ref]$memory) -or -not [LoadtestHostMetrics]::GetSystemTimes([ref]$idle, [ref]$kernel, [ref]$userTime)) { throw 'Cannot read Windows host metrics' }
    Append-Json 'local-host.ndjson' @{utc=$now.ToString('o');totalPhysicalBytes=$memory.TotalPhysical;
      availablePhysicalBytes=$memory.AvailablePhysical;memoryLoadPercent=$memory.Load;
      idle100ns=$idle;kernel100ns=$kernel;user100ns=$userTime}
  } catch { Report-Error 'local-processes' $_.Exception.Message }
  if ($SshTarget) {
    try {
      $command = "date -u +%FT%TZ; head -n 1 /proc/stat; free -b; docker stats --no-stream --format '{{json .}}'"
      $output = & ssh -o BatchMode=yes -o ConnectTimeout=5 -o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o LogLevel=ERROR $SshTarget $command
      if ($LASTEXITCODE -ne 0) { throw 'Remote monitoring command failed' }
      Append-Json 'ec2-samples.ndjson' @{utc=$now.ToString('o');lines=@($output)}
    } catch { Report-Error 'ec2' $_.Exception.Message }
  }
  while (-not (Test-Path -LiteralPath $StopFile) -and $cycle.Elapsed.TotalSeconds -lt $IntervalSeconds) { Start-Sleep -Milliseconds 250 }
}
@{completedUtc=[DateTime]::UtcNow.ToString('o');samples=$sample} | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $OutputDirectory 'monitor-complete.json')
