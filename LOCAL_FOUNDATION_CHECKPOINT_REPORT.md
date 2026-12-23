# LOCAL FOUNDATION CHECKPOINT REPORT — PHASE 2D

- **Ngày thực hiện:** `2026-12-23` (ICT / `2026-12-23T13:56Z – 14:10Z`)
- **Workspace phát triển duy nhất (Source of Truth):** `D:\personal-site` (branch `demo-v0.1`)
- **Kho sao lưu chính thức:** `D:\TheLiems-Backups`
- **Local Checkpoint Commit SHA:** `fd9456a1fc5364180987d13587bc2567f86a16c9` (`fd9456a`, local only — `[ahead 1]`, **chưa push GitHub**)
- **Lưu ý bảo mật tài liệu:** File báo cáo này chứa kế hoạch xử lý chi tiết cho các lỗ hổng P0/P1 chưa được vá (Mục 19), do đó **không được đưa vào Git commit** và chỉ lưu cục bộ.

---

## 1. Executive Summary

| Hạng mục | Trạng thái | Bằng chứng chính |
|---|---|---|
| Kiểm toán Git working tree & Integrity | **PASS** | `git fsck --no-dangling` exit `0`; phân loại toàn bộ file modified/untracked/ignored |
| Kiểm tra dữ liệu nhạy cảm & `.gitignore` | **PASS** | `0` secret trong tracked/staged files; `*.aes`, `*.aesgcm`, `*.dpapi` & `.env*` / `*.sql` được loại trừ |
| Source Backup Checkpoint | **VERIFIED** | `D:\TheLiems-Backups\source-backups\local-foundation-20261223-205929\` (`3.136/3.136` SHA-256 PASS, `138,10 MB`, `gitFsckPassed = true`) |
| Post-Migration DB Backup (`79` bảng) | **VERIFIED** | `D:\TheLiems-Backups\local-database-backups\post-migration-foundation-20261223-210027\` (`13` file, `12/12` SHA-256 PASS, `AES-256-GCM` + `DPAPI-CurrentUser`, 0 plaintext full dump trên đĩa) |
| Isolated Restore Verification (`3308`) | **PASS** | Phục hồi vào instance mới `127.0.0.1:3308 / personal_site_postmig_verify` (không chạm QA `3307`), **`0` diff** trên `79` bảng / `565` cột / `108` FK / `67` CHECK / `222` indexes / `11` `schema_migrations` / `6` markers / `79` row counts; đã tắt sạch `mysqld:3308` |
| Kiểm tra an toàn Migration Runners | **PASS** | `apply-local-main-migrations.cjs` chạy mặc định `mode=check` (`5/5 ALREADY_APPLIED`, `0` ghi); `9/9` runner safeguard unit tests PASS |
| TypeScript (`tsc --noEmit --incremental false`) | **PASS** | Exit code `0` (`0` lỗi) |
| Unit & Migration Tests (`29` file) | **PASS** | `168 / 168 PASS` (`0` fail, `0` regression mới) |
| Local Git Checkpoint Commit | **PASS** | `fd9456a1fc5364180987d13587bc2567f86a16c9` (`12` file allowlist, `0` secret, `0` chi tiết exploit chưa vá, **chưa push**) |
| Database chính `personal_site` không đổi | **VERIFIED** | `mainDbUnchangedInPhase2D = true`, `diffs = []` (`79` bảng, `565` cột, `108` FK, `67` CHECK) |
| Kế hoạch Phase 3 (Security Remediation) | **READY** | Đầy đủ P0 / P1 / P2 với root cause đã xác minh trong source, kế hoạch tái hiện an toàn, hướng sửa và test hồi quy |

---

## 2. Git Working Tree Audit

Kiểm tra trước khi tạo checkpoint:
- **Branch hiện tại:** `demo-v0.1` tracking `origin/demo-v0.1` (`https://github.com/nguyenhuynhhuuduc/Rivanda.git`)
- **HEAD trước Phase 2D:** `ecc29223c2c6b78e3bd1fadeda18f48490e80658` (*"fix: align Stranger Chat policy in AI knowledge"*); nhánh `main` ở `f6daa8b` (không chạm).
- **Git integrity:** `git fsck --no-dangling` hoàn tất sạch (`0` lỗi đối tượng).
- **Phân loại toàn bộ thay đổi và tập tin trong working tree (trước commit):**

| Nhóm | File / Đường dẫn | Trạng thái Git | Nguồn gốc | Đưa vào Checkpoint? |
|---|---|---|---|---|
| **A. Source code / Config hợp lệ** | `.gitignore` | Modified | Phase 2 (bổ sung `*.aes`, `*.aesgcm`, `*.dpapi`) | **CÓ** |
| **B. Core Documentation (đã vệ sinh)** | `AGENTS.md`, `PROJECT_CONTEXT.md`, `PROJECT_STATUS.md`, `PROJECT_SOURCE_MAP.md`, `LOCAL_FIRST_WORKFLOW.md` | Modified / Untracked | Phase 1–2D (đồng bộ 79 bảng, portable hosting, 0 exploit detail) | **CÓ** |
| **B2. Internal Audit / Phase Reports** | `PROJECT_HANDOVER_AUDIT.md`, `CODEX_GITHUB_RAILWAY_AUDIT.md`, `LOCAL_UNIFICATION_REPORT.md`, `LOCAL_WORKSPACE_READY_REPORT.md`, `LOCAL_DATABASE_READINESS_REPORT.md`, `LOCAL_DATABASE_MIGRATION_QA_REPORT.md`, `LOCAL_DATABASE_MIGRATION_FINAL_REPORT.md`, `LOCAL_FOUNDATION_CHECKPOINT_REPORT.md` | Untracked | Phase 1–2D (chứa chi tiết lỗ hổng chưa vá / repro plan / ID nội bộ Railway) | **KHÔNG** (lưu cục bộ & trong backup) |
| **C. Migration Runners** | `scripts/migrate-auth-013.cjs`, `scripts/validate-local-migrations-qa.cjs`, `scripts/apply-local-main-migrations.cjs` | Modified / Untracked | Phase 2B–2C | **CÓ** |
| **D. Unit Tests** | `tests/auth-session-security.test.cjs`, `tests/local-migration-qa-runner.test.cjs`, `tests/local-main-migration-runner.test.cjs` | Modified / Untracked | Phase 2B–2C | **CÓ** |
| **E. Backup Tools** | Các script vận hành Phase 1–2D nằm ngoài repo (trong `scratch/`) | Không nằm trong repo | Phase 1–2D | N/A |
| **F. Temporary Scripts** | `scripts/apply-auth-qa-fixture.cjs` | Untracked | Legacy QA 05/12/2026 | **KHÔNG** |
| **G. Generated Files** | `.next/`, `.next-qa/`, `.next-full-qa/`, `.next-full-qa-clone-3348/`, `next-env.d.ts`, `tsconfig.tsbuildinfo`, `node_modules/` | Ignored (`!!`) | Next.js / TypeScript / npm | **KHÔNG** |
| **H. Sensitive Files** | `.env.local`, `TheLiems-Backupsmessenger-v05-railway-20261206T112000database.sql`, `TheLiems-Backupsmessenger-v05-railway-20261206T114000database.sql`, `backup/community-topics-before-20261205.sql`, `uploads/` | Ignored (`!!`) | Runtime local / dump cũ | **KHÔNG** |
| **I. Unrelated Changes** | `picture-title/logo-web1.png` (D), `picture-title/logo.jpg` (D), `picture-title/amthanhtinnhan.mp3` (`??`) | Deleted / Untracked | Thay đổi có sẵn trước Phase 1 của chủ dự án | **KHÔNG** (bảo toàn nguyên trạng) |
| **J. Unknown Files** | Không phát hiện | — | — | — |

---

## 3. Sensitive File Audit

- **Kiểm tra `.gitignore`:** Bao phủ đầy đủ `.env*`, `*.sql` (trừ allowlist `sql/001..004` & `sql/planned/000..016`), `backup/`, `uploads/`, `*.aes`, `*.aesgcm`, `*.dpapi`, `*.key`, `*.pem`, `*.log`, `.next*`.
- **Quét secret trong toàn bộ `12` file staged (`git diff --cached`):** `0` khóa API (`AIza`, `sk-`, `ghp_`), `0` private key, `0` mật khẩu/connection string thật, `0` chi tiết khai thác lỗ hổng chưa được vá (`STAGED_SENSITIVE_OR_EXPLOIT_HITS = 0`).
- **Tài liệu chứa chi tiết lỗ hổng chưa vá:** Đã loại trừ hoàn toàn khỏi Git commit (giữ an toàn trên đĩa local và trong source backup `local-foundation-20261223-205929`); `PROJECT_STATUS.md` được biên tập về mức tóm tắt an toàn (chỉ nêu mức ưu tiên & phạm vi khu vực, không lộ payload/đường dẫn khai thác).
- Không sửa Git history và không rotate credentials trong Phase 2D.

---

## 4. Temporary File Classification

1. **`TheLiems-Backupsmessenger-v05-railway-20261206T112000database.sql`** (ignored):
   - **Kích thước / SHA-256:** `0 bytes` (`e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`), `0` bảng, tạo ngày `06/12/2026 11:11:17`.
   - **Nguồn gốc / Mục đích:** File rỗng phát sinh do gõ thiếu dấu `\` trong đường dẫn đích khi dump Railway ngày `06/12/2026`. Không được mã nguồn sử dụng.
2. **`TheLiems-Backupsmessenger-v05-railway-20261206T114000database.sql`** (ignored):
   - **Kích thước / SHA-256:** `122,309 bytes` (`24d45c6b4851c6e1eee1503388c5d4759942981dcf5e53c9a38af9a499752aae`), `52` bảng `CREATE TABLE`, tạo ngày `06/12/2026 11:49:21`.
   - **Nguồn gốc / Nhạy cảm:** Bản dump Railway v0.5 dạng **plaintext SQL** bị dừng giữa chừng (chỉ có 52/81 bảng; bản đầy đủ 81 bảng đã được lưu mã hóa tại `D:\TheLiems-Backups\messenger-v05-railway-container-20261206\` lúc `12:55:21`). Có chứa dữ liệu DB plaintext — **tuyệt đối không đưa vào Git**.
3. **`backup/community-topics-before-20261205.sql`** (ignored):
   - **Kích thước:** `737 bytes` (`05/12/2026`), snapshot nhỏ bảng `community_topics`. Không được mã nguồn sử dụng.
4. **`scripts/apply-auth-qa-fixture.cjs`** (untracked):
   - **Mục đích / Nguồn gốc:** Script QA một lần ngày `05/12/2026`, hardcode `127.0.0.1:3348 / full_qa_theliems_restore_20261205`, `user: 'root'` (không mật khẩu), áp dụng thẳng `012` và `013` mà không qua guard `AUTH_QA_ONLY` hay backup receipt.
   - **Phụ thuộc / An toàn:** `0` tham chiếu trong `src/`, `scripts/`, `tests/`, `package.json`; không chứa credentials thật; không thể chạy vào cổng `3306 / personal_site` do check `identity.port !== 3348`. Đã lỗi thời vì đã có `scripts/validate-local-migrations-qa.cjs`. Không chạy và không xóa khi chưa duyệt.
5. **`picture-title/`**:
   - **Đang được `src/` import trực tiếp (KHÔNG ĐƯỢC XÓA):** `logo-web.png` (`layout.tsx`, `SiteLogo.tsx`), `loading.gif` (`PageLoader.tsx`), `auth-editorial.jpg` (`auth-brand.config.ts`).
   - **Đã bị xóa sẵn trong working tree (0 tham chiếu trong `src/`):** `picture-title/logo-web1.png`, `picture-title/logo.jpg`.
   - **Untracked (`picture-title/amthanhtinnhan.mp3`):** Khớp 100% SHA-256 (`b1559967dedb7994a82371f10cec9f7f3992e6b147b4cd88d62112bcdc3f9ba3`) với `public/audio/amthanhtinnhan.mp3` (file mà `MessageNavIcon.tsx:70` đang phát qua `/audio/amthanhtinnhan.mp3`).

---

## 5. Cleanup Recommendations

Chưa thực hiện bất kỳ thao tác xóa hoặc di chuyển nào trong Phase 2D. Đề xuất danh sách dọn dẹp riêng (chờ chủ dự án phê duyệt):

1. **Mã hóa & lưu trữ 2 file SQL plaintext ở gốc repo:** Mã hóa `TheLiems-Backupsmessenger-v05-railway-20261206T114000database.sql` (và `backup/community-topics-before-20261205.sql`) bằng `AES-256-GCM` + `DPAPI-CurrentUser` vào `D:\TheLiems-Backups\legacy-plaintext-archived\`, xác minh SHA-256, sau đó mới xóa bản plaintext và file rỗng `0 bytes` tại `D:\personal-site`.
2. **Dọn `scripts/apply-auth-qa-fixture.cjs`:** Đề xuất xóa (hoặc chuyển vào kho lưu trữ) vì đã được thay thế hoàn toàn bởi `scripts/validate-local-migrations-qa.cjs` có safeguard đầy đủ.
3. **Quyết định với 3 thay đổi trong `picture-title/`:** Nếu chủ dự án xác nhận không còn dùng `logo-web1.png`, `logo.jpg` và bản sao thừa `picture-title/amthanhtinnhan.mp3` (vì đã có bản chính tại `public/audio/amthanhtinnhan.mp3`), có thể commit riêng việc xóa 2 ảnh cũ và xóa bản âm thanh trùng sau khi phê duyệt.
4. **Quyết định với thư mục QA verify tạm `mysql-3308-postmig-verify-20261223`:** Hiện đã tắt sạch; có thể giữ nguyên hoặc xóa sau khi xác nhận vì đã có `mysql-3307-20261223` và bản backup `post-migration-foundation-20261223-210027` đã kiểm chứng.

---

## 6. Source Backup Verification

- **Đường dẫn:** `D:\TheLiems-Backups\source-backups\local-foundation-20261223-205929\`
- **Trạng thái:** **`VERIFIED`**
- **Chi tiết kiểm chứng:**
  - Số file sao chép & xác minh SHA-256: **`3,136 / 3,136`** (`138.10 MB`), kèm `BACKUP-MANIFEST.json` và `CHECKSUMS.sha256` (`SHA-256: c0c1bfaeecb9724e606705878eda4f72a32b6dfdc6d65429f6c8bbfbda980147`).
  - **Git integrity của bản backup:** `git branch = demo-v0.1`, `HEAD = ecc29223c2c6b78e3bd1fadeda18f48490e80658`, `gitFsckPassed = true`.
  - **Đã bảo toàn:** `.git/`, toàn bộ source tracked, uncommitted changes, untracked docs (gồm bản đầy đủ các audit reports), migration runners, tests, `.env.example`.
  - **Đã loại trừ sạch (`secretsExcluded = true`):** `.env.local`, `node_modules/`, `.next/`, `.next-qa/`, `.next-full-qa/`, `.next-full-qa-clone-3348/`, `uploads/`, `backup/`, 2 file `TheLiems-Backupsmessenger-*.sql`, `next-env.d.ts`, `tsconfig.tsbuildinfo`.
  - Không ghi đè bản backup cũ `pre-unification-20261223-193600`.

---

## 7. Post-Migration Database Backup

- **Đường dẫn:** `D:\TheLiems-Backups\local-database-backups\post-migration-foundation-20261223-210027\`
- **Trạng thái:** **`VERIFIED`** (chỉ đánh dấu sau khi restore test trên cổng `3308` đạt `0` diff)
- **Nguồn sao lưu:** `127.0.0.1:3306 / personal_site` (MySQL `8.0.46`) — xác minh đủ **`79` tables, `565` columns, `108` distinct FKs, `67` CHECK constraints, `222` distinct indexes, `11` `schema_migrations`, `6` singleton markers** trước khi dump.
- **Thành phần (`13` file):**
  - `personal_site.full.sql.gz.aes` (`59,134` bytes, từ `298,505` bytes raw SQL, `0` lệnh `USE`/`CREATE DATABASE`, `79` lệnh `CREATE TABLE`)
  - `personal_site.full.sql.gz.key.dpapi` (khóa AES-256 bảo vệ bằng Windows `DPAPI-CurrentUser`)
  - `personal_site.full.sql.gz.meta.json` (`AES-256-GCM`, IV, auth tag, SHA-256 plaintext/ciphertext)
  - `personal_site.schema.sql` (schema-only dump, `79` bảng)
  - `inventory-tables.json`, `inventory-row-counts.json`, `inventory-columns.json`, `inventory-foreign-keys.json`, `inventory-indexes.json`, `inventory-migrations.json`
  - `BACKUP-MANIFEST.json` (`verified: true`), `RESTORE_INSTRUCTIONS.md`, `CHECKSUMS.sha256` (`12/12` SHA-256).
- **An toàn:** Không ghi plaintext full dump xuống đĩa; không ghi đè backup cũ `pre-migration-20261223-201308`.

---

## 8. Isolated Restore Verification

- **Môi trường khôi phục mới hoàn toàn (không chạm `mysql-3307-20261223` và không chạm `personal_site:3306`):**
  - Instance: `127.0.0.1:3308`, datadir: `D:\TheLiems-Backups\local-database-qa\mysql-3308-postmig-verify-20261223\datadir\`
  - Database: `personal_site_postmig_verify`, tài khoản riêng: `'qa_postmig_user'@'127.0.0.1'`
- **Kết quả khôi phục (`3,763 ms`):**
  - Giải mã `personal_site.full.sql.gz.aes` + kiểm tra SHA-256 + stream vào `mysql.exe` -> exit code `0`.
  - Đối chiếu 100% với snapshot `personal_site`: **`diffCount = 0`** (`tables=79`, `innodbTables=79`, `columns=565`, `distinctIndexes=222`/`360`, `distinctFks=108`/`112`, `checks=67`, `schemaMigrations=11`, `markers=6`, `exactCounts` của toàn bộ `79/79` bảng khớp 100%).
- **Trạng thái hiện tại:** Đã tắt sạch `mysqld:3308` bằng `mysqladmin.exe shutdown` (`Normal shutdown`, `Shutdown complete`); QA gốc `mysql-3307-20261223` vẫn nguyên trạng (đã tắt).

---

## 9. Migration Runner Safety

Rà soát 3 runner và kiểm chứng ở chế độ check-only + unit tests (không chạy `--apply`):

| File | Kiểm chứng đã thực hiện | Kết quả |
|---|---|---|
| [`scripts/migrate-auth-013.cjs`](file:///d:/personal-site/scripts/migrate-auth-013.cjs) | `tests/auth-session-security.test.cjs` (`3/3 PASS`) | **PASS** — giữ nguyên guard `AUTH_QA_ONLY`, chặn cổng `3306`, bản vá `postflight()` xác minh chính xác `012`+`013` và marker `(1,13,1)` |
| [`scripts/validate-local-migrations-qa.cjs`](file:///d:/personal-site/scripts/validate-local-migrations-qa.cjs) | `tests/local-migration-qa-runner.test.cjs` (`3/3 PASS`) | **PASS** — chặn cứng `3306`, chặn `personal_site`, chặn `C:\ProgramData\MySQL\`, không nạp `.env.local` |
| [`scripts/apply-local-main-migrations.cjs`](file:///d:/personal-site/scripts/apply-local-main-migrations.cjs) | `tests/local-main-migration-runner.test.cjs` (`3/3 PASS`) + chạy thực tế không truyền cờ (mặc định `--check`) đối chiếu `personal_site` | **PASS** — default mode là `check`, chặn Railway/production/remote/`--include-008`, xác minh `BACKUP-MANIFEST.json` + `CHECKSUMS.sha256` + SHA-256 `5` file SQL, trả về `5/5 ALREADY_APPLIED`, `0` ghi, `0` secret trong log |

---

## 10. TypeScript Results

- **Lệnh:** `node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false`
- **Kết quả:** **`PASS`** (Exit code `0`, `0` lỗi).

---

## 11. Unit Test Results

- **Nhóm `29` file test đã chạy thực tế trong Phase 2D:** **`168 / 168 PASS`** (`0 FAIL`, `12.06s`, `0` regression mới).
- **Phân loại an toàn toàn bộ `58` file trong `tests/` (không chạy test ghi DB / mạng thật):**
  - **`29` file đã chạy & PASS (`168/168`):** Các bộ migration/runner safety (`local-main-migration-runner`, `local-migration-qa-runner`, `auth-session-security`, `auth-persistence`, `ai-migration`, `cyber-ip-migration`, `discovery-007-runner`, `discovery-007-recovery`), auth/security (`auth-stage1`, `staging-security`, `db-runtime-guard`, `runtime-isolation`, `account-guest-redirect`, `member-delete`, `upgrade`), AI (`ai-assistant`, `ai-v06-knowledge`), Blog/Editor/Founder (`blog-foundation`, `rich-text-editor`, `founder-profile`), Discovery/Community/Stranger/Cyber (`community-v03`, `stranger-moderation`, `cyber-terminal`, `discovery-community`, `discovery-follow`, `discovery-interactions`, `discovery-lifecycle`, `discovery-notifications`, `discovery-ui`).
  - **`14` file Live-DB / QA / Playwright (`BLOCKED / NOT_TESTED` để giữ an toàn DB chính):** `auth-persistence.distributed.mysql.test.cjs`, `auth-persistence.logic.mysql.test.cjs`, `auth-persistence.mysql.test.cjs`, `auth-session-registry.distributed.mysql.test.cjs`, `auth-session-registry.mysql.test.cjs`, `blog-foundation.mysql.test.cjs`, `oauth.mysql.test.cjs`, `discovery-007-recovery-qa.test.cjs`, `discovery-007-runner-qa.test.cjs`, `discovery-community-qa.test.cjs`, `discovery-notifications-qa.test.cjs`, `discovery-profile-qa.test.cjs`, `e2e-messenger-v05.playwright.cjs`, cùng các launcher test (`ai-qa-launcher`, `auth-qa-launcher`).
  - **`6` file Simulator/Utility (`NOT_TESTED` trong Phase 2D — đã PASS ở Phase 1, không đụng code liên quan):** `cloud-loader.test.cjs`, `kali-desktop.test.cjs`, `simulator-commands.test.cjs`, `simulator-session.test.cjs`, `simulator-sudo.test.cjs` (+ helper folder `tests/helpers/`).
  - **`9` file có lỗi drift lịch sử đã ghi nhận từ Phase 1 (xem Mục 12).**

---

## 12. Known Test Failures

Không có lỗi mới nào phát sinh từ Phase 1–2D. Toàn bộ `12–13` ca test lỗi cũ đã biết từ Phase 1 (chưa sửa theo đúng phạm vi Phase 2D, lên lịch vào Phase 3 P2):

1. `tests/home-background.test.cjs`, `tests/journeystory-showcase.test.cjs`, `tests/travel-slider.test.cjs` (`7` ca FAIL cũ): `TravelShowcase` thiếu prop `locale` trong harness mock cũ sau đợt song ngữ hóa ngày `04/12/2026`.
2. `tests/content-restructure.test.cjs`, `tests/cyber-practice.test.cjs`, `tests/content-structure-next.test.cjs` (`3` ca FAIL cũ): VM mock cũ chưa stub `@/lib/i18n-server`.
3. `tests/cyber-ip.test.cjs` (`1` ca FAIL cũ): VM sandbox cũ thiếu global `process`.
4. `tests/oauth.test.cjs` (`1` ca FAIL cũ): `SocialButtons` chuyển sang async SSR component.
5. `tests/discovery-profile.test.cjs` (`1` ca lỗi môi trường sandbox `EPERM` trên `mkdtemp`).

---

## 13. Documentation Updates

Đã kiểm tra tính nhất quán giữa cả 5 tài liệu quản trị lõi và cập nhật đồng bộ:

- [`AGENTS.md`](file:///d:/personal-site/AGENTS.md): Quy tắc Local-First và mô hình 2 thư mục chính thức.
- [`LOCAL_FIRST_WORKFLOW.md`](file:///d:/personal-site/LOCAL_FIRST_WORKFLOW.md): Cập nhật định hướng hoàn thiện local trước rồi chuyển sang hosting miễn phí portable (chưa chọn nhà cung cấp).
- [`PROJECT_SOURCE_MAP.md`](file:///d:/personal-site/PROJECT_SOURCE_MAP.md): Cập nhật trạng thái DB local `79` bảng (`012–016` đã áp dụng, `008` `DEFERRED`), bổ sung `validate-local-migrations-qa.cjs` & `apply-local-main-migrations.cjs`, cập nhật định hướng hosting portable.
- [`PROJECT_STATUS.md`](file:///d:/personal-site/PROJECT_STATUS.md): Cập nhật trạng thái `79` bảng, kết quả test, backup/QA, định hướng hosting portable, và **vệ sinh Mục 2** (chỉ giữ danh mục mức ưu tiên P0/P1/P2, không lộ chi tiết khai thác lỗ hổng chưa vá trong Git commit).
- [`PROJECT_CONTEXT.md`](file:///d:/personal-site/PROJECT_CONTEXT.md): Bảo toàn lịch sử mục `1–20`, bổ sung mục `21` ghi nhận Phase 2A–2C & định hướng hosting portable.
- Không cài đặt Global Skills hay Workspace Skills trong Phase 2D.

---

## 14. Staged File Allowlist

Chỉ stage tường minh đúng **`12` tập tin** bằng `git add -- <paths>` (không dùng `git add -A` hay `git add .`):

1. `.gitignore`
2. `AGENTS.md`
3. `LOCAL_FIRST_WORKFLOW.md`
4. `PROJECT_CONTEXT.md`
5. `PROJECT_SOURCE_MAP.md`
6. `PROJECT_STATUS.md`
7. `scripts/migrate-auth-013.cjs`
8. `scripts/validate-local-migrations-qa.cjs`
9. `scripts/apply-local-main-migrations.cjs`
10. `tests/auth-session-security.test.cjs`
11. `tests/local-migration-qa-runner.test.cjs`
12. `tests/local-main-migration-runner.test.cjs`

Kiểm tra `git diff --cached --check`: sạch (`0` lỗi); `STAGED_SENSITIVE_OR_EXPLOIT_HITS = 0`.

---

## 15. Excluded Files

Giữ nguyên ngoài Git commit (không xóa, không stage):

- **Báo cáo nội bộ chứa chi tiết lỗ hổng chưa vá / repro plan / ID nội bộ Railway (`8` file):**
  `PROJECT_HANDOVER_AUDIT.md`, `CODEX_GITHUB_RAILWAY_AUDIT.md`, `LOCAL_UNIFICATION_REPORT.md`, `LOCAL_WORKSPACE_READY_REPORT.md`, `LOCAL_DATABASE_READINESS_REPORT.md`, `LOCAL_DATABASE_MIGRATION_QA_REPORT.md`, `LOCAL_DATABASE_MIGRATION_FINAL_REPORT.md`, `LOCAL_FOUNDATION_CHECKPOINT_REPORT.md`.
- **Script QA tạm cũ (`1` file):** `scripts/apply-auth-qa-fixture.cjs`.
- **Thay đổi ngoài phạm vi có trước Phase 1 (`3` file):** `picture-title/logo-web1.png` (D), `picture-title/logo.jpg` (D), `picture-title/amthanhtinnhan.mp3` (`??`).
- **Tập tin nhạy cảm / sinh tự động đã bị `.gitignore` bỏ qua:** `.env.local`, `TheLiems-Backupsmessenger-v05-railway-20261206T112000database.sql`, `TheLiems-Backupsmessenger-v05-railway-20261206T114000database.sql`, `backup/`, `uploads/`, `.next*`, `node_modules/`, `next-env.d.ts`, `tsconfig.tsbuildinfo`.

---

## 16. Local Commit SHA

- **Branch:** `demo-v0.1` (`[ahead 1]` so với `origin/demo-v0.1`)
- **Commit SHA đầy đủ:** `fd9456a1fc5364180987d13587bc2567f86a16c9`
- **Short SHA:** `fd9456a`
- **Commit Message:** `chore: establish local-first foundation and verified database migrations`
- **Thống kê:** `12 files changed, 1699 insertions(+), 3 deletions(-)`
- **Trạng thái remote:** **CHƯA `git push`**, không merge vào `main`, không tạo release.

---

## 17. Git Status Before and After

### Trước commit (đầu Phase 2D):
```text
## demo-v0.1...origin/demo-v0.1
 M .gitignore
 M AGENTS.md
 M PROJECT_CONTEXT.md
 D picture-title/logo-web1.png
 D picture-title/logo.jpg
 M scripts/migrate-auth-013.cjs
 M tests/auth-session-security.test.cjs
?? CODEX_GITHUB_RAILWAY_AUDIT.md
?? LOCAL_DATABASE_MIGRATION_FINAL_REPORT.md
?? LOCAL_DATABASE_MIGRATION_QA_REPORT.md
?? LOCAL_DATABASE_READINESS_REPORT.md
?? LOCAL_FIRST_WORKFLOW.md
?? LOCAL_UNIFICATION_REPORT.md
?? LOCAL_WORKSPACE_READY_REPORT.md
?? PROJECT_HANDOVER_AUDIT.md
?? PROJECT_SOURCE_MAP.md
?? PROJECT_STATUS.md
?? picture-title/amthanhtinnhan.mp3
?? scripts/apply-auth-qa-fixture.cjs
?? scripts/apply-local-main-migrations.cjs
?? scripts/validate-local-migrations-qa.cjs
?? tests/local-main-migration-runner.test.cjs
?? tests/local-migration-qa-runner.test.cjs
```

### Sau commit `fd9456a` (và sau khi tạo file báo cáo này):
```text
## demo-v0.1...origin/demo-v0.1 [ahead 1]
 D picture-title/logo-web1.png
 D picture-title/logo.jpg
?? CODEX_GITHUB_RAILWAY_AUDIT.md
?? LOCAL_DATABASE_MIGRATION_FINAL_REPORT.md
?? LOCAL_DATABASE_MIGRATION_QA_REPORT.md
?? LOCAL_DATABASE_READINESS_REPORT.md
?? LOCAL_FOUNDATION_CHECKPOINT_REPORT.md
?? LOCAL_UNIFICATION_REPORT.md
?? LOCAL_WORKSPACE_READY_REPORT.md
?? PROJECT_HANDOVER_AUDIT.md
?? picture-title/amthanhtinnhan.mp3
?? scripts/apply-auth-qa-fixture.cjs
```

---

## 18. Database Unchanged Verification

Đối chiếu `main-post-mig.json` (cuối Phase 2C) với `main-post-2d-final.json` (cuối Phase 2D) trên `127.0.0.1:3306 / personal_site`:

- **`mainDbUnchangedInPhase2D`:** **`true`**
- **`diffs`:** **`[]` (`0` thay đổi)**
- Giữ nguyên tuyệt đối: `79` tables (`79/79` InnoDB), `565` columns, `222` distinct indexes (`360` rows), `108` distinct FKs (`112` rows), `67` CHECK constraints, `11` `schema_migrations`, `6` singleton markers, `008` deferred, và cả `3` drift (`home_settings` `utf8mb4_0900_ai_ci`, `cyber_virtual_ips=2` / `next_slot=4`, thiếu lịch sử `006/009/010/011`).

---

## 19. Security Remediation Plan (Phase 3 Blueprint)

> Kế hoạch kỹ thuật chuẩn bị cho Phase 3 — **chưa sửa code và chưa thực hiện khai thác phá hoại trong Phase 2D**.

### Nhóm P0 (Ưu tiên khẩn cấp nhất)

#### P0-1: Stranger Chat Moderation Bypass
- **Severity:** `CRITICAL`
- **Affected files:** `src/app/api/discovery/anonymous/route.ts` (dòng 172–181)
- **Affected APIs:** `POST /api/discovery/anonymous` (`action: "send"`)
- **Verified Root Cause:** Dòng 173 viết `if ((moderation.action === "block" || moderation.action === "escalate") && body.confirmModeration !== true)`. Khi client gửi kèm `confirmModeration: true`, điều kiện bị bỏ qua và hệ thống chèn thẳng tin nhắn bị `block`/`escalate` vào `stranger_chat_messages`.
- **Safe Reproduction Plan:** Viết unit/integration test trên QA DB cô lập (hoặc mock pool) gọi handler `POST` với câu vi phạm mức `block`/`escalate` kèm `confirmModeration: true` và kiểm tra HTTP response phải là `422` và `INSERT INTO stranger_chat_messages` không bao giờ chạy.
- **Proposed Fix:** Bỏ điều kiện `&& body.confirmModeration !== true` khỏi nhánh `block`/`escalate` — luôn chặn tuyệt đối và trả `422` (`requiresConfirmation: false`) bất kể `confirmModeration`; chỉ cho phép `confirmModeration === true` vượt qua mức `warn`.
- **Required Regression Tests:** Test `block` + `confirmModeration: true` bị từ chối `422` & không chèn message; test `escalate` + `confirmModeration: true` bị từ chối `422`; test `warn` + `confirmModeration: false` trả `422` (`requiresConfirmation: true`) và `warn` + `confirmModeration: true` cho phép gửi + ghi violation.
- **Dependencies:** Bảng `stranger_chat_violations`, `stranger_chat_messages` (đã có sau mig `014`).
- **Estimated Complexity:** `Low` (15–30 phút).

#### P0-2: Stranger Chat Report API Trả HTTP 400 Trong Phiên Đang Chạy
- **Severity:** `HIGH`
- **Affected files:** `src/app/api/discovery/anonymous/route.ts` (dòng 127–146, 191)
- **Affected APIs:** `POST /api/discovery/anonymous` (`action: "report"`)
- **Verified Root Cause:** Dòng 127 đặt điều kiện `if (action === "report" && (!session || session.id !== sessionId))`. Khi người dùng báo cáo trong lúc phiên đang hoạt động (`session && session.id === sessionId`), nhánh dòng 127 bị bỏ qua, rơi xuống cuối hàm (dòng 191) và trả `400 "Thao tác không hợp lệ."`.
- **Safe Reproduction Plan:** Unit/QA test gọi `POST /api/discovery/anonymous` với `action: "report"` cho cả 2 trường hợp: (a) phiên đang `matched` (active), (b) phiên vừa kết thúc trong vòng 15 phút.
- **Proposed Fix:** Sửa dòng 127 thành `if (action === "report")` (bỏ điều kiện phủ định phiên hiện tại), vẫn giữ kiểm tra `sessionId` hợp lệ, tư cách thành viên tham gia phiên (`left_at IS NULL OR s.ended_at > NOW() - 15m`), và quyền sở hữu `messageId` thuộc đúng `sessionId` + rate-limit chống spam report.
- **Required Regression Tests:** Report thành công trong phiên active (`200`), report thành công trong cửa sổ 15 phút sau khi kết thúc (`200`), người ngoài phiên bị từ chối `403`, `messageId` phiên khác bị từ chối `403`.
- **Dependencies:** Mig `014` (`stranger_chat_reports`, `stranger_chat_report_evidence`).
- **Estimated Complexity:** `Low` (20–30 phút).

---

### Nhóm P1 (Ưu tiên cao)

#### P1-1: TheLiems AI Quota Enforcement & Usage Double-Count
- **Severity:** `HIGH`
- **Affected files:** `src/lib/ai/rate-limit.ts` (dòng 80–121), `src/lib/ai/config.ts` (dòng 85–90)
- **Affected APIs:** `POST /api/ai/chat`, `/admin/ai`
- **Verified Root Cause:**
  1. `upsertAttempt()` dùng `ON DUPLICATE KEY UPDATE request_count = IF(request_count < ?, request_count + 1, request_count)` kẹp chặt `request_count <= attemptLimit`, nên biểu thức `subjectAttempts > subjectLimit * ATTEMPT_MULTIPLIER` (dòng 114–115) **không bao giờ `true`**; đồng thời không kiểm tra `success_count >= subjectLimit` hoặc `systemSuccesses >= systemLimit`.
  2. `aiUsageStats()` (`src/lib/ai/config.ts:87`) tính `SUM(request_count)` và `SUM(success_count)` trên toàn bộ bảng `ai_usage_buckets` (gồm cả dòng theo từng user lẫn dòng tổng `__system__`), làm tổng hiển thị bị **nhân đôi**.
- **Safe Reproduction Plan:** Unit/QA MySQL test với `dailyGuestLimit = 2`, `dailySystemLimit = 3`, gọi `reserveAiRequest()` + `recordAiSuccess()` lặp lại (mock provider, 0 gọi API trả phí) để xác nhận request thứ 3 bị từ chối `{ ok: false, reason: "personal" }` và `aiUsageStats()` trả đúng tổng thực tế.
- **Proposed Fix:** Trong transaction của `reserveAiRequest()`, khóa `FOR UPDATE` đọc `request_count` & `success_count` trước khi tăng; từ chối nếu `success_count >= limit` hoặc `request_count >= limit * ATTEMPT_MULTIPLIER`; chỉ tăng `request_count` khi được phép. Trong `aiUsageStats()`, lọc `WHERE bucket_date = UTC_DATE() AND subject_kind = 'system'` (hoặc `subject_kind <> 'system'` nhất quán).
- **Required Regression Tests:** Kiểm tra chạm trần `personal`, chạm trần `system`, chạm trần `attemptLimit`, concurrent race condition (2 request song song), và độ chính xác của `aiUsageStats()`.
- **Dependencies:** Mig `015` (`ai_usage_buckets`).
- **Estimated Complexity:** `Medium` (1–1.5 giờ).

#### P1-2: Message Requests Block Bypass & `allowMessages="followers"`
- **Severity:** `HIGH`
- **Affected files:** `src/lib/chat/store.ts` (dòng 771–809), `src/lib/community-privacy.ts`
- **Affected APIs:** `POST /api/messages/requests`, `PATCH/POST /api/messages/requests` (accept/decline/block), `POST /api/messages/conversations`
- **Verified Root Cause:**
  1. `respondMessageRequest(..., "block")` (dòng 796) chỉ cập nhật `message_requests.status = 'blocked'` mà không ghi vào `community_blocks`.
  2. `sendMessageRequest()` (dòng 780) dùng `ON DUPLICATE KEY UPDATE status = IF(status IN ('declined','blocked'), 'pending', status)`, cho phép người bị chặn tự reset trạng thái `'blocked'` quay lại `'pending'`.
  3. Cài đặt `allowMessages === "followers"` bị chặn bởi kiểm tra `isMutualFollow` cứng ở luồng nhắn tin trực tiếp.
- **Safe Reproduction Plan:** QA DB test: user B `block` message request từ user A -> user A gọi lại `sendMessageRequest(A, B)` -> phải bị từ chối `403`, không reset về `'pending'`, và tồn tại bản ghi `community_blocks`.
- **Proposed Fix:** Khi `action === "block"`, ghi đồng thời bản ghi vào `community_blocks` trong cùng transaction (hoặc dùng `setBlock` chung connection); trong `sendMessageRequest()`, loại `'blocked'` khỏi nhánh reset về `'pending'` và từ chối ngay `403` nếu tồn tại trạng thái `'blocked'`; căn chỉnh kiểm tra `allowMessages` hỗ trợ đúng `"mutual"`, `"followers"`, `"nobody"`.
- **Required Regression Tests:** Test block message request ngăn gửi lại (`403`), đồng bộ `community_blocks`, test cả 3 chế độ `allowMessages`.
- **Dependencies:** Mig `014` (`community_blocks`, `community_privacy_settings`) + Mig `016` (`message_requests`).
- **Estimated Complexity:** `Medium` (1–1.5 giờ).

#### P1-3: User Privacy Navigation & `profileVisibility` Enforcement
- **Severity:** `HIGH`
- **Affected files:** `src/app/(light)/account/layout.tsx`, `src/app/(light)/profile/[id]/page.tsx`, `src/lib/community-privacy.ts`, `src/lib/discovery-community/interactions.ts`
- **Affected APIs / Routes:** `/account/privacy`, `/profile/[id]`, các Server Action tương tác Discovery
- **Verified Root Cause:** `/account/privacy` không có mục điều hướng trong sidebar `/account`; `profileVisibility` (`public`/`members`/`private`) được lưu vào DB nhưng không được kiểm tra ở `/profile/[id]`; một số tương tác trong `interactions.ts` chưa kiểm tra `community_blocks`.
- **Safe Reproduction Plan:** Unit/SSR test truy cập `/profile/[id]` với 3 vai trò (Guest, Member khác, Chính chủ/Admin) cho từng giá trị `profileVisibility`; kiểm tra sidebar Account chứa link `/account/privacy`.
- **Proposed Fix:** Thêm mục `/account/privacy` vào menu Account; kiểm tra `profileVisibility` và `isBlockedBetween()` ở server trong `/profile/[id]` (trả chế độ ẩn/403 hoặc 404 phù hợp cho Guest/Member khác khi `members`/`private`, luôn cho chính chủ & Admin); bổ sung kiểm tra block vào `interactions.ts`.
- **Required Regression Tests:** Ma trận kiểm tra `public`/`members`/`private` x `guest`/`member`/`owner`/`admin`, block giữa 2 user.
- **Dependencies:** Mig `014` (`community_privacy_settings`, `community_blocks`).
- **Estimated Complexity:** `Medium` (1–2 giờ).

#### P1-4: OAuth Session Cookie Hardcode & Security Page CSRF
- **Severity:** `MEDIUM–HIGH`
- **Affected files:** `src/app/api/auth/[provider]/start/route.ts`, `src/app/api/auth/[provider]/callback/route.ts`, `src/app/(light)/account/security/page.tsx` (dòng 29–30, 58, 62)
- **Affected APIs / Routes:** `POST /api/auth/[provider]/start`, `GET /api/auth/[provider]/callback`, `/account/security`
- **Verified Root Cause:**
  1. `security/page.tsx:29-30` ký `googleStartCsrf` với purpose `"password_initialize"` khi `!hasPassword`, nhưng form dòng 58 POST tới `/api/auth/${provider}/start` (kỳ vọng purpose `"link"`).
  2. Form reauth unlink ở `security/page.tsx:62` (`/api/auth/${provider}/start?reauth=1`) thiếu hẳn `<input type="hidden" name="csrf" />`.
  3. Route `start` và `callback` đọc hardcode tên cookie `"session"` thay vì `SESSION_COOKIE` theo runtime (`src/lib/runtime.ts`), làm hỏng phiên trên môi trường QA có namespace cookie riêng.
- **Safe Reproduction Plan:** Unit test render `SecurityPage` với `hasPassword=false` xác minh mọi form POST tới `/api/auth/*/start` đều mang đúng CSRF token khớp `expectedCsrfPurpose`; test route `start`/`callback` trong `APP_ENV=qa` dùng đúng `SESSION_COOKIE`.
- **Proposed Fix:** Luôn dùng `SESSION_COOKIE` từ `src/lib/runtime.ts` (hoặc helper chung từ `src/lib/auth.ts`); tách rõ CSRF token cho `"link"`, `"oauth_unlink"`, `"password_initialize"` và gắn `<input type="hidden" name="csrf" />` cho form dòng 62.
- **Required Regression Tests:** Mở rộng `tests/auth-stage1.test.cjs` và `tests/runtime-isolation.test.cjs` bao phủ đủ link/unlink/reauth CSRF + QA cookie namespace.
- **Dependencies:** Không thay đổi schema DB.
- **Estimated Complexity:** `Medium` (1 giờ).

#### P1-5: Admin Stranger Chat Moderator Auth & Transaction Rollback Leak
- **Severity:** `MEDIUM–HIGH`
- **Affected files:** `src/app/api/admin/stranger-chat/route.ts` (dòng 12–15, 79–92)
- **Affected APIs:** `GET/POST /api/admin/stranger-chat`
- **Verified Root Cause:**
  1. Hàm `admin()` kiểm tra cứng `user?.role === "admin"`, từ chối `moderator` (`403`) dù `permissions.ts` cấp `moderation.review`.
  2. Dòng 81 `if (!rows[0] || rows[0].status !== "open") return Response.json(..., { status: 409 })` trả về ngay bên trong transaction đang mở mà **không gọi `await conn.rollback()`**, làm rò rỉ transaction chưa đóng về connection pool.
- **Safe Reproduction Plan:** Unit test với mock connection xác minh nhánh `409` luôn gọi `rollback()` và `release()`; test phân quyền cho `moderator` vs `member` vs `admin`.
- **Proposed Fix:** Gọi `await conn.rollback()` trước khi `return` ở nhánh `409` (hoặc đảm bảo cờ `committed` để `finally` tự rollback nếu chưa commit); đối chiếu quyền `can(user.role, "moderation.review")` (và giữ thao tác nhạy cảm như sửa rule/penalty cho đúng vai trò được phép theo `permissions.ts`).
- **Required Regression Tests:** Test `409` gọi `rollback()` + `release()`; test quyền `guest` (`403`), `member` (`403`), `moderator`, `admin`.
- **Dependencies:** Không thay đổi schema DB.
- **Estimated Complexity:** `Low` (30–45 phút).

---

### Nhóm P2 (Vận hành, Dữ liệu & Test Drift)

#### P2-1: Quản lý Secret & Mã hóa/Dọn Plaintext SQL Backup
- **Severity:** `MEDIUM`
- **Affected files:** `TheLiems-Backupsmessenger-v05-railway-20261206T112000database.sql`, `TheLiems-Backupsmessenger-v05-railway-20261206T114000database.sql`, `backup/community-topics-before-20261205.sql`
- **Root Cause:** Dump plaintext nằm tại gốc workspace (tuy ignored nhưng tăng rủi ro lộ dữ liệu cục bộ).
- **Proposed Fix:** Sau khi chủ dự án duyệt, mã hóa bằng `AES-256-GCM` + `DPAPI-CurrentUser` vào `D:\TheLiems-Backups\legacy-plaintext-archived\`, xác minh SHA-256, rồi xóa bản plaintext tại `D:\personal-site`.
- **Estimated Complexity:** `Low` (15 phút).

#### P2-2: Đồng bộ `scripts/check-schema.mjs` & Kiểm soát Schema Validation
- **Severity:** `LOW–MEDIUM`
- **Affected files:** `scripts/check-schema.mjs` (mới kiểm 29 bảng của `001–005`), 3 schema/data drift đã ghi nhận (`home_settings` collation, `1` Cyber Virtual IP, lịch sử `schema_migrations` cho `006/009/010/011`).
- **Proposed Fix:** Lập bước bảo trì riêng (nếu chủ dự án duyệt) để mở rộng schema check read-only phù hợp mốc `79` bảng và xử lý tách biệt từng drift mà không chạy lại DDL cũ.
- **Estimated Complexity:** `Medium` (1 giờ).

#### P2-3: Sửa 12 Unit Test Cũ Bị Drift & Xử lý Member Delete Safety
- **Severity:** `LOW–MEDIUM`
- **Affected files:** 8–9 file test drift ở Mục 12 + `src/lib/users.ts:370` (đường dẫn dọn ảnh Discovery `"discovery-v3"` vs `"discovery"`).
- **Proposed Fix:** Cập nhật harness mock cho `locale` / `@/lib/i18n-server` / `process` / async `SocialButtons` mà không làm yếu assertion; rà soát đường dẫn dọn ảnh Discovery trong `users.ts`.
- **Estimated Complexity:** `Medium` (1–2 giờ).

---

## 20. Remaining Risks

1. **Dữ liệu Railway phát sinh `06/12–23/12`:** Railway vẫn `OFFLINE`; dữ liệu mới trên 2 Volume chưa được sao lưu về local và chịu rủi ro theo chính sách retention của Railway.
2. **Lỗ hổng bảo mật P0/P1 chưa vá:** Không nên đưa bản hiện tại ra public internet trước khi hoàn tất Phase 3 (Security Remediation).
3. **Khóa mã hóa DPAPI gắn với tài khoản Windows hiện tại:** Các bản backup local DB (`pre-migration-20261223-201308`, `post-migration-foundation-20261223-210027`) dùng `DPAPI-CurrentUser`; nếu chuyển máy/cài lại Windows cần xuất bản khóa bảo vệ bằng passphrase độc lập (ví dụ trong Password Manager).
4. **Nhánh local `demo-v0.1` đang `[ahead 1]` so với `origin/demo-v0.1`:** Chưa push lên GitHub (lưu ý `sincere-celebration` từng gắn auto-deploy theo `demo-v0.1`).
5. **12 unit test cũ drift & E2E trình duyệt có đăng nhập chưa kiểm thử đầy đủ.**

---

## 21. Required User Approvals

Để tiến sang **Phase 3**, vui lòng xác nhận:

1. **Phê duyệt bắt đầu Phase 3 — Security Remediation (ưu tiên P0 trước: Stranger Chat moderation bypass + Report API 400, sau đó lần lượt P1)?**
2. **Phê duyệt danh sách Cleanup đề xuất ở Mục 5** (mã hóa & chuyển 2 file SQL plaintext sang `D:\TheLiems-Backups`, dọn `scripts/apply-auth-qa-fixture.cjs`, và xử lý 3 thay đổi trong `picture-title/`)?
3. **Xác nhận tiếp tục giữ local commit `fd9456a` ở máy local (chưa `git push` lên GitHub)** cho đến khi hoàn tất Phase 3?
4. **Giữ nguyên thư mục QA `mysql-3307-20261223`** (và xác nhận có cần giữ hay dọn thư mục kiểm chứng restore `mysql-3308-postmig-verify-20261223`)?
