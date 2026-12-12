/**
 * Lightweight GPU-only Winter Snowfall, Faceted Ice Crystal, and Ice Mountain Trim for AdsPx.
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
  { left: "2%", size: 24, duration: "12.5s", delay: "-1s", opacity: 0.86, drift: "22px" },
  { left: "6%", size: 17, duration: "15.5s", delay: "-7s", opacity: 0.72, drift: "-18px" },
  { left: "10%", size: 29, duration: "17.5s", delay: "-4s", opacity: 0.9, drift: "20px" },
  { left: "14%", size: 18, duration: "14s", delay: "-10s", opacity: 0.75, drift: "-20px" },
  { left: "19%", size: 26, duration: "16.5s", delay: "-2s", opacity: 0.88, drift: "24px" },
  { left: "23%", size: 16, duration: "13.5s", delay: "-8s", opacity: 0.7, drift: "-16px" },
  { left: "28%", size: 30, duration: "18.5s", delay: "-5s", opacity: 0.92, drift: "18px" },
  { left: "32%", size: 19, duration: "14.5s", delay: "-12s", opacity: 0.78, drift: "-22px" },
  { left: "37%", size: 25, duration: "16s", delay: "-3s", opacity: 0.85, drift: "20px" },
  { left: "41%", size: 17, duration: "13s", delay: "-9s", opacity: 0.74, drift: "-18px" },
  { left: "46%", size: 31, duration: "19s", delay: "-6s", opacity: 0.94, drift: "26px" },
  { left: "51%", size: 18, duration: "14.2s", delay: "-11s", opacity: 0.75, drift: "-20px" },
  { left: "55%", size: 26, duration: "17s", delay: "-1.5s", opacity: 0.88, drift: "22px" },
  { left: "60%", size: 20, duration: "15s", delay: "-8.5s", opacity: 0.8, drift: "-24px" },
  { left: "64%", size: 28, duration: "18s", delay: "-4.5s", opacity: 0.9, drift: "18px" },
  { left: "69%", size: 16, duration: "13.2s", delay: "-13s", opacity: 0.72, drift: "-16px" },
  { left: "73%", size: 27, duration: "16.8s", delay: "-2.5s", opacity: 0.86, drift: "22px" },
  { left: "78%", size: 19, duration: "15.2s", delay: "-9.5s", opacity: 0.78, drift: "-20px" },
  { left: "82%", size: 30, duration: "18.2s", delay: "-5.5s", opacity: 0.9, drift: "20px" },
  { left: "87%", size: 17, duration: "14.4s", delay: "-12.5s", opacity: 0.74, drift: "-18px" },
  { left: "91%", size: 25, duration: "16.2s", delay: "-3.5s", opacity: 0.85, drift: "18px" },
  { left: "95%", size: 21, duration: "15.8s", delay: "-7.5s", opacity: 0.82, drift: "-14px" },
  { left: "98%", size: 18, duration: "13.8s", delay: "-10.5s", opacity: 0.76, drift: "-16px" },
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
 * Glacial Ice Mountain Peaks hanging beneath top menus/headers.
 * Multi-layered faceted icy peaks so crystals appear to fall right off the ice ridge.
 */
export function IceIcicleBar({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 -bottom-[22px] h-[23px] z-30 overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      <svg className="w-full h-full" preserveAspectRatio="none">
        <defs>
          <pattern id="adspx-ice-mountains-top" width="180" height="23" patternUnits="userSpaceOnUse">
            {/* Back glacial ridge */}
            <polygon
              points="0,0 180,0 180,5 162,15 144,4 126,18 106,5 86,21 66,6 44,17 24,4 8,14 0,5"
              fill="#7dd3fc"
              fillOpacity="0.55"
            />
            {/* Front faceted ice peaks */}
            <polygon
              points="0,0 32,0 16,18"
              fill="url(#adspx-ice-peak-grad)"
              stroke="#0284c7"
              strokeOpacity="0.35"
              strokeWidth="0.6"
            />
            <polygon points="16,18 32,0 16,0" fill="#bae6fd" fillOpacity="0.8" />
            <polygon
              points="26,0 74,0 50,22"
              fill="url(#adspx-ice-peak-grad)"
              stroke="#0284c7"
              strokeOpacity="0.4"
              strokeWidth="0.6"
            />
            <polygon points="50,22 74,0 50,0" fill="#e0f2fe" fillOpacity="0.88" />
            <polygon
              points="68,0 112,0 90,16"
              fill="url(#adspx-ice-peak-grad)"
              stroke="#0284c7"
              strokeOpacity="0.35"
              strokeWidth="0.6"
            />
            <polygon points="90,16 112,0 90,0" fill="#bae6fd" fillOpacity="0.8" />
            <polygon
              points="106,0 156,0 132,22"
              fill="url(#adspx-ice-peak-grad)"
              stroke="#0284c7"
              strokeOpacity="0.4"
              strokeWidth="0.6"
            />
            <polygon points="132,22 156,0 132,0" fill="#e0f2fe" fillOpacity="0.9" />
            <polygon
              points="150,0 180,0 166,15"
              fill="url(#adspx-ice-peak-grad)"
              stroke="#0284c7"
              strokeOpacity="0.35"
              strokeWidth="0.6"
            />
          </pattern>
          <linearGradient id="adspx-ice-peak-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
            <stop offset="55%" stopColor="#7dd3fc" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0.72" />
          </linearGradient>
        </defs>
        <rect width="100%" height="23" fill="url(#adspx-ice-mountains-top)" />
      </svg>
    </div>
  );
}

/**
 * Faceted Snowy Ice Mountain Range rising along the top edge of the footer.
 */
export function FooterIceCap({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 -top-[34px] h-[35px] z-20 overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      <svg className="w-full h-full" preserveAspectRatio="none">
        <defs>
          <pattern id="adspx-footer-mountains" width="240" height="35" patternUnits="userSpaceOnUse">
            {/* Distant icy ridge */}
            <polygon
              points="0,35 28,12 56,28 92,6 128,27 166,9 202,26 240,14 240,35"
              fill="#7dd3fc"
              fillOpacity="0.45"
            />
            {/* Main mountain 1 */}
            <polygon points="0,35 42,6 84,35" fill="#38bdf8" fillOpacity="0.72" />
            <polygon points="42,6 84,35 42,35" fill="#0284c7" fillOpacity="0.55" />
            <polygon points="27,17 42,6 57,17 48,14 42,19 36,14" fill="#ffffff" fillOpacity="0.95" />
            {/* Main mountain 2 */}
            <polygon points="66,35 118,3 170,35" fill="#7dd3fc" fillOpacity="0.82" />
            <polygon points="118,3 170,35 118,35" fill="#0ea5e9" fillOpacity="0.65" />
            <polygon points="99,15 118,3 137,15 126,12 118,18 110,12" fill="#ffffff" fillOpacity="0.98" />
            {/* Main mountain 3 */}
            <polygon points="150,35 198,8 240,35" fill="#38bdf8" fillOpacity="0.75" />
            <polygon points="198,8 240,35 198,35" fill="#0284c7" fillOpacity="0.58" />
            <polygon points="182,17 198,8 214,17 205,14 198,19 191,14" fill="#ffffff" fillOpacity="0.95" />
          </pattern>
        </defs>
        <rect width="100%" height="35" fill="url(#adspx-footer-mountains)" />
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
      {/* Shared high-detail 6-fold crystalline snowflake symbol (single DOM def, 23 GPU uses) */}
      <svg className="absolute w-0 h-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <defs>
          <linearGradient id="adspx-crystal-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="50%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
          <g id="adspx-crystal-arm">
            {/* Main crystalline spine */}
            <polygon
              points="24,1.5 25.4,6 24.8,24 23.2,24 22.6,6"
              fill="url(#adspx-crystal-grad)"
              stroke="#0369a1"
              strokeWidth="0.45"
            />
            {/* Tip diamond facet */}
            <polygon
              points="24,1.5 26.8,6.5 24,9.5 21.2,6.5"
              fill="#bae6fd"
              fillOpacity="0.9"
              stroke="#0284c7"
              strokeWidth="0.45"
            />
            {/* Upper fern branches */}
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
            {/* Mid crystalline plate branches */}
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
            {/* Inner highlight ridge */}
            <line x1="24" y1="3" x2="24" y2="23" stroke="#ffffff" strokeWidth="0.65" strokeOpacity="0.85" />
          </g>
          <symbol id="adspx-ice-crystal" viewBox="0 0 48 48">
            <use href="#adspx-crystal-arm" transform="rotate(0 24 24)" />
            <use href="#adspx-crystal-arm" transform="rotate(60 24 24)" />
            <use href="#adspx-crystal-arm" transform="rotate(120 24 24)" />
            <use href="#adspx-crystal-arm" transform="rotate(180 24 24)" />
            <use href="#adspx-crystal-arm" transform="rotate(240 24 24)" />
            <use href="#adspx-crystal-arm" transform="rotate(300 24 24)" />
            {/* Center faceted ice star */}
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
            viewBox="0 0 48 48"
            className="w-full h-full"
            style={{ filter: "drop-shadow(0 1px 2px rgba(2, 132, 199, 0.4))" }}
          >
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
