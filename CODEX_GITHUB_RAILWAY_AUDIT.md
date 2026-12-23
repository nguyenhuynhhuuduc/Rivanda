# THELIEMS — BÁO CÁO KIỂM TOÁN ĐỐI CHIẾU LOCAL, GITHUB, CODEX & RAILWAY

- **Ngày kiểm tra:** 23/12/2026 (~18:53–19:20, múi giờ +07:00)
- **Phạm vi kiểm toán:** Local (`D:\personal-site`), GitHub (`https://github.com/nguyenhuynhhuuduc/Rivanda`), lịch sử Codex trên GitHub, Railway (`TheLiems / staging`, project `7d5099dd-5623-41c5-a103-0b4fd61c6a27`), và Backup (`D:\TheLiems-Backups`).
- **Chế độ thực hiện:** **100% READ-ONLY** — không sửa source code, không `git fetch`/`git pull`/`git push`/`git checkout`/`git merge`, không thay đổi Railway, không đọc/in Railway Variables hay bí mật, không sửa/xóa/giải mã backup, không ghi đè `PROJECT_HANDOVER_AUDIT.md`.

---

## 1. EXECUTIVE SUMMARY

1. **Xác nhận Source of Truth (giải tỏa lo ngại lệch GitHub/Codex):**
   - Kiểm tra trực tiếp GitHub (`git ls-remote --symref origin` + GitHub REST API ngày 23/12/2026) chứng minh **GitHub repository `nguyenhuynhhuuduc/Rivanda` KHÔNG có bất kỳ commit, branch `codex/*` hay Pull Request nào mới hơn `D:\personal-site`**.
   - Cả hai nhánh trên GitHub khớp **100% từng commit SHA theo đúng thứ tự** với `D:\personal-site`:
     - `demo-v0.1`: **`ecc29223c2c6b78e3bd1fadeda18f48490e80658`** (`40/40` commit trùng khớp hoàn toàn; `0` commit chỉ có trên GitHub, `0` commit chỉ có ở local).
     - `main` (default branch trên GitHub): **`f6daa8b959bf5be12b04ed6a01686f695533c26a`** (tụt sau `demo-v0.1` **33 commit**, dừng từ 20/11/2026).
   - **Không tồn tại bất kỳ Pull Request nào** (0 open, 0 merged, 0 closed), **0 branch `codex/*`**, **0 GitHub Actions runs**, **0 tags/releases** trên `nguyenhuynhhuuduc/Rivanda`.
   - Lưu ý giới hạn: Không có quyền xem lịch sử tác vụ nội bộ trên OpenAI Codex web UI hoặc các repository **private khác** (nếu có) ngoài `nguyenhuynhhuuduc/Rivanda` (`UNKNOWN`).

2. **Phát hiện khẩn cấp trên Railway (đối chiếu live ngày 23/12/2026):**
   - Website **`theliems.blog`** (và `theliems.up.railway.app`) được phục vụ bởi service **`sincere-celebration`** thuộc project **`TheLiems`**, environment duy nhất **`staging`** (không có environment `production`), cấu hình auto-deploy từ **`nguyenhuynhhuuduc/Rivanda` nhánh `demo-v0.1`**.
   - Bản deploy thành công cuối cùng trên Railway là deployment **`a12511b5-9d14-42b4-9c0d-84d15d77bed5`** chạy đúng commit **`ecc2922`** (deploy ngày `2026-12-06T14:51:57Z`, trạng thái GitHub `success` lúc `14:52:48Z`).
   - **TUY NHIÊN, HIỆN TẠI (23/12/2026) CẢ HAI SERVICE `sincere-celebration` VÀ `MySQL` ĐỀU ĐANG DỪNG (`activeDeployments: []`, trạng thái `REMOVED`)!**
   - Bằng chứng mốc thời gian: Lúc **`2026-12-23T10:49:19Z` (17:49:19 +07:00 HÔM NAY)**, `railway-app[bot]` đã chuyển deployment `8327696187` (`ecc2922`) sang `inactive`. Cùng lúc, `railway usage --json` ghi nhận chi phí chu kỳ tháng 12 đạt **`$5.20`** (chủ yếu Memory `$4.80`) trên gói **`plan: "trial"`** (vượt hạn mức $5.00 của gói Trial).
   - **Tin tốt về dữ liệu:** Cả hai Volume trên Railway **VẪN TỒN TẠI nguyên vẹn (`state: "READY"`, `isPendingDeletion: false`)**:
     - `sincere-celebration-volume` (`/app/uploads`): **`343,84 MB / 500 MB`**
     - `mysql-volume` (`/var/lib/mysql`): **`171,61 MB / 500 MB`**

3. **Kết luận cho `D:\TheLiems-Backups`:**
   - Khẳng định lại: `D:\TheLiems-Backups` (`2,44 GB`, 04–06/12/2026) **không chứa source code**, mà là kho sao lưu dữ liệu Database & Media của Railway `staging` (v0.3, v0.4, v0.5) khớp chặt chẽ với lịch sử deployment của Railway.

---

## 2. LOCAL REPOSITORY INVENTORY (`D:\personal-site`)

| Thuộc tính | Giá trị xác minh trực tiếp |
|---|---|
| **Đường dẫn** | `D:\personal-site` |
| **Git remote `origin`** | `https://github.com/nguyenhuynhhuuduc/Rivanda.git` (fetch & push) |
| **Branch hiện tại (HEAD)** | `demo-v0.1` → `ecc29223c2c6b78e3bd1fadeda18f48490e80658` (`2026-12-06 21:51:52 +0700`) |
| **Toàn bộ local branches** | `demo-v0.1` (`ecc2922`, tracking `origin/demo-v0.1`) — 40 commits<br>`main` (`f6daa8b`, tracking `origin/main`) — 7 commits |
| **Remote tracking branches (lưu trên máy)** | `remotes/origin/demo-v0.1` (`ecc2922`, mtime `06/12/2026 21:51:55`)<br>`remotes/origin/main` (`f6daa8b`, mtime `20/11/2026 15:41:32`) |
| **Git tags** | Không có (`0` tags) |
| **Thời điểm đồng bộ GitHub gần nhất** | `2026-12-06 21:51:55 +0700` — xác nhận bởi `git reflog show origin/demo-v0.1` (`update by push` cho `ecc2922`). Không có file `.git/FETCH_HEAD` (chưa chạy `git fetch`/`git pull` sau đó). |
| **Uncommitted changes (unstaged)** | `D picture-title/logo-web1.png` (2,56 MB)<br>`D picture-title/logo.jpg` (26,7 KB)<br>*(Cả 2 file không còn được `src/` tham chiếu; code dùng `picture-title/logo-web.png`.)* |
| **Untracked files** | `PROJECT_HANDOVER_AUDIT.md` (tạo bởi audit trước)<br>`picture-title/amthanhtinnhan.mp3` (trùng byte với `public/audio/amthanhtinnhan.mp3`)<br>`scripts/apply-auth-qa-fixture.cjs` (script QA cục bộ cổng 3348)<br>*(Các file `.sql` lẻ ở root, `.next-*`, `.env.local`, `uploads/`, `backup/` đang bị `.gitignore` bỏ qua.)* |
| **Tài liệu đã đọc đối chiếu** | `PROJECT_CONTEXT.md` (cập nhật cuối 03/12/2026), `PROJECT_HANDOVER_AUDIT.md` (23/12/2026), `README.md`, `STAGING_DEPLOY_CHECKLIST.md` |

### Tóm tắt Git Reflog (`HEAD` & `origin/*`)
- `300210b` (`2026-11-11 19:40:30 +0700`): Khởi tạo baseline Git trên `main`.
- `f6daa8b` (`2026-11-20 15:37:39 +0700`): Commit cuối trên `main`; push lên `origin/main` lúc `15:41:32 +0700`.
- `2026-12-03 23:09:02 +0700`: `checkout: moving from main to demo-v0.1`.
- `969fe7a` → `ecc2922` (`2026-12-03 23:10:35` → `2026-12-06 21:51:52 +0700`): 33 commit liên tiếp trên `demo-v0.1`, tất cả đều có bản ghi `update by push` trong reflog `origin/demo-v0.1`, kết thúc bằng `ecc2922` push lúc `21:51:55 +0700`.
- Không có bất kỳ thao tác `merge`, `rebase`, `reset` hay `pull` nào trong toàn bộ reflog.

---

## 3. GITHUB REPOSITORY INVENTORY (TRUY VẤN LIVE 23/12/2026)

**Nguồn xác minh:** `git -C d:\personal-site ls-remote --symref origin` và GitHub REST API (`https://api.github.com/repos/nguyenhuynhhuuduc/Rivanda`).

| Hạng mục | Kết quả thực tế trên GitHub |
|---|---|
| **Repository** | `nguyenhuynhhuuduc/Rivanda` (ID `1465041018`, **Public**, không fork, không archived) |
| **Ngày tạo / Push cuối** | Created: `2026-11-20T05:55:45Z` · **Last `pushed_at`: `2026-12-06T14:51:56Z`** (= `21:51:56 +0700`) |
| **Default branch** | **`main`** (chú ý: vẫn trỏ bản cũ `f6daa8b`, chưa đổi sang `demo-v0.1`) |
| **Toàn bộ remote branches** | 1. `main` → `f6daa8b959bf5be12b04ed6a01686f695533c26a` (`protected: false`)<br>2. `demo-v0.1` → `ecc29223c2c6b78e3bd1fadeda18f48490e80658` (`protected: false`) |
| **Branch có prefix `codex/`** | **Không có (`0`)** |
| **Pull Requests (`?state=all`)** | **Không có (`[]`)** — 0 Open, 0 Merged, 0 Closed |
| **GitHub Actions (`/actions/runs`)** | **Không có (`total_count: 0`)** |
| **Tags & Releases** | **Không có (`[]`)** |
| **GitHub Deployments** | **30+ bản ghi**, 100% tạo bởi `railway-app[bot]` cho môi trường `TheLiems / staging` (từ `3e0ff74` ngày 04/12 đến `ecc2922` ngày 06/12). Bản ghi mới nhất ID `8327696187` (`sha: ecc2922`) có status cuối `inactive` lúc `2026-12-23T10:49:19Z`. |
| **Push Events gần nhất** | 100% là `PushEvent` của actor `nguyenhuynhhuuduc` đẩy trực tiếp vào `refs/heads/demo-v0.1` (push cuối `push_id: 53409061095` lúc `2026-12-06T14:51:56Z`, head `ecc2922`). |
| **Các repo public khác của `nguyenhuynhhuuduc`** | Đã liệt kê 10 repo public (`Brainstorm`, `CT188_laptrinhweb`, `fakeapp`, `flaskProject`, `malwareAnalysis`, `nguyenhuynhhuuduc`, `profile`, `profile-Kiet`, `Rivanda`, `thejourneystory`). **Chỉ duy nhất `Rivanda`** có cập nhật trong năm 2026 (`2026-12-06`); các repo khác dừng từ 2023–2025. *(Repo private khác nếu có: `UNKNOWN`.)* |

---

## 4. CODEX COMMIT & PULL REQUEST HISTORY

| Dấu hiệu kiểm tra trên GitHub & Local | Kết quả xác minh | Bằng chứng |
|---|---|---|
| **Branch `codex/*` trên GitHub** | **KHÔNG TỒN TẠI (0)** | `git ls-remote --symref origin` & `/repos/.../branches` |
| **Pull Request do Codex tạo / merge** | **KHÔNG TỒN TẠI (0)** | `/repos/.../pulls?state=all` trả về `[]` |
| **Commit merge / revert trên GitHub** | **KHÔNG TỒN TẠI (0)** | Toàn bộ 40 commit trên `demo-v0.1` đều tuyến tính (1 parent duy nhất), không có merge commit, không có commit revert |
| **Author / Committer của 40 commit** | `Personal Site <personal-site@localhost.invalid>` (unsigned, GitHub `author: null`) | `git log --all` & `/repos/.../commits?sha=demo-v0.1&per_page=50` |
| **Người thực hiện `git push` lên GitHub** | 100% là `nguyenhuynhhuuduc` (PushEvent), khớp từng giây với local reflog `origin/demo-v0.1` | `/repos/.../events` vs `.git/logs/refs/remotes/origin/demo-v0.1` |
| **Bằng chứng sử dụng Codex cục bộ** | `.gitignore:32` liệt kê `.codex/`; thư mục tạm môi trường Windows có `C:\Users\ADMIN\.codex\...` | `.gitignore`, kết quả chạy test `discovery-profile.test.cjs` |
| **Lịch sử task trên OpenAI Codex Cloud UI** | **`UNKNOWN`** | Không có quyền truy cập tài khoản/API OpenAI Codex để xem các task nháp chưa từng đẩy lên `nguyenhuynhhuuduc/Rivanda` |

**Kết luận về Codex:** Trên repository GitHub `nguyenhuynhhuuduc/Rivanda`, **KHÔNG có bất kỳ commit, branch hay PR nào do Codex Cloud đẩy trực tiếp lên GitHub mà local bị thiếu**. Toàn bộ 40 commit của lịch sử đều được commit từ môi trường cục bộ (với git identity `Personal Site <personal-site@localhost.invalid>`) rồi push trực tiếp lên `origin/demo-v0.1` bởi `nguyenhuynhhuuduc`. Nếu trước đây bạn từng chạy task trên Codex Cloud, các task đó hoặc chưa từng được push/tạo PR vào `Rivanda`, hoặc đã bị xóa trước khi kiểm tra, hoặc trỏ vào một repo private khác (`UNKNOWN`).

---

## 5. RAILWAY DEPLOYMENT HISTORY (TRUY VẤN LIVE 23/12/2026)

**Nguồn xác minh:** `railway list --json`, `railway status --project 7d5099dd-5623-41c5-a103-0b4fd61c6a27 --environment staging --json`, `railway deployment list --limit 50 --json`, `railway domain list --json`, `railway usage --json`.

### 5.1 Cấu hình Project & Service hiện tại
- **Workspace:** `nguyenhuynhhuuduc's Projects` (`db1f552a-6c31-404a-9286-6cf4a203776d`)
- **Project chính:** **`TheLiems`** (`7d5099dd-5623-41c5-a103-0b4fd61c6a27`, tạo `2026-12-03T16:15:15Z`)
  *(Ghi chú: tài khoản còn 1 project rỗng tên `industrious-transformation` `52dd792d-...` tạo lúc `15:14:11Z` cùng ngày, 0 services.)*
- **Environment:** **Chỉ có 1 environment duy nhất là `staging`** (`00fa6af5-c1d0-4c85-b491-c0ed4390c434`). **KHÔNG có environment `production`.**
- **Web Service phục vụ `theliems.blog`:** **`sincere-celebration`** (`5f92a73e-2f1b-4b1f-8149-42c792a3b1a5`)
  - **GitHub repo liên kết:** `nguyenhuynhhuuduc/Rivanda`
  - **Branch auto-deploy:** **`demo-v0.1`** (toàn bộ 39/39 deployment đều từ `demo-v0.1`, `builder: DOCKERFILE`, `dockerfilePath: /Dockerfile`)
  - **Tên miền gắn sẵn:**
    - Custom domain: **`theliems.blog`** (`targetPort: 8080`, `syncStatus: ACTIVE`, tạo `2026-12-06T08:46:05Z`)
    - Railway domain: **`theliems.up.railway.app`** (`syncStatus: ACTIVE`, tạo `2026-12-04T05:34:36Z`)
  - **Volume gắn kèm:** `sincere-celebration-volume` → `/app/uploads` (**`343,84 MB / 500 MB`**, `state: READY`)
  - **Trạng thái hoạt động hiện tại:** **`OFFLINE` (`activeDeployments: []`)**
- **Database Service:** **`MySQL`** (`32c2e0cc-9242-4a64-a7f2-59d1162bd90c`, image `mysql:8`)
  - **Volume gắn kèm:** `mysql-volume` → `/var/lib/mysql` (**`171,61 MB / 500 MB`**, `state: READY`)
  - **Trạng thái hoạt động hiện tại:** **`OFFLINE` (`activeDeployments: []`)** — cả 3 deployment MySQL (`1829db01`, `9c068da5`, `e498d357`) đều mang trạng thái `REMOVED`.

### 5.2 Nguyên nhân dừng dịch vụ ngày 23/12/2026
- `railway usage --json` (kỳ `2026-12-01` → `2027-01-01`):
  - **`currentUsageDollars`: `$5.20`** (Memory: `$4.80`, Egress: `$0.27`, CPU: `$0.08`, Volume: `$0.05`; ước tính cả tháng `$7.44`).
  - Các deployment ghi nhận `"plan": "trial"`.
- Lúc **`2026-12-23T10:49:19Z` (17:49:19 +07:00)**, `railway-app[bot]` cập nhật deployment cuối (`8327696187`, commit `ecc2922`) từ `success` → **`inactive`**, và toàn bộ deployment đang chạy bị chuyển sang **`REMOVED`**. Điều này khớp trực tiếp với việc **hết hạn mức `$5` của gói Railway Trial** (hoặc dừng thủ công cùng thời điểm).

### 5.3 Lịch sử Deployment của `sincere-celebration` (39 lần deploy, 04–06/12/2026)

| Mốc / Nhóm Deployment | Thời gian (UTC) | Deployment ID | Commit SHA | Cơ chế | Trạng thái lịch sử / Hiện tại |
|---|---|---|---|---|---|
| **Beta v0.1 khởi tạo** | `2026-12-04T05:34:38Z` → `07:52:54Z` | `98b8b5f2`, `d6128654` | `969fe7a` | GitHub / Redeploy | Thành công khi đó → hiện `REMOVED` |
| **Email (Resend → Brevo) & Public Beta** | `2026-12-04T08:18:45Z` → `11:21:12Z` | `90091f0c` → `f24fb953` (9 lần) | `24ba3df` → `7a548b9` | GitHub auto-deploy + redeploy | Thành công → hiện `REMOVED` |
| **Song ngữ VI/EN & Avatar Menu** | `2026-12-04T11:35:31Z` → `13:57:40Z` | `6da9b74f` → `1debf531` (11 lần) | `c7ae8e8` → `400f95a` | GitHub auto-deploy | Thành công → hiện `REMOVED` |
| **Xóa Member & Sự cố Media Recovery** | `2026-12-04T14:20:06Z` → `15:15:37Z` | `1882cf71`, `6d767947`, `b88cd4e6`, `553225d3` | `bca0d00` → `8197a76` | GitHub auto-deploy | 4 lần deploy liên tiếp trong 55 phút để khóa xóa member → hiện `REMOVED` |
| **Typography `Be Vietnam Pro`** | `2026-12-04T17:20:07Z` | `9f717556` | `02b51a9` | GitHub auto-deploy | Thành công → hiện `REMOVED` |
| **Community V0.3 (LỖI BUILD/DEPLOY)** | `2026-12-05T12:28:11Z` | **`a22cd42e`** | `2e5230e` | GitHub auto-deploy | **`FAILED`** (lỗi duy nhất trong 39 lần deploy; được sửa ngay sau 3 phút) |
| **Community V0.3 Fix** | `2026-12-05T12:31:15Z` | `55c2ce85` | `1769609` | GitHub auto-deploy | Thành công → hiện `REMOVED` |
| **TheLiems AI V0.4** | `2026-12-06T01:34:28Z` → `01:45:19Z` | `a8c107f0`, `a7ac387f`, `25b4aa83`, `a4f8b3db`, `d7276a07` | `207a267` → `40e9f41` | GitHub + 3 redeploy env | Thành công → hiện `REMOVED` |
| **Beta v0.5 Messenger & Mobile Slider** | `2026-12-06T06:18:06Z` → `07:27:12Z` | `3f8189e1`, `25ee9786`, `b699500e` | `60fd6c4` → `9b599fc` | GitHub auto-deploy | Thành công → hiện `REMOVED` |
| **Gắn tên miền `theliems.blog`** | `2026-12-06T10:56:45Z` | `18abae33` | `37ecf2d` | GitHub auto-deploy | Thành công → hiện `REMOVED` |
| **TheLiems AI V0.6 (Bản cuối cùng)** | `2026-12-06T14:44:13Z` → `14:51:57Z` | `177d66e9`, **`a12511b5`** | `5027cf8`, **`ecc2922`** | GitHub auto-deploy | **`success` lúc `2026-12-06T14:52:48Z`**, chạy ổn định đến **`2026-12-23T10:49:19Z`** thì chuyển `inactive`/`REMOVED` |

*(Ghi chú kỹ thuật: `railway status --json` hiện hiển thị `latestDeployment` trỏ về `a22cd42e` `FAILED` ngày 05/12 là do hành vi của API `status` khi bỏ qua các deployment đã `REMOVED`; danh sách đầy đủ 39 deployment từ `railway deployment list` và GitHub Deployment `8327696187` chứng minh bản chạy thực tế sau cùng là **`a12511b5` — commit `ecc2922`**.)*

---

## 6. BRANCH COMPARISON

| So sánh nhánh | Local SHA | GitHub SHA | Trạng thái | Khác biệt |
|---|---|---|---|---|
| **Local `demo-v0.1` vs GitHub `demo-v0.1`** | `ecc2922` | `ecc2922` | **ĐỒNG BỘ 100%** | 0 commit chênh lệch; 40/40 commit trùng thứ tự tuyệt đối. Local chỉ có 2 file ảnh xóa + 3 file untracked ở working tree chưa commit. |
| **Local `main` vs GitHub `main` (default)** | `f6daa8b` | `f6daa8b` | **ĐỒNG BỘ 100%** | 0 commit chênh lệch (7/7 commit). |
| **`main` vs `demo-v0.1` (cả Local & GitHub)** | `f6daa8b` vs `ecc2922` | `f6daa8b` vs `ecc2922` | **KHÔNG DIVERGE** (`main` là tổ tiên trực tiếp) | `demo-v0.1` đi trước `main` **33 commit** (`279 files changed: 138 added, 140 modified, 1 renamed; +17,859 / -1,416 lines`). Có thể fast-forward nếu muốn merge sau này. |
| **Branch `codex/*`** | Không có | Không có | **KHÔNG TỒN TẠI** | 0 nhánh. |

---

## 7. COMMIT COMPARISON

- **Commit chung giữa Local `demo-v0.1` và GitHub `demo-v0.1`:** **40/40 commit** (`300210b` → `ecc2922`).
- **Commit chỉ có trên GitHub:** **0 commit**.
- **Commit chỉ có ở Local:** **0 commit** (working tree chỉ có 2 xóa không còn dùng trong `picture-title/` + 3 file untracked).
- **Commit đã deploy lên Railway:** Toàn bộ **33 commit** từ `969fe7a` (Beta v0.1) đến `ecc2922` (AI V0.6) đều đã được Railway `sincere-celebration` (`staging`) nhận tự động từ `origin/demo-v0.1` (duy nhất `2e5230e` bị `FAILED` ngày 05/12 và được thay thế ngay bằng `1769609` sau 3 phút).
- **Commit chỉ có trên `demo-v0.1` mà `main` CHƯA CÓ (33 commit, 03/12–06/12/2026):** Toàn bộ Founder Profile (`/FounderTheLiems`), Rich Text Editor, Self-hosted fonts (`Be Vietnam Pro` + `Inter`/`Playfair`/`JetBrains`), Auth Persistence & Session Registry (`012`/`013`), Brevo & Resend email adapters, Public Beta mode, Song ngữ VI/EN, Avatar menu, Community V0.3 Privacy/Blocks/Stranger Chat (`014`), TheLiems AI V0.4–V0.6 (`015`), Messenger V0.5 Enhancements (`016`), và chuyển metadata sang `theliems.blog`.

---

## 8. FEATURE COMPARISON (19 MODULES)

> **Quy ước cột:**
> - **Local:** `D:\personal-site` (nhánh `demo-v0.1`, commit `ecc2922`).
> - **GitHub:** Ghi rõ `demo-v0.1` (`ecc2922`, trùng Local) và `main` (`f6daa8b`, default branch cũ).
> - **Railway:** Bản deploy cuối cùng đã chạy là `a12511b5` (`ecc2922`, `staging`), **hiện đang OFFLINE (`REMOVED`) từ 23/12/2026 17:49 +07:00**.

| Module | Local (`demo-v0.1`) | GitHub (`demo-v0.1` / `main`) | Railway (`staging`, bản cuối `ecc2922`) | Khác biệt | Bằng chứng |
|---|---|---|---|---|---|
| **Homepage** | DONE | `demo-v0.1`: DONE<br>`main`: PARTIAL | DONE *(hiện OFFLINE)* | `main` thiếu bản tối ưu mobile slider (`9b599fc`), song ngữ VI/EN, font `Be Vietnam Pro`, widget AI. | `src/app/page.tsx`, `TravelShowcase.tsx`, commits `9b599fc`, `02b51a9` |
| **Navbar** | DONE | `demo-v0.1`: DONE<br>`main`: PARTIAL | DONE *(hiện OFFLINE)* | `main` thiếu link `/FounderTheLiems`, `LanguageSwitcher`, `UserAvatarMenu`, `MessageNavIcon` v0.5. | `SiteHeader.tsx`, `UserAvatarMenu.tsx`, commits `653eb6a`, `60fd6c4` |
| **Founder Profile** | DONE | `demo-v0.1`: DONE<br>`main`: **MISSING** | DONE *(hiện OFFLINE; lưu trên Volume)* | `main` chưa có trang `/FounderTheLiems` (0 file); `demo-v0.1` có đủ 6 chỉnh sửa UI + API + JSON/WebP. | `src/app/(light)/FounderTheLiems/page.tsx`, `src/components/founder/*`, `git ls-tree f6daa8b` |
| **Blog** | DONE | `demo-v0.1`: DONE<br>`main`: PARTIAL | DONE *(hiện OFFLINE)* | `demo-v0.1` có thêm Rich Text Editor, bookmark, related posts, normalize route `/documents/blog`; `BlogEditor.tsx:21` còn lỗi `required` khi lưu nháp. | `src/app/(light)/documents/blog/*`, `account/blog/*`, `admin/blog/*`, commit `c7ae8e8` |
| **Rich Text Editor** | DONE | `demo-v0.1`: DONE<br>`main`: **MISSING** | DONE *(hiện OFFLINE)* | `main` chưa có `RichTextEditor.tsx` và `/api/editor/images/*` (0 file); `demo-v0.1` có 3 chế độ + resize ảnh. | `src/components/editor/RichTextEditor.tsx`, `src/app/api/editor/images/*`, commit `969fe7a` |
| **JourneyStory** | DONE *(Maps: PARTIAL)* | `demo-v0.1`: DONE *(Maps: PARTIAL)*<br>`main`: DONE *(Maps: PARTIAL)* | DONE *(hiện OFFLINE; 160 ảnh trên Volume)* | Cả hai có gallery/collections/lightbox/upload; `008_journeystory_maps.sql` chỉ mới nối đầu đọc, chưa có Admin CRUD. | `src/app/(light)/journeystory/*`, `journeystory-read.ts`, `sql/planned/008_journeystory_maps.sql` |
| **Discovery Community** | DONE | `demo-v0.1`: DONE<br>`main`: PARTIAL | DONE *(hiện OFFLINE)* | `demo-v0.1` bổ sung Blocks, lọc block trong feed/search (`1769609`), nhưng `interactions.ts` chưa chặn user bị block; presence chạy RAM. | `src/app/(light)/discovery/*`, `src/lib/discovery-community/*`, commit `2e5230e` |
| **Messenger** | **PARTIAL** *(block bypass)* | `demo-v0.1`: PARTIAL<br>`main`: PARTIAL *(bản cũ)* | PARTIAL *(hiện OFFLINE; mig 016 trên live DB: `UNKNOWN`)* | `demo-v0.1` thêm v0.5 (reply, requests, hide, audio, fix double scrollbar), nhưng `chat/store.ts:780,795` bị bypass block ở Message Requests & `allowMessages="followers"` bị chặn. | `src/lib/chat/store.ts`, `MessagesWorkspace.tsx`, commits `60fd6c4`, `637ca8d` |
| **Stranger Chat** | **BROKEN** *(2 lỗi nặng)* | `demo-v0.1`: BROKEN<br>`main`: **MISSING** | BROKEN *(hiện OFFLINE)* | `main` chưa có (0 file). `demo-v0.1` có lỗi Critical bypass `block`/`escalate` bằng `confirmModeration: true` và lỗi 400 khi report phiên đang chạy. | `src/app/api/discovery/anonymous/route.ts:127-191`, commit `2e5230e` |
| **TheLiems AI** | **PARTIAL** *(hỏng quota)* | `demo-v0.1`: PARTIAL<br>`main`: **MISSING** | PARTIAL *(hiện OFFLINE)* | `main` chưa có (0 file). `demo-v0.1` có AI V0.4→V0.6 + RAG live, nhưng `lib/ai/rate-limit.ts:80-116` không chặn vượt quota & `aiUsageStats()` đếm đôi. | `src/lib/ai/*`, `TheLiemsAiWidget.tsx`, commits `207a267`, `5027cf8`, `ecc2922` |
| **Cyber Lab** | DONE *(Simulator)* / PARTIAL *(chưa có VM thật)* | `demo-v0.1`: DONE *(Sim)*<br>`main`: DONE *(Sim)* | DONE *(Sim, hiện OFFLINE)* | Giống nhau giữa `main` và `demo-v0.1`: bài viết + Virtual IP DB + giả lập Kali Desktop trên RAM trình duyệt; chưa có Linux microVM thật. | `src/app/(dark)/cyber-lab/*`, `src/lib/simulator-*.ts`, `CYBER_LAB_PLAN.md` |
| **Authentication** | **PARTIAL** *(lỗi QA cookie & CSRF)* | `demo-v0.1`: PARTIAL<br>`main`: PARTIAL *(cũ)* | PARTIAL *(hiện OFFLINE; env cờ live: `UNKNOWN`)* | `demo-v0.1` thêm OTP bền vững (`012`), Session Registry (`013`), Brevo & Resend; còn lỗi cookie `"session"` QA & CSRF form OAuth link/reauth. | `src/lib/auth*.ts`, `src/lib/mail.ts`, `account/security/page.tsx`, commits `969fe7a`, `3e0ff74` |
| **Admin Dashboard** | **PARTIAL** *(khóa xóa member + lỗi Mod)* | `demo-v0.1`: PARTIAL<br>`main`: PARTIAL | PARTIAL *(hiện OFFLINE)* | `demo-v0.1` khóa khẩn cấp `deleteMemberAction` (`8197a76`), thêm `/admin/ai` & `/admin/stranger-chat` (nhưng lỗi 403 với Moderator + leak transaction). | `src/app/admin/user-actions.ts`, `api/admin/stranger-chat/route.ts`, commit `8197a76` |
| **User Privacy** | **BROKEN** | `demo-v0.1`: BROKEN<br>`main`: **MISSING** | BROKEN *(hiện OFFLINE)* | `main` chưa có (0 file). `demo-v0.1` có `/account/privacy` nhưng không gắn vào menu `account/layout.tsx` và `profileVisibility` không được kiểm tra ở đâu. | `src/app/(light)/account/privacy/*`, `account/layout.tsx`, `lib/community-privacy.ts` |
| **Database Migrations** | **PARTIAL** *(001–016, lệch runner)* | `demo-v0.1`: PARTIAL<br>`main`: PARTIAL *(chỉ tới 011)* | **UNKNOWN** *(lịch sử 06/12 có 81 bảng trước 016)* | `main` thiếu `012–016`; `check-schema.mjs` chỉ kiểm 29 bảng (`001–005`); thiếu runner cho `006–011`; runner `013` có bug postflight; `014–016` hardcode project staging. | `sql/planned/006..016`, `scripts/check-schema.mjs`, `scripts/migrate-*.cjs` |
| **Railway Configuration** | **PARTIAL** *(sắp hết hạn `railway.json`)* | `demo-v0.1`: PARTIAL<br>`main`: PARTIAL *(cũ)* | **BROKEN/STOPPED** *(Trial hết credit 23/12)* | `demo-v0.1` thêm `PUBLIC_BETA`, copy `public/` vào Dockerfile (`598ed4d`). `railway.json` hết hạn hỗ trợ vào **`01/01/2027`**; dịch vụ đang dừng vì Trial usage `$5.20`. | `railway.json`, `Dockerfile`, `ssh.stderr.log`, `railway status`/`usage` |
| **Media Storage** | DONE *(100% qua `UPLOAD_DIR`)* | `demo-v0.1`: DONE<br>`main`: DONE | DONE *(Volume `READY`: 343,84/500 MB)* | Không ghi vào `public/`. Rủi ro: `.discovery-storage.json` ràng buộc `@@server_uuid`, `chown` không đệ quy, và `users.ts:370` xóa nhầm path `"discovery-v3"`. | `src/lib/uploads.ts`, `files.cjs`, `container-entrypoint.mjs`, `railway status` |
| **Light/Dark Mode** | DONE | `demo-v0.1`: DONE<br>`main`: DONE | DONE *(hiện OFFLINE)* | Đồng bộ giữa các nhánh qua `ThemeToggle` và CSS tokens; chưa kiểm lại responsive/theme thực tế trên browser sau v0.6 (`UNKNOWN`). | `src/app/layout.tsx`, `globals.css`, `ThemeToggle.tsx` |
| **VI/EN Localization** | **PARTIAL** | `demo-v0.1`: PARTIAL<br>`main`: **MISSING** | PARTIAL *(hiện OFFLINE)* | `main` chưa có (0 file). `demo-v0.1` dịch phần lớn giao diện chính, nhưng AI widget, Search, Resources, Cyber Lab, một phần JourneyStory vẫn hardcode tiếng Việt. | `src/lib/i18n*.ts`, `LanguageSwitcher.tsx`, commits `653eb6a` → `400f95a` |

---

## 9. BACKUP MAPPING (`D:\TheLiems-Backups`)

Kiểm tra đệ quy xác nhận **`D:\TheLiems-Backups` chứa 0 file source code** (`package.json`, `src/`, `Dockerfile`, `.env` = 0). Toàn bộ là dữ liệu sao lưu vận hành của Railway `staging` (project `7d5099dd-5623-41c5-a103-0b4fd61c6a27`) khớp chặt với các mốc deployment:

| Mốc Backup | Thư mục / File chính trong `D:\TheLiems-Backups` | Thời điểm tạo | Nội dung DB & Media | Restore Verification | Deployment / Commit Railway tương ứng |
|---|---|---|---|---|---|
| **Staging ban đầu & Khôi phục sự cố 04/12** | `railway-staging-20261204-164358` (274,8 MB)<br>`railway-post-recovery-20261204-231500` (274,3 MB)<br>`railway-post-recovery-20261204-delta-20261204-165049` | 04/12/2026 17:28–23:51 | DB 66 bảng (`railway.sql.enc`/`.aesgcm`) + Media 480 file (~287–290 MB) + delta 17 posts/38 tags/1 ảnh | Có manifest SHA-256 | Giữa `598ed4d` → `8197a76` (`1882cf71` → `553225d3`, sự cố xóa member & media recovery) |
| **Backup v0.3 (Community V0.3)** | `theliems-v03-release-20261205T121300Z` (274,5 MB)<br>`community-v03-media-restore-20261205T122000Z` (277,0 MB)<br>`community-v03-restore-20261205T121800Z` (MySQL datadir 271,5 MB) | 05/12/2026 19:13–19:24 | DB 66 bảng (5 users, 17 posts, 160 photos, `schema_migrations`: 13 dòng) + Media **482 file** (290,4 MB) | **`databaseRestore: PASS`**, **`mediaRestore: PASS`** (`COMMUNITY-014-BACKUP-RECEIPT.json`) | Chụp ngay trước migration 014 & deployment `a22cd42e` (`2e5230e`, FAILED) → `55c2ce85` (`1769609`, Community V0.3) |
| **Backup v0.4 (TheLiems AI V0.4)** | **`theliems-v04-release-20261206T`** (274,8 MB)<br>`theliems-v04-restore-20261206` (MySQL datadir 215,8 MB) | 06/12/2026 01:09–01:13 | DB **78 bảng, 105 FK** (6 users, 17 posts, 160 photos) + Media **482 file** (290,4 MB), mã hóa AES-256-GCM + khóa DPAPI | **`databaseRestore: PASS`**, **`mediaRestore: PASS`** (clone port 3358, `AI-015-BACKUP-RECEIPT.json`) | Chụp ngay trước migration 015 & deployment `a8c107f0` (`207a267`, TheLiems AI V0.4 lúc `01:34Z`) |
| **Backup v0.5 (Messenger V0.5)** | **`messenger-v05-railway-container-20261206`** (0,07 MB)<br>+ 2 dump QA cục bộ `messenger-v05-qa-pre-*.sql`, `messenger-v05-auth-pre-*.sql` | 06/12/2026 12:55–12:57 | DB **81 bảng, 107 FK** (6 users, 1 conversation, 28 messages), mã hóa `database.sql.gz.dpapi`. **Không có media archive kèm theo.** | **`databaseRestore: PASS`** (`messenger_v05_railway_restore_20261206`), **`mediaRestore: NOT_RUN`** (`MESSENGER-016-BACKUP-RECEIPT.json`) | Chụp trước migration 016 & deployment `3f8189e1` (`60fd6c4`, Messenger V0.5 lúc `06:18Z` = `13:18 +07:00`) |

- **Thông tin nhận diện phiên bản trong backup:** Các file manifest/receipt ghi rõ project ID `7d5099dd-5623-41c5-a103-0b4fd61c6a27`, environment `staging`, web service `sincere-celebration`, MySQL service `32c2e0cc-9242-4a64-a7f2-59d1162bd90c`, mốc migration `014`/`015`/`016` — nhưng **không lưu commit SHA hay mã nguồn**.
- **Lưu ý dữ liệu chênh lệch từ 06/12 → 23/12:** Railway `sincere-celebration-volume` hiện báo **`343,84 MB`** (tăng ~53 MB so với bản backup media ngày 06/12 là `290,4 MB`), chứng tỏ có thêm dữ liệu/ảnh mới phát sinh trên Railway trong giai đoạn 06/12–23/12 trước khi dịch vụ bị dừng.

---

## 10. TIMELINE THỰC TẾ (DỰA TRÊN BẰNG CHỨNG)

Sơ đồ dưới đây phản ánh **đúng trình tự lịch sử đã xác minh** (không theo giả định Codex cloud đẩy độc lập lên GitHub):

```mermaid
flowchart TD
    A["11/11 – 20/11/2026: Local D:\\personal-site (nhánh main)<br/>7 commits: 300210b → f6daa8b<br/>Push lên GitHub origin/main (20/11 15:41 +07)"]
    B["03/12/2026 23:09 +07: Local tách nhánh demo-v0.1 từ main<br/>Tạo Railway project TheLiems (staging) + MySQL"]
    C["03/12 – 06/12/2026: Phát triển cục bộ (dùng agent/Codex local)<br/>33 commits tuyến tính: 969fe7a → ecc2922<br/>Author: Personal Site &lt;personal-site@localhost.invalid&gt;"]
    D["Push trực tiếp từ Local → GitHub origin/demo-v0.1<br/>Actor: nguyenhuynhhuuduc (0 PR, 0 branch codex/*)<br/>Push cuối: 06/12/2026 21:51:56 +07 (ecc2922)"]
    E["Song song 04/12 – 06/12: Backup vận hành Railway → D:\\TheLiems-Backups<br/>v0.3 (66 bảng) → v0.4 (78 bảng + 482 ảnh) → v0.5 (81 bảng)"]
    F["Railway Auto-Deploy từ GitHub (demo-v0.1)<br/>39 deployments vào sincere-celebration (staging)<br/>Bản chạy cuối: a12511b5 (ecc2922, 06/12 21:52 +07) → theliems.blog"]
    G["06/12 – 23/12/2026: Website chạy live trên Railway Trial<br/>Volume tăng 290,4 MB → 343,84 MB; Memory đạt $4.80 (tổng $5.20)"]
    H["23/12/2026 17:49:19 +07 (HÔM NAY): Railway dừng dịch vụ<br/>sincere-celebration & MySQL chuyển REMOVED (activeDeployments: [])<br/>2 Volumes (uploads & mysql) vẫn READY, chưa bị xóa"]

    A --> B --> C --> D --> F --> G --> H
    C -. "Snapshot trước mỗi đợt migrate 014/015/016" .-> E
```

---

## 11. SOURCE OF TRUTH RECOMMENDATION (TRẢ LỜI TRỰC TIẾP 12 CÂU HỎI)

1. **`D:\personal-site` có phải source mới nhất không?**
   **CÓ (với phạm vi repo `nguyenhuynhhuuduc/Rivanda`).** Nhánh `demo-v0.1` (`ecc2922`) tại `D:\personal-site` khớp 100% SHA-cho-SHA với bản mới nhất trên GitHub và bản mới nhất từng deploy trên Railway. *(Chỉ `UNKNOWN` nếu bạn từng dùng một repo private hoàn toàn khác.)*

2. **GitHub có commit nào local chưa có không?**
   **KHÔNG (`0` commit).** Cả `demo-v0.1` (`ecc2922`, 40 commits) và `main` (`f6daa8b`, 7 commits) đều trùng khớp tuyệt đối.

3. **Codex đã thực hiện những thay đổi nào?**
   **Không có bằng chứng Codex Cloud tạo branch, PR hay commit độc lập trên GitHub `Rivanda`.** Toàn bộ 40 commit đều có author cục bộ `Personal Site <personal-site@localhost.invalid>` và được `nguyenhuynhhuuduc` push trực tiếp từ máy local. Nếu Codex đã hỗ trợ tạo code cục bộ trên máy này, mọi thay đổi đã nằm trong 40 commit của `demo-v0.1`. Lịch sử task riêng trên giao diện web Codex Cloud là **`UNKNOWN`**.

4. **Những thay đổi của Codex đã merge chưa?**
   Không có PR hay branch `codex/*` nào cần merge trên GitHub. Tuy nhiên, **nhánh `demo-v0.1` (33 commit mới nhất) CHƯA được merge vào nhánh mặc định `main`**.

5. **Railway đang chạy commit nào?**
   **Hiện tại Railway KHÔNG có deployment nào đang chạy (`activeDeployments: []` cho cả web và MySQL)** vì dịch vụ đã bị dừng (`REMOVED` / `inactive`) lúc **`2026-12-23T10:49:19Z` (17:49:19 +07:00 hôm nay)**. Commit cuối cùng từng chạy live thành công trước khi dừng là **`ecc2922`** (deployment `a12511b5-9d14-42b4-9c0d-84d15d77bed5`, nhánh `demo-v0.1`).

6. **Railway có tính năng mà local chưa có không?**
   **KHÔNG về mặt mã nguồn** (vì bản cuối cùng Railway chạy là đúng `ecc2922` có tại `D:\personal-site`). **NHƯNG CÓ về mặt dữ liệu runtime**: Volume Railway (`/app/uploads` `343,84 MB` & `/var/lib/mysql` `171,61 MB`) có chứa dữ liệu phát sinh từ 06/12 đến 23/12/2026 mà local và `D:\TheLiems-Backups` chưa chụp lại!

7. **Local có tính năng mà GitHub chưa có không?**
   **KHÔNG.** So với `origin/demo-v0.1`, local chỉ khác 2 file ảnh cũ đã xóa cục bộ (không còn được dùng), 1 file âm thanh trùng trong `picture-title/`, 1 script QA cục bộ (`apply-auth-qa-fixture.cjs`), và 2 file báo cáo audit.

8. **Có branch nào chứa công việc chưa hoàn thành không?**
   **CÓ — chính nhánh `demo-v0.1`.** Mặc dù là bản đầy đủ nhất, `demo-v0.1` vẫn chứa các công việc dang dở/lỗi nghiêm trọng (Stranger Chat bypass & lỗi report 400, AI quota hỏng, Message Requests block bypass, `/account/privacy` chưa nối & chưa enforce, xóa thành viên bị khóa khẩn cấp, 12 unit test cũ bị lệch sau i18n).

9. **Có nguy cơ mất tính năng nếu deploy local không?**
   **KHÔNG mất tính năng so với bản đã deploy trên Railway** nếu deploy từ `demo-v0.1` (`ecc2922`). **NHƯNG SẼ MẤT HẦU HẾT TÍNH NĂNG MỚI** nếu vô tình đổi Railway sang deploy từ default branch **`main`** (`f6daa8b`, thiếu 33 commit / 138 file mới).

10. **Có nguy cơ mất dữ liệu nếu đồng bộ source không?**
    - Đồng bộ source code giữa Local và GitHub (`demo-v0.1`): **không cần pull/merge code mới nào** vì đã trùng 100%, nên **không có nguy cơ mất code**.
    - **NGUY CƠ MẤT DỮ LIỆU LỚN NHẤT hiện nằm ở Railway Volume & Billing**: Nếu không gia hạn/nâng cấp gói Railway kịp thời hoặc xóa nhầm service/project trên Railway trước khi sao lưu, ~53 MB media mới (chênh giữa `290,4 MB` backup 06/12 và `343,84 MB` trên Volume) cùng toàn bộ dữ liệu DB phát sinh từ 06/12 → 23/12 có nguy cơ mất vĩnh viễn! Ngoài ra, không bao giờ được ghi đè `uploads/` hay tạo mới DB mà không xử lý `.discovery-storage.json` (`@@server_uuid`).

11. **Phiên bản nào nên được chọn làm nền tảng phát triển tiếp theo?**
    **Chọn `D:\personal-site` nhánh `demo-v0.1` (từ commit `ecc2922`) làm nền tảng duy nhất (Source of Truth).** Không dùng `main` (`f6daa8b`) vì đã lỗi thời hơn 1 tháng.

12. **Có cần hợp nhất nhiều phiên bản không?**
    **KHÔNG cần hợp nhất đa nguồn phức tạp** (vì Local `demo-v0.1` = GitHub `demo-v0.1` = bản deploy cuối trên Railway, và `D:\TheLiems-Backups` không có source code). Sau khi vá xong các lỗi Critical/High trên `demo-v0.1`, chỉ cần cân nhắc fast-forward `main` lên theo `demo-v0.1` (vì không có divergence) để tránh nhầm lẫn default branch về sau.

---

## 12. CONFLICT & DATA LOSS RISKS

1. **RỦI RO DỮ LIỆU KHẨN CẤP (Railway đang `REMOVED` vì hết Trial `$5.20`):** Website `theliems.blog` và MySQL hiện đang dừng. Dù hai Volume (`sincere-celebration-volume` `343,84 MB`, `mysql-volume` `171,61 MB`) vẫn ở trạng thái `READY`, cần kiểm tra chính sách giữ Volume khi hết Trial trên Railway Dashboard ngay để tránh bị thu hồi tài nguyên, và chụp ngay bản backup mới (DB + Media) ngay khi dịch vụ hoạt động lại.
2. **RỦI RO HẠ TẦNG SẮP HẾT HẠN (`01/01/2027`):** `railway.json` (Config as Code) bị Railway thông báo ngừng hỗ trợ vào `2027-01-01` — chỉ còn **9 ngày**.
3. **RỦI RO ĐỘC QUYỀN GIẢI MÃ BACKUP (`DPAPI CurrentUser`):** Các bản backup v0.4 và v0.5 trong `D:\TheLiems-Backups` phụ thuộc tài khoản Windows hiện tại để giải mã khóa.
4. **RỦI RO NHẦM DEFAULT BRANCH `main`:** Vì `main` vẫn là default branch trên GitHub nhưng tụt sau 33 commit, bất kỳ thao tác clone mặc định hoặc liên kết mới nào vào `main` đều sẽ thiếu Founder Profile, Rich Text Editor, AI, Stranger Chat, Privacy, VI/EN và migrations `012–016`.
5. **RỦI RO BẢO MẬT & CHI PHÍ KHI KHỞI ĐỘNG LẠI RAILWAY:** Nếu bật lại Railway ở chế độ `PUBLIC_BETA=true` trước khi vá code: Stranger Chat bị bypass kiểm duyệt (`confirmModeration: true`), Message Request bị bypass block, và TheLiems AI không giới hạn được quota API.

---

## 13. SAFE SYNCHRONIZATION PLAN (ĐỀ XUẤT — CHƯA THỰC HIỆN)

Vì Local `demo-v0.1` và GitHub `demo-v0.1` đã khớp **100% SHA**, **KHÔNG cần `git pull`, `git merge` hay clone thư mục kiểm toán mới** để đồng bộ source từ GitHub:

1. **Giữ nguyên `D:\personal-site` trên nhánh `demo-v0.1`** làm nguồn phát triển duy nhất.
2. **Dọn working tree cục bộ có kiểm soát** (chỉ khi bạn phê duyệt):
   - Quyết định giữ/xóa 2 file ảnh cũ không dùng (`picture-title/logo-web1.png`, `logo.jpg`), bỏ bản trùng `picture-title/amthanhtinnhan.mp3`, xử lý `scripts/apply-auth-qa-fixture.cjs` và 2 file `.sql` hỏng ở root (`TheLiems-Backupsmessenger-v05-railway-*.sql`).
3. **Bảo vệ dữ liệu Railway trước khi deploy bất kỳ code mới nào:**
   - Kiểm tra trạng thái gói thanh toán/Trial trên Railway Dashboard để giữ an toàn 2 Volume `READY`.
   - Ngay khi MySQL & web service online trở lại (ưu tiên bật cổng bảo vệ staging tạm thời nếu chưa vá lỗi bảo mật), chụp 1 bản backup đầy đủ mới nhất (cả DB + Media `343,84 MB`) vào `D:\TheLiems-Backups`.
4. **Quy trình đồng bộ `main` (chỉ sau khi vá lỗi ổn định):**
   - Sau khi vá lỗi trên `demo-v0.1` (hoặc nhánh sửa lỗi mới tách từ `demo-v0.1`), thực hiện fast-forward hoặc PR chuẩn vào `main` để `main` không còn bị tụt hậu 33 commit.

---

## 14. UNKNOWNS & BLOCKERS

| Hạng mục | Trạng thái | Lý do / Giới hạn |
|---|---|---|
| **Tài khoản OpenAI Codex Cloud (lịch sử task nháp)** | `UNKNOWN` | Không có quyền truy cập giao diện/API OpenAI Codex. |
| **Repository GitHub Private khác (nếu có)** | `UNKNOWN` | Không có `gh` CLI đăng nhập; chỉ quét được 10 repo public của `nguyenhuynhhuuduc` và remote `nguyenhuynhhuuduc/Rivanda`. |
| **Giá trị Railway Variables hiện tại** (`PUBLIC_BETA`, `AUTH_PERSISTENCE`, `AI_ENABLED`, `EMAIL_PROVIDER`, `TRUSTED_PROXY`) | `UNKNOWN` | Chủ động không gọi `railway variable` để tuyệt đối không tiếp xúc/rò rỉ secrets. |
| **Trạng thái migration `016` & dữ liệu phát sinh 06/12–23/12 trên Railway MySQL** | `UNKNOWN` | Service `MySQL` trên Railway hiện đang `OFFLINE` (`REMOVED`), và audit là read-only không kết nối DB. |
| **Chính sách gia hạn / giữ Volume sau khi hết Trial `$5` trên Railway** | `UNKNOWN` | Cần chủ dự án kiểm tra trực tiếp mục Billing trên Railway Dashboard. |

---

## 15. RECOMMENDED NEXT STEPS (CHỜ XÁC NHẬN CỦA BẠN)

1. **Ưu tiên số 1 (Ngay hôm nay — Bảo vệ dữ liệu & hạ tầng Railway):**
   - Bạn kiểm tra Railway Dashboard (mục Billing/Usage của project **`TheLiems`**) để xác nhận nguyên nhân 2 service bị `REMOVED` lúc 17:49 hôm nay (`currentUsageDollars: $5.20` trên gói Trial) và đảm bảo 2 Volume (`343,84 MB` uploads & `171,61 MB` MySQL) không bị xóa.
2. **Ưu tiên số 2 (Trước 01/01/2027 & trước khi mở công khai lại `theliems.blog`):**
   - Phê duyệt kế hoạch vá **4 lỗi bảo mật/chi phí Critical–High** trên nhánh `demo-v0.1` (Stranger Chat moderation bypass & lỗi report 400; TheLiems AI quota & thống kê đếm đôi; Message Request block bypass; Privacy UI/enforcement).
   - Chuyển cấu hình `railway.json` sang `.railway/railway.ts` trước mốc **01/01/2027**.
3. **Ưu tiên số 3 (Sau khi ổn định):**
   - Dọn working tree local + 2 file `.sql` plaintext hỏng ở root, cập nhật 12 unit test bị lệch sau đợt song ngữ hóa, và quyết định đồng bộ `demo-v0.1` lên `main`.
