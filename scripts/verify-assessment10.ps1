$ErrorActionPreference = "Stop"

$requiredFiles = @(
    "CONTRIBUTING.md",
    ".github/PULL_REQUEST_TEMPLATE.md",
    ".github/CODEOWNERS",
    ".github/ISSUE_TEMPLATE/bug_report.yml",
    ".github/ISSUE_TEMPLATE/feature_request.yml",
    ".github/ISSUE_TEMPLATE/config.yml",
    "docs/engineering/git-collaboration.md",
    "docs/database-migrations/review-checklist.md",
    "apps/api/prisma/migrations/README.md",
    ".gitmessage"
)

Write-Host "`n===== ASSESSMENT 10 VERIFICATION =====" -ForegroundColor Cyan

foreach ($file in $requiredFiles) {
    if (!(Test-Path $file)) {
        throw "Missing file: $file"
    }

    Write-Host "[PASS] $file" -ForegroundColor Green
}

$ownerContent = Get-Content ".github/CODEOWNERS" -Raw

if ($ownerContent -notmatch "@1682003") {
    throw "CODEOWNERS owner entry missing."
}

Write-Host "[PASS] CODEOWNERS" -ForegroundColor Green

$migrationDirectories = Get-ChildItem "apps/api/prisma/migrations" -Directory

foreach ($directory in $migrationDirectories) {
    if (!(Test-Path (Join-Path $directory.FullName "migration.sql"))) {
        throw "Migration SQL missing: $($directory.Name)"
    }
}

Write-Host "[PASS] Database migration files" -ForegroundColor Green

if ((git config --local --get commit.template) -ne ".gitmessage") {
    throw "Git commit template not configured."
}

Write-Host "[PASS] Git commit template" -ForegroundColor Green
Write-Host "`nASSESSMENT 10 VERIFICATION PASSED" -ForegroundColor Green
