# BÁO CÁO KIỂM TOÁN TOÀN DIỆN & BÀN GIAO KỸ THUẬT — THELIEMS PERSONAL WEBSITE

- **Ngày kiểm tra:** 23/12/2026 (múi giờ +07:00)
- **Thư mục dự án chính:** `d:\personal-site`
- **Thư mục backup đi kèm trong workspace:** `d:\TheLiems-Backups`
- **Chế độ kiểm tra:** **Chỉ đọc (Read-only Audit)** — không sửa source code, không chạy migration, không kết nối/ghi database thật, không deploy, không cài/gỡ package, không commit/reset Git, không thay đổi `.env`/`.env.local`, bảo toàn nguyên trạng mọi file backup.
- **Nguyên tắc bảo mật báo cáo:** Không trích xuất hoặc lưu bất kỳ mật khẩu, API key, token, session secret hay database credential nào; chỉ ghi tên biến môi trường và trạng thái `SET` / `EMPTY`.

---

## METADATA KIỂM TOÁN (PHẠM VI, LỆNH ĐÃ CHẠY, BẰNG CHỨNG & ĐỘ TIN CẬY)

### Phạm vi kiểm tra
- Toàn bộ source code, cấu hình, SQL migration, script vận hành, test suite và tài liệu trong `d:\personal-site` (`385` file dưới `src/`, `17` file SQL/contract dưới `sql/`, `27` script dưới `scripts/`, `56` file test dưới `tests/`).
- Toàn bộ cấu trúc, manifest, receipt và kiểm tra định danh nội dung của `d:\TheLiems-Backups` (`1.594` file, `52` thư mục, `2,44 GB`), `d:\personal-site\backup`, và 2 file `.sql` lẻ ở thư mục gốc `d:\personal-site`.
- Lịch sử Git của `d:\personal-site` (nhánh `demo-v0.1` và `main`).

### Quy ước mức độ tin cậy trong báo cáo
- **Xác minh trực tiếp (Cao — Source/CLI):** Đọc trực tiếp mã nguồn, Git, filesystem hoặc chạy lệnh chỉ đọc tại ngày 23/12/2026.
- **Xác minh qua test tự động (Trung bình–Cao — Mock/Static):** Chạy `tsc` và 34 bộ test đơn vị/tĩnh không chạm DB/filesystem thật.
- **Bằng chứng lịch sử (Trung bình — Manifest/Tài liệu cũ):** Suy ra từ manifest/receipt backup (04–06/12/2026) và `PROJECT_CONTEXT.md` (cập nhật cuối 03/12/2026), **không thay thế xác minh runtime hôm nay**.
- **`UNKNOWN` (Chưa xác minh được):** Không có quyền/không được phép truy cập runtime thật (MySQL local 3306, MySQL Railway, Railway Dashboard/Variables, OAuth/SMTP/Brevo/Gemini thật).

### Các lệnh read-only đã chạy thực tế
1. Liệt kê cấu trúc thư mục và kiểm kê dung lượng `d:\personal-site` và `d:\TheLiems-Backups` (PowerShell `Get-ChildItem`, chỉ đọc).
2. Kiểm tra Git chỉ đọc: `git status --short --branch`, `git branch -a`, `git log --all --graph --oneline`, `git rev-list`, `git diff --stat`, `git show --stat` cho các commit release chính.
3. Kiểm tra phiên bản môi trường & cấu hình khóa `.env.local` (chỉ xuất tên biến + `SET`/`EMPTY`, không đọc giá trị): `node -v`, `npm -v`.
4. Kiểm tra tính nhất quán package: `npm --prefix d:\personal-site ls --depth=0`.
5. Kiểm tra TypeScript không ghi output: `node d:\personal-site\node_modules\typescript\bin\tsc -p d:\personal-site\tsconfig.json --noEmit --incremental false --pretty false` → **PASS (exit 0)**.
6. Chạy **34/56 file test đơn vị/tĩnh thuần túy** (không chạm MySQL, không Playwright, không ghi đĩa): `node --test <34 files>` → **253/266 PASS, 13 FAIL** (chi tiết nguyên nhân ở Phần 7 và mục Kiểm tra an toàn).

### Các nhóm file trọng tâm đã đọc trực tiếp
- Tài liệu & cấu hình gốc: `AGENTS.md`, `PROJECT_CONTEXT.md`, `README.md`, `STAGING_DEPLOY_CHECKLIST.md`, `package.json`, `next.config.mjs`, `tsconfig.json`, `railway.json`, `Dockerfile`, `.dockerignore`, `.env.example`, `.gitignore`.
- Toàn bộ nhóm Founder Profile: `src/app/(light)/FounderTheLiems/page.tsx`, `src/lib/founder-profile.ts`, `src/app/api/founder/*`, `src/components/founder/*`, `uploads/founder-profile/profile.json`.
- Public, Shell, i18n, AI: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/fonts.css`, `src/app/globals.css`, `src/components/site/*`, `src/components/home/*`, `src/lib/i18n*.ts`, `src/components/ai/TheLiemsAiWidget.tsx`, `src/app/api/ai/chat/route.ts`, `src/lib/ai/*`, `src/app/admin/ai/*`.
- JourneyStory, Blog, Cyber Lab: `src/app/(light)/journeystory/*`, `src/components/journeystory/*`, `src/lib/journeystory-*.ts`, `src/app/(light)/documents/blog/*`, `src/app/(light)/account/blog/*`, `src/app/admin/blog/*`, `src/components/blog/*`, `src/components/editor/RichTextEditor.tsx`, `src/lib/blog-*.ts`, `src/lib/editor-*.ts`, `src/app/(dark)/cyber-lab/*`, `src/components/cyber-lab/*`, `src/lib/cyber-*.ts`, `src/lib/simulator-*.ts`, `src/lib/practice-session.ts`.
- Auth, Account, Community, Messenger, Stranger Chat, Admin: `src/app/(auth)/*`, `src/app/api/auth/*`, `src/lib/auth*.ts`, `src/lib/oauth*.ts`, `src/lib/session-registry.ts`, `src/lib/mail.ts`, `src/lib/users.ts`, `src/lib/permissions.ts`, `src/app/(light)/account/*`, `src/app/(light)/profile/*`, `src/app/(light)/discovery/*`, `src/lib/discovery-community/*`, `src/app/(light)/messages/*`, `src/app/api/messages/*`, `src/lib/chat/*`, `src/app/api/discovery/anonymous/route.ts`, `src/lib/stranger-*.ts`, `src/app/admin/*`, `src/lib/admin-stats.ts`.
- Database, Storage & Railway: `sql/001..004`, `sql/planned/000..016`, `scripts/init-db.mjs`, `scripts/migrate-*.mjs/.cjs`, `scripts/check-schema.mjs`, `scripts/check-full-qa-schema.mjs`, `scripts/runtime-config.mjs`, `scripts/container-entrypoint.mjs`, `scripts/start.mjs`, `scripts/apply-auth-qa-fixture.cjs`, `src/proxy.ts`, `src/lib/db.ts`, `src/lib/uploads.ts`, `src/lib/image-access.ts`, `src/app/uploads/[file]/route.ts`, `src/app/api/health/route.ts`.
- Backup manifests & receipts: toàn bộ `*MANIFEST*.json`, `*RECEIPT*.json`, `*.meta.json`, `blog_topics-before-fix.json`, `ssh.stderr.log` trong `d:\TheLiems-Backups`, `backup/community-topics-before-20261205.sql` và phần header DDL (không dump dữ liệu) của các file `.sql`.

### Các nội dung không thể xác minh (`UNKNOWN`)
- **Trạng thái MySQL local (`127.0.0.1:3306`, `personal_site`) hiện tại:** `UNKNOWN` (không kết nối DB theo nguyên tắc an toàn).
- **Trạng thái MySQL & Web Service trên Railway hiện tại (23/12/2026):** `UNKNOWN` (không có quyền truy cập Railway live; chỉ có bằng chứng lịch sử từ các backup receipt ngày 04–06/12/2026 cho thấy dự án từng có môi trường Railway `staging`, project ID `7d5099dd-5623-41c5-a103-0b4fd61c6a27`).
- **Trạng thái tên miền `theliems.blog`, DNS, TLS, Railway Variables hiện đang bật (`PUBLIC_BETA`, `AUTH_PERSISTENCE`, `AUTH_SESSION_REGISTRY`, `EMAIL_PROVIDER`, `AI_ENABLED`, `TRUSTED_PROXY`):** `UNKNOWN`.
- **Hoạt động thực tế của bên thứ ba (Google OAuth, Facebook OAuth, Brevo/Resend/SMTP, Gemini/OpenAI API):** `UNKNOWN`.
- **Trạng thái mã hóa DPAPI của backup trên máy/user khác:** Các file `.key.dpapi` / `.dpapi` được mã hóa theo Windows `DPAPI CurrentUser`; chưa giải mã thử (read-only), nhưng nếu đổi Windows user/máy sẽ không giải mã được.
- **Responsive thực tế trên browser/thiết bị thật và `npm run build` / `npm audit` hiện tại:** `UNKNOWN` (không chạy `npm run build` trong workspace để tránh ghi đè `.next`; sandbox không có mạng để chạy `npm audit`).

---

## PHẦN 1 – TỔNG QUAN

### 1.1 Tình trạng tổng thể dự án
Dự án **TheLiems Personal Website** (`d:\personal-site`) đã phát triển **vượt xa mốc tài liệu `PROJECT_CONTEXT.md`** (dừng ở ngày 03/12/2026). Trên nhánh Git hiện tại **`demo-v0.1`** (commit HEAD `ecc2922`, ngày **06/12/2026** — trước `main` 33 commit), dự án đã trở thành một nền tảng full-stack đa phân hệ quy mô lớn gồm:
- Website công khai song ngữ (VI/EN) với Light/Dark Mode, font tự host (`Be Vietnam Pro`, `JetBrains Mono`, `Inter`, `Playfair Display`, `DM Serif Display`).
- **JourneyStory** (bộ sưu tập hành trình, thư viện ảnh, slider trang chủ) & **Founder Profile** (`/FounderTheLiems` với thẻ kéo thả vật lý).
- **Blog System** đầy đủ quy trình biên tập/kiểm duyệt + **Rich Text Editor** tự viết.
- **Discovery Community** (mạng xã hội cộng đồng: bài đăng, ảnh, like, comment 2 cấp, save, follow, thông báo, online presence, chặn người dùng).
- **Messenger Realtime (SSE)** (trang `/messages` + MiniChat dock + file đính kèm + message requests + âm thanh thông báo) & **Stranger Chat** (chat ẩn danh 18+ có kiểm duyệt).
- **Cyber Lab** (kho bài viết bảo mật + môi trường giả lập Kali Desktop & xterm chạy hoàn toàn trên RAM trình duyệt + cấp Virtual IP thật từ DB; chưa có Linux microVM thật).
- **TheLiems AI (V0.4–V0.6)** (widget trợ lý AI nổi toàn site, hỗ trợ Gemini/OpenAI, RAG truy vấn trực tiếp dữ liệu công khai, trang quản trị `/admin/ai`).
- **Hệ thống Authentication nâng cao** (Email + OTP 6 số, Google/Facebook OAuth, Session Registry, hỗ trợ SMTP + Resend + Brevo HTTPS API) & **Admin CMS** 18+ trang quản trị.

Tuy nhiên, quá trình phát triển tăng tốc mạnh trong 3 ngày **04–06/12/2026** (nhiều đợt deploy lên Railway `staging` từ Beta v0.1 → Community V0.3 → AI V0.4 → Messenger v0.5 → AI V0.6, xen kẽ sự cố thu hồi dữ liệu ảnh ngày 04/12/2026) đã để lại **một số lỗi bảo mật/chức năng nghiêm trọng mới phát sinh, tính năng xóa thành viên đang bị khóa khẩn cấp, bộ test cũ bị lệch sau đợt song ngữ hóa, và sự phân mảnh về migration/preflight** cần xử lý trước khi đẩy production rộng rãi.

### 1.2 Công nghệ & Phiên bản (xác minh trực tiếp)

| Hạng mục | Chi tiết xác minh | Nguồn |
|---|---|---|
| **Framework** | **Next.js `16.4.5`** (App Router, Turbopack, `src/proxy.ts` thay middleware cũ) | `package.json`, `npm ls` |
| **UI / Runtime** | **React `19.3.1`**, **React DOM `19.3.1`**, **TypeScript `5.9.3`** (`strict: true`) | `npm ls`, `tsconfig.json` |
| **CSS & Fonts** | **Tailwind CSS `4.3.4`** (`@tailwindcss/postcss`), font self-hosted tại `public/fonts/` (`Be Vietnam Pro`, `JetBrains Mono`, v.v.) | `package.json`, `src/app/fonts.css`, `src/app/globals.css` |
| **Node.js & Package Manager** | **Node.js `v24.14.1`**, **npm `11.11.0`** (`package-lock.json`); Docker base `node:24-bookworm-slim` | `node -v`, `npm -v`, `Dockerfile` |
| **Database & Driver** | **MySQL 8.x** (dump QA `8.0.46`, dump Railway `8.4.13`) qua **`mysql2` `3.24.6`** — **KHÔNG dùng ORM** (SQL thuần có tham số + pool `connectionLimit: 10`) | `src/lib/db.ts`, `npm ls` |
| **Authentication & Security** | JWT HS256 (`jose` `5.10.0`) + HMAC `credentialStamp` + `scrypt` (`N=32768, r=8, p=1`) + `timingSafeEqual`; tùy chọn DB persistence (`AUTH_PERSISTENCE=mysql`, `AUTH_SESSION_REGISTRY=mysql`) | `src/lib/auth.ts`, `src/lib/password.ts`, `src/lib/session-registry.ts` |
| **Email Delivery** | `nodemailer` `10.3.1` (SMTP) + **Resend HTTPS API** + **Brevo HTTPS API** (`EMAIL_PROVIDER=smtp\|resend\|brevo`) | `src/lib/mail.ts` |
| **Media & Markdown** | `sharp` `0.35.5` (xử lý/re-encode WebP, xóa EXIF), `react-markdown` `9.1.0`, `remark-gfm` `4.0.1` | `package.json`, `src/lib/uploads.ts` |
| **Terminal UI** | `@xterm/xterm` `6.0.0`, `@xterm/addon-fit` `0.11.0` (dùng cho trình giả lập Cyber Lab phía client) | `package.json`, `SimulatorTerminal.tsx` |
| **AI Providers** | HTTP fetch thuần (không thêm SDK) tới **Gemini** (`generativelanguage.googleapis.com`) hoặc **OpenAI** (`/v1/responses`) | `src/lib/ai/provider.ts` |
| **Kiến trúc Backend/API** | Full-stack monolith trong Next.js: Server Components + Server Actions + **34 Route Handlers** (`src/app/api/**` và `src/app/uploads/[file]`) | `src/app/api/**` |
| **Hệ thống Theme** | Light/Dark qua CSS custom properties + `[data-theme="dark"]`, script khởi tạo trước paint trong `src/app/layout.tsx`, lưu `localStorage('personal-site-theme')` | `src/app/layout.tsx`, `src/components/ThemeToggle.tsx` |
| **Cấu hình Build & Deploy** | `Dockerfile` multi-stage + `railway.json` (`requiredMountPath: /app/uploads`, `numReplicas: 1`, `healthcheckPath: /api/health`) | `Dockerfile`, `railway.json`, `next.config.mjs` |

### 1.3 Mức độ hoàn thiện, Khả năng chạy Local & Deploy Railway
- **Mức độ hoàn thiện chức năng:** ~80–85% cho một sản phẩm **Public Beta / Staging** (giao diện và luồng nghiệp vụ rất phong phú, TypeScript biên dịch sạch 0 lỗi), nhưng **chưa đạt chuẩn Production ổn định** do tồn tại 3 lỗi bảo mật/logic mức Critical/High (Stranger Chat bypass, Message Request block bypass, AI quota check hỏng) và nhiều khoản nợ kỹ thuật từ giai đoạn phát triển nhanh.
- **Khả năng chạy local:** **Khả thi** nếu MySQL local có đủ schema mong muốn và cấu hình `.env.local` hợp lệ. Hiện `.env.local` có cấu hình `DB_*`, `SESSION_SECRET`, `APP_URL`, `GOOGLE_CLIENT_ID/SECRET`, `SMTP_PORT` (`SET`), còn `FACEBOOK_*`, `SMTP_HOST/USER/PASSWORD`, `MAIL_FROM` đang `EMPTY`, và các biến mới (`AUTH_PERSISTENCE`, `AUTH_SESSION_REGISTRY`, `EMAIL_PROVIDER`, `AI_*`) chưa có trong `.env.local`. **Lưu ý:** Chưa kiểm tra kết nối MySQL local trong đợt audit này (`UNKNOWN`).
- **Khả năng deploy Railway:** **Đã có hạ tầng chuẩn bị sẵn và từng deploy lên môi trường Railway `staging` (04–06/12/2026)**, nhưng **KHÔNG NÊN deploy Production ngay lập tức** trước khi xử lý các lỗi Critical/High, nâng cấp `railway.json` (bị Railway cảnh báo hết hạn hỗ trợ vào **01/01/2027** — chỉ còn 9 ngày!), xác minh schema thật và quyết định chiến lược tách Staging/Production.

---

## PHẦN 2 – CẤU TRÚC SOURCE CODE

```text
d:\personal-site\
├─ src/                          # 385 file mã nguồn ứng dụng
│  ├─ app/
│  │  ├─ layout.tsx, page.tsx    # Root layout (self-host fonts, theme script, MiniChat, AI Widget) & Trang chủ
│  │  ├─ globals.css, fonts.css  # Design tokens Light/Dark & khai báo @font-face tự host
│  │  ├─ robots.ts, sitemap.ts   # SEO động (staging chặn index)
│  │  ├─ (auth)/                 # Login, Register (OTP), Forgot/Reset Password & Server Actions
│  │  ├─ (light)/                # Khu vực công khai & cộng đồng:
│  │  │  ├─ journeystory/        # Bộ sưu tập hành trình, albums, explore, locations, trending, tags, photos/[id]
│  │  │  ├─ discovery/           # Newsfeed cộng đồng, tạo/sửa bài, chi tiết bài, stranger-chat (+ legacy routes)
│  │  │  ├─ documents/blog/      # Blog công khai (/documents/blog, /[slug]) & legacy resource re-exports
│  │  │  ├─ resources/           # Tài liệu & Dự án (/resources, /documents, /projects, /[id])
│  │  │  ├─ FounderTheLiems/     # Trang hồ sơ Founder tương tác
│  │  │  ├─ messages/            # Hộp thư Messenger realtime
│  │  │  ├─ account/             # Hồ sơ, bảo mật, quyền riêng tư, đã lưu, bộ sưu tập, blog cá nhân, thông báo, nội dung
│  │  │  ├─ profile/[id]/        # Trang cá nhân công khai + followers/following/about
│  │  │  └─ about, contact, search, shop, privacy, terms
│  │  ├─ (dark)/cyber-lab/       # Cyber Lab (bắt buộc đăng nhập): hub, [section], articles/[slug], practice, desktop
│  │  ├─ admin/                  # 18 khu quản trị: dashboard, home, users, photos, trips, albums, status, posts,
│  │  │                          # blog (+ topics), discovery (+ reports, trash), documents, moderation, reports,
│  │  │                          # comments, logs, waitlist, stranger-chat, ai
│  │  ├─ api/                    # 33 Route Handlers: auth (OAuth + OTP), ai/chat, community/blocks, discovery/*,
│  │  │                          # documents/*, editor/images/*, founder/*, health, messages/*, photos/download,
│  │  │                          # profile/[id]/cover, search, admin/stranger-chat
│  │  └─ uploads/[file]/route.ts # Route phục vụ ảnh có kiểm tra quyền (re-encode preview WebP)
│  ├─ components/                # UI chia theo domain: account, admin, ai, auth, blog, cyber-lab,
│  │                             # discovery-community, editor, founder, home, journeystory, messages, site, ui, upload
│  ├─ lib/                       # Nghiệp vụ & truy vấn MySQL: auth*, oauth*, session-registry, mail, ai/*, chat/*,
│  │                             # discovery-community/*, blog-*, journeystory-*, cyber-*, simulator-*, uploads, i18n*
│  └─ proxy.ts                   # Cổng Basic Auth cho Staging (tắt khi PUBLIC_BETA=true)
├─ sql/
│  ├─ 001..004_*.sql             # 4 file schema lõi (27 bảng) — chạy qua init-db.mjs
│  ├─ planned/000..016_*.sql     # 12 file SQL bổ sung (006–016) + 000 preflight + 007 contract JSON
│  └─ *.md                       # 8 tài liệu review/QA migration
├─ scripts/                      # 27 script: container-entrypoint, start, runtime-config, check-schema, check-staging,
│                                # check-full-qa-schema, init-db, create-admin, migrate-* (005,007,012–016), QA launchers
├─ tests/                        # 56 file test (.test.cjs & 1 .playwright.cjs) + helpers/
├─ public/                       # Font .woff2 + OFL-1.1.txt, public/ai/loading.gif, public/audio/amthanhtinnhan.mp3
├─ picture-title/                # Ảnh static import (logo-web.png, auth-editorial.jpg, loading.gif + 1 bản mp3 untracked)
├─ uploads/                      # Dữ liệu file tải lên cục bộ (~277,2 MB: 481 ảnh gốc + 4 thư mục con) — KHÔNG trong Git
├─ docs/auth/                    # 3 tài liệu thiết kế Auth Phase 2A, 3, 5A
├─ backup/                       # 1 file SQL snapshot nhỏ: community-topics-before-20261205.sql (737 bytes)
├─ design-references/            # Mẫu tham chiếu giao diện (cloud-loader)
└─ .next, .next-qa, .next-full-qa, .next-full-qa-clone-3348  # Thư mục build cache cục bộ/QA (ignored)
```

---

## PHẦN 3 – BẢNG TRẠNG THÁI MODULE

| Module | Trạng thái | Đã hoàn thành | Còn thiếu / Hạn chế / Lỗi | Bằng chứng |
|---|---|---|---|---|
| **A1. Website Public (Home, About, Contact, Legal, Search, Resources, Shop)** | **DONE** (Shop: Waitlist only) | Trang chủ slider + 6 section bật/tắt; About/Contact/Privacy/Terms; Search tổng hợp + live navbar search; Resources/Projects + PDF viewer + download; Shop Coming Soon + waitlist email. | Contact không có form gửi tin (chỉ email/social); Shop chưa có giỏ hàng/thanh toán; Privacy/Terms cần rà soát pháp lý chính thức. | `src/app/page.tsx`, `src/components/home/Sections.tsx`, `src/app/(light)/{about,contact,privacy,terms,search,shop,resources}/*` |
| **A2. Theme Light/Dark & Responsive** | **DONE** (Responsive browser hiện tại: `UNKNOWN`) | Light/Dark đồng bộ toàn site (`ThemeToggle`, inline script chống FOUC, CSS tokens); font tự host `Be Vietnam Pro` + `JetBrains Mono`. | Chưa đo lại responsive browser thực tế sau các đợt v0.3–v0.6 (`UNKNOWN`); còn rải rác một số class/layout chưa audit accessibility đầy đủ. | `src/app/layout.tsx`, `src/app/globals.css`, `src/app/fonts.css`, `src/components/ThemeToggle.tsx` |
| **A3. Song ngữ VI/EN (i18n)** | **PARTIAL** | Cookie `theliems_locale`, `LanguageSwitcher`, `t()`/`tr()` bao phủ Header, Home, Auth, Account, Founder, một phần Community. | Nhiều khu vực vẫn hardcode tiếng Việt (`TheLiemsAiWidget`, `/search`, `/resources`, phần lớn `/journeystory/*`, `/cyber-lab/*`, `BlogManagement`). Hàm `t()` trong `src/lib/i18n.ts:416` không có fallback an toàn nếu `language` bị `undefined`. | `src/lib/i18n.ts`, `src/lib/i18n-server.ts`, `src/components/site/LanguageSwitcher.tsx` |
| **B1. Authentication (Login, Register OTP, Reset, Email Adapters)** | **DONE** (Persistence cần cờ env) | Đăng ký bắt buộc OTP 6 số; đăng nhập `scrypt` + khóa tài khoản/IP; quên/đặt lại mật khẩu; JWT HS256 có `credentialStamp`; hỗ trợ 3 adapter email (**SMTP, Resend HTTPS, Brevo HTTPS**). | `AUTH_PERSISTENCE=mysql` và `AUTH_SESSION_REGISTRY=mysql` mặc định TẮT (rơi về RAM 1 process cho OTP/rate-limit/OAuth replay); chưa có cron dọn bảng auth hết hạn; chưa kiểm thử SMTP/Brevo thật trong audit này. | `src/app/(auth)/actions.ts`, `src/app/api/auth/register/*`, `src/lib/auth.ts`, `src/lib/auth-persistence.ts`, `src/lib/mail.ts` |
| **B2. OAuth (Google & Facebook) & Session Registry** | **PARTIAL** (có lỗi cookie QA & CSRF) | Google OAuth (PKCE + OIDC JWKS RS256 + `hd`/Gmail verified); Facebook OAuth (`debug_token` + `appsecret_proof`); không tự gộp email trùng; Session Registry (liệt kê/thu hồi phiên, re-auth grant). | **Lỗi:** `api/auth/[provider]/start` & `callback` hardcode cookie `"session"` (hỏng link/reauth trên QA runtime); `/account/security` sai `purpose` CSRF cho user OAuth-only và thiếu input CSRF ở form re-auth. Facebook OAuth chưa kiểm thử live. | `src/lib/oauth.ts`, `src/app/api/auth/[provider]/*`, `src/app/(light)/account/security/page.tsx:29-62`, `src/lib/session-registry.ts` |
| **B3. Account, Profile & Privacy** | **PARTIAL** (Privacy **BROKEN**) | Hồ sơ, Avatar picker + crop, Profile cover (mig 010), Connections (`followers`/`following`), Saved content, Collections, Notifications, My Blog, My Discovery, Security, RBAC 4 vai trò. | **Lỗi:** `/account/privacy` **không có liên kết** trong `account/layout.tsx`; `profileVisibility` (`public`/`members`/`private`) lưu DB nhưng **không được kiểm tra ở bất kỳ trang profile/API nào**. | `src/app/(light)/account/*`, `src/app/(light)/profile/[id]/*`, `src/lib/community-privacy.ts` |
| **C. Admin Dashboard & Quản trị** | **PARTIAL** (1 số chức năng bị khóa/lỗi) | Dashboard biểu đồ SVG 6 tháng + donut ảnh; quản lý Home, Photos (upload 40 ảnh), Trips, Albums, Status, Posts, Blog + Topics, Discovery (posts/reports/trash), Documents, Moderation, Reports, Comments, Logs, Waitlist, AI, Stranger Chat. | **1) Xóa thành viên đang BỊ KHÓA KHẨN CẤP** (`user-actions.ts:27-31`, `users.ts:306-309`); **2) `/admin/stranger-chat` lỗi 403 với Moderator + rò rỉ transaction chưa rollback** (`api/admin/stranger-chat/route.ts:12-15,79-81`); **3) Thiếu trang xử lý `community_message_reports`** (báo cáo tin nhắn DM); **4) `post-actions.ts` revalidate sai path cũ `/hacking`, `/document`; `admin/ai/actions.ts` thiếu `revalidatePath("/admin/ai")`**. | `src/app/admin/*`, `src/app/admin/user-actions.ts`, `src/app/api/admin/stranger-chat/route.ts`, `src/lib/users.ts:306-471` |
| **D. Blog System & Rich Text Editor** | **DONE** (lỗi UX nhỏ) | Migration 006 gate; CRUD Blog Topics; vòng đời đầy đủ (Draft → Submit → Approve/Reject → Publish/Hide → Soft delete) với optimistic locking `revision` & audit `blog_review_events`; Tags; Bookmark; Search/Sort/Filter; Related posts; **Rich Text Editor 3 chế độ** (Visual/Markdown/Preview) + resize ảnh + upload `/api/editor/images`. | `BlogEditor.tsx:21` đặt `required` trên `<select name="topicId">` chặn trình duyệt lưu nháp không chủ đề dù server cho phép; rate limit upload ảnh editor chạy RAM; `editorImageAccess` quét `posts.content LIKE` mỗi lần đọc ảnh. | `src/app/(light)/documents/blog/*`, `src/app/(light)/account/blog/*`, `src/app/admin/blog/*`, `src/components/editor/RichTextEditor.tsx`, `src/lib/blog-*.ts`, `src/lib/editor-images.ts` |
| **E1. Discovery Community (Social)** | **DONE** (lỗi block nhỏ + presence RAM) | Newsfeed (`newest`/`popular`/`following`, cursor ký); đăng bài tối đa 8 ảnh WebP, tags, quota lưu trữ, thùng rác & khôi phục; Like, Save, Comment 2 cấp, Report; Follow; Notifications; Block; Member Search. | `setPostFlag` & `addComment` (`interactions.ts`) chưa chặn user bị block; `savedCommunityPage` chưa lọc tác giả bị block; Online Presence lưu RAM (`globalThis.__rivandaPresence`, chỉ 1 replica). | `src/app/(light)/discovery/*`, `src/components/discovery-community/*`, `src/lib/discovery-community/*` |
| **E2. Messenger (Direct Chat)** | **PARTIAL** (có lỗi block bypass & RAM SSE) | Trang `/messages` + MiniChat dock (tối đa 3 cửa sổ); ảnh đính kèm WebP; reply tin nhắn; delivered/read; thu hồi tin; ẩn hội thoại; báo cáo tin; âm thanh thông báo; SSE realtime `/api/messages/stream`. | **Lỗi High:** `respondMessageRequest("block")` không ghi `community_blocks` và `sendMessageRequest()` cho phép người bị chặn tự reset trạng thái `'blocked'` về `'pending'` (`chat/store.ts:780,795-798`). `allowMessages="followers"` bị chặn bởi kiểm tra `isMutualFollow`. Thu hồi tin không bắn SSE tới người nhận & không xóa file đính kèm. SSE broker chạy RAM (chỉ 1 replica). | `src/app/(light)/messages/*`, `src/components/messages/*`, `src/app/api/messages/*`, `src/lib/chat/*` |
| **E3. Stranger Chat (Ẩn danh 18+)** | **BROKEN** (2 lỗi nghiêm trọng) | Ghép cặp hàng đợi bằng `GET_LOCK` + `FOR UPDATE SKIP LOCKED`, cổng 18+, chặn URL/HTML, lịch sử vi phạm/hình phạt, giao diện client + admin rules. | **Lỗi Critical:** Kiểm duyệt `block`/`escalate` bị vượt qua dễ dàng nếu client gửi `confirmModeration: true` (`api/discovery/anonymous/route.ts:173`). **Lỗi High:** Báo cáo trong lúc phiên đang hoạt động luôn trả `400` (`route.ts:127-146,191`). SSE poll DB mỗi 2,5 giây/user; typing chạy RAM. | `src/app/(light)/discovery/stranger-chat/*`, `src/app/api/discovery/anonymous/route.ts`, `src/app/api/discovery/stranger-chat/stream/route.ts`, `src/lib/stranger-*.ts` |
| **F. Journey / JourneyStory** | **DONE** (Maps: **PARTIAL**) | Collections, Gallery + Lightbox, Explore đa bộ lọc, Albums, Locations, Trending, Tags, Photo detail; upload batch 40 ảnh; quản lý Home background & Slider trang chủ (8 hành trình, ưu tiên featured). | Migration `008_journeystory_maps.sql` đã nối **đầu đọc** link Google Maps (`journeystory-read.ts`, `JourneyGallery.tsx`), nhưng **chưa có bản đồ nhúng** và **chưa có Admin UI/Actions để thêm/sửa địa điểm**. | `src/app/(light)/journeystory/*`, `src/components/journeystory/*`, `src/components/home/TravelShowcase.tsx`, `src/lib/journeystory-*.ts`, `src/app/admin/{home,photos,trips,albums,status}/*` |
| **G. Cyber Lab** | **DONE** (Bài viết + Trình giả lập) / **PLANNED** (Linux thật) | Server auth guard trên mọi route; kho bài viết 4 section/8 danh mục; Practice Workspace; cấp Virtual IP thật từ DB (`10.10.x.x`, mig 005); **Trình giả lập Kali Desktop + Terminal `@xterm/xterm` + File Manager** chạy 100% trên RAM trình duyệt (hỗ trợ ~20 lệnh cơ bản + `sudo` mô phỏng). | **Chưa có Linux container/microVM hay WebSocket PTY thật** (mới dừng ở bản thiết kế `CYBER_LAB_PLAN.md`). Còn 2 file thừa không có caller (`CyberTerminal.tsx`, `lib/cyber-practice.ts`). | `src/app/(dark)/cyber-lab/*`, `src/components/cyber-lab/*`, `src/lib/{cyber-*,simulator-*,practice-session}.ts`, `CYBER_LAB_PLAN.md` |
| **H. Founder Profile (`/FounderTheLiems`)** | **DONE** (6/6 mục kiểm tra đã có trong code) | Đầy đủ thẻ ID tương tác kéo thả vật lý, dây treo kéo dài, running text, kỹ năng, liên hệ, Admin cắt/chỉnh sửa tên & ảnh lưu JSON + WebP qua API. *(Xem chi tiết xác minh mục H bên dưới).* | Chỉ link trên Navbar (chưa link ở Footer); metadata lưu JSON trên đĩa (`uploads/founder-profile/profile.json`), phụ thuộc Volume bền vững. | `src/app/(light)/FounderTheLiems/page.tsx`, `src/components/founder/*`, `src/lib/founder-profile.ts`, `src/app/api/founder/*`, `SiteHeader.tsx:25` |
| **I. TheLiems AI (V0.4–V0.6)** *(phát hiện thêm)* | **PARTIAL** (lỗi quota & thống kê) | Widget nổi kéo thả toàn site (`TheLiemsAiWidget`); hỗ trợ Gemini & OpenAI; RAG truy vấn trực tiếp dữ liệu công khai (Home, Founder, Blog, Cyber Lab, JourneyStory, Discovery có lọc block); bảng cài đặt DB (`015`) & `/admin/ai`. | **Lỗi High:** Logic kiểm tra quota trong `src/lib/ai/rate-limit.ts:80-116` **không bao giờ chặn vượt hạn mức** (`upsertAttempt` chặn trần bằng `attemptLimit` nhưng điều kiện reject lại so `> attemptLimit`, còn `successes` không hề được so sánh!). `aiUsageStats()` đếm gấp đôi do cộng cả dòng `__system__`. `admin/ai/actions.ts` hardcode `provider='gemini'`. | `src/components/ai/TheLiemsAiWidget.tsx`, `src/app/api/ai/chat/route.ts`, `src/lib/ai/*`, `src/app/admin/ai/*` |

### Xác minh chi tiết từng yêu cầu cho mục H — Founder Profile (`/FounderTheLiems`)

| Hạng mục cần kiểm tra | Kết quả trong source code | Bằng chứng cụ thể |
|---|---|---|
| **1. Tên `HuuDuc Nguyen`** | **ĐÃ LƯU** | Mặc định `DEFAULT_FOUNDER_PROFILE.displayName = "HuuDuc Nguyen"` (`src/lib/founder-profile.ts:24`), placeholder input (`FounderInteractiveHero.tsx:303`), và đã lưu thực tế tại `uploads/founder-profile/profile.json:2`. |
| **2. Dây treo thẻ kéo dài & vật lý kéo thả** | **ĐÃ LƯU** | `REST_Y_DESKTOP = 138` (~1,76x), `REST_Y_MOBILE = 124` (~1,6x) (`FounderIdCard.tsx:30-32`), stage cao `750px` (`FounderPage.module.css:158`), SVG dây cong Bezier + móc kim loại xoay, lò xo đàn hồi giảm chấn (`stiffnessX=115, stiffnessY=145, damping=7.4`), kéo thả pointer capture + nghiêng 3D + điều khiển phím mũi tên. |
| **3. Xóa thanh đo kỹ năng** | **ĐÃ LƯU (ĐÃ XÓA)** | `FounderSkills.tsx:6-107` chỉ hiển thị 3 thẻ kỹ năng (`Linux`, `Photography`, `Communication`) dạng icon + tag + mô tả + chip nổi bật, **không còn thanh tiến trình hay phần trăm**; xác nhận bởi ghi chú `/* ===== Skill Cards (không có thanh tiến trình / chỉ số) ===== */` (`FounderPage.module.css:317`). |
| **4. Màu xanh neon của `Let's Connect`** | **ĐÃ LƯU** | Class `.connectNeonBtn` (`FounderInteractiveHero.tsx:251`, `FounderPage.module.css:359-390`): `background: #39ff14`, `color: #071a0b`, `border: 1px solid #26c408`, glow `rgba(57, 255, 20, 0.38)` (và biến thể dark mode `#53ff33`). |
| **5. Animation dòng `Founder & Administrator — TheLiems`** | **ĐÃ LƯU** | `FounderInteractiveHero.tsx:202-206` dùng `.roleRunnerWrap` + `.roleRunnerText` với `@keyframes founderRoleSweep 8.2s linear infinite` (`FounderPage.module.css:29-71`), tự tắt khi `prefers-reduced-motion: reduce`. Ngoài ra còn dải marquee `FounderMarquee.tsx` bên dưới. |
| **6. Liên kết Founder trên Navbar** | **ĐÃ LƯU** | `SiteHeader.tsx:25`: `{ href: "/FounderTheLiems", label: "Founder" }` hiển thị trên cả desktop nav (`lines 42-46`) và menu mobile (`lines 72-76`). *(Lưu ý: chưa đặt link ở Footer).* |
| **7. Admin chỉnh sửa tên/ảnh, API & lưu trữ** | **ĐÃ LƯU** | UI mở modal cắt/xoay/zoom (`ImageCropModal`) chỉ hiện khi `can(role, "content.manage")`; ghi qua `POST /api/founder/profile` (re-encode WebP xóa EXIF, atomic `.tmp` + `rename`); phục vụ ảnh qua `GET /api/founder/avatar/[file]`; lưu hoàn toàn trên filesystem tại `<UPLOAD_DIR>/founder-profile/profile.json` và `<uuid>.webp` (**không lưu trong MySQL**). |

---

## PHẦN 4 – THELIEMS-BACKUP

### 4.1 Vị trí chính xác & Làm rõ tên gọi
Trong toàn bộ workspace được cấp quyền (`d:\personal-site` và `d:\TheLiems-Backups`), **KHÔNG có** file hay thư mục nào tên chính xác là `theliems-backup` (số ít, chữ thường). Thay vào đó, có **3 vị trí backup thực tế**:

1. **Thư mục chính: `d:\TheLiems-Backups`** (thư mục backup cấp workspace)
   - **Loại:** Thư mục chứa **28 thư mục con + 2 file `.sql` gốc**.
   - **Tổng dung lượng:** **`2.493,93 MB` (`2,44 GB`)**, gồm **`1.594` file** và **`52` thư mục con**.
   - **Khoảng thời gian tạo/sửa:** **04/12/2026 17:28 → 06/12/2026 12:57** (+07:00).
2. **Thư mục phụ trong repo: `d:\personal-site\backup`**
   - **Loại:** Thư mục có 1 file duy nhất `community-topics-before-20261205.sql` (**737 bytes**, 05/12/2026 11:20) — snapshot chỉ đọc lưu HEX 3 dòng `community_topics` trước khi sửa lỗi font tiếng Việt trên Railway staging.
3. **Hai file `.sql` bị lỗi đường dẫn nằm ở gốc repo `d:\personal-site`:**
   - `d:\personal-site\TheLiems-Backupsmessenger-v05-railway-20261206T112000database.sql` (**0 bytes**, 06/12/2026 11:11).
   - `d:\personal-site\TheLiems-Backupsmessenger-v05-railway-20261206T114000database.sql` (**122.309 bytes**, 06/12/2026 11:49) — **file dump plaintext bị cắt ngang (incomplete)** của database `railway` (MySQL 8.4.13), chỉ chứa 52 bảng dừng ở chữ `j` (`journey_places`), thiếu hoàn toàn `users`, `posts`, `photos`, `schema_migrations`. Tên file cho thấy lệnh shell trước đó bị mất ký tự `\` trong đường dẫn `D:\TheLiems-Backups\messenger-v05-railway-20261206T114000\database.sql`. Dù `.gitignore` bỏ qua `*.sql`, file dữ liệu Railway không mã hóa này hiện đang nằm lộ ở thư mục gốc repo.

### 4.2 Kiểm kê chi tiết nội dung `d:\TheLiems-Backups`

Kết quả quét đệ quy tìm `package.json`, `package-lock.json`, `next.config.mjs`, `tsconfig.json`, `.env`, `.env.local`, `node_modules`, `src`, `Dockerfile`, `railway.json` trong `d:\TheLiems-Backups`: **0 kết quả**.

**Khẳng định chắc chắn (Độ tin cậy: Cao):** `d:\TheLiems-Backups` **KHÔNG chứa source code**, **KHÔNG chứa `node_modules`**, **KHÔNG chứa `.env`**, **KHÔNG chứa build output** hay file cấu hình Next.js/Railway. Toàn bộ `2,44 GB` là **bản sao lưu dữ liệu vận hành (Database + Media Volume + MySQL restore test)** phục vụ các đợt deploy & khôi phục sự cố trên Railway `staging` (project `7d5099dd-5623-41c5-a103-0b4fd61c6a27`, service web `sincere-celebration`, DB `railway`) từ 04/12 đến 06/12/2026:

| Nhóm / Thư mục tiêu biểu trong `d:\TheLiems-Backups` | Thời điểm | Dung lượng | Nội dung chính | Giá trị / Ý nghĩa |
|---|---|---|---|---|
| `railway-staging-20261204-164358` | 04/12 17:28 | 274,81 MB | `railway.sql.enc`, `uploads.tar.gz.enc`, `BACKUP-MANIFEST.json` (480 file media) | Bản sao lưu Railway staging đầu tiên ngày 04/12 (trước sự cố xóa member/media). |
| `blog-topics-railway-20261204` | 04/12 18:30 | <0,01 MB | `blog_topics-before-fix.json` | Snapshot 5 dòng `blog_topics` trước khi sửa lỗi mã hóa UTF-8. |
| `railway-current-2026-12-04T*` (6 thư mục) | 04/12 21:56–22:10 | ~80,82 MB | `railway.sql.aesgcm`, `uploads.tar.gz.aesgcm`, `.key.dpapi`, `MANIFEST.json` | Các bản chụp khẩn cấp trong quá trình xử lý sự cố media ngày 04/12 (một số bản đầu chưa đủ dung lượng media). |
| `railway-post-recovery-20261204-224900` & `231500` & `delta-165049` | 04/12 23:04–23:51 | ~549,06 MB | `railway.sql.aesgcm` (66 bảng), `uploads.tar.gz.aesgcm` (287 MB), delta 17 posts / 38 tags / 42 post_tags / 1 ảnh + `.key.dpapi` | Bản sao lưu **sau khi khôi phục media** ngày 04/12. |
| `theliems-v03-preflight-20261205T*` (10 thư mục) | 05/12 11:49–13:23 | ~275,13 MB | 6 thư mục rỗng (lần chạy thử lỗi), 3 bản dở dang, 1 bản đầy đủ `061332Z` (274,70 MB) | Các lần chạy preflight backup trước Community V0.3. |
| `theliems-v03-release-20261205T121300Z` | 05/12 19:24 | 274,50 MB | `database.sql.gz.aes` (66 bảng, 5 users, 17 posts, 160 photos), `media.tar.gz.aes` (482 file), `COMMUNITY-014-BACKUP-RECEIPT.json` | **Bản sao lưu đã xác minh restore PASS** trước khi áp dụng migration 014 (Community V0.3). |
| `community-v03-media-restore-20261205T122000Z` | 05/12 19:24 | 276,96 MB | 482 file ảnh đã giải nén (`480` file gốc + `founder-profile` + `lost+found`) | Bản giải nén kiểm tra restore media (trùng gần như hoàn toàn với `d:\personal-site\uploads`). |
| `community-v03-restore-20261205T121800Z` | 06/12 12:48 | 271,46 MB | Thư mục MySQL `datadir` cục bộ (707 file, nhiều DB QA restore) | Môi trường MySQL cục bộ dựng để kiểm chứng restore bản v0.3/v0.5. |
| `theliems-v04-release-20261205T170240Z` (rỗng) & **`theliems-v04-release-20261206T`** | 06/12 01:09 | 274,75 MB | `database.sql.gz.aes` (**78 bảng, 105 FK, 6 users, 17 posts, 160 photos**), `media.tar.gz.aes` (**482 file, 290,4 MB**), `.key.dpapi`, `AI-015-BACKUP-RECEIPT.json`, `media-manifest.json` | **Bản sao lưu đầy đủ (DB + Media) mới nhất có restore PASS cả DB lẫn Media** (trước migration 015 AI V0.4). |
| `theliems-v04-restore-20261206` | 06/12 01:13 | 215,81 MB | Thư mục MySQL `datadir` cục bộ (339 file) | Bản kiểm chứng restore DB v0.4 ở cổng 3358. |
| `messenger-v05-qa-pre-20261206.sql` & `messenger-v05-auth-pre-20261206.sql` | 06/12 09:29–10:15 | 0,55 MB | 2 file dump SQL plaintext từ DB QA `full_qa_theliems_restore_20261205` (70 & 72 bảng) | Snapshot DB QA cục bộ trước khi chạy migration 016 & auth fixture. |
| **`messenger-v05-railway-container-20261206`** | 06/12 12:57 | 0,07 MB | `database.sql.gz.dpapi` (**81 bảng, 107 FK, 6 users, 1 conversation, 28 messages**), `MESSENGER-016-BACKUP-RECEIPT.json`, `BACKUP-MANIFEST.json`, `ssh.stderr.log` | **Bản sao lưu DB Railway staging mới nhất (mốc v0.5, DB restore PASS; chưa backup media kèm theo — `mediaRestore: NOT_RUN`).** |

### 4.3 Đối chiếu với source code & dữ liệu cục bộ hiện tại
- **Về source code:** Không có xung đột hay cạnh tranh phiên bản source code — **`d:\personal-site` là bản source code duy nhất**.
- **Về thư mục media (`uploads`):** Đối chiếu danh sách file gốc giữa `d:\personal-site\uploads` (`481` file gốc + 4 thư mục con `founder-profile`, `editor-images`, `chat-attachments`, `profile-covers` ≈ `277,2 MB`) và `d:\TheLiems-Backups\community-v03-media-restore-20261205T122000Z` (`480` file gốc + `founder-profile` ≈ `276,96 MB`) cho thấy gần như khớp hoàn toàn (chỉ chênh `2` file có riêng ở local và `1` file có riêng ở backup).

### 4.4 Đánh giá & Khuyến nghị bảo toàn `d:\TheLiems-Backups`
- **Mức độ quan trọng:** **RẤT CAO (Dữ liệu khôi phục thảm họa — DR)**. Đây là bộ bằng chứng và bản sao lưu đã xác minh của toàn bộ dữ liệu Railway staging (6 user, 17 bài viết, 160 ảnh hành trình, 482 file media ~290 MB).
- **Cảnh báo bảo mật/vận hành cực kỳ quan trọng về DPAPI:** Các bản backup mới nhất (`theliems-v04-release-20261206T`, `messenger-v05-railway-container-20261206`, `railway-post-recovery-*`) mã hóa khóa bằng **Windows DPAPI (`CurrentUser`)**. Nếu cài lại Windows hoặc đổi tài khoản Windows mà không sao lưu khóa/giải mã có kiểm soát, các file `.dpapi`/`.aes` này sẽ **không thể giải mã được nữa**.
- **Khuyến nghị an toàn (chưa thực hiện, chờ quyết định của bạn):**
  1. **Giữ nguyên toàn bộ `d:\TheLiems-Backups`**, đặc biệt bảo toàn tuyệt đối 3 mốc vàng: `theliems-v03-release-20261205T121300Z`, `theliems-v04-release-20261206T` (đủ DB + Media), và `messenger-v05-railway-container-20261206` (DB mới nhất 81 bảng).
  2. Chỉ dọn các thư mục preflight rỗng hoặc file SQL hỏng ở gốc repo (`TheLiems-Backupsmessenger-v05-railway-*.sql`) **sau khi** bạn xác nhận đã kiểm tra xong và không cần giữ lại.

---

## PHẦN 5 – DATABASE & MIGRATION

### 5.1 Tình trạng xác minh Schema (Phân biệt rõ Source vs Thực tế)
- **Database engine theo code & dump:** MySQL 8.x (`charset: utf8mb4`, `InnoDB`, CHECK constraints yêu cầu MySQL 8.0.16+). Dump QA dùng MySQL `8.0.46`; dump Railway dùng MySQL `8.4.13`.
- **Trạng thái DB thực tế hôm nay (23/12/2026):**
  - MySQL local (`127.0.0.1:3306 / personal_site`): **`UNKNOWN`** (không truy vấn theo nguyên tắc read-only).
  - MySQL Railway (`staging` / `production`): **`UNKNOWN`** ở thời điểm hiện tại. Tuy nhiên, **bằng chứng lịch sử** từ `MESSENGER-016-BACKUP-RECEIPT.json` (ngày 06/12/2026 05:55 UTC) ghi nhận DB `railway` trên môi trường Railway `staging` đạt **81 bảng, 107 khóa ngoại** (bao gồm đủ cấu trúc đến migration 016).
- **Cơ chế kết nối (`src/lib/db.ts`):** Pool `mysql2/promise` tối đa 10 kết nối/process, **chưa cấu hình `ssl`/TLS** (do đó trên Railway bắt buộc dùng host nội bộ `*.railway.internal`).

### 5.2 Kiểm kê đầy đủ các Migration (`001` → `016`)

| # | File SQL / Nguồn | Nhóm | Script chạy | Bảng tạo / chỉnh sửa chính | FK & Schema Marker | Trạng thái trên Railway Staging (lịch sử 06/12) |
|---|---|---|---|---|---|---|
| **001** | `sql/001_home_settings.sql` | Lõi | `scripts/init-db.mjs` | `home_settings` (singleton `id=1`) | `schema_migrations` | Đã có (trong 81 bảng) |
| **002** | `sql/002_users.sql` | Lõi | `scripts/init-db.mjs` | `users`, `user_identities`, `login_attempts` | 1 FK (`user_identities→users`), `schema_migrations` | Đã có |
| **003** | `sql/003_content.sql` | Lõi | `scripts/init-db.mjs` | `trips`, `photos`, `status_updates`, `photo_likes`, `saved_photos`, `comments`, `posts`, `tags`, `post_tags`, `documents`, `waitlist` (11 bảng) | 12 FK, `schema_migrations` | Đã có |
| **004** | `sql/004_blueprint.sql` | Lõi | `scripts/init-db.mjs` | Sửa `users`, `home_settings`, `photos` (bỏ `is_published`, thêm `status`), `trips`, `posts`, `documents`; tạo 12 bảng (`home_sections`, `albums`, `album_photos`, `photo_tags`, `collections`, `collection_photos`, `follows`, `reports`, `notifications`, `activity_logs`, `password_reset_tokens`, `bookmarks`) → tổng 27 bảng lõi | 18 FK mới (tổng 31 FK lõi), `schema_migrations` | Đã có |
| **005** | DDL inline trong `scripts/migrate-cyber-ips.mjs` | Độc lập | `scripts/migrate-cyber-ips.mjs` | `cyber_ip_allocator`, `cyber_virtual_ips` + backfill IP ảo cho mọi user | 1 FK (`→users`), `schema_migrations` | Đã có (manifest 05/12 ghi 5 IP) |
| **006** | `sql/planned/006_blog_foundation.sql` | Planned | **Không có runner** | `blog_foundation_state`, `blog_topics` (5 mục), `blog_post_details`, `blog_review_events`, `content_rate_buckets` (5 bảng) | 6 FK; marker `blog_foundation_state (version=6)` | Đã có (manifest 05/12 ghi 5 topics, 1 marker) |
| **007** | `sql/planned/007_discovery_community.sql` (+ `007_discovery_contract.json`) | Planned | `scripts/migrate-discovery-007.cjs` (chỉ QA/Windows loopback) & `recover-discovery-007.cjs` | 14 bảng `community_*` (`community_posts`, `community_media`, `community_comments`, `community_likes`, `community_saves`, `community_topics`, `community_reports`, `community_schema_state`, v.v.) | 26 FK (lưu ý: FK tới `users` không CASCADE); marker `community_schema_state (7/3)` | Đã có (manifest 05/12 ghi 3 topics, 1 marker) |
| **008** | `sql/planned/008_journeystory_maps.sql` | Planned | **Không có runner** | `journey_places`, `journey_trip_places`, `journey_photo_places` (3 bảng) | 5 FK; **không có bảng marker** | Đã có bảng rỗng (manifest 05/12 ghi 0 dòng ở cả 3 bảng; chỉ dùng đầu đọc) |
| **009** | `sql/planned/009_discovery_notifications.sql` | Planned | **Không có runner** | Mở rộng `notifications` (`actor_id`, `community_post_id`, `community_comment_id`, `dedupe_key`) + `discovery_notification_schema_state` | 3 FK; marker `9/1` | Đã có (manifest 05/12 ghi 1 marker) |
| **010** | `sql/planned/010_discovery_profile.sql` | Planned | **Không có runner** | Thêm `users.profile_cover_file` + `profile_schema_state` | Marker `10/1` | Đã có (manifest 05/12 ghi 1 marker) |
| **011** | `sql/planned/011_rivanda_chat.sql` | Planned | **Không có runner** | `conversations`, `conversation_members`, `messages`, `message_attachments` (4 bảng) | 5 FK; **không có bảng marker** | Đã có (manifest 06/12 ghi 1 conv, 28 msgs) |
| **012** | `sql/planned/012_auth_persistence.sql` | Planned | `scripts/migrate-auth-012.cjs` (**QA-only**, chặn cổng 3306) | Thêm `users.email_verified_at`; tạo `auth_registration_sessions`, `auth_rate_limit_buckets`, `auth_oauth_flows`, `auth_persistence_schema_state` (4 bảng) | 1 FK; marker `12/2` | Đã có (manifest 05/12 ghi 1 marker, 41 rate buckets) |
| **013** | `sql/planned/013_auth_session_security.sql` | Planned | `scripts/migrate-auth-013.cjs` (**QA-only**, có bug postflight) | Mở rộng `auth_oauth_flows.purpose`; tạo `auth_session_registry`, `auth_reauth_grants`, `auth_session_security_schema_state` (3 bảng) | 3 FK; marker `13/1` | Đã có (manifest 05/12 ghi 11 sessions, 1 marker) |
| **014** | `sql/planned/014_community_connections.sql` | Planned | `scripts/migrate-community-014.cjs` (QA + `--railway-apply` staging) | 12 bảng: `community_privacy_settings`, `community_blocks`, `community_message_reports`, `community_chat_rate_limits`, 8 bảng `stranger_chat_*` | 24 FK; `schema_migrations` | Đã có (tăng từ 66 → 78 bảng ở backup 06/12 01:09) |
| **015** | `sql/planned/015_ai_assistant.sql` | Planned | `scripts/migrate-ai-015.cjs` (QA + `--railway-apply` staging) | `ai_assistant_settings`, `ai_usage_buckets`, `ai_feedback` (3 bảng) | 2 FK; `schema_migrations` | Đã có (tăng từ 78 → 81 bảng ở backup 06/12 12:57) |
| **016** | `sql/planned/016_messenger_enhancements.sql` | Planned | `scripts/migrate-messenger-016.cjs` (QA + `--railway-apply` staging) | Thêm `messages.reply_to_message_id`; tạo `conversation_hidden`, `message_requests` (2 bảng) | 5 FK; `schema_migrations` | `UNKNOWN` (backup 06/12 12:57 chụp **trước** apply 016 — 81 bảng; chưa có bằng chứng sau apply 016 trên live Railway) |

*(Ghi chú: `sql/planned/000_review_preflight.sql` chỉ là truy vấn SELECT kiểm tra tiền kỳ, không tạo bảng.)*

### 5.3 Rủi ro Database & Migration trọng yếu
1. **Lệch chuẩn kiểm tra khởi động (`scripts/check-schema.mjs`):** Script preflight chạy khi `npm start` **chỉ kiểm tra 29 bảng** (`001–005`), bỏ qua toàn bộ `006–016` (~54 bảng). Nếu deploy vào một DB mới chỉ có 001–005, container vẫn boot PASS và `/api/health` trả `200 OK`, nhưng hàng loạt module (Blog mới, Discovery, Messenger, Stranger Chat, Privacy, AI DB) sẽ báo lỗi 503 hoặc fallback ngầm.
2. **Thiếu quy trình migration thống nhất cho môi trường mới (Production):**
   - `006`, `008`, `009`, `010`, `011` **không có runner script**.
   - `007`, `012`, `013` chỉ có runner QA/loopback (riêng `007` cứng Windows + MySQL `8.0.46`; riêng `013` có **lỗi code ở `scripts/migrate-auth-013.cjs:12-14`** truy vấn cả 012 và 013 nhưng lại đòi `history.length === 1` nên tự báo lỗi sau khi DDL đã commit!).
   - `014`, `015`, `016` hardcode cứng Railway staging project ID `7d5099dd-5623-41c5-a103-0b4fd61c6a27` và `environment: "staging"`, sẽ từ chối chạy trên môi trường `production` riêng.
3. **Không có rollback tự động cho MySQL DDL:** Mọi migration DDL trên MySQL đều implicit-commit từng câu lệnh; phải luôn backup có kiểm chứng restore trước khi áp dụng.
4. **Rủi ro thiếu dữ liệu/chệch đồng bộ Local vs Railway:** Không có bằng chứng DB local (`3306`) đã chạy đủ `006–016`, trong khi Railway staging (06/12) đã có ít nhất 81 bảng.

---

## PHẦN 6 – RAILWAY DEPLOYMENT

### 6.1 Cấu hình hiện có trong source code
- **`railway.json`:** `builder: "DOCKERFILE"`, `startCommand: "node scripts/container-entrypoint.mjs"`, `preDeployCommand: []` (chủ động không tự migrate khi deploy), `numReplicas: 1`, `requiredMountPath: "/app/uploads"`, `healthcheckPath: "/api/health"`, `healthcheckTimeout: 120`, `restartPolicyType: "ON_FAILURE"` (tối đa 3 lần).
- **`Dockerfile`:** Multi-stage `node:24-bookworm-slim` (`npm ci` → `npm run build` → `npm prune --omit=dev`). Image runtime chỉ copy `.next`, `public`, `node_modules`, `package.json`, `next.config.mjs`, `scripts`. **Không copy `sql/` và không copy `.env.local`/`uploads/`.**
- **Bootstrap & Preflight:** `scripts/container-entrypoint.mjs` kiểm tra `UPLOAD_DIR === "/app/uploads"`, `chown('/app/uploads', 1000, 1000)` (chỉ thư mục gốc, không đệ quy), hạ quyền về UID/GID `1000` (`node`), đặt `umask(0o027)` rồi chạy `scripts/start.mjs` (preflight env + storage + schema 29 bảng → `next start --hostname 0.0.0.0 --port $PORT`).
- **Cổng Staging vs Public Beta (`src/proxy.ts`):**
  - Khi `APP_ENV=staging` (hoặc `RAILWAY_ENVIRONMENT_NAME=staging`) **và** `PUBLIC_BETA !== "true"`: bật Basic Auth bắt buộc cho toàn site (chỉ miễn `GET/HEAD /api/health`, `/privacy`, `/terms`) + header `X-Robots-Tag: noindex, nofollow, noarchive`.
  - Khi đặt `PUBLIC_BETA=true`: tắt cổng Basic Auth để mở public beta có chủ đích.
- **Email trên Railway:** Đã bổ sung adapter **Resend** và **Brevo** chạy qua HTTPS port 443 (`src/lib/mail.ts`), giải quyết vấn đề Railway chặn outbound SMTP trên gói Free/Hobby.
- **Fonts khi build:** Đã chuyển hoàn toàn sang **self-hosted `.woff2`** trong `public/fonts/` (`src/app/fonts.css`), không còn phụ thuộc mạng Google Fonts lúc Docker build.

### 6.2 Kiểm kê vị trí lưu trữ ảnh & file (Đánh giá rủi ro mất dữ liệu khi redeploy)

**Kết quả kiểm tra toàn bộ `src/`:** **0 lượt ghi runtime vào `public/` hay đường dẫn tạm ngoài `UPLOAD_DIR`.** Toàn bộ 10 loại dữ liệu người dùng đều đi qua `UPLOAD_DIR` (`src/lib/uploads.ts:5-6`):

| Loại file / dữ liệu | Đường dẫn lưu trên đĩa | Route phục vụ | Mất khi redeploy không? |
|---|---|---|---|
| Ảnh JourneyStory (gốc + `-th.webp` + `-md.webp`) | `<UPLOAD_DIR>/<uuid>.*` | `/uploads/[file]` (WebP preview), `/api/photos/[id]/download` (gốc) | **KHÔNG mất** nếu gắn Persistent Volume vào `/app/uploads` |
| Avatar người dùng | `<UPLOAD_DIR>/<uuid>.webp` | `/uploads/[file]` | Không mất nếu có Volume |
| Ảnh nền Home (`hero_image`) & Ảnh bìa Blog/Cyber Lab | `<UPLOAD_DIR>/<uuid>.*` | `/uploads/[file]` | Không mất nếu có Volume |
| Ảnh bìa Profile (`profile_cover_file`) | `<UPLOAD_DIR>/profile-covers/<uuid>.webp` | `/api/profile/[id]/cover` | Không mất nếu có Volume |
| Ảnh bài đăng Discovery Community | `<UPLOAD_DIR>/discovery/<uuid>.webp` + `.discovery-storage.json` | `/api/discovery/media/[id]` | Không mất nếu có Volume (**nhưng xem rủi ro DB UUID bên dưới!**) |
| Ảnh chèn trong Rich Text Editor | `<UPLOAD_DIR>/editor-images/<uuid>.webp` + `.meta.json` | `/api/editor/images/[file]` | Không mất nếu có Volume |
| Tài liệu tải về (PDF/Office/ZIP/TXT) | `<UPLOAD_DIR>/documents/<uuid>.<ext>` | `/api/documents/[id]/view` & `/download` | Không mất nếu có Volume |
| Ảnh đính kèm Messenger | `<UPLOAD_DIR>/chat-attachments/<uuid>.webp` | `/api/messages/attachments/[id]` | Không mất nếu có Volume |
| **Founder Profile (tên hiển thị JSON + ảnh thẻ)** | `<UPLOAD_DIR>/founder-profile/profile.json` & `<uuid>.webp` | `/api/founder/avatar/[file]` | Không mất nếu có Volume (**nhưng nếu Volume trống/mới thì mất tên & ảnh đã chỉnh**) |

### 6.3 Biến môi trường cần thiết trên Railway (không ghi giá trị)
- **Bắt buộc cho startup preflight (`scripts/runtime-config.mjs`):** `APP_ENV` (`staging` hoặc `production`), `APP_URL` (HTTPS origin chuẩn, ví dụ `https://theliems.blog`), `SESSION_SECRET` (≥32 ký tự), `DB_HOST` (bắt buộc đuôi `.railway.internal`), `DB_PORT`, `DB_USER` (cấm `root`), `DB_PASSWORD`, `DB_NAME`, `UPLOAD_DIR=/app/uploads`. Railway tự cấp `PORT`, `RAILWAY_PROJECT_ID`, `RAILWAY_VOLUME_MOUNT_PATH`, `RAILWAY_ENVIRONMENT_NAME`.
- **Cổng Staging / Public Beta:** `PUBLIC_BETA` (`true`/`false`); nếu `staging` và không `PUBLIC_BETA=true` thì bắt buộc `STAGING_AUTH_USERNAME`, `STAGING_AUTH_PASSWORD` (≥20 ký tự).
- **Proxy & Auth bền vững (khuyến nghị mạnh):** `TRUSTED_PROXY=railway` (nếu thiếu, IP client luôn là `"unknown"` làm vô hiệu rate limit theo IP!), `AUTH_PERSISTENCE=mysql`, `AUTH_SESSION_REGISTRY=mysql`, `AUTH_OTP_HMAC_SECRET` / `_V1`, `AUTH_OTP_KEY_VERSION`, `AUTH_RATE_LIMIT_HMAC_SECRET`, `AUTH_RATE_LIMIT_HMAC_KEY_VERSION`.
- **OAuth (tùy chọn, phải đi theo cặp):** `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`; `FACEBOOK_APP_ID` + `FACEBOOK_APP_SECRET` (+ tùy chọn `FACEBOOK_API_VERSION`).
- **Email (chọn 1 provider):** `EMAIL_PROVIDER=brevo|resend|smtp` + cặp biến tương ứng (`BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME` hoặc `RESEND_API_KEY`, `RESEND_FROM` hoặc `SMTP_*` + `EMAIL_FROM`/`MAIL_FROM`). *(Lưu ý: `.env.example` hiện chưa liệt kê `EMAIL_PROVIDER`, `BREVO_*`, `RESEND_*`, `PUBLIC_BETA`!)*
- **TheLiems AI (tùy chọn):** `AI_ENABLED`, `AI_PROVIDER` (`gemini`/`openai`), `AI_MODEL`, `GEMINI_API_KEY` / `OPENAI_API_KEY`, `AI_*_DAILY_LIMIT`, `AI_MAX_OUTPUT_TOKENS`.

### 6.4 Các rủi ro lớn khi deploy Railway
1. **CẢNH BÁO THỜI HẠN `railway.json` (HẾT HẠN 01/01/2027):** Log `d:\TheLiems-Backups\messenger-v05-railway-container-20261206\ssh.stderr.log` ghi nhận trực tiếp cảnh báo từ Railway CLI: *`Config as Code (railway.json / railway.toml) is deprecated... Existing files keep working until 2027-01-01.`* Tính từ hôm nay (**23/12/2026**), chỉ còn **9 ngày** trước mốc ngừng hỗ trợ Config as Code!
2. **Bắt buộc `numReplicas: 1` (không thể scale ngang ngay):** Ngoài Volume cục bộ `/app/uploads`, ứng dụng đang giữ **nhiều trạng thái trong RAM process** (`globalThis.__rivandaChatBroker` SSE Messenger, `globalThis.__rivandaPresence`, `globalThis.__theliemsStrangerTyping`, `globalThis.__theliemsAuthLocks`, rate limit ảnh editor, và OTP/OAuth replay nếu tắt `AUTH_PERSISTENCE`). Tăng lên ≥2 replica sẽ làm hỏng Messenger realtime, Presence, Typing và Upload.
3. **Liên kết cứng Discovery Storage ↔ DB UUID (`STORAGE_DATABASE_BINDING_MISMATCH`):** File `<UPLOAD_DIR>/discovery/.discovery-storage.json` lưu SHA-256 của `[@@server_uuid, DATABASE(), realpath(root), 'discovery-v3']` (`src/lib/discovery-community/files.cjs:9-28`). Nếu tạo lại service MySQL mới trên Railway hoặc restore sang DB mới mà giữ Volume cũ, **toàn bộ ảnh Discovery Community sẽ báo lỗi không đọc/ghi được**.
4. **`chown` không đệ quy khi restore Volume (`container-entrypoint.mjs:10-14`):** Nếu phục hồi dữ liệu vào `/app/uploads` bằng quyền `root`, các thư mục con (`documents`, `discovery`, `founder-profile`, `chat-attachments`, `editor-images`, `profile-covers`) có thể thuộc `root:root`, gây lỗi `EACCES` khi web chạy UID `1000`.
5. **Nguy cơ nhầm lẫn môi trường Staging ↔ Production & Local ↔ Railway:** Các manifest 04–06/12/2026 cho thấy tên miền công khai `theliems.blog` đã được cấu hình trong code (`37ecf2d`), trong khi các script migration và backup gần nhất đều nhắm vào Railway environment tên **`staging`** (project `7d5099dd-5623-41c5-a103-0b4fd61c6a27`). Cần xác nhận trên Railway Dashboard xem `theliems.blog` hiện đang trỏ vào service `staging` đó hay có service `production` tách biệt (`UNKNOWN`).

---

## PHẦN 7 – LỖI VÀ KHOẢN NỢ KỸ THUẬT

### 7.1 Lỗi bảo mật & logic nghiêm trọng (Xác nhận trực tiếp trong source code)

| Mức độ | Hạng mục | Mô tả & Bằng chứng cụ thể |
|---|---|---|
| **CRITICAL** | **Vượt qua kiểm duyệt Stranger Chat** | `src/app/api/discovery/anonymous/route.ts:172-180`: Điều kiện chặn là `if ((moderation.action === "block" || moderation.action === "escalate") && body.confirmModeration !== true)`. Bất kỳ client nào gửi kèm `confirmModeration: true` đều bỏ qua nhánh chặn và chèn thẳng tin nhắn bị cấm/nguy hại vào `stranger_chat_messages`. |
| **HIGH** | **Vượt qua chặn (Block) ở Message Requests** | `src/lib/chat/store.ts:780, 795-798`: `respondMessageRequest("block")` chỉ đặt `message_requests.status='blocked'` mà không ghi `community_blocks`; đồng thời `sendMessageRequest` dùng `ON DUPLICATE KEY UPDATE status=IF(status IN ('declined','blocked'),'pending',status)` cho phép kẻ bị chặn gửi lại ngay lập tức để mở lại `'pending'`. |
| **HIGH** | **Quota TheLiems AI không có tác dụng chặn** | `src/lib/ai/rate-limit.ts:80-116`: `upsertAttempt` giới hạn `request_count` ở mức trần `attemptLimit`, nhưng dòng 114–115 chỉ reject khi `> attemptLimit` (không bao giờ đúng), và biến `successes` không bao giờ được so với hạn mức ngày (`subjectLimit`/`systemLimit`). Ở nhánh RAM (dòng 57–59) cũng không kiểm tra `successes >= limit`. Có nguy cơ cháy quota API Gemini/OpenAI! |
| **HIGH** | **Báo cáo vi phạm trong Stranger Chat đang hỏng** | `src/app/api/discovery/anonymous/route.ts:126-146, 191`: Nhánh `action === "report"` chỉ xử lý khi phiên đã kết thúc (`!session || session.id !== sessionId`). Khi bấm Báo cáo trong phiên đang chat (`StrangerChatClient.tsx:335,341`), API luôn rơi xuống lỗi `400 Thao tác không hợp lệ.`. |
| **HIGH** | **Cài đặt quyền riêng tư (`/account/privacy`) bị cô lập & không áp dụng** | `src/app/(light)/account/layout.tsx:18-28` thiếu link tới `/account/privacy`. Giá trị `profileVisibility` (`public`/`members`/`private`) được lưu nhưng không được kiểm tra ở bất kỳ route `/profile/[id]/*` hay `/api/profile/[id]/cover` nào. Ngoài ra `allowMessages="followers"` bị chặn bởi kiểm tra `isMutualFollow` trong `src/lib/chat/store.ts:123, 473`. |
| **HIGH** | **Lộ file dump DB Railway không mã hóa ở gốc repo** | `d:\personal-site\TheLiems-Backupsmessenger-v05-railway-20261206T114000database.sql` (122 KB) chứa dữ liệu thật từ Railway `staging` ở dạng plaintext ngay tại root repo (dù bị `.gitignore` chặn commit). |

### 7.2 Lỗi chức năng & vận hành mức Trung bình (Medium)
1. **Xóa thành viên đang bị khóa khẩn cấp (`8197a76`):** Bị chặn ở cả 3 tầng (`admin/users/page.tsx`, `user-actions.ts:27-31`, `lib/users.ts:306-309`). Ngoài ra trong phần code bị khóa (`lib/users.ts:370,374`), đường dẫn xóa ảnh Discovery viết sai thành `"discovery-v3"` thay vì `"discovery"` (sẽ để lại file mồ côi nếu mở lại mà không sửa).
2. **Admin Stranger Chat lỗi với Moderator & rò rỉ transaction DB:** `src/app/api/admin/stranger-chat/route.ts:12-15` kiểm tra `user.role === "admin"` trong khi UI/page cho `report.handle` (gồm `moderator`); dòng 79–81 return `409` sau `beginTransaction()` mà **không gọi `conn.rollback()`**; thiếu `logActivity` cho thao tác duyệt/phạt/sửa rule.
3. **OAuth Link/Reauth hỏng trên QA runtime & lỗi CSRF:** `api/auth/[provider]/start|callback/route.ts` hardcode cookie `"session"` thay vì `runtimeCookieName("session")`; `account/security/page.tsx:29-30,58,62` truyền sai purpose CSRF cho user OAuth-only và bỏ sót hidden input CSRF ở form Re-authenticate.
4. **Thống kê AI đếm gấp đôi & form Admin AI cứng Gemini:** `src/lib/ai/config.ts:87` cộng tổng toàn bảng `ai_usage_buckets` (tính cả dòng `__system__` lẫn dòng user); `admin/ai/actions.ts:30-42` hardcode `provider='gemini'` và thiếu `revalidatePath("/admin/ai")`.
5. **Blog Draft bị chặn bởi HTML5 `required`:** `src/components/blog/BlogEditor.tsx:21` bắt buộc chọn `topicId` ngay cả khi bấm Lưu nháp.
6. **Bug runner migration 013:** `scripts/migrate-auth-013.cjs:12,14` kiểm tra 2 bản ghi lịch sử nhưng yêu cầu độ dài `=== 1`.
7. **Discovery Interactions thiếu kiểm tra Block:** `setPostFlag` & `addComment` (`src/lib/discovery-community/interactions.ts`) và `savedCommunityPage` (`read.ts:104-110`) chưa chặn/lọc người dùng bị block.
8. **Chưa có Admin UI xử lý báo cáo tin nhắn DM:** Bảng `community_message_reports` có đầu ghi (`chat/store.ts:723-742`) nhưng không có trang/API đọc hay xử lý.
9. **Stale cache paths & thiếu audit log:** `src/app/admin/post-actions.ts:33-37` revalidate `/hacking`, `/document` thay vì `/cyber-lab`, `/documents`; `document-actions.ts:68` ghi log xóa tài liệu thiếu `userId`.
10. **Lỗi lịch sử từ `PROJECT_CONTEXT.md` còn tồn tại:** `SEC-07` (thiếu rate limit đồng đều cho waitlist/collection/report), `DATA-02` (cập nhật album/tag ảnh cũ không có transaction), `LOGIC-01` (`saveImageSet` fallback trả thành công dù ảnh hỏng không giải mã được bởi Sharp), `LOGIC-03` (tìm kiếm Cyber Lab chuyển hướng vào tutorials), `LOGIC-04` (thiếu phân trang ở một số danh sách admin/collection).

### 7.3 Kết quả kiểm tra an toàn & Khoản nợ kiểm thử (Section 9)

| Kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| **TypeScript** (`tsc --noEmit --incremental false`) | **PASS** | Exit 0, **0 lỗi biên dịch** trên toàn bộ `src/`. |
| **Package Consistency** (`npm ls --depth=0`) | **PASS (có lưu ý)** | Mọi dependency khai báo khớp `node_modules`. Có 1 gói thừa `@emnapi/runtime@1.11.3`; `@types/nodemailer@6.4.24` lệch version so với `nodemailer@10.3.1`. Không có script `lint` / ESLint trong `package.json`. |
| **34 file unit/static test thuần túy** (266 cases) | **253 PASS / 13 FAIL** | **13 lỗi đều là test cũ bị lệch sau đợt nâng cấp 04/12 hoặc giới hạn sandbox:**<br>- **7 fail** (`home-background`, `journeystory-showcase`, `travel-slider`): `TravelShowcase.tsx:41` gọi `t(language, ...)` nhưng test cũ không truyền `language` → `TypeError` tại `src/lib/i18n.ts:417`.<br>- **3 fail** (`content-restructure`, `cyber-practice`, `content-structure-next`): mock VM cũ thiếu module `@/lib/i18n-server`.<br>- **1 fail** (`cyber-ip.test.cjs:73`): mock VM cũ thiếu biến `process` sau khi `users.ts` thêm `MEMBER_UPLOAD_DIR`.<br>- **1 fail** (`oauth.test.cjs:85`): `SocialButtons` trở thành async component sau i18n, test cũ gọi SSR đồng bộ.<br>- **1 fail** (`discovery-profile.test.cjs:12`): `EPERM` trên `mkdtemp` do sandbox OS (không phải lỗi code). |
| **22 file test còn lại** (19 MySQL/QA, 1 Playwright E2E, 2 FS write) | **CHƯA CHẠY** | Chủ động bỏ qua để không chạm DB thật, không tạo tiến trình browser và không ghi file trong kiểm toán read-only. |
| **Production Build (`npm run build`)** | **CHƯA CHẠY** | Chủ động bỏ qua để không ghi đè thư mục `.next` hiện có. |
| **`npm audit`** | **CHƯA CHẠY** | Sandbox không có kết nối mạng. |

### 7.4 Hiệu năng, Responsive & Code thừa
- **Hiệu năng:** SSE Stranger Chat (`/api/discovery/stranger-chat/stream`) chạy 2 câu SQL mỗi **2,5 giây** trên mỗi kết nối mở — nếu có nhiều người dùng đồng thời sẽ nhanh chóng chạm giới hạn `connectionLimit: 10` của pool MySQL! Ngoài ra `editorImageAccess` quét `posts.content LIKE` mỗi lần tải ảnh bài viết; `listConversationMessages` gọi lặp `getConversationPeerId` 2 lần liền nhau (`chat/store.ts:388-392`).
- **Code/File thừa cần dọn sau khi duyệt:** `src/components/cyber-lab/CyberTerminal.tsx` (+ CSS), `src/lib/cyber-practice.ts`, `src/components/admin/DeleteMemberButton.tsx` (đang không được import do khóa xóa member), `picture-title/amthanhtinnhan.mp3` (trùng với `public/audio/amthanhtinnhan.mp3`), `scripts/apply-auth-qa-fixture.cjs` (untracked QA script), và các thư mục `.next-qa`, `.next-full-qa*`.

---

## PHẦN 8 – CÔNG VIỆC ĐÃ HOÀN THÀNH VÀ CÒN DANG DỞ (THEO GIAI ĐOẠN & LỊCH SỬ GIT)

### Lịch sử Git xác minh (`d:\personal-site`)
- **Nhánh hiện tại:** `demo-v0.1` (tracking `origin/demo-v0.1`), tổng **40 commit** (**nhanh hơn `main` 33 commit**, 0 commit tụt sau `main`).
- **Nhánh `main` (`origin/main`):** Dừng tại commit `f6daa8b` ngày **20/11/2026** (*"Add real-time messaging system and improve community features"*).
- **Thay đổi chưa commit (working tree):**
  - Đã xóa cục bộ (unstaged): `picture-title/logo-web1.png` (2,56 MB), `picture-title/logo.jpg` (26,7 KB) — **không còn file nào trong `src/` tham chiếu 2 file này** (code đang dùng `picture-title/logo-web.png`).
  - File untracked: `picture-title/amthanhtinnhan.mp3` (bản trùng của `public/audio/amthanhtinnhan.mp3`), `scripts/apply-auth-qa-fixture.cjs` (script QA chạy tay cổng 3348).

### Tiến trình phát triển theo giai đoạn

| Giai đoạn | Thời gian & Mốc Commit | Trạng thái | Chi tiết |
|---|---|---|---|
| **Giai đoạn 1 — Nền tảng Core, Theme, Cyber Lab Simulator, Discovery MVP, Blog Foundation, JourneyStory Showcase** | 03–12/11/2026 (`300210b` → `250e701`) | **ĐÃ HOÀN THÀNH** | 27 bảng lõi + mig 005–010; Home showcase; Blog workflow; Discovery community MVP; Kali Desktop Simulator; Follow & Notifications. |
| **Giai đoạn 2 — Messenger cơ bản, Rich Text Editor, Founder Profile, Auth Phase 1–5B** | 20/11–03/12/2026 (`d290b37` → `969fe7a`) | **ĐÃ HOÀN THÀNH (trừ Facebook OAuth / multi-device chưa kiểm live)** | Mig 011–013; tự host fonts; `/FounderTheLiems`; `RichTextEditor`; OTP Email + Session Registry (đã QA cô lập); chuẩn bị Railway Beta v0.1 (`969fe7a`). |
| **Giai đoạn 3 — Public Beta, Email HTTPS (Resend/Brevo), Song ngữ VI/EN, Sự cố Xóa Member & Khôi phục Media** | 04–05/12/2026 (`110ed7f` → `02b51a9`) | **ĐANG DANG DỞ** | Đã bật `PUBLIC_BETA=true`, thêm Resend & Brevo, đổi font `Be Vietnam Pro`, thêm song ngữ phần lớn UI. **Dở dang:** Xóa thành viên đang bị khóa khẩn cấp (`8197a76`); i18n chưa phủ hết 100% trang; 12 test cũ bị vỡ sau i18n/users refactor chưa cập nhật. |
| **Giai đoạn 4 — Community V0.3 (Privacy, Blocks, Stranger Chat)** | 05/12/2026 (`2e5230e` → `1769609`) | **ĐANG DANG DỞ (CÓ LỖI)** | Đã áp dụng mig 014 lên staging. **Dở dang/Lỗi:** Bypass moderation Stranger Chat; lỗi 400 khi report phiên đang chạy; `/account/privacy` chưa nối menu & chưa enforce `profileVisibility`; Admin Stranger Chat lỗi quyền Moderator & leak transaction. |
| **Giai đoạn 5 — TheLiems AI (V0.4 → V0.6) & Messenger V0.5 & Domain `theliems.blog`** | 06/12/2026 (`207a267` → `ecc2922`) | **ĐANG DANG DỞ (CÓ LỖI)** | Đã triển khai AI widget + RAG public + mig 015 + kiến thức V0.6 (`ecc2922`), Messenger reply/requests/hide/audio + mig 016, metadata `theliems.blog`. **Dở dang/Lỗi:** Quota AI không chặn được; thống kê AI đếm đôi; Message Request block bị bypass; chưa có bằng chứng xác minh mig 016 đã chạy thành công trên Railway staging hay chưa (`UNKNOWN`). |
| **Giai đoạn 6 — Chưa bắt đầu / Để sau** | — | **CHƯA BẮT ĐẦU** | Cyber Lab Linux microVM thật (`CYBER_LAB_PLAN.md`), Shop thanh toán/đơn hàng, Admin CRUD bản đồ JourneyStory (`008`), phân nhánh/merge `demo-v0.1` vào `main`, di chuyển `railway.json` sang `.railway/railway.ts`, scale multi-replica (Redis pub/sub + Object Storage). |

---

## PHẦN 9 – LỘ TRÌNH TIẾP THEO (ĐỀ XUẤT — CHƯA THỰC HIỆN)

### Bước 1 — Việc bắt buộc làm trước khi mở công khai / deploy tiếp (Bảo mật & Ổn định)
1. **Xác minh hiện trạng Railway thực tế** (chủ dự án kiểm tra trên Railway Dashboard): xác nhận service nào đang chạy `theliems.blog` (`staging` hay `production`), nhánh Git nào đang nối deploy (`demo-v0.1` hay `main`), danh sách biến môi trường (`PUBLIC_BETA`, `TRUSTED_PROXY=railway`, `AUTH_PERSISTENCE`, `AUTH_SESSION_REGISTRY`, `EMAIL_PROVIDER`, `AI_ENABLED`), và trạng thái migration `016` trên DB Railway.
2. **Vá 4 lỗi Critical/High ngay trong source code** (khi được chủ dự án giao riêng):
   - Khóa lỗ hổng bypass `confirmModeration: true` và sửa nhánh `report` trong phiên đang chạy của Stranger Chat (`src/app/api/discovery/anonymous/route.ts`).
   - Sửa lỗi bypass block ở Message Requests (`src/lib/chat/store.ts`) + xử lý xung đột `allowMessages="followers"`.
   - Sửa logic thực thi quota & thống kê đếm đôi của TheLiems AI (`src/lib/ai/rate-limit.ts`, `src/lib/ai/config.ts`, `src/app/admin/ai/actions.ts`).
   - Gắn link `/account/privacy` vào menu Account và thực thi `profileVisibility` trên các route `/profile/[id]/*` (hoặc tạm ẩn cài đặt chưa thực thi để tránh gây hiểu nhầm cho người dùng).
3. **Di chuyển cấu hình `railway.json` trước mốc `01/01/2027`** theo cảnh báo chính thức từ Railway CLI (`railway config migrate` sang `.railway/railway.ts`), đồng thời xác nhận `numReplicas: 1` và mount `/app/uploads` được giữ nguyên.

### Bước 2 — Việc cần xử lý để bảo đảm an toàn dữ liệu
1. **Chụp một bản backup đầy đủ mới nhất (cả DB + Media Volume)** của Railway trước mọi thao tác thay đổi dữ liệu/migration.
2. **Bảo vệ khả năng giải mã `d:\TheLiems-Backups`:** Ghi nhớ rằng khóa backup dùng Windows DPAPI (`CurrentUser`) — lên kế hoạch lưu trữ bản sao lưu an toàn độc lập khỏi hồ sơ Windows hiện tại nếu cần bảo quản dài hạn.
3. **Xử lý file SQL plaintext lạc ở gốc repo** (`TheLiems-Backupsmessenger-v05-railway-*.sql`) sau khi xác nhận không còn cần dùng.
4. **Quyết định số phận tính năng xóa Member (`admin/users`):** Nếu mở lại, bắt buộc sửa đường dẫn `"discovery-v3"` → `"discovery"` trong `src/lib/users.ts:370,374`, kiểm tra kỹ bảo vệ ảnh JourneyStory và test trên bản sao QA trước.
5. **Cập nhật `scripts/check-schema.mjs` & chuẩn hóa migration runner** nếu dự định dựng một môi trường `production` tách biệt khỏi `staging` (hiện thiếu runner cho `006–011`, runner `013` có bug, và runner `014–016` hardcode project staging).

### Bước 3 — Hoàn thiện chức năng & chất lượng kỹ thuật
1. Sửa lỗi RBAC Moderator + rò rỉ transaction chưa rollback trong `src/app/api/admin/stranger-chat/route.ts`.
2. Sửa cookie name QA & CSRF token ở OAuth link/reauth (`api/auth/[provider]/*`, `account/security/page.tsx`).
3. Cập nhật 12 bài test đơn vị bị lệch sau đợt song ngữ hóa (`TravelShowcase` locale, `@/lib/i18n-server`, `process`, async `SocialButtons`), đồng thời thêm guard an toàn trong `src/lib/i18n.ts:416`.
4. Sửa các lỗi UX/Admin nhỏ (`BlogEditor.tsx:21` `required` cho draft, `post-actions.ts` revalidate path cũ, `document-actions.ts` audit `userId`, Admin UI cho `community_message_reports`, lọc block trong `interactions.ts`).
5. Dọn working tree Git (`picture-title/` 2 file xóa + 1 file trùng, `scripts/apply-auth-qa-fixture.cjs`) và đồng bộ nhánh `demo-v0.1` / `main`.

### Bước 4 — Có thể để sau (Backlog dài hạn)
- Phủ 100% bản dịch tiếng Anh cho các trang còn hardcode tiếng Việt.
- Tối ưu SSE Stranger Chat (chuyển từ DB poll 2,5 giây sang event broker) và thay `posts.content LIKE` ở `editorImageAccess`.
- Chuyển lưu trữ file sang Object Storage (S3/R2) và pub/sub sang Redis nếu tương lai muốn scale >1 replica.
- Thêm Admin CRUD cho bản đồ JourneyStory (`008`), cron dọn bảng auth hết hạn, triển khai Cyber Lab Linux microVM (`CYBER_LAB_PLAN.md`), Shop thương mại điện tử, và thiết lập ESLint + CI.

---

## PHẦN 10 – KẾT LUẬN BÀN GIAO (TRẢ LỜI TRỰC TIẾP 8 CÂU HỎI)

1. **Dự án hiện tại đang ở giai đoạn nào?**
   Dự án đang ở **hậu giai đoạn phát triển Public Beta / Staging v0.5–v0.6** trên nhánh `demo-v0.1` (dừng ở commit `ecc2922`, ngày 06/12/2026). Đây là bản đã có gần như đầy đủ toàn bộ các phân hệ lớn (Public, Founder Profile, JourneyStory, Blog + Editor, Discovery Community, Messenger, Stranger Chat, Cyber Lab Simulator, TheLiems AI, Auth nâng cao, Admin CMS) và từng được triển khai lên Railway `staging`, nhưng vẫn còn một số lỗi bảo mật/chức năng quan trọng chưa vá sau chuỗi release gấp ngày 04–06/12/2026.

2. **Những gì thực sự đã hoàn thành?**
   - Nền tảng Next.js 16.4.5 / React 19 / TypeScript (0 lỗi `tsc`) + self-hosted fonts + Light/Dark Mode.
   - **Toàn bộ 6 chỉnh sửa giao diện của Founder Profile (`/FounderTheLiems`)** (`HuuDuc Nguyen`, dây treo kéo dài + vật lý, đã xóa thanh đo kỹ năng, nút `Let's Connect` xanh neon `#39ff14`, animation `Founder & Administrator — TheLiems`, link trên Navbar) cùng tính năng Admin cắt/sửa tên & ảnh.
   - JourneyStory (gallery, lightbox, upload batch 40 ảnh, slider trang chủ, quản lý background).
   - Blog System đầy đủ workflow duyệt bài, topics, tags, bookmark, related posts và Rich Text Editor 3 chế độ.
   - Cyber Lab (kho bài viết + Virtual IP DB + trình giả lập Kali Desktop & `@xterm/xterm` chạy trên RAM trình duyệt).
   - Discovery Community (newsfeed, đăng bài nhiều ảnh, like/save/comment/follow/block/notifications) và hạ tầng Email HTTPS (Brevo/Resend) + Docker/Railway staging.

3. **Những gì chưa hoàn thành?**
   - **Đang lỗi/hỏng cần vá:** Kiểm duyệt Stranger Chat (bypass được), nút Report trong phiên Stranger Chat (lỗi 400), chặn ở Message Requests (bypass được), kiểm soát quota TheLiems AI (không chặn được), `/account/privacy` chưa nối menu và chưa enforce `profileVisibility`, Admin Stranger Chat lỗi quyền Moderator + rò rỉ transaction, lỗi CSRF/cookie OAuth link.
   - **Đang bị khóa tạm:** Xóa tài khoản thành viên trong Admin (`deleteMemberAction` / `deleteMemberAccount` đang bị vô hiệu hóa khẩn cấp).
   - **Chưa xong hoàn toàn:** Phủ song ngữ VI/EN 100% trang, Admin UI xử lý báo cáo tin nhắn DM, Admin UI cho JourneyStory Maps (`008`), cập nhật 12 test đơn vị cũ bị vỡ, chuẩn hóa migration runner cho Production, xác minh Facebook OAuth thật.
   - **Chưa làm (kế hoạch tương lai):** Cyber Lab Linux microVM thật, Shop thanh toán/đơn hàng, kiến trúc multi-replica.

4. **Có thể deploy Railway ngay chưa?**
   **CHƯA NÊN deploy Production công khai ngay.** Dù Docker/Railway config đã có sẵn và từng chạy trên `staging`, hiện có **3 lỗi bảo mật/chi phí nghiêm trọng** (Stranger Chat moderation bypass, AI quota không chặn dẫn đến rủi ro chi phí API, Message Request block bypass), cộng thêm mốc **Railway ngừng hỗ trợ `railway.json` vào `01/01/2027`** (chỉ còn 9 ngày) và chưa xác minh trạng thái DB/Variables thực tế trên Railway. Chỉ nên deploy lại sau khi kiểm tra Railway Dashboard và vá các lỗi Critical/High ở Bước 1 (Phần 9).

5. **`theliems-backup` có quan trọng không?**
   **RẤT QUAN TRỌNG — TUYỆT ĐỐI KHÔNG XÓA.** Thư mục thực tế là **`d:\TheLiems-Backups`** (`2,44 GB`, 04–06/12/2026). Nó chứa toàn bộ các bản sao lưu DB và ~290 MB ảnh/media đã xác minh restore thành công từ Railway staging (bao gồm mốc v0.3, mốc v0.4 đủ DB + Media 482 file, và mốc v0.5 DB 81 bảng mới nhất). Lưu ý đặc biệt: khóa giải mã đang gắn với **Windows DPAPI (`CurrentUser`)**.

6. **Source hiện tại hay backup có vẻ đầy đủ hơn?**
   **Source hiện tại (`d:\personal-site`, nhánh `demo-v0.1`) là bản source code duy nhất và mới nhất.** `d:\TheLiems-Backups` **không hề chứa source code** (0 file `src/`, `package.json`, `next.config.mjs`) — nó chỉ chứa dữ liệu sao lưu Database + Media của Railway. Vì vậy không có chuyện chọn ghi đè source code giữa hai thư mục này; cả hai bổ sung cho nhau (`d:\personal-site` giữ code, `d:\TheLiems-Backups` giữ dữ liệu sao lưu).

7. **Những việc nào cần bạn quyết định trước khi tiếp tục?**
   1. **Môi trường Railway & nhánh Git:** Xác nhận `theliems.blog` hiện đang chạy trên Railway `staging` hay đã tách `production`, và bạn muốn tiếp tục làm trên nhánh `demo-v0.1` hay merge về `main` sau khi vá lỗi.
   2. **Thứ tự ưu tiên sửa lỗi:** Bạn muốn ưu tiên vá ngay các lỗi bảo mật/quota (Stranger Chat, AI quota, Message Requests, Privacy) + di chuyển `railway.json` trước ngày `01/01/2027` hay ưu tiên hạng mục nào khác trước?
   3. **Chính sách tính năng đang dở:**
      - Có muốn **bật hay tạm tắt** Stranger Chat và TheLiems AI trên môi trường công khai cho đến khi vá xong lỗi?
      - Có muốn **mở lại** tính năng Xóa thành viên (sau khi sửa lỗi đường dẫn `discovery`) hay tiếp tục chỉ cho Khóa tài khoản?
   4. **Dọn dẹp an toàn:** Bạn có cho phép xóa 2 file `.sql` hỏng ở gốc repo (`TheLiems-Backupsmessenger-v05-railway-*.sql`), xử lý 3 thay đổi chưa commit trong `picture-title/` và `scripts/apply-auth-qa-fixture.cjs` không?

8. **Rủi ro lớn nhất hiện tại là gì?**
   Có **3 rủi ro lớn nhất đồng thời**:
   - **Rủi ro bảo mật & chi phí trực tiếp nếu website đang mở công khai (`PUBLIC_BETA=true`):** Bất kỳ ai cũng có thể vượt qua bộ lọc chặn nội dung nguy hại của Stranger Chat bằng `confirmModeration: true`, vượt qua chặn Message Requests, và gọi TheLiems AI vượt hạn mức ngày mà không bị chặn (nguy cơ phát sinh chi phí API Gemini/OpenAI).
   - **Rủi ro hạ tầng sắp đến hạn (01/01/2027):** Railway thông báo ngừng hỗ trợ `railway.json` (Config as Code) vào `01/01/2027` — chỉ còn **9 ngày** từ hôm nay (23/12/2026).
   - **Rủi ro dữ liệu & lệch môi trường:** Chưa xác minh trạng thái live của Railway DB/Volume/Variables (gồm cả việc backup DPAPI gắn chặt tài khoản Windows hiện tại, và file `.discovery-storage.json` sẽ khóa ảnh Discovery nếu DB MySQL bị đổi `@@server_uuid`).
