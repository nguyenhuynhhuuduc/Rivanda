# SECURITY REMEDIATION REPORT — PHASE 3A (STRANGER CHAT P0)

- **Ngày thực hiện:** `2026-12-23` (ICT / `2026-12-23T14:13Z – 14:23Z`)
- **Workspace phát triển duy nhất:** `D:\personal-site` (branch `demo-v0.1`, base checkpoint `fd9456a1fc5364180987d13587bc2567f86a16c9`)
- **Phạm vi được phê duyệt:** Chỉ xử lý **`P0-01`** (Stranger Chat moderation bypass) và **`P0-02`** (Stranger Chat Report API trả HTTP 400 trong phiên đang hoạt động).
- **Trạng thái Git:** **CHƯA commit / CHƯA push** (chờ phê duyệt của chủ dự án).
- **Lưu ý bảo mật:** Báo cáo cục bộ này chứa phân tích lỗ hổng chi tiết, **không đưa vào Git commit công khai** (lưu cục bộ tại `D:\personal-site` để bàn giao).

---

## 1. Executive Summary

Phase 3A đã khắc phục dứt điểm cả hai lỗ hổng ưu tiên `P0` của Stranger Chat (`P0-01` và `P0-02`) theo quy trình TDD (`RED -> GREEN`), kiểm chứng tích hợp hai người dùng thật + SSE trên môi trường QA cô lập (`127.0.0.1:3307 / personal_site_migration_qa`), đồng thời xác minh database chính `127.0.0.1:3306 / personal_site` giữ nguyên **100% không thay đổi** và không phát sinh schema migration mới.

| Issue | Before | After | Test Evidence | Status |
|---|---|---|---|---|
| **P0-01: Stranger Chat Moderation Bypass** | Client gửi `confirmModeration: true` vượt qua cả `block` và `escalate` (trả `200`, lưu vào DB & phát qua SSE); trộn rule `warn` DB với `block`/`escalate` bị hạ cấp xuống `warn`; `warn` chấp nhận cờ client trần không qua server; `recordStrangerViolation` chạy trước `INSERT stranger_chat_messages` gây lỗi FK bị nuốt. | `block` và `escalate` bị **chặn vô điều kiện `422`** (không cờ/token nào override được, không lưu DB, không phát SSE); `moderateStrangerText()` luôn chọn mức **nghiêm ngặt nhất** (`escalate > block > warn > allow`); `warn` bắt buộc **token xác nhận HMAC-SHA256 một lần do server cấp** (`TTL 120s`, gắn chặt `userId + sessionId + contentHash`); ghi message trước rồi mới ghi violation FK. | TDD RED FAIL -> GREEN **`6/6` P0-01 unit tests PASS** (`tests/stranger-chat-security.test.cjs`) + **`4/4` live QA MySQL/HTTP/SSE PASS** (`blockNoBypass`, `escalateNoBypass`, `warnBoundTokenAndReplay`, `allowAndSse`) | **PASS** |
| **P0-02: Stranger Chat Report API HTTP 400 (Active Session)** | Báo cáo trong phiên đang chạy trả `400 "Thao tác không hợp lệ."` do nhánh `action === "report"` chỉ chạy khi phiên đã kết thúc; UUID/reason rỗng gây lỗi `503` thay vì `400`; `UNIQUE KEY` không chống trùng khi `message_id IS NULL`; cho phép tự báo cáo tin nhắn của mình hoặc báo cáo khi đang chờ ghép; thiếu transaction cho cặp report + evidence. | Hỗ trợ báo cáo đầy đủ cho **cả phiên đang hoạt động và phiên vừa kết thúc (15 phút)** trong transaction nguyên tử; xác thực `sessionId`/`messageId` (`400`), allowlist lý do (`400`), từ chối guest (`401`), non-participant (`403`), cross-session (`403`), self-message (`400`), phiên `waiting` chưa có đối phương (`409`); chống trùng lặp cho **cả `message_id IS NULL` lẫn `message_id != NULL`** (`409`); bảo toàn ẩn danh & không kết thúc phiên. | TDD RED FAIL -> GREEN **`3/3` P0-02 unit tests PASS** + **`4/4` live QA MySQL/HTTP PASS** (`activeMessageReportAndAnonymity`, `duplicateMessageReportRejected`, `activeSessionReportAndNullDedup`, `reportValidationAndAuthz`) | **PASS** |
| **Frontend Compatibility** | Nút "Gửi lại" (`warnPending`) không xóa khi đổi nội dung hoặc nhận `block`/`escalate`; nút "Gửi báo cáo" không khóa chống double-submit và không báo thành công rõ ràng. | Lưu `confirmationToken` chỉ khi server trả `requiresConfirmation: true`; tự xóa khi đổi text/phiên hoặc bị `block`/`escalate`; khóa nút trong khi gửi báo cáo (`reportSubmitting`) và hiển thị trạng thái thành công (`reportFeedback`). | `tests/stranger-chat-security.test.cjs` + `tests/community-v03.test.cjs` + `GET /discovery/stranger-chat` (`200` SSR) | **PASS** |
| **Browser E2E (2 browser contexts)** | Chưa có E2E trình duyệt cho Phase 3A. | `playwright` / `playwright-core` chưa được cài trong `node_modules` (không tự cài thêm dependency theo quy tắc Phase 3A). | Chưa chạy trình duyệt thật; đã thay thế bằng `12/12` live HTTP + SSE + MySQL `3307` giữa 2 phiên người dùng QA thật + 1 người ngoài phiên + Guest. | **BLOCKED / NOT_TESTED** |

> **Cảnh báo phạm vi:** Hoàn thành Phase 3A **CHƯA** có nghĩa toàn bộ bảo mật của TheLiems đã được vá — các lỗ hổng P1/P2 (AI quota, Message Requests, User Privacy, OAuth/CSRF, Admin Stranger Chat) vẫn mở cho Phase 3B+.

---

## 2. Security Baseline

Toàn bộ luồng Stranger Chat đã được đọc và xác minh trực tiếp từ mã nguồn thực tế trước khi sửa:
- **Routes:** `src/app/api/discovery/anonymous/route.ts` (handler chính), `src/app/api/discovery/stranger-chat/route.ts` (re-export `GET`, `POST`), `src/app/api/discovery/stranger-chat/stream/route.ts` (SSE snapshot mỗi 2.5s đọc từ `stranger_chat_messages`).
- **Domain helpers:** `src/lib/stranger-moderation.ts`, `src/lib/stranger-typing.ts`, `src/lib/community-privacy.ts` (`strangerChatSchemaReady`, `isBlockedEither`, `reserveChatRate`, `setBlock`).
- **Frontend:** `src/app/(light)/discovery/stranger-chat/page.tsx`, `src/app/(light)/discovery/stranger-chat/StrangerChatClient.tsx`.
- **Database tables (`014_community_connections.sql`):** `stranger_chat_sessions`, `stranger_chat_participants`, `stranger_chat_messages`, `stranger_chat_reports` (`UNIQUE uq_stranger_report (session_id, message_id, reporter_user_id)`), `stranger_chat_report_evidence`, `stranger_chat_moderation_rules`, `stranger_chat_violations` (`FK message_id -> stranger_chat_messages(id)`), `stranger_chat_penalties`.
- **Existing tests:** `tests/stranger-moderation.test.cjs` (2 test cơ bản), `tests/community-v03.test.cjs` (static checks). Thiếu hoàn toàn test cho `POST /api/discovery/anonymous` (bypass moderation, active report, authorization, duplicate, rollback).

---

## 3. P0-01 Root Cause

1. **Client-controlled bypass (`src/app/api/discovery/anonymous/route.ts:173`):** Điều kiện `if ((moderation.action === "block" || moderation.action === "escalate") && body.confirmModeration !== true)` tin tưởng cờ `confirmModeration` từ client cho cả `block` và `escalate`. Khi client gửi `confirmModeration: true`, server bỏ qua kiểm tra, chèn thẳng tin nhắn bị cấm vào `stranger_chat_messages`, và SSE `stream/route.ts` phát ngay cho đối phương.
2. **Client-controlled `warn` confirmation (`route.ts:177`):** Nhánh `warn` chỉ kiểm `body.confirmModeration !== true` mà không gắn xác nhận với người dùng, phiên, nội dung hay hạn dùng — cho phép client gửi `confirmModeration: true` ngay từ lần đầu để bỏ qua cảnh báo.
3. **Rule precedence downgrade (`src/lib/stranger-moderation.ts:50-62`):** `moderateStrangerText()` trả về ngay quy tắc DB đầu tiên khớp theo độ dài cụm từ và không đánh giá tiếp `BUILTIN_RULES`. Nếu tin nhắn chứa đồng thời cụm `warn` trong DB và cụm `block`/`escalate` trong built-in, kết quả bị hạ cấp xuống `warn`.
4. **Thứ tự FK sai (`route.ts:179-180`):** `recordStrangerViolation(..., { messageId })` chạy trước khi `INSERT INTO stranger_chat_messages (id, ...)`, dẫn tới lỗi FK `ER_NO_REFERENCED_ROW_2` bị nuốt trong `catch`.

---

## 4. P0-01 Remediation

- **[`src/lib/stranger-moderation.ts`](file:///d:/personal-site/src/lib/stranger-moderation.ts):**
  - Cập nhật [`moderateStrangerText`](file:///d:/personal-site/src/lib/stranger-moderation.ts#L183-L209) đánh giá **tất cả** quy tắc DB đang bật lẫn `BUILTIN_RULES` và luôn chọn hành động **nghiêm ngặt nhất** (`escalate > block > warn > allow`).
  - Bổ sung cơ chế xác nhận `warn` phía server không cần migration DB: [`issueWarnConfirmationToken`](file:///d:/personal-site/src/lib/stranger-moderation.ts#L60-L82) và [`consumeWarnConfirmationToken`](file:///d:/personal-site/src/lib/stranger-moderation.ts#L84-L141):
    - Ký bằng `HMAC-SHA256` với `SESSION_SECRET` phía server, đối chiếu bằng `timingSafeEqual`.
    - Ràng buộc cứng với `userId`, `sessionId`, `SHA-256(trimmed + normalized text)`, `action === "warn"`, thời hạn `TTL = 120s`, và `jti` dùng một lần (chống replay qua bộ nhớ có giới hạn và tự dọn mục hết hạn).
    - **Tuyệt đối không bao giờ cấp cho `block` hoặc `escalate`.**
- **[`src/app/api/discovery/anonymous/route.ts`](file:///d:/personal-site/src/app/api/discovery/anonymous/route.ts):**
  - Nhánh `block` và `escalate`: **luôn** gọi `recordStrangerViolation` (với `messageId: null`) và trả `422 { error, moderation, requiresConfirmation: false }` — không đọc `confirmModeration` hay token.
  - Nhánh `warn`: bắt buộc `body.confirmModeration === true` kèm `confirmationToken` hợp lệ do server cấp và tiêu thụ một lần; nếu thiếu/sai/hết hạn/đổi nội dung/đổi phiên/đổi user/replay -> cấp token mới và trả `422 { requiresConfirmation: true, confirmationToken }`, không ghi DB.
  - Đảo thứ tự ghi DB cho tin nhắn được phép: `INSERT INTO stranger_chat_messages` trước, sau đó mới gọi `recordStrangerViolation` với `messageId` (đảm bảo thỏa FK).
  - Bắt lỗi `textOf()` trả `400` thay vì `503` cho tin nhắn rỗng/quá giới hạn.

---

## 5. P0-02 Root Cause

1. **Điều kiện rẽ nhánh loại trừ phiên đang chạy (`src/app/api/discovery/anonymous/route.ts:127, 191`):** Dòng 127 viết `if (action === "report" && (!session || session.id !== sessionId))`. Khi người dùng báo cáo trong phiên đang `matched` (`session.id === sessionId`), nhánh này bị bỏ qua, trôi qua toàn bộ các action khác và rơi vào dòng 191 trả `HTTP 400 "Thao tác không hợp lệ."`.
2. **Xử lý trùng lặp thiếu toàn vẹn:** `UNIQUE KEY uq_stranger_report (session_id, message_id, reporter_user_id)` trong MySQL không chặn trùng lặp khi `message_id IS NULL`; với `message_id != NULL`, `INSERT IGNORE` bỏ qua bản ghi báo cáo nhưng câu lệnh tiếp theo vẫn chèn `stranger_chat_report_evidence` với `reportId` không tồn tại.
3. **Thiếu kiểm tra đầu vào & ngữ cảnh:** `idOf()` và `textOf()` ném ngoại lệ chưa bắt làm trả `503` thay vì `400`; chưa kiểm allowlist `STRANGER_REPORT_REASONS`; chưa chặn tự báo cáo tin nhắn của chính mình; chưa chặn báo cáo khi phiên mới `waiting` (chưa có đối phương); thiếu transaction bao quanh report + evidence và thiếu rate-limit cho report.

---

## 6. P0-02 Remediation

- **[`src/lib/stranger-moderation.ts`](file:///d:/personal-site/src/lib/stranger-moderation.ts):** Export `STRANGER_REPORT_REASONS` và [`isAllowedStrangerReportReason`](file:///d:/personal-site/src/lib/stranger-moderation.ts#L18-L20) làm nguồn chân lý chung.
- **[`src/app/api/discovery/anonymous/route.ts`](file:///d:/personal-site/src/app/api/discovery/anonymous/route.ts):**
  - Đổi thành `if (action === "report")` áp dụng thống nhất cho **cả phiên đang hoạt động lẫn phiên đã kết thúc trong cửa sổ 15 phút**.
  - Kiểm tra chặt đầu vào trả `400`: UUID `sessionId`, UUID `messageId` (nếu có), `reason` thuộc `STRANGER_REPORT_REASONS`, `description` chuỗi `<= 500` ký tự.
  - Rate-limit `reserveChatRate(user.id, "stranger_report", 5, 300)` (`429`).
  - Thực thi toàn bộ trong **DB transaction** (`beginTransaction` / `commit` / `rollback` / `release`):
    - Xác minh quyền tham gia phiên (`403` nếu không thuộc phiên hoặc quá cửa sổ 15 phút sau kết thúc).
    - Xác minh phiên từng có đối phương khác (`409` nếu mới ở trạng thái `waiting` một mình).
    - Nếu có `messageId`: xác minh tin nhắn thuộc đúng `sessionId` (`403`) và `sender_user_id !== user.id` (`400` không cho tự báo cáo tin nhắn của mình).
    - Khóa kiểm tra trùng `FOR UPDATE` xử lý cả `message_id IS NULL` lẫn `message_id = ?` -> trả `409 { duplicate: true }` nếu đã báo cáo trước đó.
    - Chèn `stranger_chat_reports` và `stranger_chat_report_evidence` (`body_snapshot`) nguyên tử trong cùng transaction; chỉ trả `{ ok: true }`, không tiết lộ ID người báo cáo hay đối phương và không thay đổi trạng thái phiên đang chạy.

---

## 7. Server-side Trust Boundaries

- **Identity:** `user.id` luôn lấy duy nhất từ `getCurrentUser()` (JWT session cookie đã xác thực phía server); không bao giờ tin `reporterUserId` hay `targetUserId` do client gửi.
- **Moderation decision:** Server luôn chạy lại `moderateStrangerText(text)` trên mọi request `action: "send"`; `block`/`escalate` không thể bị client override dưới mọi hình thức; `warn` chỉ được xác nhận bằng token HMAC-SHA256 một lần do chính server cấp cho đúng `(userId, sessionId, contentHash)`.
- **Persistence & SSE boundary:** Tin nhắn chỉ được `INSERT INTO stranger_chat_messages` (nguồn dữ liệu duy nhất của `GET` và SSE `/api/discovery/stranger-chat/stream`) sau khi qua toàn bộ cổng kiểm tra server; tin nhắn bị từ chối không bao giờ tồn tại trong DB hay luồng SSE.

---

## 8. Authorization Validation

Đã xác minh trên cả unit test và live QA server (`3307`):
- Guest (chưa đăng nhập) -> **`401`** (cả `start`, `send`, `report`, `stream`).
- User đăng nhập nhưng không phải thành viên của phiên (`USER_C`) -> **`403`** khi cố gắng báo cáo `sessionId`.
- Thành viên báo cáo `messageId` thuộc phiên khác -> **`403`**.
- Thành viên tự báo cáo tin nhắn của chính mình -> **`400`**.
- Thành viên báo cáo phiên `waiting` chưa có đối phương -> **`409`**.
- Thành viên hợp lệ trong phiên `matched` (active) hoặc vừa `ended` (< 15 phút) -> **`200`**.

---

## 9. Moderation Policy Validation

| Outcome | Hành vi trước sửa | Hành vi sau sửa (đã kiểm chứng) |
|---|---|---|
| `allow` | Lưu & gửi (`200`) | Lưu & gửi (`200`), `0` violation |
| `warn` | Client gửi `confirmModeration: true` vượt ngay lần đầu | Lần đầu luôn trả `422` + `confirmationToken` ký HMAC gắn `(user, session, content, 120s, 1-time)`. Gửi lại với đúng token trả `200`, ghi message + violation FK. Sai user/session/content/hết hạn/replay/thiếu token -> `422` |
| `block` | Bị bypass khi gửi `confirmModeration: true` | **Fail-closed vô điều kiện `422`** (`requiresConfirmation: false`), ghi violation (`message_id: null`), không lưu DB, không phát SSE |
| `escalate` | Bị bypass khi gửi `confirmModeration: true` | **Fail-closed vô điều kiện `422`** (`requiresConfirmation: false`), ghi violation (`message_id: null`), không lưu DB, không phát SSE |
| Mixed (`warn` + `block`/`escalate`) | Có thể rơi về `warn` nếu DB rule khớp trước | Luôn chọn mức nghiêm ngặt nhất (`escalate > block > warn`) |

---

## 10. Regression Tests Before Fix

Chạy [`tests/stranger-chat-security.test.cjs`](file:///d:/personal-site/tests/stranger-chat-security.test.cjs) **trước khi sửa code** (TDD RED):
- **Kết quả:** `2 PASS / 7 FAIL` (Exit code `1`) — xác nhận tái hiện chính xác cả 2 lỗ hổng:
  - `BLOCK` + `confirmModeration: true` -> trả `200` (kỳ vọng `422`)
  - `ESCALATE` + `confirmModeration: true` -> trả `200` (kỳ vọng `422`)
  - Trộn DB `warn` + built-in `escalate` -> trả `'warn'` (kỳ vọng `'escalate'`)
  - `WARN` + bare `confirmModeration: true` -> trả `200` (kỳ vọng `422`)
  - Report trong active matched session -> trả `400` (kỳ vọng `200`)
  - Blank reason trả `503` (kỳ vọng `400`) và các kiểm tra duplicate/validation thất bại đúng dự đoán.

---

## 11. Regression Tests After Fix

Chạy lại [`tests/stranger-chat-security.test.cjs`](file:///d:/personal-site/tests/stranger-chat-security.test.cjs) + [`tests/stranger-moderation.test.cjs`](file:///d:/personal-site/tests/stranger-moderation.test.cjs) + [`tests/community-v03.test.cjs`](file:///d:/personal-site/tests/community-v03.test.cjs) **sau khi sửa code** (TDD GREEN):
- **Kết quả:** **`13 / 13 PASS` (`0 FAIL`)**.

---

## 12. SQL and API Validation

Thực thi kiểm thử tích hợp thực tế trên môi trường QA cô lập (`127.0.0.1:3307 / personal_site_migration_qa` + `next dev` cô lập tại `127.0.0.1:3097`, `APP_ENV=full-qa`, tắt toàn bộ email/OAuth/AI trả phí, dùng 3 tài khoản test tổng hợp và dọn sạch sau kiểm thử, sau đó tắt sạch `mysqld:3307`):
- **`12 / 12` kịch bản thực tế PASS:**
  1. `guestDenied` (`401`) — **PASS**
  2. `matchmaking` (User A + User B -> `matched`) — **PASS**
  3. `allowAndSse` (gửi tin hợp lệ + nhận qua SSE `/api/discovery/stranger-chat/stream`) — **PASS**
  4. `blockNoBypass` (`422` dù `confirmModeration: true`, `0` dòng `stranger_chat_messages`, `1` dòng `stranger_chat_violations`, không xuất hiện trên SSE của User B) — **PASS**
  5. `escalateNoBypass` (`422` dù `confirmModeration: true`, `0` dòng `stranger_chat_messages`) — **PASS**
  6. `warnBoundTokenAndReplay` (bare `422` -> token hợp lệ `200` + FK violation row -> replay `422`) — **PASS**
  7. `activeMessageReportAndAnonymity` (báo cáo tin nhắn User B trong phiên `matched` -> `200`, `body_snapshot` lưu trong `stranger_chat_report_evidence`, phiên vẫn `matched`, User B không thấy lộ `uidA`) — **PASS**
  8. `duplicateMessageReportRejected` (`409 { duplicate: true }`) — **PASS**
  9. `activeSessionReportAndNullDedup` (báo cáo phiên `messageId: null` -> `200`, lặp lại -> `409`, đúng `1` dòng `message_id IS NULL` trong MySQL) — **PASS**
  10. `reportValidationAndAuthz` (User C non-participant `403`, tự báo cáo tin mình `400`, lý do sai `400`, UUID sai `400`) — **PASS**
  11. `authenticatedPageSsr` (`GET /discovery/stranger-chat` -> `200`) — **PASS**
  12. `leaveSession` (`leave` -> `ended`, User B nhận `status: "ended"`) — **PASS**

---

## 13. Frontend Validation

- Kiểm tra & cập nhật tối thiểu [`src/app/(light)/discovery/stranger-chat/StrangerChatClient.tsx`](file:///d:/personal-site/src/app/(light)/discovery/stranger-chat/StrangerChatClient.tsx):
  - Không thay đổi giao diện tổng thể, dark/light mode, responsive layout hay ngôn ngữ hiện có.
  - Chỉ hiển thị nút `"Gửi lại"` khi `warnPending && confirmationToken` (do server cấp khi `requiresConfirmation === true`); tuyệt đối không hiện nút bypass khi `block`/`escalate`.
  - Xóa ngay `warnPending` và `confirmationToken` khi người dùng sửa text, chuyển/kết thúc phiên, hoặc nhận lỗi không cho xác nhận.
  - Khóa nút `"Gửi báo cáo"` bằng `reportSubmitting` chống double-submit; hiển thị `reportFeedback` khi thành công và giữ nguyên phiên chat đang hoạt động.
- Xác minh tương thích ngược với tất cả kiểm tra tĩnh trong `tests/community-v03.test.cjs` (**PASS**) và SSR `GET /discovery/stranger-chat` (`200`).

---

## 14. Browser E2E Results

- **Trạng thái:** **`BLOCKED / NOT_TESTED`**
- **Lý do thực tế:** Workspace `D:\personal-site` hiện không cài `playwright` hay `playwright-core` trong `node_modules` (và không có lệnh `chrome`/`msedge` trên PATH trong sandbox); tuân thủ nghiêm nguyên tắc Phase 3A không tự ý cài thêm dependency mới.
- **Mức kiểm chứng thay thế đã chạy:** Đã kiểm chứng đầy đủ hai người dùng thật qua live HTTP + SSE + MySQL QA `3307` (`12/12 PASS`, Mục 12), nhưng không ghi là Browser E2E PASS.

---

## 15. TypeScript Results

- **Lệnh:** `node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false`
- **Kết quả:** **`PASS`** (Exit code `0`, `0` lỗi).

---

## 16. Existing Unit Test Results

- **29 bộ test nền đã PASS ở Phase 2D:** **`168 / 168 PASS`** (`0` fail, `0` regression mới).
- **12–13 ca test cũ có drift từ Phase 1:** Giữ nguyên chưa sửa theo đúng phạm vi Phase 3A (không phải regression mới).

---

## 17. New Security Test Results

- **File mới:** [`tests/stranger-chat-security.test.cjs`](file:///d:/personal-site/tests/stranger-chat-security.test.cjs)
- **Kết quả:** **`10 / 10 PASS`** (`0` fail), nâng tổng bộ test chạy xác minh lên **`178 / 178 PASS`** (`16.74s`).

---

## 18. Database Unchanged Verification

Kiểm tra đối chiếu `127.0.0.1:3306 / personal_site` trước và sau Phase 3A (`main-post-2d-final.json` vs `main-post-3a.json` + content fingerprint `fingerprints-main-pre.json` vs sau Phase 3A):
- **`mainDbUnchangedInPhase3A`:** **`true`** (`diffs = []`)
- **`fingerprintDiffs`:** **`[]`** (`54/54` bảng dữ liệu gốc giữ nguyên 100% SHA-256)
- Giữ nguyên: `79` tables, `565` columns, `108` distinct FKs, `67` CHECK constraints, `222` distinct indexes, `11` `schema_migrations`, `6` singleton markers, `008` `DEFERRED`, và cả `3` drift.
- Môi trường QA `mysqld:3307` đã được tắt sạch (`Normal shutdown`), datadir QA được giữ nguyên.

---

## 19. Git Diff and Changed Files

Branch: **`demo-v0.1`** (`[ahead 1]`, HEAD `fd9456a`, **chưa `git add` / commit / push**).

| File | Trạng thái | Lý do thay đổi |
|---|---|---|
| [`src/lib/stranger-moderation.ts`](file:///d:/personal-site/src/lib/stranger-moderation.ts) | Modified (`+165 / -8`) | Đánh giá rule mức nghiêm ngặt nhất; bổ sung token xác nhận `warn` ký HMAC-SHA256 một lần gắn user/session/content/TTL; export `STRANGER_REPORT_REASONS`. |
| [`src/app/api/discovery/anonymous/route.ts`](file:///d:/personal-site/src/app/api/discovery/anonymous/route.ts) | Modified (`+164 / -25`) | Vá `P0-01` (chặn vô điều kiện `block`/`escalate`, xác thực token `warn`, đúng thứ tự FK violation) và `P0-02` (báo cáo phiên active trong transaction, kiểm tra quyền/UUID/reason/self-report/waiting/duplicate `NULL`). |
| [`src/app/(light)/discovery/stranger-chat/StrangerChatClient.tsx`](file:///d:/personal-site/src/app/(light)/discovery/stranger-chat/StrangerChatClient.tsx) | Modified (`+81 / -10`) | Lưu & gửi `confirmationToken` chỉ cho `warn`, tự xóa khi đổi text/`block`/`escalate`, khóa chống double-submit & hiển thị feedback cho Report dialog. |
| [`tests/stranger-chat-security.test.cjs`](file:///d:/personal-site/tests/stranger-chat-security.test.cjs) | Created (`10` tests) | Bộ regression & security tests TDD bao phủ đầy đủ `P0-01`, `P0-02`, token expiry/replay/binding, authorization, duplicate, rollback và SSE snapshot. |
| [`PROJECT_STATUS.md`](file:///d:/personal-site/PROJECT_STATUS.md) | Modified (`+6 / -6`) | Cập nhật trạng thái tổng quát Phase 3A (không ghi chi tiết khai thác). |
| [`PROJECT_CONTEXT.md`](file:///d:/personal-site/PROJECT_CONTEXT.md) | Modified (`+10`) | Bổ sung Mục 22 ghi nhận mốc Phase 3A (không ghi chi tiết khai thác). |
| [`SECURITY_REMEDIATION_PHASE_3A_REPORT.md`](file:///d:/personal-site/SECURITY_REMEDIATION_PHASE_3A_REPORT.md) | Created (local only) | Báo cáo chi tiết Phase 3A (không đưa vào commit công khai). |

Tất cả các file chưa duyệt dọn dẹp (`TheLiems-Backupsmessenger-*.sql`, `scripts/apply-auth-qa-fixture.cjs`, `picture-title/`, các báo cáo audit cục bộ, thư mục backup và QA datadirs) được bảo toàn nguyên trạng.

---

## 20. Remaining Security Risks

Các lỗ hổng ngoài phạm vi Phase 3A vẫn còn mở:
1. **[P1 / HIGH]** TheLiems AI quota enforcement & `aiUsageStats()` double-count (`src/lib/ai/rate-limit.ts`, `src/lib/ai/config.ts`).
2. **[P1 / HIGH]** Message Requests block bypass & `allowMessages="followers"` (`src/lib/chat/store.ts`).
3. **[P1 / HIGH]** User Privacy navigation link & `profileVisibility` enforcement (`account/layout.tsx`, `profile/[id]/page.tsx`, `interactions.ts`).
4. **[P1 / MEDIUM–HIGH]** OAuth cookie `"session"` hardcode & CSRF `/account/security`.
5. **[P1 / MEDIUM–HIGH]** Admin Stranger Chat quyền Moderator & rollback leak ở nhánh `409`.
6. **[P2]** Plaintext SQL dumps tại gốc repo, `apply-auth-qa-fixture.cjs`, 12 test cũ drift, member delete safety, 3 schema drift, dữ liệu Railway chưa backup.
7. **Lưu ý vận hành nhỏ của `warn` token:** Bộ nhớ chống replay `consumedConfirmationTokens` nằm trong process Node.js (đủ mạnh cho kiến trúc single-instance hiện tại và không cần thêm migration DB; nếu tương lai chạy đa instance, có thể chuyển sang bảng DB hoặc Redis ở giai đoạn kiến trúc sau).

---

## 21. Recommended Commit

Sau khi chủ dự án duyệt, đề xuất chỉ stage tường minh **6 file an toàn** (loại trừ `SECURITY_REMEDIATION_PHASE_3A_REPORT.md` và các file ngoài phạm vi):
- `src/lib/stranger-moderation.ts`
- `src/app/api/discovery/anonymous/route.ts`
- `src/app/(light)/discovery/stranger-chat/StrangerChatClient.tsx`
- `tests/stranger-chat-security.test.cjs`
- `PROJECT_STATUS.md`
- `PROJECT_CONTEXT.md`

Commit message đề xuất (local commit trên nhánh `demo-v0.1`, chưa push):
```text
fix(security): enforce stranger chat moderation and report authorization
```

---

## 22. Phase 3B Readiness

- Nền tảng `demo-v0.1` + DB local `79` bảng + QA `3307` đã sẵn sàng cho **Phase 3B (P1 Security Remediation)**:
  - Đề xuất chia gọn Phase 3B theo nhóm rủi ro tài chính/quyền riêng tư cao nhất: **TheLiems AI quota & usage double-count (`P1-1`)** và/hoặc **Message Requests block bypass + User Privacy (`P1-2`, `P1-3`)**.
- Chờ chủ dự án phê duyệt: (1) commit local cho Phase 3A, và (2) phạm vi cụ thể của Phase 3B.
