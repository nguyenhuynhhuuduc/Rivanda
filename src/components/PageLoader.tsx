import Image from "next/image";
import loadingGif from "../../picture-title/loading.gif";
import styles from "./PageLoader.module.css";

export function PageLoader({
  label = "Đang tải trang…",
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={compact ? styles.compact : styles.status}
    >
      <span className={styles.media} aria-hidden="true">
        <Image
          src={loadingGif}
          alt=""
          unoptimized
          loading="eager"
          fetchPriority="high"
          draggable={false}
          className={styles.gif}
        />
      </span>
      <span className={styles.label}>{label}</span>
    </div>
  );
}
