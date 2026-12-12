/**
 * Lightweight GPU-only Winter Snowfall, Ice Crystal, and Menu/Footer Ice Trim for AdsPx.
 * Pure CSS transform animations (translate3d + rotate), zero JS animation loops,
 * zero backdrop-filter — keeps page rendering fast and smooth.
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
  { left: "2%", size: 22, duration: "12.5s", delay: "-1s", opacity: 0.82, drift: "22px" },
  { left: "6%", size: 15, duration: "15.5s", delay: "-7s", opacity: 0.68, drift: "-18px" },
  { left: "10%", size: 27, duration: "17.5s", delay: "-4s", opacity: 0.88, drift: "20px" },
  { left: "14%", size: 16, duration: "14s", delay: "-10s", opacity: 0.72, drift: "-20px" },
  { left: "19%", size: 24, duration: "16.5s", delay: "-2s", opacity: 0.84, drift: "24px" },
  { left: "23%", size: 14, duration: "13.5s", delay: "-8s", opacity: 0.66, drift: "-16px" },
  { left: "28%", size: 28, duration: "18.5s", delay: "-5s", opacity: 0.9, drift: "18px" },
  { left: "32%", size: 17, duration: "14.5s", delay: "-12s", opacity: 0.74, drift: "-22px" },
  { left: "37%", size: 23, duration: "16s", delay: "-3s", opacity: 0.82, drift: "20px" },
  { left: "41%", size: 15, duration: "13s", delay: "-9s", opacity: 0.7, drift: "-18px" },
  { left: "46%", size: 29, duration: "19s", delay: "-6s", opacity: 0.92, drift: "26px" },
  { left: "51%", size: 16, duration: "14.2s", delay: "-11s", opacity: 0.72, drift: "-20px" },
  { left: "55%", size: 24, duration: "17s", delay: "-1.5s", opacity: 0.85, drift: "22px" },
  { left: "60%", size: 18, duration: "15s", delay: "-8.5s", opacity: 0.76, drift: "-24px" },
  { left: "64%", size: 26, duration: "18s", delay: "-4.5s", opacity: 0.88, drift: "18px" },
  { left: "69%", size: 14, duration: "13.2s", delay: "-13s", opacity: 0.68, drift: "-16px" },
  { left: "73%", size: 25, duration: "16.8s", delay: "-2.5s", opacity: 0.84, drift: "22px" },
  { left: "78%", size: 17, duration: "15.2s", delay: "-9.5s", opacity: 0.74, drift: "-20px" },
  { left: "82%", size: 28, duration: "18.2s", delay: "-5.5s", opacity: 0.88, drift: "20px" },
  { left: "87%", size: 15, duration: "14.4s", delay: "-12.5s", opacity: 0.7, drift: "-18px" },
  { left: "91%", size: 23, duration: "16.2s", delay: "-3.5s", opacity: 0.82, drift: "18px" },
  { left: "95%", size: 19, duration: "15.8s", delay: "-7.5s", opacity: 0.78, drift: "-14px" },
  { left: "98%", size: 16, duration: "13.8s", delay: "-10.5s", opacity: 0.72, drift: "-16px" },
];

const SNOW_DOTS: SnowDotConfig[] = [
  { left: "3%", size: 6, duration: "8.8s", delay: "-1s", opacity: 0.78 },
  { left: "8%", size: 4, duration: "10.8s", delay: "-5s", opacity: 0.68 },
  { left: "12%", size: 7, duration: "9.8s", delay: "-8s", opacity: 0.82 },
  { left: "17%", size: 5, duration: "11.8s", delay: "-2s", opacity: 0.72 },
  { left: "21%", size: 6, duration: "9.2s", delay: "-6s", opacity: 0.78 },
  { left: "26%", size: 4, duration: "11.2s", delay: "-9s", opacity: 0.65 },
  { left: "30%", size: 7, duration: "10.2s", delay: "-3s", opacity: 0.84 },
  { left: "35%", size: 5, duration: "12.2s", delay: "-7s", opacity: 0.7 },
  { left: "39%", size: 6, duration: "9s", delay: "-4s", opacity: 0.78 },
  { left: "44%", size: 4, duration: "11s", delay: "-10s", opacity: 0.66 },
  { left: "48%", size: 7, duration: "10s", delay: "-1.5s", opacity: 0.82 },
  { left: "53%", size: 5, duration: "12s", delay: "-5.5s", opacity: 0.72 },
  { left: "57%", size: 6, duration: "9.6s", delay: "-8.5s", opacity: 0.78 },
  { left: "62%", size: 5, duration: "11.6s", delay: "-2.5s", opacity: 0.74 },
  { left: "67%", size: 6, duration: "10.6s", delay: "-6.5s", opacity: 0.76 },
  { left: "71%", size: 4, duration: "12.6s", delay: "-4.5s", opacity: 0.66 },
  { left: "76%", size: 7, duration: "9.9s", delay: "-9.5s", opacity: 0.8 },
  { left: "80%", size: 5, duration: "11.4s", delay: "-3.5s", opacity: 0.72 },
  { left: "85%", size: 6, duration: "10.4s", delay: "-7.5s", opacity: 0.78 },
  { left: "89%", size: 4, duration: "12.4s", delay: "-11s", opacity: 0.65 },
  { left: "93%", size: 7, duration: "9.4s", delay: "-2.2s", opacity: 0.82 },
  { left: "97%", size: 5, duration: "11.1s", delay: "-6.2s", opacity: 0.74 },
];

/**
 * Repeating SVG icicle & frost trim hanging beneath top menus/headers.
 */
export function IceIcicleBar({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 -bottom-[13px] h-[14px] overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      <svg className="w-full h-full" preserveAspectRatio="none">
        <defs>
          <pattern id="adspx-icicles" width="96" height="14" patternUnits="userSpaceOnUse">
            <path
              d="M0 0 H96 V2.5 Q88 3 84 11 Q80 3 72 2.5 Q66 3 62 8.5 Q58 3 50 2.5 Q44 3 39 13 Q34 3 26 2.5 Q20 3 15 9 Q10 3 0 2.5 Z"
              fill="url(#adspx-ice-fill)"
            />
          </pattern>
          <linearGradient id="adspx-ice-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#7dd3fc" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <rect width="100%" height="14" fill="url(#adspx-icicles)" />
      </svg>
    </div>
  );
}

/**
 * Frosted snow-cap & icicles along the top edge of the footer.
 */
export function FooterIceCap({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 top-0 h-[16px] overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      <svg className="w-full h-full" preserveAspectRatio="none">
        <defs>
          <pattern id="adspx-footer-ice" width="120" height="16" patternUnits="userSpaceOnUse">
            <path
              d="M0 0 H120 V3 C112 3 108 13 102 13 C96 13 92 4 82 4 C74 4 70 11 64 11 C58 11 54 3 44 3 C36 3 31 14 25 14 C19 14 15 4 6 4 C2 4 0 3 0 3 Z"
              fill="url(#adspx-footer-ice-grad)"
            />
          </pattern>
          <linearGradient id="adspx-footer-ice-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.9" />
            <stop offset="60%" stopColor="#7dd3fc" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <rect width="100%" height="16" fill="url(#adspx-footer-ice)" />
      </svg>
    </div>
  );
}

export function WinterIceOverlay() {
  return (
    <div
      className="winter-ice-layer pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Subtle frosted ice top shimmer */}
      <div
        className="absolute inset-x-0 top-0 h-6"
        style={{
          background:
            "linear-gradient(180deg, rgba(14, 165, 233, 0.16) 0%, rgba(186, 230, 253, 0.07) 60%, transparent 100%)",
        }}
      />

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
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="w-full h-full"
            style={{ filter: "drop-shadow(0 1px 3px rgba(2, 132, 199, 0.42))" }}
          >
            <path
              d="M12 1.5v21M1.5 12h21M4.5 4.5l15 15M19.5 4.5l-15 15M12 4.5l2.2 2.2M12 4.5l-2.2 2.2M12 19.5l2.2-2.2M12 19.5l-2.2-2.2M4.5 12l2.2 2.2M4.5 12l2.2-2.2M19.5 12l-2.2 2.2M19.5 12l-2.2-2.2"
              stroke="#0284c7"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            <path
              d="M12 3v18M3 12h18M5.8 5.8l12.4 12.4M18.2 5.8L5.8 18.2"
              stroke="#7dd3fc"
              strokeWidth="0.9"
              strokeLinecap="round"
            />
            <polygon
              points="12,8.5 15,10.25 15,13.75 12,15.5 9,13.75 9,10.25"
              fill="#e0f2fe"
              fillOpacity="0.88"
              stroke="#0ea5e9"
              strokeWidth="0.9"
            />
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
