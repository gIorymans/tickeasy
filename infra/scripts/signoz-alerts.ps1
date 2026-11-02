# Creates or updates the SigNoz webhook channel and the waiting room alert rules. Safe to re-run.
# Settings come from the environment or the repository .env. Called by `task signoz:alerts`.
# Windows PowerShell 5.1 compatible. Keep this file ASCII-only.
$ErrorActionPreference = 'Stop'

$RepoDir = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$RulesFile = Join-Path $RepoDir 'infra/signoz/alerts/waiting-room-rules.json'
$ChannelName = 'tickeasy-waiting-room'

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
$WebhookUrl = Get-Setting 'WAITING_ROOM_WEBHOOK_URL'
$WebhookSecret = Get-Setting 'WAITING_ROOM_WEBHOOK_SECRET'
foreach ($value in @($ApiKey, $WebhookUrl, $WebhookSecret)) {
    if ($value -match 'CHANGE_ME') { throw 'Replace the CHANGE_ME values in .env first.' }
}

function Invoke-Signoz([string]$method, [string]$path, $body = $null) {
    $request = @{
        Method = $method
        Uri = "$SignozUrl$path"
        Headers = @{ 'SIGNOZ-API-KEY' = $ApiKey }
        TimeoutSec = 30
    }
    if ($null -ne $body) {
        $request.ContentType = 'application/json'
        $request.Body = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 20 -Compress))
    }
    return Invoke-RestMethod @request
}

function Set-Channel {
    $config = @{
        kind = 'webhook'
        spec = @{ url = $WebhookUrl; bearerToken = $WebhookSecret; sendResolved = $true }
    }
    $existing = @((Invoke-Signoz GET '/api/v2/notification_channels?kind=webhook&limit=200').data.channels) |
        Where-Object { $_.name -eq $ChannelName } | Select-Object -First 1
    if ($existing) {
        $null = Invoke-Signoz PUT "/api/v2/notification_channels/$($existing.id)" @{ config = $config }
        Write-Host "Updated channel $ChannelName"
    } else {
        # Rules reference a channel by display name, which defaults to name when omitted.
        $null = Invoke-Signoz POST '/api/v2/notification_channels' @{ name = $ChannelName; config = $config }
        Write-Host "Created channel $ChannelName"
    }
}

function New-RuleBody($rule) {
    return @{
        alert = $rule.alert
        alertType = 'METRIC_BASED_ALERT'
        ruleType = 'promql_rule'
        description = $rule.description
        version = 'v5'
        schemaVersion = 'v2alpha1'
        labels = @{ severity = 'critical'; team = 'tickeasy'; purpose = 'waiting-room' }
        annotations = @{
            summary = $rule.alert
            description = "$($rule.description) Current value: {{`$value}}"
        }
        condition = @{
            compositeQuery = @{
                queryType = 'promql'
                panelType = 'graph'
                queries = @(@{
                    type = 'promql'
                    spec = @{ name = 'A'; query = $rule.query; disabled = $false }
                })
            }
            selectedQueryName = 'A'
            thresholds = @{
                kind = 'basic'
                # op 1 = above, matchType 2 = for the whole evaluation window.
                spec = @(@{
                    name = 'critical'
                    target = $rule.target
                    op = '1'
                    matchType = '2'
                    channels = @($ChannelName)
                })
            }
        }
        evaluation = @{
            kind = 'rolling'
            spec = @{ evalWindow = $rule.evalWindow; frequency = '15s' }
        }
        # Renotifying refreshes the alert in the Gateway before WAITING_ROOM_ALERT_EXPIRY ends it.
        notificationSettings = @{
            usePolicy = $false
            renotify = @{ enabled = $true; interval = '1h'; alertStates = @('firing') }
        }
    }
}

function Set-Rules {
    $rules = Get-Content $RulesFile -Raw -Encoding UTF8 | ConvertFrom-Json
    $existing = @((Invoke-Signoz GET '/api/v2/rules').data)
    foreach ($rule in $rules) {
        $body = New-RuleBody $rule
        $match = $existing | Where-Object { $_.alert -eq $rule.alert } | Select-Object -First 1
        if ($match) {
            $null = Invoke-Signoz PUT "/api/v2/rules/$($match.id)" $body
            Write-Host "Updated rule $($rule.alert)"
        } else {
            $null = Invoke-Signoz POST '/api/v2/rules' $body
            Write-Host "Created rule $($rule.alert)"
        }
    }
}

try {
    Set-Channel
    Set-Rules
} catch {
    $detail = if ($_.ErrorDetails) { $_.ErrorDetails.Message } else { $_.Exception.Message }
    Write-Host "SigNoz request failed: $detail" -ForegroundColor Red
    exit 1
}
