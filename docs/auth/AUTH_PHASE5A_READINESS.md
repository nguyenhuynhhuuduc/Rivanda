# Authentication — Phase 5A Technical Readiness

Ngày: 03/12/2026 (Asia/Bangkok)

## Phạm vi và nguyên tắc

Phase 5A chỉ chuẩn bị kỹ thuật cho staging/production. Không áp dụng migration 012/013 lên database website, không bật persistent backend trên môi trường thật, không gửi email thật, không tạo OAuth credential, không deploy và không ghi secret vào source.

## Self-host font

Các font đang dùng được giữ nguyên family, mapping CSS variable và typography:

| Family | Weight/style đã dùng | Subset local |
|---|---|---|
| Inter | 100–900, normal | Vietnamese, Latin-ext, Latin |
| Playfair Display | 400–900, normal | Vietnamese, Latin-ext, Latin |
| JetBrains Mono | 100–800, normal | Vietnamese, Latin-ext, Latin |
| DM Serif Display | 400, normal | Latin-ext, Latin |

WOFF2 nằm trong `public/fonts/`, được tải từ CSS phân phối chính thức của Google Fonts (`fonts.gstatic.com`). Các font dùng giấy phép SIL Open Font License 1.1; bản sao `OFL-1.1.txt` được lưu cùng asset. DM Serif Display không có subset Vietnamese trong bản phân phối này nên `Georgia`/fallback hệ thống xử lý các glyph còn thiếu. `font-display: swap` và `unicode-range` giữ tải theo subset; không thêm preload hoặc dependency mới.

## Thay đổi và bằng chứng

- `src/app/layout.tsx` dùng `src/app/fonts.css` thay cho `next/font/google`; `<html>` giữ `lang="vi"` và suppress hydration warning hiện có.
- `src/app/fonts.css` khai báo local `@font-face` và giữ bốn biến `--next-*`.
- `src/app/(light)/account/layout.tsx` không còn quyết định redirect chung về `/account`; page guard của từng trang vẫn dùng `requireUser` với return path cụ thể.
- `tests/account-guest-redirect.test.cjs` khóa regression cho Guest `/account/security` → `/login?next=/account/security`.
- TypeScript PASS; production build PASS (Next 16.4.5/Turbopack, route compilation hoàn tất, không còn Google-font fetch warning).
- Static/auth regression: 77/77 PASS; MySQL QA cô lập port 3328: 30/30 PASS (15 persistence, 8 OAuth, 5 session registry, 2 guard). Không truy cập 3306/DB website.

## Biến môi trường SMTP (Phase 5B)

Source dùng `SMTP_HOST`, `SMTP_PORT` (mặc định 587), `SMTP_USER`, `SMTP_PASSWORD`, và `EMAIL_FROM` ưu tiên (`MAIL_FROM` tương thích cũ; nếu thiếu dùng `SMTP_USER`). Không có `SMTP_SECURE` riêng: Nodemailer dùng TLS ngầm khi port 465, STARTTLS phù hợp port 587. Timeout hiện tại: connection/greeting 10 giây, socket 15 giây. Không log địa chỉ, OTP, reset link hay secret.

Checklist kiểm thử thủ công: dùng một email do chủ dự án kiểm soát; gửi/nhận OTP, resend/cooldown, hết hạn, forgot/reset password, email verification, Inbox/Spam, TLS và SPF/DKIM/DMARC nếu dùng domain riêng. Chưa gửi email thật trong Phase 5A.

## Google OAuth thật (Phase 5B)

Biến server-only: `APP_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Callback phải đăng ký chính xác `${APP_URL}/api/auth/google/callback`; scope source yêu cầu `openid email profile`, dùng state, nonce và PKCE S256. Dùng URL origin (không path/query/hash); production phải HTTPS. Tách credential localhost/staging/production và không dùng `NEXT_PUBLIC_*`. Tham khảo [Google OAuth web-server guide](https://developers.google.com/identity/protocols/oauth2/web-server) và [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).

## Meta/Facebook OAuth thật (Phase 5B)

Biến server-only: `APP_URL`, `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, tùy chọn `FACEBOOK_API_VERSION` (mặc định source `v23.0`). Callback `${APP_URL}/api/auth/facebook/callback`; scope `email,public_profile`. App production cần domain/callback allowlist, privacy policy và data-deletion URL theo yêu cầu Meta; dùng test users khi app Development. Source xác minh token/debug token, app id, expiry và `appsecret_proof`. Tham khảo [Meta Graph API getting started](https://developers.facebook.com/docs/graph-api/get-started/), [Meta User reference](https://developers.facebook.com/docs/graph-api/reference/user) và [Meta Graph API versioning](https://developers.facebook.com/docs/graph-api/guides/versioning).

## Staging tối thiểu

Tạo Railway service/database riêng (chủ dự án thao tác thủ công), URL riêng, credential DB riêng, SMTP test recipient và OAuth callback staging riêng. Đặt `APP_ENV=staging`, `APP_URL`, `UPLOAD_DIR` trên volume staging, `STAGING_AUTH_USERNAME/PASSWORD` (ít nhất 20 ký tự), cùng `AUTH_PERSISTENCE=mysql` và `AUTH_SESSION_REGISTRY=mysql` chỉ sau khi migration 012/013 đã được QA postflight. Không trỏ staging vào DB website/production và không đưa `.env.local` vào image.

## Kế hoạch migration production (chưa thực hiện)

1. Xác minh target/schema và checksum 012 revision 2, 013 revision 1.
2. Backup mã hóa, metadata và restore receipt trên clone; dừng app/writer/cron/auto-reconnect.
3. Chạy 012 rồi 013 bằng runner production riêng đã được duyệt; DDL dở dang là STOP-and-inspect, không tự rerun/drop.
4. Postflight marker, bảng/FK/CHECK, dữ liệu cũ và session revoke; chỉ bật persistent env khi tất cả PASS.
5. Thông báo đăng nhập lại có kiểm soát nếu JWT cũ thiếu `sid`; không fallback RAM khi backend lỗi.

## Rollback/recovery

Không rollback bằng DROP tùy tiện. Khi commit không rõ: dừng writer, kiểm kê read-only và đối chiếu marker/DDL. Nếu clone chứng minh backup hợp lệ, restore clone để xác minh; production dùng restore chỉ theo phê duyệt riêng. Với DDL đã commit một phần, ưu tiên recovery/forward-fix có kiểm thử, bảo toàn user/session và không sửa marker thủ công.

## Blocker và Phase 5B checklist

- SMTP/provider thật chưa được cấu hình hoặc kiểm thử.
- CUA không override viewport và workspace không có Playwright/Puppeteer; ma trận 360/390/768/1024/1440/1920 cần runner/browser tooling được phê duyệt, không cài trong Phase 5A.
- `package.json` không có ESLint/config/script; lint chưa chạy và không thêm dependency.
- 012/013 chưa áp dụng DB website; persistent auth chưa bật.

Trước Phase 5B cần: staging URL/DB/volume, SMTP test mailbox, Google/Meta app credentials nhập trực tiếp vào secret manager, callback allowlist, maintenance window và phê duyệt runner migration production.

## Schema dependency checklist

Luồng tạo tài khoản/OAuth phải kiểm tra dependency theo thứ tự trước khi bật trên staging hoặc production:

1. Base schema: `users`, `schema_migrations`, InnoDB và các FK nền.
2. Migration 005 (`005_cyber_virtual_ips.mjs`): `cyber_ip_allocator` và `cyber_virtual_ips`, UNIQUE user/IP, FK về `users`, CHECK dải IP và allocator seed. OAuth/register gọi `allocateVirtualIp()` trong transaction; thiếu 005 sẽ gây `ER_NO_SUCH_TABLE` sau khi provider profile đã xác thực.
3. Migration 012 revision 2: persistent OTP, rate limit và OAuth flow state (`12/2`).
4. Migration 013 revision 1: Session Registry/re-auth (`13/1`).

Preflight phải kiểm `INFORMATION_SCHEMA` và marker/history thật, không chỉ dựa vào tên file migration hoặc build. Không dùng `CREATE TABLE IF NOT EXISTS` để che giấu schema drift; runner phải dừng khi contract sai.

## Phase 5B — Google OAuth live QA checkpoint

- Callback diagnostic đã đi qua `flow_read`, `flow_consume`, `token_exchange_start`, `profile_validated`, `oauth_login_resolved`, `session_created` và `callback_redirect` với correlation ID được lưu trong log local, không chứa credential.
- Tuy nhiên postflight read-only hiện chưa đủ để đánh dấu PASS cuối: QA chỉ còn một registry row `password` đã revoked; chưa có row active `google`, activity gần nhất không có `detail=google`, và identity Google hiện có `email_verified_at` là NULL. Điều này cho thấy browser có thể đang dùng session cũ hoặc tiến trình app hiện tại không được khởi động với persistent env đầy đủ.
- Không thay đổi Google credentials. Cần dừng mọi Next server cũ, khởi động lại một tiến trình duy nhất với `APP_URL=http://localhost:3000`, DB QA port `3328`, `AUTH_PERSISTENCE=mysql`, `AUTH_SESSION_REGISTRY=mysql`, rồi thực hiện một flow mới. Chỉ khi postflight thấy `auth_method=google`, registry active, activity `security.login_succeeded` với detail Google và IP hợp lệ mới ghi nhận Google OAuth thật PASS.

Launcher lặp lại an toàn: `scripts/start-auth-qa.ps1 -QaRoot <QA_ROOT>`. Script kiểm tra server identity bằng `@@port`, `@@datadir`, `DATABASE()`, xác nhận base/005/012/013 và các bảng runtime qua `INFORMATION_SCHEMA`, từ chối app đang chiếm port 3000 hoặc target không phải `127.0.0.1:3328`/`auth_qa_*`, rồi mới hỏi DB password và Google Client Secret bằng SecureString. Không hardcode credential và không ghi giá trị secret vào log.

## Phase 5B — Real SMTP & Registration Email Verification — QA postflight

- `scripts/start-auth-qa.ps1 -ConfigureSmtp` chạy Nodemailer `transporter.verify()` từ cùng environment với runtime, không gửi email; chỉ xuất `SMTP_VERIFY=PASS/FAIL CODE=...` với mã đã lọc. Khi SMTP tắt, preflight ghi `SMTP_VERIFY=SKIPPED CODE=DISABLED`.
- Gmail QA thật đã đạt `SMTP_VERIFY=PASS CODE=OK`. Browser nhận OTP thật và hoàn tất đăng ký trên MySQL QA port 3328.
- Read-only postflight xác nhận Member active, email verified, password hash có, virtual IP hợp lệ/duy nhất, registration session consumed và payload OTP đã null; không có cột OTP plaintext.
- MySQL persistence/distributed regression: **17/17 PASS** (gồm đúng 5 lần sai và cooldown tức thời); Auth/OAuth/OTP/SMTP/launcher regression: **44/44 PASS**; TypeScript: **PASS**. Đã sửa lỗi terminalization lần sai thứ 5 để lưu `verify_attempts=5` trước khi xóa payload.
- Đã kiểm tra các nhánh sai OTP, expiry, resend cooldown/rotation, replay, concurrent verification, giới hạn nhập sai, SMTP failure và stale delivery bằng QA fixture; không gửi hàng loạt email. Production/3306 chưa được truy cập.

## Phase 5B — Forgot Password postflight — PARTIAL

- TypeScript và production build **PASS**; Auth/OAuth/OTP/SMTP/Session regression fixture **55/55 PASS**, MySQL persistence/distributed **17/17 PASS**, Session Registry MySQL/distributed **5/5 PASS**.
- Read-only QA vẫn đúng port 3328, nhưng PID Next.js thực tế `23792` trên port 3000 đang kết nối 3306; log runtime là `PERSISTENCE_DISABLED_REGISTRY_DISABLED`, còn `.env.local` trỏ `personal_site`/3306. Đây là nguyên nhân reset URL có thể đúng localhost nhưng dữ liệu postflight không xuất hiện trong QA.
- Đã bổ sung `security.password_reset` sau commit, correlation diagnostic không chứa token/hash/password và kiểm tra affected rows. Persistence/distributed regression sau thay đổi **17/17 PASS**; TypeScript/build/auth regression PASS. Browser Forgot Password chưa PASS cuối vì chưa được phép truy cập DB 3306; cần restart đúng QA Launcher rồi mới đối chiếu lại.
- Facebook OAuth, nhiều thiết bị, Linking/Unlinking và OAuth multi-tab vẫn PAUSED/NOT VERIFIED.

## Phase 5B — Forgot Password & Real Email final QA checkpoint — PASS — 03/12/2026

- QA runtime chạy qua launcher trên port `3102`, dùng `.next-qa`, kết nối MySQL `3328`, với persistent Auth/Session Registry; không truy cập `3306`.
- Correlation ID mới nhất `41b6c6ef-7213-4bb5-af69-cf44ec82730b` ghi nhận consume, transaction commit với `OK_REVOKED_2` và activity thành công.
- Reset token đã consumed; replay bị chặn bởi `used_at`; password hash mới tồn tại. Hai session Google cũ bị revoke `password_reset`, session password mới active; activity ghi `security.password_reset` và login thành công.
- Role Member, active state, email verification, Google identity và virtual IP được bảo toàn; không tạo trùng user/identity/IP. Cookie QA được namespace riêng.
- Regression cuối **65/65 PASS**, TypeScript/build PASS. Browser đã xác nhận mật khẩu cũ không dùng được và mật khẩu mới đăng nhập được.
- Chưa nghiệm thu: Facebook OAuth, multi-device, Linking/Unlinking, OAuth multi-tab. Trước Production cần hạ quyền `qa_runner` (hiện còn quyền `*.*`/quyền quản trị trên QA) và duy trì guard chống kết nối nhầm DB.
