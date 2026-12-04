import { Container, Eyebrow } from "@/components/ui/kit";
import styles from "./FounderPage.module.css";
import type { Language } from "@/lib/i18n";
import { tr } from "@/lib/i18n";

const SKILLS = [
  {
    key: "linux",
    title: "Linux",
    tag: "Systems & Environment",
    description:
      "Làm việc với hệ điều hành Linux, môi trường dòng lệnh, quản trị hệ thống và bộ công cụ phục vụ phát triển, vận hành sản phẩm công nghệ.",
    highlights: ["Hệ điều hành Linux", "Command Line & Tools", "Vận hành hệ thống"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
        <rect x="3" y="4" width="18" height="16" rx="2.5" />
        <path d="m7.5 10 3 2.5-3 2.5" />
        <path d="M12.5 15h4" />
      </svg>
    ),
  },
  {
    key: "photography",
    title: "Photography",
    tag: "Visual Storytelling",
    description:
      "Nhiếp ảnh, quan sát ánh sáng, bố cục khung hình và sáng tạo nội dung hình ảnh giàu cảm xúc cho từng hành trình và sản phẩm.",
    highlights: ["Bố cục & Ánh sáng", "Góc nhìn nghệ thuật", "Sáng tạo hình ảnh"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
        <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H8l1.6-2h4.8L16 6h1.5A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5z" />
        <circle cx="12" cy="13" r="3.5" />
      </svg>
    ),
  },
  {
    key: "communication",
    title: "Communication",
    tag: "People & Collaboration",
    description:
      "Giao tiếp mạch lạc, lắng nghe, kết nối cộng đồng và phối hợp hiệu quả trong quá trình xây dựng và phát triển sản phẩm.",
    highlights: ["Giao tiếp rõ ràng", "Kết nối cộng đồng", "Trao đổi & Hợp tác"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
        <path d="M21 12a8.5 8.5 0 0 1-8.5 8.5 8.6 8.6 0 0 1-3.8-.9L3 21l1.5-5.2A8.5 8.5 0 1 1 21 12z" />
        <path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01" />
      </svg>
    ),
  },
];

export function FounderSkills({ language = "vi" }: { language?: Language }) {
  const skills = SKILLS.map((skill) => ({ ...skill,
    tag: skill.key === "linux" ? tr(language, "Hệ thống & Môi trường", "Systems & Environment") : skill.key === "photography" ? tr(language, "Kể chuyện bằng hình ảnh", "Visual Storytelling") : tr(language, "Con người & Hợp tác", "People & Collaboration"),
    description: skill.key === "linux" ? tr(language, skill.description, "Linux operating systems, command-line environments, system administration and the tools used to build and run technology products.") : skill.key === "photography" ? tr(language, skill.description, "Photography, light, composition and expressive visual storytelling for every journey and product.") : tr(language, skill.description, "Clear communication, listening, community connection and effective collaboration while building products."),
    highlights: skill.key === "linux" ? [tr(language, "Hệ điều hành Linux", "Linux systems"), "Command Line & Tools", tr(language, "Vận hành hệ thống", "System operations")] : skill.key === "photography" ? [tr(language, "Bố cục & Ánh sáng", "Composition & light"), tr(language, "Góc nhìn nghệ thuật", "Artistic perspective"), tr(language, "Sáng tạo hình ảnh", "Visual creativity")] : [tr(language, "Giao tiếp rõ ràng", "Clear communication"), tr(language, "Kết nối cộng đồng", "Community connection"), tr(language, "Trao đổi & Hợp tác", "Collaboration")],
  }));
  return (
    <section id="skills" aria-labelledby="founder-skills-heading" className="border-b border-line py-16 sm:py-20">
      <Container>
        <div className="max-w-2xl">
          <Eyebrow>Core Focus</Eyebrow>
          <h2 id="founder-skills-heading" className="mt-3 font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
            {tr(language, "Kỹ năng & Lĩnh vực yêu thích", "Skills & Areas of focus")}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-muted">
            {tr(language, "Ba trụ cột định hình cách xây dựng sản phẩm, quản trị hệ thống và kết nối cộng đồng.", "Three pillars shape how I build products, run systems and connect communities.")}
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {skills.map((skill) => (
            <article key={skill.key} className={`${styles.skillCard} flex flex-col p-6`}>
              <div className="flex items-center justify-between gap-3">
                <span className={`${styles.skillIconWrap} grid h-11 w-11 place-items-center rounded-xl border border-gold/40 bg-gold/12 text-link`}>
                  {skill.icon}
                </span>
                <span className="rounded-full border border-line bg-bg px-3 py-1 text-[11px] font-medium text-muted">
                  {skill.tag}
                </span>
              </div>

              <h3 className="mt-5 font-display text-2xl font-bold tracking-tight text-fg">
                {skill.title}
              </h3>

              <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">
                {skill.description}
              </p>

              <ul className="mt-5 flex flex-wrap gap-1.5 border-t border-line/70 pt-4">
                {skill.highlights.map((item) => (
                  <li
                    key={item}
                    className="rounded-full border border-line/90 bg-bg px-2.5 py-0.5 text-xs text-fg/85 transition-colors hover:border-gold/50"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </Container>
    </section>
  );
}
