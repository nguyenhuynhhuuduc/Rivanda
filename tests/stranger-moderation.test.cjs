const test=require('node:test');const assert=require('node:assert/strict');const {discoveryLoader}=require('./helpers/discovery-loader.cjs');
const db={query:async()=>[[{id:'76000000-0000-4000-8000-000000000099',normalized_phrase:'chuyen tien',action:'warn'}]]};
const moderation=discoveryLoader(db)('src/lib/stranger-moderation.ts');
test('normalizes Vietnamese accents and repeated characters without matching harmless text',()=>{
  assert.equal(moderation.normalizeStrangerText('Chuyển tiền!!!'),'chuyen tien');
  assert.equal(moderation.normalizeStrangerText('Xin chào cộng đồng'),'xin chao cong dong');
  assert.equal(moderation.moderationFingerprint('76000000-0000-4000-8000-000000000001','Chuyển tiền'),moderation.moderationFingerprint('76000000-0000-4000-8000-000000000001','chuyen tien'));
});
test('returns warning for configured phrase and blocks built-in harmful phrase',async()=>{
  const configured=await moderation.moderateStrangerText('Bạn hãy CHUYỂN TIỀN ngay');
  assert.equal(configured.action,'warn');
  const builtin=await moderation.moderateStrangerText('kill you');
  assert.equal(builtin.action,'escalate');
  const safe=await moderation.moderateStrangerText('Mình thích đi du lịch');
  assert.equal(safe.action,'allow');
});
console.log('stranger-moderation: PASS');
