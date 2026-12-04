import { LegalPage } from "@/components/site/LegalPage";

export const metadata = { title: "Quyền riêng tư" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Chính sách quyền riêng tư"
      updated="12/2026"
      sections={[
        { heading: "Thông tin chúng tôi thu thập", body: [
          "Khi đăng ký, website lưu họ tên, email và mật khẩu dưới dạng băm một chiều; mật khẩu gốc không được lưu hoặc đọc lại.",
          "Nếu bạn đăng nhập hoặc liên kết Google/Facebook, website nhận mã định danh của nhà cung cấp cùng thông tin hồ sơ được họ cho phép (như tên, email và ảnh đại diện). Website không đăng nội dung lên tài khoản mạng xã hội của bạn.",
          "Website lưu nội dung bạn chủ động tạo hoặc tương tác, như bài viết, ảnh, bình luận, lượt thích, bài đã lưu, bộ sưu tập và danh sách theo dõi. Ảnh tải lên được lưu trong vùng lưu trữ của website theo quyền riêng tư của bài viết.",
          "Để bảo vệ tài khoản, website có thể lưu mã OTP và mã đặt lại mật khẩu ở dạng băm kèm thời hạn, phiên đăng nhập, địa chỉ IP đã băm/giới hạn và nhật ký hoạt động bảo mật. Cyber Lab có thể cấp một IP ảo định danh cho tài khoản; đây không phải địa chỉ mạng thật.",
        ] },
        { heading: "Cách sử dụng thông tin", body: [
          "Thông tin được dùng để đăng nhập, xác minh email, đặt lại mật khẩu, hiển thị hồ sơ/nội dung theo quyền, gửi thông báo và vận hành, bảo vệ website khỏi lạm dụng.",
          "Website không bán dữ liệu cá nhân. Khi cần, dữ liệu tối thiểu có thể được xử lý bởi nhà cung cấp OAuth, email và hạ tầng lưu trữ được cấu hình cho website để thực hiện đúng các dịch vụ trên.",
          "Các thao tác quản trị và sự kiện bảo mật quan trọng được ghi vào nhật ký để phát hiện lạm dụng, xử lý sự cố và bảo vệ tài khoản.",
        ] },
        { heading: "Cookie và thời hạn lưu trữ", body: [
          "Website dùng cookie cần thiết để giữ trạng thái đăng nhập và hoàn tất OAuth; không dùng cookie này cho quảng cáo theo dõi.",
          "Dữ liệu được giữ trong thời gian cần thiết cho tài khoản, nội dung và an toàn dịch vụ. OTP, mã đặt lại mật khẩu và phiên hết hạn được vô hiệu hóa theo thời hạn; dữ liệu khác có thể được giữ lâu hơn khi cần cho vận hành hoặc nghĩa vụ pháp lý.",
        ] },
        { heading: "Quyền của bạn", body: [
          "Bạn có thể xem và sửa hồ sơ, quản lý nội dung của mình, liên kết hoặc ngắt liên kết nhà cung cấp OAuth theo các điều kiện bảo mật của website. Muốn truy cập, chỉnh sửa hoặc xóa hẳn dữ liệu/tài khoản, hãy liên hệ chủ website qua trang Liên hệ.",
        ] },
        { heading: "Bảo vệ dữ liệu và thay đổi chính sách", body: [
          "Website áp dụng kiểm soát quyền truy cập phía máy chủ, băm mật khẩu và giới hạn truy cập cho nội dung riêng tư. Không có biện pháp truyền dữ liệu nào bảo đảm an toàn tuyệt đối, vì vậy bạn vẫn cần bảo vệ thiết bị và thông tin đăng nhập.",
          "Chính sách này có thể được cập nhật. Ngày cập nhật gần nhất luôn ghi ở đầu trang.",
        ] },
      ]}
    />
  );
}
