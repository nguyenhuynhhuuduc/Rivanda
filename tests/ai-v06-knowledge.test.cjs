const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const knowledge = fs.readFileSync('src/lib/ai/knowledge.ts', 'utf8');
const route = fs.readFileSync('src/app/api/ai/chat/route.ts', 'utf8');

test('V0.6 retrieval ranks Vietnamese queries across public sources', () => {
  assert.match(knowledge, /normalizeSearch/);
  assert.match(knowledge, /ALIASES/);
  assert.match(knowledge, /community_comments/);
  assert.match(knowledge, /communityTopics/);
  assert.match(knowledge, /listPhotos/);
  assert.match(knowledge, /listAlbums/);
  assert.match(knowledge, /Public statistics/);
});

test('V0.6 product knowledge explains community capabilities without private data', () => {
  assert.match(knowledge, /Messenger/);
  assert.match(knowledge, /Friends/);
  assert.match(knowledge, /Stranger Chat/);
  assert.match(knowledge, /không đọc nội dung hội thoại/);
  assert.doesNotMatch(knowledge, /FROM messages\b|FROM stranger_chat_messages\b/i);
  assert.doesNotMatch(knowledge, /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE)\s/i);
});

test('Stranger Chat knowledge distinguishes prohibited content from age eligibility', () => {
  assert.match(knowledge, /nội dung 18\+/);
  assert.match(knowledge, /khiêu dâm/);
  assert.match(knowledge, /quấy rối/);
  assert.match(knowledge, /gạ gẫm tình dục/);
  assert.match(knowledge, /không diễn giải nội quy này thành điều kiện chỉ người từ 18 tuổi/i);
  assert.match(knowledge, /Do not turn that content prohibition into a claim that only people aged 18 or older may use/);
  assert.doesNotMatch(knowledge, /Stranger Chat là[^\n]+có điều kiện 18\+/);
});

test('V0.6 freshness reads current public state instead of a static snapshot', () => {
  assert.match(knowledge, /published_at <= NOW\(6\)/);
  assert.match(knowledge, /ORDER BY p\.published_at DESC/);
  assert.match(knowledge, /publicBlogEntries\(/);
  assert.match(knowledge, /listPhotos\(\{ statuses: PUBLIC/);
  assert.match(knowledge, /journeyCollections\(\)/);
  assert.match(knowledge, /listAlbums\(true\)/);
});

test('V0.6 retrieval receives the authenticated viewer for block/privacy filtering', () => {
  assert.match(route, /retrievePublicKnowledge\(message\.trim\(\), user \? \{ id: user\.id, role: user\.role \} : null\)/);
  assert.match(knowledge, /community_blocks/);
  assert.match(knowledge, /\/FounderTheLiems/);
});

console.log('ai-v06 knowledge static checks: PASS');
