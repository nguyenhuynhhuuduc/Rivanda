# BÁO CÁO HOÀN THÀNH THỐNG NHẤT LOCAL-FIRST SOURCE OF TRUTH

- **Ngày thực hiện:** 23/12/2026 (múi giờ +07:00)
- **Source of Truth chính thức:** `D:\personal-site` (nhánh `demo-v0.1`, commit `ecc29223c2c6b78e3bd1fadeda18f48490e80658`)
- **Phạm vi thực hiện:** Xác minh đầy đủ mã nguồn cấp từng file (548 blobs), tạo bản sao lưu source an toàn trước thống nhất có manifest & SHA-256, kiểm kê 24 module, kiểm tra MySQL local & chạy thử dev server localhost độc lập với Railway, thiết lập quy trình Local-First trong `AGENTS.md` và lập bộ tài liệu quản trị dự án.
- **Cam kết an toàn:** Không chỉnh sửa mã nguồn ứng dụng (`src/`), không chạy migration/seed, không thay đổi database local hay Railway, không `git commit`/`push`/`pull`/`merge`/`reset`, không đụng tới Railway Billing/Variables, không ghi đè hay xóa backup cũ, không làm lộ bất kỳ bí mật nào.

---

## TRẢ LỜI TRỰC TIẾP 12 CÂU HỎI NGHIỆM THU

### 1. Local có đầy đủ source chưa?
**CÓ — ĐẦY ĐỦ 100%.** Đối chiếu cấp từng file (không chỉ dựa trên commit SHA) bằng GitHub Git Trees API (`?recursive=1`, `truncated: false`) so với `git ls-tree -r ecc2922` tại `D:\personal-site` xác nhận:
- GitHub `demo-v0.1` (`ecc2922`): **`548` file (blobs)**.
- Local `demo-v0.1` (`ecc2922`): **`548` file (blobs)**.
- File chỉ có trên GitHub: **`0`**.
- File sai lệch blob SHA-1: **`0`**.
- Không có Git LFS (`.gitattributes`: không tồn tại), không có Git submodules (`.gitmodules`: không tồn tại).
- Trên ổ đĩa làm việc (working tree), `546/548` file trùng nguyên vẹn; chỉ có 2 file ảnh logo cũ đã bị xóa unstaged (`picture-title/logo-web1.png`, `picture-title/logo.jpg`) vốn không còn được bất kỳ file nào trong `src/` tham chiếu (và vẫn còn nguyên trong Git object DB của `ecc2922`).

### 2. GitHub có file nào local chưa có không?
**KHÔNG (`0` file).** Không cần clone thư mục kiểm toán tạm thời, không cần `git pull`, không cần merge hay bổ sung file nào từ GitHub.

### 3. Codex có thay đổi nào chưa được tích hợp không?
- Trên repository GitHub `nguyenhuynhhuuduc/Rivanda`: **KHÔNG (`0` branch `codex/*`, `0` Pull Request open/merged/closed, `0` commit ngoài `D:\personal-site`)**. Toàn bộ 40 commit của lịch sử đều được tạo ở local và push trực tiếp lên `origin/demo-v0.1` bởi `nguyenhuynhhuuduc`.
- **Giới hạn chưa xác minh (`UNKNOWN`):** Không có quyền truy cập giao diện/API OpenAI Codex Cloud để xem các task nháp chưa từng push lên `Rivanda`, hoặc các repository **private khác** ngoài `Rivanda` (nếu có).

### 4. Railway đang sử dụng phiên bản nào?
- Project **`TheLiems`** (`7d5099dd-5623-41c5-a103-0b4fd61c6a27`), environment duy nhất **`staging`**, service **`sincere-celebration`** (gắn domain `theliems.blog` & `theliems.up.railway.app`) cấu hình auto-deploy từ **`nguyenhuynhhuuduc/Rivanda` nhánh `demo-v0.1`**.
- Bản deploy thành công cuối cùng là deployment **`a12511b5-9d14-42b4-9c0d-84d15d77bed5`** chạy đúng commit **`ecc2922`** (ngày 06/12/2026).
- **Trạng thái hiện tại (23/12/2026):** **OFFLINE / BLOCKED** — cả `sincere-celebration` và `MySQL` đều đang ở trạng thái `REMOVED` (`activeDeployments: []`) từ **`23/12/2026 17:49:19 +07:00`** sau khi mức sử dụng gói Trial đạt **`$5.20`** (vượt `$5.00` credit). Hai Volume (`/app/uploads` `343,84 MB` & `/var/lib/mysql` `171,61 MB`) vẫn ở trạng thái **`READY`**.

### 5. Những file source nào đã được bổ sung từ GitHub/nơi khác?
**Không có (`0` file source ứng dụng cần bổ sung)** vì `D:\personal-site` đã chứa 100% toàn bộ 548 file của phiên bản mới nhất `ecc2922`.

### 6. Những file nào chưa thể bổ sung?
- **Về source code:** Không có file nào thiếu trên `nguyenhuynhhuuduc/Rivanda`. *(Chỉ giữ `UNKNOWN` đối với task nháp nội bộ Codex Cloud hoặc repo private khác nếu tồn tại.)*
- **Về dữ liệu runtime (KHÔNG thuộc source code):** Dữ liệu Database & ~53 MB ảnh/media mới phát sinh trên Railway trong giai đoạn **06/12 → 23/12/2026** (chênh giữa `290,4 MB` backup 06/12 và `343,84 MB` hiện tại trên Volume) hiện ở trạng thái **`BLOCKED`** do Railway `staging` đang dừng (hết Trial) và cần bạn quyết định khôi phục dịch vụ/chụp backup sau.

### 7. Backup source được lưu ở đâu?
Đã tạo thành công bản sao lưu sạch **trước khi chỉnh sửa bất kỳ tài liệu nào**, sau đó sao chép và kiểm chứng toàn vẹn vào vị trí thống nhất theo mô hình **2 thư mục chính (`D:\personal-site` & `D:\TheLiems-Backups`)**:
- **Vị trí chính thức mới:** `D:\TheLiems-Backups\source-backups\pre-unification-20261223-193600`
- **Bản sao lưu gốc (giữ nguyên chờ bạn xác nhận xóa):** `D:\TheLiems-Source-Backups\pre-unification-20261223-193600`
- **Quy mô & kiểm chứng tại vị trí chính thức:** **`3.124` file nguồn/Git** (`3.126` file tính cả `BACKUP-MANIFEST.json` và `CHECKSUMS.sha256`), **`137,86 MB`** (bao gồm toàn bộ mã nguồn, `.git/` history & branches, uncommitted/untracked source, `sql/`, `scripts/`, `tests/`, `docs/`, `.env.example`, `Dockerfile`, `railway.json`).
- **Kiểm chứng toàn vẹn sau khi sao chép:** Khớp file count (`3.126 / 3.126`), **`3.124 / 3.124` file PASS SHA-256** theo `CHECKSUMS.sha256` (`sha256: 56b703202932c1cb4701c08bd94b7546995963877888f4da13c14b119564d7ff`, `0` mismatch).
- **Bảo mật (`secretsExcluded: true`):** Đã loại trừ hoàn toàn `.env.local`, `node_modules/`, `.next*`, `uploads/`, `backup/`, 2 file `.sql` dump ở gốc repo, `tsconfig.tsbuildinfo`, `next-env.d.ts`. Không di chuyển, đổi tên hay ghi đè bất kỳ backup cũ nào trong `D:\TheLiems-Backups`.
- *(Gợi ý sao lưu bí mật riêng: dùng Password Manager hoặc mã hóa `.env.local` bằng `age`/`gpg`/`7z AES-256` ngoài repo — chờ bạn xác nhận trước khi thực hiện.)*

### 8. Database và media đã đầy đủ chưa?
- **Media cục bộ (`D:\personal-site\uploads`):** Có ~**277,2 MB** (`481` file ảnh gốc + 4 thư mục con `founder-profile`, `editor-images`, `chat-attachments`, `profile-covers`), khớp gần hoàn toàn với mốc Railway v0.3/v0.4 ngày 05–06/12 (`290,4 MB` giải nén / `482` file).
- **Backup DB & Media (`D:\TheLiems-Backups`, `2,44 GB`):** Đầy đủ các mốc đã kiểm chứng restore PASS đến ngày 06/12/2026 (v0.3: 66 bảng + 482 ảnh; v0.4: 78 bảng + 482 ảnh; v0.5: 81 bảng DB). **Chưa có** phần dữ liệu phát sinh trên Railway từ 06/12 → 23/12 (**`BLOCKED`** vì Railway đang dừng).
- **MySQL local (`127.0.0.1:3306 / personal_site`, MySQL `8.0.46` — vừa xác minh read-only thành công):**
  - Đang chạy với **`55` bảng, `72` khóa ngoại** (đã có `001–007`, `009–011`).
  - **Còn thiếu 27 bảng của 6 migration mới hơn** so với đầy đủ `001–016`:
    - `008` (JourneyStory Maps — 3 bảng, tùy chọn)
    - `012` (Auth Persistence — 4 bảng, chỉ cần khi bật `AUTH_PERSISTENCE=mysql`)
    - `013` (Auth Session Security — 3 bảng, chỉ cần khi bật `AUTH_SESSION_REGISTRY=mysql`)
    - `014` (Community Privacy, Blocks & Stranger Chat — 12 bảng)
    - `015` (TheLiems AI DB Settings & Usage — 3 bảng, có fallback env/RAM)
    - `016` (Messenger v0.5 Enhancements — 2 bảng + 1 cột `reply_to_message_id`)
  - Không tự ý chạy migration hay restore vào MySQL local.

### 9. Local có thể chạy độc lập với Railway không?
**CÓ — ĐÃ XÁC MINH THỰC TẾ THÀNH CÔNG 7/7 ROUTE TRONG KHI RAILWAY ĐANG DỪNG 100%!**

| Hạng mục kiểm tra Local Development | Kết quả | Chi tiết xác minh |
|---|---|---|
| **Node.js & npm** | **PASS** | Node `v24.14.1`, npm `11.11.0` |
| **Dependencies (`npm ls --depth=0`)** | **PASS** | Đầy đủ theo `package.json` / `package-lock.json` (1 gói phụ thừa `@emnapi/runtime@1.11.3`) |
| **Environment (`.env.local`)** | **PARTIAL (đủ chạy core)** | `DB_*`, `SESSION_SECRET`, `APP_URL`, `GOOGLE_CLIENT_ID/SECRET`, `SMTP_PORT` = `SET`. `FACEBOOK_*`, `SMTP_HOST/USER/PASSWORD`, `MAIL_FROM` = `EMPTY`; `AI_*`/`EMAIL_PROVIDER` chưa đặt (tính năng gửi OTP/AI sẽ ở trạng thái chưa bật an toàn). |
| **MySQL local (`127.0.0.1:3306`)** | **PASS (55 bảng)** | MySQL `8.0.46`, DB `personal_site`, 55 bảng / 72 FK (đủ chạy mọi module core + Blog + Discovery + Messenger cơ bản + Cyber Lab; thiếu `008, 012–016`) |
| **Upload storage (`./uploads`)** | **PASS** | 481 ảnh gốc + `founder-profile/profile.json` + 3 thư mục con (~277,2 MB) |
| **TypeScript (`tsc --noEmit`)** | **PASS** | Exit `0` (0 lỗi biên dịch) |
| **Next.js Dev Server (`http://127.0.0.1:3099`, tắt sạch sau khi probe)** | **PASS (7/7 HTTP 200)** | - `GET /api/health` → **200** (`{"status":"ok"}`)<br>- `GET /` → **200** (`101,5 KB`, `TheLiems`)<br>- `GET /login` → **200** (`42,1 KB`, `Đăng nhập \| TheLiems`)<br>- `GET /FounderTheLiems` → **200** (`97,4 KB`, `HuuDuc Nguyen — Founder & Administrator \| TheLiems`)<br>- `GET /journeystory` → **200** (`83,8 KB`, `JourneyStory \| TheLiems`)<br>- `GET /documents/blog` → **200** (`66,0 KB`, `Blog \| TheLiems`)<br>- `GET /discovery` → **200** (`86,7 KB`, `Discovery · Cộng đồng \| TheLiems`) |

### 10. Quy trình Local-first đã được thiết lập chưa?
**ĐÃ THIẾT LẬP.** Đã cập nhật `AGENTS.md` bổ sung **Mục 0 gồm đủ 12 quy tắc Local-First bắt buộc** (giữ nguyên toàn bộ các quy tắc cũ 1–7 và khối `nextjs-agent-rules`) cùng tài liệu chi tiết `LOCAL_FIRST_WORKFLOW.md`.

### 11. Những tài liệu nào đã tạo hoặc cập nhật?
- **Đã cập nhật (giữ nguyên nội dung lịch sử):**
  - `AGENTS.md` — bổ sung Mục 0 (12 quy tắc Local-First bắt buộc).
  - `PROJECT_CONTEXT.md` — bổ sung Mục 20 (mốc thống nhất Local-First & hiện trạng 23/12/2026).
- **Đã tạo mới:**
  - `LOCAL_FIRST_WORKFLOW.md` — quy trình phát triển local, Antigravity/Codex, Git, kiểm thử, deploy, rollback, backup.
  - `PROJECT_SOURCE_MAP.md` — bản đồ 24 module, DB, API, upload paths, config và external services.
  - `PROJECT_STATUS.md` — trạng thái 24 module (tách rõ source vs kiểm thử), lỗi bảo mật/kỹ thuật mở, deployment & backup status.
  - `LOCAL_UNIFICATION_REPORT.md` — báo cáo hoàn thành này.
- *(Giữ nguyên không ghi đè: `PROJECT_HANDOVER_AUDIT.md`, `CODEX_GITHUB_RAILWAY_AUDIT.md`, `README.md`, `STAGING_DEPLOY_CHECKLIST.md`.)*

### 12. Những vấn đề nào cần bạn phê duyệt?
1. **Railway Billing & Recovery Backup:** Kiểm tra gói Trial trên Railway Dashboard (`$5.20 / $5.00`) để đảm bảo 2 Volume (`343,84 MB` uploads & `171,61 MB` MySQL) được bảo toàn, và lập kế hoạch backup nốt dữ liệu giai đoạn 06/12–23/12 khi dịch vụ chạy lại.
2. **Dọn dẹp & Commit bộ tài liệu Local-First:** Xác nhận có muốn commit bộ tài liệu vừa tạo/cập nhật (`AGENTS.md`, `PROJECT_CONTEXT.md`, `LOCAL_FIRST_WORKFLOW.md`, `PROJECT_SOURCE_MAP.md`, `PROJECT_STATUS.md`, các báo cáo audit) hay giữ riêng trên local; đồng thời quyết định xử lý 2 file ảnh xóa (`picture-title/logo-web1.png`, `logo.jpg`), 1 file trùng (`picture-title/amthanhtinnhan.mp3`), `scripts/apply-auth-qa-fixture.cjs` và 2 file `.sql` plaintext ở gốc repo.
3. **Mở rộng schema MySQL local (tùy chọn):** Quyết định có muốn áp dụng các migration `008, 012–016` lên MySQL local `personal_site` (sau khi backup local DB) để phát triển/kiểm thử đầy đủ Stranger Chat, Privacy, AI DB và Messenger v0.5 ngay trên máy local hay không.
4. **Cơ chế chống auto-deploy ngoài ý muốn & mốc `01/01/2027`:** Quyết định thời điểm bắt đầu đợt sửa **4 lỗi bảo mật/chi phí Critical–High** (Stranger Chat, AI quota, Message Requests, Privacy) và di chuyển `railway.json` sang `.railway/railway.ts` trước mốc ngừng hỗ trợ `01/01/2027`.
5. **Sao lưu mã hóa bí mật (`.env.local` & khóa DPAPI) và xóa thư mục backup gốc tạm:** Xác nhận phương án sao lưu riêng `.env.local` / khóa DPAPI của `D:\TheLiems-Backups`, và xác nhận có cho phép xóa thư mục gốc ban đầu `D:\TheLiems-Source-Backups\` sau khi đã sao chép & kiểm chứng SHA-256 đầy đủ vào `D:\TheLiems-Backups\source-backups\pre-unification-20261223-193600` hay không.

---

## BẰNG CHỨNG ĐỐI CHIẾU & TRẠNG THÁI GIT

### Git Status TRƯỚC khi thực hiện thống nhất
```text
## demo-v0.1...origin/demo-v0.1
 D picture-title/logo-web1.png
 D picture-title/logo.jpg
?? CODEX_GITHUB_RAILWAY_AUDIT.md
?? PROJECT_HANDOVER_AUDIT.md
?? picture-title/amthanhtinnhan.mp3
?? scripts/apply-auth-qa-fixture.cjs
```

### Git Status SAU khi hoàn thành (chỉ thay đổi tài liệu được phép)
```text
## demo-v0.1...origin/demo-v0.1
 M AGENTS.md
 M PROJECT_CONTEXT.md
 D picture-title/logo-web1.png
 D picture-title/logo.jpg
?? CODEX_GITHUB_RAILWAY_AUDIT.md
?? LOCAL_FIRST_WORKFLOW.md
?? LOCAL_UNIFICATION_REPORT.md
?? PROJECT_HANDOVER_AUDIT.md
?? PROJECT_SOURCE_MAP.md
?? PROJECT_STATUS.md
?? picture-title/amthanhtinnhan.mp3
?? scripts/apply-auth-qa-fixture.cjs
```

### Bằng chứng đối chiếu Commit & Tree
- **GitHub `refs/heads/demo-v0.1`:** `ecc29223c2c6b78e3bd1fadeda18f48490e80658` (`40` commits, `548` blobs)
- **Local `demo-v0.1`:** `ecc29223c2c6b78e3bd1fadeda18f48490e80658` (`40` commits, `548` blobs, `0` blob mismatch)
- **Railway `sincere-celebration` (last deployed):** Deployment `a12511b5-9d14-42b4-9c0d-84d15d77bed5`, commit `ecc29223c2c6b78e3bd1fadeda18f48490e80658` (hiện `REMOVED` từ `2026-12-23T10:49:19Z`)
- **Pre-unification Source Backup (vị trí chính thức mới):** `D:\TheLiems-Backups\source-backups\pre-unification-20261223-193600` (`3.126` file tính cả manifest/checksum, `3.124/3.124` file xác minh SHA-256 PASS; bản gốc `D:\TheLiems-Source-Backups\pre-unification-20261223-193600` giữ nguyên chờ xác nhận xóa)

### Các giới hạn chưa xác minh được (`UNKNOWN`)
- Lịch sử task nháp trên OpenAI Codex Web UI và các repository private khác (nếu có) ngoài `nguyenhuynhhuuduc/Rivanda`.
- Giá trị Railway Variables thực tế (chủ động không đọc để bảo mật) và chi tiết dữ liệu phát sinh trên Railway từ 06/12 đến 23/12/2026 (bị `BLOCKED` do dịch vụ Railway đang dừng).
- Chưa chạy các flow cần gửi email/OAuth/AI thật trên local do `.env.local` chưa cấu hình `EMAIL_PROVIDER`/`SMTP_*`/`AI_ENABLED`, và chưa chạy 22 test MySQL/QA/Playwright/FS write trong đợt thống nhất chỉ tập trung vào source & quy trình này.
