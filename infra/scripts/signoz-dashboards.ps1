# Creates or updates the Tickeasy SigNoz dashboards from infra/signoz/dashboards/*.json, matched
# by display name (spec.display.name). Safe to re-run. Called by `task signoz:dashboards`.
# Settings (SIGNOZ_URL, SIGNOZ_API_KEY) come from the environment or the repository .env.
# Windows PowerShell 5.1 compatible. Keep this file ASCII-only.
$ErrorActionPreference = 'Stop'

$RepoDir = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$DashboardDir = Join-Path $RepoDir 'infra/signoz/dashboards'

function Get-Setting([string]$name, [string]$default = '') {
    $value = [Environment]::GetEnvironmentVariable($name)
    $envFile = Join-Path $RepoDir '.env'
    if (-not $value -and (Test-Path $envFile)) {
        foreach ($line in Get-Content $envFile) {
            if ($line -match "^\s*$name\s*=(.*)$") { $value = $Matches[1].Trim() }
        }
    }
    if ($value) { return $value }
    if ($default) { return $default }
    throw "$name is not set. See .env.example."
}

$SignozUrl = (Get-Setting 'SIGNOZ_URL' 'http://tickeasy-dev:8080').TrimEnd('/')
$ApiKey = Get-Setting 'SIGNOZ_API_KEY'
if ($ApiKey -match 'CHANGE_ME') { throw 'Replace SIGNOZ_API_KEY in .env first.' }

function Invoke-Signoz([string]$method, [string]$path, [byte[]]$body = $null) {
    $request = @{
        Method = $method
        Uri = "$SignozUrl$path"
        Headers = @{ 'SIGNOZ-API-KEY' = $ApiKey }
        TimeoutSec = 30
    }
    if ($null -ne $body) {
        $request.ContentType = 'application/json; charset=utf-8'
        $request.Body = $body
    }
    # Windows PowerShell 5.1 decodes a response without a charset as ISO-8859-1, which garbles
    # Vietnamese titles so no existing dashboard matched and every run created new copies.
    $response = Invoke-WebRequest @request -UseBasicParsing
    $text = [Text.Encoding]::UTF8.GetString($response.RawContentStream.ToArray())
    if (-not $text) { return $null }
    return $text | ConvertFrom-Json
}

try {
    # List items carry id, name (the slug SigNoz generated) and spec.display.name.
    $existing = @((Invoke-Signoz GET '/api/v2/dashboards?limit=200').data.dashboards)
    $files = Get-ChildItem -Path $DashboardDir -Filter '*.json' | Sort-Object Name
    if (-not $files) { throw "No dashboard JSON in $DashboardDir" }
    foreach ($file in $files) {
        $text = [Text.Encoding]::UTF8.GetString([IO.File]::ReadAllBytes($file.FullName))
        $dashboard = $text | ConvertFrom-Json
        $title = $dashboard.spec.display.name
        $match = $existing | Where-Object { $_.spec.display.name -eq $title } | Select-Object -First 1
        if ($match) {
            # PUT rejects generateName and requires the existing slug in name.
            $dashboard.PSObject.Properties.Remove('generateName')
            $dashboard.PSObject.Properties.Remove('name')
            $dashboard | Add-Member -NotePropertyName name -NotePropertyValue $match.name
            $body = [Text.Encoding]::UTF8.GetBytes(($dashboard | ConvertTo-Json -Depth 100 -Compress))
            $null = Invoke-Signoz PUT "/api/v2/dashboards/$($match.id)" $body
            Write-Host "Updated dashboard $($file.Name) (id $($match.id))"
        } else {
            $null = Invoke-Signoz POST '/api/v2/dashboards' ([Text.Encoding]::UTF8.GetBytes($text))
            Write-Host "Created dashboard $($file.Name)"
        }
    }
} catch {
    $detail = if ($_.ErrorDetails) { $_.ErrorDetails.Message } else { $_.Exception.Message }
    Write-Host "SigNoz request failed: $detail" -ForegroundColor Red
    exit 1
}
