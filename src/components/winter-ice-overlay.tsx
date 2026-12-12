/**
 * Lightweight GPU-only Winter Snowfall & Ice Crystal overlay for AdsPx.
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
  { left: "3%", size: 22, duration: "13s", delay: "-1s", opacity: 0.78, drift: "24px" },
  { left: "9%", size: 16, duration: "16s", delay: "-6s", opacity: 0.65, drift: "-18px" },
  { left: "15%", size: 26, duration: "18s", delay: "-11s", opacity: 0.85, drift: "20px" },
  { left: "22%", size: 15, duration: "14s", delay: "-3s", opacity: 0.68, drift: "-22px" },
  { left: "29%", size: 24, duration: "17s", delay: "-9s", opacity: 0.8, drift: "18px" },
  { left: "36%", size: 18, duration: "15s", delay: "-14s", opacity: 0.72, drift: "-16px" },
  { left: "43%", size: 28, duration: "19s", delay: "-4s", opacity: 0.88, drift: "26px" },
  { left: "50%", size: 16, duration: "13.5s", delay: "-8s", opacity: 0.66, drift: "-20px" },
  { left: "57%", size: 22, duration: "16.5s", delay: "-2s", opacity: 0.78, drift: "22px" },
  { left: "64%", size: 19, duration: "15.5s", delay: "-12s", opacity: 0.74, drift: "-24px" },
  { left: "71%", size: 25, duration: "18.5s", delay: "-5s", opacity: 0.84, drift: "18px" },
  { left: "78%", size: 15, duration: "14.5s", delay: "-10s", opacity: 0.68, drift: "-18px" },
  { left: "85%", size: 24, duration: "17.5s", delay: "-7s", opacity: 0.82, drift: "22px" },
  { left: "92%", size: 18, duration: "15s", delay: "-13s", opacity: 0.75, drift: "-20px" },
  { left: "97%", size: 20, duration: "16s", delay: "-3.5s", opacity: 0.76, drift: "-14px" },
];

const SNOW_DOTS: SnowDotConfig[] = [
  { left: "5%", size: 6, duration: "9s", delay: "-1s", opacity: 0.75 },
  { left: "11%", size: 4, duration: "11s", delay: "-5s", opacity: 0.65 },
  { left: "17%", size: 7, duration: "10s", delay: "-8s", opacity: 0.8 },
  { left: "24%", size: 5, duration: "12s", delay: "-2s", opacity: 0.7 },
  { left: "31%", size: 6, duration: "9.5s", delay: "-6s", opacity: 0.75 },
  { left: "38%", size: 4, duration: "11.5s", delay: "-9s", opacity: 0.62 },
  { left: "45%", size: 7, duration: "10.5s", delay: "-3s", opacity: 0.82 },
  { left: "52%", size: 5, duration: "12.5s", delay: "-7s", opacity: 0.68 },
  { left: "59%", size: 6, duration: "9.2s", delay: "-4s", opacity: 0.76 },
  { left: "66%", size: 4, duration: "11.2s", delay: "-10s", opacity: 0.65 },
  { left: "73%", size: 7, duration: "10.2s", delay: "-1.5s", opacity: 0.8 },
  { left: "80%", size: 5, duration: "12.2s", delay: "-5.5s", opacity: 0.7 },
  { left: "87%", size: 6, duration: "9.8s", delay: "-8.5s", opacity: 0.75 },
  { left: "94%", size: 5, duration: "11.8s", delay: "-2.5s", opacity: 0.72 },
  { left: "14%", size: 5, duration: "13s", delay: "-11s", opacity: 0.68 },
  { left: "48%", size: 6, duration: "10.8s", delay: "-6.5s", opacity: 0.74 },
  { left: "69%", size: 4, duration: "12.8s", delay: "-4.5s", opacity: 0.64 },
  { left: "89%", size: 6, duration: "10.4s", delay: "-9.5s", opacity: 0.78 },
];

export function WinterIceOverlay() {
  return (
    <div
      className="winter-ice-layer pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Subtle frosted ice top shimmer */}
      <div
        className="absolute inset-x-0 top-0 h-5"
        style={{
          background:
            "linear-gradient(180deg, rgba(14, 165, 233, 0.14) 0%, rgba(186, 230, 253, 0.06) 60%, transparent 100%)",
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
            style={{ filter: "drop-shadow(0 1px 3px rgba(2, 132, 199, 0.4))" }}
          >
            {/* Outer ice crystal branches */}
            <path
              d="M12 1.5v21M1.5 12h21M4.5 4.5l15 15M19.5 4.5l-15 15M12 4.5l2.2 2.2M12 4.5l-2.2 2.2M12 19.5l2.2-2.2M12 19.5l-2.2-2.2M4.5 12l2.2 2.2M4.5 12l2.2-2.2M19.5 12l-2.2 2.2M19.5 12l-2.2-2.2"
              stroke="#0284c7"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            {/* Inner bright frost highlight */}
            <path
              d="M12 3v18M3 12h18M5.8 5.8l12.4 12.4M18.2 5.8L5.8 18.2"
              stroke="#7dd3fc"
              strokeWidth="0.9"
              strokeLinecap="round"
            />
            <polygon
              points="12,8.5 15,10.25 15,13.75 12,15.5 9,13.75 9,10.25"
              fill="#e0f2fe"
              fillOpacity="0.85"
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
