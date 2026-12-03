const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function powershellProbe(port) {
  const helper = path.resolve('scripts/auth-qa-network.ps1').replace(/'/g, "''");
  const executable = process.env.PWSH_EXECUTABLE || 'powershell.exe';
  const args = ['-NoProfile'];
  // Windows PowerShell may have a restrictive execution policy in CI/dev shells;
  // this only permits the local regression probe script to run and does not alter
  // the launcher's runtime guards or machine policy.
  if (executable.toLowerCase().endsWith('powershell.exe')) args.push('-ExecutionPolicy', 'Bypass');
  const command = `. '${helper}'; if (Test-TcpEndpoint -Address '127.0.0.1' -Port ${port}) { exit 0 }; exit 1`;
  args.push('-Command', command);
  return spawnSync(executable, args, { encoding: 'utf8', timeout: 10000 });
}

test('QA launcher fails closed on target identity and keeps credentials interactive', () => {
  const source = fs.readFileSync('scripts/start-auth-qa.ps1', 'utf8');
  assert.match(source, /\$qaPort\s*=\s*3328/);
  assert.match(source, /\$env:DB_NAME\s*-notmatch\s*['"]\^auth_qa_/);
  assert.match(source, /@@port/);
  assert.match(source, /@@datadir/);
  assert.match(source, /DATABASE\(\)/);
  assert.match(source, /Read-Host 'Google Client Secret' -AsSecureString/);
  assert.match(source, /AUTH_PERSISTENCE\s*=\s*'mysql'/);
  assert.match(source, /AUTH_SESSION_REGISTRY\s*=\s*'mysql'/);
  assert.match(source, /UseQaInitCredential/);
  assert.match(source, /ConfigureSmtp/);
  assert.match(source, /Read-Host 'Gmail SMTP App Password \(16 characters\)' -AsSecureString/);
  assert.match(source, /SMTP_HOST\s*=\s*'smtp\.gmail\.com'/);
  assert.match(source, /SMTP_PORT\s*=\s*'587'/);
  assert.match(source, /SMTP_RUNTIME_GUARD_FAILED/);
  assert.match(source, /SMTP_QA=ON CREDENTIALS=HIDDEN/);
  assert.match(source, /SMTP_QA=OFF DELIVERY=DISABLED/);
  assert.match(source, /verify-smtp-qa\.cjs/);
  assert.match(source, /SMTP_VERIFY_FAILED/);
  assert.match(source, /SMTP_VERIFY=SKIPPED CODE=DISABLED/);
  assert.match(source, /\$AppPort\s*=\s*3102/);
  assert.match(source, /APP_URL\s*=\s*\"http:\/\/localhost:\$AppPort\"/);
  assert.match(source, /APP_ENV\s*-ne\s*'qa'/);
  assert.match(source, /STARTING_NEXT_APP_URL=\$env:APP_URL/);
  assert.match(source, /node \$nextCli dev -p \$AppPort/);
  assert.match(source, /Push-Location \$appRoot/);
  assert.match(fs.readFileSync('next.config.mjs', 'utf8'), /distDir:\s*process\.env\.APP_ENV\s*===\s*["']qa["']\s*\?\s*["']\.next-qa["']/);
  assert.match(source, /__QA_SMTP_DISABLED__/);
  assert.match(source, /\$env:SMTP_HOST\s*=\s*\$disabled/);
  assert.match(source, /\$env:SMTP_PORT\s*=\s*'0'/);
  assert.match(source, /QA_SERVER_IDENTITY_QUERY_INVALID/);
  assert.match(source, /\[int\]\(\[string\]\$count\[0\]\)/);
  assert.doesNotMatch(source, /qa-runner-only-pass|client_secret\s*=\s*['"]/i);
});

test('QA launcher TCP probe detects an open endpoint and rejects a closed one', async () => {
  const server = net.createServer();
  const sockets = new Set();
  server.on('connection', socket => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  const open = powershellProbe(port);
  assert.equal(open.status, 0, open.stdout + open.stderr);
  for (const socket of sockets) socket.destroy();
  await new Promise(resolve => server.close(resolve));
  const closed = powershellProbe(port);
  assert.notEqual(closed.status, 0);
});
