import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import {
  Zap, Crown, Check, Loader2, Clock, Copy,
  ExternalLink, ShieldCheck, AlertCircle, Sparkles,
  ArrowRight, Star, Shield, Globe2, Wallet,
  HelpCircle, ChevronDown, Flame, CheckCircle2,
  XCircle, Send, QrCode, Tag, Percent
} from "lucide-react";
import { toast } from "sonner";
import {
  listPackages,
  createUpgradeRequest,
  submitUpgradeTransaction,
  checkUpgradeRequestStatus,
  getMyPlanStatus,
  type Package
} from "@/lib/packages.functions";
import { validatePromoCode } from "@/lib/promo-codes.functions";
import { ChristmasAnniversaryBanner } from "@/components/christmas-anniversary-promo";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/upgrade")({
  head: () => ({
    meta: [
      { title: "Upgrade to Premium — AdsPx Monetization & Cloaking" },
      { name: "description", content: "Unlock unlimited links, instant withdrawals, and advanced Facebook cloaking protection on AdsPx." }
    ]
  }),
  component: UpgradePage,
});

const COMPARISON_ROWS = [
  { feature: "Short Links Creation", free: "5 Links Total Limit", p1m: "10 Links / Day", p6m: "50 Links / Day", p12m: "100 Links / Day" },
  { feature: "Traffic & Clicks Volume", free: "Unlimited", p1m: "Unlimited (Tier-1)", p6m: "Unlimited (Tier-1 Speed)", p12m: "Unlimited (Max Priority)" },
  { feature: "Earning System", free: "Service Off", p1m: "Service Off", p6m: "Service Off", p12m: "Service Off" },
  { feature: "Facebook & Meta Review Cloaking", free: "Standard Safe Article", p1m: "Advanced AI Shield", p6m: "Advanced AI Shield", p12m: "Military-Grade VIP Shield" },
  { feature: "Zero Traffic Loss Direct 302", free: "Included", p1m: "Included (Instant)", p6m: "Included (Instant)", p12m: "Included (Dedicated Edge)" },
  { feature: "Adsterra SubID & UTM Forwarding", free: "Basic", p1m: "Full Dynamic", p6m: "Full Dynamic Tracking", p12m: "Full Dynamic Tracking" },
  { feature: "Geo-Targeting & Multi-Offer Rotation", free: "Not Available", p1m: "Full A/B Rotation", p6m: "Full A/B Rotation", p12m: "Full A/B Rotation" },
  { feature: "Custom Short Domains", free: "Not Available", p1m: "Standard", p6m: "Standard", p12m: "Unlimited Custom Domains" },
  { feature: "Support Tier", free: "Community Support", p1m: "Priority VIP Telegram", p6m: "Priority VIP Telegram", p12m: "24/7 Dedicated Account Manager" },
];

const FAQS = [
  {
    q: "Why is Litecoin (LTC) the preferred payment method?",
    a: "Litecoin offers lightning-fast transactions (averaging under 2.5 minutes) and ultra-low blockchain network fees (often under $0.01), ensuring you don't waste money on expensive gas fees.",
  },
  {
    q: "How fast does my Premium membership activate?",
    a: "Once you send the LTC, our system automatically monitors the blockchain. Your account is upgraded to Premium immediately upon payment verification — usually within 2 minutes.",
  },
  {
    q: "What benefits does Premium give for Facebook & Meta advertising?",
    a: "Premium unlocks our advanced multi-layered cloaking engine: real human visitors get instant zero-delay 302 redirection to your target offer, while Meta review crawlers, bots, and automated inspectors are served authentic high-authority editorial articles to protect your ad accounts.",
  },
  {
    q: "What is the status of the platform Earning & Withdrawal system?",
    a: "The legacy click-earning and withdrawal feature is officially Service Off. AdsPx is strictly focused on providing high-performance URL redirection, traffic filtering, and stealth ad review protection for publishers and affiliate marketers.",
  },
  {
    q: "What happens to my links if my subscription expires?",
    a: "Your existing links never break or go offline. If your plan expires, existing links continue redirecting normally. You can renew at any time to create new links and access advanced features.",
  },
];

function PlanCard({
  pkg,
  isCurrent,
  onSelect,
  selected,
}: {
  pkg: Package;
  isCurrent: boolean;
  onSelect: () => void;
  selected: boolean;
}) {
  const isYearly = pkg.slug === "premium_12m";
  const is6M = pkg.slug === "premium_6m";
  const is1M = pkg.slug === "premium_1m";
  const is1W = pkg.slug === "premium_1w";
  const isFree = pkg.slug === "free";

  return (
    <div
      onClick={isFree ? undefined : onSelect}
      className={`group relative flex flex-col justify-between rounded-3xl p-6 transition-all duration-300 ${
        isFree
          ? "border border-border/70 bg-card/60 opacity-90 cursor-default"
          : isYearly
            ? selected
              ? "border-2 border-amber-400 bg-gradient-to-b from-amber-500/10 via-amber-500/5 to-card shadow-[0_0_35px_rgba(245,158,11,0.25)] scale-[1.02] cursor-pointer"
              : "border border-amber-500/40 bg-card hover:border-amber-400 hover:shadow-xl hover:scale-[1.01] cursor-pointer"
            : is6M
              ? selected
                ? "border-2 border-purple-500 bg-gradient-to-b from-purple-500/15 via-indigo-500/5 to-card shadow-[0_0_35px_rgba(168,85,247,0.3)] scale-[1.02] cursor-pointer"
                : "border border-purple-500/40 bg-card hover:border-purple-400 hover:shadow-lg hover:scale-[1.01] cursor-pointer"
              : selected
                ? "border-2 border-indigo-500 bg-gradient-to-b from-indigo-500/15 via-purple-500/5 to-card shadow-[0_0_35px_rgba(99,102,241,0.3)] scale-[1.02] cursor-pointer"
                : "border border-indigo-500/30 bg-card hover:border-indigo-500/70 hover:shadow-lg hover:scale-[1.01] cursor-pointer"
      }`}
    >
      {/* Top Banner Tag */}
      {isYearly && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap">
          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950 shadow-lg">
            <Star className="h-3 w-3 fill-current" /> BEST VALUE · SAVE $20
          </span>
        </div>
      )}

      {is6M && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap">
          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-purple-500 to-indigo-600 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-lg">
            <Flame className="h-3 w-3 fill-current" /> MOST POPULAR
          </span>
        </div>
      )}

      {is1W && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap">
          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-sky-500 to-cyan-600 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-lg">
            <Zap className="h-3 w-3" /> STARTER WEEKLY · $5
          </span>
        </div>
      )}

      {is1M && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap">
          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-lg">
            <Sparkles className="h-3 w-3" /> FLEXIBLE MONTHLY
          </span>
        </div>
      )}

      {isCurrent && (
        <div className="absolute -top-3.5 right-4 z-10">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-black uppercase text-white shadow-md">
            <Check className="h-3 w-3 stroke-[3]" /> Active
          </span>
        </div>
      )}

      <div>
        {/* Plan Header */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div
              className={`h-11 w-11 rounded-2xl flex items-center justify-center shadow-md shrink-0 ${
                isFree
                  ? "bg-muted text-muted-foreground"
                  : isYearly
                    ? "bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950"
                    : is6M
                      ? "bg-gradient-to-br from-purple-500 to-pink-600 text-white"
                      : "bg-gradient-to-br from-indigo-500 to-purple-600 text-white"
              }`}
            >
              {isFree ? (
                <Shield className="h-5 w-5" />
              ) : isYearly ? (
                <Crown className="h-5 w-5" />
              ) : is6M ? (
                <Flame className="h-5 w-5" />
              ) : (
                <Zap className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="font-extrabold text-lg text-foreground tracking-tight leading-tight">{pkg.name}</h3>
              <p className="text-[11px] text-muted-foreground">
                {isFree ? "Starter Tier" : is1W ? "7 Days Access" : is1M ? "1 Month Access" : `${pkg.duration_months} Months Access`}
              </p
            ></div>
          </div>
        </div>

        {/* Pricing Display */}
        <div className="mb-5 pb-5 border-b border-border/60">
          {isFree ? (
            <div className="space-y-0.5">
              <div className="flex items-baseline gap-1">
                <span className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">$0</span>
                <span className="text-xs font-semibold text-muted-foreground">/ Lifetime</span>
              </div>
              <p className="text-[11px] font-semibold text-muted-foreground">
                Standard basic cloaking
              </p>
            </div>
          ) : is1W ? (
            <div className="space-y-0.5">
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">$5</span>
                <span className="text-xs font-semibold text-muted-foreground">/ 7 days</span>
              </div>
              <p className="text-[11px] font-bold text-sky-600">
                Quick 7-day full premium pass
              </p>
            </div>
          ) : is1M ? (
            <div className="space-y-0.5">
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
                  $10
                </span>
                <span className="text-xs font-semibold text-muted-foreground">
                  / 1 Month
                </span>
              </div>
              <p className="text-[11px] font-semibold text-emerald-500">
                Full Paid Access · Renews monthly
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
                  ${pkg.price_usd}
                </span>
                <span className="text-xs font-semibold text-muted-foreground">
                  / {pkg.duration_months} Months
                </span>
                {isYearly && (
                  <span className="text-xs font-bold text-muted-foreground line-through opacity-70">
                    $120
                  </span>
                )}
              </div>
              <p className="text-[11px] font-semibold text-emerald-500">
                {isYearly ? "Only $8.33 / month equivalent" : "Only $10.00 / month equivalent"}
              </p>
            </div>
          )}
        </div>

        {/* Features List */}
        <div className="space-y-2.5 mb-5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
            Included Features:
          </div>
          <ul className="space-y-2">
            {(pkg.features as string[]).map((f, i) => (
              <li key={i} className="flex items-start gap-2 text-xs">
                <div
                  className={`mt-0.5 h-3.5 w-3.5 rounded-full flex items-center justify-center flex-shrink-0 ${
                    isFree
                      ? "bg-muted text-muted-foreground"
                      : isYearly
                        ? "bg-amber-500/20 text-amber-500"
                        : "bg-indigo-500/20 text-indigo-400"
                  }`}
                >
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </div>
                <span className={f.includes("Service Off") ? "text-muted-foreground line-through opacity-75" : "text-foreground"}>
                  {f}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Select Button */}
      {!isFree ? (
        <div
          className={`mt-2 h-10 rounded-xl flex items-center justify-center gap-1.5 text-xs font-extrabold transition-all shadow-md ${
            selected
              ? isYearly
                ? "bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.4)]"
                : is6M
                  ? "bg-gradient-to-r from-purple-500 to-indigo-600 text-white shadow-[0_0_20px_rgba(168,85,247,0.4)]"
                  : "bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-[0_0_20px_rgba(99,102,241,0.4)]"
              : isYearly
                ? "bg-amber-500/10 text-amber-400 border border-amber-500/30 group-hover:bg-amber-500/20"
                : is6M
                  ? "bg-purple-500/10 text-purple-400 border border-purple-500/30 group-hover:bg-purple-500/20"
                  : "bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 group-hover:bg-indigo-500/20"
          }`}
        >
          {selected ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : <ArrowRight className="h-3.5 w-3.5" />}
          {selected ? "Selected Plan" : "Choose " + pkg.name}
        </div>
      ) : (
        <div className="mt-2 h-10 rounded-xl flex items-center justify-center text-xs font-bold text-muted-foreground bg-muted/40 border border-border/50">
          Default Tier
        </div>
      )}
    </div>
  );
}

function InvoicePanel({
  result,
  onClose,
}: {
  result: {
    requestId: string;
    packageName: string;
    amountUsd: number;
    cryptoCurrency: string | null;
    cryptoAmount: string | null;
    cryptoAddress: string | null;
    invoiceUrl?: string | null;
    paymentId?: string | null;
    usdtAddress?: string | null;
    ltcPriceUsd?: number;
    expiresAt: string;
    manualMode: boolean;
    appliedPromoCode?: string | null;
    discountPercent?: number;
    discountAmountUsd?: number;
  };
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [copied, setCopied] = useState<"amount" | "address" | "usdt" | null>(null);
  const [txHashInput, setTxHashInput] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const checkStatusFn = useServerFn(checkUpgradeRequestStatus);
  const submitTxFn = useServerFn(submitUpgradeTransaction);

  const submitTxMutation = useMutation({
    mutationFn: (txHash: string) =>
      submitTxFn({ data: { request_id: result.requestId, tx_hash: txHash } }),
    onSuccess: () => {
      setIsSubmitted(true);
      toast.success("Payment proof submitted! Awaiting administrator approval.");
      qc.invalidateQueries({ queryKey: ["my-plan-status"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to submit transaction proof");
    },
  });

  // Live real-time polling: automatically checks when NOWPayments verifies and upgrades
  useEffect(() => {
    let active = true;
    const interval = setInterval(async () => {
      try {
        const res = await checkStatusFn({ data: { request_id: result.requestId } });
        if (res?.status === "paid" || res?.status === "completed" || res?.isPaid) {
          if (!active) return;
          clearInterval(interval);
          toast.success("🎉 Payment verified! Your account is now upgraded to Premium!");
          qc.invalidateQueries({ queryKey: ["my-plan-status"] });
          qc.invalidateQueries({ queryKey: ["dashboard"] });
          onClose();
          window.location.href = "/dashboard";
        }
      } catch {
        // silent polling catch
      }
    }, 3000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [result.requestId, checkStatusFn, qc, onClose]);

  const copy = (val: string, type: "amount" | "address" | "usdt") => {
    navigator.clipboard.writeText(val).then(() => {
      setCopied(type);
      toast.success(`${type === "amount" ? "Amount" : "Deposit address"} copied to clipboard!`);
      setTimeout(() => setCopied(null), 2500);
    });
  };

  const qrUrl = result.cryptoAddress
    ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=litecoin:${result.cryptoAddress}?amount=${result.cryptoAmount || ""}&margin=6`
    : "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-3xl bg-card border-2 border-primary/30 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        {/* Invoice Header */}
        <div className="bg-gradient-to-r from-indigo-600 via-primary to-purple-700 px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shadow-inner font-black text-xl">
                Ł
              </div>
              <div>
                <h3 className="font-black text-xl leading-none mb-1">
                  {!result.manualMode ? "Automated Crypto Invoice" : "Manual Deposit Invoice"}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-white/90 font-medium">
                  <span>{result.packageName}</span>
                  <span>·</span>
                  <strong className="text-white text-sm font-black">${result.amountUsd} USD</strong>
                  {result.appliedPromoCode && (
                    <span className="inline-flex items-center gap-1 bg-emerald-400/25 text-emerald-200 border border-emerald-400/40 rounded-md px-2 py-0.5 text-[10px] font-black uppercase">
                      🏷️ {result.appliedPromoCode} ({result.discountPercent}% OFF)
                    </span>
                  )}
                </div>
              </div>
            </div>
            <span className="rounded-full bg-emerald-400/20 border border-emerald-400/40 px-3 py-1 text-[11px] font-bold text-emerald-300 animate-pulse flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              {!result.manualMode ? "NOWPayments Active" : (isSubmitted ? "Pending Review" : "Awaiting Deposit")}
            </span>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Hosted Checkout Button if invoiceUrl exists */}
          {result.invoiceUrl && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-transparent border border-emerald-500/30 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  Instant Automated Checkout
                </span>
                <span className="text-[10px] text-muted-foreground font-semibold">NOWPayments Gateway</span>
              </div>
              <a
                href={result.invoiceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-11 rounded-xl font-bold bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all"
              >
                <ExternalLink className="h-4 w-4" />
                Open NOWPayments Hosted Checkout
              </a>
              <p className="text-[10px] text-center text-muted-foreground">
                Or send Litecoin directly to the address below. Your account upgrades automatically upon blockchain verification!
              </p>
            </div>
          )}

          {/* Instructions Notice */}
          <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4 space-y-1.5 text-xs">
            <div className="font-bold text-foreground flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Deposit Instructions:
            </div>
            <ol className="list-decimal list-inside space-y-1 text-muted-foreground text-[11px] leading-relaxed">
              <li>Send the exact amount below to the designated Litecoin address.</li>
              <li>Network: <strong>Litecoin (LTC)</strong> mainnet.</li>
              <li>Your plan will automatically activate as soon as the transaction is confirmed on the blockchain!</li>
            </ol>
          </div>

          {/* QR Code & Amount Display */}
          <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-2xl bg-muted/40 border border-border/80">
            {qrUrl && (
              <div className="bg-white p-2 rounded-2xl shadow-md border border-border shrink-0">
                <img
                  src={qrUrl}
                  alt="Litecoin Deposit QR"
                  className="w-28 h-28 sm:w-32 sm:h-32 rounded-xl object-contain"
                />
              </div>
            )}

            <div className="space-y-3 flex-1 text-center sm:text-left min-w-0">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                  Amount to Send (Litecoin)
                </span>
                <div className="flex items-center justify-center sm:justify-start gap-2 mt-0.5">
                  <span className="font-mono font-black text-2xl text-emerald-500">
                    {result.cryptoAmount || "0.00"} LTC
                  </span>
                  {result.cryptoAmount && (
                    <button
                      onClick={() => copy(result.cryptoAmount!, "amount")}
                      className="h-7 px-2 rounded-lg bg-card border border-border flex items-center gap-1 text-[11px] font-bold hover:bg-muted transition-colors"
                    >
                      {copied === "amount" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      {copied === "amount" ? "Copied" : "Copy"}
                    </button>
                  )}
                </div>
                <span className="text-[10px] text-muted-foreground block mt-0.5">
                  Amount in USD: <strong>${result.amountUsd}.00</strong>
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <ShieldCheck className="w-3 h-3 text-emerald-400" />
                {!result.manualMode ? "Automated Blockchain Verification" : "Manual Administrator Verification"}
              </div>
            </div>
          </div>

          {/* Official LTC Deposit Address */}
          {result.cryptoAddress && (
            <div className="rounded-2xl bg-muted/40 border border-border/80 p-4 space-y-2">
              <div className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
                <span>Litecoin (LTC) Deposit Address</span>
                <span className="text-[10px] text-blue-400 font-bold">LTC Network Only</span>
              </div>
              <div className="flex items-center gap-2">
                <code className="text-xs font-mono font-bold bg-background rounded-xl p-3 flex-1 break-all border border-border/80 text-foreground">
                  {result.cryptoAddress}
                </code>
                <button
                  onClick={() => copy(result.cryptoAddress!, "address")}
                  className="h-11 px-3.5 rounded-xl bg-primary text-primary-foreground font-bold flex items-center gap-1.5 hover:opacity-90 transition-opacity flex-shrink-0"
                >
                  {copied === "address" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied === "address" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          )}

          {/* TXID Submission Form (Optional fallback) */}
          {!isSubmitted ? (
            <div className="rounded-2xl bg-muted/40 border border-border/80 p-4 space-y-3">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                Submit Transaction Hash (Optional / Proof)
              </label>
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={txHashInput}
                  onChange={(e) => setTxHashInput(e.target.value)}
                  placeholder="Paste Transaction Hash / TXID (e.g. 7f3b...)"
                  className="w-full h-11 px-4 text-xs font-mono font-bold bg-background border border-border rounded-xl focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 text-foreground placeholder:text-muted-foreground/60"
                />
                <Button
                  type="button"
                  onClick={() => {
                    if (!txHashInput.trim()) {
                      toast.error("Please enter your transaction hash (TXID)");
                      return;
                    }
                    submitTxMutation.mutate(txHashInput.trim());
                  }}
                  disabled={submitTxMutation.isPending || !txHashInput.trim()}
                  className="w-full h-11 rounded-xl font-bold bg-primary text-primary-foreground hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
                >
                  {submitTxMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Submit Payment Proof
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                <CheckCircle2 className="h-4 w-4" /> Payment Proof Submitted
              </div>
              <p className="text-xs text-muted-foreground">
                Your transaction proof has been submitted:{" "}
                <code className="font-mono text-foreground font-bold break-all">{txHashInput}</code>
              </p>
              <div className="flex items-center gap-2 text-[11px] text-amber-400 font-semibold pt-1">
                <Clock className="h-3.5 w-3.5 animate-spin" />
                Status: Auto-verifying on blockchain. Your subscription will be activated automatically.
              </div>
            </div>
          )}

          <Button onClick={onClose} variant="outline" className="w-full h-11 rounded-2xl font-bold">
            Close Window
          </Button>
        </div>
      </div>
    </div>
  );
}

function UpgradePage() {
  const queryClient = useQueryClient();
  const listFn = useServerFn(listPackages);
  const statusFn = useServerFn(getMyPlanStatus);
  const upgradeFn = useServerFn(createUpgradeRequest);
  const validatePromoFn = useServerFn(validatePromoCode);

  const [selectedSlug, setSelectedSlug] = useState<"premium_1w" | "premium_1m" | "premium_6m" | "premium_12m">("premium_1m");
  const [invoiceResult, setInvoiceResult] = useState<any>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  // Promo Code State
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discount_percent: number;
    discount_amount_usd: number;
    final_price_usd: number;
    message: string;
  } | null>(null);

  const { data: packages = [], isLoading: pkgsLoading } = useQuery({
    queryKey: ["packages"],
    queryFn: () => listFn(),
    staleTime: 60_000,
  });

  const { data: status } = useQuery({
    queryKey: ["my-plan-status"],
    queryFn: () => statusFn(),
  });

  const validatePromo = useMutation({
    mutationFn: (code: string) =>
      validatePromoFn({ data: { code, package_slug: selectedSlug } }),
    onSuccess: (res) => {
      setAppliedPromo(res);
      toast.success(res.message);
    },
    onError: (err: Error) => {
      toast.error(err.message || "Invalid promo code");
    },
  });

  // Auto-apply ?promo=SANTA2026 from banner/popup CTA onto Yearly plan
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlPromo = params.get("promo")?.trim().toUpperCase();
    if (urlPromo === "SANTA2026") {
      setSelectedSlug("premium_12m");
      setPromoInput("SANTA2026");
      validatePromoFn({ data: { code: "SANTA2026", package_slug: "premium_12m" } })
        .then((res) => {
          setAppliedPromo(res);
        })
        .catch(() => {});
    }
  }, []);

  const isLowestPricePlan = selectedSlug === "premium_1w" || selectedSlug === "premium_1m";

  // When changing package, clear promo on Weekly/Monthly or re-sync the discount amount
  useEffect(() => {
    if (appliedPromo && isLowestPricePlan) {
      setAppliedPromo(null);
      toast.warning("Already lowest price — coupons are not applicable on Weekly and Monthly packages.");
      return;
    }
    if (appliedPromo) {
      const basePrice = selectedSlug === "premium_12m" ? 100 : selectedSlug === "premium_6m" ? 60 : selectedSlug === "premium_1w" ? 5 : 10;
      const discount = Number(((basePrice * appliedPromo.discount_percent) / 100).toFixed(2));
      const finalPrice = Math.max(0, Number((basePrice - discount).toFixed(2)));
      setAppliedPromo((prev) =>
        prev
          ? {
              ...prev,
              discount_amount_usd: discount,
              final_price_usd: finalPrice,
            }
          : null,
      );
    }
  }, [selectedSlug, isLowestPricePlan]);

  const basePriceUsd = selectedSlug === "premium_12m" ? 100 : selectedSlug === "premium_6m" ? 60 : selectedSlug === "premium_1w" ? 5 : 10;
  const finalPriceUsd = appliedPromo ? appliedPromo.final_price_usd : basePriceUsd;

  const upgrade = useMutation({
    mutationFn: () =>
      upgradeFn({
        data: {
          package_slug: selectedSlug,
          crypto_currency: "LTC",
          promo_code: appliedPromo?.code,
        },
      }),
    onSuccess: (res: any) => {
      if (res?.free_activated) {
        toast.success(res.message || "Account upgraded to Premium successfully!");
        void queryClient.invalidateQueries({ queryKey: ["my-plan-status"] });
        setAppliedPromo(null);
        setPromoInput("");
        return;
      }
      setInvoiceResult(res);
    },
    onError: (e: Error) => {
      toast.error(e.message || "Failed to generate LTC invoice");
    },
  });

  const isPremium = status?.planSlug !== "free" && status?.premiumUntil
    ? new Date(status.premiumUntil) > new Date()
    : false;

  return (
    <div className="relative min-h-screen pb-16" style={{ fontFamily: "'Outfit', system-ui, sans-serif" }}>
      {/* Ambient background glows */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="orb orb-indigo w-[600px] h-[600px] -top-32 -left-20 opacity-30" />
        <span className="orb orb-purple w-[500px] h-[500px] top-96 -right-24 opacity-25" />
      </div>

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-12">
        {/* Page Hero Header */}
        <header className="text-center space-y-4 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/40 bg-indigo-500/10 px-4 py-1.5 text-xs font-black uppercase tracking-[0.2em] text-indigo-400 shadow-glow">
            <Crown className="h-4 w-4" /> Enterprise Traffic & Cloaking Engine
          </div>
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-none">
            Monetize & Protect <br />
            <span className="text-gradient">Every Single Click</span>
          </h1>
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
            Create unlimited short links, enjoy zero-loss redirection, bypass Facebook ad review checks with stealth cloaking, and unlock instant crypto cashouts.
          </p>
        </header>

        {/* Christmas Day 2026 & 2nd Anniversary Banner */}
        <ChristmasAnniversaryBanner mode="app" />

        {/* Active Premium Banner */}
        {isPremium && (
          <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-r from-emerald-500/15 via-emerald-500/5 to-card p-6 flex flex-col sm:flex-row items-center gap-5 shadow-lg">
            <div className="h-14 w-14 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center flex-shrink-0 text-emerald-400">
              <ShieldCheck className="h-8 w-8" />
            </div>
            <div className="flex-1 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <span className="font-extrabold text-lg text-foreground">You are currently on Premium!</span>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-400">
                  Active
                </span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                Access expires on{" "}
                <strong className="text-foreground">
                  {new Date(status!.premiumUntil!).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
                </strong>
                . Upgrading or extending will automatically add duration to your existing plan.
              </p>
            </div>
          </div>
        )}

        {/* Feature Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[
            {
              icon: Zap,
              title: "Zero Traffic Loss",
              desc: "Instant HTTP 302 routing with strict no-cache headers. 100% human clicks reach your offers.",
              color: "text-amber-400",
            },
            {
              icon: Shield,
              title: "FB Stealth Cloaking",
              desc: "Automated safe article delivery for Meta review crawlers. 0% ad rejection risk.",
              color: "text-indigo-400",
            },
            {
              icon: Wallet,
              title: "Ad Account Safety",
              desc: "Continuous IP intelligence and behavioral bot filters keep your ad campaigns alive 24/7.",
              color: "text-emerald-400",
            },
            {
              icon: Globe2,
              title: "SubID & Geo Split",
              desc: "Dynamic SubID parameter forwarding and multi-offer A/B country rotation engine.",
              color: "text-purple-400",
            },
          ].map(({ icon: Icon, title, desc, color }) => (
            <div key={title} className="rounded-3xl bg-card/60 border border-border/80 p-5 space-y-2 hover:border-primary/40 transition-colors">
              <div className="flex items-center gap-2.5">
                <Icon className={`h-5 w-5 ${color}`} />
                <h4 className="font-bold text-sm text-foreground">{title}</h4>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        {/* Plan Cards Grid */}
        <div className="space-y-4">
          <div className="text-center">
            <h2 className="text-2xl sm:text-3xl font-black text-foreground">Select Your Membership Plan</h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Choose the package that fits your campaign volume. Fast Litecoin (LTC) activation.
            </p>
          </div>

          {pkgsLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5 pt-4">
              {packages.map((pkg) => (
                <PlanCard
                  key={pkg.slug}
                  pkg={pkg}
                  isCurrent={status?.planSlug === pkg.slug}
                  selected={selectedSlug === pkg.slug}
                  onSelect={() => setSelectedSlug(pkg.slug as "premium_1w" | "premium_1m" | "premium_6m" | "premium_12m")}
                />
              ))}
            </div>
          )}
        </div>

        {/* Litecoin Payment Checkout Box */}
        <div className="rounded-3xl border-2 border-indigo-500/30 bg-card p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/70">
            <div>
              <div className="flex items-center gap-2 text-indigo-400 font-black text-lg">
                <Sparkles className="h-5 w-5" /> Direct Litecoin (LTC) Deposit Checkout
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Selected Plan:{" "}
                <strong className="text-foreground">
                  {selectedSlug === "premium_12m"
                    ? "Premium — 12 Months ($100)"
                    : selectedSlug === "premium_6m"
                      ? "Premium — 6 Months ($60)"
                      : selectedSlug === "premium_1w"
                        ? "Premium — 1 Week ($5)"
                        : "Premium — 1 Month ($10)"}
                </strong>
              </p>
            </div>
            <div className="text-left sm:text-right">
              {appliedPromo ? (
                <div>
                  <div className="flex items-center gap-2 justify-start sm:justify-end">
                    <span className="text-xs font-bold text-muted-foreground line-through opacity-70">
                      ${basePriceUsd}.00
                    </span>
                    <span className="text-2xl font-black text-emerald-400">
                      ${finalPriceUsd.toFixed(2)} USD
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-400 block">
                    ✨ Promo ({appliedPromo.discount_percent}% OFF) applied!
                  </span>
                </div>
              ) : (
                <div>
                  <span className="text-2xl font-black text-foreground">
                    ${basePriceUsd}.00 USD
                  </span>
                  <span className="text-xs text-muted-foreground block">Payable via Litecoin (LTC)</span>
                </div>
              )}
            </div>
          </div>

          {/* Promo Code / Coupon Input Box */}
          <div className="rounded-2xl bg-muted/40 border border-border/80 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5 text-primary" /> Have a Promo Code / Coupon?
              </label>
              {appliedPromo && (
                <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-full animate-pulse">
                  <CheckCircle2 className="h-3 w-3" /> {appliedPromo.discount_percent}% Discount Applied
                </span>
              )}
            </div>

            {isLowestPricePlan ? (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 px-4 py-3 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-2">
                <Tag className="h-4 w-4 shrink-0 text-amber-600" />
                <span>Already lowest price — coupons are not applicable on Weekly ($5) and Monthly ($10) packages.</span>
              </div>
            ) : !appliedPromo ? (
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Enter promo code"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && promoInput.trim()) {
                        e.preventDefault();
                        validatePromo.mutate(promoInput);
                      }
                    }}
                    className="w-full h-11 px-4 text-xs font-mono font-bold uppercase bg-background border border-border rounded-xl focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 text-foreground placeholder:text-muted-foreground/60"
                  />
                </div>
                <Button
                  type="button"
                  onClick={() => {
                    if (!promoInput.trim()) {
                      toast.error("Please enter a promo code");
                      return;
                    }
                    validatePromo.mutate(promoInput);
                  }}
                  disabled={validatePromo.isPending || !promoInput.trim()}
                  className="h-11 px-5 rounded-xl font-bold bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
                >
                  {validatePromo.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply Code"}
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-black text-sm">
                    %
                  </div>
                  <div>
                    <div className="text-xs font-black text-foreground flex items-center gap-2">
                      <span className="font-mono">{appliedPromo.code}</span>
                      <span className="text-[10px] text-emerald-400 font-extrabold uppercase bg-emerald-500/20 px-1.5 py-0.2 rounded">
                        {appliedPromo.discount_percent}% OFF
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      You save <strong className="text-emerald-400 font-bold">${appliedPromo.discount_amount_usd.toFixed(2)} USD</strong> on this purchase!
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedPromo(null);
                    setPromoInput("");
                    toast.info("Promo code removed");
                  }}
                  className="text-xs font-bold text-muted-foreground hover:text-rose-400 px-3 py-1.5 rounded-lg border border-border/80 hover:border-rose-400/40 transition-colors"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          {/* Payment Method Badge */}
          {finalPriceUsd === 0 ? (
            <div className="rounded-2xl border-2 border-emerald-500/60 bg-emerald-500/10 p-4 flex items-center justify-between shadow-glow">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center font-black text-xl text-emerald-400">
                  🎁
                </div>
                <div>
                  <span className="font-bold text-sm text-foreground block">100% Free Upgrade Applied</span>
                  <span className="text-xs text-muted-foreground">Zero crypto payment required · Instant account activation</span>
                </div>
              </div>
              <span className="rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-3 py-1 text-xs font-bold flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> $0.00 Total
              </span>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-primary bg-primary/10 p-4 flex items-center justify-between shadow-glow">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center font-black text-xl text-blue-400">
                  Ł
                </div>
                <div>
                  <span className="font-bold text-sm text-foreground block">Litecoin (LTC)</span>
                  <span className="text-xs text-muted-foreground">Fast 2.5 min settlement · Lowest blockchain fees (&lt; $0.01)</span>
                </div>
              </div>
              <span className="rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-3 py-1 text-xs font-bold flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Instant Deposit Ready
              </span>
            </div>
          )}

          {/* CTA Action */}
          <div className="space-y-3 pt-2">
            <Button
              onClick={() => upgrade.mutate()}
              disabled={upgrade.isPending || !selectedSlug}
              className={`w-full h-14 text-lg font-black text-white hover:opacity-95 rounded-2xl ${
                finalPriceUsd === 0
                  ? "bg-gradient-to-r from-emerald-500 via-teal-500 to-green-600 shadow-[0_0_30px_rgba(16,185,129,0.4)]"
                  : "bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 shadow-[0_0_30px_rgba(99,102,241,0.4)]"
              }`}
            >
              {upgrade.isPending ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin mr-3" />{" "}
                  {finalPriceUsd === 0 ? "Activating Free Premium…" : "Calculating Live LTC Rate…"}
                </>
              ) : finalPriceUsd === 0 ? (
                <>
                  <Sparkles className="h-6 w-6 mr-3 stroke-[2.5]" />
                  Redeem 100% Free Upgrade & Activate
                </>
              ) : (
                <>
                  <Crown className="h-6 w-6 mr-3 stroke-[2.5]" />
                  Pay ${finalPriceUsd.toFixed(2)} with LTC & Upgrade
                </>
              )}
            </Button>

            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Check className="h-3.5 w-3.5 text-emerald-500" /> Fast LTC confirmation
              </span>
              <span className="flex items-center gap-1">
                <Check className="h-3.5 w-3.5 text-emerald-500" /> Lowest network fees
              </span>
              <span className="flex items-center gap-1">
                <Check className="h-3.5 w-3.5 text-emerald-500" /> Instant activation
              </span>
            </div>
          </div>
        </div>

        {/* Feature Comparison Matrix */}
        <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="text-2xl font-black text-foreground">Detailed Plan Comparison</h3>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Compare all features and facilities between Free and Premium plans.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-border/80 text-muted-foreground font-bold">
                  <th className="pb-4 pt-2 font-extrabold text-foreground">System Feature</th>
                  <th className="pb-4 pt-2 text-center w-36 sm:w-48">Free Plan</th>
                  <th className="pb-4 pt-2 text-center w-28 sm:w-36 text-emerald-400 font-extrabold">Monthly ($10)</th>
                  <th className="pb-4 pt-2 text-center w-28 sm:w-36 text-indigo-400 font-extrabold">Premium 6M</th>
                  <th className="pb-4 pt-2 text-center w-36 sm:w-48 text-amber-400 font-black">Premium 12M 💎</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {COMPARISON_ROWS.map((row, idx) => (
    <tr key={idx} className="hover:bg-muted/30 transition-colors">
      <td className="py-4 font-bold text-foreground text-sm">{row.feature}</td>
      <td className="py-4 text-center">
        {row.free.includes("Disabled") || row.free.includes("Not Available") ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 border border-rose-500/30 px-3 py-1 text-xs font-bold text-rose-400">
            <XCircle className="h-3.5 w-3.5" /> Upgrade Required
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted/60 border border-border px-3 py-1 text-xs font-semibold text-foreground">
            {row.free}
          </span>
        )}
      </td>
      <td className="py-4 text-center bg-emerald-500/5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-bold text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> {row.p1m}
        </span>
      </td>
      <td className="py-4 text-center bg-indigo-500/5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 px-2.5 py-1 text-xs font-extrabold text-indigo-300">
          <CheckCircle2 className="h-3.5 w-3.5 text-indigo-400" /> {row.p6m}
        </span>
      </td>
      <td className="py-4 text-center bg-amber-500/5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-black text-amber-300">
          <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" /> {row.p12m}
        </span>
      </td>
    </tr>
  ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* User's Payment / Order History */}
        {status?.recentUpgrades && status.recentUpgrades.length > 0 && (
          <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-2xl font-black text-foreground">My Upgrade Requests</h3>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  Track your deposit proofs and administrator approval statuses.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                {status.recentUpgrades.length} Total Record{status.recentUpgrades.length > 1 ? "s" : ""}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-border/80 text-muted-foreground font-bold">
                    <th className="pb-3 pt-2">Date</th>
                    <th className="pb-3 pt-2">Package</th>
                    <th className="pb-3 pt-2">Amount</th>
                    <th className="pb-3 pt-2">Transaction ID / Proof</th>
                    <th className="pb-3 pt-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {status.recentUpgrades.map((order) => {
                    const isPaid = order.status === "paid" || order.status === "completed";
                    const isPending = order.status === "pending";
                    const isRejected = order.status === "rejected" || order.status === "failed";

                    return (
                      <tr key={order.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 text-muted-foreground font-medium">{order.formattedDate}</td>
                        <td className="py-3 font-bold text-foreground">{order.packageName || order.package_slug}</td>
                        <td className="py-3 font-mono font-bold text-foreground">${order.amount_usd} USD</td>
                        <td className="py-3">
                          {order.tx_hash ? (
                            <span className="font-mono text-xs text-foreground bg-muted/60 px-2 py-1 rounded border border-border">
                              {order.tx_hash.length > 24 ? `${order.tx_hash.slice(0, 10)}...${order.tx_hash.slice(-8)}` : order.tx_hash}
                            </span>
                          ) : isPending ? (
                            <button
                              type="button"
                              onClick={() => {
                                setInvoiceResult({
                                  requestId: order.id,
                                  packageName: order.packageName || "Premium Plan",
                                  amountUsd: order.amount_usd,
                                  cryptoCurrency: "LTC",
                                  cryptoAmount: null,
                                  cryptoAddress: order.crypto_address || "LWV6HwSiMN8axPAtGrbuTtHAofyBp98Rew",
                                  expiresAt: order.expires_at,
                                  manualMode: true,
                                });
                              }}
                              className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
                            >
                              <span>Submit TxID</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          {isPaid ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                              <CheckCircle2 className="h-3 w-3" /> Active & Approved
                            </span>
                          ) : isPending ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/10 text-amber-400 border border-amber-500/30 animate-pulse">
                              <Clock className="h-3 w-3" /> Pending Review
                            </span>
                          ) : isRejected ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30">
                              <XCircle className="h-3 w-3" /> Rejected
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">{order.status}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* FAQs */}
        <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="h-6 w-6 text-primary" />
            <div>
              <h3 className="text-xl font-extrabold text-foreground">Frequently Asked Questions</h3>
              <p className="text-xs text-muted-foreground">Everything you need to know about AdsPx memberships.</p>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            {FAQS.map((faq, i) => (
              <div
                key={i}
                className="rounded-2xl border border-border/80 bg-muted/20 overflow-hidden transition-all"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="flex items-center justify-between w-full p-4 text-left font-bold text-sm text-foreground hover:bg-muted/40 transition-colors"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${
                      openFaq === i ? "rotate-180 text-primary" : ""
                    }`}
                  />
                </button>
                {openFaq === i && (
                  <div className="p-4 pt-0 text-xs sm:text-sm text-muted-foreground leading-relaxed border-t border-border/40">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Invoice Modal */}
      {invoiceResult && (
        <InvoicePanel result={invoiceResult} onClose={() => setInvoiceResult(null)} />
      )}
    </div>
  );
}
