param(
    [switch]$SimulateApiRestart
)

$ErrorActionPreference = "Continue"
Set-Location (Split-Path -Parent $PSScriptRoot)

$script:Failures = 0

function Write-Check {
    param(
        [string]$Name,
        [bool]$Passed,
        [string]$Details = ""
    )

    if ($Passed) {
        Write-Host "[PASS] $Name $Details" -ForegroundColor Green
    }
    else {
        Write-Host "[FAIL] $Name $Details" -ForegroundColor Red
        $script:Failures++
    }
}

function Test-HttpEndpoint {
    param(
        [string]$Name,
        [string]$Url
    )

    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 10
        Write-Check $Name ($response.StatusCode -eq 200) "HTTP $($response.StatusCode)"
    }
    catch {
        Write-Check $Name $false $_.Exception.Message
    }
}

Write-Host "`n===== ASSESSMENT 15 VERIFICATION =====" -ForegroundColor Cyan

$branch = git branch --show-current
Write-Check "Assessment branch" ($branch -eq "assessment/15-architecture-incident-response") $branch

Write-Check "Architecture document" (Test-Path .\ARCHITECTURE.md)
Write-Check "Incident response document" (Test-Path .\INCIDENT-RESPONSE.md)

$containers = @(
    "enterprisex-postgres",
    "enterprisex-api",
    "enterprisex-reporting",
    "enterprisex-web"
)

foreach ($name in $containers) {
    $health = docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' $name 2>$null
    Write-Check "$name health" ($health -eq "healthy") $health
}

Test-HttpEndpoint "API liveness" "http://localhost:4401/api/v1/health/live"
Test-HttpEndpoint "API readiness" "http://localhost:4401/api/v1/health/ready"
Test-HttpEndpoint "API metrics" "http://localhost:4401/api/v1/metrics"
Test-HttpEndpoint "Reporting health" "http://localhost:8011/health"
Test-HttpEndpoint "Reporting metrics" "http://localhost:8011/metrics"
Test-HttpEndpoint "Web application" "http://localhost:3300"
Test-HttpEndpoint "Prometheus health" "http://localhost:9090/-/healthy"

try {
    $targets = Invoke-RestMethod -Uri "http://localhost:9090/api/v1/targets" -TimeoutSec 10
    $active = @($targets.data.activeTargets)
    $up = @($active | Where-Object { $_.health -eq "up" })

    Write-Check "Prometheus targets configured" ($active.Count -ge 3) "$($active.Count) targets"
    Write-Check "Prometheus targets UP" ($up.Count -ge 3) "$($up.Count) targets UP"
}
catch {
    Write-Check "Prometheus targets API" $false $_.Exception.Message
}

if ($SimulateApiRestart) {
    Write-Host "`n===== API RESTART TEST =====" -ForegroundColor Yellow

    docker compose restart api

    if ($LASTEXITCODE -ne 0) {
        Write-Check "API restart" $false
    }
    else {
        $ready = $false

        for ($i = 1; $i -le 30; $i++) {
            Start-Sleep -Seconds 2

            try {
                $response = Invoke-WebRequest -Uri "http://localhost:4401/api/v1/health/ready" -UseBasicParsing -TimeoutSec 5
                if ($response.StatusCode -eq 200) {
                    $ready = $true
                    break
                }
            }
            catch {}
        }

        Write-Check "API recovered after restart" $ready
    }
}

Write-Host "`n===== SUMMARY =====" -ForegroundColor Cyan

if ($script:Failures -eq 0) {
    Write-Host "ALL CHECKS PASSED" -ForegroundColor Green
}
else {
    Write-Host "$($script:Failures) CHECKS FAILED" -ForegroundColor Red
}

Write-Host "`nVerification script finished." -ForegroundColor Cyan
