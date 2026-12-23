# Quy tắc làm việc với personal-site

Ngày lập: **06/11/2026**. Cập nhật quy trình Local-First: **23/12/2026**. Quy tắc này phản ánh yêu cầu của chủ dự án. Chỉ dẫn mới, rõ ràng của chủ dự án có quyền ưu tiên trong phạm vi được giao; không yêu cầu lại một quyền đã được cấp và còn áp dụng.

## 0. Quy tắc Local-First bắt buộc (cập nhật 23/12/2026)

Quy trình phát triển bắt buộc: **`LOCAL -> TEST -> COMMIT -> GITHUB -> RAILWAY`**. Chi tiết vận hành nằm tại `LOCAL_FIRST_WORKFLOW.md`.

1. **Mô hình 2 thư mục chính thức:**
   - **`D:\personal-site` là thư mục DUY NHẤT** được sử dụng để phát triển và chỉnh sửa source code (Source of Truth chính thức). Không tạo repository phát triển chính song song.
   - **`D:\TheLiems-Backups` là thư mục sao lưu duy nhất** (lưu backup database, backup media và backup source code tại `D:\TheLiems-Backups\source-backups\`), chỉ phục vụ sao lưu, kiểm chứng và khôi phục khi cần thiết. Nếu cần clone source GitHub để đối chiếu, chỉ dùng một thư mục kiểm toán tạm thời riêng biệt và không dùng làm workspace phát triển thứ hai.
2. **Mọi thay đổi source phải được thực hiện hoặc tích hợp về local trước khi phát hành.** GitHub chỉ là nơi quản lý phiên bản; Railway chỉ là môi trường vận hành.
3. **Trước khi bắt đầu mỗi task:**
   - Đọc `PROJECT_CONTEXT.md`, `AGENTS.md`, `PROJECT_STATUS.md` và `PROJECT_SOURCE_MAP.md`.
   - Kiểm tra `git status`, `git branch -vv` và đối chiếu thay đổi từ GitHub ở chế độ chỉ đọc (`git ls-remote --symref origin`).
4. **Khi phát triển:**
   - Chỉnh sửa source tại `D:\personal-site`.
   - Kiểm tra TypeScript (`node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false`).
   - Chạy bộ test liên quan (dùng mock/QA DB cô lập, không ghi DB thật).
   - Kiểm tra UI trên `localhost` khi có thay đổi giao diện.
   - Kiểm tra regression và cập nhật tài liệu liên quan (`PROJECT_STATUS.md`, `PROJECT_SOURCE_MAP.md`, `PROJECT_CONTEXT.md`).
5. **Sau khi hoàn thành:**
   - Báo cáo rõ danh sách file đã thay đổi, kết quả test và `git diff`.
   - **Dừng và chờ người dùng xác nhận trước khi commit.**
6. **Chỉ push GitHub sau khi người dùng phê duyệt rõ ràng.**
7. **Chỉ deploy Railway sau khi người dùng phê duyệt rõ ràng.**
8. **Kiểm soát Railway auto-deploy:** Service `sincere-celebration` hiện gắn auto-deploy theo nhánh `demo-v0.1` (định hướng tiếp theo là chuẩn hóa deploy từ nhánh `main` sau khi chủ dự án phê duyệt). Trước khi push phải **cảnh báo rõ rằng `git push` có thể kích hoạt deploy**; không push nếu chưa được phê duyệt cả deployment; đề xuất cơ chế deployment có kiểm soát khi cần và không tự ý thay đổi cấu hình Railway.
9. **Không chỉnh sửa source trực tiếp trên Railway.**
10. **Nếu sử dụng OpenAI Codex Cloud:**
    - Không tự ý merge Pull Request trên GitHub.
    - Không tự ý push vào branch triển khai (`demo-v0.1` hoặc `main`).
    - Phải đưa thay đổi về local để review, kiểm tra TypeScript và test trước khi hợp nhất vào branch chính.
11. **Không để tồn tại phiên bản source đã phát hành trên GitHub mà người dùng không có khả năng truy cập và quản lý trên local.**
12. **Nhánh phát triển & phát hành chính thức (`main`):** Từ mốc **23/12/2026**, nhánh local `main` đã được fast-forward lên `demo-v0.1` (`361858b`, gồm toàn bộ tính năng bản chạy trên `theliems.blog` + nền tảng Local-First + bản vá Stranger Chat Phase 3A) để thống nhất làm nhánh triển khai chính thức về sau. Không tự ý `git push` lên GitHub hoặc xóa nhánh `demo-v0.1` khi chưa có phê duyệt của chủ dự án. Website local duy nhất là `http://localhost:3000` (kết nối duy nhất MySQL local `127.0.0.1:3306 / personal_site`, dùng HMAC/session secrets riêng cho local).

## 1. Đọc ngữ cảnh trước khi làm

1. Đọc `PROJECT_CONTEXT.md`, tài liệu này và hướng dẫn cục bộ ở thư mục sắp sửa nếu có.
2. Đọc lại file nguồn liên quan, caller, kiểu dữ liệu, Server Action và schema cần thiết. Tài liệu khảo sát là mốc tham chiếu, không thay thế trạng thái mã hiện tại.
3. Nếu có Git, kiểm tra status/diff để nhận diện thay đổi sẵn có. Nếu không có Git hoặc công cụ không khả dụng, báo đúng giới hạn, không tự init repository hoặc suy đoán lịch sử.
4. Ưu tiên `rg`/`rg --files`; bỏ qua `node_modules`, `.next`, cache, binary và output không cần thiết. Không quét giá trị bí mật.

## 2. Phạm vi và quyền thực hiện

- Chủ dự án giao việc từng bước, **giao diện trước rồi chức năng**. Không chủ động phát triển phần tiếp theo, sửa backlog hoặc mở rộng phạm vi.
- Mỗi yêu cầu: xác định mục tiêu, nơi cần sửa, phụ thuộc và hành vi cần giữ; thực hiện thay đổi nhỏ nhất nhưng đầy đủ.
- Chỉ sửa code/UI khi yêu cầu hiện tại cho phép. Yêu cầu phân tích/chỉ đọc không cấp quyền sửa.
- Các lỗi OPEN trong `PROJECT_CONTEXT.md` là thông tin cần biết, không phải danh sách việc được tự động thực hiện.
- Vấn đề ngoài phạm vi: báo cáo và giữ nguyên. Nếu một phụ thuộc ngoài phạm vi bắt buộc phải sửa mới hoàn thành được yêu cầu, nêu ảnh hưởng cụ thể để chủ dự án quyết định.
- Không cài/update package, đổi framework/kiến trúc, thay cấu hình môi trường, chạy migration hoặc sửa dữ liệu thật nếu chưa được yêu cầu cụ thể.
- Không tạo/cập nhật tài liệu ngoài phạm vi được giao; không ghi đè hoặc xóa tài liệu có sẵn. Khi được giao cập nhật, chỉnh có chủ đích và giữ nội dung không liên quan.
- Sau khi hoàn tất yêu cầu: báo kết quả và dừng. Không tự commit/push/deploy, gửi thông báo bên ngoài hoặc làm tính năng kế tiếp nếu chưa được yêu cầu.

## 3. Giữ nguyên chức năng và giao diện không liên quan

- Tái sử dụng component, UI kit, design token, utility và ma trận quyền hiện có trước khi tạo cấu trúc mới.
- Không đổi thiết kế tổng thể, font/màu, navigation, route, API/action signature, trạng thái dữ liệu hoặc quyền truy cập ngoài yêu cầu.
- Yêu cầu giao diện phải giữ form action, tên field, validation, điều kiện quyền, URL và luồng nghiệp vụ trừ khi người dùng yêu cầu thay đổi chúng.
- Với sửa `globals.css`, kit, shell/header/footer, model Photo/Post/Document hoặc auth: kiểm tra caller và các trang dùng chung; chú ý Home, light/dark, auth và admin có khung khác nhau.
- Không xóa component/luồng chỉ vì trông chưa dùng nếu chưa đối chiếu đủ references. Không sửa hàng loạt hoặc format lại file ngoài phạm vi.
- Bảo toàn thay đổi sẵn có của người dùng; không reset/revert/clean hoặc xóa dữ liệu để làm test chạy được.

## 4. Bảo mật

- Không in, sao chép hoặc đưa vào code/tài liệu/log giá trị `.env`, API key, token, mật khẩu, JWT, OAuth code hay reset link thật.
- Chỉ dùng cấu hình bí mật bên trong công cụ được ủy quyền khi thực sự cần; không dump env, connection string, thông tin tài khoản hoặc lỗi chứa bí mật. Tài liệu chỉ ghi tên biến và lỗi đã lược bỏ chi tiết nhạy cảm.
- Mọi Server Action/Route Handler nhạy cảm phải kiểm tra đăng nhập, quyền và quyền sở hữu ở server; ẩn nút/menu hoặc guard layout không đủ.
- TypeScript không thay thế validation runtime. Khi được sửa luồng liên quan, kiểm tra kiểu, UUID, enum, độ dài, URL, file và trạng thái chuyển đổi tại ranh giới đầu vào.
- Giữ truy vấn có tham số; không ghép SQL từ đầu vào chưa kiểm soát. Không bỏ kiểm tra access/published/download ở file routes.
- Giữ cơ chế xử lý Markdown và giới hạn upload; không bật HTML thô hoặc nới quyền file để giải quyết lỗi giao diện.
- Không làm suy yếu session, OAuth state, password hashing, rate limit hoặc phân quyền. Tham số scrypt ở `lib/password.ts` và `scripts/create-admin.mjs` cần đồng bộ nếu được yêu cầu thay đổi.
- Kiểm thử bằng dữ liệu tổng hợp/mock khi có thể. Không thử khai thác gây hỏng dữ liệu, gửi email thật, làm sập dịch vụ hoặc dùng tài khoản người khác.

## 5. Database và filesystem

- Không thay đổi database hoặc chạy `init-db`, `create-admin`, seed/migration/DDL/DML làm bước kiểm tra mặc định.
- Khi chỉ được audit read-only: chỉ dùng truy vấn metadata/SELECT phù hợp, lấy tối thiểu thông tin cần thiết, không lấy dữ liệu người dùng/bí mật; không thay quyền hoặc reset mật khẩu để kết nối được.
- Không khẳng định schema thật đã đồng bộ từ việc code build được hoặc từ tên migration. Kiểm tra trước đây bị `ER_ACCESS_DENIED_ERROR`; coi schema thật là chưa xác minh cho đến khi có bằng chứng mới.
- Không gọi tùy tiện trang/API trên dữ liệu thật trong audit: GET bài viết có thể tăng view, GET thông báo đánh dấu đã đọc, GET download tài liệu tăng lượt tải.
- Khi có yêu cầu thay đổi dữ liệu/schema: trước tiên chuẩn bị phương án kiểm kê, sao lưu/khôi phục và kiểm tra tương thích; quyền viết thật/migration phải nằm trong chỉ dẫn được cấp. Không thực hiện thay đổi phá hủy chỉ để thử nghiệm.
- Với thay đổi nghiệp vụ được giao, xác định transaction cho các bước SQL liên quan và xử lý lỗi đồng thời. Không xóa file còn được DB tham chiếu trước khi thay thế đã thành công; DB và filesystem không có transaction chung.
- Không xóa ảnh/tài liệu mồ côi, đổi tên storage hoặc dọn cache/user file khi chưa được yêu cầu. `uploads` là dữ liệu cần bảo toàn, không phải build output.
- Migration hiện có rủi ro ghi nhận hoàn tất một phần; không tự chạy lại migration 004 hoặc sửa lịch sử migration để “đồng bộ”.

## 6. Kiểm tra sau thay đổi

Chọn kiểm tra theo phạm vi và mức rủi ro; không tạo test hình thức cho chỉnh sửa tài liệu hoặc thay đổi giao diện nhỏ, dễ đảo ngược.

| Phạm vi | Kiểm tra tối thiểu phù hợp |
|---|---|
| Chỉ tài liệu | Đọc lại nội dung, đường dẫn/tham chiếu, tính nhất quán; xác nhận chỉ tài liệu được phép thay đổi |
| TypeScript/component | `node node_modules/typescript/bin/tsc --noEmit --incremental false --pretty false` khi phù hợp; kiểm tra imports/callers |
| Giao diện/layout | Kiểm tra trang bị sửa, các trạng thái rỗng/lỗi/đăng nhập có liên quan; desktop/tablet/mobile và keyboard nếu môi trường cho phép; đối chiếu theme và trang dùng chung |
| Logic/action/auth | Kiểm thử có ý nghĩa cho nhánh thành công/thất bại, quyền và ownership; dùng mock/fixture trước; kiểm tra các luồng bị ảnh hưởng |
| Storage/database | Xác minh tác động schema/quan hệ và lỗi giữa chừng bằng môi trường cách ly; không test ghi vào DB thật nếu chưa được phép |
| Dependency/cấu hình/build | Kiểm tra tương thích và build phù hợp; báo rõ điều kiện môi trường, không cập nhật tự động để vượt lỗi |

- Build/dev ghi output và có thể chạm dịch vụ qua render/request. Nếu yêu cầu giữ nguyên workspace/dữ liệu thật, dùng bản sao tạm ngoài cây nguồn, không sao chép `.env` hay dữ liệu thật, không trỏ tới DB thật. Không cài dependency hoặc đổi code chỉ để làm kiểm tra này chạy.
- Google Fonts cần mạng khi build; lỗi DNS/sandbox không tự chứng minh lỗi source. Build thành công trước đây trên bản sao không có DB thật cũng không chứng minh runtime tích hợp thành công.
- Không bấm/gọi thao tác gửi, xóa, follow, like, reset, duyệt hoặc download có ghi số liệu trên dữ liệu thật chỉ để chụp/kiểm tra giao diện.
- Nếu không chạy được kiểm tra vì thiếu quyền, công cụ, DB hoặc dữ liệu: báo chính xác phần chưa kiểm tra; không ghi là đã pass.
- Sau khi kiểm tra phù hợp đã pass, chỉ mở rộng/chạy lại khi có thay đổi mới, lỗi hoặc rủi ro chưa giải quyết. Không sửa issue ngoài phạm vi để đạt một kết quả kiểm tra đẹp hơn.

## 7. Báo cáo và lưu ngữ cảnh

- Báo cáo bằng tiếng Việt, ngắn gọn, nêu kết quả trước.
- Ghi rõ file đã thay đổi, thay đổi gì và vì sao; kiểm tra đã chạy/kết quả; giới hạn hoặc rủi ro còn lại có liên quan.
- Phân biệt: lỗi tái hiện trên runtime thật; code/mock xác nhận; rủi ro có điều kiện; phần chưa kiểm tra. Luôn kèm file/hàm hoặc kết quả tương ứng cho kết luận quan trọng.
- Không ghi “đã sửa”, “DB đồng bộ”, “an toàn production” khi chưa có bằng chứng đủ phạm vi.
- Giữ ID phát hiện trong `PROJECT_CONTEXT.md` khi có yêu cầu cập nhật; chỉ đánh dấu resolved sau thay đổi được giao và kiểm tra tương ứng. Không xóa lịch sử xác minh/giới hạn để làm báo cáo trông hoàn chỉnh hơn.
- Lần tạo tài liệu ngày 06/11/2026 chỉ tạo hai file Markdown. Những lỗi đang mở chưa được sửa. Chờ yêu cầu riêng tiếp theo của chủ dự án.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
