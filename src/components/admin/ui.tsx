import Link from "next/link";

const ADMIN_COPY: Record<string, string> = {
  "Không gian quản trị": "Admin workspace",
  "Tổng quan": "Overview", "Người dùng": "Users", "Ảnh trong thư viện": "Library photos",
  "Bài đã xuất bản": "Published posts", "Tài liệu & dự án": "Documents & projects",
  "Ảnh chờ duyệt": "Photos awaiting review", "Báo cáo chưa xử lý": "Open reports",
  "Bình luận đang hiển thị": "Visible comments", "Hành trình": "Journeys", "Lượt thích ảnh": "Photo likes",
  "Lượt lưu ảnh": "Photo saves", "Email chờ Shop": "Shop waitlist", "Tất cả vai trò": "All roles",
  "Blog & Cyber Lab": "Blog & Cyber Lab", "Tất cả trạng thái": "All statuses",
  "Chưa có album nào.": "No albums yet.", "Chưa có hành trình nào.": "No journeys yet.",
  "Chưa có bình luận nào.": "No comments yet.", "Không có ảnh nào đang chờ duyệt.": "No photos are awaiting review.",
  "Chưa có nhật ký nào.": "No activity logs yet.", "Trang trước": "Previous", "Trang sau": "Next", "Trang": "Page",
  "Đã lưu thay đổi.": "Changes saved.", "Đang ẩn": "Hidden", "Hiện lại": "Show again",
  "Xóa": "Delete", "Lưu": "Save", "Tạo": "Create", "Cập nhật": "Update", "Đóng": "Close",
  "Đăng album": "Create album", "Tạo album": "Create album", "Lưu album": "Save album",
  "Tạo hành trình": "Create journey", "Lưu hành trình": "Save journey", "Xóa hành trình": "Delete journey",
  "Tên album": "Album name", "Tên hành trình": "Journey name", "Địa điểm": "Location",
  "Giới thiệu": "Description", "Mô tả": "Description", "Mô tả ngắn": "Short description",
  "Từ ngày": "Start date", "Đến ngày": "End date", "Hiển thị công khai": "Visible publicly",
  "Không thuộc hành trình nào": "Not assigned to a journey", "Tạo chủ đề": "Create topic",
  "Thêm chủ đề": "Add topic", "Lưu chủ đề": "Save topic", "Xóa chủ đề": "Delete topic",
  "Chủ đề Blog": "Blog topics", "Quản lý Blog": "Manage Blog", "Quản lý / duyệt Blog": "Manage / review Blog",
  "Trang chủ": "Home", "Ảnh": "Photos", "Album": "Albums", "Bài viết": "Posts", "Tài liệu": "Documents",
  "Báo cáo vi phạm": "Reports", "Kiểm duyệt ảnh": "Photo moderation", "Bình luận": "Comments",
  "Nhật ký hoạt động": "Activity log", "Chỉnh trang chủ": "Edit home page", "Mạng xã hội": "Social links",
  "Nội dung": "Content", "Email liên hệ": "Contact email", "Khu vực trên trang chủ": "Home sections",
  "Bật": "Enable", "Tắt": "Disable", "Chuyển lên": "Move up", "Chuyển xuống": "Move down",
  "Đăng nhập": "Log in", "Đăng xuất": "Log out", "Xem website": "View site",
  "Duyệt bài User, xuất bản bài Admin và quản lý chủ đề.": "Review member posts, publish admin posts and manage topics.",
  "Đổi tên không đổi slug. Xóa mềm chủ đề không xóa bài; slug cũ được giữ.": "Renaming does not change the slug. Soft-deleting a topic keeps its posts and slug.",
  "Bộ ảnh theo chủ đề. Gán ảnh vào album ở trang Ảnh Discovery (cột Album của từng ảnh).": "Topic-based collections. Assign photos from Discovery Photos (the Album column).",
  "File để mọi người tải. Chọn quyền truy cập: công khai, chỉ thành viên đăng nhập, hoặc riêng tư (chỉ admin thấy).": "Files for download. Choose public, signed-in members, or private (admin only) access.",
  "200 thao tác quản trị gần nhất, để theo dõi ai đã làm gì.": "The latest 200 admin actions, so you can see who did what.",
  "Ảnh do cộng tác viên gửi. Duyệt thì ảnh hiện công khai; từ chối thì phải ghi lý do để người gửi biết.": "Photos submitted by contributors. Approve to publish; rejected photos require a reason.",
  "Bình luận bị ẩn sẽ không hiện với người xem.": "Hidden comments are not shown to viewers.",
  "Bài cập nhật gần nhất. Ẩn/gỡ giữ lại dữ liệu và ghi lịch sử quyết định; bài bị giữ kiểm duyệt cần Admin duyệt lại khi tác giả gửi.": "Recent posts. Hiding/removing preserves data and decision history; held posts need admin review when resubmitted.",
  "Chỉnh sửa hồ sơ": "Edit profile", "Hồ sơ": "Profile", "Tên": "Name", "Họ": "Last name",
  "Bảo mật": "Security", "Đã lưu": "Saved", "Bình luận của tôi": "My comments", "Nội dung của tôi": "My content",
  "Thông báo": "Notifications", "Bài viết của tôi": "My posts", "Bộ sưu tập": "Collections",
  "Loại bài": "Post type", "Blog (hiện ở Documents)": "Blog (shown in Documents)", "Trạng thái": "Status",
  "Bản nháp (chưa hiện với người xem)": "Draft (not visible to viewers)", "Đăng công khai": "Publish publicly",
  "Tiêu đề": "Title", "Mô tả ngắn (hiện ở danh sách bài)": "Short description (shown in post lists)",
  "Thẻ (cách nhau bằng dấu phẩy)": "Tags (comma-separated)", "Mục của Cyber Lab (chỉ dùng cho bài Cyber Lab)": "Cyber Lab section (Cyber Lab posts only)",
  "Chuyên mục (chỉ dùng cho bài Cyber Lab)": "Category (Cyber Lab posts only)", "Độ khó (chỉ dùng cho bài Cyber Lab)": "Difficulty (Cyber Lab posts only)",
  "Bài viết chung": "General article", "Không chọn": "Not selected", "Không ghi": "Not specified", "Cơ bản": "Beginner", "Trung bình": "Intermediate", "Nâng cao": "Advanced",
  "Ảnh bìa (không bắt buộc)": "Cover (optional)", "Ảnh bìa hiện tại": "Current cover", "Xóa ảnh bìa hiện tại": "Remove current cover", "JPG, PNG hoặc WebP, tối đa 5MB.": "JPG, PNG or WebP, max 5MB.",
  "Soạn trực quan kèm chèn ảnh tại vị trí con trỏ, hoặc chuyển sang tab Markdown cho bảng và khối lệnh kỹ thuật.": "Compose visually with inline images, or switch to Markdown for tables and technical blocks.", "Lưu bài viết": "Save post",
};

export function adminText(language: "vi" | "en", value: string): string {
  return language === "en" ? (ADMIN_COPY[value] ?? value) : value;
}

export const adminInput =
  "w-full min-w-0 rounded-xl border border-line bg-bg px-3 py-2.5 text-sm text-fg outline-none transition focus:border-gold";
export const adminBtn =
  "inline-flex items-center justify-center rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg transition hover:opacity-90 disabled:opacity-50";
export const adminBtnGhost =
  "inline-flex items-center justify-center rounded-xl border border-line bg-surface px-4 py-2.5 text-sm text-fg transition hover:bg-card";
export const adminBtnDanger =
  "rounded-lg border border-danger/25 px-4 py-2 text-sm text-danger hover:bg-danger/10";

export function PageTitle({ title, hint }: { title: string; hint?: string }) {
  let language: "vi" | "en" = "vi";
  return (
    <div className="mb-6">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[.22em] text-link">{adminText(language, "Không gian quản trị")}</p>
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{adminText(language, title)}</h1>
      {hint && <p className="mt-1 text-muted">{adminText(language, hint)}</p>}
    </div>
  );
}

export function Card({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  let language: "vi" | "en" = "vi";
  return (
    <section className={`glass-panel rounded-2xl p-5 sm:p-6 ${className}`}>
      {title && <h2 className="mb-4 font-semibold">{adminText(language, title)}</h2>}
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  let language: "vi" | "en" = "vi";
  return (
    <label className="block text-sm font-medium">
      {adminText(language, label)}
      <span className="mt-1.5 block font-normal">{children}</span>
    </label>
  );
}

export function Flash({ saved, error }: { saved?: string; error?: string }) {
  let language: "vi" | "en" = "vi";
  return (
    <>
      {saved && (
        <p role="status" className="mb-5 rounded-lg bg-success/10 px-4 py-3 text-success ring-1 ring-success/25">
          {saved === "1" ? adminText(language, "Đã lưu thay đổi.") : adminText(language, saved)}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-5 rounded-lg bg-danger/10 px-4 py-3 text-danger ring-1 ring-danger/25">
          {adminText(language, error)}
        </p>
      )}
    </>
  );
}

export function AdminPagination({
  page,
  totalPages,
  hrefFor,
}: {
  page: number;
  totalPages: number;
  hrefFor: (p: number) => string;
}) {
  if (totalPages <= 1) return null;
  let language: "vi" | "en" = "vi";
  return (
    <nav aria-label="Phân trang" className="mt-6 flex items-center justify-center gap-4 text-sm">
      {page > 1 ? <Link href={hrefFor(page - 1)} className={adminBtnGhost}>{adminText(language, "Trang trước")}</Link> : <span />}
      <span className="text-muted">{adminText(language, "Trang")} {page} / {totalPages}</span>
      {page < totalPages ? <Link href={hrefFor(page + 1)} className={adminBtnGhost}>{adminText(language, "Trang sau")}</Link> : <span />}
    </nav>
  );
}
