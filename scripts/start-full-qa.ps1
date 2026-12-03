param(
  [Parameter(Mandatory = $true)][string]$QaRoot,
  [string]$CredentialFile,
  [string]$ExpectedDataDir,
  [string]$QaDatabase = 'full_qa_theliems_20261203',
  [int]$AppPort = 3202
)

$ErrorActionPreference = 'Stop'
$appRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$qaRoot = [IO.Path]::GetFullPath($QaRoot)
$mysql = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
$qaHost = '127.0.0.1'
$qaPort = 3338
if (-not $CredentialFile) { $CredentialFile = Join-Path $qaRoot 'full-qa.env' }
$credentialFile = [IO.Path]::GetFullPath($CredentialFile)
$expectedDataDir = if ($ExpectedDataDir) { [IO.Path]::GetFullPath($ExpectedDataDir).TrimEnd([char]92,[char]47) } else { [IO.Path]::GetFullPath((Join-Path $qaRoot 'mysql-data')).TrimEnd([char]92,[char]47) }

function New-FullQaSecret {
  $bytes = New-Object byte[] 48
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  return [Convert]::ToBase64String($bytes)
}

function Test-ListenPort([int]$port) {
  $client = [Net.Sockets.TcpClient]::new()
  try {
    $task = $client.ConnectAsync($qaHost, $port)
    if (-not $task.Wait(1500)) { return $false }
    return $client.Connected
  } catch { return $false } finally { $client.Dispose() }
}

if (-not (Test-Path -LiteralPath $credentialFile -PathType Leaf)) { throw 'FULL_QA_CREDENTIAL_FILE_MISSING' }
if (-not (Test-Path -LiteralPath $mysql -PathType Leaf)) { throw 'MYSQL_CLIENT_NOT_FOUND' }
if (-not (Test-Path -LiteralPath $expectedDataDir)) { throw 'FULL_QA_DATADIR_MISSING' }
if ($AppPort -ne 3202) { throw 'FULL_QA_APP_PORT_MISMATCH' }
if (Test-ListenPort $AppPort) { throw 'FULL_QA_APP_ALREADY_RUNNING' }
if (-not (Test-ListenPort $qaPort)) { throw 'FULL_QA_MYSQL_PORT_NOT_LISTENING' }

$envValues = @{}
Get-Content -LiteralPath $credentialFile | ForEach-Object {
  if ($_ -match '^([A-Za-z_][A-Za-z0-9_]*)=(.*)$') { $envValues[$matches[1]] = $matches[2] }
}
if ($envValues.APP_ENV -ne 'full-qa' -or $envValues.DB_HOST -ne $qaHost -or $envValues.DB_PORT -ne [string]$qaPort -or $envValues.DB_NAME -ne $QaDatabase -or $envValues.DB_NAME -notmatch '^full_qa_theliems_[a-z0-9_-]+$') { throw 'FULL_QA_RUNTIME_GUARD_FAILED' }
if ([IO.Path]::GetFullPath($envValues.UPLOAD_DIR) -ne [IO.Path]::GetFullPath((Join-Path $qaRoot 'uploads'))) { throw 'FULL_QA_UPLOAD_DIR_MISMATCH' }
if ([string]::IsNullOrWhiteSpace($envValues.DB_USER) -or [string]::IsNullOrWhiteSpace($envValues.DB_PASSWORD)) { throw 'FULL_QA_DB_CREDENTIAL_MISSING' }

foreach ($key in @('DB_HOST','DB_PORT','DB_NAME','DB_USER','DB_PASSWORD')) { Set-Item -Path ("Env:" + $key) -Value $envValues[$key] }
$env:MYSQL_PWD = $env:DB_PASSWORD
try {
  $identity = & $mysql '--protocol=tcp' "--host=$qaHost" "--port=$qaPort" "--user=$env:DB_USER" "--database=$QaDatabase" '--batch' '--skip-column-names' '--execute=SELECT @@port, DATABASE(), REPLACE(@@datadir,CHAR(92),CHAR(47))' 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $identity) { throw 'FULL_QA_SERVER_IDENTITY_REJECTED' }
  $parts = ([string]$identity).Trim() -split "`t"
  if ($parts.Count -ne 3 -or $parts[0] -ne '3338' -or $parts[1] -ne $QaDatabase -or [IO.Path]::GetFullPath($parts[2]).TrimEnd([char]92,[char]47) -ne ($expectedDataDir -replace '/', '\')) { throw 'FULL_QA_SERVER_IDENTITY_REJECTED' }
} finally { Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue }

$env:APP_ENV = 'full-qa'
$env:APP_URL = "http://localhost:$AppPort"
$env:DB_HOST = $qaHost
$env:DB_PORT = [string]$qaPort
$env:DB_NAME = $QaDatabase
$env:UPLOAD_DIR = [IO.Path]::GetFullPath((Join-Path $qaRoot 'uploads'))
$env:AUTH_PERSISTENCE = 'mysql'
$env:AUTH_SESSION_REGISTRY = 'mysql'
if ([string]::IsNullOrWhiteSpace($env:SESSION_SECRET)) { $env:SESSION_SECRET = New-FullQaSecret }
if ([string]::IsNullOrWhiteSpace($env:AUTH_OTP_HMAC_SECRET)) { $env:AUTH_OTP_HMAC_SECRET = New-FullQaSecret }
if ([string]::IsNullOrWhiteSpace($env:AUTH_OTP_HMAC_SECRET_V1)) { $env:AUTH_OTP_HMAC_SECRET_V1 = $env:AUTH_OTP_HMAC_SECRET }
if ([string]::IsNullOrWhiteSpace($env:AUTH_RATE_LIMIT_HMAC_SECRET)) { $env:AUTH_RATE_LIMIT_HMAC_SECRET = New-FullQaSecret }
$env:AUTH_OTP_KEY_VERSION = '1'
$env:AUTH_RATE_LIMIT_HMAC_KEY_VERSION = '1'
# Do not inherit SMTP values from the main .env.local in this isolated profile.
$env:SMTP_HOST = '__FULL_QA_SMTP_DISABLED__'
$env:SMTP_PORT = '0'
$env:SMTP_USER = '__FULL_QA_SMTP_DISABLED__'
$env:SMTP_PASSWORD = '__FULL_QA_SMTP_DISABLED__'
$env:EMAIL_FROM = '__FULL_QA_SMTP_DISABLED__'
$env:MAIL_FROM = '__FULL_QA_SMTP_DISABLED__'

$schemaCheck = Join-Path $appRoot 'scripts\check-full-qa-schema.mjs'
& node $schemaCheck
if ($LASTEXITCODE -ne 0) { throw 'FULL_QA_SCHEMA_NOT_READY' }

$nextCli = Join-Path $appRoot 'node_modules\next\dist\bin\next'
if (-not (Test-Path -LiteralPath $nextCli -PathType Leaf)) { throw 'NEXT_CLI_NOT_FOUND' }
Write-Output "FULL_QA_PREFLIGHT=PASS DB_PORT=3338 DATABASE=$QaDatabase APP_URL=$env:APP_URL BUILD=.next-full-qa"
Push-Location $appRoot
try { & node $nextCli dev -p $AppPort } finally { Pop-Location }
