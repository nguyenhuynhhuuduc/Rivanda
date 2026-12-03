param(
  [string]$QaRoot,
  [string]$QaDatabase = 'auth_qa_phase3_20261203',
  [int]$AppPort = 3102,
  [switch]$UseQaInitCredential,
  [switch]$ConfigureSmtp
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'auth-qa-network.ps1')
$appRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$qaHost = '127.0.0.1'
$qaPort = 3328
$qaUser = 'qa_runner'
$mysql = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
$expectedDataDir = if ($QaRoot) { [IO.Path]::GetFullPath((Join-Path $QaRoot 'mysql-data')).TrimEnd('\','/') } else { '' }

function New-QaSecret {
  $bytes = New-Object byte[] 48
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  [Convert]::ToBase64String($bytes)
}

function Invoke-QaMysql([string]$sql) {
  $output = & $mysql --protocol=tcp -h $qaHost -P $qaPort -u $qaUser -D $QaDatabase -Nse $sql 2>$null
  if ($LASTEXITCODE -ne 0) { throw 'QA_DATABASE_QUERY_FAILED' }
  return @($output | ForEach-Object { $_.ToString().Trim() })
}

function Get-QaPassword {
  if ($UseQaInitCredential) {
    $source = [IO.Path]::GetFullPath((Join-Path $QaRoot 'qa-init.sql'))
    if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw 'QA_CREDENTIAL_SOURCE_NOT_FOUND' }
    $text = Get-Content -LiteralPath $source -Raw
    $match = [regex]::Match($text, "qa_runner'@'127\.0\.0\.1' IDENTIFIED BY '([^']+)'")
    if (-not $match.Success) { throw 'QA_CREDENTIAL_SOURCE_INVALID' }
    return $match.Groups[1].Value
  }
  $secure = Read-Host 'QA MySQL password' -AsSecureString
  return [Net.NetworkCredential]::new('', $secure).Password
}

function Test-ListenPort([int]$port) { return Test-TcpEndpoint -Address $qaHost -Port $port }

function Set-QaSmtpConfiguration {
  if (-not $ConfigureSmtp) {
    # Windows PowerShell removes an environment variable when assigned ''.
    # Use non-secret sentinels so Next.js cannot fall back to .env.local SMTP values.
    $disabled = '__QA_SMTP_DISABLED__'
    $env:SMTP_HOST = $disabled
    $env:SMTP_PORT = '0'
    $env:SMTP_USER = $disabled
    $env:SMTP_PASSWORD = $disabled
    $env:EMAIL_FROM = $disabled
    $env:MAIL_FROM = $disabled
    return $false
  }

  $smtpUser = (Read-Host 'Gmail SMTP address').Trim()
  if ([string]::IsNullOrWhiteSpace($smtpUser) -or $smtpUser -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') {
    throw 'SMTP_GMAIL_ADDRESS_INVALID'
  }
  $smtpPasswordSecure = Read-Host 'Gmail SMTP App Password (16 characters)' -AsSecureString
  $smtpPassword = [Net.NetworkCredential]::new('', $smtpPasswordSecure).Password
  if ([string]::IsNullOrWhiteSpace($smtpPassword)) { throw 'SMTP_APP_PASSWORD_MISSING' }

  # Gmail QA is intentionally constrained to the provider endpoint and STARTTLS.
  # The app password remains only in this PowerShell process environment.
  $env:SMTP_HOST = 'smtp.gmail.com'
  $env:SMTP_PORT = '587'
  $env:SMTP_USER = $smtpUser
  $env:SMTP_PASSWORD = $smtpPassword
  $env:EMAIL_FROM = $smtpUser
  $env:MAIL_FROM = ''
  return $true
}

function Invoke-QaSmtpVerify {
  $verifyScript = Join-Path $PSScriptRoot 'verify-smtp-qa.cjs'
  if (-not (Test-Path -LiteralPath $verifyScript -PathType Leaf)) { throw 'SMTP_VERIFY_SCRIPT_MISSING' }
  $output = @(& node $verifyScript 2>$null)
  $exitCode = $LASTEXITCODE
  $line = ([string]($output | Select-Object -Last 1)).Trim()
  $match = [regex]::Match($line, '^SMTP_VERIFY=(PASS|FAIL) CODE=(OK|CONFIGURATION|NETWORK|TLS|AUTHENTICATION|UNKNOWN|RUNTIME)$')
  if (-not $match.Success) { throw 'SMTP_VERIFY_OUTPUT_INVALID' }
  Write-Output $line
  if ($exitCode -ne 0 -or $match.Groups[1].Value -ne 'PASS') { throw 'SMTP_VERIFY_FAILED' }
}

if (-not $QaRoot) { throw 'QA_ROOT_REQUIRED' }
if (-not (Test-Path -LiteralPath $mysql)) { throw 'MYSQL_CLIENT_NOT_FOUND' }
if (-not (Test-Path -LiteralPath (Join-Path $QaRoot 'mysql-data'))) { throw 'QA_DATADIR_NOT_FOUND' }
if ($AppPort -ne 3102) { throw 'QA_APP_PORT_MISMATCH' }
if (Test-ListenPort $AppPort) { throw 'QA_APP_ALREADY_RUNNING' }

if (-not (Test-ListenPort $qaPort)) { throw 'QA_MYSQL_PORT_NOT_LISTENING' }

$dbPassword = Get-QaPassword
$env:MYSQL_PWD = $dbPassword
try {
  $identity = Invoke-QaMysql "SELECT @@port, REPLACE(@@datadir,'\\','/'), DATABASE()"
  $identityLine = ([string](@($identity)[0])).Trim()
  $parts = $identityLine -split [char]9
  if ($parts.Count -ne 3) { throw 'QA_SERVER_IDENTITY_QUERY_INVALID' }
  $actualDataDir = [IO.Path]::GetFullPath(([string]$parts[1]).Trim()).TrimEnd('\','/')
  if ($parts[0] -ne [string]$qaPort -or $parts[2] -ne $QaDatabase -or $actualDataDir -ne $expectedDataDir) { throw 'QA_SERVER_IDENTITY_MISMATCH' }

  $required = @('users','schema_migrations','cyber_ip_allocator','cyber_virtual_ips','auth_persistence_schema_state','auth_oauth_flows','auth_session_registry','auth_session_security_schema_state','activity_logs','user_identities')
  $tables = Invoke-QaMysql "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE()"
  $missing = $required | Where-Object { $_ -notin $tables }
  if ($missing) { throw 'QA_SCHEMA_INCOMPLETE' }
  foreach ($marker in @('005_cyber_virtual_ips.mjs','012_auth_persistence.sql','013_auth_session_security.sql')) {
    $count = Invoke-QaMysql "SELECT COUNT(*) FROM schema_migrations WHERE filename='$marker'"
    if ([int]([string]$count[0]) -ne 1) { throw "QA_MIGRATION_MARKER_MISSING_$marker" }
  }
  $persistenceVersion = ([string](@(Invoke-QaMysql 'SELECT migration_version FROM auth_persistence_schema_state WHERE singleton_id=1')[0])).Trim()
  $persistenceRevision = ([string](@(Invoke-QaMysql 'SELECT application_revision FROM auth_persistence_schema_state WHERE singleton_id=1')[0])).Trim()
  $sessionVersion = ([string](@(Invoke-QaMysql 'SELECT migration_version FROM auth_session_security_schema_state WHERE singleton_id=1')[0])).Trim()
  $sessionRevision = ([string](@(Invoke-QaMysql 'SELECT application_revision FROM auth_session_security_schema_state WHERE singleton_id=1')[0])).Trim()
  if ($persistenceVersion -ne '12' -or $persistenceRevision -ne '2' -or $sessionVersion -ne '13' -or $sessionRevision -ne '1') { throw 'QA_SCHEMA_MARKER_MISMATCH' }
} finally {
  Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
}

$env:APP_URL = "http://localhost:$AppPort"
$env:APP_ENV = 'qa'
$env:DB_HOST = $qaHost
$env:DB_PORT = [string]$qaPort
$env:DB_NAME = $QaDatabase
$env:DB_USER = $qaUser
$env:DB_PASSWORD = $dbPassword
$env:SESSION_SECRET = New-QaSecret
$env:AUTH_OTP_HMAC_SECRET = New-QaSecret
$env:AUTH_OTP_HMAC_SECRET_V1 = $env:AUTH_OTP_HMAC_SECRET
$env:AUTH_RATE_LIMIT_HMAC_SECRET = New-QaSecret
$env:AUTH_OTP_KEY_VERSION = '1'
$env:AUTH_RATE_LIMIT_HMAC_KEY_VERSION = '1'
$env:AUTH_PERSISTENCE = 'mysql'
$env:AUTH_SESSION_REGISTRY = 'mysql'

$env:GOOGLE_CLIENT_ID = Read-Host 'Google Client ID'
$googleSecret = Read-Host 'Google Client Secret' -AsSecureString
$env:GOOGLE_CLIENT_SECRET = [Net.NetworkCredential]::new('', $googleSecret).Password
$smtpConfigured = Set-QaSmtpConfiguration

if ($env:APP_ENV -ne 'qa' -or $env:DB_HOST -ne $qaHost -or $env:DB_PORT -ne '3328' -or $env:DB_NAME -notmatch '^auth_qa_' -or $env:APP_URL -ne "http://localhost:$AppPort" -or $env:AUTH_PERSISTENCE -ne 'mysql' -or $env:AUTH_SESSION_REGISTRY -ne 'mysql') { throw 'QA_RUNTIME_GUARD_FAILED' }
if ([string]::IsNullOrWhiteSpace($env:GOOGLE_CLIENT_ID) -or [string]::IsNullOrWhiteSpace($env:GOOGLE_CLIENT_SECRET)) { throw 'GOOGLE_CREDENTIALS_MISSING' }
if ($smtpConfigured -and ($env:SMTP_HOST -ne 'smtp.gmail.com' -or $env:SMTP_PORT -notin @('465', '587') -or [string]::IsNullOrWhiteSpace($env:SMTP_USER) -or [string]::IsNullOrWhiteSpace($env:SMTP_PASSWORD) -or [string]::IsNullOrWhiteSpace($env:EMAIL_FROM))) { throw 'SMTP_RUNTIME_GUARD_FAILED' }
if ($smtpConfigured) { Invoke-QaSmtpVerify } else { Write-Output 'SMTP_VERIFY=SKIPPED CODE=DISABLED' }

Write-Output "QA_PREFLIGHT=PASS DB_PORT=3328 SCHEMA=005,012,013 SESSION=persistent"
if ($smtpConfigured) { Write-Output "SMTP_QA=ON CREDENTIALS=HIDDEN" } else { Write-Output "SMTP_QA=OFF DELIVERY=DISABLED" }
Write-Output "STARTING_NEXT_APP_URL=$env:APP_URL"
$nextCli = Join-Path $appRoot 'node_modules\next\dist\bin\next'
if (-not (Test-Path -LiteralPath $nextCli -PathType Leaf)) { throw 'NEXT_CLI_NOT_FOUND' }
Push-Location $appRoot
try {
  # Gọi Next trực tiếp để Ctrl+C không để lại npm child process chạy ngoài QA lifecycle.
  & node $nextCli dev -p $AppPort
  if ($LASTEXITCODE -ne 0) { throw "NEXT_EXIT_$LASTEXITCODE" }
} finally {
  Pop-Location
}
