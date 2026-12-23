# LOCAL DATABASE MIGRATION QA REPORT — PHASE 2B (STEPS 1–8)

- **Ngày thực hiện:** `2026-12-23` (ICT / `2026-12-23T13:12Z – 13:29Z`)
- **Workspace phát triển duy nhất:** `D:\personal-site` (branch `demo-v0.1`, HEAD `ecc29223c2c6b78e3bd1fadeda18f48490e80658`)
- **Thư mục sao lưu chính thức:** `D:\TheLiems-Backups`
- **Phạm vi được phê duyệt:** Step 1–8 (Backup thật database local, kiểm chứng restore cô lập trên MySQL QA, kiểm chứng chạy thử migration trên QA, đánh giá schema drift, kiểm thử chức năng/TypeScript, xác minh database chính `personal_site` không thay đổi).
- **Trạng thái database chính `127.0.0.1:3306 / personal_site`:** **KHÔNG BỊ THAY ĐỔI (`VERIFIED`, 0 diff)** — tuyệt đối chưa áp dụng migration vào `personal_site`.
- **Trạng thái môi trường QA (`127.0.0.1:3307`):** **ĐÃ TẮT AN TOÀN (`Normal shutdown`)** qua `mysqladmin.exe shutdown`; toàn bộ datadir QA đã kiểm chứng (`79` bảng) **được giữ nguyên trên đĩa** tại `D:\TheLiems-Backups\local-database-qa\mysql-3307-20261223\datadir\`.

---

## 1. Executive Summary

| Hạng mục | Trạng thái | Bằng chứng chính |
|---|---|---|
| Baseline nguồn `personal_site` (`127.0.0.1:3306`) | **VERIFIED** | MySQL `8.0.46`, `55` bảng (`55/55` InnoDB), `378` cột, `72` FK phân biệt, `35` CHECK, `6` dòng `schema_migrations`, `4` singleton markers |
| Backup thật `personal_site` | **VERIFIED** | `D:\TheLiems-Backups\local-database-backups\pre-migration-20261223-201308\` — `13` file, `12/12` SHA-256 PASS, mã hóa `AES-256-GCM` + `DPAPI-CurrentUser`, 0 plaintext full dump ghi xuống đĩa |
| Khôi phục cô lập vào MySQL QA (`3307`) | **PASS** | `personal_site_migration_qa`, tài khoản `qa_mig_user` bị chặn truy cập `personal_site`, restore `2,161 ms`, **0 diff** trên 100% bảng/cột/index/FK/CHECK/row counts/markers |
| Vá lỗi postflight `scripts/migrate-auth-013.cjs` | **PASS** | Sửa kiểm tra `s.history.length !== 1` sang kiểm tra chính xác `012` và `013` + kiểm tra marker `(1,13,1)`; giữ nguyên toàn bộ guard cổng `3306`; `3/3` test PASS |
| Runner QA `scripts/validate-local-migrations-qa.cjs` | **PASS** | Chặn cứng cổng `3306`, chặn `personal_site`, chặn `C:\ProgramData\MySQL\`; `3/3` unit test PASS |
| Đánh giá Migration `008` | **DEFERRED** | File `sql/planned/008_journeystory_maps.sql` là `PROPOSED / NOT APPLIED`, không có Admin CRUD writer, `journeyPlaces()` xử lý an toàn khi vắng bảng |
| Chạy thử Migration `012 -> 016` trên QA (`3307`) | **PASS (5/5)** | `55 -> 79` bảng (`+24` bảng, `+187` cột, `+36` FK, `+32` CHECK, `+5` `schema_migrations`, `+2` markers `12/2` & `13/1`), tổng thời gian `1,208 ms`, chạy `--check` lại xác nhận `ALREADY_APPLIED` |
| Bảo toàn dữ liệu hiện có trên QA | **PASS** | `54/54` bảng nghiệp vụ cũ giữ nguyên 100% số dòng (`0` sai lệch), `schema_migrations` tăng đúng `+5` (`6 -> 11`), `0` bản ghi mồ côi |
| Kiểm tra TypeScript (`tsc --noEmit --incremental false`) | **PASS** | Exit code `0` (`0` lỗi) |
| Kiểm thử Unit/Migration (`28` test files) | **PASS** | `165 / 165` test PASS (`0` fail) |
| Kiểm thử SQL constraint & Localhost cô lập (`3098` -> QA `3307`) | **PASS (SQL + HTTP/SSR/Auth-Guard)** | `5/5` live SQL probe PASS (rolled back); `18/18` route probe không có lỗi DB/500; luồng tương tác đăng nhập đầy đủ & dịch vụ ngoài (OAuth/SMTP/AI trả phí) là `NOT_TESTED` / `BLOCKED` do cô lập |
| Database chính `personal_site` (`3306`) không thay đổi | **VERIFIED** | Đối chiếu toàn bộ trước/sau Phase 2B: `mainDbUnchanged: true`, `0` diff |

---

## 2. Database Source Baseline

Kiểm tra read-only trực tiếp trên MySQL local trước khi backup (`baseline-source-pre.json`):

- **Host / Port:** `127.0.0.1:3306` (`hostname = huuduc`)
- **Database:** `personal_site`
- **Server Version:** MySQL `8.0.46`
- **Datadir:** `C:\ProgramData\MySQL\MySQL Server 8.0\Data\` (xác nhận chắc chắn MySQL local, không phải Railway)
- **Charset / Collation mặc định DB:** `utf8mb4` / `utf8mb4_unicode_ci`
- **SQL Mode:** `IGNORE_SPACE,ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION`
- **Kiểm kê cấu trúc (khớp 100% báo cáo Phase 2):**
  - Base tables: **`55`** (`55/55` `InnoDB`; `54` bảng `utf8mb4_unicode_ci`, `1` bảng `home_settings` dùng `utf8mb4_0900_ai_ci`)
  - Views: **`0`**, Triggers: **`0`**
  - Columns: **`378`**
  - Indexes: **`151`** index phân biệt (`242` dòng `statistics`)
  - Foreign Keys: **`72`** FK phân biệt (`76` dòng `key_column_usage`)
  - CHECK Constraints: **`35`**
  - `schema_migrations`: **`6`** dòng (`001`, `002`, `003`, `004`, `005`, `007`)
  - Singleton Markers hiện có: **`4`** (`blog_foundation_state(1,6)`, `community_schema_state(1,7,3)`, `discovery_notification_schema_state(1,9,1)`, `profile_schema_state(1,10,1)`)
  - Dữ liệu chính: `users=3`, `cyber_virtual_ips=2`, `photos=160`, `album_photos=160`, `photo_tags=308`, `trips=12`, `albums=13`, `posts=17`, `post_tags=42`, `tags=38`, `blog_topics=5`, `community_topics=3`, `community_posts=2`, `community_comments=3`, `conversations=1`, `conversation_members=2`, `messages=3`, `notifications=5`, `activity_logs=126`, `home_settings=1`, `home_sections=6`.

---

## 3. Backup Location

- **Đường dẫn chính thức:** `D:\TheLiems-Backups\local-database-backups\pre-migration-20261223-201308\`
- **Công cụ sử dụng:** `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe` (MySQL `8.0.46`)
- **Tùy chọn dump:** `--single-transaction --routines --triggers --events --hex-blob --set-gtid-purged=OFF --default-character-set=utf8mb4 --no-tablespaces --quick` (truyền tên DB vị trí `personal_site`, không dùng `--databases`, mật khẩu truyền riêng qua `MYSQL_PWD` trong bộ nhớ).
- **Danh sách `13` tập tin trong bản sao lưu:**
  1. `personal_site.full.sql.gz.aes` (`54,946` bytes) — full dump nén gzip + mã hóa AES-256-GCM
  2. `personal_site.full.sql.gz.key.dpapi` (`262` bytes) — khóa 256-bit bảo vệ bằng Windows DPAPI `CurrentUser`
  3. `personal_site.full.sql.gz.meta.json` (`483` bytes) — metadata thuật toán, IV, auth tag, SHA-256 plaintext/ciphertext
  4. `personal_site.schema.sql` (`64,604` bytes) — schema-only dump (`--no-data`, không chứa dữ liệu người dùng)
  5. `inventory-tables.json` (`6,874` bytes)
  6. `inventory-row-counts.json` (`1,508` bytes)
  7. `inventory-columns.json` (`116,750` bytes)
  8. `inventory-foreign-keys.json` (`23,765` bytes)
  9. `inventory-indexes.json` (`48,801` bytes)
  10. `inventory-migrations.json` (`10,036` bytes)
  11. `BACKUP-MANIFEST.json` (`2,535` bytes — đã cập nhật `"verified": true` sau khi restore test PASS)
  12. `RESTORE_INSTRUCTIONS.md` (`2,453` bytes)
  13. `CHECKSUMS.sha256` (`1,112` bytes — SHA-256 của toàn bộ 12 tập tin còn lại)

Không ghi đè hay xóa bất kỳ backup cũ nào trong `D:\TheLiems-Backups`.

---

## 4. Backup Integrity Verification

Trạng thái bản sao lưu: **`VERIFIED`** (chỉ đánh dấu sau khi khôi phục thành công vào QA).

| Tiêu chí xác minh | Kết quả | Chi tiết |
|---|---|---|
| `mysqldump.exe` exit code | **PASS** | Exit code `0` cho cả full dump và schema-only dump |
| Kích thước file > 0 | **PASS** | Raw SQL `258,188` bytes, gzip `54,946` bytes, ciphertext `54,946` bytes, schema SQL `64,604` bytes |
| Kiểm tra chỉ thị nguy hiểm trong dump | **PASS** | `0` lệnh `USE ...`, `0` lệnh `CREATE DATABASE ...` |
| Số lệnh `CREATE TABLE` trong dump | **PASS** | `55` trong full dump, `55` trong schema-only dump (khớp 100% `55` bảng baseline) |
| Kiểm chứng SHA-256 (`CHECKSUMS.sha256`) | **PASS** | `12/12` file khớp chính xác SHA-256 (kiểm tra trước và sau khi cập nhật manifest) |
| Giải mã round-trip từ đĩa | **PASS** | Raw SQL SHA-256 `9e6f22250664331304cf86e531c75d01942d451631d95ee0ce7ca0a3bb1e58ae`, Gzip SHA-256 `aa45fb0e927e062b61220157136975ef36add275c3007252f86226f87f356afd` khớp 100% |
| Rò rỉ mật khẩu / credentials | **PASS** | Không có mật khẩu trong CLI args, log, manifest, JSON inventory hay `RESTORE_INSTRUCTIONS.md` |
| Khôi phục thực tế vào DB QA cô lập | **PASS** | `0` diff trên toàn bộ 55 bảng, 378 cột, 72 FK, 35 CHECK, 151 index, 6 `schema_migrations`, 4 markers, 55 row counts |

---

## 5. Encryption Status

- **Cơ chế mã hóa:** Tái sử dụng đúng chuẩn đã kiểm chứng từ backup `theliems-v04-release-20261206T`:
  - Thuật toán: **`AES-256-GCM`** (khóa ngẫu nhiên `32` bytes từ `crypto.randomBytes(32)`, IV `12` bytes, auth tag `16` bytes).
  - Bảo vệ khóa: Windows **`DPAPI-CurrentUser`** (`System.Security.Cryptography.ProtectedData::Protect`, truyền khóa qua `stdin`, không truyền qua CLI arguments).
- **Bảo vệ plaintext:** Full dump plaintext được pipe trực tiếp từ `mysqldump.exe` vào bộ nhớ, kiểm tra, nén gzip và mã hóa trong bộ nhớ — **chưa bao giờ ghi file plaintext full dump xuống đĩa**.
- **Lưu ý khôi phục:** Khóa `.key.dpapi` chỉ giải mã được dưới cùng tài khoản Windows (`CurrentUser`) trên máy local hiện tại.

---

## 6. Isolated MySQL Environment

- **Thư mục cô lập (nằm ngoài `D:\personal-site`):** `D:\TheLiems-Backups\local-database-qa\mysql-3307-20261223\`
  - `datadir\` — khởi tạo sạch bằng `mysqld.exe --initialize-insecure`
  - `tmp\` — thư mục tạm riêng
  - `uploads-qa\` — thư mục upload riêng (rỗng, không chạm `D:\personal-site\uploads`)
  - `mysqld.err` — log riêng
- **Cấu hình instance:**
  - Host / Port: `127.0.0.1:3307` (khác hoàn toàn cổng `3306` của MySQL chính)
  - Server version: MySQL `8.0.46`, `--mysqlx=0`, `--character-set-server=utf8mb4`, `--collation-server=utf8mb4_unicode_ci`, `--innodb-buffer-pool-size=128M`
  - Databases trên instance `3307`: `information_schema`, `mysql`, `performance_schema`, `personal_site_migration_qa`, `sys` (**không tồn tại** `personal_site`)
- **Tài khoản QA chuyên biệt:** `'qa_mig_user'@'127.0.0.1'`
  - Quyền thực tế (`SHOW GRANTS`):
    - `GRANT USAGE ON *.* TO 'qa_mig_user'@'127.0.0.1'`
    - `GRANT ALL PRIVILEGES ON 'personal_site_migration_qa'.* TO 'qa_mig_user'@'127.0.0.1'`
  - Kiểm chứng cô lập: `USE personal_site` bằng `qa_mig_user` bị từ chối (`personalSiteAccessBlocked: true`).
  - Mật khẩu QA ngẫu nhiên chỉ lưu tạm dạng DPAPI trong thư mục scratch (không ghi vào `D:\personal-site`, không in ra log/báo cáo).
- **Cách ly dịch vụ bên ngoài khi chạy thử:** `AI_ENABLED=false`, xóa sạch khóa `GEMINI_API_KEY` / `OPENAI_API_KEY` / `GOOGLE_*` / `FACEBOOK_*` / `RESEND_API_KEY` / `BREVO_API_KEY`, đặt `SMTP_HOST=__QA_DISABLED__`, `APP_ENV=full-qa`, `FULL_QA_EXPECTED_PORT=3307`, `FULL_QA_EXPECTED_DATABASE=personal_site_migration_qa`, không thay đổi `.env.local`.
- **Trạng thái hiện tại của môi trường QA:**
  - Tiến trình `mysqld.exe` trên cổng `3307` **ĐÃ TẮT AN TOÀN (`Normal shutdown`)** bằng `mysqladmin.exe shutdown` (`0` tiến trình lắng nghe trên cổng `3307`).
  - **Dữ liệu database QA đã kiểm chứng (`79` bảng) ĐƯỢC GIỮ NGUYÊN AN TOÀN** tại `D:\TheLiems-Backups\local-database-qa\mysql-3307-20261223\datadir\` để sẵn sàng tái kiểm tra nếu cần; không xóa khi chưa có phê duyệt.

---

## 7. Restore Verification

- **Quy trình:** Giải mã `personal_site.full.sql.gz.aes` trong bộ nhớ -> xác minh SHA-256 ciphertext/gzip/raw SQL -> xác minh `0` chỉ thị `USE` / `CREATE DATABASE` -> stream vào `mysql.exe` tới `127.0.0.1:3307 / personal_site_migration_qa` bằng tài khoản `qa_mig_user` (`MYSQL_PWD`).
- **Thời gian khôi phục:** `2,161 ms` (exit code `0`).
- **Đối chiếu sau khôi phục (`restore-qa-pre-mig.json` vs `baseline-source-pre.json`):**

| Thành phần đối chiếu | Baseline (`personal_site:3306`) | Restored (`personal_site_migration_qa:3307`) | Sai lệch |
|---|---:|---:|---:|
| Base tables (InnoDB) | 55 (55) | 55 (55) | **0** |
| Columns | 378 | 378 | **0** |
| Indexes (distinct / rows) | 151 / 242 | 151 / 242 | **0** |
| Foreign Keys (distinct / rows) | 72 / 76 | 72 / 76 | **0** |
| CHECK constraints | 35 | 35 | **0** |
| `schema_migrations` rows | 6 | 6 | **0** |
| Singleton markers | 4 | 4 | **0** |
| Row counts (toàn bộ 55 bảng) | Khớp từng bảng | Khớp từng bảng | **0** |

- **Kết luận:** **PASS (`diffCount = 0`)**. Bản backup `pre-migration-20261223-201308` đủ điều kiện đánh dấu **`VERIFIED`**.

---

## 8. Migration Runner Safety

1. **Giữ nguyên toàn bộ cơ chế bảo vệ cổng `3306` hiện có:**
   - Các runner gốc `scripts/migrate-auth-012.cjs`, `scripts/migrate-auth-013.cjs`, `scripts/migrate-community-014.cjs`, `scripts/migrate-ai-015.cjs`, `scripts/migrate-messenger-016.cjs` giữ nguyên hoàn toàn cơ chế chặn cổng `3306` và allowlist database.
2. **Sửa lỗi postflight đã xác nhận trong [`scripts/migrate-auth-013.cjs`](file:///d:/personal-site/scripts/migrate-auth-013.cjs):**
   - **Nguyên nhân lỗi gốc:** Hàm `state(c)` truy vấn `WHERE filename IN ('012_auth_persistence.sql', '013_auth_session_security.sql')` (luôn trả về `2` dòng sau khi `013` hoàn tất), nhưng `postflight(c)` lại kiểm tra `s.history.length !== 1`, khiến `013` luôn ném `POSTFLIGHT_SCHEMA_INCOMPLETE` sau khi DDL/marker/history đã commit.
   - **Bản sửa tối thiểu:** Kiểm tra tách bạch `h012 === 1`, `h013 === 1`, và kiểm tra đủ `singleton_id = 1`, `migration_version = 13`, `application_revision = 1`. Export `postflight` để kiểm thử đơn vị trong [`tests/auth-session-security.test.cjs`](file:///d:/personal-site/tests/auth-session-security.test.cjs) (`3/3 PASS`). Không nới lỏng bất kỳ guard cổng `3306` hay `AUTH_QA_ONLY` nào.
3. **Runner QA mới [`scripts/validate-local-migrations-qa.cjs`](file:///d:/personal-site/scripts/validate-local-migrations-qa.cjs):**
   - **Fail-closed trước khi mở kết nối:** Bắt buộc `LOCAL_MIGRATION_QA_ONLY=1`, `DB_HOST` loopback, **cấm tuyệt đối `DB_PORT === 3306`**, **cấm tuyệt đối `DB_NAME === 'personal_site'`**, bắt buộc allowlist `/^personal_site_migration_qa[a-z0-9_-]*$/i`, bắt buộc `LOCAL_MIGRATION_QA_BACKUP_VERIFIED=yes`, bắt buộc `LOCAL_MIGRATION_QA_EXPECTED_DATADIR` và cấm `C:\ProgramData\MySQL\`. Không bao giờ nạp `.env` hay `.env.local`.
   - **Xác minh danh tính server sau kết nối:** Kiểm tra `@@port`, `@@datadir`, `DATABASE()`.
   - **Trình tự an toàn cho từng migration:** `GET_LOCK` -> Preflight (kiểm tra bảng nền, phụ thuộc, không ở trạng thái bán phần) -> kiểm tra SQL chỉ là additive -> chạy từng lệnh DDL -> Structural postflight (bảng, cột, FK, CHECK, bảo toàn row counts) -> chỉ sau khi PASS mới ghi singleton marker & `schema_migrations` trong transaction -> Final postflight. Dừng ngay nếu có lỗi.
   - **Unit tests:** [`tests/local-migration-qa-runner.test.cjs`](file:///d:/personal-site/tests/local-migration-qa-runner.test.cjs) (`3/3 PASS`).
4. **Không chỉnh sửa bất kỳ file SQL lịch sử nào** trong `sql/` hay `sql/planned/`.

---

## 9. Migration 008 Assessment

- **File:** [`sql/planned/008_journeystory_maps.sql`](file:///d:/personal-site/sql/planned/008_journeystory_maps.sql)
- **Trạng thái quyết định trong Phase 2B:** **`DEFERRED` (Hoãn, chưa bắt buộc áp dụng)**
- **Phân tích bằng chứng từ mã nguồn:**
  1. **Header file SQL ghi rõ draft tùy chọn:** `-- PROPOSED / NOT APPLIED. Preserve every existing location_name and content row.` và `-- Future Admin action MUST parse URL server-side`.
  2. **Đọc an toàn khi vắng bảng:** [`journeyPlaces()`](file:///d:/personal-site/src/lib/journeystory-read.ts#L18-L34) ghi chú rõ `// 008 is optional and is NOT installed by this code. Incomplete/absent tables produce no links.`, kiểm tra `information_schema.COLUMNS` trước khi truy vấn và trả về `{ trip: [], photos: {} }` nếu chưa cài đặt.
  3. **Chưa có tính năng ghi dữ liệu (Admin CRUD):** Quét toàn bộ `src/` và `scripts/` cho thấy **0** trang Admin, **0** Server Action, **0** API route ghi vào `journey_places`, `journey_trip_places` hoặc `journey_photo_places`; cũng không có runner riêng trong `scripts/`.
  4. **Không có migration nào phụ thuộc vào `008`:** Chuỗi `012 -> 016` hoàn toàn độc lập với `008`.
  5. **Tính tương thích DDL:** Nếu sau này người dùng muốn đồng bộ 100% số bảng (`82` bảng) với `scripts/check-full-qa-schema.mjs:14-15`, `008` hoàn toàn additive (`+3` bảng, `+5` FK tới `users`/`trips`/`photos`, `+2` CHECK, 0 DML) và runner QA đã hỗ trợ cờ tùy chọn `--include-008`.
- **Điều chỉnh expected inventory khi hoãn `008`:** `55 + 24 = 79` bảng (thay vì `82` bảng).

---

## 10. Migration 012–016 Results

Thực thi tuần tự trên `127.0.0.1:3307 / personal_site_migration_qa` bằng `scripts/validate-local-migrations-qa.cjs` (trước `--check` -> `--apply` -> sau `--check` xác minh idempotency):

| Migration ID | Filename | Preflight | Execution | Postflight | Data Integrity | Schema Marker | Duration | Final Status |
|---|---|---|---|---|---|---|---:|---|
| **008** | `008_journeystory_maps.sql` | DEFERRED | SKIPPED | N/A | UNCHANGED | NONE_REQUIRED | — | **DEFERRED** |
| **012** | `012_auth_persistence.sql` | PASS | PASS (`5` stmts, `+4` tables, `+1` col `users.email_verified_at`) | PASS (`+1` FK, `+14` CHECK) | PASS (`12/12` preserved) | `auth_persistence_schema_state(1,12,2)` | `267 ms` | **PASS** |
| **013** | `013_auth_session_security.sql` | PASS | PASS (`4` stmts, `ALTER auth_oauth_flows`, `+3` tables) | PASS (`+3` FK, `+5` CHECK, `purpose` has `'reauth'`) | PASS (`12/12` preserved) | `auth_session_security_schema_state(1,13,1)` | `190 ms` | **PASS** |
| **014** | `014_community_connections.sql` | PASS | PASS (`12` stmts, `+12` tables) | PASS (`+24` FK) | PASS (`12/12` preserved) | NONE_REQUIRED | `462 ms` | **PASS** |
| **015** | `015_ai_assistant.sql` | PASS | PASS (`3` stmts, `+3` tables) | PASS (`+2` FK, `+4` CHECK) | PASS (`12/12` preserved) | NONE_REQUIRED | `119 ms` | **PASS** |
| **016** | `016_messenger_enhancements.sql` | PASS | PASS (`3` stmts, `ALTER messages`, `+2` tables) | PASS (`+6` FK incl. `fk_messages_reply_to`, `+1` CHECK) | PASS (`12/12` preserved) | NONE_REQUIRED | `170 ms` | **PASS** |

- **Tổng thời gian thực thi `012 -> 016`:** `1,208 ms` (`0` lỗi).
- **Kiểm tra chạy lại (`--check` sau `--apply`):** Tất cả `012`, `013`, `014`, `015`, `016` trả về **`ALREADY_APPLIED`**; `008` trả về **`DEFERRED`**.
- **SHA-256 các file SQL đã kiểm chứng:**
  - `012_auth_persistence.sql`: `9b669da287d9db46a1f04ad8ebbac8471c9b5edf92eb6ae9e4ecc186c7666579`
  - `013_auth_session_security.sql`: `c0822d5744ee428adeed335a5fa295c34ed993c87b2d25f9ee866ed2d6bdd8b2`
  - `014_community_connections.sql`: `7eeb32bd1d7089a871b08cf6974573c282b137899fa34dd0b99c79f1e39c681f`
  - `015_ai_assistant.sql`: `75a1f2188564fdbbbdc82ed72933bee1132b67ecfd04b3efe1751de0afce818f`
  - `016_messenger_enhancements.sql`: `1eb597c5df0bb60fe97f86dc87ba5933d9c8430e8af25b3dd9d3b0fbdd0ba97d`

---

## 11. Schema Marker Verification

Toàn bộ **`6/6`** singleton schema marker trên QA (`personal_site_migration_qa`) sau migration đều hợp lệ:

| Bảng marker | `singleton_id` | `migration_version` | `application_revision` | Nguồn gốc | Trạng thái |
|---|---:|---:|---:|---|---|
| `blog_foundation_state` | 1 | 6 | N/A | Từ baseline (`006`) | **VERIFIED** |
| `community_schema_state` | 1 | 7 | 3 | Từ baseline (`007`) | **VERIFIED** |
| `discovery_notification_schema_state` | 1 | 9 | 1 | Từ baseline (`009`) | **VERIFIED** |
| `profile_schema_state` | 1 | 10 | 1 | Từ baseline (`010`) | **VERIFIED** |
| `auth_persistence_schema_state` | 1 | 12 | 2 | Ghi bởi QA runner sau postflight `012` | **PASS** |
| `auth_session_security_schema_state` | 1 | 13 | 1 | Ghi bởi QA runner sau postflight `013` | **PASS** |

---

## 12. Migration History Verification

Bảng `schema_migrations` trên QA (`personal_site_migration_qa`) tăng đúng từ **`6` -> `11` dòng**:

- **6 dòng có sẵn từ baseline:** `001_home_settings.sql`, `002_users.sql`, `003_content.sql`, `004_blueprint.sql`, `005_cyber_virtual_ips.mjs`, `007_discovery_community.sql`.
- **5 dòng mới ghi sau postflight PASS:** `012_auth_persistence.sql`, `013_auth_session_security.sql`, `014_community_connections.sql`, `015_ai_assistant.sql`, `016_messenger_enhancements.sql`.
- **4 migration đã có đủ cấu trúc nhưng vẫn chưa có dòng lịch sử (drift lịch sử, giữ tách biệt):** `006_blog_foundation.sql`, `009_discovery_notifications.sql`, `010_discovery_profile.sql`, `011_rivanda_chat.sql` (xem Mục 13C).
- **1 migration hoãn:** `008_journeystory_maps.sql` (`DEFERRED`).

---

## 13. Schema Drift Assessment

Tất cả 3 vấn đề drift được đánh giá tách biệt khỏi chuỗi migration chính `012 -> 016` (không tự ý sửa dữ liệu hay schema drift trên QA cố định hay trên DB chính):

### A. Collation Drift — `home_settings` (`utf8mb4_0900_ai_ci` vs `utf8mb4_unicode_ci`)
- **Phạm vi thực tế:** Chỉ `1/79` bảng (`home_settings`, `1` dòng, `12` cột chuỗi: `site_name`, `badge_text`, `hero_title`, `hero_subtitle`, `cta_label`, `cta_href`, `hero_image`, `instagram_url`, `x_url`, `facebook_url`, `about_text`, `contact_email`) dùng `utf8mb4_0900_ai_ci`. `78/79` bảng còn lại dùng `utf8mb4_unicode_ci`.
- **Đánh giá tác động:**
  - **JOIN / Comparison hiện tại:** `home_settings` có **0** khóa ngoại (`foreignKeyRefs: []`) và **0** phép `JOIN` với bảng khác trong `src/`. Chỉ được gọi bởi [`src/lib/settings.ts`](file:///d:/personal-site/src/lib/settings.ts#L53) (`WHERE id = 1`) và [`src/lib/image-access.ts`](file:///d:/personal-site/src/lib/image-access.ts#L20) (`SELECT 1 FROM home_settings WHERE hero_image = ? UNION ALL ...` — trả về hằng số nguyên `1`, so sánh `hero_image` với bind parameter nên **không** phát sinh `ER_CANT_AGGREGATE_2COLLATIONS`).
  - **Rủi ro tương lai:** Nếu về sau có truy vấn `JOIN` hoặc so sánh trực tiếp cột chuỗi của `home_settings` với bảng `utf8mb4_unicode_ci` mà không chỉ định `COLLATE`, MySQL 8 sẽ báo lỗi `1267 (HY000): Illegal mix of collations`.
  - **Unicode tiếng Việt & Sorting & Unique constraints:** `home_settings` chỉ có `PRIMARY KEY (id)` (không có `UNIQUE` trên cột chuỗi), không dùng cho sắp xếp danh sách. Đổi riêng bảng `home_settings` về `utf8mb4_unicode_ci` an toàn (chỉ 1 dòng), nhưng **không nên đổi collation toàn database**.
- **Khuyến nghị:** Không cần sửa khẩn cấp; có thể tách thành thao tác độc lập (`ALTER TABLE home_settings CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`) ở bước bảo trì sau nếu muốn đồng nhất 100%.

### B. Cyber Virtual IP — `3 users` vs `2 cyber_virtual_ips`
- **Phân tích nguyên nhân (read-only metadata, không PII):**
  - `cyber_ip_allocator`: `id = 1`, `next_slot = 4`.
  - User `34bfe364...` (`admin`, `is_active = 1`, tạo `2026-11-07T08:55:22Z`): đã có IP `168427786` (`10.10.1.10`, slot `0`, cấp `2026-11-09` khi chạy migration 005).
  - User `196a1e64...` (`member`, `is_active = 1`, tạo `2026-11-10T12:31:57Z`): đã có IP `168427787` (`10.10.1.11`, slot `1`, cấp lúc đăng ký).
  - User `a1c03d35...` (`member`, `is_active = 1`, tạo `2026-11-20T07:56:03Z`): **chưa có dòng** trong `cyber_virtual_ips`.
  - `next_slot = 4` cho thấy trước đây đã cấp slot `2` và `3` cho tài khoản đã bị xóa (khi xóa user, [`src/lib/users.ts:448`](file:///d:/personal-site/src/lib/users.ts#L448) xóa dòng `cyber_virtual_ips` nhưng không giảm `next_slot`, nên IP không bao giờ tái sử dụng).
- **Logic cấp IP hiện tại & nguy cơ xung đột:**
  - [`ensureVirtualIp()`](file:///d:/personal-site/src/lib/cyber-ip.ts#L20-L33) tự động cấp IP theo nhu cầu (lazy) khi user truy cập `/cyber-lab/practice` trong transaction có khóa `FOR UPDATE` (`users -> cyber_ip_allocator`).
  - [`scripts/migrate-cyber-ips.mjs::backfill()`](file:///d:/personal-site/scripts/migrate-cyber-ips.mjs#L59-L89) hỗ trợ backfill an toàn, lấy `next = Math.max(previous, highest + 1) = 4` -> `168427790` (`10.10.1.14`), **0 nguy cơ trùng IP**.
- **Thử nghiệm backfill cô lập trên QA (trong transaction + ROLLBACK):**
  - Đã thử chèn IP cho user `a1c03d35...` trên QA (`3307`): cấp thành công slot `4` -> `168427790` (`10.10.1.14`), `cyber_virtual_ips` tăng `2 -> 3`, `next_slot` tăng `4 -> 5`, sau đó `ROLLBACK` sạch về `2` dòng để giữ QA thuần kết quả migration.
- **Khuyến nghị:** Không bắt buộc backfill trước khi chạy `012 -> 016`; hoặc có thể để tự cấp qua `ensureVirtualIp()` khi user vào Cyber Lab, hoặc chạy riêng bước backfill nếu chủ dự án muốn `3/3` user đều có IP sẵn.

### C. Migration History Drift — `006`, `009`, `010`, `011` thiếu dòng trong `schema_migrations`
- **Kiểm chứng đầy đủ hợp đồng cấu trúc & marker trên QA:**
  - `006_blog_foundation.sql`: đủ `5/5` bảng (`blog_foundation_state`, `blog_topics`, `blog_post_details`, `blog_review_events`, `content_rate_buckets`) + marker `blog_foundation_state(1,6)` -> **CONTRACT PASS**.
  - `009_discovery_notifications.sql`: đủ `4/4` cột mới trên `notifications` (`actor_id`, `community_post_id`, `community_comment_id`, `dedupe_key`), đủ `3/3` FK (`fk_notifications_actor`, `fk_notifications_post`, `fk_notifications_comment`), đủ `ck_notifications_discovery`, đủ bảng + marker `discovery_notification_schema_state(1,9,1)` -> **CONTRACT PASS**.
  - `010_discovery_profile.sql`: đủ cột `users.profile_cover_file`, đủ `ck_users_profile_cover`, đủ bảng + marker `profile_schema_state(1,10,1)` -> **CONTRACT PASS**.
  - `011_rivanda_chat.sql`: đủ `4/4` bảng (`conversations`, `conversation_members`, `messages`, `message_attachments`) và `5/5` FK (`fk_conv_members_conv`, `fk_conv_members_user`, `fk_messages_conv`, `fk_messages_sender`, `fk_msg_attach_msg`) -> **CONTRACT PASS**.
- **Khuyến nghị:** **TUYỆT ĐỐI KHÔNG chạy lại DDL** của `006, 009, 010, 011`. Không ghi lịch sử giả. Nếu chủ dự án muốn làm sạch lịch sử `schema_migrations`, chỉ thực hiện qua một script reconciliation riêng sau khi tự kiểm chứng toàn bộ contract và được phê duyệt rõ ràng.

---

## 14. Data Preservation Results

Đối chiếu toàn bộ `55` bảng cũ giữa `baseline-source-pre.json` và `qa-post-mig.json`:

- **Bảng giữ nguyên số dòng chính xác 100%:** `54/54` bảng dữ liệu/nghiệp vụ (`rowCountDiffs = []`), gồm `users=3`, `photos=160`, `posts=17`, `trips=12`, `albums=13`, `messages=3`, `conversations=1`, `community_posts=2`, `notifications=5`, `activity_logs=126`, `cyber_virtual_ips=2`, v.v.
- **Thay đổi duy nhất đã giải thích đầy đủ:**
  - `schema_migrations`: `6 -> 11` (`+5` dòng lịch sử cho `012`–`016`).
  - `auth_persistence_schema_state`: `1` dòng marker `(1,12,2)`.
  - `auth_session_security_schema_state`: `1` dòng marker `(1,13,1)`.
  - `22` bảng mới còn lại: `0` dòng (đúng thiết kế additive không backfill).
- **Tính toàn vẹn cột mới trên dữ liệu cũ:**
  - `users.email_verified_at`: `3/3` dòng cũ giữ `NULL` (legacy/unknown, không ép backfill).
  - `messages.reply_to_message_id`: `3/3` dòng cũ giữ `NULL`.
- **Kiểm tra trùng lặp & bản ghi mồ côi:**
  - `users`: `3` user, `3` email chuẩn hóa duy nhất (`0` duplicate).
  - `orphanCyberIps=0`, `orphanIdentities=0`, `orphanConvMembers=0`, `orphanCommunityPosts=0`, `orphanPosts=0`, `orphanConv=0`, `orphanSender=0`.

---

## 15. Post-Migration Schema Inventory

Trạng thái schema trên `personal_site_migration_qa` (`3307`) sau khi áp dụng `012 -> 016` (hoãn `008`):

| Chỉ số | Trước migration (Baseline) | Sau migration `012 -> 016` (QA) | Thay đổi |
|---|---:|---:|---:|
| Base Tables (100% InnoDB) | 55 | **79** | **+24** |
| Views / Triggers | 0 / 0 | **0 / 0** | 0 |
| Columns | 378 | **565** | **+187** |
| Indexes (distinct / rows) | 151 / 242 | **222 / 360** | **+71 / +118** |
| Foreign Keys (distinct / rows) | 72 / 76 | **108 / 112** | **+36 / +36** |
| CHECK Constraints | 35 | **67** | **+32** |
| `schema_migrations` rows | 6 | **11** | **+5** |
| Singleton Schema Markers | 4 | **6** | **+2** |

**Danh sách `24` bảng mới đã tạo và kiểm chứng trên QA:**
- `012` (4): `auth_registration_sessions`, `auth_rate_limit_buckets`, `auth_oauth_flows`, `auth_persistence_schema_state` (+ cột `users.email_verified_at`).
- `013` (3): `auth_session_registry`, `auth_reauth_grants`, `auth_session_security_schema_state` (+ sửa `auth_oauth_flows.purpose` thêm `'reauth'`).
- `014` (12): `community_privacy_settings`, `community_blocks`, `community_message_reports`, `community_chat_rate_limits`, `stranger_chat_sessions`, `stranger_chat_participants`, `stranger_chat_messages`, `stranger_chat_reports`, `stranger_chat_moderation_rules`, `stranger_chat_violations`, `stranger_chat_penalties`, `stranger_chat_report_evidence`.
- `015` (3): `ai_assistant_settings`, `ai_usage_buckets`, `ai_feedback`.
- `016` (2): `conversation_hidden`, `message_requests` (+ cột `messages.reply_to_message_id` & `fk_messages_reply_to`).

---

## 16. Functional Test Results

Phân tách trung thực giữa unit test, live SQL constraint test trên QA (`3307`), kiểm chứng HTTP/SSR cô lập (`127.0.0.1:3098`), và phần chưa kiểm thử:

| Nhóm / Module | Kiểm thử đã chạy | Trạng thái | Chi tiết & Giới hạn |
|---|---|---|---|
| Migration Runners & Guards (`005`, `007`, `012`, `013`, `015`, QA runner) | `local-migration-qa-runner`, `auth-session-security`, `auth-persistence`, `ai-migration`, `cyber-ip-migration`, `discovery-007-runner`, `discovery-007-recovery` | **PASS** | Toàn bộ test PASS; guard chặn `3306` hoạt động đúng |
| Live SQL Schema & Constraints (`012`–`016` trên QA `3307`, rolled back) | `authPersistence012`, `authSessionSecurity013`, `communityConnections014`, `aiAssistant015`, `messengerEnhancements016` | **PASS (5/5)** | Xác minh marker `12/2`, `13/1`, `purpose='reauth'`, FK `ER_NO_REFERENCED_ROW_2`, CHECK `ER_CHECK_CONSTRAINT_VIOLATED` trên `ai_usage_buckets` & `message_requests` |
| Auth / Session / OTP / Password Reset / Security | `auth-stage1`, `staging-security`, `account-guest-redirect`, `member-delete`, `upgrade`, `db-runtime-guard`, `runtime-isolation` | **PASS (Unit/Mock)** | Gửi email thật (SMTP/Resend/Brevo) & OAuth Google/Facebook thật: **BLOCKED / NOT_TESTED** (vô hiệu hóa để giữ cô lập) |
| Blog & Rich Text Editor | `blog-foundation`, `rich-text-editor` + HTTP `/documents/blog` (`200`) | **PASS (Unit + SSR)** | Chưa bấm tạo/duyệt bài trực tiếp trên trình duyệt QA (`NOT_TESTED` E2E UI) |
| Discovery / Community / Privacy / Stranger Chat | `community-v03`, `stranger-moderation`, `discovery-community`, `discovery-follow`, `discovery-interactions`, `discovery-lifecycle`, `discovery-notifications`, `discovery-ui` + HTTP `/discovery` (`200`), `/api/discovery/privacy` (`401`), `/api/discovery/stranger-chat` (`401`), `/api/community/blocks` (`401`) | **PASS (Unit + SQL + Guard)** | Chưa chạy E2E phiên chat 2 người dùng thật (`NOT_TESTED` E2E) |
| Messenger & Message Requests (`011` + `016`) | SQL probe `016` + HTTP `/api/messages/conversations` (`401`), `/api/messages/requests` (`401`) | **PASS (SQL + Guard)** | Chưa chạy Playwright E2E `e2e-messenger-v05.playwright.cjs` trên QA (`NOT_TESTED`) |
| TheLiems AI (`015`) | `ai-assistant`, `ai-v06-knowledge` + SQL probe `015` + `POST /api/ai/chat` (`403` guard, `AI_ENABLED=false`) | **PASS (Unit + SQL + Guard)** | Gọi API Gemini/OpenAI trả phí: **BLOCKED** (tắt chủ động) |
| Cyber Lab | `cyber-terminal`, `cyber-ip-migration`, `upgrade` (guest guard) + HTTP `/cyber-lab` (`200` SSR) | **PASS (Unit + SSR)** | Lưu ý drift unit test cũ chưa sửa (ngoài phạm vi Phase 2B): `cyber-ip.test.cjs` & `cyber-practice.test.cjs` đã ghi nhận từ Phase 1 |
| Public Pages (Homepage, Founder Profile, JourneyStory, Search, Health) | `founder-profile` + HTTP `/api/health` (`200` `{"status":"ok"}`), `/` (`200`), `/FounderTheLiems` (`200`), `/journeystory` (`200`), `/api/search?q=theliems` (`200`), `/login` (`200`), `/register` (`200`), `/admin` (`200` SSR), `/api/founder/profile` `GET` (`405`) | **PASS (HTTP/SSR/Zero DB Error)** | `stderrHasDbError = false`; không đánh đồng HTTP 200 với kiểm thử E2E UI tương tác đầy đủ. Lưu ý drift unit test cũ ngoài phạm vi Phase 2B (`home-background`, `journeystory-showcase`, `travel-slider`, `content-restructure`, `content-structure-next`, `oauth.test.cjs` đã báo từ Phase 1) |

- **Tổng hợp 28 file unit/migration test đã chạy trong Phase 2B:** **`165 / 165 PASS` (`0 FAIL`, `14.38s`)**.
- **Lưu ý bảo mật:** Các lỗ hổng bảo mật đã biết từ `PROJECT_HANDOVER_AUDIT.md` / `PROJECT_STATUS.md` chỉ được ghi nhận, **chưa vá** trong Phase 2B đúng theo phạm vi.

---

## 17. TypeScript Results

- **Lệnh:** `node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false` tại `D:\personal-site`
- **Kết quả:** **`PASS`** (Exit code `0`, `0` lỗi, `0` cảnh báo).

---

## 18. Main Database Unchanged Verification

Đối chiếu toàn bộ snapshot `baseline-source-pre.json` (trước backup) với `baseline-source-post.json` (sau toàn bộ thao tác Phase 2B và sau khi tắt QA `3307`) trên `127.0.0.1:3306 / personal_site`:

- **`mainDbUnchanged`:** **`true`**
- **`diffs`:** **`[]` (`0` thay đổi)**
- Khớp 100% trên toàn bộ:
  - `tables = 55` (`55/55` InnoDB, `home_settings` giữ nguyên `utf8mb4_0900_ai_ci`)
  - `columns = 378`
  - `indexes = 151` distinct (`242` rows)
  - `fks = 72` distinct (`76` rows)
  - `checks = 35`
  - `schema_migrations = 6`
  - `markers = 4`
  - `exactCounts` của toàn bộ `55` bảng (kể cả `users=3`, `cyber_virtual_ips=2`, `photos=160`, `posts=17`, `messages=3`, `activity_logs=126`).

---

## 19. Git Diff

Trạng thái branch hiện tại: **`demo-v0.1...origin/demo-v0.1`** (HEAD `ecc2922`). Không chạy `git add`, `git commit`, `git push`, `git reset`, `git clean`.

- **`git status --short --branch` sau Phase 2B:**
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
?? scripts/validate-local-migrations-qa.cjs
?? tests/local-migration-qa-runner.test.cjs
```

- **Tóm tắt diff riêng của Phase 2B (`scripts/migrate-auth-013.cjs` và `tests/auth-session-security.test.cjs`):**
  - `scripts/migrate-auth-013.cjs`: `+3 / -2` dòng (sửa `postflight()` kiểm tra chính xác lịch sử `012` và `013` + marker `13/1`; bọc `require.main === module` và export để unit test; giữ nguyên toàn bộ guard cổng `3306`).
  - `tests/auth-session-security.test.cjs`: `+47 / -0` dòng (thêm regression test cho `postflight()` của `013`).
- Thư mục build tạm `.next-full-qa/` được `.gitignore` loại trừ hoàn toàn; **0** database dump, **0** khóa `.dpapi`/`.aes`, **0** credentials xuất hiện trong Git repository.

---

## 20. Files Created or Modified

### Trong `D:\personal-site` (chỉ trong phạm vi migration validation & báo cáo):
1. **Modified:** [`scripts/migrate-auth-013.cjs`](file:///d:/personal-site/scripts/migrate-auth-013.cjs) — vá lỗi `postflight` đếm nhầm `s.history.length !== 1` thành kiểm tra chính xác `012` + `013` và giá trị marker `(1,13,1)`.
2. **Modified:** [`tests/auth-session-security.test.cjs`](file:///d:/personal-site/tests/auth-session-security.test.cjs) — bổ sung unit test xác nhận bản vá `postflight` của `013`.
3. **Created:** [`scripts/validate-local-migrations-qa.cjs`](file:///d:/personal-site/scripts/validate-local-migrations-qa.cjs) — runner QA chuyên dụng kiểm chứng chuỗi `012 -> 016` (tùy chọn `--include-008`), chặn cứng cổng `3306` và database `personal_site`.
4. **Created:** [`tests/local-migration-qa-runner.test.cjs`](file:///d:/personal-site/tests/local-migration-qa-runner.test.cjs) — unit test bảo vệ guard cổng `3306`/allowlist và kiểm tra tính additive của SQL `008`, `012`–`016`.
5. **Created:** [`LOCAL_DATABASE_MIGRATION_QA_REPORT.md`](file:///d:/personal-site/LOCAL_DATABASE_MIGRATION_QA_REPORT.md) — báo cáo hoàn thành Phase 2B (tài liệu này).

### Trong `D:\TheLiems-Backups` (ngoài Git repository):
1. **Created (Verified Backup):** `D:\TheLiems-Backups\local-database-backups\pre-migration-20261223-201308\` (`13` files, `VERIFIED`).
2. **Created (Isolated QA MySQL Datadir — Preserved, Stopped):** `D:\TheLiems-Backups\local-database-qa\mysql-3307-20261223\`.

---

## 21. Remaining Risks

1. **MySQL DDL implicit commit khi áp dụng lên `personal_site` (Step 9):** MySQL không hỗ trợ rollback DDL bằng transaction thông thường. Nếu một bước DDL gặp lỗi giữa chừng trên `personal_site`, phương án khôi phục bắt buộc là dừng ngay và restore từ bản backup `pre-migration-20261223-201308` (đã kiểm chứng) hoặc bản backup mới hơn ngay trước Step 9.
2. **Rủi ro lưu giữ dữ liệu Railway (độc lập, chưa chạm trong Phase 2B):** Railway `TheLiems / staging` vẫn đang `OFFLINE` (`REMOVED` từ `2026-12-23T10:49:19Z` do hết Trial). Chính sách tài liệu Railway nêu thời hạn lưu giữ volume thường khoảng ~30 ngày sau khi hết hạn nhưng **chưa có xác nhận trực tiếp thời hạn xóa chính xác trên tài khoản này** (`UNKNOWN` deadline chính xác). Không tự ý nâng cấp/thanh toán hay sửa Railway trong Phase 2B.
3. **Cảnh báo cấu hình `railway.json` (mốc `2027-01-01`):** Đã xác minh ở Phase 2, giữ nguyên không sửa trong Phase 2B để xử lý riêng ở giai đoạn deployment.
4. **3 Schema/Data Drift hiện có:** `home_settings` (`utf8mb4_0900_ai_ci`), 1 user chưa có `cyber_virtual_ips` (có cơ chế tự cấp an toàn `ensureVirtualIp()`), và thiếu 4 dòng lịch sử `schema_migrations` (`006, 009, 010, 011`). Chưa gây lỗi chặn `012 -> 016`, nên xử lý tách biệt sau nếu cần.
5. **Các lỗi bảo mật và drift unit test cũ:** Đã ghi nhận trong `PROJECT_HANDOVER_AUDIT.md` / `PROJECT_STATUS.md`, cần xử lý ở giai đoạn riêng sau khi hoàn tất nền tảng DB local.

---

## 22. Recommended Production-Local Migration Plan (Steps 9–10)

Chỉ thực hiện sau khi chủ dự án phê duyệt rõ ràng:

1. **Pre-Step 9 (Kiểm tra điều kiện vào):**
   - Đảm bảo không có `next dev` / script nền nào đang ghi vào `127.0.0.1:3306 / personal_site`.
   - Đối chiếu nhanh `personal_site` vẫn khớp baseline `55` bảng (`pre-migration-20261223-201308` vừa tạo và đã `VERIFIED`; tạo thêm snapshot nhanh nếu có bất kỳ thay đổi mới nào).
2. **Step 9 (Áp dụng `012 -> 013 -> 014 -> 015 -> 016` lên `127.0.0.1:3306 / personal_site`):**
   - Sử dụng runner chuyên dụng có xác nhận tường minh (ví dụ tạo một chế độ/script áp dụng local có kiểm tra `ALLOW_LOCAL_PERSONAL_SITE_MIGRATION=explicitly-approved`, xác minh biên nhận backup `BACKUP-MANIFEST.json` có `verified === true`, giữ nguyên guard bảo vệ các runner QA hiện hữu).
   - Chạy đúng thứ tự đã kiểm chứng trên QA: `012` (kèm marker `12/2`) -> `013` (kèm marker `13/1`) -> `014` -> `015` -> `016`.
   - Mặc định **giữ `008` ở trạng thái `DEFERRED`** trừ khi chủ dự án yêu cầu rõ ràng bao gồm `008`.
   - Dừng ngay lập tức nếu có bất kỳ lỗi nào ở preflight, DDL hoặc postflight; tuyệt đối không chạy lại đè trên trạng thái bán phần.
3. **Step 10 (Kiểm tra toàn diện sau migration trên `personal_site`):**
   - Xác minh `79` bảng (100% InnoDB), `565` cột, `108` FK phân biệt, `67` CHECK, `11` dòng `schema_migrations`, `6/6` singleton markers.
   - Xác minh `54/54` bảng dữ liệu hiện có giữ nguyên 100% số dòng (`users=3`, `photos=160`, `posts=17`, `messages=3`, v.v.), `0` bản ghi mồ côi.
   - Chạy `tsc --noEmit`, unit tests, và kiểm tra `localhost` trên `personal_site`.
   - Cập nhật `PROJECT_STATUS.md` và `PROJECT_CONTEXT.md` (chỉ sau khi hoàn tất Step 10), sau đó dừng lại chờ xác nhận commit.
4. **Phương án khôi phục (Rollback / Recovery) nếu Step 9 gặp lỗi:**
   - Dừng ngay mọi kết nối ghi tới `personal_site`.
   - Sử dụng bản backup `VERIFIED` tại `D:\TheLiems-Backups\local-database-backups\pre-migration-20261223-201308\` theo `RESTORE_INSTRUCTIONS.md` (giải mã AES-256-GCM + DPAPI-CurrentUser, xác minh SHA-256, khôi phục vào DB sạch rồi đối chiếu đủ `55` bảng & `55` row counts).

---

## 23. Required User Approvals

Để chuyển sang bước tiếp theo, vui lòng xác nhận rõ từng quyết định sau:

1. **Phê duyệt thực hiện Step 9–10 lên database local chính `127.0.0.1:3306 / personal_site`?** (`Có / Chưa`)
2. **Quyết định với Migration `008` (`008_journeystory_maps.sql`):**
   - *(Khuyến nghị)* Giữ **`DEFERRED`** (chỉ chạy `012 -> 016`, kết quả `79` bảng), **hay**
   - Bao gồm luôn `008` (kết quả `82` bảng để đồng bộ số bảng với `check-full-qa-schema.mjs`)?
3. **Quyết định với 3 vấn đề Drift (làm tách biệt sau Step 10 hoặc bỏ qua lúc này):**
   - Drift A (`home_settings` collation `utf8mb4_0900_ai_ci`): Giữ nguyên hay chuyển sang `utf8mb4_unicode_ci`?
   - Drift B (`1` user chưa có `cyber_virtual_ips`): Để tự cấp qua `ensureVirtualIp()` hay chạy backfill?
   - Drift C (thiếu lịch sử `schema_migrations` cho `006, 009, 010, 011`): Giữ nguyên hay chạy bước đối chiếu ghi nhận lịch sử riêng?
4. **Quyết định về môi trường QA `D:\TheLiems-Backups\local-database-qa\mysql-3307-20261223\`:** Giữ lại để tái kiểm chứng (mặc định hiện tại) hay dọn sau khi hoàn tất Step 10?
5. **Chưa phê duyệt commit / push GitHub / deploy hoặc nâng cấp Railway** ở thời điểm này — toàn bộ thay đổi vẫn nằm an toàn tại local (`D:\personal-site`).
