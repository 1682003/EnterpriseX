$ErrorActionPreference = "Stop"
$Base = "http://localhost:4401/api/v1"
$EnvFile = "E:\EnterpriseX\apps\api\.env"

function Get-EnvValue([string]$Name) {
    $line = Get-Content $EnvFile | Where-Object { $_ -match "^$Name=" } | Select-Object -First 1
    if (!$line) { throw "Missing $Name in API .env" }
    $value = ($line -split "=", 2)[1].Trim()
    if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'")))) {
        $value = $value.Substring(1, $value.Length - 2)
    }
    return $value
}

$BootstrapSecret = Get-EnvValue "BOOTSTRAP_SECRET"
$WebhookSecret = Get-EnvValue "INTEGRATION_WEBHOOK_SECRET"

Add-Type -AssemblyName System.Net.Http
$Client = [System.Net.Http.HttpClient]::new()
$Client.Timeout = [TimeSpan]::FromSeconds(45)

function Call-Api {
    param(
        [string]$Method,
        [string]$Path,
        [string]$Body = "",
        [string]$Token = "",
        [int[]]$Expected = @(200),
        [hashtable]$Headers = @{}
    )

    $request = [System.Net.Http.HttpRequestMessage]::new(
        [System.Net.Http.HttpMethod]::new($Method),
        "$Base$Path"
    )

    if ($Token) {
        $request.Headers.Authorization =
            [System.Net.Http.Headers.AuthenticationHeaderValue]::new("Bearer", $Token)
    }

    foreach ($key in $Headers.Keys) {
        $request.Headers.Add($key, $Headers[$key])
    }

    if ($Body -ne "") {
        $request.Content = [System.Net.Http.StringContent]::new(
            $Body,
            [System.Text.Encoding]::UTF8,
            "application/json"
        )
    }

    $response = $Client.SendAsync($request).GetAwaiter().GetResult()
    $status = [int]$response.StatusCode
    $content = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()

    if ($Expected -notcontains $status) {
        Write-Host "[FAIL] $Method $Path : HTTP $status" -ForegroundColor Red
        Write-Host $content
        throw "API verification failed."
    }

    Write-Host "[PASS] $Method $Path : HTTP $status" -ForegroundColor Green

    if ($content) {
        try { return ($content | ConvertFrom-Json) } catch { return $content }
    }

    return $null
}

try {
    Write-Host "`n===== 1. ADMIN ACCOUNT =====" -ForegroundColor Cyan

    $SecurePassword = Read-Host "Enter a NEW admin password (12-128 characters)" -AsSecureString
    $AdminPassword = [System.Net.NetworkCredential]::new("", $SecurePassword).Password

    if ($AdminPassword.Length -lt 12 -or $AdminPassword.Length -gt 128) {
        throw "Password must be between 12 and 128 characters."
    }

    $AdminEmail = "mulhaanuj@gmail.com"
    $bootstrapBody = @{
        email = $AdminEmail
        name = "EnterpriseX Administrator"
        password = $AdminPassword
    } | ConvertTo-Json -Compress

    $bootstrap = Call-Api -Method POST -Path "/auth/bootstrap-admin" `
        -Body $bootstrapBody -Expected @(201,409) `
        -Headers @{ "x-bootstrap-secret" = $BootstrapSecret }

    if ($bootstrap.success -and $bootstrap.data.accessToken) {
        $AdminToken = $bootstrap.data.accessToken
        Write-Host "[PASS] Initial administrator created." -ForegroundColor Green
    } else {
        $loginBody = @{
            organizationSlug = "enterprisex-demo"
            email = $AdminEmail
            password = $AdminPassword
        } | ConvertTo-Json -Compress

        $login = Call-Api -Method POST -Path "/auth/login" `
            -Body $loginBody -Expected @(200)

        $AdminToken = $login.data.accessToken
    }

    if (!$AdminToken) { throw "Could not obtain admin access token." }

    $catalog = Call-Api -Method GET -Path "/integrations/catalog" `
        -Token $AdminToken -Expected @(200)

    Write-Host "`n===== 2. EMAIL DELIVERY AND RETRY =====" -ForegroundColor Cyan

    $emailBody = @{
        recipient = "integration-test@example.invalid"
        subject = "EnterpriseX integration retry test"
        template = "integration-test"
        payload = @{ purpose = "assessment08-verification" }
    } | ConvertTo-Json -Compress -Depth 10

    $failedDelivery = Call-Api -Method POST -Path "/integrations/email/send" `
        -Body $emailBody -Token $AdminToken -Expected @(201)

    $deliveryId = $failedDelivery.data.delivery.id
    if (!$deliveryId -or $failedDelivery.data.delivery.status -ne "FAILED") {
        throw "Expected initial mock delivery to be FAILED."
    }

    $retry = Call-Api -Method POST -Path "/integrations/email/$deliveryId/retry" `
        -Token $AdminToken -Expected @(200)

    if ($retry.data.delivery.status -ne "SENT") {
        throw "Email retry did not produce SENT status."
    }

    Call-Api -Method GET -Path "/integrations/email/deliveries" `
        -Token $AdminToken -Expected @(200) | Out-Null

    Write-Host "`n===== 3. DOCUMENT UPLOAD AND DOWNLOAD =====" -ForegroundColor Cyan

    $documentText = "EnterpriseX persistent document verification $(Get-Date -Format o)"
    $documentBase64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($documentText))

    $documentBody = @{
        fileName = "enterprise-integration-verification.txt"
        mimeType = "text/plain"
        category = "ASSESSMENT"
        contentBase64 = $documentBase64
    } | ConvertTo-Json -Compress

    $uploaded = Call-Api -Method POST -Path "/integrations/documents" `
        -Body $documentBody -Token $AdminToken -Expected @(201)

    $documentId = $uploaded.data.document.id
    if (!$documentId) { throw "Document upload returned no ID." }

    Call-Api -Method GET -Path "/integrations/documents" `
        -Token $AdminToken -Expected @(200) | Out-Null

    $downloadRequest = [System.Net.Http.HttpRequestMessage]::new(
        [System.Net.Http.HttpMethod]::Get,
        "$Base/integrations/documents/$documentId/download"
    )
    $downloadRequest.Headers.Authorization =
        [System.Net.Http.Headers.AuthenticationHeaderValue]::new("Bearer", $AdminToken)

    $downloadResponse = $Client.SendAsync($downloadRequest).GetAwaiter().GetResult()
    if ([int]$downloadResponse.StatusCode -ne 200) {
        throw "Document download failed: HTTP $([int]$downloadResponse.StatusCode)"
    }

    $downloadedText = $downloadResponse.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    if ($downloadedText -ne $documentText) {
        throw "Downloaded document content does not match uploaded content."
    }

    Write-Host "[PASS] Document upload/download content integrity." -ForegroundColor Green

    docker exec enterprisex-api sh -c "test -s /app/apps/api/var/integration-documents/$documentId.blob"
    if ($LASTEXITCODE -ne 0) { throw "Document missing from persistent storage volume." }

    Write-Host "[PASS] Document exists inside mounted persistent storage." -ForegroundColor Green

    Write-Host "`n===== 4. VENDOR SYNCHRONIZATION =====" -ForegroundColor Cyan

    $sync = Call-Api -Method POST -Path "/integrations/vendors/sync" `
        -Token $AdminToken -Expected @(200)

    Call-Api -Method GET -Path "/integrations/vendors/sync-history" `
        -Token $AdminToken -Expected @(200) | Out-Null

    Write-Host "`n===== 5. ACCOUNTING CSV IMPORT AND EXPORT =====" -ForegroundColor Cyan

    $csv = "externalReference,amount,currency`nINV-VERIFY-001,1250.50,INR`nINV-VERIFY-002,250,INR`nINV-VERIFY-BAD,-10,INR"

    $importBody = @{
        fileName = "enterprise-accounting-verification.csv"
        csv = $csv
    } | ConvertTo-Json -Compress

    $import = Call-Api -Method POST -Path "/integrations/accounting/import" `
        -Body $importBody -Token $AdminToken -Expected @(201)

    if ($import.data.report.acceptedCount -ne 2 -or $import.data.report.rejectedCount -ne 1) {
        throw "Accounting import validation counts are unexpected."
    }

    Call-Api -Method GET -Path "/integrations/accounting/imports" `
        -Token $AdminToken -Expected @(200) | Out-Null

    $exportRequest = [System.Net.Http.HttpRequestMessage]::new(
        [System.Net.Http.HttpMethod]::Get,
        "$Base/integrations/accounting/export"
    )
    $exportRequest.Headers.Authorization =
        [System.Net.Http.Headers.AuthenticationHeaderValue]::new("Bearer", $AdminToken)

    $exportResponse = $Client.SendAsync($exportRequest).GetAwaiter().GetResult()
    if ([int]$exportResponse.StatusCode -ne 200) {
        throw "Accounting export failed: HTTP $([int]$exportResponse.StatusCode)"
    }

    $exportCsv = $exportResponse.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    if (!$exportCsv.StartsWith('"PO Number"')) {
        throw "Accounting export did not return expected CSV headers."
    }

    Write-Host "[PASS] Accounting CSV export." -ForegroundColor Green

    Write-Host "`n===== 6. WEBHOOK SIGNATURE AND DEDUPLICATION =====" -ForegroundColor Cyan

    $eventId = "EX-VERIFY-$([guid]::NewGuid().ToString('N'))"
    $webhookBody = '{"eventId":"' + $eventId + '","eventType":"integration.verification","payload":{"source":"assessment08","valid":true}}'

    $hmac = [System.Security.Cryptography.HMACSHA256]::new(
        [Text.Encoding]::UTF8.GetBytes($WebhookSecret)
    )
    $signatureBytes = $hmac.ComputeHash([Text.Encoding]::UTF8.GetBytes($webhookBody))
    $signature = ([BitConverter]::ToString($signatureBytes)).Replace("-", "").ToLowerInvariant()
    $webhookHeaders = @{ "x-enterprisex-signature" = "sha256=$signature" }

    Call-Api -Method POST -Path "/integrations/webhooks/receive" `
        -Body $webhookBody -Token $AdminToken -Expected @(201) `
        -Headers $webhookHeaders | Out-Null

    $duplicate = Call-Api -Method POST -Path "/integrations/webhooks/receive" `
        -Body $webhookBody -Token $AdminToken -Expected @(200) `
        -Headers $webhookHeaders

    if ($duplicate.data.duplicate -ne $true) {
        throw "Webhook duplicate event was not detected."
    }

    Call-Api -Method GET -Path "/integrations/webhooks/events" `
        -Token $AdminToken -Expected @(200) | Out-Null

    Write-Host "`n===== 7. FINAL HEALTH CHECK =====" -ForegroundColor Cyan

    Call-Api -Method GET -Path "/health/live" -Expected @(200) | Out-Null

    Write-Host "`n============================================" -ForegroundColor Green
    Write-Host "ASSESSMENT 08 AUTHENTICATED TESTS PASSED" -ForegroundColor Green
    Write-Host "Email, documents, vendor sync, accounting, webhooks verified." -ForegroundColor Green
    Write-Host "============================================" -ForegroundColor Green
}
catch {
    Write-Host "`nVERIFICATION FAILED: $($_.Exception.Message)" -ForegroundColor Red
    throw
}
finally {
    $AdminPassword = $null
    $BootstrapSecret = $null
    $WebhookSecret = $null
    if ($Client) { $Client.Dispose() }
}

