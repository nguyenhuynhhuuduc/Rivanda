const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const launcher = fs.readFileSync('scripts/start-ai-qa.ps1', 'utf8');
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
