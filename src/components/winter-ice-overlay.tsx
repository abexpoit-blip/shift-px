/**
 * Lightweight GPU-only Winter Snowfall, Faceted Ice Crystal, and Panoramic Ice Mountain Trim for AdsPx.
 * Optimized for 60fps performance:
 *  - Pure CSS translate3d + rotate animations (zero JS loops)
 *  - Zero per-particle drop-shadow / box-shadow filters (avoids per-frame rasterization)
 *  - CSS `contain: strict` isolates overlay compositing from page layout/paint
 *  - Single <symbol> definition reused by all crystals
 * Never mounted on shortener redirect/article pages.
 */

interface CrystalConfig {
  left: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
  drift: string;
}

interface SnowDotConfig {
  left: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
}

const CRYSTALS: CrystalConfig[] = [
  { left: "4%", size: 22, duration: "13s", delay: "-1s", opacity: 0.85, drift: "20px" },
  { left: "11%", size: 16, duration: "16s", delay: "-6s", opacity: 0.72, drift: "-18px" },
  { left: "18%", size: 26, duration: "18s", delay: "-11s", opacity: 0.88, drift: "22px" },
  { left: "26%", size: 17, duration: "14.5s", delay: "-3s", opacity: 0.75, drift: "-16px" },
  { left: "34%", size: 24, duration: "17s", delay: "-9s", opacity: 0.84, drift: "20px" },
  { left: "42%", size: 18, duration: "15s", delay: "-13s", opacity: 0.76, drift: "-20px" },
  { left: "50%", size: 28, duration: "19s", delay: "-4s", opacity: 0.9, drift: "24px" },
  { left: "58%", size: 17, duration: "14s", delay: "-8s", opacity: 0.74, drift: "-18px" },
  { left: "66%", size: 24, duration: "16.5s", delay: "-2s", opacity: 0.86, drift: "20px" },
  { left: "74%", size: 19, duration: "15.5s", delay: "-10s", opacity: 0.78, drift: "-22px" },
  { left: "82%", size: 26, duration: "18.5s", delay: "-5s", opacity: 0.88, drift: "18px" },
  { left: "90%", size: 17, duration: "14.8s", delay: "-12s", opacity: 0.75, drift: "-18px" },
  { left: "96%", size: 21, duration: "16.2s", delay: "-7s", opacity: 0.82, drift: "-14px" },
];

const SNOW_DOTS: SnowDotConfig[] = [
  { left: "6%", size: 5, duration: "9.5s", delay: "-1s", opacity: 0.75 },
  { left: "14%", size: 4, duration: "11.5s", delay: "-5s", opacity: 0.65 },
  { left: "22%", size: 6, duration: "10.2s", delay: "-8s", opacity: 0.8 },
  { left: "30%", size: 5, duration: "12.2s", delay: "-2s", opacity: 0.7 },
  { left: "38%", size: 4, duration: "10.8s", delay: "-6s", opacity: 0.68 },
  { left: "46%", size: 6, duration: "9.8s", delay: "-9s", opacity: 0.82 },
  { left: "54%", size: 5, duration: "11.8s", delay: "-3s", opacity: 0.72 },
  { left: "62%", size: 4, duration: "10.5s", delay: "-7s", opacity: 0.66 },
  { left: "70%", size: 6, duration: "12.5s", delay: "-4s", opacity: 0.78 },
  { left: "78%", size: 5, duration: "9.6s", delay: "-10s", opacity: 0.74 },
  { left: "86%", size: 6, duration: "11.2s", delay: "-1.5s", opacity: 0.8 },
  { left: "94%", size: 4, duration: "12s", delay: "-6.5s", opacity: 0.68 },
];

/**
 * Sleek, modern Frosted Ice Horizon for top menus/headers (no cartoony SVG mountains).
 * Pure CSS gradients — zero layout/paint overhead, clean SaaS look.
 */
export function IceIcicleBar({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-0 z-0 overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      {/* Subtle cool frost wash across header */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(224, 242, 254, 0.42) 0%, rgba(186, 230, 253, 0.1) 55%, rgba(56, 189, 248, 0.06) 100%)",
        }}
      />
      {/* Crisp crystalline ice shimmer line along bottom border */}
      <div
        className="absolute inset-x-0 bottom-0 h-[2px]"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, rgba(56, 189, 248, 0.45) 18%, rgba(14, 165, 233, 0.75) 50%, rgba(56, 189, 248, 0.45) 82%, transparent 100%)",
        }}
      />
    </div>
  );
}

/**
 * Sleek Frosted Ice top edge & glacial glow for the footer.
 */
export function FooterIceCap({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 top-0 h-8 z-0 overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      <div
        className="absolute inset-x-0 top-0 h-[2px]"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, rgba(56, 189, 248, 0.4) 20%, rgba(125, 211, 252, 0.8) 50%, rgba(56, 189, 248, 0.4) 80%, transparent 100%)",
        }}
      />
      <div
        className="absolute inset-x-0 top-0 h-8"
        style={{
          background:
            "linear-gradient(180deg, rgba(186, 230, 253, 0.22) 0%, transparent 100%)",
        }}
      />
    </div>
  );
}

export function WinterIceOverlay() {
  return (
    <div
      className="winter-ice-layer pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Shared high-detail 6-fold crystalline snowflake symbol (single DOM def, 13 GPU uses) */}
      <svg className="absolute w-0 h-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <defs>
          <linearGradient id="adspx-crystal-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="50%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
          <g id="adspx-crystal-arm">
            <polygon
              points="24,1.5 25.4,6 24.8,24 23.2,24 22.6,6"
              fill="url(#adspx-crystal-grad)"
              stroke="#0369a1"
              strokeWidth="0.45"
            />
            <polygon
              points="24,1.5 26.8,6.5 24,9.5 21.2,6.5"
              fill="#bae6fd"
              fillOpacity="0.9"
              stroke="#0284c7"
              strokeWidth="0.45"
            />
            <polygon
              points="24,10.5 29.5,6.8 28.6,9.5 24,12.5"
              fill="#7dd3fc"
              stroke="#0284c7"
              strokeWidth="0.4"
            />
            <polygon
              points="24,10.5 18.5,6.8 19.4,9.5 24,12.5"
              fill="#e0f2fe"
              stroke="#0284c7"
              strokeWidth="0.4"
            />
            <polygon
              points="24,14.5 31.5,10.5 30.2,13.8 26.5,16 24,17"
              fill="#bae6fd"
              fillOpacity="0.88"
              stroke="#0284c7"
              strokeWidth="0.45"
            />
            <polygon
              points="24,14.5 16.5,10.5 17.8,13.8 21.5,16 24,17"
              fill="#7dd3fc"
              fillOpacity="0.88"
              stroke="#0284c7"
              strokeWidth="0.45"
            />
            <line x1="24" y1="3" x2="24" y2="23" stroke="#ffffff" strokeWidth="0.65" strokeOpacity="0.85" />
          </g>
          <symbol id="adspx-ice-crystal" viewBox="0 0 48 48">
            <use href="#adspx-crystal-arm" transform="rotate(0 24 24)" />
            <use href="#adspx-crystal-arm" transform="rotate(60 24 24)" />
            <use href="#adspx-crystal-arm" transform="rotate(120 24 24)" />
            <use href="#adspx-crystal-arm" transform="rotate(180 24 24)" />
            <use href="#adspx-crystal-arm" transform="rotate(240 24 24)" />
            <use href="#adspx-crystal-arm" transform="rotate(300 24 24)" />
            <polygon
              points="24,19 28.3,21.5 28.3,26.5 24,29 19.7,26.5 19.7,21.5"
              fill="#e0f2fe"
              fillOpacity="0.92"
              stroke="#0284c7"
              strokeWidth="0.7"
            />
            <polygon
              points="24,21 26.6,22.5 26.6,25.5 24,27 21.4,25.5 21.4,22.5"
              fill="#38bdf8"
              fillOpacity="0.75"
            />
          </symbol>
        </defs>
      </svg>

      {CRYSTALS.map((c, idx) => (
        <span
          key={`c-${idx}`}
          className="winter-crystal"
          style={
            {
              left: c.left,
              width: `${c.size}px`,
              height: `${c.size}px`,
              animationDuration: c.duration,
              animationDelay: c.delay,
              opacity: c.opacity,
              "--ice-drift": c.drift,
            } as React.CSSProperties
          }
        >
          <svg viewBox="0 0 48 48" className="w-full h-full">
            <use href="#adspx-ice-crystal" />
          </svg>
        </span>
      ))}

      {SNOW_DOTS.map((d, idx) => (
        <span
          key={`d-${idx}`}
          className="winter-dot"
          style={{
            left: d.left,
            width: `${d.size}px`,
            height: `${d.size}px`,
            animationDuration: d.duration,
            animationDelay: d.delay,
            opacity: d.opacity,
          }}
        />
      ))}
    </div>
  );
}
