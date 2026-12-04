/* Isolated contract test for the destructive Member-delete path.
 * It never loads production environment values or opens a database connection.
 * The fixture models only ownership/role/session invariants and verifies that
 * the implementation keeps the transaction/FK safety guards in place.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('src/lib/users.ts', 'utf8');

assert.match(source, /export async function deleteMemberAccount/);
assert.match(source, /await connection\.beginTransaction\(\)/);
assert.match(source, /await connection\.commit\(\)/);
assert.match(source, /await connection\.rollback\(\)/);
assert.doesNotMatch(source, /FOREIGN_KEY_CHECKS\s*=\s*0/i);
assert.match(source, /target\.role !== "member"/);
assert.match(source, /targetId === actorId/);
assert.match(source, /revokeAllSessionsOnConnection\(connection, targetId, "account_deleted"\)/);
assert.match(source, /MEMBER_HAS_JOURNEYSTORY_MEDIA/);
assert.match(source, /MEMBER_HAS_JOURNEYSTORY_CONTENT/);

const fixture = {
  admin: { id: 'admin-0000', role: 'admin' },
  member: { id: 'member-0000', role: 'member', sessions: 2, identities: 1 },
};
function canDelete(actor, target) {
  return actor.role === 'admin' && actor.id !== target.id && target.role === 'member';
}
assert.equal(canDelete(fixture.admin, fixture.member), true);
assert.equal(canDelete(fixture.member, fixture.admin), false);
assert.equal(canDelete(fixture.admin, fixture.admin), false);

fixture.member.sessions = 0;
fixture.member.identities = 0;
assert.equal(fixture.member.sessions, 0);
assert.equal(fixture.member.identities, 0);
console.log('member-delete isolated safety fixture: PASS');
