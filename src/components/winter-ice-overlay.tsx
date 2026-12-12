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
 * Shared panoramic snow-covered crystal mountain SVG (non-repeating 1440px alpine horizon).
 */
function PanoramicIceMountains({ idSuffix }: { idSuffix: string }) {
  return (
    <svg viewBox="0 0 1440 48" preserveAspectRatio="none" className="w-full h-full block">
      <defs>
        <linearGradient id={`iceFaceLight-${idSuffix}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.95" />
          <stop offset="60%" stopColor="#7dd3fc" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.6" />
        </linearGradient>
        <linearGradient id={`iceFaceShadow-${idSuffix}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#0284c7" stopOpacity="0.72" />
        </linearGradient>
        <linearGradient id={`snowCap-${idSuffix}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#e0f2fe" stopOpacity="0.92" />
        </linearGradient>
      </defs>

      {/* Distant misty glacial peaks */}
      <path
        d="M0 48 L0 30 Q75 18 140 28 L235 10 L330 29 Q410 15 485 26 L590 8 L695 30 Q785 16 865 27 L985 9 L1095 28 Q1190 14 1275 26 L1365 13 L1440 27 L1440 48 Z"
        fill="#bae6fd"
        fillOpacity="0.45"
      />

      {/* Main Faceted Alpine Peaks (Asymmetric, organic heights) */}
      {/* Peak 1 */}
      <polygon points="0,48 95,12 195,48" fill={`url(#iceFaceLight-${idSuffix})`} />
      <polygon points="95,12 195,48 118,48" fill={`url(#iceFaceShadow-${idSuffix})`} />
      <path d="M55,27 L95,12 L135,26 Q116,22 104,31 Q92,22 77,29 Q66,24 55,27 Z" fill={`url(#snowCap-${idSuffix})`} />

      {/* Peak 2 */}
      <polygon points="150,48 285,6 420,48" fill={`url(#iceFaceLight-${idSuffix})`} />
      <polygon points="285,6 420,48 308,48" fill={`url(#iceFaceShadow-${idSuffix})`} />
      <path d="M225,25 L285,6 L345,25 Q320,19 302,30 Q285,18 265,28 Q245,20 225,25 Z" fill={`url(#snowCap-${idSuffix})`} />

      {/* Peak 3 */}
      <polygon points="365,48 495,15 620,48" fill={`url(#iceFaceLight-${idSuffix})`} />
      <polygon points="495,15 620,48 515,48" fill={`url(#iceFaceShadow-${idSuffix})`} />
      <path d="M442,29 L495,15 L548,29 Q526,24 510,33 Q495,22 476,31 Q458,24 442,29 Z" fill={`url(#snowCap-${idSuffix})`} />

      {/* Peak 4 (Center Grand Peak) */}
      <polygon points="560,48 725,4 890,48" fill={`url(#iceFaceLight-${idSuffix})`} />
      <polygon points="725,4 890,48 748,48" fill={`url(#iceFaceShadow-${idSuffix})`} />
      <path d="M645,26 L725,4 L805,26 Q774,19 752,32 Q725,17 698,30 Q672,20 645,26 Z" fill={`url(#snowCap-${idSuffix})`} />

      {/* Peak 5 */}
      <polygon points="825,48 970,13 1110,48" fill={`url(#iceFaceLight-${idSuffix})`} />
      <polygon points="970,13 1110,48 992,48" fill={`url(#iceFaceShadow-${idSuffix})`} />
      <path d="M905,29 L970,13 L1032,29 Q1006,23 986,33 Q970,21 948,31 Q926,23 905,29 Z" fill={`url(#snowCap-${idSuffix})`} />

      {/* Peak 6 */}
      <polygon points="1045,48 1190,7 1335,48" fill={`url(#iceFaceLight-${idSuffix})`} />
      <polygon points="1190,7 1335,48 1214,48" fill={`url(#iceFaceShadow-${idSuffix})`} />
      <path d="M1122,26 L1190,7 L1256,26 Q1230,20 1210,31 Q1190,19 1166,29 Q1144,21 1122,26 Z" fill={`url(#snowCap-${idSuffix})`} />

      {/* Peak 7 */}
      <polygon points="1275,48 1375,16 1440,38 1440,48" fill={`url(#iceFaceLight-${idSuffix})`} />
      <polygon points="1375,16 1440,38 1440,48 1390,48" fill={`url(#iceFaceShadow-${idSuffix})`} />
      <path d="M1325,32 L1375,16 L1422,32 Q1402,27 1388,35 Q1375,26 1356,34 Q1340,28 1325,32 Z" fill={`url(#snowCap-${idSuffix})`} />

      {/* Soft foreground snowdrift base */}
      <path
        d="M0 48 L0 41 Q180 35 360 42 T720 40 T1080 42 T1440 39 L1440 48 Z"
        fill="#ffffff"
        fillOpacity="0.88"
      />
    </svg>
  );
}

/**
 * Panoramic Snow-Capped Crystal Mountain Horizon along the bottom edge of the top menu/header.
 */
export function IceIcicleBar({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 bottom-0 h-[24px] z-0 overflow-hidden select-none opacity-75 ${className}`}
      aria-hidden="true"
    >
      <PanoramicIceMountains idSuffix="top" />
    </div>
  );
}

/**
 * Panoramic Snow-Capped Crystal Mountain Range rising along the top edge of the footer.
 */
export function FooterIceCap({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 -top-[38px] h-[39px] z-20 overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      <PanoramicIceMountains idSuffix="footer" />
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
