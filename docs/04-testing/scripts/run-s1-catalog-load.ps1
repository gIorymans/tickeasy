param(
  [ValidateSet('all', 'list', 'suggestions', 'detail')][string]$Endpoint = 'all',
  [ValidateSet('Smoke', 'Measure')][string]$Mode = 'Smoke',
  [ValidateRange(1, 2000)][int]$Rate = 10,
  [ValidateRange(1, 3600)][int]$DurationSeconds = 30,
  [ValidateRange(0, 600)][int]$WarmupSeconds = 0,
  [ValidateRange(0, 10000)][int]$PreAllocatedVUs = 0,
  [ValidateRange(0, 10000)][int]$MaxVUs = 0,
  [ValidateSet('uniform', 'hot')][string]$Distribution = 'uniform',
  [string]$BaseUrl = 'http://localhost:8080',
  [string]$DataFile = '.tools/catalog-load/data.json',
  [string]$K6Path = '.tools/k6/k6-v2.3.0-windows-amd64/k6.exe',
  [string]$ResultsDirectory = '.tools/catalog-load/results',
  [string]$EnvironmentName = 'dev',
  [string]$GatewayMetricsUrl = 'http://localhost:8080/actuator/prometheus',
  [string]$CatalogMetricsUrl = 'http://localhost:8082/actuator/prometheus',
  [string]$OtlpEndpoint = 'http://tickeasy-dev:4318',
  [ValidatePattern('^[a-zA-Z0-9_.@-]*$')][string]$SshTarget = 'ubuntu@tickeasy-dev',
  [switch]$RawMetrics,
  [switch]$NoMonitoring
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
function Absolute-Path([string]$Path) {
  if ([IO.Path]::IsPathRooted($Path)) { return [IO.Path]::GetFullPath($Path) }
  return [IO.Path]::GetFullPath((Join-Path $root $Path))
}
$DataFile = Absolute-Path $DataFile; $K6Path = Absolute-Path $K6Path
$ResultsDirectory = Absolute-Path $ResultsDirectory
if (-not (Test-Path -LiteralPath $K6Path)) { throw "Missing k6: $K6Path" }
$base = [Uri]$BaseUrl
if (-not $base.IsAbsoluteUri -or $base.Scheme -notin @('http', 'https') -or $base.UserInfo -or $base.Query) { throw 'BASE_URL must be an HTTP(S) URL without credentials or query' }
$data = Get-Content -Raw -Encoding UTF8 $DataFile | ConvertFrom-Json
if ($data.fixture -ne 's1-catalog-load-v1' -or $data.publicEvents.Count -lt 1) { throw 'Invalid seed manifest' }
if ($PreAllocatedVUs -eq 0) { $PreAllocatedVUs = [Math]::Max(20, [Math]::Ceiling($Rate * 0.5)) }
if ($MaxVUs -eq 0) { $MaxVUs = [Math]::Max(40, $Rate * 2) }
if ($MaxVUs -lt $PreAllocatedVUs) { throw 'MaxVUs must be >= PreAllocatedVUs' }
$runId = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ') + '-' + [Guid]::NewGuid().ToString('N').Substring(0, 6)
$runDirectory = Join-Path $ResultsDirectory $runId
New-Item -ItemType Directory -Force $runDirectory | Out-Null
Copy-Item -LiteralPath $DataFile -Destination (Join-Path $runDirectory 'data.json')
$DataFile = Join-Path $runDirectory 'data.json'
$version = (& $K6Path version | Out-String).Trim()
$ErrorActionPreference = 'Continue'
$commit = (& git -C $root rev-parse HEAD 2>$null | Out-String).Trim()
$dirty = @(& git -C $root status --porcelain 2>$null)
$ErrorActionPreference = 'Stop'
$metadata = @{runId=$runId;startedUtc=[DateTime]::UtcNow.ToString('o');baseUrl=$BaseUrl;endpoint=$Endpoint;
  mode=$Mode;rate=$Rate;durationSeconds=$DurationSeconds;warmupSeconds=$WarmupSeconds;distribution=$Distribution;
  preAllocatedVUs=$PreAllocatedVUs;maxVUs=$MaxVUs;k6=$version;environment=$EnvironmentName;commit=$commit;
  workingTreeDirty=($dirty.Count -gt 0);fixtureSha256=(Get-FileHash -Algorithm SHA256 $DataFile).Hash;
  generatorLogicalProcessors=[Environment]::ProcessorCount;monitoring=(-not $NoMonitoring);
  gatewayMetricsUrl=$GatewayMetricsUrl;catalogMetricsUrl=$CatalogMetricsUrl;otlpEndpoint=$OtlpEndpoint;sshTarget=$SshTarget;
  cacheState='Existing cache; readiness requests can warm a subset. No flush performed.'}
$metadata | ConvertTo-Json -Depth 8 | Set-Content -Encoding UTF8 (Join-Path $runDirectory 'environment.json')
$scriptPath = Join-Path $runDirectory 'script.js'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 's1-catalog-load.js') -Destination $scriptPath
$monitorScriptPath = Join-Path $runDirectory 'monitor.ps1'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'watch-s1-catalog-load.ps1') -Destination $monitorScriptPath
# Readiness runs outside k6, so no setup traffic enters the measured latency distribution.
$ready = Invoke-RestMethod "$($BaseUrl.TrimEnd('/'))/api/v1/events?q=loadtests1&size=1" -TimeoutSec 10
if (-not $ready.success -or $ready.data.totalElements -ne $data.publicEvents.Count) { throw 'Seed/search count mismatch. Run prepare first; results metadata retained.' }
$endpoints = if ($Endpoint -eq 'all') { @('list', 'suggestions', 'detail') } else { @($Endpoint) }
$results = @()
function Run-K6([string]$Name, [string]$Folder, [int]$Seconds, [int]$TargetRate, [string]$RunMode) {
  New-Item -ItemType Directory -Force $Folder | Out-Null
  $arguments = @('run', '--summary-trend-stats=avg,min,med,p(95),p(99),max',
    "--summary-export=$Folder/summary.json", '-e', "BASE_URL=$BaseUrl", '-e', "DATA_FILE=$DataFile",
    '-e', "ENDPOINT=$Name", '-e', "TARGET_RPS=$TargetRate", '-e', "DURATION_SECONDS=$Seconds",
    '-e', "MODE=$RunMode", '-e', "DISTRIBUTION=$Distribution", '-e', "RUN_ID=$runId-$Name",
    '-e', "ENVIRONMENT=$EnvironmentName", '-e', "PREALLOCATED_VUS=$PreAllocatedVUs", '-e', "MAX_VUS=$MaxVUs")
  if ($RawMetrics) { $arguments += @('--out', "json=$Folder/metrics.json.gz") }
  $arguments += $scriptPath
  $dashboardVariables = @('K6_WEB_DASHBOARD', 'K6_WEB_DASHBOARD_PORT', 'K6_WEB_DASHBOARD_EXPORT', 'K6_WEB_DASHBOARD_PERIOD')
  $saved = @{}
  foreach ($key in $dashboardVariables) { $saved[$key] = [Environment]::GetEnvironmentVariable($key, 'Process') }
  try {
    $env:K6_WEB_DASHBOARD = 'true'; $env:K6_WEB_DASHBOARD_PORT = '-1'
    $env:K6_WEB_DASHBOARD_PERIOD = '5s'; $env:K6_WEB_DASHBOARD_EXPORT = Join-Path $Folder 'report.html'
    $ErrorActionPreference = 'Continue'
    & $K6Path @arguments 2>&1 | Tee-Object -FilePath (Join-Path $Folder 'console.log') | Out-Host
    $ErrorActionPreference = 'Stop'
    return $LASTEXITCODE
  } finally { foreach ($key in $dashboardVariables) { [Environment]::SetEnvironmentVariable($key, $saved[$key], 'Process') } }
}
foreach ($name in $endpoints) {
  $folder = Join-Path $runDirectory $name
  New-Item -ItemType Directory -Force $folder | Out-Null
  $stopFile = Join-Path $folder 'stop-monitor'
  $monitor = $null
  try {
    if (-not $NoMonitoring) {
      $monitorArguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$monitorScriptPath`"",
        '-OutputDirectory', "`"$(Join-Path $folder 'monitor')`"", '-StopFile', "`"$stopFile`"",
        '-GatewayMetricsUrl', "`"$GatewayMetricsUrl`"", '-CatalogMetricsUrl', "`"$CatalogMetricsUrl`"",
        '-RunId', "$runId-$name", '-EnvironmentName', "`"$EnvironmentName`"")
      if ($OtlpEndpoint) { $monitorArguments += @('-OtlpEndpoint', "`"$OtlpEndpoint`"") } else { $monitorArguments += '-NoOtlp' }
      if ($SshTarget) { $monitorArguments += @('-SshTarget', "`"$SshTarget`"") } else { $monitorArguments += '-NoRemote' }
      $monitor = Start-Process powershell -ArgumentList $monitorArguments -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $folder 'monitor-stdout.log') -RedirectStandardError (Join-Path $folder 'monitor-stderr.log')
    }
    if ($WarmupSeconds -gt 0) {
      $warmupCode = Run-K6 $name (Join-Path $folder 'warmup') $WarmupSeconds ([Math]::Min($Rate, 100)) 'Smoke'
      if ($warmupCode -ne 0) { throw "Warmup failed for $name; no measurement started" }
    }
    $started = [DateTime]::UtcNow.ToString('o')
    $exitCode = Run-K6 $name (Join-Path $folder 'measurement') $DurationSeconds $Rate $Mode
    $summaryFile = Join-Path $folder 'measurement/summary.json'
    if (-not (Test-Path -LiteralPath $summaryFile)) { throw "k6 did not produce a summary (exit=$exitCode); inspect measurement/console.log" }
    $summary = Get-Content -Raw -Encoding UTF8 $summaryFile | ConvertFrom-Json
    $metrics = $summary.metrics
    $results += [pscustomobject]@{endpoint=$name;mode=$Mode;startedUtc=$started;endedUtc=[DateTime]::UtcNow.ToString('o');
      targetRps=$Rate;durationSeconds=$DurationSeconds;requestStarts=$metrics.request_starts.count;
      scheduledWindowRps=($metrics.request_starts.count / $DurationSeconds);completedRequests=$metrics.http_reqs.count;
      successfulRequests=$metrics.successful_requests.count;successfulPerScheduledSecond=($metrics.successful_requests.count / $DurationSeconds);
      completedRpsIncludingDrain=$metrics.http_reqs.rate;
      droppedIterations=$metrics.dropped_iterations.count;p50Ms=$metrics.http_req_duration.med;
      p95Ms=$metrics.http_req_duration.'p(95)';p99Ms=$metrics.http_req_duration.'p(99)';
      httpFailureRate=$metrics.http_req_failed.value;validResponseRate=$metrics.valid_responses.value;
      exitCode=$exitCode;nfr01ThresholdsMet=($Mode -eq 'Measure' -and $Rate -eq 1000 -and $exitCode -eq 0)}
  } catch {
    @{endpoint=$name;utc=[DateTime]::UtcNow.ToString('o');message=$_.Exception.Message} |
      ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $folder 'failure.json')
    throw
  } finally {
    if ($monitor) {
      New-Item -ItemType File -Path $stopFile -Force | Out-Null
      if (-not $monitor.WaitForExit(30000)) { Stop-Process -Id $monitor.Id; Write-Warning 'Monitor did not stop gracefully; inspect artifacts.' }
    }
  }
  if ($results.Count -gt 0) {
    $results[-1] | Add-Member -NotePropertyName monitoringComplete -NotePropertyValue (
      (-not $NoMonitoring) -and (Test-Path (Join-Path $folder 'monitor/monitor-complete.json')) -and
      (-not (Test-Path (Join-Path $folder 'monitor/monitor-errors.ndjson')))) -Force
    # Save after every endpoint so partial runs remain reviewable if a later endpoint fails.
    $results | ConvertTo-Json -Depth 8 | Set-Content -Encoding UTF8 (Join-Path $runDirectory 'results.json')
    $results | Export-Csv -NoTypeInformation -Encoding UTF8 (Join-Path $runDirectory 'results.csv')
  }
}
$results | ConvertTo-Json -Depth 8 | Set-Content -Encoding UTF8 (Join-Path $runDirectory 'results.json')
$results | Export-Csv -NoTypeInformation -Encoding UTF8 (Join-Path $runDirectory 'results.csv')
$results | Format-Table endpoint,targetRps,scheduledWindowRps,p95Ms,p99Ms,exitCode,monitoringComplete,nfr01ThresholdsMet | Out-Host
Write-Host "Results: $runDirectory"
if (@($results | Where-Object {$_.exitCode -ne 0}).Count -gt 0) { exit 1 }
