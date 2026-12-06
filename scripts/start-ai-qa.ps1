param(
  [Parameter(Mandatory = $true)][string]$QaRoot,
  [string]$CredentialFile,
  [int]$AppPort = 3204,
  [switch]$SkipGeminiModelCheck
)

$ErrorActionPreference = 'Stop'
$appRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$qaRoot = [IO.Path]::GetFullPath($QaRoot)
$qaPort = 3338
$qaHost = '127.0.0.1'
$mysql = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
if (-not $CredentialFile) { $CredentialFile = Join-Path $qaRoot 'full-qa.env' }
$CredentialFile = [IO.Path]::GetFullPath($CredentialFile)
$expectedDataDir = [IO.Path]::GetFullPath((Join-Path $qaRoot 'mysql-data')).TrimEnd('\','/')

function New-QaSecret {
  $bytes = New-Object byte[] 48
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  [Convert]::ToBase64String($bytes)
}
function Test-QaPort([int]$port) {
  $client = [Net.Sockets.TcpClient]::new()
  try { $task = $client.ConnectAsync($qaHost, $port); if (-not $task.Wait(1500)) { return $false }; return $client.Connected } catch { return $false } finally { $client.Dispose() }
}
function Invoke-QaMysql([string]$sql) {
  $output = & $mysql --protocol=tcp -h $qaHost -P $qaPort -u $env:DB_USER -D $env:DB_NAME -Nse $sql 2>$null
  if ($LASTEXITCODE -ne 0) { throw 'AI_QA_DATABASE_QUERY_FAILED' }
  @($output | ForEach-Object { $_.ToString().Trim() })
}
function Invoke-NodeScript([string]$scriptPath) {
  $nodePath = (Get-Command node.exe -ErrorAction Stop).Source
  $startInfo = New-Object System.Diagnostics.ProcessStartInfo
  $startInfo.FileName = $nodePath
  $startInfo.Arguments = '"' + $scriptPath + '"'
  $startInfo.UseShellExecute = $false
  $startInfo.CreateNoWindow = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  $process = New-Object System.Diagnostics.Process
  $process.StartInfo = $startInfo
  try {
    [void]$process.Start()
    $stdout = $process.StandardOutput.ReadToEnd()
    $stderr = $process.StandardError.ReadToEnd()
    $process.WaitForExit()
    [pscustomobject]@{ ExitCode = $process.ExitCode; Stdout = $stdout; Stderr = $stderr }
  } finally { $process.Dispose() }
}

if ($AppPort -ne 3204) { throw 'AI_QA_APP_PORT_MISMATCH' }
if (Test-QaPort $AppPort) { throw 'AI_QA_APP_PORT_IN_USE_STOP_EXISTING_FIRST' }
if (-not (Test-Path -LiteralPath $CredentialFile -PathType Leaf)) { throw 'AI_QA_CREDENTIAL_FILE_MISSING' }
if (-not (Test-Path -LiteralPath $expectedDataDir -PathType Container)) { throw 'AI_QA_DATADIR_MISSING' }
if (-not (Test-Path -LiteralPath $mysql -PathType Leaf)) { throw 'MYSQL_CLIENT_NOT_FOUND' }
if ($qaPort -eq 3306) { throw 'AI_QA_MAIN_DB_PORT_REJECTED' }
if (-not (Test-QaPort $qaPort)) { throw 'AI_QA_DATABASE_PORT_NOT_LISTENING' }

$values = @{}
Get-Content -LiteralPath $CredentialFile | ForEach-Object { if ($_ -match '^([A-Za-z_][A-Za-z0-9_]*)=(.*)$') { $values[$matches[1]] = $matches[2] } }
foreach ($required in @('DB_NAME','DB_USER','DB_PASSWORD')) { if ([string]::IsNullOrWhiteSpace($values[$required])) { throw "AI_QA_$required`_MISSING" } }
if ($values.DB_HOST -ne $qaHost -or $values.DB_PORT -ne [string]$qaPort -or $values.DB_NAME -notmatch '^full_qa_theliems_[a-z0-9_-]+$') { throw 'AI_QA_TARGET_REJECTED' }

$env:APP_ENV = 'full-qa'
$env:APP_URL = "http://localhost:$AppPort"
$env:DB_HOST = $qaHost
$env:DB_PORT = [string]$qaPort
$env:DB_NAME = $values.DB_NAME
$env:DB_USER = $values.DB_USER
$env:DB_PASSWORD = $values.DB_PASSWORD
$env:FULL_QA_EXPECTED_PORT = [string]$qaPort
$env:FULL_QA_EXPECTED_DATABASE = $values.DB_NAME
$env:FULL_QA_EXPECTED_DATADIR = $expectedDataDir
$env:UPLOAD_DIR = [IO.Path]::GetFullPath((Join-Path $qaRoot 'uploads'))
$env:AUTH_PERSISTENCE = 'mysql'
$env:AUTH_SESSION_REGISTRY = 'mysql'
$env:SESSION_SECRET = New-QaSecret
$env:AUTH_OTP_HMAC_SECRET = New-QaSecret
$env:AUTH_OTP_HMAC_SECRET_V1 = $env:AUTH_OTP_HMAC_SECRET
$env:AUTH_RATE_LIMIT_HMAC_SECRET = New-QaSecret
$env:AUTH_OTP_KEY_VERSION = '1'
$env:AUTH_RATE_LIMIT_HMAC_KEY_VERSION = '1'
$env:GOOGLE_CLIENT_ID = '__AI_QA_GOOGLE_DISABLED__'
$env:GOOGLE_CLIENT_SECRET = '__AI_QA_GOOGLE_DISABLED__'
$env:SMTP_HOST = '__AI_QA_SMTP_DISABLED__'
$env:SMTP_PORT = '0'
$env:SMTP_USER = '__AI_QA_SMTP_DISABLED__'
$env:SMTP_PASSWORD = '__AI_QA_SMTP_DISABLED__'
$env:EMAIL_FROM = '__AI_QA_SMTP_DISABLED__'
$env:MAIL_FROM = '__AI_QA_SMTP_DISABLED__'
$env:AI_ENABLED = 'true'
$env:AI_PROVIDER = 'gemini'
$env:AI_MODEL = 'gemini-3.5-flash-lite'
$env:AI_GUEST_DAILY_LIMIT = '5'
$env:AI_MEMBER_DAILY_LIMIT = '20'
$env:AI_MAX_OUTPUT_TOKENS = '600'

$env:MYSQL_PWD = $env:DB_PASSWORD
try {
  $identity = Invoke-QaMysql "SELECT DATABASE(), @@port, REPLACE(@@datadir,'\\','/'), @@server_uuid"
  # Một query một dòng được PowerShell thu gọn thành string; lấy toàn bộ dòng để tránh mất dữ liệu.
  $identityLine = ([string]$identity).Trim()
  $parts = $identityLine -split "`t", 4
  $identityDatabase = if ($parts.Count -ge 1) { $parts[0].Trim() } else { '' }
  $identityPort = if ($parts.Count -ge 2) { $parts[1].Trim() } else { '' }
  $identityDataDir = if ($parts.Count -ge 3) { $parts[2].Trim() } else { '' }
  $identityUuid = if ($parts.Count -ge 4) { $parts[3].Trim() } else { '' }
  $normalizedIdentityDataDir = if ($identityDataDir) { [IO.Path]::GetFullPath($identityDataDir).TrimEnd('\','/') } else { '' }
  $identityMismatches = @()
  if ($identityDatabase -ne $env:DB_NAME) { $identityMismatches += 'DATABASE' }
  if ($identityPort -ne [string]$qaPort) { $identityMismatches += 'PORT' }
  if ($normalizedIdentityDataDir -ne $expectedDataDir) { $identityMismatches += 'DATADIR' }
  if ([string]::IsNullOrWhiteSpace($identityUuid)) { $identityMismatches += 'SERVER_UUID' }
  if ($parts.Count -ne 4 -or $identityMismatches.Count -gt 0) { throw "AI_QA_SERVER_IDENTITY_REJECTED_$($identityMismatches -join '_')" }
  $tables = Invoke-QaMysql "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()"
  foreach ($table in @('users','trips','photos','posts')) { if ($table -notin $tables) { throw "AI_QA_REQUIRED_TABLE_MISSING_$table" } }
} finally { Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue }

$secure = Read-Host 'Gemini API key (SecureString)' -AsSecureString
$env:GEMINI_API_KEY = [Net.NetworkCredential]::new('', $secure).Password
if ([string]::IsNullOrWhiteSpace($env:GEMINI_API_KEY)) { throw 'GEMINI_API_KEY_MISSING' }
if (-not $SkipGeminiModelCheck) {
  $checkResult = Invoke-NodeScript (Join-Path $PSScriptRoot 'verify-gemini-qa.cjs')
  $diagnostic = @($checkResult.Stdout -split "`r?`n"; $checkResult.Stderr -split "`r?`n") | Where-Object { $_ -match '^GEMINI_MODEL_CHECK=(PASS|FAIL)(\s|$)' } | Select-Object -Last 1
  $line = ([string]$diagnostic).Trim()
  if ($checkResult.ExitCode -ne 0 -or $line -notmatch '^GEMINI_MODEL_CHECK=PASS MODEL=[^ ]+ GENERATE_CONTENT=YES$') { throw 'GEMINI_MODEL_CHECK_FAILED' }
  $verifiedModel = [regex]::Match($line, '^GEMINI_MODEL_CHECK=PASS MODEL=([^ ]+) ').Groups[1].Value
  if ([string]::IsNullOrWhiteSpace($verifiedModel)) { throw 'GEMINI_MODEL_CHECK_MODEL_MISSING' }
  $env:AI_MODEL = $verifiedModel
  Write-Output $line
}

Write-Output "AI_QA_PREFLIGHT=PASS DB_PORT=$qaPort DATABASE=$env:DB_NAME APP_URL=$env:APP_URL BUILD=.next-full-qa"
Write-Output 'GEMINI_API_KEY=HIDDEN'
$nextCli = Join-Path $appRoot 'node_modules\next\dist\bin\next'
if (-not (Test-Path -LiteralPath $nextCli -PathType Leaf)) { throw 'NEXT_CLI_NOT_FOUND' }
Push-Location $appRoot
try { & node $nextCli dev -p $AppPort } finally { Pop-Location }
