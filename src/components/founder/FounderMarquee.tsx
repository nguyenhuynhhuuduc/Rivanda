import styles from "./FounderPage.module.css";

const ITEMS = [
  "FOUNDER",
  "ADMINISTRATOR",
  "LINUX ENTHUSIAST",
  "PHOTOGRAPHY",
  "TECHNOLOGY",
  "CREATIVE THINKING",
];

function MarqueeStrip({ hidden = false }: { hidden?: boolean }) {
  return (
    <div className={styles.marqueeGroup} aria-hidden={hidden || undefined}>
      {ITEMS.map((label) => (
        <span key={label} className={styles.marqueeItem}>
          <span>{label}</span>
          <span className={styles.marqueeDot} aria-hidden="true" />
        </span>
      ))}
    </div>
  );
}

export function FounderMarquee() {
  return (
    <div className={styles.marqueeBand} aria-label="Dải giới thiệu Founder">
      <div className={styles.marqueeTrack}>
        <MarqueeStrip />
        <MarqueeStrip hidden />
        <MarqueeStrip hidden />
        <MarqueeStrip hidden />
      </div>
    </div>
  );
}
