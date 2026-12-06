const assert = require("node:assert/strict");
const fs = require("node:fs");

const runner = fs.readFileSync("scripts/migrate-ai-015.cjs", "utf8");
const sql = fs.readFileSync("sql/planned/015_ai_assistant.sql", "utf8");

assert.match(runner, /AI_QA_ONLY/);
assert.match(runner, /AI_QA_BACKUP_CONFIRMED/);
assert.match(runner, /AI_015_RAILWAY_TARGET_REQUIRED/);
assert.match(runner, /AI_015_RAILWAY_BACKUP_RECEIPT_INVALID_OR_EXPIRED/);
assert.match(runner, /AI_015_MAINTENANCE_REQUIRED/);
assert.match(runner, /--railway-check/);
assert.match(runner, /--railway-apply/);
assert.match(runner, /AI_QA_PORT_REJECTED/);
assert.match(runner, /AI_015_PARTIAL_STATE/);
assert.match(runner, /GET_LOCK/);
assert.match(runner, /unknown_or_partial/);
assert.doesNotMatch(runner, /DROP\s|TRUNCATE\s|DELETE\s/i);
assert.match(sql, /ai_assistant_settings/);
assert.match(sql, /ai_usage_buckets/);
assert.match(sql, /ai_feedback/);
assert.doesNotMatch(sql, /^\s*(DROP|TRUNCATE|DELETE)\b/im);
console.log("ai-015 migration static checks: PASS");
