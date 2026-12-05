import { LegalPage } from "@/components/site/LegalPage";
import { getLanguage } from "@/lib/i18n-server";
import { tr } from "@/lib/i18n";

export const metadata = { title: "Quyền riêng tư" };

export default async function PrivacyPage() {
  const l = await getLanguage();
  return (
    <LegalPage
      title={tr(l, "Chính sách quyền riêng tư", "Privacy Policy")}
      updated="12/2026"
      sections={[
        { heading: tr(l, "Thông tin chúng tôi thu thập", "Information we collect"), body: [
          tr(l, "Khi đăng ký, website lưu họ tên, email và mật khẩu dưới dạng băm một chiều; mật khẩu gốc không được lưu hoặc đọc lại.", "When you register, the website stores your name, email and a one-way password hash; the original password is never stored or readable."),
          tr(l, "Nếu bạn đăng nhập hoặc liên kết Google/Facebook, website nhận mã định danh của nhà cung cấp cùng thông tin hồ sơ được họ cho phép (như tên, email và ảnh đại diện). Website không đăng nội dung lên tài khoản mạng xã hội của bạn.", "If you sign in with or link Google/Facebook, the website receives the provider identifier and permitted profile details (such as name, email and avatar). The website does not post to your social accounts."),
          tr(l, "Website lưu nội dung bạn chủ động tạo hoặc tương tác, như bài viết, ảnh, bình luận, lượt thích, bài đã lưu, bộ sưu tập và danh sách theo dõi. Ảnh tải lên được lưu trong vùng lưu trữ của website theo quyền riêng tư của bài viết.", "The website stores content you create or interact with, including posts, photos, comments, likes, saved posts, collections and follows. Uploads are stored according to the privacy setting of each post."),
          tr(l, "Để bảo vệ tài khoản, website có thể lưu mã OTP và mã đặt lại mật khẩu ở dạng băm kèm thời hạn, phiên đăng nhập, địa chỉ IP đã băm/giới hạn và nhật ký hoạt động bảo mật. Cyber Lab có thể cấp một IP ảo định danh cho tài khoản; đây không phải địa chỉ mạng thật.", "To protect accounts, the website may store hashed, time-limited OTP and reset tokens, sessions, limited/hashed IP data and security activity logs. Cyber Lab may assign a virtual account identifier; it is not a real network address."),
        ] },
        { heading: tr(l, "Cách sử dụng thông tin", "How information is used"), body: [
          tr(l, "Thông tin được dùng để đăng nhập, xác minh email, đặt lại mật khẩu, hiển thị hồ sơ/nội dung theo quyền, gửi thông báo và vận hành, bảo vệ website khỏi lạm dụng.", "Information is used for sign-in, email verification, password reset, permission-aware profiles/content, notifications and abuse prevention."),
          tr(l, "Website không bán dữ liệu cá nhân. Khi cần, dữ liệu tối thiểu có thể được xử lý bởi nhà cung cấp OAuth, email và hạ tầng lưu trữ được cấu hình cho website để thực hiện đúng các dịch vụ trên.", "The website does not sell personal data. When needed, minimum data may be processed by configured OAuth, email and hosting providers to deliver these services."),
          tr(l, "Các thao tác quản trị và sự kiện bảo mật quan trọng được ghi vào nhật ký để phát hiện lạm dụng, xử lý sự cố và bảo vệ tài khoản.", "Administrative actions and important security events are logged to detect abuse, investigate incidents and protect accounts."),
        ] },
        { heading: tr(l, "Cookie và thời hạn lưu trữ", "Cookies and retention"), body: [
          tr(l, "Website dùng cookie cần thiết để giữ trạng thái đăng nhập và hoàn tất OAuth; không dùng cookie này cho quảng cáo theo dõi.", "The website uses necessary cookies for sign-in and OAuth; they are not used for advertising tracking."),
          tr(l, "Dữ liệu được giữ trong thời gian cần thiết cho tài khoản, nội dung và an toàn dịch vụ. OTP, mã đặt lại mật khẩu và phiên hết hạn được vô hiệu hóa theo thời hạn; dữ liệu khác có thể được giữ lâu hơn khi cần cho vận hành hoặc nghĩa vụ pháp lý.", "Data is retained as needed for accounts, content and service safety. OTPs, reset tokens and expired sessions are invalidated on schedule; other data may be retained for operations or legal obligations."),
        ] },
        { heading: tr(l, "Chat với người lạ", "Stranger Chat"), body: [
          tr(l, "Chat với người lạ chỉ dùng bí danh tạm thời; đối phương không được cung cấp email, hồ sơ, avatar, IP hoặc vị trí của bạn. Tin nhắn và bằng chứng báo cáo được giữ trong thời gian cần thiết để chống lạm dụng, xử lý báo cáo và sau đó được dọn theo chính sách lưu giữ của dịch vụ.", "Stranger Chat uses temporary aliases; your email, profile, avatar, IP and location are not disclosed to the other participant. Messages and report evidence are retained only as needed for abuse prevention and review, then removed under the service retention policy."),
          tr(l, "Bạn có thể rời, bỏ qua hoặc chặn đối phương. Báo cáo được giới hạn để chống spam và chỉ Admin được xem bằng chứng tối thiểu liên quan đến báo cáo; không có trình xem toàn bộ cuộc trò chuyện cho Admin.", "You can leave, skip or block the other participant. Reports are rate-limited to prevent spam, and Admins see only the minimum evidence needed for a report; there is no full-conversation viewer for Admins."),
        ] },
        { heading: tr(l, "Quyền của bạn", "Your rights"), body: [
          tr(l, "Bạn có thể xem và sửa hồ sơ, quản lý nội dung của mình, liên kết hoặc ngắt liên kết nhà cung cấp OAuth theo các điều kiện bảo mật của website. Muốn truy cập, chỉnh sửa hoặc xóa hẳn dữ liệu/tài khoản, hãy liên hệ chủ website qua trang Liên hệ.", "You can view and edit your profile, manage your content, and link or unlink OAuth providers subject to the website's security checks. To access, correct or delete data/account, contact the owner through Contact."),
        ] },
        { heading: tr(l, "Bảo vệ dữ liệu và thay đổi chính sách", "Data protection and policy changes"), body: [
          tr(l, "Website áp dụng kiểm soát quyền truy cập phía máy chủ, băm mật khẩu và giới hạn truy cập cho nội dung riêng tư. Không có biện pháp truyền dữ liệu nào bảo đảm an toàn tuyệt đối, vì vậy bạn vẫn cần bảo vệ thiết bị và thông tin đăng nhập.", "The website applies server-side access controls, password hashing and private-content restrictions. No transmission method is perfectly secure, so protect your device and credentials."),
          tr(l, "Chính sách này có thể được cập nhật. Ngày cập nhật gần nhất luôn ghi ở đầu trang.", "This policy may be updated. The latest update date is shown at the top of this page."),
        ] },
      ]}
    />
  );
}
