"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SiteLogo } from "@/components/SiteLogo";
import styles from "./FounderPage.module.css";
import type { Language } from "@/lib/i18n";
import { tr } from "@/lib/i18n";

type Props = {
  displayName: string;
  avatarUrl: string | null;
  siteName: string;
  isAdmin: boolean;
  onOpenAdminEdit?: () => void;
  language?: Language;
};

type PhysicsState = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  dragging: boolean;
  tiltX: number;
  tiltY: number;
};

const REST_Y_DESKTOP = 138; // Chiều dài dây treo ~1.76x so với trước, bắt đầu từ mép Navbar trên desktop
const REST_Y_MOBILE = 124; // Chiều dài dây treo ~1.6x trên mobile/tablet
const SLOT_OFFSET_Y = 17; // Vị trí tâm khe móc dây tính từ mép trên thẻ

function getRestY(): number {
  if (typeof window !== "undefined" && window.innerWidth < 1024) {
    return REST_Y_MOBILE;
  }
  return REST_Y_DESKTOP;
}

/** Mã QR hình học thuần trang trí (không giả mạo mã xác thực). */
function DecorativeQrMotif() {
  return (
    <svg
      viewBox="0 0 36 36"
      width={34}
      height={34}
      aria-hidden="true"
      className="shrink-0 opacity-85"
      fill="currentColor"
    >
      <rect x="2" y="2" width="10" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <rect x="5" y="5" width="4" height="4" rx="0.6" />
      <rect x="24" y="2" width="10" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <rect x="27" y="5" width="4" height="4" rx="0.6" />
      <rect x="2" y="24" width="10" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <rect x="5" y="27" width="4" height="4" rx="0.6" />
      <rect x="16" y="4" width="3" height="3" />
      <rect x="16" y="10" width="3" height="6" />
      <rect x="16" y="19" width="6" height="3" />
      <rect x="25" y="16" width="3" height="6" />
      <rect x="31" y="16" width="3" height="3" />
      <rect x="20" y="26" width="5" height="3" />
      <rect x="28" y="25" width="6" height="3" />
      <rect x="16" y="31" width="6" height="3" />
      <rect x="26" y="31" width="8" height="3" />
    </svg>
  );
}

export function FounderIdCard({ displayName, avatarUrl, siteName, isAdmin, onOpenAdminEdit, language = "vi" }: Props) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pivotRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const strapBorderRef = useRef<SVGPathElement | null>(null);
  const strapMainRef = useRef<SVGPathElement | null>(null);
  const strapHighlightRef = useRef<SVGPathElement | null>(null);
  const claspGroupRef = useRef<SVGGElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const reducedMotionRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const dragOriginRef = useRef({
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    startX: 0,
    startY: 0,
    lastClientX: 0,
    lastClientY: 0,
  });

  const physRef = useRef<PhysicsState>({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    vAngle: 0,
    dragging: false,
    tiltX: 0,
    tiltY: 0,
  });

  const paintFrame = useCallback(() => {
    const stage = stageRef.current;
    const pivot = pivotRef.current;
    const strapBorder = strapBorderRef.current;
    const strapMain = strapMainRef.current;
    const strapHighlight = strapHighlightRef.current;
    const claspGroup = claspGroupRef.current;
    if (!stage || !pivot) return;

    const p = physRef.current;
    const stageW = stage.clientWidth || 360;
    const restY = getRestY();
    const anchorX = stageW / 2;
    const anchorY = 0;

    // Điểm móc dây trên thẻ (khe móc) luôn khớp tuyệt đối với vị trí thẻ
    const slotX = anchorX + p.x;
    const slotY = restY + p.y + SLOT_OFFSET_Y;

    // Cập nhật vị trí & góc nghiêng 3D của thẻ (không kích hoạt React re-render)
    const transform =
      `translate3d(calc(-50% + ${p.x.toFixed(2)}px), ${(restY + p.y).toFixed(2)}px, 0) ` +
      `rotate(${p.angle.toFixed(2)}deg) ` +
      `rotateX(${p.tiltX.toFixed(2)}deg) rotateY(${p.tiltY.toFixed(2)}deg)`;
    pivot.style.transform = transform;

    // Vẽ đường cong dây treo đàn hồi mượt từ điểm neo sát Navbar tới khóa kim loại gắn khe thẻ
    const dx = slotX - anchorX;
    const dy = slotY - anchorY;
    const dist = Math.hypot(dx, dy) || 1;
    const claspY = slotY - 14;
    const claspX = slotX - (dx / dist) * 14;

    // Độ võng tự nhiên khi thẻ bị nâng lên hoặc kéo chéo theo chiều dài dây mới
    const restStrapLen = restY + SLOT_OFFSET_Y;
    const slack = Math.max(0, restStrapLen - dist) * 0.58;
    const ctrlX = anchorX + dx * 0.44 - p.vx * 0.024;
    const ctrlY = anchorY + dy * 0.5 + slack;

    const d = `M ${anchorX.toFixed(1)} -2 Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${claspX.toFixed(1)} ${claspY.toFixed(1)}`;
    strapBorder?.setAttribute("d", d);
    strapMain?.setAttribute("d", d);
    strapHighlight?.setAttribute("d", d);

    // Xoay khóa kim loại + vòng móc bám sát hướng dây và khe thẻ
    const strapAngleRad = Math.atan2(claspX - ctrlX, claspY - ctrlY);
    const strapAngleDeg = (-strapAngleRad * 180) / Math.PI;
    claspGroup?.setAttribute(
      "transform",
      `translate(${slotX.toFixed(1)}, ${slotY.toFixed(1)}) rotate(${(strapAngleDeg * 0.65).toFixed(1)})`
    );
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;
      const p = physRef.current;

      if (!p.dragging) {
        if (reducedMotionRef.current) {
          p.x = 0;
          p.y = 0;
          p.vx = 0;
          p.vy = 0;
          p.angle = 0;
          p.vAngle = 0;
          paintFrame();
          rafRef.current = null;
          return;
        }

        // Lò xo đàn hồi có quán tính và đung đưa tự nhiên (damped harmonic oscillator)
        const stiffnessX = 115;
        const stiffnessY = 145;
        const damping = 7.4;

        const ax = -stiffnessX * p.x - damping * p.vx;
        const ay = -stiffnessY * p.y - damping * p.vy;
        p.vx += ax * dt;
        p.vy += ay * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        // Góc lắc con lắc kết hợp giữa vị trí lệch ngang và vận tốc ngang
        const targetAngle = Math.max(-24, Math.min(24, -p.x * 0.14 - p.vx * 0.022));
        const aAngle = 90 * (targetAngle - p.angle) - 8.5 * p.vAngle;
        p.vAngle += aAngle * dt;
        p.angle += p.vAngle * dt;

        // Dần trả độ nghiêng 3D hover về 0 khi không hover
        p.tiltX *= Math.pow(0.08, dt);
        p.tiltY *= Math.pow(0.08, dt);

        paintFrame();

        const settled =
          Math.abs(p.x) < 0.12 &&
          Math.abs(p.y) < 0.12 &&
          Math.abs(p.vx) < 0.4 &&
          Math.abs(p.vy) < 0.4 &&
          Math.abs(p.angle) < 0.08 &&
          Math.abs(p.vAngle) < 0.3 &&
          Math.abs(p.tiltX) < 0.05 &&
          Math.abs(p.tiltY) < 0.05;

        if (settled) {
          p.x = 0;
          p.y = 0;
          p.vx = 0;
          p.vy = 0;
          p.angle = 0;
          p.vAngle = 0;
          p.tiltX = 0;
          p.tiltY = 0;
          paintFrame();
          rafRef.current = null;
          return;
        }
      } else {
        paintFrame();
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [paintFrame]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mq.matches;
    const onMqChange = () => {
      reducedMotionRef.current = mq.matches;
    };
    mq.addEventListener("change", onMqChange);

    // Nhịp lắc mở màn nhẹ nhàng khi tải trang (tôn trọng reduced-motion)
    paintFrame();
    if (!mq.matches) {
      physRef.current.x = 18;
      physRef.current.vx = -28;
      physRef.current.angle = -4.5;
      startLoop();
    }

    const onResize = () => paintFrame();
    window.addEventListener("resize", onResize);
    return () => {
      mq.removeEventListener("change", onMqChange);
      window.removeEventListener("resize", onResize);
      stopLoop();
    };
  }, [paintFrame, startLoop, stopLoop]);

  const clampDrag = useCallback((rawX: number, rawY: number) => {
    const stage = stageRef.current;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const cardW = pivotRef.current?.clientWidth || 300;
    const restY = getRestY();
    const maxX = Math.max(48, Math.min(185, (vw - cardW) / 2 + 24, (stage?.clientWidth || 360) * 0.56));
    const minY = -Math.round(restY * 0.68);
    const maxY = 115;
    return {
      x: Math.max(-maxX, Math.min(maxX, rawX)),
      y: Math.max(minY, Math.min(maxY, rawY)),
    };
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // Không chặn nút chỉnh sửa Admin nằm trên thẻ
      if ((e.target as HTMLElement).closest("button")) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;

      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);

      const p = physRef.current;
      p.dragging = true;
      p.tiltX = 0;
      p.tiltY = 0;
      setIsDragging(true);

      dragOriginRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startX: p.x,
        startY: p.y,
        lastClientX: e.clientX,
        lastClientY: e.clientY,
      };
      startLoop();
    },
    [startLoop]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const p = physRef.current;
      if (p.dragging && dragOriginRef.current.pointerId === e.pointerId) {
        const origin = dragOriginRef.current;
        const next = clampDrag(
          origin.startX + (e.clientX - origin.startClientX),
          origin.startY + (e.clientY - origin.startClientY)
        );
        const stepDx = e.clientX - origin.lastClientX;
        const stepDy = e.clientY - origin.lastClientY;
        origin.lastClientX = e.clientX;
        origin.lastClientY = e.clientY;

        p.x = next.x;
        p.y = next.y;
        p.vx = Math.max(-900, Math.min(900, stepDx * 28));
        p.vy = Math.max(-900, Math.min(900, stepDy * 28));
        p.angle = Math.max(-22, Math.min(22, -next.x * 0.13 - stepDx * 0.32));
        paintFrame();
        return;
      }

      // Hiệu ứng nghiêng 3D + ánh sáng nhẹ khi rê chuột trên desktop
      if (e.pointerType === "mouse" && !reducedMotionRef.current && cardRef.current) {
        const rect = cardRef.current.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
        const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
        p.tiltY = (relX - 0.5) * 14;
        p.tiltX = (0.5 - relY) * 12;
        cardRef.current.style.setProperty("--glare-x", `${(relX * 100).toFixed(1)}%`);
        cardRef.current.style.setProperty("--glare-y", `${(relY * 100).toFixed(1)}%`);
        cardRef.current.style.setProperty("--glare-opacity", "1");
        paintFrame();
      }
    },
    [clampDrag, paintFrame]
  );

  const endDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const p = physRef.current;
      if (!p.dragging || dragOriginRef.current.pointerId !== e.pointerId) return;
      p.dragging = false;
      dragOriginRef.current.pointerId = -1;
      setIsDragging(false);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Bỏ qua nếu pointer đã nhả
      }
      startLoop();
    },
    [startLoop]
  );

  const handlePointerLeave = useCallback(() => {
    const p = physRef.current;
    if (cardRef.current) {
      cardRef.current.style.setProperty("--glare-opacity", "0");
    }
    if (!p.dragging) {
      startLoop();
    }
  }, [startLoop]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (reducedMotionRef.current) return;
      const p = physRef.current;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        p.vx -= 320;
        startLoop();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        p.vx += 320;
        startLoop();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        p.vy -= 260;
        startLoop();
      } else if (e.key === "ArrowDown" || e.key === " " || e.key === "Enter") {
        e.preventDefault();
        p.vx += 240;
        p.vy += 180;
        startLoop();
      }
    },
    [startLoop]
  );

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "HN";

  const nameLen = displayName.trim().length;
  const nameSizeClass =
    nameLen <= 16
      ? "text-[15px] leading-snug"
      : nameLen <= 24
        ? "text-[13px] leading-snug"
        : nameLen <= 36
          ? "text-xs leading-snug"
          : "text-[11px] leading-tight";

  return (
    <div className="flex w-full flex-col items-center">
      <div ref={stageRef} className={styles.cardStage}>
        {/* Ngàm neo dây sát mép Navbar phía trên */}
        <div className={styles.lanyardTopMount} aria-hidden="true" />

        {/* Dây treo SVG + móc khóa kim loại liên kết trực tiếp với khe thẻ */}
        <svg className={styles.lanyardSvg} data-lanyard-svg="1" aria-hidden="true">
          <defs>
            <linearGradient id="founder-clasp-metal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--color-gold-light)" />
              <stop offset="55%" stopColor="var(--color-gold)" />
              <stop offset="100%" stopColor="#7a5b32" />
            </linearGradient>
          </defs>

          {/* Viền dây vải (dùng màu đặc để không bị mất nét khi dây thẳng đứng 0 độ) */}
          <path
            ref={strapBorderRef}
            data-lanyard-strap="1"
            d="M 195 -2 Q 195 70 195 141"
            fill="none"
            stroke="var(--color-navy-deep)"
            strokeWidth="24"
            strokeLinecap="butt"
          />
          {/* Thân dây vải chính */}
          <path
            ref={strapMainRef}
            d="M 195 -2 Q 195 70 195 141"
            fill="none"
            stroke="var(--color-navy)"
            strokeWidth="20"
            strokeLinecap="butt"
          />
          {/* Đường chỉ vàng đồng tinh tế chạy giữa dây */}
          <path
            ref={strapHighlightRef}
            d="M 195 -2 Q 195 70 195 141"
            fill="none"
            stroke="var(--color-gold)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
            opacity="0.75"
          />

          {/* Điểm neo gắn sát mép trên khu vực Navbar */}
          <circle cx="50%" cy="4" r="5.5" fill="var(--surface)" stroke="var(--color-gold)" strokeWidth="2.2" />
          <circle cx="50%" cy="4" r="2" fill="var(--color-gold)" />

          {/* Đầu khóa kim loại + vòng móc bám khít vào khe trên của thẻ */}
          <g ref={claspGroupRef} transform="translate(195, 155)">
            {/* Vòng móc kim loại xuyên qua khe thẻ */}
            <ellipse
              cx="0"
              cy="-3"
              rx="6.5"
              ry="9"
              fill="none"
              stroke="url(#founder-clasp-metal)"
              strokeWidth="2.6"
            />
            {/* Thân kẹp dây */}
            <rect
              x="-14"
              y="-24"
              width="28"
              height="13"
              rx="3.5"
              fill="url(#founder-clasp-metal)"
              stroke="var(--color-navy-deep)"
              strokeWidth="1"
            />
            <rect x="-8" y="-20" width="16" height="3" rx="1.5" fill="var(--color-navy-deep)" opacity="0.45" />
          </g>
        </svg>

        {/* Thẻ nhân viên tương tác */}
        <div
          ref={pivotRef}
          role="application"
          tabIndex={0}
          aria-label={`${tr(language, "Thẻ Founder của", "Founder card for")} ${displayName}. ${tr(language, "Kéo bằng chuột hoặc cảm ứng, hoặc nhấn phím mũi tên để lắc thẻ.", "Drag with a mouse or touch, or use arrow keys to move the card.")}`}
          data-dragging={isDragging ? "1" : "0"}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={handlePointerLeave}
          onKeyDown={handleKeyDown}
          className={styles.cardPivot}
        >
          {/* Vùng nắm kéo thêm ngay trên phần kẹp dây */}
          <div className={styles.claspHitArea} aria-hidden="true" />

          <div ref={cardRef} className={styles.idCard}>
            <div className={styles.cardGlare} aria-hidden="true" />

            {/* Khe đục gắn móc dây */}
            <div className={styles.cardSlot} aria-hidden="true" />

            {/* Phần thân thẻ */}
            <div className="px-4 pt-3 pb-3.5">
              {/* Header thương hiệu & đơn vị */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SiteLogo name={siteName} className="w-[30px]" />
                  <div className="leading-tight">
                    <span className="inline-block rounded-md bg-accent px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-accent-fg">
                      Founder
                    </span>
                    <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-muted">
                      Personal Website
                    </p>
                  </div>
                </div>
                <div className="text-right text-[9.5px] font-semibold leading-snug uppercase tracking-[0.06em] text-muted">
                  <p>Can Tho University</p>
                  <p className="text-link">College of ICT</p>
                </div>
              </div>

              {/* Chức danh lớn theo tinh thần thẻ Developer hiện đại */}
              <div className="mt-2.5 border-b border-gold/50 pb-1.5">
                <p className="font-display text-lg font-bold tracking-[0.04em] uppercase text-fg">
                  Founder &amp; Admin
                </p>
              </div>

              {/* Ảnh chân dung + dải chữ dọc bên phải */}
              <div className="mt-3 flex items-stretch gap-2">
                <div className="relative aspect-[4/3.9] flex-1 overflow-hidden rounded-xl border border-line bg-card">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={`Ảnh chân dung ${displayName}`}
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-card via-surface to-gold/15 p-4 text-center">
                      <span className="grid h-16 w-16 place-items-center rounded-full border-2 border-gold/55 bg-accent font-display text-2xl font-bold text-accent-fg shadow-sm">
                        {initials}
                      </span>
                      <span className="text-[11px] font-medium text-muted">
                        {isAdmin ? tr(language, "Chưa có ảnh chân dung", "No portrait yet") : "Founder Portrait"}
                      </span>
                    </div>
                  )}

                  {isAdmin && onOpenAdminEdit && (
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onOpenAdminEdit();
                      }}
                      className="absolute top-2 right-2 rounded-lg border border-gold/60 bg-navy-deep/85 px-2 py-1 text-[10px] font-semibold text-cream backdrop-blur-xs transition hover:bg-navy"
                    >
                      {tr(language, "Sửa ảnh / tên", "Edit portrait / name")}
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-center py-1" aria-hidden="true">
                  <span className={styles.verticalTag}>Linux · Photo · Comm</span>
                </div>
              </div>

              {/* Nhãn tên căn chính giữa theo chiều ngang thẻ, tự điều chỉnh cỡ chữ khi tên dài */}
              <div
                data-card-nameplate="1"
                className={`${styles.cardNamePlate} mt-2.5 w-full rounded-xl bg-navy-deep/92 px-3 py-2 text-center backdrop-blur-xs`}
              >
                <p
                  data-card-display-name="1"
                  className={`${styles.cardDisplayName} font-display font-bold tracking-wide text-cream ${nameSizeClass}`}
                >
                  {displayName}
                </p>
                <p className="mt-0.5 truncate text-[10px] font-medium text-gold-light">
                  Founder &amp; Administrator
                </p>
              </div>

              {/* Khối thông tin tóm tắt rõ ràng */}
              <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-1 text-[11px] leading-snug">
                <dt className="font-semibold text-muted">Name</dt>
                <dd className="truncate font-semibold text-fg">{displayName}</dd>
                <dt className="font-semibold text-muted">Education</dt>
                <dd className="truncate text-fg/90">Can Tho University · CICT</dd>
                <dt className="font-semibold text-muted">Skills</dt>
                <dd className="truncate text-link font-medium">Linux / Photography / Communication</dd>
              </dl>
            </div>

            {/* Chân thẻ đồng bộ accent + QR trang trí */}
            <div className={`${styles.cardFooterBand} flex items-center justify-between gap-2 px-4 py-2.5`}>
              <div className="min-w-0">
                <p className="font-display text-xs font-bold uppercase tracking-[0.14em]">
                  Founder Pass
                </p>
                <p className="truncate text-[9.5px] opacity-80">
                  DECORATIVE ID · {siteName.toUpperCase()}
                </p>
              </div>
              <DecorativeQrMotif />
            </div>
          </div>
        </div>
      </div>

      {/* Gợi ý tương tác tinh tế dưới thẻ */}
      <p className="mt-1 inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3.5 py-1 text-xs text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />
        <span>{tr(language, "Kéo thả thẻ hoặc dây treo để tương tác", "Drag the card or lanyard to interact")}</span>
      </p>
    </div>
  );
}
