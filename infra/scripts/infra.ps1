# Orchestrates the dev server lifecycle. Called by Taskfile.yml; run `task --list` for the commands.
# Windows PowerShell 5.1 compatible. Keep this file ASCII-only.
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet('up', 'deploy', 'stop', 'start', 'destroy', 'status', 'ssh', 'logs', 'secrets')]
    [string]$Action,

    [Parameter(Position = 1, ValueFromRemainingArguments = $true)]
    [string[]]$Rest,

    # Skip the confirmation prompt of `destroy`.
    [switch]$Yes
)

# PowerShell 5.1 turns any stderr line of a native command into an error record, so
# exit codes are checked by hand instead of using -ErrorAction Stop.
$ErrorActionPreference = 'Continue'

# Pick up PATH changes (e.g. a tool installed after this terminal was opened).
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')

$InfraDir = Split-Path $PSScriptRoot -Parent
$TfDir = Join-Path $InfraDir 'terraform'
$Hostname = 'tickeasy-dev'
$Tag = 'tag:dev-server'
$Remote = "ubuntu@$Hostname"
$RemoteDir = '/opt/tickeasy'
$AwsArgs = @('--profile', 'tickeasy-terraform', '--region', 'ap-southeast-1')

# The server's host key changes every time it is rebuilt, and the tailnet already
# authenticates both ends, so host key checking would only get in the way.
$SshOpts = @('-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=no', '-o', 'UserKnownHostsFile=NUL', '-o', 'LogLevel=ERROR', '-o', 'ConnectTimeout=15')

function Step($message) { Write-Host "==> $message" -ForegroundColor Cyan }

function Fail($message) {
    Write-Host "ERROR: $message" -ForegroundColor Red
    exit 1
}

function Invoke-Tofu {
    & tofu "-chdir=$TfDir" @args
    if ($LASTEXITCODE -ne 0) { Fail "tofu $($args -join ' ') failed" }
}

# Prints the remote output and returns only the exit code.
function Invoke-Remote([string]$command) {
    & ssh @SshOpts $Remote $command | Out-Host
    return $LASTEXITCODE
}

function Get-InstanceId {
    $id = & tofu "-chdir=$TfDir" output -raw instance_id 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $id) { return $null }
    return $id
}

function Test-HasServer {
    $state = & tofu "-chdir=$TfDir" state list 2>$null
    return [bool]($state -match '^aws_instance\.dev$')
}

function Wait-ServerReady {
    Step "Waiting for $Hostname to join the tailnet and finish first boot"
    $deadline = (Get-Date).AddMinutes(15)
    while ($true) {
        & ssh @SshOpts $Remote 'true' 2>$null
        if ($LASTEXITCODE -eq 0) { break }
        if ((Get-Date) -gt $deadline) { Fail "$Hostname did not become reachable within 15 minutes" }
        Start-Sleep -Seconds 10
    }
    $null = Invoke-Remote 'cloud-init status --wait'
    $code = Invoke-Remote 'test -f /var/log/tickeasy-bootstrap.done'
    if ($code -ne 0) { Fail 'first-boot setup did not finish; check /var/log/cloud-init-output.log on the server' }
}

function Publish-Compose {
    Step 'Pushing compose files and starting containers'
    $tar = Join-Path $env:TEMP 'tickeasy-deploy.tar'
    # .env stays on the server: it holds the generated passwords.
    & tar -cf $tar --exclude=.env -C $InfraDir compose scripts
    if ($LASTEXITCODE -ne 0) { Fail 'could not create deploy archive' }
    & scp @SshOpts $tar "${Remote}:/tmp/tickeasy-deploy.tar"
    if ($LASTEXITCODE -ne 0) { Fail 'could not copy deploy archive to the server' }
    Remove-Item $tar -ErrorAction SilentlyContinue
    $code = Invoke-Remote "mkdir -p $RemoteDir && tar -xf /tmp/tickeasy-deploy.tar -C $RemoteDir && rm /tmp/tickeasy-deploy.tar && cd $RemoteDir/compose && docker compose up -d --wait --wait-timeout 900 --remove-orphans"
    if ($code -ne 0) { Fail 'docker compose up failed on the server (see output above)' }
    $null = Invoke-Remote "bash $RemoteDir/scripts/init-data.sh"
}

# The Tailscale provider cannot delete devices, so a destroyed server would linger as an
# offline node and the next one would be renamed tickeasy-dev-1.
function Remove-StaleTailscaleNodes {
    try {
        $file = Join-Path $TfDir 'secrets.auto.tfvars'
        $text = Get-Content $file -Raw
        $id = [regex]::Match($text, 'tailscale_oauth_client_id\s*=\s*"([^"]+)"').Groups[1].Value
        $secret = [regex]::Match($text, 'tailscale_oauth_client_secret\s*=\s*"([^"]+)"').Groups[1].Value
        $body = @{ client_id = $id; client_secret = $secret; grant_type = 'client_credentials' }
        $token = (Invoke-RestMethod -Method Post -Uri 'https://api.tailscale.com/api/v2/oauth/token' -Body $body).access_token
        $headers = @{ Authorization = "Bearer $token" }
        $devices = (Invoke-RestMethod -Headers $headers -Uri 'https://api.tailscale.com/api/v2/tailnet/-/devices').devices
        foreach ($d in @($devices | Where-Object { $_.hostname -eq $Hostname -and ($_.tags -contains $Tag) })) {
            Invoke-RestMethod -Method Delete -Headers $headers -Uri ("https://api.tailscale.com/api/v2/device/" + $d.id) | Out-Null
            Write-Host "Removed stale Tailscale node $($d.name)"
        }
    }
    catch {
        Write-Warning "Could not clean up Tailscale nodes: $($_.Exception.Message). Remove old '$Hostname' machines in the admin console."
    }
}

function Show-Endpoints {
    Write-Host ''
    Write-Host "Server: $Hostname (reachable only over Tailscale)" -ForegroundColor Green
    Write-Host "  Grafana        http://${Hostname}:3000"
    Write-Host "  Kibana         http://${Hostname}:5601"
    Write-Host "  MinIO console  http://${Hostname}:9001"
    Write-Host "  Postgres ${Hostname}:5432  Mongo ${Hostname}:27017  Redis ${Hostname}:6379"
    Write-Host "  Kafka          ${Hostname}:9094   Elasticsearch http://${Hostname}:9200   Logstash ${Hostname}:5000"
    Write-Host '  Passwords: task secrets'
}

switch ($Action) {
    'up' {
        $hadServer = Test-HasServer
        if (-not $hadServer) {
            Step 'Removing stale Tailscale nodes'
            Remove-StaleTailscaleNodes
        }
        Step 'Provisioning with OpenTofu'
        Invoke-Tofu init -input=false
        Invoke-Tofu apply -auto-approve -input=false
        Wait-ServerReady
        Publish-Compose
        Show-Endpoints
    }
    'deploy' {
        if (-not (Test-HasServer)) { Fail 'No server yet. Run: task up' }
        Wait-ServerReady
        Publish-Compose
        Show-Endpoints
    }
    'stop' {
        $id = Get-InstanceId
        if (-not $id) { Fail 'No server in the state. Nothing to stop.' }
        Step 'Stopping containers cleanly'
        $null = Invoke-Remote "cd $RemoteDir/compose && docker compose stop"
        Step "Stopping instance $id (compute billing stops, disks are kept)"
        & aws ec2 stop-instances @AwsArgs --instance-ids $id | Out-Null
        & aws ec2 wait instance-stopped @AwsArgs --instance-ids $id
        Write-Host 'Stopped.' -ForegroundColor Green
    }
    'start' {
        $id = Get-InstanceId
        if (-not $id) { Fail 'No server in the state. Run: task up' }
        Step "Starting instance $id"
        & aws ec2 start-instances @AwsArgs --instance-ids $id | Out-Null
        & aws ec2 wait instance-running @AwsArgs --instance-ids $id
        Wait-ServerReady
        Step 'Waiting for containers (they restart on their own)'
        $null = Invoke-Remote "cd $RemoteDir/compose && docker compose up -d --wait --wait-timeout 900"
        Show-Endpoints
    }
    'destroy' {
        if (-not (Test-HasServer)) { Fail 'No server in the state. Nothing to destroy.' }
        if (-not $Yes) {
            Write-Host 'This DELETES the server, its disks and every piece of data on them.' -ForegroundColor Yellow
            $answer = Read-Host "Type 'destroy' to continue"
            if ($answer -ne 'destroy') { Fail 'Aborted.' }
        }
        Step 'Destroying with OpenTofu'
        Invoke-Tofu destroy -auto-approve -input=false
        Step 'Removing the Tailscale node'
        Remove-StaleTailscaleNodes
        Write-Host 'Destroyed.' -ForegroundColor Green
    }
    'status' {
        $id = Get-InstanceId
        if (-not $id) { Write-Host 'No server.'; break }
        $state = & aws ec2 describe-instances @AwsArgs --instance-ids $id --query 'Reservations[0].Instances[0].State.Name' --output text
        Write-Host "Instance $id : $state"
        if ($state -eq 'running') {
            & ssh @SshOpts $Remote "cd $RemoteDir/compose && docker compose ps -a --format 'table {{.Service}}\t{{.Status}}'"
        }
    }
    'ssh' {
        & ssh @SshOpts -t $Remote
    }
    'logs' {
        $service = ($Rest -join ' ')
        & ssh @SshOpts -t $Remote "cd $RemoteDir/compose && docker compose logs -f --tail 100 $service"
    }
    'secrets' {
        $json = & tofu "-chdir=$TfDir" output -json passwords
        if ($LASTEXITCODE -ne 0) { Fail 'No credentials in the state. Run: task up' }
        $json | ConvertFrom-Json | Format-List
    }
}
