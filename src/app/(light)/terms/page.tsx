import { LegalPage } from "@/components/site/LegalPage";
import { getLanguage } from "@/lib/i18n-server";
import { tr } from "@/lib/i18n";

export const metadata = { title: "Điều khoản sử dụng" };

export default async function TermsPage() {
  const l = await getLanguage();
  return (
    <LegalPage
      title={tr(l, "Điều khoản sử dụng", "Terms of Service")}
      updated="12/2026"
      sections={[
        { heading: tr(l, "Sử dụng website", "Using the website"), body: [tr(l, "Khi tạo tài khoản và sử dụng website, bạn đồng ý với các điều khoản này. Bạn chịu trách nhiệm giữ bí mật mật khẩu của mình.", "By creating an account and using the website, you agree to these terms and are responsible for keeping your password confidential.")] },
        { heading: tr(l, "Bình luận và nội dung bạn gửi", "Comments and submissions"), body: [
          tr(l, "Bạn chịu trách nhiệm về bình luận và nội dung (ảnh, mô tả) bạn gửi. Không đăng nội dung xúc phạm, quấy rối, spam, vi phạm pháp luật hoặc quyền của người khác; chỉ gửi ảnh do chính bạn chụp hoặc bạn có quyền sử dụng.", "You are responsible for comments and content (photos, descriptions) you submit. Do not post abusive, harassing, spammy or unlawful content; submit only photos you own or are licensed to use."),
          tr(l, "Nội dung gửi lên sẽ được kiểm duyệt trước khi hiển thị. Chủ website và người kiểm duyệt có quyền từ chối, ẩn hoặc xóa nội dung, và khóa tài khoản vi phạm.", "Submissions may be moderated before publication. The owner and moderators may reject, hide or remove content and restrict violating accounts."),
        ] },
        { heading: tr(l, "Bản quyền", "Copyright"), body: [tr(l, "Ảnh, bài viết và tài liệu thuộc về chủ website, trừ khi có ghi chú khác. Bạn được xem và lưu cho mục đích cá nhân. Muốn đăng lại hoặc dùng cho mục đích thương mại, hãy xin phép trước.", "Photos, articles and documents belong to the owner unless noted otherwise. You may view and save them for personal use; request permission before republishing or commercial use.")] },
        { heading: tr(l, "Nội dung về bảo mật (Cyber Lab)", "Security content (Cyber Lab)"), body: [tr(l, "Các bài trong Cyber Lab chỉ nhằm học tập và bảo mật hợp pháp. Bạn chỉ được thực hành trên hệ thống của chính mình hoặc hệ thống đã được cho phép rõ ràng bằng văn bản. Chủ website không chịu trách nhiệm về việc sử dụng sai mục đích.", "Cyber Lab articles are for lawful learning and security practice. Practise only on systems you own or have written permission to use. The owner is not responsible for misuse.")] },
        { heading: tr(l, "Chat với người lạ", "Stranger Chat"), body: [
          tr(l, "Bạn phải xác nhận đủ 18 tuổi và đồng ý quy tắc cộng đồng trước khi tham gia Chat với người lạ. Không chia sẻ thông tin nhận diện, vị trí, mật khẩu, mã xác thực hoặc nội dung bất hợp pháp; không quấy rối, đe dọa, lừa đảo hay gửi nội dung tình dục không phù hợp.", "You must confirm that you are 18 or older and accept the community rules before using Stranger Chat. Do not share identifying details, location, passwords or verification codes; do not harass, threaten, scam or send unlawful or sexually inappropriate content."),
          tr(l, "Hệ thống có thể cảnh báo, chặn tin nhắn, kết thúc phiên, hạn chế tạm thời hoặc cấm tài khoản khi phát hiện vi phạm. Bạn có thể báo cáo cuộc trò chuyện hoặc từng tin nhắn; báo cáo sai có chủ ý hoặc spam cũng có thể bị hạn chế.", "The service may warn, block messages, end a session, apply a temporary restriction or ban an account for violations. You may report a conversation or individual message; deliberate false or spam reports may also be restricted."),
        ] },
        { heading: tr(l, "Miễn trừ và thay đổi", "Disclaimers and changes"), body: [tr(l, "Nội dung được cung cấp trên tinh thần chia sẻ, không bảo đảm tuyệt đối về độ chính xác. Điều khoản có thể thay đổi; việc tiếp tục sử dụng website nghĩa là bạn chấp nhận bản mới.", "Content is provided for sharing and is not guaranteed to be perfectly accurate. Terms may change; continued use means acceptance of the latest version.")] },
      ]}
    />
  );
}
