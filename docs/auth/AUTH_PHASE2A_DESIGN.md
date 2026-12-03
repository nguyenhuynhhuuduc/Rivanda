# Authentication — Giai đoạn 2A: thiết kế persistent/distributed

Ngày: 03/12/2026
Phạm vi: audit bổ sung, kiến trúc mục tiêu, schema/migration nháp và kế hoạch QA.
Trạng thái: **chỉ thiết kế; chưa sửa mã ứng dụng, chưa chạy migration, chưa kết nối hoặc ghi DB**.

## 1. Kết quả nghiệm thu Giai đoạn 1

- Workspace vẫn có nhiều thay đổi chưa commit (Auth, Blog/Editor, logo và các module khác). Không reset, clean hoặc ghi đè các thay đổi đó.
- `tests/auth-stage1.test.cjs` có 7 test mới và nằm trong lần chạy tổng hợp **68/68 PASS** đã ghi nhận.
- TypeScript của Giai đoạn 1 PASS; `git diff --check` PASS.
- MySQL OAuth: **8 SKIPPED** vì chưa có QA env; SMTP/provider thật, browser thật và multi-instance chưa được chứng minh.
- Lint không có script; production build bị chặn bởi Google Fonts trong môi trường kiểm thử. Đây là giới hạn môi trường, không phải bằng chứng source PASS.
- Các test hiện có chủ yếu là fixture/mock và kiểm tra contract/source; chưa thay thế kiểm thử hành vi với MySQL, SMTP, OAuth provider thật hoặc hai process độc lập.

## 2. Kiến trúc hiện tại và khoảng trống phân tán

```mermaid
flowchart LR
  B[Browser] --> A[Next.js Auth actions/routes]
  A --> L[auth-lock.ts\nPromise chain theo process]
  A --> O[register-otp.ts\nMap trong globalThis]
  A --> R[ratelimit.ts\nMap + login_attempts]
  A --> Q[oauth-state.ts\nMap consume + signed cookie]
  A --> M[(MySQL hiện có)]
  A --> S[SMTP/provider]
```

Các Map và lock chỉ bảo vệ một Node process. Restart hoặc instance thứ hai có thể không thấy OTP, quota hay dấu consume của instance thứ nhất. `login_attempts` chưa tạo một phép reserve atomic cho mọi chiều khóa; do đó cần thiết kế bucket dùng chung. Reset password đã khóa user trong một transaction, nhưng cập nhật password đồng thời giữa các instance vẫn cần điều kiện/credential version để tránh stale update. Session registry/revoke là Giai đoạn 3, không triển khai ở đây.

### Audit lock, cleanup và proxy

| Khu vực | Đang có | Rủi ro còn lại | Hướng 2B |
|---|---|---|---|
| Login/change password | `auth-lock.ts`, dọn key trong `finally` | chỉ trong process; burst nhiều key phụ thuộc vòng đời request | DB row lock/conditional update, lock order cố định |
| Register OTP | Map session/latest/email/IP; TTL và prune khi hàm được gọi | mất khi restart, bypass giữa instance; chưa có quota tổng persistent | `auth_registration_sessions` + bucket transaction |
| Forgot/reset | quota Map; token hash persistent | quota mất khi restart/instance khác | bucket persistent; giữ thông điệp generic |
| OAuth replay | Map consume tối đa 4096 phần tử, TTL 10 phút | replay giữa instance/restart | hash state + atomic consume trong MySQL |
| Cleanup | lazy prune trong process | không có job chung, tăng trưởng khó dự báo | cleanup bounded batch theo `expires_at`, sau retention |
| Client IP | helper chỉ tin `X-Real-IP` khi `TRUSTED_PROXY=railway` | topology production chưa được xác minh; không được mặc định header là chống giả mạo | kiểm tra topology trước khi bật, giữ opt-in |

Railway mô tả `X-Real-IP` là header nhận diện remote client IP ([spec chính thức](https://docs.railway.com/networking/public-networking/specs-and-limits)); điều này không thay thế việc xác minh proxy chain và cấu hình triển khai cụ thể. Giai đoạn 2A không đổi `TRUSTED_PROXY`.

## 3. Kiến trúc mục tiêu

MySQL hiện có là nguồn sự thật cho các trạng thái ngắn nhưng bảo mật quan trọng; không thêm Redis hay dịch vụ tính phí. Các thao tác giữ transaction/row lock ngắn, không chờ SMTP hoặc chạy scrypt trong lock.

```mermaid
flowchart TB
  RQ[Auth request] --> N[Normalize + validate]
  N --> RL[(auth_rate_limit_buckets)]
  N --> RS[(auth_registration_sessions)]
  N --> OF[(auth_oauth_flows)]
  RS --> U[(users)]
  OF --> U
  RQ --> SMTP[SMTP/provider ngoài DB]
```

### Quyết định kiến trúc

| Quyết định | Đề xuất | Phương án thay thế | Lý do/chi phí |
|---|---|---|---|
| OTP state | MySQL row + HMAC digest | Redis | MySQL đã có, ít vận hành hơn; đổi lại cần cleanup/index |
| Rate limit | fixed window atomic bucket | sliding window/token bucket/Redis | dễ kiểm chứng và đủ cho MVP; có burst ở ranh giới cửa sổ |
| OAuth replay | hash state, `UPDATE ... WHERE pending` | chỉ cookie signed hoặc Redis | survives restart/multi-instance, không lưu bearer secret |
| Cleanup | bounded batch sau retention | cron/worker riêng | không thêm dịch vụ; cần lịch bảo trì rõ |

## 4. ERD và data dictionary

### ERD Authentication hiện tại (sau Giai đoạn 1)

```mermaid
erDiagram
  USERS ||--o{ USER_IDENTITIES : owns
  USERS ||--o{ PASSWORD_RESET_TOKENS : requests
  USERS {
    char36 id PK
    varchar255 email UK
    varchar255 password_hash NULL
    enum role
    boolean active
  }
  USER_IDENTITIES {
    enum provider PK
    varchar provider_user_id PK
    char36 user_id FK
  }
  PASSWORD_RESET_TOKENS {
    char36 id PK
    char36 user_id FK
    char64 token_hash UK
    datetime expires_at
    datetime used_at NULL
  }
  LOGIN_ATTEMPTS {
    bigint id PK
    varchar email
    varchar ip
    datetime created_at
  }
```

`login_attempts` là bảng nhật ký/quota legacy theo email/IP; chưa đủ làm bucket atomic cho mọi operation. Schema hiện tại chưa có email verification, registration session persistent, rate bucket hoặc OAuth flow replay store. Bảng và cột trên được đối chiếu từ `sql/002_users.sql` và `sql/004_blueprint.sql`; không truy cập DB thật trong Phase 2A.

### ERD Authentication đề xuất

```mermaid
erDiagram
  USERS ||--o{ AUTH_REGISTRATION_SESSIONS : creates
  USERS ||--o{ AUTH_OAUTH_FLOWS : binds
  USERS {
    char36 id PK
    varchar255 email UK
    datetime6 email_verified_at NULL
  }
  AUTH_REGISTRATION_SESSIONS {
    char36 id PK
    varchar255 email
    binary32 otp_digest
    enum status
    datetime6 expires_at
  }
  AUTH_RATE_LIMIT_BUCKETS {
    varchar32 operation PK
    binary32 key_hash PK
    datetime6 window_start PK
    uint hit_count
    datetime6 expires_at
  }
  AUTH_OAUTH_FLOWS {
    binary32 state_hash PK
    enum provider
    enum purpose
    char36 user_id FK
    enum status
    datetime6 expires_at
  }
```

### `users.email_verified_at`

Nullable `DATETIME(6)`. `NULL` nghĩa là legacy/unknown hoặc chưa xác minh; không backfill và không khóa tài khoản cũ trong migration này.

### `auth_registration_sessions`

| Cột/nhóm | Mục đích và bảo vệ |
|---|---|
| `id` | UUID phiên, primary key |
| `email`, `first_name`, `last_name` | dữ liệu cần để hoàn tất đăng ký; normalize/validate ở application |
| `password_hash` | scrypt verifier tạm thời, không phải plaintext; xóa/terminal-clean sau consume hoặc retention |
| `otp_digest`, `otp_salt`, `otp_key_version` | HMAC digest của OTP với secret ngoài DB; hỗ trợ rotation key |
| `status` | `pending`, `verified`, `consumed`, `cancelled`, `expired` |
| `verify_attempts`, `send_count` | giới hạn sai/gửi lại bằng CHECK và logic transaction |
| timestamps | expiry, cooldown, verified/consumed/cancelled và index cleanup |

Không lưu OTP plaintext, password plaintext, token bearer hoặc secret. Secret HMAC phải nằm ngoài DB, có `key_version`, rotation theo kiểu giữ key cũ trong thời gian TTL rồi loại bỏ.

### `auth_rate_limit_buckets`

Khóa gồm `operation`, HMAC `key_hash` và `window_start`; không lưu raw email/IP/session. `hit_count`, `window_seconds`, `expires_at` có CHECK/index. Bảng có thể tăng trưởng theo lưu lượng; cleanup bounded batch sau 48 giờ.

### `auth_oauth_flows`

Lưu hash state, provider, purpose (`login`/`link`), binding user/session hash cho link, trạng thái và timestamps. Không lưu raw state, authorization code, ID/access token, nonce hoặc PKCE verifier. FK user chỉ áp dụng khi purpose là link.

### `auth_persistence_schema_state`

Một dòng marker do runner Giai đoạn 2B ghi sau postflight: `migration_version=12`, `application_revision=1`. SQL nháp không tự ghi marker.

## 5. Register OTP lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending: tạo session + digest
  pending --> pending: resend (rotate digest, tăng send_count)
  pending --> verified: OTP đúng trong transaction
  pending --> expired: hết hạn/cleanup
  pending --> cancelled: SMTP lỗi hoặc user hủy
  verified --> consumed: tạo users + IP + email_verified_at
  verified --> expired: retention hết trước consume
  consumed --> [*]
  cancelled --> [*]
  expired --> [*]
```

**Khởi tạo:** normalize email, reserve quota persistent, tính scrypt ngoài transaction, tạo OTP bằng CSPRNG và HMAC, insert pending, commit rồi gửi SMTP. SMTP không chạy trong DB lock. Nếu SMTP lỗi, đánh dấu cancelled trong transaction ngắn; không gửi lại trong cùng session nếu digest chưa được thay thế.

**Resend:** khóa row session, kiểm tra cooldown/status/expiry, rotate digest và vô hiệu OTP cũ, tăng send count, commit; gửi SMTP sau commit. Nếu process chết sau commit nhưng trước SMTP, session vẫn có digest mới và resend tiếp theo phải tuân cooldown.

**Verify:** reserve quota, `SELECT ... FOR UPDATE`, kiểm tra status/expiry/attempts và HMAC constant-time. Sai mã chỉ tăng `verify_attempts` trong cùng transaction; đúng mã tạo user và virtual IP bằng constraint hiện có, set `email_verified_at`, rồi mark consumed. UNIQUE `users.email` quyết định race duplicate; lỗi duplicate phải trả lỗi an toàn và không làm lộ tài khoản.

**Restart/failure:** pending rows còn trong MySQL; OTP cũ không được khôi phục từ RAM. Nếu SMTP đã gửi nhưng process chết trước cập nhật, row vẫn pending tới expiry; không có atomic transaction SMTP/DB, nên UX phải cho resend có cooldown. Cleanup chỉ xóa/terminal-clean rows quá retention, không xóa row đang pending hợp lệ.

## 6. Persistent rate limiting

Chọn fixed window với transaction ngắn: tính `window_start`, khóa/tạo các bucket theo thứ tự canonical (operation rồi key hash), tăng counter và rollback toàn bộ nếu một chiều bị từ chối. Không giữ lock khi gửi mail, gọi provider hoặc chạy scrypt. Deadlock retry hữu hạn ở application; nếu vẫn lỗi, fail theo chính sách dưới đây.

| Operation | Key | Giới hạn đề xuất | Cửa sổ | Khi DB lỗi/vượt |
|---|---|---:|---:|---|
| login | email + IP | 5 / 20 | 15 phút | fail-closed; thông báo generic |
| register/send OTP | email + IP | 5 / 15 | 15 phút; resend cooldown 60 giây | fail-closed |
| verify OTP | session + IP | 10 request / 30 | 15 phút; sai mã tối đa 5 | fail-closed |
| forgot password | IP | 5 | 15 phút | fail-closed nhưng response generic |
| reset password | IP + account | 10 | 15 phút | fail-closed |
| OAuth initiate/callback | IP | 30 | 15 phút | fail-closed |
| change password | account + IP | 5 / 10 | 1 giờ | fail-closed |

Các ngưỡng trên giữ nguyên các giới hạn quan trọng đã ghi nhận của Phase 1 ở nơi tương ứng; ngưỡng OAuth/change-password là đề xuất cần duyệt trước Phase 2B. Không lockout account dựa riêng vào một IP/email. Cleanup `DELETE` bounded batch trên bucket đã quá 48 giờ chỉ được bật sau migration và runbook riêng.

## 7. Email verification policy

- Email OTP mới: chỉ set `email_verified_at` khi verify và tạo account thành công trong cùng transaction.
- Google: chỉ set khi claim `email_verified=true` đã được signature/JWKS validation; không auto-merge email trùng.
- Facebook: contract hiện tại không cung cấp bằng chứng tương đương; giữ `NULL` trừ khi provider contract được kiểm chứng và flow link chủ động xác nhận.
- Legacy hiện hữu: `NULL` = unknown, không backfill và không bắt reverify hàng loạt.
- Tài khoản tạo thủ công: `NULL` nếu chưa có workflow tin cậy riêng.
- Đổi email trong tương lai: reset về `NULL`, yêu cầu OTP mới; chưa triển khai ở Phase 2A.

Chưa thêm hạn chế tính năng dựa trên verified email. Chính sách nào bắt buộc verified phải được duyệt riêng và kiểm thử backward-compatible.

## 8. OAuth replay protection phân tán

```mermaid
sequenceDiagram
  participant B as Browser
  participant I1 as Instance A
  participant DB as MySQL
  participant P as Provider
  B->>I1: initiate OAuth
  I1->>DB: INSERT state_hash=pending
  I1-->>B: signed cookie (verifier/nonce/next)
  B->>I1: callback(state)
  I1->>DB: UPDATE ... pending AND expires_at>NOW()
  DB-->>I1: affectedRows=1
  I1->>P: exchange/verify PKCE + nonce
  I1->>DB: identity/user transaction
  B->>I1: replay callback
  I1->>DB: UPDATE ... pending ...
  DB-->>I1: affectedRows=0 => oauth_failed
```

Consume trước provider exchange để hai callback đồng thời chỉ có một winner; failure yêu cầu flow mới, không mở lại state đã consume. `state_hash` phải được canonicalize và băm server-side. Link flow bắt buộc session hash/user binding. Cookie vẫn giữ verifier/nonce/next ký bằng secret ứng dụng; DB không nhận raw secret.

## 9. Migration nháp và rollback

`sql/planned/012_auth_persistence.sql` là **DRAFT / QA ONLY** và không được `init-db` tự áp dụng. Migration additive gồm:

Phụ thuộc schema: `users` từ `sql/002_users.sql` và cơ chế history hiện có; không phụ thuộc Blog 006, Discovery 007/009/010 hoặc Chat 011. Runner phải xác minh bảng/cột nền tồn tại trước khi DDL.

1. `ALTER TABLE users ADD email_verified_at`.
2. Tạo `auth_registration_sessions`.
3. Tạo `auth_rate_limit_buckets`.
4. Tạo `auth_oauth_flows`.
5. Tạo `auth_persistence_schema_state` (chưa insert marker).

Đã có PK, FK, CHECK và index cho các invariant chính. Runner Phase 2B phải từ chối nếu cột/bảng tồn tại một phần, checksum không khớp, version trước chưa đạt hoặc marker mâu thuẫn. DDL MySQL có implicit commit: không tuyên bố rollback transaction sau khi một `ALTER/CREATE` đã chạy; phải STOP-and-inspect, chụp inventory read-only và dùng backup/forward-fix đã duyệt.

| Loại rollback | Cách an toàn |
|---|---|
| App rollback | triển khai lại phiên bản cũ tương thích additive schema; feature flag tắt persistent path |
| Schema rollback | không DROP tự động; restore clone/backup hoặc forward-fix được duyệt |
| Dữ liệu | restore backup theo runbook, xác minh receipt/checksum |
| Marker | chỉ runner ghi sau postflight; không chèn thủ công khi trạng thái không rõ |

Thứ tự an toàn: apply schema trên QA → deploy code đọc/ghi tương thích cả hai trạng thái → postflight → mới bật persistent path; không chạy 006/008 hay module khác.

## 10. MySQL QA và guard

Hiện chưa có QA DB/credential được cung cấp. Không tự tạo service, Docker, user hoặc credential. Phương án ít chi phí nhất là schema/database local riêng (ví dụ tên bắt đầu `personal_site_auth_qa`) với user giới hạn và fixture tổng hợp; runner phải refuse nếu host/database không khớp allowlist QA, không copy `.env`/dữ liệu thật và không cho `DROP` ngoài teardown QA được xác nhận.

QA cần người vận hành cung cấp: DSN QA cô lập, allowlist host/database, user tối thiểu, thời gian bảo trì test và fixture email giả. Multi-instance phải là hai process Node độc lập dùng cùng QA MySQL; hai lời gọi trong một process không đủ bằng chứng.

## 11. Kế hoạch kiểm thử Giai đoạn 2B

**OTP:** success, sai/hết hạn/replay, concurrent verify/resend, restart, OTP cũ/mới, hai process, SMTP fail/timeout, DB fail, duplicate account, cleanup.

**Rate limit:** tuần tự/đồng thời, nhiều chiều khóa, window expiry, restart, hai process, atomic counter, outage/fail-closed, cleanup/growth và không email enumeration.

**Email verification:** OTP, Google verified/unverified, Facebook contract, legacy/manual, thiếu email, đổi email và không auto-merge.

**OAuth replay:** sequential/concurrent/two-process/restart, expired/invalid state, provider failure và session binding link.

**Migration:** schema mới/cũ có fixture, checksum/marker, FK/UNIQUE/CHECK, query plan, app rollback, partial DDL recovery và forward-fix. Mọi test ghi đều chỉ chạy trên QA clone.

## 12. Phạm vi Phase 3 và backlog

Không triển khai session registry, device management, revoke từng/toàn bộ session, unlink Google/Facebook hoặc security activity log nâng cao. Thiết kế hiện tại giữ chỗ `purpose='link'`, `session_hash`, `credentialStamp` để Phase 3 không phải đổi lại invariant.

Backlog: QA MySQL thật; runner/checksum/backup; SMTP/provider thật; xác minh proxy topology; lint script; build không phụ thuộc mạng; browser accessibility; threshold approval; cleanup scheduler. Không đổi font, dependency, Blog, Editor, logo hoặc module ngoài Auth.

## 13. Điều kiện xin duyệt Phase 2B

1. Có QA MySQL cô lập và receipt/allowlist xác nhận.
2. Duyệt chính thức ngưỡng rate limit, HMAC key version/rotation và chính sách Facebook verification.
3. Review runner additive, guard partial-DDL và rollback/forward-fix.
4. Chạy đủ test multi-process, SMTP fault và migration trên QA; ghi bằng chứng trước khi xin cửa sổ DB thật.
5. Chỉ sau khi các điều kiện trên PASS mới sửa app code hoặc xin phép migration thật.

## 14. Phase 2B đã được phê duyệt — revision 2

Thiết kế đã được điều chỉnh theo baseline QA:

- OTP 6 chữ số, TTL 5 phút; registration session tối đa 15 phút.
- Tối đa 3 lần phát hành mỗi session; cooldown resend 60 giây; verify sai tối đa 5 lần.
- `otp_expires_at` và `session_expires_at` tách riêng; CHECK bảo đảm OTP không vượt session và không vượt TTL đã duyệt.
- `active_email` có UNIQUE index để chỉ một registration session pending cho email normalize. Session pending hết hạn được terminalize trong transaction trước khi tạo session mới.
- State machine chỉ dùng `pending`, `consumed`, `cancelled`, `expired`; payload nhạy cảm được null khi terminal. `delivery_status` và `otp_generation` bảo vệ stale SMTP completion.
- HMAC OTP canonical có domain separation, version, session ID, generation, salt và OTP 6 chữ số; secret OTP/rate-limit tách riêng và thiếu secret phải fail-closed.
- Rate-limit baseline QA: login 5/20 mỗi 15 phút; send OTP 5 email/20 IP mỗi 60 phút; verify 10 session/30 IP mỗi 15 phút; forgot 3 email/10 IP mỗi 60 phút; reset 10 IP + 10 account mỗi 15 phút; change 5 account/10 IP mỗi 15 phút; OAuth 30 initiate/30 callback mỗi 15 phút.
- Rate-limit bucket có `key_version`; các bucket nhiều chiều lock theo thứ tự ổn định và rollback toàn bộ nếu một chiều bị từ chối.
- OAuth callback phải validate signed cookie/provider/session binding trước atomic consume; callback lỗi sau consume phải bắt đầu flow mới.

SQL hiện tại là `012_auth_persistence.sql` revision 2, marker `12/2`. Không được chạy `init-db`; chỉ runner `scripts/migrate-auth-012.cjs` với QA guard riêng.

### Trạng thái triển khai

- Đã thêm nhánh persistent OTP/rate limit/OAuth replay trong source, chỉ kích hoạt khi `AUTH_PERSISTENCE=mysql`.
- Mặc định vẫn `disabled`, nên schema chưa bật không bị truy cập nhầm.
- Đã thêm `sendMailDetailed` để phân biệt `sent`, `failed`, `unknown` và dùng generation để tránh stale update.
- Đã sửa OAuth callback kiểm tra cookie/binding trước consume.
- Chưa chạy MySQL QA, chưa chạy migration, chưa tạo database/service và chưa kết nối port 3306.

### Giới hạn còn lại trước khi gọi Phase 2B hoàn tất

1. Cần MySQL QA instance riêng (không phải MySQL80/3306), backup receipt và datadir allowlist.
2. Cần test thực tế hai process, SMTP timeout/restart và migration partial DDL.
3. Cần review runner/postflight trên QA trước khi bật `AUTH_PERSISTENCE=mysql`.

## 15. Phase 2B QA implementation — kết quả revision 2 (03/12/2026)

Mục 14 ghi nhận trạng thái trước khi có QA instance; phần này là cập nhật sau kiểm thử cô lập. Không có kết nối tới MySQL80/3306, không sửa DB website, không commit/deploy và không chạy cleanup worker.

- SQL nháp `012_auth_persistence.sql` revision 2, marker contract `12/2`; bổ sung `otp_issued_at` để CHECK TTL áp dụng đúng cả lần resend.
- `scripts/migrate-auth-012.cjs` đã chạy `--check` rồi `--apply` một lần trên schema QA mới, cổng 3328/datadir tạm; guard xác minh loopback, tên DB QA, datadir, checksum SQL, receipt backup, maintenance và schema sạch. Postflight đạt 4 bảng Auth mới, 1 FK, marker/history `12/2` và `1/1`.
- `src/lib/auth-persistence.ts` triển khai OTP persistent, HMAC key version, fixed-window rate limit có lock order/retry deadlock, OAuth consume nguyên tử, tạo user + cấp IP + `email_verified_at` trong cùng transaction, xóa payload nhạy cảm khi terminal và cleanup bounded (chưa kích hoạt worker).
- Nhánh route persistent áp dụng thêm giới hạn độc lập OAuth initiate/callback (30/IP/15 phút) và reset-account (10/15 phút); mặc định `AUTH_PERSISTENCE` vẫn `disabled`.

### Bằng chứng kiểm thử

| Kiểm tra | Kết quả |
|---|---|
| TypeScript | PASS (`tsc --noEmit --incremental false`) |
| Auth/OAuth/security + SQL/runner regression | **74/74 PASS** |
| MySQL QA revision 2 | **5/5 PASS**: schema/marker, UNIQUE đăng ký đồng thời, rate-limit hai process, OAuth consume hai process, OTP create/resend/verify và clear payload |
| Runner guard | PASS fail-closed khi thiếu QA guard hoặc trỏ port 3306; không tạo DB và không nạp `.env` |
| Production build | **BLOCKED bởi môi trường**: Next 16 không tải được 4 Google Fonts; không phải lỗi TypeScript/logic |

### Giới hạn còn lại

- Chưa kiểm SMTP/provider thật, restart giữa SMTP, browser runtime với `AUTH_PERSISTENCE=mysql`, hoặc benchmark multi-instance ngoài các test hai process đã nêu.
- Chưa áp dụng migration lên DB website/Production; chưa được phép bật persistent path trên môi trường thật.
- Session registry, device revoke và unlink OAuth vẫn thuộc Phase 3; không triển khai trong Phase 2B.

## 16. Final Acceptance & Verification — Phase 2B (03/12/2026)

### Phân loại bằng chứng

- **74/74** là regression/unit/static tests chạy bằng mock hoặc fixture VM; không tính các test MySQL QA.
- **15/15** là test Auth persistence trên MySQL QA revision 2; gồm schema/marker, OTP create-resend-verify, UNIQUE đồng thời, fixed-window boundary, OAuth consume hai process, 9 test distributed child-process (OTP restart/race/expiry/cleanup/SMTP fixture và password CAS/reset race).
- **8/8** là bộ `tests/oauth.mysql.test.cjs` trước đây bị SKIPPED; nay đã chạy trên QA và PASS.
- Tổng không trùng: 74 + 15 + 8 = **97 test PASS**. Các test trong từng nhóm không chạy chồng file.

### Migration/backup QA

- SQL cuối: revision 2, 131 dòng; SHA-256 `9b669da287d9db46a1f04ad8ebbac8471c9b5edf92eb6ae9e4ecc186c7666579`.
- MySQL QA: **8.0.46**, port 3328, datadir tạm allowlist; DB clone có 32 bảng tổng cộng, 4 bảng Auth, 1 FK Auth, 14 CHECK, 10 index thực tế (bao gồm PK/UNIQUE), marker `12/2`, history `012_auth_persistence.sql` đúng 1 dòng.
- Backup `base-backup-r2.sql` và receipt QA được đối chiếu SHA/checksum; restore vào clone trước apply đạt, chỉ dùng fixture tổng hợp.
- Negative evidence: runner từ chối schema partial/already-applied (`PARTIAL_OR_ALREADY_APPLIED`), checksum/receipt sai (`BACKUP_RECEIPT_MISMATCH`), thiếu QA guard/port website; không kết nối target nguy hiểm.
- `AUTH_PERSISTENCE` mặc định `disabled`; thiếu HMAC secret hoặc DB persistent lỗi trả trạng thái unavailable/fail-closed, không fallback RAM.

### Email verification và SMTP

- OTP đúng ghi `email_verified_at` trong transaction tạo user + IP; OTP sai/đăng ký lỗi không tạo user.
- Google chỉ verified khi claim hợp lệ và địa chỉ Gmail hoặc `hd` Workspace khớp domain; email third-party không có `hd` không tự động verified. Facebook, legacy, manual và OAuth linking giữ `NULL`.
- SMTP đã kiểm bằng fixture: failure terminalize session, unknown giữ OTP, completion cũ không thể vô hiệu OTP generation mới; không giữ transaction khi gọi mail. SMTP provider thật/restart mạng thật chưa chạy.

### Distributed password/concurrency

`setPasswordHash` dùng compare-and-swap theo hash đã đọc; test hai process xác nhận chỉ một writer thắng. Reset token và change password race được khóa theo user, token cũ bị vô hiệu. Không triển khai Session Registry/Phase 3.

### Build/lint và bảo trì

- `src/lib/auth-persistence.ts`: 501 dòng, bốn trách nhiệm chính (rate limit, OTP, OAuth replay, cleanup), transaction boundary rõ, không circular dependency quan sát được; tách module lớn hơn chỉ nên làm ở đợt riêng.
- Build BLOCKED do Next/font truy cập mạng để tải `DM Serif Display`, `Inter`, `JetBrains Mono`, `Playfair Display`, đều import từ `src/app/layout.tsx`. Đề xuất tương lai: vendored/self-hosted `next/font/local` với checksum; chưa đổi font/dependency.
- Lint: NOT RUN/không có script `lint` trong `package.json`.

SQL cuối cùng được giữ nguyên tại [`sql/planned/012_auth_persistence.sql`](../../sql/planned/012_auth_persistence.sql); file này là nguồn review đầy đủ, không chạy trực tiếp.
