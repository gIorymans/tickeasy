param(
  [ValidateSet('seed', 'cleanup')][string]$Action = 'seed',
  [ValidateRange(100, 10000)][int]$Count = 1000,
  [ValidatePattern('^\d{4}-\d{2}-\d{2}$')][string]$SeedDate = [DateTime]::UtcNow.ToString('yyyy-MM-dd'),
  [ValidatePattern('^[a-zA-Z0-9_.@-]+$')][string]$SshTarget = 'ubuntu@tickeasy-dev',
  [ValidatePattern('^[a-zA-Z0-9_.-]+$')][string]$Container = 'tickeasy-infra-mongodb-1',
  [string]$DataFile = '.tools/catalog-load/data.json',
  [string]$BaseUrl = 'http://localhost:8080',
  [ValidateRange(10, 600)][int]$SyncTimeoutSeconds = 180
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
if (-not [IO.Path]::IsPathRooted($DataFile)) { $DataFile = Join-Path $root $DataFile }
New-Item -ItemType Directory -Force (Split-Path $DataFile -Parent) | Out-Null
$token = [Guid]::NewGuid().ToString('N')
$remoteFile = "/tmp/tickeasy-load-$token.js"
$remoteManifest = "/tmp/tickeasy-load-$token.json"
$sshOptions = @('-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'StrictHostKeyChecking=no',
  '-o', 'UserKnownHostsFile=NUL', '-o', 'LogLevel=ERROR')
function Invoke-Remote([string]$Script) {
  $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Script.Replace("`r", '')))
  & ssh @sshOptions $SshTarget "echo $encoded | base64 -d | bash"
  if ($LASTEXITCODE -ne 0) { throw 'Remote fixture operation failed' }
}
& scp @sshOptions (Join-Path $PSScriptRoot 'seed-s1-catalog-load.js') "${SshTarget}:$remoteFile"
if ($LASTEXITCODE -ne 0) { throw 'Cannot upload seed script' }
try {
  Invoke-Remote @"
set -eu
docker cp '$remoteFile' '${Container}:$remoteFile'
docker exec -e LOAD_SEED_ACTION='$Action' -e LOAD_EVENT_COUNT='$Count' -e LOAD_SEED_DATE='$SeedDate' -e LOAD_MANIFEST_PATH='$remoteManifest' '$Container' bash -c 'mongosh --quiet -u "`$MONGO_INITDB_ROOT_USERNAME" -p "`$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin catalog "$remoteFile"'
"@
  if ($Action -eq 'cleanup') { Write-Host 'Fixture removed; allow search synchronization and cache TTL to complete.'; return }
  Invoke-Remote "set -eu`ndocker cp '${Container}:$remoteManifest' '$remoteManifest'"
  & scp @sshOptions "${SshTarget}:$remoteManifest" $DataFile
  if ($LASTEXITCODE -ne 0) { throw 'Cannot download manifest' }
  $data = Get-Content -Raw -Encoding UTF8 $DataFile | ConvertFrom-Json
  $deadline = [DateTime]::UtcNow.AddSeconds($SyncTimeoutSeconds)
  $ready = $false
  do {
    try {
      $response = Invoke-RestMethod "$($BaseUrl.TrimEnd('/'))/api/v1/events?q=loadtests1&size=1" -TimeoutSec 10
      $ready = $response.success -and $response.data.totalElements -eq $data.publicEvents.Count
    } catch { Write-Host 'Waiting for Gateway/search...' }
    if (-not $ready) { Start-Sleep -Seconds 5 }
  } until ($ready -or [DateTime]::UtcNow -ge $deadline)
  if (-not $ready) { throw "Search is not ready; expected $($data.publicEvents.Count) public events. Manifest retained: $DataFile" }
  foreach ($case in $data.listCases) {
    $response = Invoke-RestMethod "$($BaseUrl.TrimEnd('/'))/api/v1/events?$($case.query)" -TimeoutSec 10
    if (-not $response.success -or $response.data.totalElements -ne $case.expectedTotal) { throw "Filter readiness failed: $($case.query)" }
  }
  foreach ($query in $data.suggestions) {
    $response = Invoke-RestMethod "$($BaseUrl.TrimEnd('/'))/api/v1/events/suggestions?q=$([Uri]::EscapeDataString($query))" -TimeoutSec 10
    if (-not $response.success -or @($response.data).Count -eq 0) { throw "Suggestions not ready: $query" }
  }
  foreach ($event in @($data.publicEvents[0], $data.publicEvents[-1])) {
    $response = Invoke-RestMethod "$($BaseUrl.TrimEnd('/'))/api/v1/events/$($event.slug)" -TimeoutSec 10
    if (-not $response.success -or $response.data.id -ne $event.id) { throw 'Detail readiness failed' }
  }
  $draft = $data.excludedSlugs | Where-Object {$_.reason -eq 'draft'} | Select-Object -First 1
  $draftStatus = 200
  try { Invoke-RestMethod "$($BaseUrl.TrimEnd('/'))/api/v1/events/$($draft.slug)" -TimeoutSec 10 | Out-Null }
  catch {
    if (-not $_.Exception.Response) { throw }
    $draftStatus = [int]$_.Exception.Response.StatusCode
  }
  if ($draftStatus -ne 404) { throw 'Draft fixture is unexpectedly public' }
  Write-Host "Ready: $Count events; $($data.publicEvents.Count) public/upcoming; manifest $DataFile"
} finally {
  # Only remove this invocation's temporary scripts/manifests, never database or cache files.
  Invoke-Remote "docker exec '$Container' rm -f '$remoteFile' '$remoteManifest'; rm -f '$remoteFile' '$remoteManifest'"
}
