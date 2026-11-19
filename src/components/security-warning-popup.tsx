import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ShieldAlert, AlertTriangle, Crown, ArrowRight, X, CheckCircle2 } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";

interface SecurityWarningPopupProps {
  warningNotice: string | null;
  userEmail?: string;
}

export function SecurityWarningPopup({ warningNotice, userEmail }: SecurityWarningPopupProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !warningNotice) return;
    try {
      const dismissed = sessionStorage.getItem("adspx_security_warning_dismissed");
      if (!dismissed) {
        setOpen(true);
      }
    } catch {
      setOpen(true);
    }
  }, [mounted, warningNotice]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!mounted || !open || !warningNotice) return null;

  const handleDismiss = () => {
    try {
      sessionStorage.setItem("adspx_security_warning_dismissed", "1");
    } catch {}
    setOpen(false);
  };

  const handleUpgrade = () => {
    handleDismiss();
    navigate({ to: "/upgrade" });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
    >
      {/* Luxury Dark Ambient Backdrop with Cyber Blur */}
      <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-xl" onClick={handleDismiss} />

      {/* Cyber Security Warning Card */}
      <div
        className="relative w-full max-w-xl rounded-3xl bg-[#0d0f17] border border-amber-500/40 shadow-[0_0_60px_rgba(245,158,11,0.22)] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200 text-slate-100"
        style={{ fontFamily: "'Outfit', system-ui, sans-serif" }}
      >
        {/* Ambient Glow Orbs */}
        <div className="absolute -top-20 -right-20 w-56 h-56 rounded-full bg-amber-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-56 h-56 rounded-full bg-rose-500/15 blur-3xl pointer-events-none" />

        {/* Top Hazard Accent Line */}
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 animate-pulse" />

        {/* Header Bar */}
        <div className="p-6 pb-4 sm:p-7 sm:pb-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-lg shadow-amber-500/10 shrink-0">
                <ShieldAlert className="w-6 h-6 animate-bounce" strokeWidth={2.5} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    <AlertTriangle className="w-3 h-3 text-amber-400" />
                    Security Notice
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">Compliance Audit</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight mt-1">
                  You are Under Review by the AdsPx Team
                </h2>
              </div>
            </div>
            <button
              onClick={handleDismiss}
              className="text-slate-400 hover:text-white p-1 rounded-xl hover:bg-slate-800/60 transition-colors"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="px-6 sm:px-7 space-y-4">
          {/* Main Warning Box */}
          <div className="rounded-2xl bg-gradient-to-b from-amber-500/10 to-orange-500/5 border border-amber-500/25 p-4 sm:p-5 text-slate-200">
            <p className="text-sm font-medium leading-relaxed text-amber-100 mb-3">
              Our automated network integrity systems have flagged this account for{" "}
              <span className="font-bold text-amber-300 underline decoration-amber-500/60">
                multiple linked or duplicate account activity
              </span>
              .
            </p>
            <div className="p-3 rounded-xl bg-slate-950/60 border border-amber-500/20 text-xs text-amber-200/90 leading-relaxed space-y-1.5">
              <div className="flex items-start gap-2">
                <span className="text-rose-400 font-bold shrink-0">⚠️ Final Warning:</span>
                <span>
                  If any additional duplicate accounts, fake registration information, or proxy-farmed signups are
                  discovered, <strong>all your accounts and short links will be permanently banned immediately</strong>.
                </span>
              </div>
            </div>
          </div>

          {/* Policy Guidelines Box */}
          <div className="rounded-2xl bg-slate-900/60 border border-slate-800/80 p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Required Action to Keep Your Links Active:
            </h3>
            <ul className="text-xs text-slate-300 space-y-2">
              <li className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                <span>
                  <strong>Use only ONE official verified account</strong> for all your traffic campaigns.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                <span>
                  <strong>Upgrade to Premium Service</strong> to get unrestricted high-volume cloaking quota, priority
                  edge routing, zero-downtime protection, and official Google Token links (
                  <code className="text-emerald-300 bg-emerald-950/50 px-1 py-0.5 rounded">search.app</code> &{" "}
                  <code className="text-emerald-300 bg-emerald-950/50 px-1 py-0.5 rounded">share.google</code>).
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-6 sm:p-7 pt-5 flex flex-col sm:flex-row items-center gap-3">
          <button
            onClick={handleUpgrade}
            className="w-full sm:flex-1 flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black rounded-2xl shadow-lg shadow-amber-500/25 hover:shadow-xl hover:shadow-amber-500/35 transition-all text-sm group"
          >
            <Crown className="w-4 h-4 fill-slate-950 text-slate-950" />
            <span>Upgrade to Premium & Get Tokens</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </button>
          <button
            onClick={handleDismiss}
            className="w-full sm:w-auto px-5 py-3.5 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white font-semibold rounded-2xl border border-slate-800 hover:border-slate-700 transition-colors text-sm"
          >
            I Acknowledge Notice
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
