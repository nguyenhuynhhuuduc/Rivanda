# THELIEMS — PHASE 2: LOCAL DATABASE & DEVELOPMENT READINESS REPORT

- **Ngày thực hiện:** 23/12/2026 (múi giờ +07:00)
- **Workspace chính thức (duy nhất):** `D:\personal-site` (GitHub `nguyenhuynhhuuduc/Rivanda`, nhánh `demo-v0.1`, HEAD `ecc29223c2c6b78e3bd1fadeda18f48490e80658`)
- **Kho sao lưu duy nhất:** `D:\TheLiems-Backups`
- **Thay đổi duy nhất thực hiện trong Phase 2:** Bổ sung `*.aes`, `*.aesgcm`, `*.dpapi` vào `.gitignore` (đã xác minh `git check-ignore`) và tạo báo cáo này (`LOCAL_DATABASE_READINESS_REPORT.md`).
- **Cam kết an toàn:** Không chạy migration, không ghi/xóa dữ liệu DB, không tạo backup/DB test thật, không restore, không sửa code `src/`, không vá lỗi bảo mật, không `git add`/`commit`/`push`, không khởi động/nâng cấp/phát sinh chi phí Railway, không tiết lộ bất kỳ giá trị bí mật nào.

---

## 1. EXECUTIVE SUMMARY

1. **Kiểm toán trực tiếp MySQL local (`127.0.0.1:3306 / personal_site`, MySQL `8.0.46`) — `VERIFIED`:**
   - Database hiện có **`55` bảng**, **`378` cột**, **`72` khóa ngoại** (76 dòng FK), **`35` CHECK constraints**, **`0` views**, **`0` triggers**.
   - **10 migration đã áp dụng:** `001`, `002`, `003`, `004`, `005`, `006`, `007`, `009`, `010`, `011` — tuy nhiên phát hiện **3 điểm Schema/Data Drift thực tế**:
     1. **`SCHEMA_DRIFT` (Collation):** Bảng `home_settings` (12 cột text) đang dùng `utf8mb4_0900_ai_ci` trong khi `54/55` bảng còn lại và database mặc định là `utf8mb4_unicode_ci`.
     2. **`SCHEMA_DRIFT` (Data backfill `005`):** Bảng `users` có **`3` tài khoản**, nhưng `cyber_virtual_ips` chỉ có **`2` bản ghi** (`1` user local chưa có Virtual IP!).
     3. **`SCHEMA_DRIFT` (Lịch sử `schema_migrations`):** Bảng `schema_migrations` chỉ ghi `6` dòng (`001–005`, `007`); các migration `006`, `009`, `010`, `011` đã tồn tại đầy đủ cấu trúc/marker nhưng **không có dòng ghi nhận trong `schema_migrations`**.
   - **6 migration còn thiếu (`NOT_APPLIED`, `0` tàn dư một phần):** `008` (3 bảng), `012` (1 cột `users.email_verified_at` + 4 bảng), `013` (1 sửa `auth_oauth_flows` + 3 bảng), `014` (12 bảng), `015` (3 bảng), `016` (1 cột `messages.reply_to_message_id` + 2 bảng) → tổng cộng thiếu **`27` bảng** và **`2` cột** trên bảng hiện có.
   - **Cảnh báo quan trọng khi áp dụng sau này:** Không có runner `scripts/migrate-*.cjs` nào chạy thẳng được vào cổng `3306 / personal_site` (đều bị khóa QA/Railway staging), **`012` & `013` không chứa câu lệnh `INSERT` marker vào bảng `*_schema_state`**, và **`scripts/migrate-auth-013.cjs:12,14` có lỗi postflight** (kỳ vọng `history.length === 1` dù truy vấn cả `012` và `013`).

2. **Bổ sung `.gitignore` & Kiểm tra Working Tree — `PASS`:**
   - Đã thêm `*.aes`, `*.aesgcm`, `*.dpapi` vào `.gitignore` (dòng 51–53). Kiểm chứng `git check-ignore -v` đạt **19/19 mẫu nhạy cảm `IGNORED`** và **10/10 file source/migration/template `TRACKABLE`**.
   - Quét `git ls-files`: **`0` file bí mật bị Git track từ trước**.

3. **Xác minh Railway Data Retention & `railway.json` — `VERIFIED`:**
   - **Chính sách chính thức Railway (`docs.railway.com`, kiểm tra 23/12/2026):** Khi hết Trial, dịch vụ tự dừng; Persistent Volume thường có **cửa sổ lưu giữ 30 ngày** từ lúc ngưng hoạt động, và **Railway KHÔNG cung cấp công cụ tải/export miễn phí khi tài khoản hết hạn**.
   - **Chi phí tối thiểu cứu dữ liệu:** Gói `Free` giới hạn **tối đa 1 volume / project** và `0,5 GB` RAM, trong khi `TheLiems` có **2 volumes** (`343,84 MB` uploads + `171,61 MB` MySQL) và MySQL đặt `--innodb-buffer-pool-size=1G`. Do đó gói **Hobby (`$5/tháng`, kèm `$5` usage credit)** là phương án tối thiểu để khởi động lại dịch vụ và kéo bản backup giai đoạn `06/12–23/12/2026`.
   - **Cảnh báo `railway.json` ngày `01/01/2027` LÀ CHÍNH XÁC (`VERIFIED`):** Tài liệu chính thức Railway xác nhận `railway.json`/`railway.toml` ngừng hoạt động hoàn toàn vào **`01/01/2027`** (còn **9 ngày**), thay bằng Railway IaC (`.railway/railway.ts`).

---

## 2. LOCAL DATABASE INVENTORY (`VERIFIED` — READ-ONLY 23/12/2026)

| Thuộc tính | Giá trị xác minh từ `personal_site` |
|---|---|
| **Host / Port / DB** | `127.0.0.1` / `3306` / `personal_site` |
| **MySQL Version** | `8.0.46` (`@@time_zone = SYSTEM`) |
| **DB Charset / Collation** | `utf8mb4` / `utf8mb4_unicode_ci` |
| **SQL Mode** | `IGNORE_SPACE, ONLY_FULL_GROUP_BY, STRICT_TRANS_TABLES, NO_ZERO_IN_DATE, NO_ZERO_DATE, ERROR_FOR_DIVISION_BY_ZERO, NO_ENGINE_SUBSTITUTION` |
| **Tổng cấu trúc** | **`55` base tables** (100% `InnoDB`), **`378` columns**, **`72` foreign keys**, **`35` CHECK constraints**, **`0` views**, **`0` triggers** |
| **Collation phân bố** | `54` bảng `utf8mb4_unicode_ci`; **`1` bảng (`home_settings`, 12 cột text) `utf8mb4_0900_ai_ci`** |
| **Công cụ CLI sẵn có trên máy** | `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe` (chưa thêm vào hệ thống `PATH`) |

### Thống kê bảng có dữ liệu (exact `COUNT(*)`, không chứa dữ liệu nhạy cảm)
- **Nội dung chính:** `photos` (`160`), `album_photos` (`160`), `photo_tags` (`308`), `trips` (`12`), `albums` (`13`), `posts` (`17` — gồm `0` blog và `17` Cyber Lab), `post_tags` (`42`), `tags` (`38`), `blog_topics` (`5`), `community_topics` (`3`), `home_sections` (`6`), `home_settings` (`1`).
- **Người dùng & cộng đồng:** `users` (`3`), `cyber_virtual_ips` (`2` ⚠️ thiếu 1 so với `users`), `cyber_ip_allocator` (`1`), `follows` (`2`), `community_posts` (`2`), `community_comments` (`3`), `community_likes` (`1`), `community_saves` (`1`), `community_review_events` (`17`), `community_rate_buckets` (`9`), `conversations` (`1`), `conversation_members` (`2`), `messages` (`3`), `notifications` (`5`), `activity_logs` (`126`), `login_attempts` (`1`).
- **Marker & Lịch sử:** `schema_migrations` (`6` dòng), `blog_foundation_state` (`1`), `community_schema_state` (`1`), `discovery_notification_schema_state` (`1`), `profile_schema_state` (`1`). *(22 bảng còn lại có `0` dòng.)*

### Kiểm tra tương thích dữ liệu hiện có trước khi migrate (`PASS`)
- `users`: `3` bản ghi, `distinctNormEmails = 3`, `nonNormEmails = 0` → không trùng email chuẩn hóa, tương thích hoàn toàn với `012` (`email_verified_at NULL`) và FKs của `013`/`014`/`015`/`016`.
- `messages`: `3` bản ghi / `1` hội thoại → tương thích hoàn toàn với `016` (`ADD COLUMN reply_to_message_id CHAR(36) NULL` + self-FK `ON DELETE SET NULL`).
- `posts` (`type='blog'`): `0` bản ghi, `blog_post_details`: `0` bản ghi → đồng nhất.

---

## 3. MIGRATION AUDIT `001`–`016` (`VERIFIED`)

| ID | File / Nguồn | Trạng thái trên Local | Bằng chứng đối chiếu trực tiếp DB |
|---|---|---|---|
| **001** | `sql/001_home_settings.sql` | **`SCHEMA_DRIFT`** | Bảng `home_settings` đủ cột/CHECK/1 dòng, ghi trong `schema_migrations` (`2026-11-07`), nhưng **table & 12 cột text dùng `utf8mb4_0900_ai_ci`** thay vì `utf8mb4_unicode_ci`. |
| **002** | `sql/002_users.sql` | **`APPLIED`** | Đủ `users`, `user_identities`, `login_attempts`, `uq_users_email`, FK CASCADE, `utf8mb4_unicode_ci`, ghi `schema_migrations`. |
| **003** | `sql/003_content.sql` | **`APPLIED`** | Đủ 11 bảng, cột, PK/UNIQUE/FK, `utf8mb4_unicode_ci`, ghi `schema_migrations`. |
| **004** | `sql/004_blueprint.sql` | **`APPLIED`** | Đủ 12 bảng mới + 6 bảng đã ALTER; xác nhận `photos.is_published` đã DROP (`false`), enum `users.role` (4 role), `photos.status` (5 trạng thái), `posts.section` (5 mục), `documents.kind` (3 loại) khớp 100%, ghi `schema_migrations`. |
| **005** | `scripts/migrate-cyber-ips.mjs` | **`SCHEMA_DRIFT`** | Đủ 2 bảng `cyber_ip_allocator`, `cyber_virtual_ips` + CHECK/FK + ghi `schema_migrations` (`005_cyber_virtual_ips.mjs`), nhưng **lệch dữ liệu backfill: `users = 3` vs `cyber_virtual_ips = 2`**. |
| **006** | `sql/planned/006_blog_foundation.sql` | **`APPLIED`** *(thiếu dòng `schema_migrations`)* | Đủ 5 bảng, 6 FK, 6 CHECK, 5 `blog_topics`, marker `blog_foundation_state (1, 6, 2026-11-26)`. Không có dòng trong `schema_migrations` (bản SQL không chèn). |
| **007** | `sql/planned/007_discovery_community.sql` | **`APPLIED`** | Đủ 14/14 bảng, **26/26 FK**, **21/21 CHECK** khớp `007_discovery_contract.json`, 3 `community_topics`, marker `community_schema_state (1, 7, 3)`, ghi `schema_migrations`. |
| **008** | `sql/planned/008_journeystory_maps.sql` | **`NOT_APPLIED`** | `0/3` bảng (`journey_places`, `journey_trip_places`, `journey_photo_places`). |
| **009** | `sql/planned/009_discovery_notifications.sql` | **`APPLIED`** *(thiếu dòng `schema_migrations`)* | Đủ 4 cột mới trên `notifications`, `uq_notifications_dedupe`, 3 FK mới, `ck_notifications_discovery`, marker `discovery_notification_schema_state (1, 9, 1)`. |
| **010** | `sql/planned/010_discovery_profile.sql` | **`APPLIED`** *(thiếu dòng `schema_migrations`)* | Đủ `users.profile_cover_file VARCHAR(80) NULL`, `ck_users_profile_cover`, marker `profile_schema_state (1, 10, 1)`. |
| **011** | `sql/planned/011_rivanda_chat.sql` | **`APPLIED`** *(thiếu dòng `schema_migrations`)* | Đủ 4 bảng (`conversations`, `conversation_members`, `messages`, `message_attachments`), 5 FK, indexes đầy đủ (`1` conv, `3` messages). |
| **012** | `sql/planned/012_auth_persistence.sql` | **`NOT_APPLIED`** | `0/4` bảng + cột `users.email_verified_at` chưa tồn tại (`null`). |
| **013** | `sql/planned/013_auth_session_security.sql` | **`NOT_APPLIED`** | `0/3` bảng (phụ thuộc trực tiếp `012`). |
| **014** | `sql/planned/014_community_connections.sql` | **`NOT_APPLIED`** | `0/12` bảng (Privacy, Blocks, DM Message Reports, Chat Rate Limits, 8 bảng Stranger Chat). |
| **015** | `sql/planned/015_ai_assistant.sql` | **`NOT_APPLIED`** | `0/3` bảng (`ai_assistant_settings`, `ai_usage_buckets`, `ai_feedback`). |
| **016** | `sql/planned/016_messenger_enhancements.sql` | **`NOT_APPLIED`** | `0/2` bảng (`conversation_hidden`, `message_requests`) + `messages.reply_to_message_id` chưa tồn tại (`false`). |

---

## 4. MISSING TABLES AND COLUMNS (SO VỚI FULL SCHEMA `001`–`016`)

- **Tổng còn thiếu trên local `personal_site`:** **`27` bảng** + **`2` cột mới** + **`1` mở rộng ENUM/CHECK (`013` trên `012`)**.

| Migration | Bảng / Cột còn thiếu | Số lượng |
|---|---|---|
| **008** | `journey_places`, `journey_trip_places`, `journey_photo_places` | 3 bảng |
| **012** | `users.email_verified_at` (`DATETIME(6) NULL`) + `auth_registration_sessions`, `auth_rate_limit_buckets`, `auth_oauth_flows`, `auth_persistence_schema_state` *(+ marker `(1,12,2)`)* | 1 cột + 4 bảng |
| **013** | Mở rộng `auth_oauth_flows.purpose` (`reauth`) & `ck_auth_oauth_binding` + `auth_session_registry`, `auth_reauth_grants`, `auth_session_security_schema_state` *(+ marker `(1,13,1)`)* | 1 ALTER + 3 bảng |
| **014** | `community_privacy_settings`, `community_blocks`, `community_message_reports`, `community_chat_rate_limits`, `stranger_chat_sessions`, `stranger_chat_participants`, `stranger_chat_messages`, `stranger_chat_reports`, `stranger_chat_moderation_rules`, `stranger_chat_violations`, `stranger_chat_penalties`, `stranger_chat_report_evidence` | 12 bảng |
| **015** | `ai_assistant_settings`, `ai_usage_buckets`, `ai_feedback` | 3 bảng |
| **016** | `messages.reply_to_message_id` (`CHAR(36) NULL` + index + self-FK) + `conversation_hidden`, `message_requests` | 1 cột + 2 bảng |

---

## 5. SCHEMA DRIFT ANALYSIS (`VERIFIED`)

1. **Drift 1 — Collation bảng `home_settings` (`utf8mb4_0900_ai_ci` vs `utf8mb4_unicode_ci`):**
   - Nguyên nhân: `001_home_settings.sql` tạo `home_settings` không khai báo `COLLATE utf8mb4_unicode_ci` tường minh; nếu database tồn tại trước đó với collation mặc định MySQL 8 (`utf8mb4_0900_ai_ci`), bảng nhận collation đó.
   - Tác động: Thấp (không có FK nối tới `home_settings`). Chưa cần ALTER ngay nhưng cần ghi nhận tránh lỗi `Illegal mix of collations` nếu tương lai join chuỗi với `home_settings`.
2. **Drift 2 — Thiếu 1 dòng `cyber_virtual_ips` cho 1/3 user local:**
   - Nguyên nhân: `users = 3` nhưng `cyber_virtual_ips = 2`. Có thể 1 user local được tạo trực tiếp hoặc trước khi logic cấp IP chạy ổn định.
   - Tác động: Tài khoản chưa có IP sẽ không khởi động được Cyber Lab Practice nếu server không tự cấp bù khi Start. Cần kiểm tra read-only/xử lý có kiểm soát sau khi phê duyệt.
3. **Drift 3 — Lệch lịch sử `schema_migrations` (`6` dòng thay vì `10`):**
   - `006`, `009`, `010`, `011` đã chạy DDL nhưng không ghi vào `schema_migrations`. Không được chạy lại `006`/`009`/`010` vì chúng **không idempotent** (sẽ báo lỗi `ER_TABLE_EXISTS_ERROR` / `ER_DUP_FIELDNAME`).
4. **Lý do `008` chưa được áp dụng trong khi `009–011` đã áp dụng (`VERIFIED`):**
   - `008_journeystory_maps.sql` là bản nháp thiết kế sớm ngày 09/11/2026 (`PROPOSED / NOT APPLIED`), được xếp **cuối cùng** trong lộ trình `CONTENT_RESTRUCTURE_PLAN.md:185–190`.
   - Trong code chỉ mới triển khai đầu đọc tự thoái lui an toàn (`src/lib/journeystory-read.ts:18-34` — kiểm `information_schema.COLUMNS` và trả rỗng nếu bảng chưa có), **chưa hề có Admin CRUD hay câu lệnh ghi nào**.
   - Các migration `009` (`notifications`), `010` (`profile_cover_file`) và `011` (`chat`) đều độc lập hoàn toàn, **không phụ thuộc `008`**, nên đã được áp dụng thẳng lên `personal_site` khi phát triển Discovery & Messenger.

---

## 6. FEATURE IMPACT MATRIX (22 MODULES — PHÂN ĐỊNH LOCAL READINESS)

> **Lưu ý:** Không đánh đồng HTTP `200 OK` (đã probe ở Phase 1) với `READY` đã kiểm thử toàn diện; các luồng chưa test end-to-end trên local được phân biệt rõ `NOT_TESTED` / `PARTIAL` / `BLOCKED` / `BROKEN`.

| # | Module | Trạng thái Local | Bảng DB & Migration phụ thuộc | Thiếu trên Local DB | Phụ thuộc ngoài | Hoạt động được Local / Chưa hoạt động / Lỗi tiềm ẩn |
|---|---|---|---|---|---|---|
| 1 | **Homepage** | **`READY`** *(UI chưa test tương tác đầy đủ)* | `home_settings`, `home_sections`, `trips`, `photos`, `posts`, `documents` (`001–004`) | Không | Không | Render đầy đủ (`200 OK`); 7 test cũ `TravelShowcase` đang FAIL do thiếu prop `locale`. |
| 2 | **Founder Profile** | **`READY`** | `home_settings` + `uploads/founder-profile/profile.json` | Không | Không | Render `200 OK` (`HuuDuc Nguyen`); chỉnh sửa Admin cần đăng nhập admin local (`NOT_TESTED` ghi đĩa). |
| 3 | **JourneyStory** | **`PARTIAL`** | `trips`, `photos`, `albums`, `collections`, `status_updates` (`003–004`) + tùy chọn `008` | `008` (3 bảng Maps) | Không | Gallery/Collections/Lightbox hoạt động (`200 OK`); phần Google Maps links (`008`) tự ẩn vì thiếu bảng & chưa có Admin CRUD. |
| 4 | **Blog** | **`READY`** *(lỗi UX nhỏ)* | `posts`, `tags`, `post_tags`, `bookmarks`, 5 bảng `006` | Không | Không | Đủ schema `006`; `BlogEditor.tsx:21` còn `required` trên `topicId` chặn lưu nháp không chủ đề. |
| 5 | **Rich Text Editor** | **`NOT_TESTED`** *(schema sẵn sàng)* | Đọc `posts` (`003`) + `uploads/editor-images/` | Không | Không | Đủ DB; chưa kiểm thử upload/resize ảnh trực tiếp trên localhost trong Phase 2. |
| 6 | **Discovery Community** | **`PARTIAL`** | 14 bảng `007`, `notifications` (`009`), `community_blocks` (`014`) | `community_blocks` (`014`) | Không | Feed/post/comment/like/save/follow đủ schema (`200 OK`); **chức năng Block bị khóa** vì thiếu `community_blocks` (`014`). |
| 7 | **Messenger** | **`PARTIAL`** | 4 bảng `011` + `014` (`reports`/`rate`) + `016` (`reply`/`hidden`/`requests`) | `014` (2 bảng), `016` (1 cột + 2 bảng) | Không | Chat 1-1 cơ bản đủ bảng (`011`); **thiếu reply tin nhắn, ẩn hội thoại, báo cáo tin nhắn** vì thiếu `014`/`016`. |
| 8 | **Stranger Chat** | **`BLOCKED`** *(+ **`BROKEN`** trong code)* | 8 bảng `stranger_chat_*` + `community_blocks` (`014`) | Toàn bộ `014` (12 bảng) | Không | **Không chạy được trên local** vì thiếu bảng `014`; ngay cả khi có bảng vẫn có lỗi Critical bypass moderation & lỗi 400 khi report. |
| 9 | **Message Requests** | **`BLOCKED`** *(+ **`BROKEN`** trong code)* | `message_requests` (`016`), `community_blocks` (`014`) | `016`, `014` | Không | **Chưa chạy được trên local** vì thiếu `016`; code còn lỗi block bypass (`chat/store.ts:780,795`). |
| 10 | **TheLiems AI** | **`BLOCKED`** *(+ lỗi quota trong code)* | `ai_assistant_settings`, `ai_usage_buckets`, `ai_feedback` (`015`) | `015` (3 bảng — có fallback env/RAM) | **Gemini / OpenAI API** | Bị tắt trên local (`AI_ENABLED` chưa đặt & thiếu API key); bảng `015` chưa có nên `/admin/ai` không lưu DB; code còn lỗi không chặn vượt quota. |
| 11 | **Cyber Lab** | **`PARTIAL`** | `posts`, `bookmarks`, `cyber_ip_allocator`, `cyber_virtual_ips` (`005`) | Thiếu 1 dòng IP cho 1/3 user local | Không *(Simulator RAM)*; Linux thật chưa làm | Kho bài viết & Kali Simulator sẵn sàng schema; **1 user local thiếu IP** cần kiểm tra; chưa có Linux microVM thật. |
| 12 | **Authentication** | **`READY`** *(email/pass local)* | `users`, `login_attempts` (`002`) + tùy chọn `012` | `012` (cờ `AUTH_PERSISTENCE=mysql` đang tắt) | Không (login mật khẩu) | Login email/mật khẩu hoạt động độc lập; rate limit/OTP rơi về RAM/legacy `login_attempts`. |
| 13 | **Google / Facebook OAuth** | **`BLOCKED`** *(external)* | `users`, `user_identities` (`002`), tùy chọn `auth_oauth_flows` (`012`/`013`) | `012`, `013` (tùy chọn) | **Google / Meta OAuth** | Google có key ở `.env.local` nhưng cần Internet & callback khớp; Facebook `EMPTY`; code còn lỗi cookie `"session"` trên QA & CSRF `/account/security`. |
| 14 | **Email OTP** | **`BLOCKED`** *(chưa cấu hình mail)* | `auth_registration_sessions` (`012`) hoặc RAM fallback | `012` (tùy chọn) | **SMTP / Brevo / Resend** | `.env.local` chưa cấu hình mail provider (`SMTP_HOST` rỗng, chưa đặt `EMAIL_PROVIDER`) → đăng ký gửi OTP bị khóa an toàn trên local. |
| 15 | **Password Reset** | **`BLOCKED`** *(chưa cấu hình mail)* | `password_reset_tokens` (`004`), tùy chọn `012` | Không bắt buộc | **SMTP / Brevo / Resend** | Bị khóa an toàn trên local do chưa cấu hình mail provider. |
| 16 | **User Privacy** | **`BLOCKED`** *(+ **`BROKEN`** trong code)* | `community_privacy_settings`, `community_blocks` (`014`) | Toàn bộ `014` | Không | **Không chạy được trên local** vì thiếu `014`; code cũng chưa gắn link `/account/privacy` và chưa enforce `profileVisibility`. |
| 17 | **User Account** | **`PARTIAL`** | `users` (`profile_cover_file` `010`), `collections`, `bookmarks`, `notifications` (`009`), tùy chọn `013` | `013` (Session Registry), `014` (Privacy) | OAuth/Mail cho 1 số luồng | Hồ sơ, avatar, cover, saved, collections, blog của tôi đủ DB; quản lý thiết bị/phiên cần `013` + bật `AUTH_SESSION_REGISTRY=mysql`. |
| 18 | **Admin Dashboard** | **`READY`** *(1 số mục con thiếu DB)* | Tổng hợp `001–004`, `activity_logs`, `waitlist` | `014` (Stranger Chat), `015` (AI DB) | Không | Dashboard thống kê chính đủ DB; `/admin/stranger-chat` sẽ **lỗi 500** khi thiếu `014` (API không có `try/catch` schema guard!); xóa member đang bị khóa. |
| 19 | **Moderation** | **`PARTIAL`** | `photos`, `reports`, `comments` (`004`), `blog_review_events` (`006`), `community_reports` (`007`), `stranger_chat_reports` (`014`) | `014` (Stranger Chat & DM reports) | Không | Duyệt ảnh, blog, discovery posts đủ DB; Stranger Chat moderation thiếu `014` và lỗi 403 với Moderator. |
| 20 | **Media Upload** | **`READY`** *(chưa test ghi)* | `photos`, `documents`, `community_media`, `message_attachments` + `./uploads/` | Không | Không | `./uploads` có `277,2 MB`; lưu ý `.discovery-storage.json` ràng buộc `@@server_uuid`. |
| 21 | **Localization VI/EN** | **`PARTIAL`** | Không phụ thuộc DB (cookie `theliems_locale`) | Không | Không | Hoạt động local, nhưng nhiều trang còn hardcode tiếng Việt; `i18n.ts:416` thiếu fallback khi `language` undefined. |
| 22 | **Light / Dark Mode** | **`READY`** | Không phụ thuộc DB (`localStorage`) | Không | Không | Hoạt động hoàn toàn độc lập trên local. |

---

## 7. MIGRATION RISK ASSESSMENT (6 MIGRATION CÒN THIẾU)

> **Quy tắc chung MySQL 8.0:** Mọi lệnh `CREATE TABLE` / `ALTER TABLE` đều **implicit-commit** từng câu lệnh; không thể rollback DDL bằng `ROLLBACK`. Chỉ khôi phục an toàn bằng **restore từ full backup**.

| ID | Filename | Purpose | Trạng thái | Dependencies thực tế | Schema Changes | Data Changes / Marker | Risk | Thứ tự chạy đề xuất | Verification Method | Recovery Method |
|---|---|---|---|---|---|---|---|---|---|---|
| **008** | `sql/planned/008_journeystory_maps.sql` | Bảng lưu liên kết Google Maps cho JourneyStory | `NOT_APPLIED` | `002` (`users`), `003` (`trips`, `photos`) | 3 `CREATE TABLE` (không `IF NOT EXISTS`), 5 FK, 2 CHECK | Không DML; không marker | **LOW** | **1** *(hoặc tùy chọn để sau nếu chưa làm Admin UI)* | Kiểm `3` bảng, `5` FK, `2` CHECK trong `INFORMATION_SCHEMA` | Restore DB backup (hoặc `DROP` 3 bảng rỗng nếu mới tạo lỗi) |
| **012** | `sql/planned/012_auth_persistence.sql` | Persistent OTP, rate-limit, OAuth flow, `users.email_verified_at` | `NOT_APPLIED` | `002` (`users`) | `ALTER TABLE users ADD COLUMN email_verified_at` + 4 `CREATE TABLE` (không `IF NOT EXISTS`), 1 FK (`RESTRICT`), 14 CHECK | **SQL không chèn marker!** Bắt buộc chèn `(1, 12, 2)` vào `auth_persistence_schema_state` + ghi `schema_migrations` | **MEDIUM** | **2** *(bắt buộc trước `013`)* | Kiểm cột `users.email_verified_at`, 4 bảng, 1 FK, 14 CHECK, marker `12/2`, 3 dòng `users` giữ nguyên | Restore full backup (DDL `ALTER users` không rollback được) |
| **013** | `sql/planned/013_auth_session_security.sql` | Session Registry, Re-auth Grants, mở rộng `auth_oauth_flows` | `NOT_APPLIED` | **`012` rev 2**, `002` (`users`) | `ALTER TABLE auth_oauth_flows` (`DROP CHECK`, `MODIFY ENUM`, `ADD CHECK`) + 3 `CREATE TABLE`, 3 FK, 5 CHECK | **SQL không chèn marker!** Bắt buộc chèn `(1, 13, 1)` vào `auth_session_security_schema_state` + ghi `schema_migrations` *(không dùng `migrate-auth-013.cjs` nguyên trạng vì lỗi postflight dòng 12–14!)* | **MEDIUM** | **3** *(ngay sau `012`)* | Kiểm `auth_oauth_flows.purpose` có `'reauth'`, 3 bảng, 3 FK, 5 CHECK, marker `13/1` | Restore full backup |
| **014** | `sql/planned/014_community_connections.sql` | Privacy, Blocks, DM Message Reports, Chat Rate Limits, Stranger Chat | `NOT_APPLIED` | `002` (`users`), **`011`** (`messages` — đã có) | 12 `CREATE TABLE IF NOT EXISTS`, 24 FK, 8 CHECK | Không DML; ghi `schema_migrations` sau postflight | **LOW** | **4** | Kiểm đủ 12 bảng, 24 FK, 8 CHECK, `communityPrivacySchemaReady()` & `strangerChatSchemaReady()` | Restore full backup |
| **015** | `sql/planned/015_ai_assistant.sql` | Cài đặt DB TheLiems AI, quota buckets, feedback | `NOT_APPLIED` | `002` (`users`) | 3 `CREATE TABLE` (không `IF NOT EXISTS`), 2 FK, 4 CHECK | Không DML; ghi `schema_migrations` sau postflight | **LOW** | **5** | Kiểm 3 bảng, 2 FK, 4 CHECK, `getAiConfig().settingsAvailable === true` | Restore full backup |
| **016** | `sql/planned/016_messenger_enhancements.sql` | Reply tin nhắn, ẩn hội thoại, message requests | `NOT_APPLIED` | `002` (`users`), **`011`** (`conversations`, `messages` — đã có) | `ALTER TABLE messages ADD COLUMN reply_to_message_id` + index + self-FK + 2 `CREATE TABLE` (không `IF NOT EXISTS`), tổng 5 FK | Không DML; ghi `schema_migrations` sau postflight | **MEDIUM** | **6** | Kiểm cột `messages.reply_to_message_id` (`NULL` trên 3 dòng cũ), 2 bảng mới, 5 FK, `messengerEnhancementsReady() === true` | Restore full backup (DDL `ALTER messages` không rollback được) |

---

## 8. DATABASE BACKUP PLAN (KẾ HOẠCH — CHƯA THỰC THI)

- **Kiểm tra script sẵn có:** Không có script `mysqldump` độc lập trong `scripts/` (`migrate-discovery-007.cjs` chỉ xác minh backup đã tồn tại). Công cụ chính thức sẵn có trên máy: `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe`.
- **Vị trí lưu chính thức khi được phê duyệt:**
  `D:\TheLiems-Backups\local-database-backups\pre-migration-<YYYYMMDD-HHMMSS>\`
- **Các thành phần bắt buộc của gói backup:**
  1. `personal_site.full.sql` — Full dump nhất quán (`--single-transaction --routines --triggers --events --hex-blob --set-gtid-purged=OFF --default-character-set=utf8mb4`).
  2. `personal_site.schema.sql` — Schema-only dump (`--no-data`).
  3. `inventory-tables.json`, `inventory-row-counts.json`, `inventory-foreign-keys.json`, `inventory-migrations.json` (ghi rõ MySQL version `8.0.46`, 55 bảng, 72 FK, 378 cột, row counts — **không chứa email/hash/secret**).
  4. `BACKUP-MANIFEST.json` & `CHECKSUMS.sha256` (SHA-256 toàn bộ file).
  5. `RESTORE_INSTRUCTIONS.md` (lệnh khôi phục cụ thể, rõ ràng).
- **Phương án mã hóa đề xuất (nhất quán với `D:\TheLiems-Backups`):**
  - Mặc định cho bản local backup chứa dữ liệu test/dev: nén gzip + mã hóa `AES-256-GCM` (`personal_site.full.sql.gz.aes`) kèm khóa bảo vệ theo chuẩn dự án (hoặc giữ khóa bằng passphrase độc lập thay vì chỉ phụ thuộc Windows DPAPI `CurrentUser` để tránh mất khả năng giải mã khi đổi máy/Windows user), xóa file `.sql` plaintext tạm sau khi xác minh SHA-256. Không ghi mật khẩu/credential vào manifest, log hay báo cáo.

---

## 9. ISOLATED RESTORE TEST PLAN (KẾ HOẠCH — CHƯA THỰC THI)

1. Tạo database test hoàn toàn cô lập (ví dụ `personal_site_mig_test_20261223`, hoặc trên một instance MySQL cổng riêng tách biệt với `personal_site`) — **không bao giờ restore đè vào `personal_site`**.
2. Giải mã (nếu mã hóa) vào luồng/bộ nhớ hoặc file tạm cô lập, kiểm tra SHA-256 khớp `CHECKSUMS.sha256`, nạp vào DB test.
3. Đối chiếu tự động DB test vs `personal_site`:
   - `tableCount === 55`, `columnCount === 378`, `distinctFks === 72`, `checks === 35`.
   - Exact row counts khớp 100% trên toàn bộ `55/55` bảng (`photos=160`, `posts=17`, `users=3`, `messages=3`, `activity_logs=126`, v.v.).
4. Ghi nhận `restoreTest: PASS` trước khi bước sang chạy thử migration trên DB test.

---

## 10. SAFE MIGRATION EXECUTION PLAN (10 BƯỚC — CHƯA THỰC THI)

1. **STEP 1 — Xác minh đúng MySQL local:** Kiểm `@@hostname`, `@@port = 3306`, `DATABASE() = 'personal_site'`, `@@version = '8.0.46'`, xác nhận dev server Next.js đang tắt (không có writer).
2. **STEP 2 — Backup toàn bộ `personal_site`:** Chạy quy trình Mục 8 vào `D:\TheLiems-Backups\local-database-backups\pre-migration-<timestamp>\`.
3. **STEP 3 — Kiểm chứng SHA-256 & khả năng đọc:** Đối chiếu `CHECKSUMS.sha256`, đọc thử đầu/cuối dump (`-- Dump completed`).
4. **STEP 4 — Restore vào DB test cô lập:** Thực hiện Mục 9, xác nhận khớp `55` bảng / `72` FK / toàn bộ row counts.
5. **STEP 5 — Chạy thử 6 migration thiếu trên DB test:** Áp dụng theo thứ tự phụ thuộc **`008` → `012` (+ marker `12/2`) → `013` (+ marker `13/1`) → `014` → `015` → `016`**, ghi đầy đủ `schema_migrations` và dừng ngay nếu bất kỳ statement nào lỗi.
6. **STEP 6 — Kiểm tra schema, row counts & constraints trên DB test:** Xác nhận đạt **`82` bảng** (`55 + 27`), tăng đủ FK (`+40` FK → `112` FK), marker `006`, `007/3`, `009/1`, `010/1`, `012/2`, `013/1` đầy đủ, không mất/thay đổi dữ liệu cũ (`users=3`, `photos=160`, `posts=17`, `messages=3`).
7. **STEP 7 — Kiểm tra chức năng & regression trên DB test:** Chạy `tsc` + bộ test liên quan + smoke test cục bộ trỏ vào DB test (không chạm `personal_site`).
8. **STEP 8 — Báo cáo kết quả & DỪNG chờ phê duyệt:** Trình toàn bộ log, diff schema, kết quả test để chủ dự án quyết định.
9. **STEP 9 — Áp dụng vào `personal_site` (chỉ sau khi phê duyệt):** Dừng mọi tiến trình đọc/ghi `personal_site`, chạy đúng quy trình đã kiểm chứng ở Step 5.
10. **STEP 10 — Kiểm tra toàn diện sau migration:** Xác minh lại toàn bộ bảng/cột/FK/CHECK/row counts trên `personal_site`, xóa DB test tạm sau khi xác nhận, giữ nguyên backup trong `D:\TheLiems-Backups\local-database-backups\`.

---

## 11. RECOVERY AND ROLLBACK PLAN

- **Nếu lỗi xảy ra ở Step 4–7 (trên DB test):** DB `personal_site` chưa hề bị đụng tới (`0` rủi ro); chỉ cần kiểm tra nguyên nhân lỗi DDL/constraint trên DB test, hủy DB test và chỉnh kế hoạch trước khi thử lại.
- **Nếu lỗi xảy ra ở Step 9 (DDL thất bại giữa chừng trên `personal_site`):**
  1. **DỪNG NGAY LẬP TỨC** — tuyệt đối **không** chạy lại file SQL bị lỗi nửa chừng (vì `008`, `012`, `013`, `015`, `016` không idempotent và MySQL DDL đã implicit-commit các lệnh đứng trước).
  2. Chụp snapshot chẩn đoán cấu trúc hiện tại của `personal_site` (`SHOW TABLES`, lỗi chính xác) để phân tích root cause.
  3. Khôi phục `personal_site` về đúng trạng thái trước Step 9 bằng gói backup đã kiểm chứng SHA-256 & restore ở Step 2–4 (trên một DB sạch rồi đối chiếu đủ `55` bảng / `72` FK / toàn bộ row counts).
  4. Xác nhận ứng dụng chạy ổn định lại ở trạng thái 55 bảng trước khi lập kế hoạch sửa lỗi.

---

## 12. GITIGNORE VERIFICATION (`PASS`)

- **Đã chỉnh sửa duy nhất trong repo:** `D:\personal-site\.gitignore` (dòng 51–53, bổ sung `*.aes`, `*.aesgcm`, `*.dpapi` ngay sau `*.enc`).
- **Kết quả kiểm tra bằng `git check-ignore -v`:**
  - **19/19 mẫu nhạy cảm / backup / tạm bị CHẶN (`PASS IGNORED`):** `.env`, `.env.local`, `.env.production`, `secrets.json`, `api.key`, `passwords.txt`, `token.secret`, `db.sql`, `dump.dump`, `uploads/test.jpg`, `backup/x.sql`, **`data.aes`**, **`data.aesgcm`**, **`key.dpapi`**, `backup.key.json`, `foo.tmp`, `foo.log`, `.next/x`, `node_modules/x`.
  - **10/10 file hợp lệ KHÔNG bị loại trừ nhầm (`PASS TRACKABLE`):** `.env.example`, `sql/001_home_settings.sql`, `sql/planned/006_blog_foundation.sql`, `sql/planned/008_journeystory_maps.sql`, `sql/planned/016_messenger_enhancements.sql`, `src/app/page.tsx`, `tests/auth-stage1.test.cjs`, `railway.json`, `Dockerfile`, `package.json`.
- **Quét secret đã bị Git track từ trước (`git ls-files`):** **`PASS` — `0` file bí mật hay dump dữ liệu bị track.**

---

## 13. WORKING TREE CLASSIFICATION (`VERIFIED`)

*(Toàn bộ là trạng thái chưa stage, chưa commit — `0` staged files.)*

| Nhóm | File / Thư mục | Vị trí & Trạng thái Git | Đánh giá |
|---|---|---|---|
| **A. Source code / Config cần giữ** | `.gitignore` (`M`) | `D:\personal-site` | Đã bổ sung `*.aes`, `*.aesgcm`, `*.dpapi` — **Nên commit**. |
| **B. Documentation nên commit** | `AGENTS.md` (`M`), `PROJECT_CONTEXT.md` (`M`), `LOCAL_FIRST_WORKFLOW.md` (`??`), `PROJECT_SOURCE_MAP.md` (`??`), `PROJECT_STATUS.md` (`??`) | `D:\personal-site` | Bộ tài liệu nền tảng Local-First — **Nên commit**. *(Các báo cáo audit: `PROJECT_HANDOVER_AUDIT.md`, `CODEX_GITHUB_RAILWAY_AUDIT.md`, `LOCAL_UNIFICATION_REPORT.md`, `LOCAL_WORKSPACE_READY_REPORT.md`, `LOCAL_DATABASE_READINESS_REPORT.md` — tùy chọn commit hoặc lưu cục bộ.)* |
| **C. Test files nên commit** | *(Không có file test thay đổi)* | — | Sạch. |
| **D. Backup scripts cần giữ** | *(Không có script backup mới trong `D:\personal-site\scripts\`)* | — | Các script `scripts/check-*.mjs`, `scripts/migrate-*.cjs` đã được Git track sẵn. |
| **E. Temporary scripts có thể dọn sau** | 1) `scripts/apply-auth-qa-fixture.cjs` (`??` trong repo)<br>2) `copy-and-verify-source-backup.mjs`, `verify-before-delete-temp-backup.mjs`, `remove-temp-source-backup.mjs` *(và `backup-source-pre-unification.mjs`)* | 1) `D:\personal-site\scripts\`<br>2) Thư mục scratch nội bộ của Antigravity (`C:\Users\ADMIN\.gemini\antigravity\brain\...\scratch\`, **không nằm trong `D:\personal-site`**) | **1)** `apply-auth-qa-fixture.cjs` hardcode cổng QA `3348` & DB `full_qa_theliems_restore_20261205` → script tạm, **không nên commit**.<br>**2)** 3 script `copy-and-verify`, `verify-before-delete`, `remove-temp` hardcode đường dẫn một lần `D:\TheLiems-Source-Backups` → **chỉ là script tạm**, không lưu vào repo. Riêng ý tưởng của `backup-source-pre-unification.mjs` có thể chuẩn hóa thành script tham số hóa ở task riêng nếu bạn muốn. |
| **F. Sensitive files cần bảo vệ** | `.env.local`, `uploads/`, `backup/community-topics-before-20261205.sql`, `TheLiems-Backupsmessenger-v05-railway-20261206T112000database.sql` (0 B), `TheLiems-Backupsmessenger-v05-railway-20261206T114000database.sql` (122 KB plaintext Railway dump) | Ignored (`!!`) | **Tuyệt đối không commit.** Hai file `TheLiems-Backupsmessenger-*.sql` hỏng ở root nên được xóa sau khi bạn phê duyệt. |
| **G. Generated files nên ignore** | `.next/`, `.next-qa/`, `.next-full-qa/`, `.next-full-qa-clone-3348/`, `node_modules/`, `next-env.d.ts`, `tsconfig.tsbuildinfo` | Ignored (`!!`) | Đã được `.gitignore` bảo vệ. |
| **H. Unknown / Asset cần xác nhận** | `picture-title/logo-web1.png` (`D`), `picture-title/logo.jpg` (`D`), `picture-title/amthanhtinnhan.mp3` (`??`, trùng byte với `public/audio/amthanhtinnhan.mp3`) | `D:\personal-site\picture-title\` | Cần bạn xác nhận: commit xóa 2 logo cũ không còn dùng và xóa bản trùng `amthanhtinnhan.mp3` trong `picture-title/`. |

---

## 14. RECOMMENDED COMMIT CONTENTS (ĐỀ XUẤT — CHƯA CHẠY `git add`/`commit`)

**Đề xuất Commit 1 — `docs: establish Local-First workflow and harden gitignore`:**
- `.gitignore`
- `AGENTS.md`
- `PROJECT_CONTEXT.md`
- `LOCAL_FIRST_WORKFLOW.md`
- `PROJECT_SOURCE_MAP.md`
- `PROJECT_STATUS.md`
- *(Tùy chọn nếu bạn muốn lưu lịch sử audit trong Git)*: `PROJECT_HANDOVER_AUDIT.md`, `CODEX_GITHUB_RAILWAY_AUDIT.md`, `LOCAL_UNIFICATION_REPORT.md`, `LOCAL_WORKSPACE_READY_REPORT.md`, `LOCAL_DATABASE_READINESS_REPORT.md`.

**Không đưa vào commit:** `scripts/apply-auth-qa-fixture.cjs`, `picture-title/amthanhtinnhan.mp3`, và toàn bộ nhóm F/G (`ignored`).
**Cảnh báo bắt buộc trước khi push sau này:** Service `sincere-celebration` trên Railway gắn auto-deploy theo `demo-v0.1` — chỉ `git commit` cục bộ trước; **không `git push`** nếu chưa phê duyệt cả việc kích hoạt Railway.

---

## 15. RAILWAY DATA RETENTION STATUS (READ-ONLY — 23/12/2026)

### A. Xác minh trực tiếp từ tài khoản Railway (`VERIFIED` qua Railway CLI)
- **Tài khoản đăng nhập:** Workspace `nguyenhuynhhuuduc's Projects` (`db1f552a-6c31-404a-9286-6cf4a203776d`).
- **Project:** `TheLiems` (`7d5099dd-5623-41c5-a103-0b4fd61c6a27`), Environment duy nhất: **`staging`** (`00fa6af5-c1d0-4c85-b491-c0ed4390c434`).
- **Trạng thái dịch vụ:** Cả `sincere-celebration` (web `theliems.blog`) và `MySQL` đều **OFFLINE** (`activeDeployments: []`, các deployment trạng thái `REMOVED` kể từ `23/12/2026 17:49:19 +07:00`).
- **Billing / Usage kỳ `2026-12-01` → `2027-01-01`:** `currentUsageDollars: $5.20` (Memory `$4.80`, Egress `$0.27`, CPU `$0.08`, Volume `$0.05`), `plan: "trial"`. **Outstanding balance / thẻ thanh toán / ngày chính xác hết hạn 30 ngày của Trial:** `UNKNOWN` (Railway CLI không trả về trường invoice/trial-end-date; cần xem trực tiếp mục Billing trên Railway Dashboard).
- **Trạng thái 2 Volume (theo `railway status --json`):**
  - `sincere-celebration-volume` (`/app/uploads`): `343,84 MB / 500 MB`, `state: "READY"`, `isPendingDeletion: false`.
  - `mysql-volume` (`/var/lib/mysql`): `171,61 MB / 500 MB`, `state: "READY"`, `isPendingDeletion: false`.
  - **Cảnh báo:** `state: "READY"` chỉ xác nhận metadata volume đang tồn tại trên Railway, **KHÔNG tự chứng minh toàn vẹn từng file/bảng bên trong cho đến khi dịch vụ khởi động lại và kiểm chứng trực tiếp**.

### B. Chính sách lưu giữ dữ liệu chính thức của Railway (kiểm tra ngày 23/12/2026, nguồn `docs.railway.com`)
- **Chính sách chung khi hết Trial:** Dịch vụ tự động dừng/tạm ngưng. Persistent Volumes không bị xóa tức thì mà nằm trong **cửa sổ lưu giữ khoảng 30 ngày** kể từ thời điểm hết hạn/ngưng hoạt động (nếu xóa project thủ công thì grace period chỉ là **48 giờ**).
- **Truy cập dữ liệu khi service đang dừng:** Railway **KHÔNG hỗ trợ** xuất dữ liệu thủ công, tạo link tải hay mở read-only volume miễn phí khi workspace hết hạn Trial. Phải kích hoạt lại gói hợp lệ để khởi chạy service và kéo dữ liệu qua `railway ssh` / tunnel.
- **Đánh giá rủi ro xóa dữ liệu:** Với mốc dừng `23/12/2026`, cửa sổ lưu giữ ước tính đến khoảng **~22/01/2027** *(ước tính từ chính sách chung, cần kiểm tra ngày hết hạn chính xác trong Railway Dashboard — `UNKNOWN`)*. Không nên trì hoãn quá lâu vì ~53 MB ảnh mới và dữ liệu DB giai đoạn `06/12–23/12/2026` chưa có trong `D:\TheLiems-Backups`.

---

## 16. RAILWAY BILLING AND RECOVERY OPTIONS (CHỈ PHÂN TÍCH — CHƯA THAO TÁC)

*Nguồn chính sách giá: tài liệu chính thức `docs.railway.com` (kiểm tra ngày 23/12/2026).*

| Phương án | Chi phí ước tính | Khả năng cứu dữ liệu `TheLiems` (2 Volumes: uploads + MySQL) | Nhận xét |
|---|---|---|---|
| **1. Không nâng cấp (chỉ giữ Trial hết hạn)** | `$0` | **KHÔNG KHẢ THI** (`BLOCKED`) | Railway không cho truy cập/export volume khi Trial dừng; có nguy cơ mất vĩnh viễn dữ liệu 06/12–23/12 sau ~30 ngày. |
| **2. Chuyển sang gói `Free` ($0/tháng)** | `$0` | **RẤT HẠN CHẾ / KHÓ KHẢ THI** | Chính sách `Free` giới hạn **tối đa 1 Volume / project** (`0,5 GB`) và **`0,5 GB` RAM / service**, trong khi `TheLiems` có **2 Volumes** và MySQL đặt `--innodb-buffer-pool-size=1G`. Không thể chạy đồng thời cả 2 service. |
| **3. Nâng cấp gói `Hobby` tạm thời (Khuyến nghị tối thiểu)** | **`$5/tháng`** *(bao gồm sẵn `$5` credit sử dụng)* | **KHẢ THI 100%** | Hỗ trợ tới **10 Volumes / project** (tối đa `5 GB`/volume) và tới `48 GB` RAM/service. Đủ để khởi chạy lại `MySQL` + `sincere-celebration` (bật cổng Basic Auth tạm hoặc chỉ chạy ngắn để `mysqldump` + `tar` `/app/uploads` về `D:\TheLiems-Backups`), sau đó bạn có thể quyết định giữ chạy tiếp hoặc dừng dịch vụ. |

---

## 17. DEPLOYMENT CONFIGURATION AUDIT (READ-ONLY)

| Hạng mục | Cấu hình hiện tại trong `D:\personal-site` | Trạng thái & Rủi ro |
|---|---|---|
| **`railway.json`** | `builder: DOCKERFILE`, `dockerfilePath: Dockerfile`, `startCommand: node scripts/container-entrypoint.mjs`, `preDeployCommand: []`, `numReplicas: 1`, `requiredMountPath: /app/uploads`, `healthcheckPath: /api/health` (`120s`), `restartPolicyType: ON_FAILURE` (max 3) | **NGUY CƠ CẬN HẠN (`VERIFIED`):** Cảnh báo trong `ssh.stderr.log` **được xác nhận 100% bởi tài liệu chính thức Railway (`docs.railway.com`, 23/12/2026)**: Config as Code (`railway.json`/`railway.toml`) **ngừng hoạt động cứng vào `01/01/2027`** (còn **9 ngày**), thay bằng **Railway IaC (`.railway/railway.ts`)** (`railway config migrate` / `railway config init` + `plan`/`apply`). |
| **`Dockerfile`** | Multi-stage `node:24-bookworm-slim`; build chạy `npm ci` → `npm run build` → `npm prune --omit=dev`; runtime copy `.next`, `public`, `node_modules`, `package.json`, `next.config.mjs`, `scripts` (`--chown=node:node`). Không copy `sql/`, `.env*`, `uploads/`. | **PASS** (đã fix copy `public/` ở `598ed4d`; tự host fonts nên không cần mạng Google Fonts). |
| **Start & Preflight** | `container-entrypoint.mjs` (`chown /app/uploads` không đệ quy + hạ UID/GID `1000`) → `start.mjs` → `check-staging.mjs` (`runtime-config` + `validateStorage` + `check-schema.mjs`) → `next start -H 0.0.0.0 -p $PORT`. | **PARTIAL:** `check-schema.mjs` chỉ kiểm 29 bảng (`001–005`), bỏ qua `006–016`. |
| **Healthcheck** | `GET /api/health` → `200 { status: "ok" }` (liveness thuần, không đọc DB). | **PASS**. |
| **Volume & DB Config** | Bắt buộc `UPLOAD_DIR === RAILWAY_VOLUME_MOUNT_PATH === /app/uploads`; bắt buộc `DB_HOST` kết thúc bằng `.railway.internal` (không có TLS trong `src/lib/db.ts`); `numReplicas: 1` bắt buộc (Volume + 10 state RAM). | **VERIFIED** — Không được tăng replica > 1. |
| **Branch & Auto-deploy** | `sincere-celebration` gắn `nguyenhuynhhuuduc/Rivanda`, nhánh **`demo-v0.1`**, auto-deploy đang bật trên `staging`. | **CẢNH BÁO:** Mọi `git push origin demo-v0.1` sẽ tự động kích hoạt deploy khi Railway active. |

- **Phương án thay thế `railway.json` (chỉ đề xuất, chưa sửa):** Khi bạn phê duyệt ở giai đoạn Deployment Readiness, chạy `railway config migrate` (hoặc tạo `.railway/railway.ts` bằng `railway config init`), giữ nguyên toàn bộ tham số (`Dockerfile`, `/app/uploads`, `numReplicas: 1`, `/api/health`, `container-entrypoint.mjs`), kiểm thử bằng `railway config plan` trước khi `apply` và xóa `railway.json` cũ.

---

## 18. REQUIRED USER APPROVALS (CÁC QUYẾT ĐỊNH CẦN BẠN PHÊ DUYỆT)

1. **Phê duyệt thực thi Kế hoạch Backup & Migration Local (Mục 8–10):**
   - Cho phép tạo backup `personal_site` vào `D:\TheLiems-Backups\local-database-backups\pre-migration-<timestamp>\`, kiểm chứng restore trên DB test cô lập, và chạy thử 6 migration còn thiếu (`008, 012–016`) trên DB test trước khi quyết định áp dụng vào `personal_site`.
   - Quyết định có muốn đồng thời xử lý 1 user local thiếu `cyber_virtual_ips` (`005` backfill drift) hay không.
2. **Phê duyệt quyết định Railway Billing & Cứu dữ liệu (ưu tiên thời gian):**
   - Bạn kiểm tra ngày hết hạn chính xác của cửa sổ 30 ngày trên Railway Dashboard và quyết định có nâng cấp gói **Hobby (`$5/tháng`)** để khởi động lại dịch vụ & sao lưu nốt dữ liệu giai đoạn `06/12–23/12/2026` về `D:\TheLiems-Backups` hay không.
3. **Phê duyệt Commit nền tảng Local-First & Dọn dẹp working tree:**
   - Xác nhận danh sách file đề xuất commit ở Mục 14 (bao gồm `.gitignore` mới).
   - Xác nhận xử lý `picture-title/logo-web1.png` (`D`), `picture-title/logo.jpg` (`D`), `picture-title/amthanhtinnhan.mp3` (`??`), `scripts/apply-auth-qa-fixture.cjs` (`??`), và 2 file `.sql` plaintext hỏng ở gốc repo (`TheLiems-Backupsmessenger-*.sql`).
4. **Phê duyệt thứ tự cho Phase 3 (Vá lỗi bảo mật + Migrate `railway.json` trước `01/01/2027`):**
   - Vá 4 lỗi Critical/High (Stranger Chat, AI quota, Message Requests, Privacy) và chuyển `railway.json` → `.railway/railway.ts` trước ngày `01/01/2027`.

---

## 19. RECOMMENDED NEXT STEPS & BÁO CÁO GIT STATUS

### Thứ tự ưu tiên đề xuất (chưa tự động thực hiện)
1. **Ưu tiên 1 (Bảo vệ dữ liệu Railway + hạn `01/01/2027`):** Bạn kiểm tra Railway Dashboard (Billing & hạn giữ Volume) và xác nhận kế hoạch cứu dữ liệu `06/12–23/12` + mốc chuyển `railway.json`.
2. **Ưu tiên 2 (Hoàn thiện DB Local):** Chạy Backup `personal_site` → Restore test cô lập → Chạy thử migration `008, 012–016` trên DB test (Step 1–8) rồi trình bạn nghiệm thu trước khi áp dụng thật.
3. **Ưu tiên 3 (Commit sạch Local-First Foundation):** Commit `.gitignore` + bộ tài liệu quản lý trên nhánh local (chưa push) và dọn file rác sau khi bạn xác nhận.
4. **Ưu tiên 4 (Phase 3 — Security & Stability Remediation):** Vá 4 lỗi bảo mật Critical/High, sửa bug postflight `migrate-auth-013.cjs`, cập nhật 12 unit test cũ bị lệch sau i18n, rồi mới xem xét đẩy lên GitHub/Railway.

### Git Status TRƯỚC và SAU Phase 2

**TRƯỚC Phase 2:**
```text
## demo-v0.1...origin/demo-v0.1
 M AGENTS.md
 M PROJECT_CONTEXT.md
 D picture-title/logo-web1.png
 D picture-title/logo.jpg
?? CODEX_GITHUB_RAILWAY_AUDIT.md
?? LOCAL_FIRST_WORKFLOW.md
?? LOCAL_UNIFICATION_REPORT.md
?? LOCAL_WORKSPACE_READY_REPORT.md
?? PROJECT_HANDOVER_AUDIT.md
?? PROJECT_SOURCE_MAP.md
?? PROJECT_STATUS.md
?? picture-title/amthanhtinnhan.mp3
?? scripts/apply-auth-qa-fixture.cjs
```

**SAU Phase 2 (chỉ thêm 2 thay đổi được phép: sửa `.gitignore` & tạo `LOCAL_DATABASE_READINESS_REPORT.md`):**
```text
## demo-v0.1...origin/demo-v0.1
 M .gitignore
 M AGENTS.md
 M PROJECT_CONTEXT.md
 D picture-title/logo-web1.png
 D picture-title/logo.jpg
?? CODEX_GITHUB_RAILWAY_AUDIT.md
?? LOCAL_DATABASE_READINESS_REPORT.md
?? LOCAL_FIRST_WORKFLOW.md
?? LOCAL_UNIFICATION_REPORT.md
?? LOCAL_WORKSPACE_READY_REPORT.md
?? PROJECT_HANDOVER_AUDIT.md
?? PROJECT_SOURCE_MAP.md
?? PROJECT_STATUS.md
?? picture-title/amthanhtinnhan.mp3
?? scripts/apply-auth-qa-fixture.cjs
```
