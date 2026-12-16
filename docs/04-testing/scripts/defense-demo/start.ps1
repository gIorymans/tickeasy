# Starts the defense demo (README.md): kubectl access to the cluster, the local server, the browser.
#   powershell -ExecutionPolicy Bypass -File docs/04-testing/scripts/defense-demo/start.ps1
# Secrets come from the environment (for example user variables set once with
# [Environment]::SetEnvironmentVariable('SIGNOZ_API_KEY', '...', 'User')); anything missing is
# asked for and kept only in this window. Windows PowerShell 5.1 compatible. Keep this file ASCII-only.
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot

function Read-Secret([string]$prompt) {
    $secure = Read-Host -Prompt $prompt -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

# gcloud and gke-gcloud-auth-plugin (kubectl signs in to GKE with it).
$sdk = Join-Path $env:LOCALAPPDATA 'Google\Cloud SDK\google-cloud-sdk\bin'
if (Test-Path $sdk) { $env:PATH = "$sdk;$env:PATH" }
if (-not $env:KUBECTL) {
    $kubectl = Get-Command kubectl -ErrorAction SilentlyContinue
    $dockerKubectl = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin\kubectl.exe'
    if ($kubectl) { $env:KUBECTL = $kubectl.Source }
    elseif (Test-Path $dockerKubectl) { $env:KUBECTL = $dockerKubectl }
    else { throw 'kubectl not found. Install it or set KUBECTL.' }
}

Write-Host '==> Cluster credentials'
& gcloud container clusters get-credentials tickeasy --zone asia-southeast1-a --project tickeasy-prod-515715 --dns-endpoint
if ($LASTEXITCODE -ne 0) { throw 'gcloud get-credentials failed. Is production on (profile small or peak)?' }

if (-not $env:SIGNOZ_URL) { $env:SIGNOZ_URL = 'http://tickeasy-prod-signoz:8080' }
if (-not $env:SIGNOZ_API_KEY) { $env:SIGNOZ_API_KEY = Read-Secret 'SigNoz API key' }
if (-not $env:ADMIN_EMAIL) { $env:ADMIN_EMAIL = Read-Host -Prompt 'Tickeasy admin email (PLATFORM_ADMIN)' }
if (-not $env:ADMIN_PASSWORD) { $env:ADMIN_PASSWORD = Read-Secret 'Tickeasy admin password' }
if (-not $env:PORT) { $env:PORT = '4000' }

$url = "http://localhost:$($env:PORT)"
Write-Host "==> Demo server at $url (Ctrl+C to stop)"
Start-Job -ScriptBlock { param($u) Start-Sleep -Seconds 2; Start-Process $u } -ArgumentList $url | Out-Null
& node (Join-Path $here 'server.mjs')
