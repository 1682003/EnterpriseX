param(
    [Parameter(Mandatory=$true)]
    [string]$BackupPath
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $root

$resolvedBackup = (Resolve-Path $BackupPath).Path
if ((Get-Item $resolvedBackup).Length -eq 0) { throw "Backup is empty." }

$database = "enterprisex_restore_test_" + (Get-Date -Format "yyyyMMddHHmmss")
$containerFile = "/tmp/$database.dump"
$created = $false

try {
    docker cp $resolvedBackup "enterprisex-postgres:$containerFile"
    if ($LASTEXITCODE -ne 0) { throw "Backup copy failed." }

    docker compose exec -T postgres createdb -U enterprisex $database
    if ($LASTEXITCODE -ne 0) { throw "Could not create temporary restore database." }
    $created = $true

    docker compose exec -T postgres pg_restore --no-owner --no-privileges -U enterprisex -d $database $containerFile
    if ($LASTEXITCODE -ne 0) { throw "Restore verification failed." }

    docker compose exec -T postgres psql -U enterprisex -d $database -c "SELECT COUNT(*) AS restored_tables FROM information_schema.tables WHERE table_schema = 'public';"
    if ($LASTEXITCODE -ne 0) { throw "Could not query restored database." }

    Write-Host "BACKUP RESTORE VERIFICATION PASSED" -ForegroundColor Green
}
finally {
    if ($created) {
        docker compose exec -T postgres dropdb -U enterprisex $database
    }
    docker compose exec -T postgres rm -f $containerFile 2>$null
}
