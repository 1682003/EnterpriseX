$ErrorActionPreference = "Stop"

$Base = "http://localhost:4001/api/v1"

# Secure password input
$Secure = Read-Host "Enter existing ADMIN password" -AsSecureString
$Password = [System.Net.NetworkCredential]::new("", $Secure).Password

# HTTP client: reliably captures both successful and failed HTTP responses
Add-Type -AssemblyName System.Net.Http
$Client = [System.Net.Http.HttpClient]::new()
$Client.Timeout = [TimeSpan]::FromSeconds(30)

function Request-Api {
    param(
        [string]$Method,
        [string]$Path,
        [object]$Body = $null,
        [string]$Token = "",
        [int]$Expected = 200,
        [string]$Name
    )

    $Request = New-Object System.Net.Http.HttpRequestMessage(
        [System.Net.Http.HttpMethod]::new($Method),
        "$Base$Path"
    )

    if ($Token) {
        $Request.Headers.Authorization =
            New-Object System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", $Token)
    }

    if ($null -ne $Body) {
        $Json = ConvertTo-Json -InputObject $Body -Depth 10 -Compress
        $Request.Content = New-Object System.Net.Http.StringContent(
            $Json,
            [System.Text.Encoding]::UTF8,
            "application/json"
        )
    }

    $Response = $Client.SendAsync($Request).GetAwaiter().GetResult()
    $Status = [int]$Response.StatusCode
    $Content = $Response.Content.ReadAsStringAsync().GetAwaiter().GetResult()

    if ($Status -ne $Expected) {
        Write-Host "`nFAILED: $Name" -ForegroundColor Red
        Write-Host "Expected HTTP: $Expected"
        Write-Host "Actual HTTP:   $Status"
        Write-Host "Response:      $Content"
        throw "Verification stopped at: $Name"
    }

    Write-Host "[PASS] $Name (HTTP $Status)" -ForegroundColor Green

    if ($Content) {
        $Parsed = $Content | ConvertFrom-Json

        # Unwrap the standard API response: { success: true, data: {...} }
        if ($Parsed -and $Parsed.PSObject.Properties.Name -contains "data") {
            return $Parsed.data
        }

        return $Parsed
    }

    return $null
}

try {
    Write-Host "`n========== 1. ADMIN LOGIN ==========" -ForegroundColor Cyan

    $Admin = Request-Api -Method POST -Path "/auth/login" -Expected 200 -Name "Admin login" -Body @{
        organizationSlug = "enterprisex-demo"
        email = "mulhaanuj@gmail.com"
        password = $Password
    }

    $AdminAccess = $Admin.accessToken
    $AdminRefresh = $Admin.refreshToken

    if (!$AdminAccess -or !$AdminRefresh) {
        throw "Login response is missing accessToken or refreshToken."
    }

    Write-Host "`n========== 2. ADMIN PROFILE ==========" -ForegroundColor Cyan

    $Profile = Request-Api -Method GET -Path "/auth/me" -Token $AdminAccess -Expected 200 -Name "Admin profile"

    if ($Profile.user.role -and $Profile.user.role -ne "ADMIN") {
        throw "Logged-in account does not have ADMIN role."
    }

    Write-Host "`n========== 3. CREATE FINANCE USER ==========" -ForegroundColor Cyan

    $FinanceEmail = "finance-verify-$([guid]::NewGuid().ToString('N').Substring(0,12))@example.com"
    $FinancePassword = "Ex!" + [guid]::NewGuid().ToString("N") + "aA9!"

    Request-Api -Method POST -Path "/auth/users" -Token $AdminAccess -Expected 201 -Name "Admin creates finance user" -Body @{
        email = $FinanceEmail
        name = "EnterpriseX Finance Verification"
        password = $FinancePassword
        role = "FINANCE_OFFICER"
    } | Out-Null

    Write-Host "`n========== 4. FINANCE LOGIN ==========" -ForegroundColor Cyan

    $Finance = Request-Api -Method POST -Path "/auth/login" -Expected 200 -Name "Finance user login" -Body @{
        organizationSlug = "enterprisex-demo"
        email = $FinanceEmail
        password = $FinancePassword
    }

    if (!$Finance.accessToken -or !$Finance.refreshToken) {
        throw "Finance login did not return both tokens."
    }

    Write-Host "`n========== 5. RBAC AUTHORIZATION ==========" -ForegroundColor Cyan

    Request-Api -Method POST -Path "/auth/users" -Token $Finance.accessToken -Expected 403 -Name "Finance user blocked from admin-only user creation" -Body @{
        email = "unauthorized-$([guid]::NewGuid().ToString('N').Substring(0,8))@example.com"
        name = "Unauthorized User"
        password = "TestPassword!12345"
        role = "SALES_USER"
    } | Out-Null

    Write-Host "`n========== 6. REFRESH TOKEN ROTATION ==========" -ForegroundColor Cyan

    $Rotated = Request-Api -Method POST -Path "/auth/refresh" -Expected 200 -Name "Refresh token rotation" -Body @{
        refreshToken = $AdminRefresh
    }

    if (!$Rotated.accessToken -or !$Rotated.refreshToken) {
        throw "Refresh response is missing replacement tokens."
    }

    Write-Host "`n========== 7. REFRESH TOKEN REPLAY ==========" -ForegroundColor Cyan

    Request-Api -Method POST -Path "/auth/refresh" -Expected 401 -Name "Old refresh token replay rejected" -Body @{
        refreshToken = $AdminRefresh
    } | Out-Null

    Write-Host "`n========== 8. TOKEN FAMILY REVOCATION ==========" -ForegroundColor Cyan

    Request-Api -Method POST -Path "/auth/refresh" -Expected 401 -Name "Replacement token revoked after replay detection" -Body @{
        refreshToken = $Rotated.refreshToken
    } | Out-Null

    Write-Host "`n========== 9. LOGOUT ==========" -ForegroundColor Cyan

    $Fresh = Request-Api -Method POST -Path "/auth/login" -Expected 200 -Name "Admin re-login" -Body @{
        organizationSlug = "enterprisex-demo"
        email = "mulhaanuj@gmail.com"
        password = $Password
    }

    Request-Api -Method POST -Path "/auth/logout" -Expected 200 -Name "Logout revokes refresh token" -Body @{
        refreshToken = $Fresh.refreshToken
    } | Out-Null

    Request-Api -Method POST -Path "/auth/refresh" -Expected 401 -Name "Logged-out token rejected" -Body @{
        refreshToken = $Fresh.refreshToken
    } | Out-Null

    Write-Host "`n============================================" -ForegroundColor Green
    Write-Host "ASSESSMENT 04 AUTH INTEGRATION: ALL PASSED" -ForegroundColor Green
    Write-Host "Finance verification account: $FinanceEmail"
    Write-Host "============================================" -ForegroundColor Green
}
catch {
    Write-Host "`nVERIFICATION STOPPED: $($_.Exception.Message)" -ForegroundColor Red
}
finally {
    $Password = $null
    $Secure = $null
    $Client.Dispose()
}


