param(
    [Parameter(Mandatory=$true)]
    [string]$BackupPath,
    [switch]$ConfirmRestore
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $root

if (!$ConfirmRestore) {
    throw "Restore changes the existing database. Rerun with -ConfirmRestore after taking a backup."
}

$resolvedBackup = (Resolve-Path $BackupPath).Path
if ((Get-Item $resolvedBackup).Length -eq 0) { throw "Backup file is empty." }

$timestamp = Get-Date -Format "yyyyMMddHHmmss"
$containerFile = "/tmp/enterprisex-restore-$timestamp.dump"

try {
    Write-Host "WARNING: Existing database objects may be replaced." -ForegroundColor Yellow
    docker cp $resolvedBackup "enterprisex-postgres:$containerFile"
    if ($LASTEXITCODE -ne 0) { throw "Could not copy backup into PostgreSQL container." }

    docker compose exec -T postgres pg_restore --clean --if-exists --no-owner --no-privileges -U enterprisex -d enterprisex $containerFile
    if ($LASTEXITCODE -ne 0) { throw "Database restore failed. Inspect PostgreSQL logs." }

    Write-Host "Database restore command completed." -ForegroundColor Green
}
finally {
    docker compose exec -T postgres rm -f $containerFile 2>$null
}
