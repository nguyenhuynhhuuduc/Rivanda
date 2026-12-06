const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const launcher = fs.readFileSync('scripts/start-ai-qa.ps1', 'utf8');
const cloneLauncher = fs.readFileSync('scripts/start-ai-clone-qa.ps1', 'utf8');
const verifier = fs.readFileSync('scripts/verify-gemini-qa.cjs', 'utf8');

test('AI launcher is isolated and fail-closed', () => {
  assert.match(launcher, /3338/);
  assert.match(launcher, /full_qa_theliems/);
  assert.match(launcher, /AI_QA_MAIN_DB_PORT_REJECTED/);
  assert.match(launcher, /FULL_QA_EXPECTED_DATADIR/);
  assert.match(launcher, /@@server_uuid/);
  assert.doesNotMatch(launcher, /\$identity\[0\]/);
  assert.match(launcher, /AI_QA_SERVER_IDENTITY_REJECTED_\$\(\$identityMismatches/);
  assert.match(launcher, /AUTH_PERSISTENCE = 'mysql'/);
  assert.match(launcher, /AUTH_SESSION_REGISTRY = 'mysql'/);
  assert.match(launcher, /Read-Host 'Gemini API key \(SecureString\)' -AsSecureString/);
  assert.doesNotMatch(launcher, /Write-Output.*GEMINI_API_KEY\b(?!=HIDDEN)/);
  assert.match(launcher, /AI_QA_MAIN_DB_PORT_REJECTED/);
});

test('AI clone launcher matches the verified Community 016 schema', () => {
  assert.match(cloneLauncher, /\$qaPort = 3348/);
  assert.match(cloneLauncher, /FULL_QA_RUNTIME = 'clone-3348'/);
  assert.match(cloneLauncher, /AI_CLONE_LAUNCH_ENV_REJECTED/);
  assert.match(cloneLauncher, /AI_CLONE_RUNTIME_ENV=full-qa\/clone-3348/);
  assert.match(cloneLauncher, /__AI_CLONE_DB_EMPTY__/);
  assert.match(cloneLauncher, /full_qa_theliems_restore_/);
  assert.match(cloneLauncher, /@@server_uuid/);
  assert.match(cloneLauncher, /\-ne 79/);
  assert.match(cloneLauncher, /\-ne 108/);
  assert.match(cloneLauncher, /ai_assistant_settings/);
  assert.match(cloneLauncher, /016_messenger_enhancements\.sql/);
  assert.match(cloneLauncher, /\-ne 3/);
  assert.match(cloneLauncher, /AI_CLONE_SCHEMA_NOT_READY/);
  assert.match(cloneLauncher, /Read-Host 'Gemini API key \(SecureString\)' -AsSecureString/);
});

test('Gemini model verifier never prints response or key', () => {
  assert.match(verifier, /x-goog-api-key/);
  assert.match(verifier, /supportedGenerationMethods/);
  assert.match(verifier, /generateProbe/);
  assert.match(verifier, /MAX_GENERATION_ATTEMPTS = 3/);
  assert.match(verifier, /gemini-3\.5-flash-lite/);
  assert.match(verifier, /async function main/);
  assert.match(verifier, /GEMINI_MODEL_CHECK=PASS/);
  assert.doesNotMatch(verifier, /console\.log\(.*key|console\.log\(.*response/i);
  assert.match(launcher, /System\.Diagnostics\.ProcessStartInfo/);
  assert.match(launcher, /checkResult\.ExitCode/);
  assert.match(launcher, /AI_MODEL = 'gemini-3\.5-flash-lite'/);
  assert.match(launcher, /verifiedModel/);
  assert.match(launcher, /AI_QA_APP_PORT_IN_USE_STOP_EXISTING_FIRST/);
});
