# LOCAL DATABASE MIGRATION FINAL REPORT — PHASE 2C (STEPS 9–10)

- **Ngày thực hiện:** `2026-12-23` (ICT / `2026-12-23T13:33Z – 13:55Z`)
- **Workspace phát triển duy nhất (Source of Truth):** `D:\personal-site` (branch `demo-v0.1`, HEAD `ecc29223c2c6b78e3bd1fadeda18f48490e80658`)
- **Kho sao lưu chính thức:** `D:\TheLiems-Backups`
- **Database mục tiêu đã nâng cấp:** `127.0.0.1:3306 / personal_site` (MySQL `8.0.46` local)
- **Kết quả tổng thể:** **`PASS (5/5 MIGRATIONS APPLIED, 0 ERRORS, 100% QA PARITY, 100% DATA PRESERVED)`**

---

## 1. Executive Summary

Sau khi được chủ dự án phê duyệt chính thức Step 9–10 trong Phase 2C, toàn bộ chuỗi 5 migration đã kiểm chứng trên QA (`012 -> 013 -> 014 -> 015 -> 016`) đã được áp dụng thành công vào database local chính `127.0.0.1:3306 / personal_site` thông qua runner chuyên dụng [`scripts/apply-local-main-migrations.cjs`](file:///d:/personal-site/scripts/apply-local-main-migrations.cjs).

| Thành phần | BEFORE MIGRATION | QA EXPECTED | MAIN DATABASE ACTUAL | VERIFICATION STATUS |
|---|---:|---:|---:|---|
| **Tables** (100% InnoDB) | 55 (55) | 79 (79) | **79 (79)** | **PASS** (`+24` bảng mới) |
| **Columns** | 378 | 565 | **565** | **PASS** (`+187` cột mới) |
| **Foreign keys** (distinct / rows) | 72 / 76 | 108 / 112 | **108 / 112** | **PASS** (`+36` FK mới) |
| **CHECK constraints** | 35 | 67 | **67** | **PASS** (`+32` CHECK mới) |
| **Indexes** (distinct / rows) | 151 / 242 | 222 / 360 | **222 / 360** | **PASS** (`+71` index mới) |
| **Migration history (`schema_migrations`)** | 6 | 11 | **11** | **PASS** (`+5`: `012`–`016`; `006/009/010/011` giữ nguyên) |
| **Schema markers** | 4 | 6 | **6** | **PASS** (`+2`: `12/2` và `13/1`) |
| **Existing data** (`54` bảng dữ liệu cũ) | `54/54` baseline | `54/54` giữ nguyên | **`54/54` khớp 100% SHA-256 content fingerprint & row counts** | **PASS** (`0` sai lệch, `0` orphan) |

- **Migration `008`:** Giữ nguyên **`DEFERRED`** (không áp dụng).
- **3 Drift:** Giữ nguyên toàn bộ theo quyết định của chủ dự án (`home_settings` collation, `1` Cyber Virtual IP còn thiếu, lịch sử `006/009/010/011`).
- **Kiểm chứng sau migration:** `tsc --noEmit --incremental false` **PASS (`0` lỗi)**; `29` file unit/migration tests **`168/168 PASS`**; localhost read-only probe `20/20` route (`127.0.0.1:3099` -> `personal_site:3306`) **`0` lỗi DB / `0` HTTP 500** (`0` dữ liệu test ghi vào DB chính).
- **Railway & Domain:** Giữ nguyên trạng (`OFFLINE`), không thanh toán, không thao tác, không thay đổi `railway.json` hay DNS `theliems.blog`.

---

## 2. Approved Migration Scope

Theo phê duyệt chính thức của chủ dự án tại Phase 2C:

1. **Áp dụng vào `127.0.0.1:3306 / personal_site`:** Chỉ đúng `5` migration theo thứ tự phụ thuộc đã kiểm chứng trên QA: `012 -> 013 -> 014 -> 015 -> 016`.
2. **Không áp dụng:** Migration `008` (`008_journeystory_maps.sql`) tiếp tục **`DEFERRED`**; không chạy lại `001–007` hoặc `009–011`.
3. **Giữ nguyên 3 schema/data drift:** `home_settings` (`utf8mb4_0900_ai_ci`), `1` user chưa có `cyber_virtual_ips`, thiếu `4` dòng lịch sử `schema_migrations` (`006/009/010/011`).
4. **Giữ nguyên QA & Backup:** Bảo toàn nguyên vẹn `D:\TheLiems-Backups\local-database-qa\mysql-3307-20261223\`, `D:\TheLiems-Backups\local-database-backups\`, và `D:\TheLiems-Backups\source-backups\`.
5. **Không thao tác Railway, không phát sinh chi phí**, giữ nguyên nhánh Git `demo-v0.1` (không `git add`/commit/push).
6. **Cập nhật tài liệu:** Cập nhật `PROJECT_STATUS.md` và `PROJECT_CONTEXT.md` với trạng thái DB mới và định hướng deployment portable sang hosting miễn phí sau khi hoàn thiện local.

---

## 3. Database Preflight

Trước khi mở bất kỳ thao tác ghi nào trên `personal_site`:

- **Kiểm tra tiến trình ứng dụng:** `Get-Process node, next` xác nhận **`0`** tiến trình `next dev` / background writer đang kết nối DB.
- **Danh tính server thực tế (`preflight-2c-summary.json`):**
  - Host / Port: `127.0.0.1:3306` (`hostname = huuduc`)
  - Database: `personal_site` (`utf8mb4 / utf8mb4_unicode_ci`)
  - Version: MySQL `8.0.46`
  - Datadir: `C:\ProgramData\MySQL\MySQL Server 8.0\Data\`
- **Đối chiếu với Baseline Phase 2B:** `baselineMatchesPhase2B = true`, `baselineDiffs = []` (`55` bảng, `378` cột, `151` index phân biệt / `242` dòng, `72` FK phân biệt / `76` dòng, `35` CHECK, `6` `schema_migrations`, `4` markers).
- **Content Fingerprint trước migration:** Đã tính và lưu SHA-256 nội dung từng bảng cho toàn bộ **`55/55` bảng** (`fingerprints-main-pre.json`, chỉ lưu hash và số dòng, không lưu PII).
- **Xác minh SHA-256 `5` file SQL migration:** **`5/5` khớp 100%** với mã băm đã kiểm chứng trên QA ở Phase 2B (`sqlAllMatch = true`).

---

## 4. Backup Verification

Kiểm tra trực tiếp bản sao lưu Phase 2B trước khi áp dụng migration:

- **Đường dẫn:** `D:\TheLiems-Backups\local-database-backups\pre-migration-20261223-201308\`
- **Trạng thái đối chiếu với DB hiện tại:** `personal_site` có **`0` diff** kể từ thời điểm chụp backup (`baselineMatchesPhase2B = true`), nên không cần tạo backup trùng lặp.
- **Kết quả xác minh trực tiếp trong Phase 2C:**
  - `BACKUP-MANIFEST.json`: `verified = true`, `restoreVerification.status = "PASS"`, `source.port = 3306`, `source.database = "personal_site"`.
  - `CHECKSUMS.sha256`: **`12/12` tập tin khớp 100% SHA-256** trên đĩa.
  - **Giải mã round-trip:** Giải mã thành công `personal_site.full.sql.gz.key.dpapi` (Windows `DPAPI-CurrentUser`) + `personal_site.full.sql.gz.aes` (`AES-256-GCM`) -> bung gzip -> SHA-256 khớp `rawSqlSha256` (`258,188` bytes, `backupDecryptMatch = true`). Không tạo file plaintext full dump trên đĩa.

---

## 5. Main Migration Runner Safety

1. **Bảo toàn 100% safeguard của các runner QA hiện hữu:**
   - Giữ nguyên tuyệt đối guard chặn cổng `3306` và `personal_site` trong [`scripts/validate-local-migrations-qa.cjs`](file:///d:/personal-site/scripts/validate-local-migrations-qa.cjs) và toàn bộ `scripts/migrate-*.cjs`.
   - Chỉ bổ sung export `readDbSnapshot`, `runPreflight`, `runStructuralPostflight` từ `validate-local-migrations-qa.cjs` để runner chính tái sử dụng nguyên vẹn logic migration đã kiểm chứng trên QA mà không sửa bất kỳ guard QA hay file SQL lịch sử nào.
2. **Runner chuyên dụng cho database local chính [`scripts/apply-local-main-migrations.cjs`](file:///d:/personal-site/scripts/apply-local-main-migrations.cjs):**
   - **Mặc định chỉ kiểm tra (`--check` / dry-run);** bắt buộc truyền tường minh `--apply` kèm `ALLOW_LOCAL_MAIN_MIGRATIONS=explicitly-approved` và `LOCAL_MAIN_MAINTENANCE_CONFIRMED=yes`.
   - **Chặn tuyệt đối môi trường không hợp lệ (fail-closed trước khi kết nối):**
     - Từ chối mọi biến `RAILWAY_*`, `NODE_ENV=production`, `APP_ENV=production`, `MYSQL_URL` / `DATABASE_URL`.
     - Từ chối host không phải loopback (`127.0.0.1` / `localhost`).
     - Từ chối mọi cổng khác `3306` và mọi database khác `personal_site`.
     - Từ chối `--include-008` hoặc bất kỳ migration nào ngoài allowlist cố định `["012", "013", "014", "015", "016"]`.
     - Kiểm tra SHA-256 đã ghim của cả 5 file SQL `012–016` khớp bản đã kiểm chứng trên QA.
     - Kiểm tra `BACKUP-MANIFEST.json` (`verified=true`, `restoreVerification.status=PASS`) và kiểm tra toàn bộ `CHECKSUMS.sha256` trên đĩa.
   - **Xác minh danh tính server sau kết nối:** Kiểm tra `@@port === 3306`, `DATABASE() === 'personal_site'`, `@@version` bắt đầu bằng `8.0.`, `@@datadir === C:\ProgramData\MySQL\MySQL Server 8.0\Data\`.
   - **Khóa đồng thời & fail-fast:** Sử dụng `GET_LOCK('theliems.local.main.migration.v1', 30)`, chạy preflight -> DDL -> structural postflight -> transaction(marker + `schema_migrations`) -> final postflight; bỏ qua an toàn migration `ALREADY_APPLIED`; dừng ngay khi lỗi; không ghi mật khẩu vào log.
3. **Unit tests cho runner chính ([`tests/local-main-migration-runner.test.cjs`](file:///d:/personal-site/tests/local-main-migration-runner.test.cjs)):** **`3/3 PASS`** cùng với `3/3` QA runner tests và `3/3` runner 013 tests (**`9/9 PASS`**) trước khi chạy vào `personal_site`.

---

## 6. Migration Execution Results

Quy trình thực thi trên `127.0.0.1:3306 / personal_site`: `--check` (PASS `5/5 READY`) -> `--apply` (PASS `5/5`) -> `--check` (PASS `5/5 ALREADY_APPLIED`).

| Migration ID | Filename | Preflight | Execution | Postflight | Data Integrity | Schema Marker | Duration | Final Status |
|---|---|---|---|---|---|---|---:|---|
| **012** | `012_auth_persistence.sql` | PASS | PASS (`5` stmts, `+4` bảng, `+1` cột) | PASS (`+1` FK, `+14` CHECK) | PASS (`12/12` preserved) | `auth_persistence_schema_state(1,12,2)` | `336 ms` | **PASS** |
| **013** | `013_auth_session_security.sql` | PASS | PASS (`4` stmts, `ALTER auth_oauth_flows`, `+3` bảng) | PASS (`+3` FK, `+5` CHECK, `purpose` có `'reauth'`) | PASS (`12/12` preserved) | `auth_session_security_schema_state(1,13,1)` | `162 ms` | **PASS** |
| **014** | `014_community_connections.sql` | PASS | PASS (`12` stmts, `+12` bảng) | PASS (`+24` FK) | PASS (`12/12` preserved) | NONE_REQUIRED | `392 ms` | **PASS** |
| **015** | `015_ai_assistant.sql` | PASS | PASS (`3` stmts, `+3` bảng) | PASS (`+2` FK, `+4` CHECK) | PASS (`12/12` preserved) | NONE_REQUIRED | `116 ms` | **PASS** |
| **016** | `016_messenger_enhancements.sql` | PASS | PASS (`3` stmts, `ALTER messages`, `+2` bảng) | PASS (`+6` FK gồm `fk_messages_reply_to`, `+1` CHECK) | PASS (`12/12` preserved) | NONE_REQUIRED | `178 ms` | **PASS** |
| **008** | `008_journeystory_maps.sql` | EXCLUDED | SKIPPED | N/A | UNCHANGED | NONE_REQUIRED | — | **DEFERRED** |

- **Tổng thời gian thực thi DDL + Postflight:** `1,184 ms` (`0` lỗi).
- **Idempotency (`--check` sau `--apply`):** `012`, `013`, `014`, `015`, `016` đều trả về **`ALREADY_APPLIED`**.

---

## 7. Schema Marker Verification

Toàn bộ **`6/6`** singleton schema markers trên `personal_site` (`3306`) hợp lệ (chỉ ghi `012` và `013` sau khi structural postflight PASS):

| Bảng marker | `singleton_id` | `migration_version` | `application_revision` | `completed_at` (UTC) | Trạng thái |
|---|---:|---:|---:|---|---|
| `blog_foundation_state` | 1 | 6 | N/A | `2026-11-26T07:57:57.000Z` | **VERIFIED** (cũ) |
| `community_schema_state` | 1 | 7 | 3 | `2026-11-10T11:11:30.516Z` | **VERIFIED** (cũ) |
| `discovery_notification_schema_state` | 1 | 9 | 1 | `2026-11-11T14:31:01.600Z` | **VERIFIED** (cũ) |
| `profile_schema_state` | 1 | 10 | 1 | `2026-11-12T11:52:04.382Z` | **VERIFIED** (cũ) |
| `auth_persistence_schema_state` | 1 | 12 | 2 | `2026-12-23T13:41:50.317Z` | **PASS** (mới) |
| `auth_session_security_schema_state` | 1 | 13 | 1 | `2026-12-23T13:41:50.485Z` | **PASS** (mới) |

---

## 8. Migration History Verification

Bảng `schema_migrations` trên `personal_site` tăng chính xác từ **`6` -> `11` dòng**:

- **6 dòng cũ (giữ nguyên nguyên trạng):** `001_home_settings.sql`, `002_users.sql`, `003_content.sql`, `004_blueprint.sql`, `005_cyber_virtual_ips.mjs`, `007_discovery_community.sql`.
- **5 dòng mới (ghi sau postflight PASS lúc `2026-12-23T13:41:50–51Z`):** `012_auth_persistence.sql`, `013_auth_session_security.sql`, `014_community_connections.sql`, `015_ai_assistant.sql`, `016_messenger_enhancements.sql`.
- **Không thay đổi lịch sử `006, 009, 010, 011`** (giữ nguyên drift lịch sử theo quyết định Phase 2C) và **không có `008_journeystory_maps.sql`**.

---

## 9. Final Schema Inventory

Trạng thái thực tế sau Phase 2C trên `127.0.0.1:3306 / personal_site`:

- **Base Tables:** **`79`** (`79/79` `InnoDB`; `78` bảng `utf8mb4_unicode_ci`, `1` bảng `home_settings` giữ `utf8mb4_0900_ai_ci`)
- **Views / Triggers:** `0 / 0`
- **Columns:** **`565`** (`+187`, bao gồm `users.email_verified_at` và `messages.reply_to_message_id`)
- **Indexes:** **`222`** distinct (`360` dòng `statistics`, `+71` distinct)
- **Foreign Keys:** **`108`** distinct (`112` dòng `key_column_usage`, `+36` distinct)
- **CHECK Constraints:** **`67`** (`+32`)
- **`24` bảng mới đã tạo:**
  - `012` (4): `auth_registration_sessions`, `auth_rate_limit_buckets`, `auth_oauth_flows`, `auth_persistence_schema_state`
  - `013` (3): `auth_session_registry`, `auth_reauth_grants`, `auth_session_security_schema_state`
  - `014` (12): `community_privacy_settings`, `community_blocks`, `community_message_reports`, `community_chat_rate_limits`, `stranger_chat_sessions`, `stranger_chat_participants`, `stranger_chat_messages`, `stranger_chat_reports`, `stranger_chat_moderation_rules`, `stranger_chat_violations`, `stranger_chat_penalties`, `stranger_chat_report_evidence`
  - `015` (3): `ai_assistant_settings`, `ai_usage_buckets`, `ai_feedback`
  - `016` (2): `conversation_hidden`, `message_requests`

---

## 10. Existing Data Preservation

Kiểm chứng bảo toàn dữ liệu cả về **số dòng** lẫn **SHA-256 content fingerprint trên từng bảng** (`fingerprints-main-pre.json` vs `fingerprints-main-post.json`, đối chiếu cả ngay sau migration và lần hai sau khi chạy localhost probe):

- **`54 / 54` bảng dữ liệu tiền-migration:** **`0` thay đổi về row count và `0` thay đổi về SHA-256 content fingerprint** (`fingerprintDiffs = []`), bao gồm toàn bộ các cột gốc của `users` (`3` dòng), `messages` (`3` dòng), `photos` (`160`), `posts` (`17`), `trips` (`12`), `albums` (`13`), `community_posts` (`2`), `notifications` (`5`), `activity_logs` (`126`), `cyber_virtual_ips` (`2`), `home_settings` (`1`), v.v.
- **Mọi thay đổi dữ liệu hợp lệ do migration (giải thích đầy đủ):**
  1. `schema_migrations`: tăng `+5` dòng (`6 -> 11`) ghi lịch sử `012`–`016`.
  2. `auth_persistence_schema_state`: chèn `1` dòng singleton marker `(1, 12, 2)`.
  3. `auth_session_security_schema_state`: chèn `1` dòng singleton marker `(1, 13, 1)`.
  4. Cột mới `users.email_verified_at`: `3/3` user cũ giữ `NULL` (`verifiedCount = 0`).
  5. Cột mới `messages.reply_to_message_id`: `3/3` tin nhắn cũ giữ `NULL` (`replySetCount = 0`).
  6. `22` bảng mới còn lại đều có `0` dòng (không backfill tự động).
- **Orphan & Duplicate check:** `distinctNormEmails = 3/3` (`0` duplicate); `orphanCyberIps=0`, `orphanIdentities=0`, `orphanConvMembers=0`, `orphanCommunityPosts=0`, `orphanPosts=0`, `orphanConv=0`, `orphanSender=0`.

---

## 11. Schema Parity With QA

Đối chiếu trực tiếp toàn bộ snapshot cấu trúc `main-post-mig.json` (`127.0.0.1:3306 / personal_site`) với `qa-post-mig.json` (`127.0.0.1:3307 / personal_site_migration_qa`):

- **`parityWithQa`:** **`true`**
- **`parityDiffs`:** **`[]` (`0` sai lệch)** trên 100% các nhóm: `counts`, `tables` (tên, engine, collation), `columns` (tên, kiểu, nullable, default, extra, charset/collation), `indexes`, `fks` (tên, cột tham chiếu, `ON UPDATE`/`ON DELETE`), `checks`, danh sách `schema_migrations`, và giá trị `6/6` singleton markers.

---

## 12. SQL Validation

- **Kiểm tra read-only trực tiếp trên `personal_site:3306` (`PASS`):**
  - `auth_oauth_flows.purpose` xác nhận là `enum('login','link','reauth')`.
  - `users` (`3` dòng, `email_verified_at` NULL), `messages` (`3` dòng, `reply_to_message_id` NULL), `0` orphan trên mọi quan hệ kiểm tra.
  - `0` bảng thuộc migration `008` (`journey_places`, `journey_trip_places`, `journey_photo_places`).
- **Kiểm tra ghi/ràng buộc (FK & CHECK constraints):** Không tạo dữ liệu test trong DB chính `personal_site` theo đúng nguyên tắc Phase 2C; đã được xác minh **`5/5 PASS`** trong transaction rolled back trên bản sao QA `personal_site_migration_qa` ở Phase 2B (cùng schema 100% parity).

---

## 13. TypeScript Results

- **Lệnh:** `node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false` tại `D:\personal-site`
- **Kết quả:** **`PASS`** (Exit code `0`, `0` lỗi).

---

## 14. Unit Test Results

- **Lệnh:** Chạy toàn bộ `29` bộ unit/migration test (`28` file Phase 2B + `tests/local-main-migration-runner.test.cjs`).
- **Kết quả:** **`PASS — 168 / 168 tests PASS, 0 FAIL`** (`17.37s`), bao gồm:
  - [`tests/local-main-migration-runner.test.cjs`](file:///d:/personal-site/tests/local-main-migration-runner.test.cjs): `3/3 PASS`
  - [`tests/local-migration-qa-runner.test.cjs`](file:///d:/personal-site/tests/local-migration-qa-runner.test.cjs): `3/3 PASS`
  - [`tests/auth-session-security.test.cjs`](file:///d:/personal-site/tests/auth-session-security.test.cjs): `3/3 PASS`
  - Các bộ `auth-persistence`, `auth-stage1`, `ai-migration`, `ai-assistant`, `ai-v06-knowledge`, `blog-foundation`, `community-v03`, `stranger-moderation`, `cyber-ip-migration`, `cyber-terminal`, `discovery-*`, `founder-profile`, `rich-text-editor`, `db-runtime-guard`, `runtime-isolation`, `staging-security`, `account-guest-redirect`, `member-delete`, `upgrade`: `159/159 PASS`.
- **Ghi nhận trung thực phần ngoài phạm vi Phase 2C:** Nhóm unit test cũ có drift từ Phase 1 (`home-background`, `journeystory-showcase`, `travel-slider`, `content-restructure`, `content-structure-next`, `cyber-ip`, `cyber-practice`, `oauth.test.cjs`, `discovery-profile`) chưa sửa trong Phase 2C; kiểm thử E2E trình duyệt đầy đủ là **`NOT_TESTED`**.

---

## 15. Localhost Validation

Khởi động tạm `next dev` tại `http://127.0.0.1:3099` kết nối trực tiếp vào database local chính `127.0.0.1:3306 / personal_site` (tắt toàn bộ dịch vụ bên ngoài: `AI_ENABLED=false`, xóa khóa OAuth/AI, `SMTP_HOST=__LOCAL_CHECK_DISABLED__`, chỉ chạy read-only probes, dừng server ngay sau khi kiểm tra):

| Khu vực / Module | Route kiểm tra | HTTP | Kết quả | Ghi chú & Giới hạn |
|---|---|---:|---|---|
| Health & DB Connectivity | `GET /api/health` | `200` | **PASS** | `{"status":"ok"}`, `0` lỗi DB |
| Homepage | `GET /` | `200` | **PASS (SSR)** | `101,537` bytes HTML, không lỗi schema |
| Founder Profile | `GET /FounderTheLiems` | `200` | **PASS (SSR)** | `97,422` bytes HTML |
| JourneyStory | `GET /journeystory` | `200` | **PASS (SSR)** | `83,794` bytes HTML (`008` absent xử lý an toàn) |
| Blog | `GET /documents/blog` | `200` | **PASS (SSR)** | `65,954` bytes HTML |
| Discovery | `GET /discovery` | `200` | **PASS (SSR)** | `86,708` bytes HTML |
| Authentication | `GET /login`, `GET /register` | `200` / `200` | **PASS (SSR)** | Email/OAuth thật: `BLOCKED / NOT_TESTED` |
| User Profile & Privacy | `GET /account`, `GET /account/privacy`, `GET /api/discovery/privacy`, `GET /api/community/blocks` | `200`, `200`, `401`, `401` | **PASS (SSR + Auth Guard)** | API `014` mới không lỗi bảng, chặn guest `401` |
| Messenger & Message Requests | `GET /messages`, `GET /api/messages/conversations`, `GET /api/messages/requests` | `200`, `401`, `401` | **PASS (SSR + Auth Guard)** | API `016` mới không lỗi bảng, chặn guest `401` |
| Stranger Chat | `GET /api/discovery/stranger-chat` | `401` | **PASS (Auth Guard)** | API `014` mới không lỗi bảng, chặn guest `401` |
| TheLiems AI | `POST /api/ai/chat` (`AI_ENABLED=false`) | `403` | **PASS (Guard)** | Chặn hợp lệ, không gọi AI trả phí (`BLOCKED`) |
| Cyber Lab | `GET /cyber-lab` | `200` | **PASS (SSR)** | E2E đăng nhập vào workspace: `NOT_TESTED` |
| Admin Dashboard | `GET /admin` | `200` | **PASS (SSR)** | E2E thao tác Admin: `NOT_TESTED` |
| Search | `GET /api/search?q=theliems` | `200` | **PASS** | JSON hợp lệ, `0` lỗi DB |

- **Tổng kết Localhost Probe (`20/20` routes):** `http500Count = 0`, `dbErrorCount = 0`.
- **Xác minh không phát sinh dữ liệu test:** Chạy lại SHA-256 fingerprint sau khi tắt `next dev` xác nhận **`54/54` bảng dữ liệu tiền-migration vẫn có `0` diff** (`fingerprintDiffs = []`).

---

## 16. Remaining Schema/Data Drift

Toàn bộ 3 drift đã được xác minh **GIỮ NGUYÊN NGUYÊN TRẠNG** sau Phase 2C:

1. **Drift A (`home_settings` collation):** `home_settings` vẫn giữ `utf8mb4_0900_ai_ci` (`78/79` bảng khác dùng `utf8mb4_unicode_ci`).
2. **Drift B (`cyber_virtual_ips`):** Vẫn giữ `2` dòng trên `3` users, `cyber_ip_allocator.next_slot = 4` (user `a1c03d35...` chưa backfill; [`ensureVirtualIp`](file:///d:/personal-site/src/lib/cyber-ip.ts#L20-L33) tự cấp an toàn khi dùng).
3. **Drift C (lịch sử `schema_migrations`):** Các dòng `006_blog_foundation.sql`, `009_discovery_notifications.sql`, `010_discovery_profile.sql`, `011_rivanda_chat.sql` vẫn giữ nguyên chưa chèn vào `schema_migrations` (dù cấu trúc + marker đã đầy đủ).

---

## 17. Deferred Migration 008

- **Trạng thái:** **`DEFERRED`** (`008_journeystory_maps.sql`).
- **Xác minh thực tế trên `personal_site`:** `0` bảng (`journey_places`, `journey_trip_places`, `journey_photo_places` đều không tồn tại) và không có dòng trong `schema_migrations`.
- **Ảnh hưởng:** Không ảnh hưởng đến JourneyStory (`GET /journeystory` chạy `200`, [`journeyPlaces`](file:///d:/personal-site/src/lib/journeystory-read.ts#L18-L34) tự fallback rỗng). Sẽ chỉ cân nhắc khi xây dựng tính năng Admin CRUD cho Maps.

---

## 18. Backup and QA Preservation

Xác nhận toàn bộ thư mục sao lưu và QA đều được bảo toàn nguyên vẹn (`0` xóa, `0` ghi đè):

- **Local DB Pre-Migration Backup (`VERIFIED`):** `D:\TheLiems-Backups\local-database-backups\pre-migration-20261223-201308\` (`13` file, `12/12` SHA-256 PASS).
- **Isolated QA Database (ĐÃ TẮT AN TOÀN, GIỮ NGUYÊN DATADIR):** `D:\TheLiems-Backups\local-database-qa\mysql-3307-20261223\` (`79` bảng đã kiểm chứng; cổng `3307` không còn tiến trình chạy).
- **Source Code Backup (`VERIFIED`):** `D:\TheLiems-Backups\source-backups\pre-unification-20261223-193600\`.
- **Railway Backups cũ (v0.3–v0.5):** Giữ nguyên trong `D:\TheLiems-Backups\`.
- **MySQL local chính (`127.0.0.1:3306`):** Vẫn đang chạy bình thường (không tắt).

---

## 19. Git Status and File Changes

Branch: **`demo-v0.1...origin/demo-v0.1`** (HEAD `ecc2922`). Không chạy `git add`, `git commit`, `git push`, `git reset --hard`, `git clean`.

### Các file tạo mới / chỉnh sửa trong Phase 2C:
1. **Created:** [`scripts/apply-local-main-migrations.cjs`](file:///d:/personal-site/scripts/apply-local-main-migrations.cjs) — runner chuyên dụng có guard nghiêm ngặt cho `127.0.0.1:3306 / personal_site` (tái sử dụng logic từ QA runner, chặn Railway/remote/production/`008`).
2. **Created:** [`tests/local-main-migration-runner.test.cjs`](file:///d:/personal-site/tests/local-main-migration-runner.test.cjs) — unit tests kiểm chứng toàn bộ safeguard của runner chính (`3/3 PASS`).
3. **Modified:** [`scripts/validate-local-migrations-qa.cjs`](file:///d:/personal-site/scripts/validate-local-migrations-qa.cjs) — chỉ bổ sung export `readDbSnapshot`, `runPreflight`, `runStructuralPostflight` (giữ nguyên 100% guard cổng `3306` và allowlist QA).
4. **Modified:** [`PROJECT_STATUS.md`](file:///d:/personal-site/PROJECT_STATUS.md) — cập nhật trạng thái DB local `79` bảng, kết quả test Phase 2C, backup/QA và định hướng hosting miễn phí portable.
5. **Modified:** [`PROJECT_CONTEXT.md`](file:///d:/personal-site/PROJECT_CONTEXT.md) — bổ sung mục `21` ghi nhận mốc Phase 2A–2C và định hướng hosting portable (giữ nguyên lịch sử mục `1–20`).
6. **Created:** [`LOCAL_DATABASE_MIGRATION_FINAL_REPORT.md`](file:///d:/personal-site/LOCAL_DATABASE_MIGRATION_FINAL_REPORT.md) — báo cáo hoàn thành Phase 2C (tài liệu này).

Không có secret, `.env`, hay database dump nào trong Git working tree.

---

## 20. Updated Project Status

- **Cơ sở dữ liệu local `personal_site` (`127.0.0.1:3306`) đã SẴN SÀNG (`READY`)** cho phát triển & kiểm thử local toàn bộ các module đến v0.5–v0.6 (`79` bảng, `6/6` markers, `100%` parity với QA).
- **Định hướng triển khai đã ghi nhận trong `PROJECT_STATUS.md` và `PROJECT_CONTEXT.md`:**
  - Hoàn thiện TheLiems trên local (`D:\personal-site`) trước.
  - Sau đó khảo sát và chuyển từ Railway sang nền tảng hosting miễn phí phù hợp (chưa chọn nhà cung cấp cụ thể; ưu tiên kiến trúc portable, không lệ thuộc nhà cung cấp; chưa thay đổi kiến trúc mã nguồn lúc này).

---

## 21. Known Security Issues

Không sửa lỗi bảo mật trong Phase 2C. Các lỗi bảo mật/logic nghiêm trọng vẫn mở chờ đợt **Security Remediation** riêng:

1. **[CRITICAL] Stranger Chat Moderation Bypass:** `src/app/api/discovery/anonymous/route.ts:172-180` (`confirmModeration: true` vượt qua `block`/`escalate`).
2. **[HIGH] TheLiems AI Quota không chặn vượt hạn mức ngày & đếm gấp đôi:** `src/lib/ai/rate-limit.ts:80-116`.
3. **[HIGH] Message Request Block Bypass:** `src/lib/chat/store.ts:780,795-798` + `allowMessages="followers"` bị ghi đè bởi `isMutualFollow`.
4. **[HIGH] Stranger Chat Report lỗi `400` trong phiên đang chạy:** `src/app/api/discovery/anonymous/route.ts:127-146,191`.
5. **[HIGH] User Privacy bị cô lập & chưa thực thi:** `/account/privacy` thiếu link trong menu Account; `profileVisibility` chưa được kiểm tra.
6. **[HIGH] File SQL Railway plaintext tại gốc repo (ignored nhưng nằm trên đĩa):** `TheLiems-Backupsmessenger-v05-railway-20261206T114000database.sql`.
7. **[MEDIUM] OAuth cookie `"session"` hardcode & CSRF `/account/security`**, `/admin/stranger-chat` lỗi `403` Moderator + leak transaction, xóa thành viên đang bị khóa khẩn cấp (`8197a76`).

---

## 22. Remaining Risks

1. **Dữ liệu phát sinh trên Railway (`06/12/2026` – `23/12/2026`):** Railway vẫn `OFFLINE` do hết Trial; dữ liệu DB và ~53 MB media phát sinh sau mốc backup `06/12` hiện chưa được sao lưu về local và chịu rủi ro theo chính sách retention của Railway.
2. **Bảo mật trước khi đưa lên bất kỳ hosting công khai nào:** Cần vá dứt điểm các lỗi Critical/High ở mục 21 trước khi public website trở lại.
3. **12 unit test cũ bị drift sau đợt song ngữ hóa 04/12** và **E2E trình duyệt cho các luồng đăng nhập/chat/admin** chưa được kiểm chứng đầy đủ.
4. **3 Schema/Data Drift & Migration `008`:** Vẫn đang hoãn có chủ đích; cần nhớ không tự chạy lại DDL `006/009/010/011`.
5. **Working tree Git đang có nhiều tài liệu và file thay đổi từ Phase 1–2C chưa commit:** Cần một bước review & commit có kiểm soát trước khi sang giai đoạn sửa code ứng dụng lớn.

---

## 23. Recommended Next Phase

Đề xuất thứ tự hợp lý tiếp theo (chờ chủ dự án phê duyệt trước khi thực hiện):

1. **Bước A — Review & Commit mốc nền tảng Local-First + Phase 2A–2C (Local commit only, chưa push nếu chưa phê duyệt):** Đóng băng sạch bộ tài liệu quản trị, `.gitignore`, bản vá runner `013`, QA/Main migration runners & unit tests thành một mốc Git an toàn trên nhánh `demo-v0.1` (cùng quyết định xử lý file rác/untracked ở working tree).
2. **Bước B — Security Remediation (Vá 4 nhóm lỗi Critical/High):** Xử lý lần lượt từng lỗ hổng bảo mật (Stranger Chat moderation/report, AI quota/double-count, Message Request block bypass, User Privacy enforcement + menu, OAuth/CSRF) kèm unit tests và kiểm thử thực tế trên local/QA.
3. **Bước C — Ổn định test & bảo trì kỹ thuật (tùy chọn):** Sửa 12 unit test cũ bị lệch, cân nhắc xử lý 3 schema/data drift ở bước độc lập.
4. **Bước D — Khảo sát Hosting miễn phí Portable:** Sau khi ứng dụng local ổn định và an toàn bảo mật, khảo sát phương án hosting miễn phí phù hợp (DB + Storage + Email + Domain `theliems.blog`) theo hướng không lệ thuộc nhà cung cấp.
