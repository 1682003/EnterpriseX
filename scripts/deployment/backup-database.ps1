param(
    [string]$BackupDirectory = ".\backups"
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $root

docker compose ps postgres
if ($LASTEXITCODE -ne 0) { throw "PostgreSQL container is unavailable." }

$directory = Join-Path $root $BackupDirectory
New-Item -ItemType Directory -Force $directory | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$containerFile = "/tmp/enterprisex-backup-$timestamp.dump"
$hostFile = Join-Path $directory "enterprisex-$timestamp.dump"

try {
    Write-Host "Creating PostgreSQL custom-format backup..." -ForegroundColor Cyan
    docker compose exec -T postgres pg_dump -U enterprisex -d enterprisex -Fc -f $containerFile
    if ($LASTEXITCODE -ne 0) { throw "pg_dump failed." }

    docker cp "enterprisex-postgres:$containerFile" $hostFile
    if ($LASTEXITCODE -ne 0) { throw "Could not copy backup from container." }

    if (!(Test-Path $hostFile) -or (Get-Item $hostFile).Length -eq 0) {
        throw "Backup file is missing or empty."
    }

    Write-Host "Backup created: $hostFile" -ForegroundColor Green
    Get-Item $hostFile | Select-Object FullName,Length,LastWriteTime
}
finally {
    docker compose exec -T postgres rm -f $containerFile 2>$null
}
