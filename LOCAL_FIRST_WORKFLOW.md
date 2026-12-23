# THELIEMS — QUY TRÌNH PHÁT TRIỂN LOCAL-FIRST

- **Ngày thiết lập:** 23/12/2026
- **Hai thư mục chính thức duy nhất trên máy local:**
  1. **`D:\personal-site`** — thư mục **DUY NHẤT** để phát triển và chỉnh sửa source code (Source of Truth chính thức, nhánh `demo-v0.1`).
  2. **`D:\TheLiems-Backups`** — kho sao lưu duy nhất (backup database, backup media và backup source code tại `D:\TheLiems-Backups\source-backups\`), chỉ phục vụ sao lưu, kiểm chứng và khôi phục khi cần thiết.
- **GitHub (lưu trữ phiên bản):** `https://github.com/nguyenhuynhhuuduc/Rivanda`
- **Môi trường vận hành & định hướng hosting:** Hiện cấu hình vận hành cũ đang gắn với Railway (`OFFLINE`, không phát sinh chi phí, giữ nguyên chưa thay đổi). Định hướng chính thức từ Phase 2C: **hoàn thiện TheLiems trên local trước, sau đó khảo sát và chuyển sang nền tảng hosting miễn phí phù hợp theo kiến trúc portable (chưa chọn nhà cung cấp cụ thể)**.

---

## 1. NGUYÊN TẮC CỐT LÕI

```text
LOCAL (D:\personal-site) -> TEST -> REVIEW & COMMIT -> GITHUB -> RAILWAY
```

1. **Mọi thay đổi mã nguồn phải tồn tại, chạy và được kiểm tra tại `D:\personal-site` trước** khi đẩy lên GitHub hoặc triển khai Railway.
2. **GitHub chỉ là kho lưu trữ và quản lý phiên bản** — không phát triển, sửa trực tiếp trên GitHub Web UI hoặc tự merge PR khi chưa kéo về local kiểm thử.
3. **Railway chỉ là môi trường vận hành** — không chỉnh sửa mã nguồn trực tiếp trên container Railway, không tự ý đổi cấu hình/Variables/gói thanh toán khi chưa có phê duyệt.
4. **Source code và dữ liệu runtime tách biệt hoàn toàn:** Không đưa `.env.local`, mật khẩu, API key, database dump hay file `uploads/` cá nhân lên GitHub.

---

## 2. QUY TRÌNH PHÁT TRIỂN LOCAL (HÀNG NGÀY)

### Bước 1 — Chuẩn bị trước khi làm bất kỳ task nào
1. Đọc `AGENTS.md`, `PROJECT_CONTEXT.md`, `PROJECT_STATUS.md` và `PROJECT_SOURCE_MAP.md`.
2. Kiểm tra trạng thái Git cục bộ:
   ```powershell
   git -C D:\personal-site status --short --branch
   git -C D:\personal-site branch -vv
   ```
3. Kiểm tra nhanh (chỉ đọc) xem GitHub có thay đổi ngoài máy local không:
   ```powershell
   git -C D:\personal-site ls-remote --symref origin
   ```
   - Nếu SHA `refs/heads/demo-v0.1` trên GitHub **khác** local → **DỪNG LẠI**, đối chiếu thay đổi trước khi làm tiếp.
4. Xác định rõ phạm vi task, file sẽ sửa, bảng DB/API liên quan và hành vi phải giữ nguyên.

### Bước 2 — Chỉnh sửa & chạy local độc lập với Railway
1. Sửa code trực tiếp trong `D:\personal-site` theo phạm vi được giao (**nhỏ nhất nhưng đầy đủ**).
2. Chạy dev server trên máy local (sử dụng MySQL local `127.0.0.1:3306 / personal_site` và `D:\personal-site\uploads`, hoàn toàn độc lập với Railway):
   ```powershell
   npm run dev
   ```
3. Kiểm tra giao diện thực tế tại `http://localhost:3000` (Light/Dark, desktop/mobile, console không lỗi).

### Bước 3 — Kiểm thử bắt buộc trước khi bàn giao
Chạy các kiểm tra tương ứng với phạm vi thay đổi:
1. **TypeScript (bắt buộc cho mọi thay đổi code):**
   ```powershell
   node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false
   ```
2. **Unit / Static / Regression tests không chạm DB thật:**
   ```powershell
   node --test tests/<test-lien-quan>.test.cjs
   ```
3. **MySQL QA tests (chỉ khi sửa DB/Auth/Migration):** Bắt buộc chạy trên **MySQL QA cô lập** (cổng `3328` / `3338` / `3348`, DB `auth_qa_*` hoặc `full_qa_theliems_*`), tuyệt đối không dùng DB thật `3306` hay DB Railway để chạy test ghi dữ liệu.
4. **Kiểm tra regression & tài liệu:** Xác nhận không làm vỡ route/tính năng lân cận; cập nhật `PROJECT_STATUS.md`, `PROJECT_SOURCE_MAP.md` hoặc `PROJECT_CONTEXT.md` nếu cấu trúc/trạng thái thay đổi.

---

## 3. QUY TRÌNH SỬ DỤNG ANTIGRAVITY & CODEX

### Khi dùng Antigravity (trên máy local)
- Làm việc trực tiếp tại `D:\personal-site`, tuân thủ `AGENTS.md`.
- Sau mỗi task: báo cáo rõ file đã sửa, `git diff --stat`, kết quả `tsc`/test, và **dừng chờ người dùng phê duyệt commit/push**.

### Khi dùng OpenAI Codex (Cloud hoặc Local)
- **Không** để Codex Cloud tự ý merge Pull Request trên GitHub.
- **Không** để Codex Cloud push trực tiếp vào nhánh triển khai (`demo-v0.1` hoặc `main`).
- Nếu Codex Cloud tạo một nhánh đề xuất (ví dụ `codex/<ten-task>`) hoặc Pull Request:
  1. Không bấm Merge ngay trên GitHub.
  2. Nếu cần clone source GitHub để đối chiếu, chỉ sử dụng một thư mục kiểm toán tạm thời riêng biệt (không dùng làm workspace phát triển thứ hai) để review diff, rồi tích hợp và kiểm thử `tsc`/test/`localhost` tại `D:\personal-site`.
  3. Chỉ tích hợp vào `demo-v0.1` tại `D:\personal-site` sau khi chủ dự án duyệt.
- Không để tồn tại phiên bản đã phát hành trên GitHub mà local không có bản tương ứng.

---

## 4. QUY TRÌNH GIT COMMIT & PUSH

1. **Trước khi commit:**
   - Kiểm tra `git status --short` và `git diff` để chắc chắn không lọt `.env.local`, file `.sql` dump, file `uploads/`, hay file rác tạm.
   - Chờ chủ dự án xác nhận nội dung thay đổi và thông điệp commit.
2. **Trước khi `git push`:**
   - **CẢNH BÁO BẮT BUỘC:** Service `sincere-celebration` trên Railway đang gắn **auto-deploy vào nhánh `demo-v0.1`** của `nguyenhuynhhuuduc/Rivanda`. Do đó, mọi lệnh `git push origin demo-v0.1` **có thể tự động kích hoạt build & deploy lên Railway** (khi dịch vụ Railway đang hoạt động).
   - **Chỉ được `git push` khi chủ dự án phê duyệt rõ ràng cả việc push lẫn khả năng kích hoạt deploy Railway.**
   - **Đề xuất kiểm soát deploy chặt hơn (chờ chủ dự án duyệt trên Railway Dashboard):** Tắt auto-deploy hoặc tách nhánh `develop` (đẩy code hàng ngày) riêng khỏi nhánh deploy `demo-v0.1` / `production`, hoặc bật *Wait for CI* trước khi Railway deploy. Không tự ý thay đổi cấu hình Railway nếu chưa được giao.
3. **Quy tắc nhánh `main`:**
   - **Không chuyển nhánh triển khai sang `main`** và không merge `demo-v0.1` → `main` khi chưa có sự phê duyệt rõ ràng của chủ dự án.
   - Không bao giờ dùng `git push --force`, `git reset --hard`, hoặc `git clean -fd` trên nhánh đang làm việc mà chưa sao lưu và được duyệt.

---

## 5. QUY TRÌNH DEPLOY LÊN RAILWAY

1. **Điều kiện tiên quyết:**
   - Code đã qua `tsc`, test liên quan, và kiểm tra trên `localhost`.
   - Đã có **backup DB + Media mới nhất** trong `D:\TheLiems-Backups` (xác minh restore PASS) nếu đợt deploy có đụng tới DB/storage.
   - Đã rà soát thay đổi biến môi trường (chỉ cập nhật trực tiếp trên Railway Variables, không đưa vào Git/chat).
   - Nếu có migration mới: chạy migration bằng runner có kiểm soát qua tunnel **trước/theo đúng kế hoạch**, không dùng `preDeployCommand` để tự chạy migration.
2. **Thực hiện deploy:**
   - Chỉ thực hiện sau khi chủ dự án phê duyệt.
   - Theo dõi log build Dockerfile, startup `container-entrypoint.mjs` (mount `/app/uploads`, hạ quyền UID 1000, preflight `check-staging.mjs`), và healthcheck `GET /api/health` (`200 OK`).
3. **Smoke test sau deploy (chỉ đọc / dữ liệu kiểm thử được phép):**
   - Kiểm tra `/api/health`, Home, Login, `/FounderTheLiems`, `/journeystory`, `/documents/blog`, `/discovery`, và cổng bảo vệ staging nếu đang bật.

---

## 6. QUY TRÌNH ROLLBACK

Tách biệt rõ **Rollback Code** và **Rollback Dữ liệu**:

1. **Rollback Code (khi bản build/runtime mới lỗi logic/UI, chưa thay đổi phá hủy DB):**
   - Cách 1 (Railway Dashboard): Redeploy lại Deployment ID ổn định liền trước (ví dụ mốc đã xác minh `ecc2922` / deployment ID tương ứng).
   - Cách 2 (Git local): Tạo commit `git revert <sha>` tại `D:\personal-site`, kiểm thử local rồi push sau khi chủ dự án duyệt (tránh force-push làm mất lịch sử).
2. **Rollback Database & Media (chỉ khi sự cố dữ liệu nghiêm trọng và có phê duyệt riêng):**
   - **Tuyệt đối không restore đè trực tiếp lên DB/Volume đang chạy mà chưa chụp snapshot hiện trạng.**
   - Khôi phục bản backup đã xác minh từ `D:\TheLiems-Backups` vào một DB/clone kiểm thử trước, đối chiếu số bảng/FK/checksum, rồi mới áp dụng quy trình khôi phục có kiểm soát.
   - **Lưu ý đặc biệt về Discovery Storage:** Nếu đổi sang instance MySQL mới (đổi `@@server_uuid`), file `<UPLOAD_DIR>/discovery/.discovery-storage.json` sẽ báo `STORAGE_DATABASE_BINDING_MISMATCH` và cần quy trình đồng bộ riêng có kiểm soát.

---

## 7. QUY TRÌNH BACKUP

### A. Backup Source Code (`D:\TheLiems-Backups\source-backups\`)
- Thực hiện trước các mốc lớn (thống nhất source, refactor lớn, nâng cấp framework, merge nhánh).
- Cấu trúc: `D:\TheLiems-Backups\source-backups\<ten-moc>-<YYYYMMDD-HHMMSS>\`
- **Bao gồm:** toàn bộ mã nguồn, `.git/` (lịch sử + nhánh), uncommitted/untracked source, `sql/`, `scripts/`, `tests/`, `docs/`, template cấu hình (`.env.example`, `Dockerfile`, `railway.json`).
- **Loại trừ bắt buộc:** `node_modules/`, `.next*`, `uploads/`, `backup/`, `.env*` chứa bí mật thật, file `.sql` dump dữ liệu thật, cache/log tạm.
- Luôn xuất kèm `BACKUP-MANIFEST.json` và `CHECKSUMS.sha256` để kiểm chứng toàn vẹn. Không di chuyển, đổi tên hay ghi đè backup cũ.

### B. Backup Database & Media (`D:\TheLiems-Backups\`)
- Thực hiện trước mọi đợt migration hoặc thay đổi dữ liệu trên Railway.
- Lưu trữ tập trung trong `D:\TheLiems-Backups` (tách biệt hoàn toàn khỏi `D:\personal-site`; không bao giờ lưu dump plaintext vào repo Git).
- **Cảnh báo khóa mã hóa DPAPI:** Các bản backup v0.4/v0.5 hiện mã hóa khóa bằng Windows `DPAPI CurrentUser`. Nếu dự định chuyển máy hoặc cài lại Windows, cần lên kế hoạch xuất/đóng gói khóa mã hóa bằng mật khẩu mạnh độc lập (ví dụ passphrase AES-256 / KeePass / Bitwarden) khi chủ dự án phê duyệt.

### C. Phương án đề xuất sao lưu cấu hình bí mật (`.env.local` & Railway Variables)
- **Không** lưu `.env.local` dạng văn bản rõ vào `D:\TheLiems-Backups\source-backups\` hay GitHub.
- Đề xuất: Lưu tên biến và giá trị bí mật trong **Password Manager (Bitwarden / 1Password / KeePassXC)** hoặc mã hóa file `.env` cục bộ bằng `age` / `gpg` / `7z AES-256` có mật khẩu riêng và cất ngoài thư mục repo. Chỉ thực hiện khi chủ dự án xác nhận.
