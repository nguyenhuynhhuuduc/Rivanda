param(
  [int]$AppPort = 3205,
  [string]$QaRoot = 'D:\TheLiems-Backups\community-v03-restore-20261205T121800Z',
  [string]$QaDatabase = 'full_qa_theliems_restore_20261205'
)

$ErrorActionPreference = 'Stop'
$appRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$qaRoot = [IO.Path]::GetFullPath($QaRoot).TrimEnd('\','/')
$qaHost = '127.0.0.1'
$qaPort = 3348
$mysql = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
$expectedBuild = '.next-full-qa-clone-3348'
$expectedDataDir = $qaRoot
$uploadDir = Join-Path $env:TEMP 'theliems-ai-clone-uploads-20261205'

function Test-ListenPort([int]$port) {
  $client = [Net.Sockets.TcpClient]::new()
  try { $task = $client.ConnectAsync($qaHost, $port); if (-not $task.Wait(1500)) { return $false }; return $client.Connected }
  catch { return $false }
  finally { $client.Dispose() }
}

function New-QaSecret {
  $bytes = New-Object byte[] 48
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  [Convert]::ToBase64String($bytes)
}

function Invoke-QaMysql([string]$sql) {
  $output = & $mysql '--protocol=tcp' "--host=$qaHost" "--port=$qaPort" '--user=root' "--database=$QaDatabase" '--batch' '--skip-column-names' "--execute=$sql" 2>$null
  if ($LASTEXITCODE -ne 0) { throw 'AI_CLONE_DATABASE_QUERY_FAILED' }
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

if ($AppPort -ne 3205) { throw 'AI_CLONE_APP_PORT_MISMATCH' }
if ($QaDatabase -notmatch '^full_qa_theliems_restore_[0-9]{8}$') { throw 'AI_CLONE_DATABASE_REJECTED' }
if (-not (Test-Path -LiteralPath $qaRoot -PathType Container)) { throw 'AI_CLONE_DATADIR_MISSING' }
if (-not (Test-Path -LiteralPath $mysql -PathType Leaf)) { throw 'MYSQL_CLIENT_NOT_FOUND' }
if (Test-ListenPort $AppPort) { throw 'AI_CLONE_APP_ALREADY_RUNNING' }
if (-not (Test-ListenPort $qaPort)) { throw 'AI_CLONE_MYSQL_PORT_NOT_LISTENING' }

$identity = Invoke-QaMysql "SELECT DATABASE(),@@port,REPLACE(@@datadir,'\\','/'),@@server_uuid;"
$parts = ([string]$identity).Trim() -split "`t", 4
$actualDataDir = if ($parts.Count -ge 3) { [IO.Path]::GetFullPath($parts[2]).TrimEnd([char]92,[char]47) } else { '' }
if ($parts.Count -ne 4 -or $parts[0] -ne $QaDatabase -or $parts[1] -ne [string]$qaPort -or $actualDataDir -ne $expectedDataDir -or [string]::IsNullOrWhiteSpace($parts[3])) {
  throw 'AI_CLONE_SERVER_IDENTITY_REJECTED'
}

$schema = Invoke-QaMysql "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE(); SELECT COUNT(*) FROM information_schema.referential_constraints WHERE constraint_schema=DATABASE(); SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ('community_privacy_settings','stranger_chat_sessions','stranger_chat_messages','ai_assistant_settings','ai_usage_buckets','ai_feedback'); SELECT COUNT(*) FROM schema_migrations WHERE filename IN ('014_community_connections.sql','015_ai_assistant.sql','016_messenger_enhancements.sql');"
# This clone already includes Community 014, AI 015 and Messenger 016. Keep the
# counts explicit so a wrong database or a partially restored schema fails closed.
if ([int]$schema[0] -ne 79 -or [int]$schema[1] -ne 108 -or [int]$schema[2] -ne 6 -or [int]$schema[3] -ne 3) { throw 'AI_CLONE_SCHEMA_NOT_READY' }

if (-not (Test-Path -LiteralPath $uploadDir -PathType Container)) { New-Item -ItemType Directory -Path $uploadDir | Out-Null }
$secure = Read-Host 'Gemini API key (SecureString)' -AsSecureString
$env:GEMINI_API_KEY = [Net.NetworkCredential]::new('', $secure).Password
if ([string]::IsNullOrWhiteSpace($env:GEMINI_API_KEY)) { throw 'GEMINI_API_KEY_MISSING' }

$env:AI_ENABLED = 'true'
$env:AI_PROVIDER = 'gemini'
$env:AI_MODEL = 'gemini-3.5-flash-lite'
$env:AI_MAX_OUTPUT_TOKENS = '600'
$checkResult = Invoke-NodeScript (Join-Path $PSScriptRoot 'verify-gemini-qa.cjs')
$diagnostic = @($checkResult.Stdout -split "`r?`n"; $checkResult.Stderr -split "`r?`n") | Where-Object { $_ -match '^GEMINI_MODEL_CHECK=(PASS|FAIL)(\s|$)' } | Select-Object -Last 1
$line = ([string]$diagnostic).Trim()
if ($checkResult.ExitCode -ne 0 -or $line -notmatch '^GEMINI_MODEL_CHECK=PASS MODEL=[^ ]+ GENERATE_CONTENT=YES$') { throw 'GEMINI_MODEL_CHECK_FAILED' }
$verifiedModel = [regex]::Match($line, '^GEMINI_MODEL_CHECK=PASS MODEL=([^ ]+) ').Groups[1].Value
if ([string]::IsNullOrWhiteSpace($verifiedModel)) { throw 'GEMINI_MODEL_CHECK_MODEL_MISSING' }
$env:AI_MODEL = $verifiedModel

$env:APP_ENV = 'full-qa'
$env:FULL_QA_BUILD_VARIANT = 'clone-3348'
$env:FULL_QA_RUNTIME = 'clone-3348'
$env:FULL_QA_EXPECTED_PORT = [string]$qaPort
$env:FULL_QA_EXPECTED_DATABASE = $QaDatabase
$env:FULL_QA_EXPECTED_DATADIR = $expectedDataDir
$env:APP_URL = "http://localhost:$AppPort"
$env:DB_HOST = $qaHost
$env:DB_PORT = [string]$qaPort
$env:DB_NAME = $QaDatabase
$env:DB_USER = 'root'
# Next may treat an empty inherited variable as unset and reload DB_PASSWORD
# from .env.local. Use a non-secret QA sentinel and normalize it in db.ts.
$env:DB_PASSWORD = '__AI_CLONE_DB_EMPTY__'
$env:UPLOAD_DIR = $uploadDir
$env:AUTH_PERSISTENCE = 'mysql'
$env:AUTH_SESSION_REGISTRY = 'mysql'
$env:SMTP_HOST = '__AI_CLONE_SMTP_DISABLED__'
$env:SMTP_PORT = '0'
$env:SMTP_USER = '__AI_CLONE_SMTP_DISABLED__'
$env:SMTP_PASSWORD = '__AI_CLONE_SMTP_DISABLED__'
$env:EMAIL_FROM = '__AI_CLONE_SMTP_DISABLED__'
$env:MAIL_FROM = '__AI_CLONE_SMTP_DISABLED__'
$env:SESSION_SECRET = New-QaSecret
$env:AUTH_OTP_HMAC_SECRET = New-QaSecret
$env:AUTH_OTP_HMAC_SECRET_V1 = $env:AUTH_OTP_HMAC_SECRET
$env:AUTH_RATE_LIMIT_HMAC_SECRET = New-QaSecret
$env:AUTH_OTP_KEY_VERSION = '1'
$env:AUTH_RATE_LIMIT_HMAC_KEY_VERSION = '1'

# Verify the exact environment that will be inherited by the Next.js child.
# This catches a launcher/session mismatch before a server can fall back to
# values from .env.local. Values are status-only; no secret is inspected.
$runtimeProbe = & node -e "const p=process.env; const ok=p.APP_ENV==='full-qa' && p.FULL_QA_RUNTIME==='clone-3348' && p.DB_HOST==='127.0.0.1' && p.DB_PORT==='3348' && /^full_qa_theliems_restore_[0-9]{8}$/.test(p.DB_NAME||'') && p.FULL_QA_BUILD_VARIANT==='clone-3348' && p.AI_ENABLED==='true' && p.AI_PROVIDER==='gemini' && !!p.GEMINI_API_KEY; process.stdout.write(ok?'PASS':'FAIL')"
if ($LASTEXITCODE -ne 0 -or ([string]$runtimeProbe).Trim() -ne 'PASS') { throw 'AI_CLONE_LAUNCH_ENV_REJECTED' }

Write-Output "AI_CLONE_QA_PREFLIGHT=PASS DB_PORT=$qaPort DATABASE=$QaDatabase APP_URL=$env:APP_URL BUILD=$expectedBuild"
Write-Output 'GEMINI_API_KEY=HIDDEN'
Write-Output 'AI_CLONE_RUNTIME_ENV=full-qa/clone-3348 DB_TARGET=127.0.0.1:3348 KEY=CONFIGURED'
$nextCli = Join-Path $appRoot 'node_modules\next\dist\bin\next'
if (-not (Test-Path -LiteralPath $nextCli -PathType Leaf)) { throw 'NEXT_CLI_NOT_FOUND' }
Push-Location $appRoot
try { & node $nextCli dev -p $AppPort } finally { Pop-Location }
