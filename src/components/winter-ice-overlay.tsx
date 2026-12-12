/**
 * Lightweight December Winter Ice & Ice Crystal Overlay.
 * Pure CSS GPU-accelerated `translate3d` + `rotate` (0 JS animation frames,
 * pointer-events: none, reduced-motion safe) so the dashboard & homepage stay fast.
 */
const CRYSTALS = [
  { left: "4%", size: 18, dur: "14s", delay: "-2s", drift: "18px", opacity: 0.45 },
  { left: "11%", size: 12, dur: "18s", delay: "-9s", drift: "-14px", opacity: 0.35 },
  { left: "19%", size: 22, dur: "16s", delay: "-5s", drift: "22px", opacity: 0.5 },
  { left: "28%", size: 14, dur: "20s", delay: "-11s", drift: "-18px", opacity: 0.35 },
  { left: "37%", size: 16, dur: "15s", delay: "-3s", drift: "14px", opacity: 0.4 },
  { left: "46%", size: 20, dur: "19s", delay: "-14s", drift: "-20px", opacity: 0.45 },
  { left: "55%", size: 13, dur: "17s", delay: "-7s", drift: "16px", opacity: 0.35 },
  { left: "64%", size: 24, dur: "15s", delay: "-1s", drift: "-22px", opacity: 0.5 },
  { left: "73%", size: 15, dur: "21s", delay: "-12s", drift: "15px", opacity: 0.38 },
  { left: "82%", size: 19, dur: "16s", delay: "-6s", drift: "-16px", opacity: 0.45 },
  { left: "90%", size: 14, dur: "18s", delay: "-10s", drift: "12px", opacity: 0.4 },
  { left: "96%", size: 21, dur: "14s", delay: "-4s", drift: "-18px", opacity: 0.48 },
];

const ICE_DOTS = [
  { left: "7%", size: 5, dur: "11s", delay: "-3s" },
  { left: "23%", size: 4, dur: "13s", delay: "-8s" },
  { left: "34%", size: 6, dur: "10s", delay: "-1s" },
  { left: "49%", size: 4, dur: "12s", delay: "-6s" },
  { left: "61%", size: 5, dur: "14s", delay: "-9s" },
  { left: "77%", size: 4, dur: "11s", delay: "-4s" },
  { left: "87%", size: 6, dur: "13s", delay: "-7s" },
  { left: "94%", size: 5, dur: "10s", delay: "-2s" },
];

export function WinterIceOverlay() {
  return (
    <div
      aria-hidden="true"
      className="winter-ice-layer pointer-events-none fixed inset-0 z-30 overflow-hidden select-none"
    >
      {/* Subtle top icy frost sheen */}
      <div
        className="absolute inset-x-0 top-0 h-24 opacity-40"
        style={{
          background:
            "linear-gradient(180deg, rgba(186, 230, 253, 0.25) 0%, rgba(224, 242, 254, 0.08) 55%, transparent 100%)",
        }}
      />

      {/* Animated hexagonal ice crystals */}
      {CRYSTALS.map((c, idx) => (
        <span
          key={`c-${idx}`}
          className="winter-crystal"
          style={
            {
              left: c.left,
              width: `${c.size}px`,
              height: `${c.size}px`,
              opacity: c.opacity,
              animationDuration: c.dur,
              animationDelay: c.delay,
              "--drift": c.drift,
            } as React.CSSProperties
          }
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full text-sky-400 dark:text-sky-200">
            <path
              d="M12 1v22M2.47 6.5l19.06 11M21.53 6.5L2.47 17.5M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M3.8 9.8L6.8 9 6 6M20.2 14.2L17.2 15l.8 3M20.2 9.8L17.2 9l.8-3M3.8 14.2L6.8 15l-.8 3"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      ))}

      {/* Soft ice-snow flakes */}
      {ICE_DOTS.map((d, idx) => (
        <span
          key={`d-${idx}`}
          className="winter-dot"
          style={
            {
              left: d.left,
              width: `${d.size}px`,
              height: `${d.size}px`,
              animationDuration: d.dur,
              animationDelay: d.delay,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
