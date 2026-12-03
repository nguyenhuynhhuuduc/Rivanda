# Authentication Phase 3 — Account & Session Security

Trạng thái: triển khai và kiểm thử cô lập trên MySQL QA; **chưa bật trên DB website**.

## Kiến trúc

- JWT HS256 hiện tại vẫn là bearer cookie HttpOnly, SameSite=Lax, thời hạn 7 ngày và credential stamp ràng buộc password hash.
- Khi `AUTH_SESSION_REGISTRY=mysql`, JWT phải có `sid` CSPRNG 32 byte (base64url). Chỉ SHA-256 digest của `sid` được lưu trong `auth_session_registry`; token thô, password, OTP, OAuth code/token không lưu DB.
- Mọi request xác thực kiểm tra chữ ký, expiry, account active, credential stamp và registry row còn hạn/chưa revoke. Thiếu `sid` hoặc registry/schema lỗi đều fail closed; không fallback âm thầm.
- `last_active_at` chỉ cập nhật khi đã quá 5 phút. Cleanup bounded tối đa 1.000 dòng, giữ revoked record 90 ngày.

## Schema/migration 013 revision 1

`sql/planned/013_auth_session_security.sql` là migration additive QA-only, phụ thuộc marker 012/2:

| Bảng | Mục đích |
|---|---|
| `auth_session_registry` | digest phiên, user, auth method, user-agent giới hạn, hash IP, lifecycle/revoke |
| `auth_reauth_grants` | grant một lần, TTL tối đa 5 phút, bind user + session + purpose |
| `auth_session_security_schema_state` | marker 13/1 |

Migration mở rộng enum OAuth flow với purpose `reauth` và cập nhật CHECK binding. FK session/user dùng `ON DELETE CASCADE`; unique/PK digest chống trùng. Activity bảo mật tái sử dụng `activity_logs`, không tạo hệ thống log thứ hai.

Runner `scripts/migrate-auth-013.cjs` chỉ cho phép loopback QA, port khác 3306, DB `auth_qa_*`, datadir/maintenance/receipt/checksum hợp lệ, marker 012/2 và history 012. Runner từ chối partial/already-applied, backup sai hoặc schema thiếu; không tạo DB và không chạy startup.

## Quyền và lifecycle

- Đăng xuất hiện tại revoke đúng session; revoke một phiên khác dùng digest do server đối chiếu owner; revoke-all/others không nhận user ID tin cậy từ client.
- Đổi/reset password revoke session cũ trong transaction; CAS password vẫn giữ nguyên. Khóa tài khoản revoke session trong transaction.
- OAuth link giữ session binding/provider uniqueness. Unlink khóa user, kiểm tra còn password/identity, không cho xóa phương thức cuối; concurrent unlink được serialize.
- OAuth-only đặt password hoặc unlink cần OAuth re-auth flow, grant một lần bind session/purpose. Tài khoản có password yêu cầu password hiện tại. Không tự merge theo email.
- Account Security hiển thị email verification (`email_verified_at`), session/device tối thiểu, revoke controls và activity gần đây; UI không thay thế server authorization.

## QA evidence

- MySQL QA 8.0.46, loopback 3328, datadir riêng, fixture tổng hợp; không kết nối MySQL80/3306.
- Clone từ backup r2: `--check` PASS, apply 013 PASS; postflight 35 bảng tổng, 35 FK, marker/history 013 = 13/1 và 1 dòng.
- `tests/auth-session-registry.mysql.test.cjs` + `tests/auth-session-registry.distributed.mysql.test.cjs`: **5/5 PASS** (lifecycle/throttle, concurrent revoke + owner scope, one-time re-auth, bounded cleanup và create/validate/revoke giữa Node process độc lập).
- Auth/OAuth/security regression: **74/74 PASS**; TypeScript PASS. Build vẫn phụ thuộc khả năng tải Google Fonts của môi trường; lint chưa có script.

## Kích hoạt/rollback

Chỉ bật đồng thời `AUTH_PERSISTENCE=mysql` (012/2) và `AUTH_SESSION_REGISTRY=mysql` sau khi migration 013 được phê duyệt và postflight trên môi trường đích đạt. Khi bật, JWT legacy không có `sid` phải đăng nhập lại. Rollback ứng dụng an toàn chỉ sau maintenance; không hạ code để legacy token bypass revoke. Migration website/Production và deploy nằm ngoài Phase 3.
