const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const { blogLoader } = require('./helpers/blog-loader.cjs');

const noDb = { query: () => { throw Error('UNEXPECTED_REAL_DB'); } };

test('editor-markdown: parse Heading, định dạng chữ, danh sách, blockquote, code, bảng GFM và nhiều ảnh inline an toàn', () => {
  const mod = blogLoader(noDb)('src/lib/editor-markdown.ts');
  const md = [
    '## Mở đầu hành trình',
    '',
    'Đoạn văn có **chữ đậm**, *in nghiêng*, ~~gạch ngang~~, `inline` và [Rivanda](https://example.com).',
    '',
    '![Hoàng hôn Phú Quốc](/api/editor/images/11111111-1111-4111-8111-111111111111.webp "Ảnh chụp lúc 17h30")',
    '',
    'Đoạn văn ngay bên dưới ảnh thứ nhất.',
    '',
    '### Danh sách & Trích dẫn',
    '',
    '- Mục một',
    '- Mục hai',
    '',
    '> Trích dẫn thực tế',
    '',
    '![Bữa tối](/api/editor/images/22222222-2222-4222-8222-222222222222.webp)',
    '',
    '| Cột A | Cột B |',
    '| --- | --- |',
    '| 1 | 2 |',
  ].join('\n');

  const html = mod.markdownToEditorHtml(md);
  assert.match(html, /<h2>Mở đầu hành trình<\/h2>/);
  assert.match(html, /<strong>chữ đậm<\/strong>/);
  assert.match(html, /<em>in nghiêng<\/em>/);
  assert.match(html, /<del>gạch ngang<\/del>/);
  assert.match(html, /<a href="https:\/\/example\.com">Rivanda<\/a>/);
  assert.match(html, /data-editor-image="1"/);
  assert.match(html, /data-caption="Ảnh chụp lúc 17h30"/);
  assert.match(html, /22222222-2222-4222-8222-222222222222\.webp/);
  assert.match(html, /<ul><li>Mục một<\/li><li>Mục hai<\/li><\/ul>/);
  assert.match(html, /<blockquote><p>Trích dẫn thực tế<\/p><\/blockquote>/);
  assert.match(html, /data-raw-md="/);
});

test('editor-markdown: chặn XSS HTML thô và URL javascript:/data:', () => {
  const mod = blogLoader(noDb)('src/lib/editor-markdown.ts');
  const html = mod.markdownToEditorHtml('<script>alert(1)</script> [click](javascript:alert(1)) ![x](javascript:alert(1))');
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('href="javascript:'));
  assert.ok(!html.includes('data-editor-image="1"'));
  assert.equal(mod.isSafeEditorUrl('javascript:alert(1)'), false);
  assert.equal(mod.isSafeEditorImageUrl('data:image/svg+xml,<svg/>'), false);
  assert.equal(mod.isSafeEditorImageUrl('/api/editor/images/11111111-1111-4111-8111-111111111111.webp'), true);
});

test('editor-markdown: căn lề văn bản, căn chỉnh & kích thước ảnh hợp lệ, TOC vẫn nhận heading căn lề', () => {
  const mod = blogLoader(noDb)('src/lib/editor-markdown.ts');
  const toc = blogLoader(noDb)('src/lib/toc.ts');

  const md = [
    ':::align center',
    '',
    '## Tiêu đề căn giữa',
    '',
    ':::',
    '',
    'Đoạn căn trái mặc định có **chữ đậm**.',
    '',
    ':::align right',
    '',
    'Đoạn căn phải với [liên kết](https://example.com).',
    '',
    ':::',
    '',
    ':::align justify',
    '',
    'Đoạn căn đều hai bên cho văn bản dài.',
    '',
    ':::',
    '',
    '![Ảnh 1](/api/editor/images/11111111-1111-4111-8111-111111111111.webp "Chú thích 1"){align=left width=50%}',
    '',
    '![Ảnh 2](/api/editor/images/22222222-2222-4222-8222-222222222222.webp){align=right width=420px}',
  ].join('\n');

  const html = mod.markdownToEditorHtml(md);
  assert.match(html, /<h2 data-align="center">Tiêu đề căn giữa<\/h2>/);
  assert.match(html, /<p data-align="right">Đoạn căn phải/);
  assert.match(html, /<p data-align="justify">Đoạn căn đều hai bên/);
  assert.match(html, /data-align="left" data-width="50%"/);
  assert.match(html, /data-align="right" data-width="420px"/);
  assert.match(html, /data-resize-handle="se"/);

  // Kiểm tra TOC vẫn trích xuất tiêu đề căn giữa chính xác, không dính cú pháp :::align
  const items = toc.extractToc(md);
  assert.equal(items.length, 1);
  assert.equal(items[0].text, 'Tiêu đề căn giữa');
  assert.equal(items[0].id, 'tieu-de-can-giua');

  // Kiểm tra allowlist kích thước/căn chỉnh ảnh chặn giá trị ngoài giới hạn hoặc CSS injection
  assert.equal(mod.normalizeImageWidth('50%'), '50%');
  assert.equal(mod.normalizeImageWidth('420px'), '420px');
  assert.equal(mod.normalizeImageWidth('5%'), null);
  assert.equal(mod.normalizeImageWidth('150%'), null);
  assert.equal(mod.normalizeImageWidth('40px'), null);
  assert.equal(mod.normalizeImageWidth('9999px'), null);
  assert.equal(mod.normalizeImageWidth('100vw;color:red'), null);
  assert.equal(mod.normalizeImageAlign('center'), 'center');
  assert.equal(mod.normalizeImageAlign('justify'), null);
  assert.equal(
    mod.formatMarkdownImage('/api/editor/images/11111111-1111-4111-8111-111111111111.webp', 'Alt', 'Cap', 'right', '75%'),
    '![Alt](/api/editor/images/11111111-1111-4111-8111-111111111111.webp "Cap"){align=right width=75%}'
  );
});

test('editor-images: giải mã PNG hợp lệ thành WebP + sidecar; chặn SVG, MIME giả và file > 5MB', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'editor-img-test-'));
  try {
    const mod = blogLoader(noDb, {
      './uploads': { UPLOAD_DIR: tmpDir },
    })('src/lib/editor-images.ts');

    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#172d46' } }).png().toBuffer();
    const saved = await mod.saveEditorImage(new File([png], 'sample.png', { type: 'image/png' }), {
      uploaderId: '10000000-0000-4000-8000-000000000002',
      scope: 'blog',
    });
    assert.match(saved.file, /^[a-f0-9-]{36}\.webp$/);
    assert.equal(saved.url, `/api/editor/images/${saved.file}`);
    assert.equal(saved.width, 40);
    const outPath = path.join(tmpDir, 'editor-images', saved.file);
    assert.equal((await sharp(fs.readFileSync(outPath)).metadata()).format, 'webp');
    const meta = await mod.readEditorImageMeta(saved.file);
    assert.equal(meta.uploaderId, '10000000-0000-4000-8000-000000000002');
    assert.equal(meta.scope, 'blog');

    // Chặn SVG, sai MIME, đuôi file nguy hiểm, vượt 5MB
    await assert.rejects(mod.saveEditorImage(new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' }), { uploaderId: 'u1', scope: 'blog' }));
    await assert.rejects(mod.saveEditorImage(new File(['<svg/>'], 'fake.png', { type: 'image/png' }), { uploaderId: 'u1', scope: 'blog' }));
    await assert.rejects(mod.saveEditorImage(new File([png], 'shell.php', { type: 'image/png' }), { uploaderId: 'u1', scope: 'blog' }));
    await assert.rejects(mod.saveEditorImage(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }), { uploaderId: 'u1', scope: 'blog' }));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('editor-images ACL: ảnh nháp/chưa lưu chỉ cho tác giả & Admin; Blog công khai mở public; Cyber Lab công khai cần đăng nhập', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'editor-acl-test-'));
  let rows = [];
  const fakeDb = { query: async () => [rows] };
  try {
    const mod = blogLoader(fakeDb, {
      './uploads': { UPLOAD_DIR: tmpDir },
    })('src/lib/editor-images.ts');

    const png = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#b58b57' } }).png().toBuffer();
    const author = { id: '10000000-0000-4000-8000-000000000002', role: 'member' };
    const other = { id: '10000000-0000-4000-8000-000000000003', role: 'member' };
    const admin = { id: '10000000-0000-4000-8000-000000000001', role: 'admin' };

    const saved = await mod.saveEditorImage(new File([png], 'inline.png', { type: 'image/png' }), {
      uploaderId: author.id,
      scope: 'blog',
    });

    // 1. Chưa lưu bài vào DB (rows = [])
    assert.equal((await mod.editorImageAccess(saved.file, null)).allowed, false);
    assert.equal((await mod.editorImageAccess(saved.file, other)).allowed, false);
    assert.equal((await mod.editorImageAccess(saved.file, author)).allowed, true);
    assert.equal((await mod.editorImageAccess(saved.file, admin)).allowed, true);

    // 2. Nằm trong bài Blog nháp
    rows = [{ type: 'blog', status: 'draft', author_id: author.id, has_detail: 'p1', workflow_state: 'draft', deleted_at: null }];
    assert.equal((await mod.editorImageAccess(saved.file, null)).allowed, false);
    assert.equal((await mod.editorImageAccess(saved.file, other)).allowed, false);
    assert.equal((await mod.editorImageAccess(saved.file, author)).allowed, true);
    assert.equal((await mod.editorImageAccess(saved.file, admin)).allowed, true);

    // 3. Nằm trong bài Blog đã xuất bản
    rows = [{ type: 'blog', status: 'published', author_id: author.id, has_detail: 'p1', workflow_state: 'published', deleted_at: null }];
    const pub = await mod.editorImageAccess(saved.file, null);
    assert.equal(pub.allowed, true);
    assert.equal(pub.isPublic, true);

    // 4. Nằm trong bài Cyber Lab đã xuất bản (yêu cầu đăng nhập)
    rows = [{ type: 'hacking', status: 'published', author_id: admin.id, has_detail: null, workflow_state: null, deleted_at: null }];
    assert.equal((await mod.editorImageAccess(saved.file, null)).allowed, false);
    assert.equal((await mod.editorImageAccess(saved.file, other)).allowed, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
