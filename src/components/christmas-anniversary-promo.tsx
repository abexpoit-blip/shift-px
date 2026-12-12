import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import {
  Check,
  Copy,
  Gift,
  Sparkles,
  Cake,
  Crown,
  X,
  ArrowRight,
  Snowflake,
  PartyPopper,
} from "lucide-react";
import { toast } from "sonner";

const XMAS_2026_TARGET = new Date("2026-12-25T23:59:59Z").getTime();
const POPUP_SESSION_KEY = "adspx_xmas_2026_popup_seen";

function useChristmasCountdown() {
  const [left, setLeft] = useState(() => Math.max(0, XMAS_2026_TARGET - Date.now()));
  useEffect(() => {
    const id = window.setInterval(() => {
      setLeft(Math.max(0, XMAS_2026_TARGET - Date.now()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  const totalSec = Math.floor(left / 1000);
  return {
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    mins: Math.floor((totalSec % 3600) / 60),
    secs: totalSec % 60,
  };
}

export function openChristmasAnniversaryPopup() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("adspx:open-xmas-popup"));
  }
}

function FestiveArtworkSvg() {
  return (
    <svg
      viewBox="0 0 120 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-24 h-20 sm:w-28 sm:h-24 shrink-0 drop-shadow-[0_8px_20px_rgba(250,204,21,0.35)]"
      aria-hidden="true"
    >
      {/* Glowing backdrop aura */}
      <circle cx="60" cy="52" r="42" fill="url(#xmasAura)" opacity="0.55" />
      {/* Christmas Tree */}
      <path d="M60 12L42 36H52L36 58H48L32 78H88L72 58H84L68 36H78L60 12Z" fill="url(#treeGrad)" />
      <rect x="55" y="78" width="10" height="10" rx="2" fill="#92400E" />
      {/* Tree Star */}
      <path
        d="M60 5L62.4 10.2L68 10.9L63.8 14.7L64.9 20.3L60 17.5L55.1 20.3L56.2 14.7L52 10.9L57.6 10.2L60 5Z"
        fill="#FACC15"
      />
      {/* Ornaments */}
      <circle cx="53" cy="34" r="2.8" fill="#EF4444" />
      <circle cx="66" cy="42" r="2.8" fill="#FACC15" />
      <circle cx="48" cy="54" r="3" fill="#38BDF8" />
      <circle cx="70" cy="60" r="3" fill="#F43F5E" />
      <circle cx="59" cy="68" r="2.8" fill="#FDE047" />
      {/* Gift Box Left */}
      <rect x="16" y="68" width="22" height="20" rx="3" fill="#EF4444" />
      <rect x="25" y="68" width="4" height="20" fill="#FACC15" />
      <rect x="16" y="76" width="22" height="4" fill="#FACC15" />
      {/* 2-Year Birthday Cake Right */}
      <rect x="82" y="70" width="24" height="18" rx="4" fill="#FDE68A" />
      <path d="M82 74C85 77 88 77 90 74C93 77 95 77 98 74C101 77 104 77 106 74V70H82V74Z" fill="#EC4899" />
      <rect x="92.5" y="61" width="3" height="9" rx="1" fill="#38BDF8" />
      <circle cx="94" cy="59" r="2.2" fill="#FACC15" />
      <defs>
        <radialGradient id="xmasAura" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(60 52) rotate(90) scale(42)">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#38BDF8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="treeGrad" x1="60" y1="12" x2="60" y2="78" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function ChristmasAnniversaryBanner({ mode = "app" }: { mode?: "app" | "home" }) {
  const [copied, setCopied] = useState(false);

  const copyCode = () => {
    navigator.clipboard?.writeText("SANTA2026");
    setCopied(true);
    toast.success("Coupon SANTA2026 copied! Valid on 6-Month & Yearly plans.");
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-400/35 bg-gradient-to-r from-[#0f172a] via-[#311042] to-[#064e3b] p-4 sm:p-5 text-white shadow-[0_14px_38px_-14px_rgba(239,68,68,0.45)]">
      {/* Ambient Holiday Glows */}
      <div className="pointer-events-none absolute -top-10 -left-10 h-36 w-36 rounded-full bg-rose-500/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-10 right-10 h-36 w-36 rounded-full bg-emerald-400/20 blur-3xl" />

      <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="hidden sm:flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 via-red-600 to-amber-500 border border-white/25 shadow-lg shadow-rose-500/30">
            <Gift className="h-6 w-6 text-white" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 border border-rose-300/40 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-100">
                <Snowflake className="h-3 w-3 text-sky-300" /> Christmas Day 2026
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                <Cake className="h-3 w-3" /> AdsPx 2nd Anniversary
              </span>
            </div>
            <h3 className="font-display text-sm sm:text-base font-extrabold tracking-tight text-white">
              Celebrate 2 Years of AdsPx — Get <span className="text-amber-300">50% OFF</span> 6-Month & Yearly Plans!
            </h3>
            <p className="text-[11px] text-sky-100/80">
              Use code <strong className="text-amber-300 font-mono">SANTA2026</strong> at checkout (Weekly $5 & Monthly $10 already at lowest price).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-2 rounded-xl border border-dashed border-amber-300/60 bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-mono font-black tracking-wider text-amber-200 transition cursor-pointer"
          >
            <span>SANTA2026</span>
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5 text-amber-200" />}
          </button>

          <button
            type="button"
            onClick={openChristmasAnniversaryPopup}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold text-white transition cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" /> View Offer
          </button>

          <Link
            to={mode === "app" ? ("/upgrade" as any) : ("/signup" as any)}
            search={mode === "app" ? ({ promo: "SANTA2026" } as any) : undefined}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 px-4 py-2 text-xs font-black text-slate-950 shadow-lg shadow-amber-500/25 hover:brightness-105 transition"
          >
            <Crown className="h-3.5 w-3.5" />
            <span>Claim 50% OFF</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ChristmasAnniversaryPopup({ mode = "app" }: { mode?: "app" | "home" }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { days, hours, mins, secs } = useChristmasCountdown();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const seen = window.sessionStorage.getItem(POPUP_SESSION_KEY);
    if (!seen) {
      const timer = window.setTimeout(() => {
        setOpen(true);
        window.sessionStorage.setItem(POPUP_SESSION_KEY, "1");
      }, 900);
      return () => window.clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = () => setOpen(true);
    window.addEventListener("adspx:open-xmas-popup", handler);
    return () => window.removeEventListener("adspx:open-xmas-popup", handler);
  }, []);

  if (!open || typeof document === "undefined") return null;

  const close = () => {
    window.sessionStorage.setItem(POPUP_SESSION_KEY, "1");
    setOpen(false);
  };

  const copyCoupon = () => {
    navigator.clipboard?.writeText("SANTA2026");
    setCopied(true);
    toast.success("SANTA2026 copied! Apply it on 6-Month or Yearly upgrade.");
    window.setTimeout(() => setCopied(false), 2200);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Christmas Day 2026 and AdsPx 2nd Anniversary Offer"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-amber-300/40 bg-gradient-to-b from-[#0f172a] via-[#1e1b4b] to-[#111827] text-white shadow-[0_30px_90px_-15px_rgba(239,68,68,0.5)]">
        {/* Top festive lights & frost glow */}
        <div className="pointer-events-none absolute -top-20 -left-16 h-52 w-52 rounded-full bg-rose-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -top-16 -right-16 h-52 w-52 rounded-full bg-sky-400/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-emerald-500/20 blur-3xl" />

        <button
          type="button"
          onClick={close}
          aria-label="Close festive offer popup"
          className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Header Artwork */}
        <div className="relative border-b border-white/10 bg-gradient-to-r from-rose-600/25 via-amber-500/15 to-emerald-600/25 px-6 pt-6 pb-5">
          <div className="flex items-center gap-4">
            <FestiveArtworkSvg />
            <div className="space-y-1.5 pr-6">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow">
                  🎄 Christmas 2026
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950 shadow">
                  🎂 2nd Anniversary
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-black leading-tight text-white">
                2 Years of <span className="text-sky-300">AdsPx</span> &amp; Holiday Gift!
              </h2>
              <p className="text-xs text-slate-200 leading-relaxed">
                Thank you for 2 amazing years! Unlock <strong className="text-amber-300">50% OFF</strong> on 6-Month &amp; Yearly Premium plans.
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="relative p-6 space-y-5">
          {/* Countdown to Christmas Day 2026 */}
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              { val: days, label: "Days" },
              { val: hours, label: "Hours" },
              { val: mins, label: "Mins" },
              { val: secs, label: "Secs" },
            ].map((u) => (
              <div
                key={u.label}
                className="rounded-2xl border border-white/15 bg-white/5 px-2 py-2.5"
              >
                <div className="font-mono text-xl sm:text-2xl font-black tabular-nums text-sky-200">
                  {String(u.val).padStart(2, "0")}
                </div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  {u.label}
                </div>
              </div>
            ))}
          </div>

          {/* Coupon Code Box */}
          <div className="rounded-2xl border border-dashed border-amber-300/60 bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-emerald-500/15 p-4 text-center space-y-2.5">
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
              <PartyPopper className="h-3.5 w-3.5 text-amber-300" />
              Official Holiday Coupon Code
            </div>
            <div className="flex items-center justify-center gap-2.5">
              <span className="rounded-xl bg-slate-950/70 border border-amber-300/40 px-5 py-2 font-mono text-xl font-black tracking-[0.2em] text-amber-300 shadow-inner">
                SANTA2026
              </span>
              <button
                type="button"
                onClick={copyCoupon}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white text-slate-950 hover:bg-amber-100 px-3.5 py-2.5 text-xs font-black transition cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px]">
              <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-0.5 text-emerald-200 font-semibold">
                6-Month: $60 → $30
              </span>
              <span className="rounded-full bg-sky-500/20 border border-sky-400/30 px-2.5 py-0.5 text-sky-200 font-semibold">
                Yearly: $100 → $50
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              Note: Weekly ($5) &amp; Monthly ($10) plans are already at lowest price (coupons not applicable).
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <Link
              to={mode === "app" ? ("/upgrade" as any) : ("/signup" as any)}
              search={mode === "app" ? ({ promo: "SANTA2026" } as any) : undefined}
              onClick={close}
              className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-amber-500 to-emerald-500 px-5 py-3 text-sm font-black text-white shadow-lg shadow-rose-500/30 hover:brightness-110 transition"
            >
              <Crown className="h-4 w-4" />
              <span>Claim SANTA2026 Offer</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={close}
              className="w-full sm:w-auto rounded-2xl border border-white/20 bg-white/5 hover:bg-white/10 px-4 py-3 text-xs font-bold text-slate-300 transition cursor-pointer"
            >
              Maybe Later
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
