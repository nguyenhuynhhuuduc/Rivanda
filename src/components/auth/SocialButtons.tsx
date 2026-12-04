import { isConfigured } from "@/lib/oauth";
import { SocialButtonsClient } from "./SocialButtonsClient";
import { getLanguage } from "@/lib/i18n-server";

// Chỉ kiểm tra trạng thái cấu hình OAuth ở server; không bao giờ đưa Client ID/Secret xuống frontend.
export async function SocialButtons({ next }: { next: string }) {
  const language = await getLanguage();
  return (
    <SocialButtonsClient
      next={next}
      googleEnabled={isConfigured("google")}
      facebookEnabled={isConfigured("facebook")}
      language={language}
    />
  );
}
