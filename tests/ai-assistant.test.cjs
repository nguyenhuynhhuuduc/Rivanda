const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const route = fs.readFileSync('src/app/api/ai/chat/route.ts', 'utf8');
const provider = fs.readFileSync('src/lib/ai/provider.ts', 'utf8');
const widget = fs.readFileSync('src/components/ai/TheLiemsAiWidget.tsx', 'utf8');
const knowledge = fs.readFileSync('src/lib/ai/knowledge.ts', 'utf8');
const rateLimit = fs.readFileSync('src/lib/ai/rate-limit.ts', 'utf8');
const config = fs.readFileSync('src/lib/ai/config.ts', 'utf8');
const adminActions = fs.readFileSync('src/app/admin/ai/actions.ts', 'utf8');
const adminPage = fs.readFileSync('src/app/admin/ai/page.tsx', 'utf8');

test('AI credentials stay server-side', () => {
  assert.match(provider, /GEMINI_API_KEY/);
  assert.match(provider, /OPENAI_API_KEY/);
  assert.doesNotMatch(widget, /GEMINI_API_KEY|OPENAI_API_KEY|NEXT_PUBLIC_/);
  assert.doesNotMatch(route, /process\.env\.(GEMINI|OPENAI)_API_KEY/);
});

test('AI route validates origin, input and quota before provider call', () => {
  assert.match(route, /sameOrigin/);
  assert.match(route, /appUrl\(\)/);
  assert.match(route, /2_000/);
  assert.match(route, /reserveAiRequest/);
  assert.match(route, /resolveClientIp/);
  assert.match(route, /aiReadiness/);
  assert.match(route, /allowedCodes/);
  assert.match(route, /completeWithProvider\(buildPrompt\([\s\S]*?\), config\)/);
});

test('RAG is public read-only and excludes private context', () => {
  assert.match(knowledge, /communityFeed/);
  assert.match(knowledge, /publicBlogEntries/);
  assert.match(knowledge, /journeyCollections/);
  assert.match(knowledge, /public context/);
  assert.match(knowledge, /Never reveal private data/);
  assert.match(knowledge, /photoCount/);
  assert.doesNotMatch(knowledge, /INSERT\s|UPDATE\s|DELETE\s|DROP\s/i);
});

test('provider has timeout and safe error categories', () => {
  assert.match(provider, /TIMEOUT_MS/);
  assert.match(provider, /AI_PROVIDER_RATE_LIMIT/);
  assert.match(provider, /AI_PROVIDER_AUTH/);
  assert.match(provider, /AI_PROVIDER_TIMEOUT/);
  assert.match(provider, /AI_PROVIDER_NETWORK/);
  assert.match(provider, /x-goog-api-key/);
});

test('RAG covers public Cyber Lab and conversation context without weakening quota failures', () => {
  assert.match(knowledge, /publicCyberLab/);
  assert.match(knowledge, /listPosts/);
  assert.match(route, /history/);
  assert.match(widget, /navigator\.clipboard/);
  assert.match(rateLimit, /fail closed/);
  assert.doesNotMatch(rateLimit, /persistentReady = false;\s*return reserveMemory/);
  assert.match(rateLimit, /recordAiSuccess/);
  assert.match(rateLimit, /ATTEMPT_MULTIPLIER/);
});

test('conversation prompt avoids scripted repetition and preserves first-turn context', () => {
  assert.match(knowledge, /This is the first turn/);
  assert.match(knowledge, /This is a continuation/);
  assert.match(knowledge, /Do not use scripted openings/);
  assert.match(knowledge, /unaccented Vietnamese/);
  assert.match(knowledge, /never guess or invent totals/);
});

test('quota defaults and admin controls are database-backed', () => {
  assert.match(config, /dailyGuestLimit: qaUnlimited \? 0 : positiveInt/);
  assert.match(config, /dailyMemberLimit: qaUnlimited \? 0 : positiveInt/);
  assert.match(config, /getAiConfig/);
  assert.match(adminActions, /updateAiSettingsAction/);
  assert.match(adminActions, /ai_assistant_settings/);
  assert.match(adminPage, /Guest\/ngày/);
  assert.match(adminPage, /Member\/ngày/);
  assert.match(adminPage, /Admin không giới hạn/);
  assert.match(adminPage, /Tổng request\/ngày/);
});

test('AI widget supports persistent, bounded drag interactions', () => {
  assert.match(widget, /theliems-ai-position-v1/);
  assert.match(widget, /localStorage\.getItem\(POSITION_KEY\)/);
  assert.match(widget, /localStorage\.setItem\(POSITION_KEY/);
  assert.match(widget, /clampPosition/);
  assert.match(widget, /onPointerDown=\{\(event\) => beginDrag\("launcher", event\)\}/);
  assert.match(widget, /onPointerDown=\{\(event\) => beginDrag\("panel", event\)\}/);
  assert.match(widget, /suppressLauncherClick/);
  assert.match(widget, /Đặt lại vị trí trợ lý/);
  assert.match(widget, /addEventListener\("resize"/);
});
