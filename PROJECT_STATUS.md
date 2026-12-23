# THELIEMS — TRẠNG THÁI DỰ ÁN HIỆN TẠI (PROJECT STATUS)

- **Ngày cập nhật:** 23/12/2026
- **Hai thư mục chính thức:**
  - `D:\personal-site` — thư mục **DUY NHẤT** để phát triển và chỉnh sửa source code (Source of Truth chính thức).
  - `D:\TheLiems-Backups` — kho sao lưu duy nhất (DB, Media và Source backups tại `D:\TheLiems-Backups\source-backups\`), chỉ phục vụ sao lưu, kiểm chứng và khôi phục.
- **Phiên bản ứng dụng:** TheLiems Public Beta `v0.5–v0.6` (`package.json` version `0.1.0`, Next.js `16.4.5`, React `19.3.1`, Node `v24.14.1`)
- **Branch đang dùng:** `main` (đã fast-forward khớp `demo-v0.1` tại `361858b` với **0 conflict**, chuẩn bị dùng làm nhánh deploy chính thức về sau; chưa push lên `origin/main` và chưa xóa `demo-v0.1`)
- **Commit HEAD:** `361858bc1f90e3f76278b6bd446180a17a176429` (*"push code"* — gồm toàn bộ bản deploy `theliems.blog` `ecc2922` + Local-First foundation `fd9456a` + bản vá Stranger Chat Phase 3A)
- **Website local chính thức:** `http://localhost:3000` (bản đối chiếu `http://localhost:3100` đang giữ song song chờ chủ dự án xác nhận)

---

## 1. TRẠNG THÁI 24 MODULE (TÁCH BIỆT MÃ NGUỒN VS KIỂM THỬ THỰC TẾ)

> **Quy ước:**
> - **COMPLETE:** Mã nguồn đầy đủ chức năng lõi theo thiết kế hiện tại.
> - **PARTIAL:** Đã có code nhưng còn thiếu nhánh nghiệp vụ, thiếu phủ i18n/UI, hoặc bị lệch giữa local/Railway.
> - **BROKEN:** Có lỗi bảo mật hoặc chức năng nghiêm trọng được xác nhận trực tiếp trong code.
> - **MISSING / UNKNOWN:** Chưa có code hoặc chưa đủ bằng chứng xác minh.

| # | Module | Trạng thái | Độ đầy đủ Source Code (Local = GitHub `demo-v0.1`) | Mức độ kiểm thử / vận hành hiện tại |
|---|---|---|---|---|
| 1 | **Homepage** | **COMPLETE** | Đủ TravelShowcase slider + 6 section cấu hình được | `tsc` PASS; 7 test cũ của `TravelShowcase` đang FAIL do thiếu prop `locale` sau đợt song ngữ hóa |
| 2 | **Navbar** | **COMPLETE** | Đủ 7 mục nav (gồm Founder), Search live, Theme, VI/EN, Avatar menu, Notifications, Messages | `tsc` PASS; chưa audit responsive thực tế sau v0.6 |
| 3 | **Founder Profile** | **COMPLETE** | Đủ 100% 6 chỉnh sửa UI (`HuuDuc Nguyen`, dây treo kéo dài + vật lý, bỏ thanh kỹ năng, nút `#39ff14`, animation role, link Navbar) + Admin crop/API/JSON | `tsc` PASS; chạy local độc lập; test `founder-profile.test.cjs` chưa chạy lại vì có ghi file tạm |
| 4 | **Blog** | **COMPLETE** | Đủ migration 006, topics, draft/submit/review/publish/hide/soft-delete, tags, bookmark, related | `blog-foundation.test.cjs` PASS; 1 lỗi UX nhỏ (`BlogEditor.tsx:21` đặt `required` trên `topicId` chặn lưu nháp) |
| 5 | **Rich Text Editor** | **COMPLETE** | Đủ 3 chế độ (Visual/Markdown/Preview), resize ảnh, upload `/api/editor/images` | `tsc` PASS; rate limit upload ảnh editor chạy RAM; `rich-text-editor.test.cjs` chưa chạy lại (FS write) |
| 6 | **JourneyStory** | **PARTIAL** | Gallery, collections, lightbox, batch upload 40 ảnh, slider trang chủ đủ; **Maps (`008`) chỉ có đầu đọc**, chưa có Admin CRUD | `tsc` PASS; `008` chủ động giữ **`DEFERRED`** trên MySQL local (`journeyPlaces()` tự fallback rỗng an toàn) |
| 7 | **Discovery Community** | **COMPLETE** | Newsfeed, đăng bài tối đa 8 ảnh WebP, like, save, comment 2 cấp, follow, block, notifications, trash/restore | Unit tests PASS; bảng `014` (`community_blocks`, `community_privacy_settings`, ...) đã áp dụng trên local `personal_site`; `interactions.ts` vẫn chưa kiểm block; presence lưu RAM |
| 8 | **Messenger** | **PARTIAL** | Đủ `/messages` + MiniChat dock + SSE + ảnh đính kèm + v0.5 reply/requests/hide/audio | Bảng `016` (`conversation_hidden`, `message_requests`, `messages.reply_to_message_id`) đã áp dụng trên local `personal_site`; còn hạng mục bảo mật/logic Message Requests chờ xử lý ở Phase 3 |
| 9 | **Stranger Chat** | **PARTIAL (P0 Remediated in Phase 3A)** | Đủ queue match, UI 18+, moderation rules, penalties, Admin page; đã hoàn tất vá P0 server-side moderation & Report API ở Phase 3A | `stranger-chat-security.test.cjs` (`10/10 PASS`) + `12/12` live QA integration PASS (port `3307`); trình duyệt E2E (`Playwright` chưa cài) là `NOT_TESTED`; còn hạng mục Admin Stranger Chat P1 ở Phase 3B |
| 10 | **TheLiems AI** | **PARTIAL** | Đủ widget nổi toàn site, Gemini/OpenAI, RAG công khai V0.6, `/admin/ai` | `ai-assistant` & `ai-v06-knowledge` PASS; bảng `015` đã áp dụng trên local `personal_site`; còn hạng mục thực thi quota ngày & thống kê usage chờ xử lý P1 ở Phase 3 |
| 11 | **Cyber Lab** | **PARTIAL** | Đủ kho bài viết, auth guard, Virtual IP DB (`005`), giả lập Kali Desktop + `@xterm/xterm` trên RAM trình duyệt | Tests simulator/terminal/sudo/kali-desktop PASS; **Linux microVM thật chưa triển khai** (`CYBER_LAB_PLAN.md`); giữ nguyên drift `1` user chưa có `cyber_virtual_ips` (`ensureVirtualIp()` tự cấp an toàn) |
| 12 | **Authentication** | **COMPLETE** | Đủ Login `scrypt`, Reset password, 3 adapter email (**SMTP, Resend, Brevo**), JWT có `credentialStamp` | `auth-stage1.test.cjs` PASS; bảng `012` & `013` đã áp dụng trên local `personal_site`; local `.env.local` chưa bật mail provider |
| 13 | **OAuth** | **PARTIAL** | Đủ Google (PKCE + JWKS) & Facebook (`debug_token`) | Bảng `auth_oauth_flows` (`012`/`013`) đã có trên local; còn hạng mục cookie namespace/CSRF chờ xử lý ở Phase 3; Facebook OAuth chưa test live |
| 14 | **OTP** | **COMPLETE** | Đủ send/verify OTP 6 số, cooldown, khóa 5 lần sai, hỗ trợ persistent DB (`012`) hoặc RAM fallback | `auth-stage1` & `auth-persistence` PASS; bảng `012` + marker `12/2` đã có trên local `personal_site` (bật persistence qua env khi cần) |
| 15 | **Session Management** | **COMPLETE** | Đủ JWT `credentialStamp` + Session Registry & Re-auth Grant (`013`) | Bảng `013` + marker `13/1` đã có trên local `personal_site`; chưa bật `AUTH_SESSION_REGISTRY=mysql` trong `.env.local`; chưa có cron cleanup |
| 16 | **User Account** | **COMPLETE** | Đủ hồ sơ, Avatar/Cover picker, Saved, Collections, Notifications, My Blog, My Discovery, Security | `account-guest-redirect.test.cjs` PASS; `discovery-profile.test.cjs` gặp sandbox `EPERM` |
| 17 | **User Privacy** | **BROKEN** | Có page `/account/privacy`, API & lib `community-privacy.ts` | Bảng `014` đã có trên local `personal_site`; còn hạng mục điều hướng và thực thi quyền riêng tư chờ xử lý P1 ở Phase 3 |
| 18 | **Admin Dashboard** | **COMPLETE** | Đủ thống kê 6 tháng SVG, donut trạng thái ảnh, phân quyền theo role, logs, waitlist | `upgrade.test.cjs` PASS |
| 19 | **Admin CMS** | **PARTIAL** | Đủ quản lý Home, Photos, Trips, Albums, Status, Posts, Blog, Topics, Discovery, Documents, Moderation, Reports, Comments, AI, Stranger Chat | Xóa thành viên tạm khóa khẩn cấp (`8197a76`); còn hạng mục phân quyền & transaction Stranger Chat Admin chờ xử lý P1 ở Phase 3 |
| 20 | **Media Upload** | **COMPLETE** | 100% upload đi qua `UPLOAD_DIR` (0 ghi vào `public/`), có kiểm tra magic bytes & quyền phục vụ | `uploads/` local có ~277,2 MB (481 ảnh + 4 thư mục con); lưu ý `.discovery-storage.json` ràng buộc `@@server_uuid` |
| 21 | **Database Migrations** | **COMPLETE (Local `012–016` APPLIED)** | Đủ file SQL `001`–`004` + `005` + `006`–`016`; đã vá lỗi `postflight` runner `013`; bổ sung `validate-local-migrations-qa.cjs` & `apply-local-main-migrations.cjs` | **Local MySQL `personal_site` đã nâng cấp lên 79 bảng / 565 cột / 108 FK / 67 CHECK / 11 `schema_migrations` / 6 markers** (PASS 100% parity với QA; `008` **`DEFERRED`**; giữ nguyên 3 drift `home_settings` collation, `1` Cyber IP, lịch sử `006/009/010/011`) |
| 22 | **Light/Dark Mode** | **COMPLETE** | Đủ CSS tokens + `ThemeToggle` + inline anti-FOUC script | Test khởi tạo theme PASS; chưa audit browser toàn diện sau v0.6 |
| 23 | **VI/EN Localization** | **PARTIAL** | Đủ cookie switcher + từ điển cho Header, Home, Auth, Account, Founder | Còn nhiều trang hardcode tiếng Việt (`TheLiemsAiWidget`, `/search`, `/resources`, `/cyber-lab/*`, một phần `journeystory`); `i18n.ts:416` thiếu optional chaining khi `language` undefined |
| 24 | **Deployment Config (Railway -> Portable Free Hosting)** | **PARTIAL / BLOCKED** | Có `Dockerfile`, `railway.json`, `container-entrypoint.mjs`, `src/proxy.ts`, `/api/health` | Railway hiện **OFFLINE** (giữ nguyên, không thanh toán); `railway.json` hết hạn `01/01/2027`. **Định hướng mới:** hoàn thiện local trước, sau đó khảo sát chuyển sang hosting miễn phí phù hợp (ưu tiên portable, chưa chọn nhà cung cấp) |

---

## 2. KNOWN ISSUES & SECURITY REMEDIATION BACKLOG (CHƯA SỬA — LÊN KẾ HOẠCH PHASE 3)

> **Quy tắc bảo mật tài liệu:** Chi tiết kỹ thuật và kế hoạch tái hiện của các lỗ hổng chưa được vá được lưu riêng trong các báo cáo kiểm toán nội bộ cục bộ (không đưa vào Git commit công khai). Bảng dưới chỉ ghi nhận mức độ ưu tiên và phạm vi khu vực cần xử lý ở Phase 3.

### Nhóm ưu tiên P0 & P1 (ĐÃ XỬ LÝ TẠI LOCAL — 23/12/2026)
1. **[P0 / RESOLVED]** Stranger Chat — đã gia cố moderation phía server (fail-closed) và xác thực confirmation gắn phiên/người dùng/nội dung.
2. **[P0 / RESOLVED]** Stranger Chat — đã khắc phục lỗi Report API trong phiên đang hoạt động kèm kiểm tra quyền, chống trùng lặp và bảo toàn ẩn danh.
3. **[P1 / RESOLVED]** TheLiems AI — đã sửa cưỡng chế hạn mức quota cá nhân/hệ thống theo `success_count` & `ATTEMPT_MULTIPLIER` trong transaction `FOR UPDATE` (`src/lib/ai/rate-limit.ts`) và khắc phục lỗi nhân đôi tổng thống kê trong `aiUsageStats()` (`src/lib/ai/config.ts`).
4. **[P1 / RESOLVED]** Messenger / Message Requests — `respondMessageRequest(..., "block")` ghi đồng thời vào `community_blocks` + gỡ follow trong cùng transaction; `sendMessageRequest()` không còn reset `'blocked'` về `'pending'`; `getOrCreateDirectConversation()` hỗ trợ đúng cài đặt `allowMessages="followers"`.
5. **[P1 / RESOLVED]** User Privacy — bổ sung điều hướng `/account/privacy` vào sidebar `/account`; thực thi `canViewProfile()` cho `public`/`members`/`private` và block trên `/profile/[id]`; bổ sung kiểm tra `community_blocks` trong `src/lib/discovery-community/interactions.ts`.
6. **[P1 / RESOLVED]** OAuth & Account Security — chuẩn hóa `SESSION_COOKIE` theo runtime tại OAuth `start`/`callback`; tách đúng CSRF token `"link"` và `"oauth_unlink"` kèm trường ẩn `csrf` trên `/account/security`.
7. **[P1 / RESOLVED]** Admin Stranger Chat — cho phép Moderator có quyền `report.handle` xử lý báo cáo (giữ chỉnh sửa quy tắc hệ thống cho `settings.manage`) và đảm bảo `conn.rollback()` ở mọi nhánh thoát kể cả `409`.

### Nhóm ưu tiên P2 (Vận hành, vệ sinh dữ liệu & kiểm thử)
8. **[P2]** Quản lý file SQL plaintext cũ tại gốc workspace (mã hóa & chuyển về `D:\TheLiems-Backups` sau khi chủ dự án duyệt).
9. **[P2]** Xóa thành viên trong Admin đang tạm khóa khẩn cấp và kiểm tra đường dẫn dọn ảnh Discovery.
10. **[P2]** 12 unit test cũ bị drift sau đợt song ngữ hóa 04/12 (chưa kiểm chứng E2E trình duyệt đầy đủ cho các luồng đăng nhập/chat/admin).
11. **[P2]** 3 schema/data drift giữ nguyên có chủ đích (`home_settings` collation, `1` Cyber Virtual IP, lịch sử `schema_migrations` cho `006/009/010/011`) và Migration `008` (`DEFERRED`).

---

## 3. TRẠNG THÁI DATABASE LOCAL, DEPLOYMENT & BACKUP (CẬP NHẬT FINAL LOCAL UNIFICATION — 23/12/2026)

### Local MySQL Main Database (`127.0.0.1:3306 / personal_site`) — **READY (`83` BẢNG — THỐNG NHẤT TỪ RAILWAY V0.5 + MIG 016)**
- **Engine / Version:** MySQL `8.0.46` (`utf8mb4` / `utf8mb4_unicode_ci`).
- **Schema & Dữ liệu sau Final Local Unification (23/12/2026):** Restore trực tiếp từ bản backup Railway `v0.5` (`06/12/2026`, không có tài khoản QA tổng hợp) + áp dụng `016_messenger_enhancements.sql` → **`83` bảng**, **`16` bản ghi `schema_migrations`** (gồm `001`–`016`, có cả `008`), **`6` user Railway thật**, **`160` ảnh**, **`17` bài viết**, **`12` chuyến đi**, **`28` tin nhắn**, **`24` thông báo**, **`13` phiên đăng nhập**, **`2` `ai_usage_buckets`**.
- **Cấu hình `.env.local` (gitignored):** Chỉ kết nối `127.0.0.1:3306 / personal_site`; bật `PUBLIC_BETA=true`, `AUTH_PERSISTENCE=mysql`, `AUTH_SESSION_REGISTRY=mysql` với HMAC & session secrets riêng cho local; đồng bộ Google OAuth (`http://localhost:3000/api/auth/google/callback`) và TheLiems AI (`AI_ENABLED=true`, `AI_PROVIDER=gemini`, `AI_MODEL=gemini-3.5-flash-lite`, `GEMINI_API_KEY` — cần chủ dự án xác minh trạng thái Free Tier trên Google AI Studio trước khi chat); Email giữ tắt trên local (bản gốc Brevo/Resend được bảo toàn trong backup mã hóa).
- **Backup trước hợp nhất:** `D:\TheLiems-Backups\pre-final-unification\snapshot-20261223-222047\` (`11/11` SHA-256 PASS, bảo toàn DB `3306` cũ, DB `3309`, `.env.local` cũ và 2 file media gốc trước khi cập nhật).
- **Kiểm chứng TypeScript:** `tsc --noEmit --incremental false` **PASS (`0` lỗi)**.

### Định hướng Deployment & Trạng thái Railway
- **Định hướng mới (chính thức từ Phase 2C):**
  1. **Hoàn thiện TheLiems trên local trước** (vá lỗi bảo mật, ổn định chức năng và bộ test trên `D:\personal-site`).
  2. Sau đó **khảo sát và chuyển từ Railway sang nền tảng hosting miễn phí phù hợp**.
  3. **Chưa lựa chọn nhà cung cấp cụ thể**; ưu tiên **kiến trúc portable, không phụ thuộc nhà cung cấp hosting**; chưa thay đổi kiến trúc mã nguồn chỉ để phục vụ chuyển hosting ở giai đoạn này.
- **Trạng thái Railway hiện tại (GIỮ NGUYÊN, KHÔNG PHÁT SINH CHI PHÍ):**
  - Project `TheLiems` (`7d5099dd-5623-41c5-a103-0b4fd61c6a27`), environment `staging`, domain `theliems.blog` & `theliems.up.railway.app` — giữ nguyên cấu hình, biến môi trường, `railway.json` và DNS.
  - Cả `sincere-celebration` và `MySQL` vẫn **`OFFLINE` (`REMOVED`)** từ `23/12/2026 17:49:19 +07:00` do vượt giới hạn Trial (`$5.20 / $5.00`). Hai Volume (`343,84 MB` uploads & `171,61 MB` MySQL) từng ghi nhận `READY`; **rủi ro dữ liệu phát sinh 06/12–23/12 trên Railway chưa được backup đầy đủ** vẫn còn tồn tại.

### Backup & QA Environment Status (`D:\TheLiems-Backups`)
- **Local DB Backup trước migration (VERIFIED):** `D:\TheLiems-Backups\local-database-backups\pre-migration-20261223-201308\` (`13` file, `12/12` SHA-256 PASS, mã hóa `AES-256-GCM` + `DPAPI-CurrentUser`, `restoreVerification: PASS` với `0` diff).
- **Isolated QA Database (GIỮ NGUYÊN, ĐÃ TẮT AN TOÀN):** `D:\TheLiems-Backups\local-database-qa\mysql-3307-20261223\` (`79` bảng đã kiểm chứng; tiến trình `mysqld` cổng `3307` đã tắt sạch).
- **Source Code Backup (VERIFIED):** `D:\TheLiems-Backups\source-backups\pre-unification-20261223-193600\` (`3.126` file, `3.124/3.124` SHA-256 PASS; thư mục tạm cũ `D:\TheLiems-Source-Backups\` đã được dọn sạch sau kiểm chứng).
- **Railway Database & Media Backups cũ (`D:\TheLiems-Backups`, `2,44 GB`, 04–06/12/2026):** Giữ nguyên toàn bộ (v0.3 / v0.4 / v0.5).

---

## 4. PENDING TASKS & NEXT STEPS (CHỜ PHÊ DUYỆT)

1. **Review & Commit nền tảng Local-First + Phase 2A–2C:** Rà soát `git status`/`git diff` (bao gồm `.gitignore`, tài liệu quản trị, bản vá runner `013`, QA/Main migration runners & tests) trước khi commit về nhánh `demo-v0.1` (lưu ý chưa push nếu chưa phê duyệt).
2. **Đợt vá lỗi Bảo mật & Logic ưu tiên (Security Remediation — Phase tiếp theo khi được phê duyệt):** Vá 4 lỗ hổng Critical/High (Stranger Chat moderation bypass & lỗi 400 report, TheLiems AI quota & double-count, Message Requests block bypass, User Privacy menu/enforcement) + sửa lỗi OAuth cookie/CSRF và 12 unit test cũ bị lệch.
3. **Xử lý riêng 3 Schema/Data Drift & Migration 008 (tùy chọn về sau):** Đánh giá riêng `home_settings` collation, backfill `1` Cyber IP, đối chiếu lịch sử `006/009/010/011`, và Admin CRUD cho `008`.
4. **Khảo sát phương án Hosting miễn phí portable (sau khi hoàn thiện local):** Đánh giá kiến trúc lưu trữ DB/Media/Email không lệ thuộc nhà cung cấp, kèm phương án quyết định cuối cùng với dữ liệu còn lại trên Railway và tên miền `theliems.blog`.
