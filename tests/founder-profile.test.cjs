const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const { blogLoader } = require('./helpers/blog-loader.cjs');

const noDb = { query: () => { throw Error('UNEXPECTED_REAL_DB'); } };

test('founder-profile: giá trị mặc định, cập nhật tên & ảnh WebP hợp lệ, chặn SVG/file giả và xóa ảnh cũ', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'founder-prof-test-'));
  try {
    const mod = blogLoader(noDb, {
      './uploads': { UPLOAD_DIR: tmpDir },
    })('src/lib/founder-profile.ts');

    const initial = await mod.getFounderProfile();
    assert.equal(initial.displayName, 'HuuDuc Nguyen');
    assert.equal(initial.avatarFile, null);

    // Chặn tên rỗng, tên quá 80 ký tự, SVG, file giả
    await assert.rejects(mod.updateFounderProfile({ displayName: '   ' }));
    await assert.rejects(mod.updateFounderProfile({ displayName: 'A'.repeat(81) }));
    await assert.rejects(mod.saveFounderAvatar(new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' })));
    await assert.rejects(mod.saveFounderAvatar(new File(['not-an-image'], 'fake.png', { type: 'image/png' })));

    // Upload ảnh 1 hợp lệ -> WebP
    const png1 = await sharp({ create: { width: 120, height: 150, channels: 3, background: '#172d46' } }).png().toBuffer();
    const file1 = await mod.saveFounderAvatar(new File([png1], 'portrait1.png', { type: 'image/png' }));
    assert.match(file1, /^[a-f0-9-]{36}\.webp$/);

    const updated1 = await mod.updateFounderProfile({ displayName: 'HuuDuc Nguyen', newAvatarFile: file1 });
    assert.equal(updated1.displayName, 'HuuDuc Nguyen');
    assert.equal(updated1.avatarFile, file1);
    assert.equal(mod.founderAvatarUrl(updated1.avatarFile), `/api/founder/avatar/${file1}`);

    // Đổi sang ảnh 2 -> xóa ảnh 1 cũ an toàn
    const png2 = await sharp({ create: { width: 120, height: 150, channels: 3, background: '#b58b57' } }).png().toBuffer();
    const file2 = await mod.saveFounderAvatar(new File([png2], 'portrait2.png', { type: 'image/png' }));
    const updated2 = await mod.updateFounderProfile({ newAvatarFile: file2 });
    assert.equal(updated2.avatarFile, file2);
    assert.equal(fs.existsSync(path.join(tmpDir, 'founder-profile', file1)), false);
    assert.equal(fs.existsSync(path.join(tmpDir, 'founder-profile', file2)), true);

    // Gỡ ảnh về placeholder
    const cleared = await mod.updateFounderProfile({ displayName: 'TheLiems', removeAvatar: true });
    assert.equal(cleared.displayName, 'TheLiems');
    assert.equal(cleared.avatarFile, null);
    assert.equal(fs.existsSync(path.join(tmpDir, 'founder-profile', file2)), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('founder-profile API: luôn chặn guest (401) và member thường (403) ở server', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'founder-api-test-'));
  let currentUser = null;
  try {
    const load = blogLoader(noDb, {
      'next/cache': { revalidatePath() {} },
      'next/server': {
        NextResponse: {
          json: (body, init = {}) => ({ status: init.status ?? 200, body }),
        },
      },
      '@/lib/auth': { getCurrentUser: async () => currentUser },
      './uploads': { UPLOAD_DIR: tmpDir },
      '@/lib/uploads': { UPLOAD_DIR: tmpDir },
    });
    const route = load('src/app/api/founder/profile/route.ts');

    const makeReq = (name = 'TheLiems') => {
      const fd = new FormData();
      fd.set('displayName', name);
      return { formData: async () => fd };
    };

    // Guest -> 401
    currentUser = null;
    const rGuest = await route.POST(makeReq('Hacker'));
    assert.equal(rGuest.status, 401);

    // Member -> 403
    currentUser = { id: 'u1', role: 'member' };
    const rMember = await route.POST(makeReq('Hacker'));
    assert.equal(rMember.status, 403);

    // Admin -> 200
    currentUser = { id: 'a1', role: 'admin' };
    const rAdmin = await route.POST(makeReq('TheLiems Official'));
    assert.equal(rAdmin.status, 200);
    assert.equal(rAdmin.body.displayName, 'TheLiems Official');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
