export type Language = "vi" | "en";
export const LOCALE_COOKIE = "theliems_locale";

const messages = {
  vi: {
    "nav.journey": "JourneyStory",
    "nav.discovery": "Cộng đồng",
    "nav.cyber": "Cyber Lab",
    "nav.blog": "Blog",
    "nav.shop": "Shop",
    "nav.about": "Giới thiệu",
    "nav.founder": "Founder",
    "nav.search": "Tìm kiếm",
    "nav.login": "Đăng nhập",
    "nav.register": "Đăng ký",
    "nav.account": "Tài khoản",
    "nav.profile": "Hồ sơ công khai",
    "nav.admin": "Quản trị",
    "nav.logout": "Đăng xuất",
    "nav.messages": "Tin nhắn",
    "nav.notifications": "Thông báo",
    "nav.menu": "Mở menu",
    "nav.home": "Trang chủ",
    "nav.language": "Ngôn ngữ",
    "nav.language.vi": "Tiếng Việt",
    "nav.language.en": "English",
    "footer.explore": "Khám phá",
    "footer.info": "Thông tin",
    "footer.contact": "Liên hệ",
    "footer.privacy": "Quyền riêng tư",
    "footer.terms": "Điều khoản",
    "skip": "Đến nội dung chính",
  },
  en: {
    "nav.journey": "JourneyStory",
    "nav.discovery": "Community",
    "nav.cyber": "Cyber Lab",
    "nav.blog": "Blog",
    "nav.shop": "Shop",
    "nav.about": "About",
    "nav.founder": "Founder",
    "nav.search": "Search",
    "nav.login": "Log in",
    "nav.register": "Sign up",
    "nav.account": "Account",
    "nav.profile": "Public profile",
    "nav.admin": "Admin",
    "nav.logout": "Log out",
    "nav.messages": "Messages",
    "nav.notifications": "Notifications",
    "nav.menu": "Open menu",
    "nav.home": "Home",
    "nav.language": "Language",
    "nav.language.vi": "Tiếng Việt",
    "nav.language.en": "English",
    "footer.explore": "Explore",
    "footer.info": "Information",
    "footer.contact": "Contact",
    "footer.privacy": "Privacy",
    "footer.terms": "Terms",
    "skip": "Skip to main content",
  },
} as const;

export type MessageKey = keyof typeof messages.vi;

export function normalizeLanguage(value: string | null | undefined): Language {
  return value === "en" ? "en" : "vi";
}

export function t(language: Language, key: MessageKey): string {
  return messages[language][key] ?? messages.vi[key];
}
