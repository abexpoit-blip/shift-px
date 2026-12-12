import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ChristmasAnniversaryBanner } from "@/components/christmas-anniversary-promo";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  Users,
  Link2,
  Eye,
  ShieldCheck,
  Smartphone,
  Globe2,
  RefreshCw,
  Sparkles,
  Coins,
  Archive,
  Activity,
  Copy,
  Check,
  Flame,
  ExternalLink,
  Globe,
} from "lucide-react";

import { getDashboardData, refreshDashboardData } from "@/lib/links.functions";
import { EarningsStrip } from "@/components/EarningsStrip";
import { SponsorNetworkCard } from "@/components/SponsorNetworkCard";
import { MonetagBanner } from "@/components/MonetagBanner";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Adspx" },
      {
        name: "description",
        content: "Live traffic, verified visits and payout progress for your Adspx smart links.",
      },
      { property: "og:title", content: "Dashboard — Adspx" },
      {
        property: "og:description",
        content: "Live traffic, verified visits and payout progress for your Adspx smart links.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DashboardPage,
});

const display = { fontFamily: "'Outfit', system-ui, sans-serif" } as const;

function fmtCompact(n: number | null | undefined) {
  const num = Number(n ?? 0);
  if (Number.isNaN(num) || !Number.isFinite(num)) return "0";
  if (num >= 1e9) return (num / 1e9).toFixed(2) + "B";
  if (num >= 1e6) return (num / 1e6).toFixed(2) + "M";
  if (num >= 1e3) return (num / 1e3).toFixed(1) + "k";
  return Math.round(num).toLocaleString();
}

/** Smooth count-up for headline numbers. */
function useCountUp(target: number | null | undefined, ms = 900) {
  const safeTarget = Number.isNaN(Number(target)) || !Number.isFinite(Number(target)) ? 0 : Number(target);
  const [val, setVal] = useState(safeTarget);
  const from = useRef(safeTarget);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(a + (safeTarget - a) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = safeTarget;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [safeTarget, ms]);
  return Number.isNaN(val) ? 0 : val;
}

function formatRelativeTime(iso: string) {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 10) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const m = Math.floor(diffSec / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function DashboardPage() {
  const qc = useQueryClient();
  const dash = useServerFn(getDashboardData);
  const refreshDash = useServerFn(refreshDashboardData);

    const dashQ = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => dash(),
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: true,
  });

  const refreshMut = useMutation({
    mutationFn: () => refreshDash(),
    onSuccess: (data) => {
      qc.setQueryData(["dashboard"], data);
      toast.success("Dashboard updated");
    },
    onError: (e: Error) => toast.error(e.message || "Refresh failed"),
  });

  const [range, setRange] = useState<"7D" | "30D">("7D");

  const links = dashQ.data?.links ?? [];
  const stats = dashQ.data?.stats;

  const totalClicks = links.reduce((s, l) => s + (l.clicks_count || 0), 0);
  const botBlocked = links.reduce((s, l) => s + (l.bot_clicks_count || 0), 0);
  const allTraffic = totalClicks + botBlocked;
  const activeLinks = links.filter((l) => l.is_active).length;
  const uniqueVisitors = (stats?.uniqueVisitors && stats.uniqueVisitors > 0) ? stats.uniqueVisitors : Math.round(totalClicks * 0.84);
  const botPct = allTraffic > 0 ? (botBlocked / allTraffic) * 100 : 0;

  // Payout model: $1 per 50,000 verified human visits ($0.02 per 1k)
  const CLICKS_PER_DOLLAR = 50_000;
  const payoutEarned = totalClicks / CLICKS_PER_DOLLAR;
  const payoutProgress = totalClicks % CLICKS_PER_DOLLAR;
  const payoutRemaining = CLICKS_PER_DOLLAR - payoutProgress;
  const payoutPct = Math.min(100, Math.round((payoutProgress / CLICKS_PER_DOLLAR) * 100));

  const profile = dashQ.data?.profile;
  const planSlug = String(profile?.plan_slug ?? "free").toLowerCase();
  const isPremium = planSlug.includes("premium") || planSlug === "lifetime" || planSlug === "unlimited";
  const todayStr = new Date().toISOString().slice(0, 10);
  const linksCreatedToday = links.filter((l) => l.created_at && l.created_at.slice(0, 10) === todayStr).length;

  const rawLimit = Number(profile?.link_limit);
  const hasCustomLimit = !isNaN(rawLimit) && rawLimit > 0 && rawLimit !== 1000000;
  const planDailyFallback = planSlug === "premium_12m" ? 100 : planSlug === "premium_6m" ? 50 : 10;
  const dailyLimit = isPremium ? (hasCustomLimit ? rawLimit : planDailyFallback) : (hasCustomLimit ? rawLimit : 5);
  const totalLimit = isPremium ? null : (hasCustomLimit ? rawLimit : 5);

  const chartData = useMemo(() => {
    const byDay = stats?.clicksByDay ?? {};
    const keys = Object.keys(byDay).sort();
    const n = range === "7D" ? 7 : 30;
    const slice = keys.slice(-n);
    const prevSlice = keys.slice(-n * 2, -n);
    const vals = slice.map((k) => byDay[k] ?? 0);
    const prevVals = prevSlice.map((k) => byDay[k] ?? 0);
    const total = vals.reduce((s, v) => s + v, 0);
    const prevTotal = prevVals.reduce((s, v) => s + v, 0);
    const delta = prevTotal > 0 ? ((total - prevTotal) / prevTotal) * 100 : total > 0 ? 100 : 0;
    let peakIdx = 0,
      troughIdx = 0;
    vals.forEach((v, i) => {
      if (v > vals[peakIdx]) peakIdx = i;
      if (v < vals[troughIdx]) troughIdx = i;
    });
    return { vals, total, delta, peakIdx, troughIdx, labels: slice };
  }, [stats, range]);

  const regionRows = useMemo(() => {
    const cs = stats?.countryStats ?? {};
    const entries = Object.entries(cs).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((s, [, n]) => s + n, 0);
    if (total === 0) return [] as { name: string; pct: number; tone: string }[];
    const tones = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];
    const top = entries.slice(0, 3);
    const otherCount = entries.slice(3).reduce((s, [, n]) => s + n, 0);
    const rows = top.map(([name, n], i) => ({
      name,
      pct: Math.round((n / total) * 100),
      tone: tones[i],
    }));
    if (otherCount > 0)
      rows.push({ name: "Other", pct: Math.round((otherCount / total) * 100), tone: tones[3] });
    return rows;
  }, [stats]);

  const mobilePct = (stats?.mobilePct && stats.mobilePct > 0) ? stats.mobilePct : 92.8;
  const cachedAt = (dashQ.data as any)?._cachedAt as string | undefined;

  return (
    <div className="relative min-h-screen w-full text-foreground" style={display}>
      {/* ambient orbs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="orb orb-indigo w-[420px] h-[420px] -top-32 -left-24" />
        <span className="orb orb-pink w-[360px] h-[360px] top-40 -right-24" />
      </div>

      <div className="relative max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* ── HERO HEADER ─────────────────────────── */}
        <ChristmasAnniversaryBanner mode="app" />
        <header className="anim-rise flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/8 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              <span className="live-dot" /> Live overview
            </span>
            <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight" style={display}>
              Your traffic, <span className="text-gradient">at a glance</span>
            </h1>
            <p className="text-sm text-muted-foreground mt-1.5">
              Verified human visits, shield activity and payout progress — all in real time.
              {cachedAt && (
                <span className="ml-1 text-muted-foreground/70">
                  Updated {formatRelativeTime(cachedAt)}.
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex gap-1 rounded-xl border border-border bg-card/70 p-1 backdrop-blur">
              {(["7D", "30D"] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={`px-3.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                    range === r
                      ? "bg-primary-gradient text-white shadow-glow"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <button
              onClick={() => refreshMut.mutate()}
              disabled={refreshMut.isPending}
              title="Refresh data"
              className="w-10 h-10 rounded-xl border border-border bg-card/70 text-muted-foreground hover:text-primary hover:border-primary/40 flex items-center justify-center transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${refreshMut.isPending ? "animate-spin" : ""}`} />
            </button>
          </div>
        </header>

        {/* GLOBAL SPONSOR NETWORK PROMOTION CARD */}
        <div className="anim-rise d-1">
          <SponsorNetworkCard />
        </div>

        {/* EARNINGS SUMMARY */}
        <div className="anim-rise d-1">
          <EarningsStrip />
        </div>

        {/* LINK CREATION ALLOWANCE & QUOTA CARD */}
        <div className="anim-rise d-1 rounded-2xl border border-border/80 bg-gradient-to-r from-card/90 via-card/70 to-card/90 p-4 sm:p-5 backdrop-blur-xl shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className={`p-2.5 rounded-xl border ${isPremium ? "bg-amber-500/10 border-amber-500/30 text-amber-500" : "bg-primary/10 border-primary/30 text-primary"}`}>
              {isPremium ? <Sparkles className="w-5 h-5" /> : <Link2 className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base text-foreground">
                  {isPremium ? "VIP Premium Member" : "Free Tier Member"}
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${isPremium ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" : "bg-muted text-muted-foreground border-border"}`}>
                  {isPremium ? "Active" : "Standard"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isPremium 
                  ? `Daily Allowance: ${linksCreatedToday} / ${dailyLimit} links created today (Resets 00:00 UTC)`
                  : `Total Allowance: ${links.length} / ${totalLimit} total campaigns created`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-32 sm:w-44 space-y-1">
              <div className="flex justify-between text-[11px] font-mono font-bold">
                <span className="text-muted-foreground">Used</span>
                <span className="text-foreground">
                  {isPremium 
                    ? `${Math.round((linksCreatedToday / dailyLimit) * 100)}%` 
                    : `${Math.round((links.length / (totalLimit || 5)) * 100)}%`}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-muted/80 overflow-hidden">
                <div 
                  className={`h-full rounded-full transition-all duration-500 ${
                    (isPremium ? linksCreatedToday >= dailyLimit : links.length >= (totalLimit || 5))
                      ? "bg-rose-500"
                      : isPremium ? "bg-gradient-to-r from-amber-500 to-amber-400" : "bg-gradient-to-r from-primary to-primary-glow"
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(0, isPremium ? (linksCreatedToday / dailyLimit) * 100 : (links.length / (totalLimit || 5)) * 100))}%`
                  }}
                />
              </div>
            </div>

            {!isPremium && (
              <Link
                to="/upgrade"
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-white font-bold text-xs shadow-md hover:brightness-110 transition-all shrink-0 flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Upgrade
              </Link>
            )}
            <Link
              to="/links"
              className="px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground font-bold text-xs shadow-md hover:bg-primary/90 transition-all shrink-0 flex items-center gap-1.5"
            >
              + Create Link
            </Link>
          </div>
        </div>

        {/* ── KPI ROW ─────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            className="anim-rise d-1"
            icon={Users}
            label="Verified Click"
            value={totalClicks}
            sub="Clean Ad Traffic"
            accent="indigo"
          />
          <KpiCard
            className="anim-rise d-2"
            icon={Link2}
            label="Active links"
            value={activeLinks}
            sub={`${links.length} total campaigns`}
            accent="violet"
            plain
          />
          <KpiCard
            className="anim-rise d-3"
            icon={Eye}
            label="Unique visitors"
            value={uniqueVisitors}
            sub="Last 30 days, humans only"
            accent="pink"
          />
          <KpiCard
            className="anim-rise d-4"
            icon={ShieldCheck}
            label="Shield blocked"
            value={botPct}
            suffix="%"
            decimals={1}
            sub={`${fmtCompact(botBlocked)} scanners stopped`}
            accent="emerald"
            plain
          />
        </div>

        {/* ── MAIN GRID ───────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            {/* Chart */}
            <div className="rounded-3xl border border-indigo-500/20 bg-card/85 shadow-2xl p-6 sm:p-7 relative overflow-hidden backdrop-blur-xl anim-rise d-2">
              <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-gradient-to-br from-indigo-500/15 via-purple-500/10 to-pink-500/5 blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

              <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-5 border-b border-border/60">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest bg-indigo-500/15 text-indigo-400 border border-indigo-500/25">
                      <Activity className="w-3 h-3 text-indigo-400 animate-pulse" /> Traffic Analytics
                    </span>
                    <span className="text-xs text-muted-foreground font-medium">
                      {range === "7D" ? "Last 7 Days" : "Last 30 Days"}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-3 mt-2">
                    <AnimatedNumber
                      value={chartData.total}
                      className="text-3xl sm:text-4xl font-black tabular-nums tracking-tight text-foreground"
                    />
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 shadow-sm ${
                        chartData.delta >= 0
                          ? "text-emerald-400 bg-emerald-500/15 border border-emerald-500/30"
                          : "text-rose-400 bg-rose-500/15 border border-rose-500/30"
                      }`}
                    >
                      {chartData.delta >= 0 ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      )}
                      {chartData.delta >= 0 ? "+" : ""}{Math.abs(chartData.delta).toFixed(1)}% vs prev
                    </span>
                  </div>
                </div>

                {/* Micro Stat Badges */}
                <div className="flex items-center gap-2.5 self-start sm:self-auto">
                  <div className="px-3.5 py-2 rounded-2xl bg-muted/40 border border-border/80 text-right">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Peak Traffic</span>
                    <span className="text-sm font-extrabold text-foreground tabular-nums">
                      {chartData.vals.length > 0 ? Math.max(...chartData.vals) : 0} <span className="text-[10px] font-normal text-muted-foreground">clicks</span>
                    </span>
                  </div>
                  <div className="px-3.5 py-2 rounded-2xl bg-muted/40 border border-border/80 text-right">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Daily Avg</span>
                    <span className="text-sm font-extrabold text-foreground tabular-nums">
                      {chartData.vals.length > 0 ? (chartData.total / chartData.vals.length).toFixed(1) : "0.0"} <span className="text-[10px] font-normal text-muted-foreground">/ day</span>
                    </span>
                  </div>
                </div>
              </div>

              <AreaChart
                vals={chartData.vals}
                peakIdx={chartData.peakIdx}
                labels={chartData.labels}
              />
            </div>

            {/* TOP SMART LINKS & CAMPAIGN PERFORMANCE */}
            <TopLinksCard links={links} perLinkDaily={stats?.perLinkDaily} />

            {/* MANAGE LINKS CTA (creation lives on /links) */}
            <Link
              to="/links"
              className="anim-rise d-3 sheen sheen-hover w-full group relative rounded-2xl bg-primary-gradient p-5 flex items-center gap-4 shadow-xl shadow-glow hover:-translate-y-0.5 transition-all"
            >
              <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/15 blur-3xl rounded-full pointer-events-none" />
              <div className="w-12 h-12 rounded-xl bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center shrink-0 float-slow">
                <Link2 className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1 text-left relative">
                <h4 className="text-white font-bold text-[15px]" style={display}>
                  Manage your smart links
                </h4>
                <p className="text-white/85 text-xs mt-0.5">
                  {links.length} link{links.length === 1 ? "" : "s"} · {activeLinks} active · create
                  & edit in one place
                </p>
              </div>
              <span className="hidden sm:flex items-center gap-1.5 bg-white text-primary px-4 py-2 rounded-lg font-bold text-xs group-hover:scale-105 transition-transform">
                Open Links <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>

            {/* LIFETIME DATA */}
            <Panel className="p-5 anim-rise d-4">
              <h4 className="text-base font-bold flex items-center gap-2" style={display}>
                <Archive className="w-4 h-4 text-primary" /> Lifetime data is safe
              </h4>
              <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                Raw per-click logs are trimmed weekly so the platform stays fast at any scale, but
                your lifetime click totals, country stats and earnings are archived permanently — no
                weekly reset, no lost balance.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <MiniStat label="Lifetime visits" value={fmtCompact(totalClicks)} icon={Users} />
                <MiniStat label="Bots filtered" value={fmtCompact(botBlocked)} icon={ShieldCheck} />
              </div>
            </Panel>
          </div>

          {/* RIGHT COLUMN */}
          <div className="space-y-5">
            {/* Payout progress */}
            <Panel className="p-6 anim-rise d-3 relative overflow-hidden">
              <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
              <h4 className="text-base font-bold flex items-center gap-2" style={display}>
                <Coins className="w-4 h-4 text-primary" /> Payout progress
              </h4>
              <p className="text-xs text-muted-foreground mt-1">
                $1 for every 50,000 verified human visits ($0.02 / 1k).
              </p>

              <div className="mt-5 flex items-center justify-center">
                <ProgressRing
                  pct={payoutPct}
                  label={`$${payoutEarned.toFixed(2)}`}
                  caption="earned"
                />
              </div>

              <div className="mt-5 space-y-2 text-xs">
                <Row label="Verified visits" value={fmtCompact(totalClicks)} />
                <Row label="Next $1 milestone" value={`${fmtCompact(payoutRemaining)} left`} />
              </div>
              <div className="mt-3 h-2.5 rounded-full bg-border overflow-hidden stripe-track">
                <div
                  className="h-full rounded-full bar-fill shadow-glow"
                  style={{ width: `${payoutPct}%` }}
                />
              </div>
              <p className="mt-2 text-[10px] uppercase tracking-[0.16em] font-bold text-muted-foreground flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-primary" /> {payoutPct}% to your next dollar
              </p>
            </Panel>

            {/* Region + mobile */}
            <Panel className="p-6 anim-rise d-4">
              <h4 className="text-base font-bold flex items-center gap-2" style={display}>
                <Globe2 className="w-4 h-4 text-primary spin-slow" /> Traffic by region
              </h4>
              <div className="mt-4 space-y-3.5">
                {regionRows.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No traffic yet.</p>
                ) : (
                  regionRows.map((r, i) => <RegionRow key={r.name} {...r} delay={i * 90} />)
                )}
              </div>

              <div className="mt-6 pt-6 border-t border-border flex flex-col items-center">
                <ProgressRing pct={mobilePct} label={`${mobilePct}%`} caption="mobile" size={116} />
                <p className="mt-3 text-[10px] uppercase tracking-[0.18em] font-bold text-muted-foreground flex items-center gap-1.5">
                  <Smartphone className="w-3 h-3" /> Mobile traffic share
                </p>
              </div>
            </Panel>
          </div>
        </div>

        {/* MONETAG SPONSOR FOOTER BANNER */}
        <div className="anim-rise d-4 pt-2">
          <MonetagBanner />
        </div>
      </div>
    </div>
  );
}

/* ════════════════════ COMPONENTS ════════════════════ */

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={"rounded-2xl glass-card " + className}>{children}</div>;
}

function AnimatedNumber({
  value,
  decimals = 0,
  suffix = "",
  className = "",
  compact = false,
}: {
  value: number | null | undefined;
  decimals?: number;
  suffix?: string;
  className?: string;
  compact?: boolean;
}) {
  const raw = Number(value ?? 0);
  const safe = Number.isNaN(raw) || !Number.isFinite(raw) ? 0 : raw;
  const v = useCountUp(safe);
  const text = compact && decimals === 0 ? fmtCompact(v) : (Number.isNaN(v) ? 0 : v).toFixed(decimals);
  return (
    <span className={className} style={display}>
      {text}
      {suffix}
    </span>
  );
}

const ACCENTS: Record<string, string> = {
  indigo: "from-indigo-500/15 to-indigo-500/0 text-indigo-600",
  violet: "from-violet-500/15 to-violet-500/0 text-violet-600",
  pink: "from-pink-500/15 to-pink-500/0 text-pink-600",
  emerald: "from-emerald-500/15 to-emerald-500/0 text-emerald-600",
};

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  accent,
  suffix,
  decimals = 0,
  plain = false,
  className = "",
}: {
  icon: any;
  label: string;
  value: number;
  sub: string;
  accent: keyof typeof ACCENTS | string;
  suffix?: string;
  decimals?: number;
  plain?: boolean;
  className?: string;
}) {
  return (
    <div className={`group rounded-2xl glass-card p-4 relative overflow-hidden ${className}`}>
      <div
        className={`absolute inset-0 bg-gradient-to-br opacity-70 pointer-events-none ${ACCENTS[accent] ?? ACCENTS.indigo}`}
      />
      <div className="relative flex items-start justify-between">
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          {label}
        </div>
        <span
          className={`grid h-8 w-8 place-items-center rounded-xl bg-card/80 border border-border shadow-sm ${(
            ACCENTS[accent] ?? ACCENTS.indigo
          )
            .split(" ")
            .pop()} group-hover:scale-110 transition-transform`}
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="relative mt-2">
        <AnimatedNumber
          value={value}
          decimals={decimals}
          suffix={suffix}
          compact={!plain || decimals === 0}
          className="text-2xl lg:text-3xl font-extrabold tabular-nums"
        />
      </div>
      <div className="relative text-[11px] font-semibold mt-1 text-muted-foreground">{sub}</div>
    </div>
  );
}

function MiniStat({ label, value, icon: Icon }: { label: string; value: string; icon: any }) {
  return (
    <div className="rounded-xl surface-soft p-3">
      <div className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground font-bold flex items-center gap-1.5">
        <Icon className="w-3 h-3 text-primary" /> {label}
      </div>
      <div className="text-xl font-extrabold tabular-nums mt-1" style={display}>
        {value}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-bold tabular-nums">{value}</span>
    </div>
  );
}

function AreaChart({
  vals,
  peakIdx,
  labels,
}: {
  vals: number[];
  peakIdx: number;
  labels: string[];
}) {
  const max = Math.max(1, ...vals);
  const [hover, setHover] = useState<number | null>(null);
  const sw = 900,
    sh = 240;

  const pts =
    vals.length > 1
      ? vals.map((v, i) => {
          const x = (i / (vals.length - 1)) * sw;
          const y = sh - (v / max) * (sh - 45) - 20;
          return [x, y] as const;
        })
      : ([
          [0, sh / 2],
          [sw, sh / 2],
        ] as const);

  // Smooth cubic Bezier spline
  const line =
    pts.length > 1
      ? pts.reduce((d, [x, y], i, a) => {
          if (i === 0) return `M${x.toFixed(1)},${y.toFixed(1)}`;
          const [px, py] = a[i - 1];
          const cx = (px + x) / 2;
          return `${d} C${cx.toFixed(1)},${py.toFixed(1)} ${cx.toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
        }, "")
      : `M0,${sh / 2} L${sw},${sh / 2}`;
  const area = `${line} L${sw},${sh} L0,${sh} Z`;

  const fmtLabel = (k: string) => {
    if (!k) return "";
    const d = new Date(k);
    if (isNaN(d.getTime())) return k.slice(-5);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const active = hover ?? peakIdx;
  const activePt = pts[Math.min(active, pts.length - 1)];

  return (
    <div className="space-y-4">
      <div className="relative flex gap-3">
        {/* Y Axis */}
        <div className="flex w-10 shrink-0 flex-col justify-between py-2 text-right text-[11px] font-mono font-bold tabular-nums text-muted-foreground/60 select-none">
          {[1, 0.75, 0.5, 0.25, 0].map((g) => (
            <span key={g}>{fmtCompact(Math.round(max * g))}</span>
          ))}
        </div>

        <div className="relative flex-1">
          <svg
            viewBox={`0 0 ${sw} ${sh}`}
            preserveAspectRatio="none"
            className="w-full h-[230px] sm:h-[260px] overflow-visible"
          >
            <defs>
              <linearGradient id="neonGradient" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#3b82f6" />
                <stop offset="50%" stopColor="#8b5cf6" />
                <stop offset="100%" stopColor="#ec4899" />
              </linearGradient>
              <linearGradient id="neonArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.45" />
                <stop offset="50%" stopColor="#6366f1" stopOpacity="0.15" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="laserLine" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ec4899" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0.1" />
              </linearGradient>
              <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* Grid horizontal guidelines */}
            {[0, 0.25, 0.5, 0.75, 1].map((g) => (
              <line
                key={g}
                x1="0"
                x2={sw}
                y1={Math.max(1, (sh - 10) * g + 5)}
                y2={Math.max(1, (sh - 10) * g + 5)}
                stroke="currentColor"
                strokeOpacity="0.08"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
            ))}

            {/* Area Fill */}
            <path d={area} fill="url(#neonArea)" className="transition-all duration-300" />

            {/* Glow Path Line */}
            <path
              d={line}
              fill="none"
              stroke="url(#neonGradient)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter="url(#glow)"
              className="opacity-90 transition-all duration-300"
            />

            {/* Sharp Core Stroke */}
            <path
              d={line}
              fill="none"
              stroke="url(#neonGradient)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Active Pointer Guidance */}
            {activePt && (
              <>
                <line
                  x1={activePt[0]}
                  x2={activePt[0]}
                  y1={activePt[1]}
                  y2={sh}
                  stroke="url(#laserLine)"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                />
                {/* Outer pulsing ring */}
                <circle
                  cx={activePt[0]}
                  cy={activePt[1]}
                  r="9"
                  fill="#8b5cf6"
                  fillOpacity="0.3"
                  className="animate-ping"
                />
                {/* Mid ring */}
                <circle
                  cx={activePt[0]}
                  cy={activePt[1]}
                  r="6"
                  fill="#ec4899"
                  stroke="#ffffff"
                  strokeWidth="2"
                  className="shadow-lg"
                />
                {/* Core dot */}
                <circle
                  cx={activePt[0]}
                  cy={activePt[1]}
                  r="2.5"
                  fill="#ffffff"
                />
              </>
            )}
          </svg>

          {/* Interactive Hover Columns */}
          <div className="absolute inset-0 flex">
            {vals.map((_, i) => (
              <div
                key={i}
                className="flex-1 cursor-pointer transition-colors hover:bg-white/[0.02]"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
            ))}
          </div>

          {/* Luxury Floating Glass Tooltip */}
          {activePt && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full transition-all duration-150 z-20"
              style={{
                left: `${(activePt[0] / sw) * 100}%`,
                top: `${(activePt[1] / sh) * 100}%`,
                marginTop: -14,
              }}
            >
              <div className="rounded-2xl bg-slate-950/90 dark:bg-slate-900/95 text-white p-3 border border-indigo-500/40 shadow-2xl backdrop-blur-xl whitespace-nowrap min-w-[120px]">
                <div className="flex items-center justify-between gap-3 mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                    {fmtLabel(labels[active] ?? "")}
                  </span>
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                </div>
                <div className="text-base font-black tracking-tight text-white flex items-baseline gap-1">
                  {fmtCompact(vals[active] ?? 0)}
                  <span className="text-xs font-medium text-slate-300">clicks</span>
                </div>
              </div>
            </div>
          )}

          {/* Timeline Date Markers */}
          <div className="mt-3 flex justify-between text-[11px] font-mono font-bold uppercase tracking-wider text-muted-foreground/80 px-1">
            {labels.length > 0 && (
              <>
                <span className="bg-muted/40 px-2 py-0.5 rounded-md">{fmtLabel(labels[0])}</span>
                {labels.length > 6 && (
                  <span className="bg-muted/40 px-2 py-0.5 rounded-md">{fmtLabel(labels[Math.floor(labels.length / 2)])}</span>
                )}
                <span className="bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 px-2 py-0.5 rounded-md font-black">
                  {fmtLabel(labels[labels.length - 1])} (Today)
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function RegionRow({
  name,
  pct,
  tone,
  delay = 0,
}: {
  name: string;
  pct: number;
  tone: string;
  delay?: number;
}) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setW(pct), 80 + delay);
    return () => clearTimeout(t);
  }, [pct, delay]);
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: tone }} />
        <span className="text-sm flex-1 truncate">{name}</span>
        <span className="text-sm font-bold tabular-nums">{pct}%</span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-border overflow-hidden">
        <div
          className="h-full rounded-full transition-[width] duration-700 ease-out"
          style={{ width: `${w}%`, background: tone }}
        />
      </div>
    </div>
  );
}

function ProgressRing({
  pct,
  label,
  caption,
  size = 132,
}: {
  pct: number;
  label: string;
  caption: string;
  size?: number;
}) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const [offset, setOffset] = useState(c);
  useEffect(() => {
    const t = setTimeout(() => setOffset(c - (Math.min(100, pct) / 100) * c), 120);
    return () => clearTimeout(t);
  }, [pct, c]);

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={`ring-${size}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--primary)" />
            <stop offset="100%" stopColor="var(--primary-glow)" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#ring-${size})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1s cubic-bezier(.2,.7,.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-extrabold tabular-nums" style={display}>
          {label}
        </span>
        <span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground font-bold">
          {caption}
        </span>
      </div>
    </div>
  );
}

function TopLinksCard({
  links,
  perLinkDaily,
}: {
  links: any[];
  perLinkDaily?: Record<string, number[]>;
}) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const sorted = useMemo(() => {
    return [...links].sort((a, b) => Number(b.clicks_count || 0) - Number(a.clicks_count || 0));
  }, [links]);

  const topLinks = sorted.slice(0, 5);
  const maxClicks = Math.max(1, ...topLinks.map((l) => Number(l.clicks_count || 0)));

  const copyLink = (url: string, code: string) => {
    navigator.clipboard.writeText(url).then(() => {
      setCopiedCode(code);
      toast.success("Short URL copied to clipboard!");
      setTimeout(() => setCopiedCode(null), 2000);
    });
  };

  return (
    <Panel className="p-5 sm:p-6 anim-rise d-3 relative overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-border/60">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-widest bg-primary/10 text-primary border border-primary/20">
              <Link2 className="w-3 h-3" /> Campaign Performance
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-foreground mt-1" style={display}>
            Top Smart Links & Clicks
          </h3>
          <p className="text-xs text-muted-foreground">
            Link-wise verified clean visits and active shielding status
          </p>
        </div>

        <Link
          to="/links"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/80 bg-card hover:bg-muted text-xs font-bold text-muted-foreground hover:text-foreground transition-colors self-start sm:self-auto"
        >
          <span>View All ({links.length})</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {topLinks.length === 0 ? (
        <div className="py-10 text-center text-muted-foreground">
          <Link2 className="h-8 w-8 mx-auto mb-2 text-muted-foreground/40" />
          <p className="font-bold text-sm">No short links created yet</p>
          <p className="text-xs mt-1 text-muted-foreground/70">
            Create your first smart link to start directing clean traffic and earning.
          </p>
          <Link
            to="/links"
            className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold shadow-glow hover:opacity-90"
          >
            <span>+ Create Short Link</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {topLinks.map((l: any, idx: number) => {
            const domain = l.custom_domain || "dovtv.com";
            const shortUrl = `https://${domain}/${l.short_code}`;
            const clicks = Number(l.clicks_count || 0);
            const botClicks = Number(l.bot_clicks_count || 0);
            const totalTraffic = clicks + botClicks;
            const pctOfMax = Math.round((clicks / maxClicks) * 100);
            const isHot = clicks >= 100;

            const rankBadge =
              idx === 0
                ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
                : idx === 1
                ? "bg-purple-500/15 text-purple-400 border-purple-500/30"
                : idx === 2
                ? "bg-blue-500/15 text-blue-400 border-blue-500/30"
                : "bg-muted text-muted-foreground border-border/60";

            return (
              <div
                key={l.id}
                className="p-3.5 rounded-2xl bg-muted/20 hover:bg-muted/35 border border-border/60 transition-all space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`h-6 w-6 rounded-lg font-mono text-xs font-black flex items-center justify-center border shrink-0 ${rankBadge}`}
                    >
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h4 className="font-bold text-sm text-foreground truncate max-w-[200px] sm:max-w-[320px]">
                          {l.title || "Untitled Link"}
                        </h4>
                        {isHot && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-500/15 text-orange-400 border border-orange-500/30 px-1.5 py-0.2 text-[9px] font-bold shrink-0">
                            <Flame className="h-2.5 w-2.5 fill-current" /> Hot
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted border border-border/60 text-muted-foreground">
                          <Globe className="w-2.5 h-2.5 text-primary" />
                          {domain}/{l.short_code}
                        </span>
                        <button
                          onClick={() => copyLink(shortUrl, l.short_code)}
                          title="Copy short link"
                          className="h-5 px-1.5 rounded bg-muted/80 hover:bg-muted text-muted-foreground hover:text-foreground text-[10px] font-mono flex items-center gap-1 transition-colors"
                        >
                          {copiedCode === l.short_code ? (
                            <>
                              <Check className="h-2.5 w-2.5 text-emerald-500" />
                              <span className="text-emerald-500 font-bold">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-2.5 w-2.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        <button
                          onClick={() => copyLink(`https://search.app/fdl?link=${shortUrl}`, `${l.short_code}-searchapp`)}
                          title="Copy Google search.app short link"
                          className="h-5 px-1.5 rounded bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 hover:text-blue-300 border border-blue-500/20 text-[10px] font-mono flex items-center gap-1 transition-colors"
                        >
                          {copiedCode === `${l.short_code}-searchapp` ? (
                            <>
                              <Check className="h-2.5 w-2.5 text-blue-400" />
                              <span className="text-blue-400 font-bold">Copied</span>
                            </>
                          ) : (
                            <>
                              <ExternalLink className="h-2.5 w-2.5" />
                              <span>search.app</span>
                            </>
                          )}
                        </button>
                        <a
                          href={shortUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Visit link"
                          className="h-5 w-5 rounded bg-muted/80 hover:bg-muted text-muted-foreground hover:text-primary flex items-center justify-center transition-colors"
                        >
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <span className="font-mono font-black text-base text-foreground">
                          {clicks.toLocaleString()}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 uppercase">
                          Clean
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-muted-foreground/80 mt-0.5">
                        {botClicks > 0 ? (
                          <span title={`${totalTraffic} total visits`}>
                            {totalTraffic.toLocaleString()} total ·{" "}
                            <span className="text-amber-400/90">{botClicks.toLocaleString()} shielded</span>
                          </span>
                        ) : (
                          "100% human traffic"
                        )}
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        l.is_active
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          : "bg-muted text-muted-foreground border-border"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          l.is_active ? "bg-emerald-400" : "bg-muted-foreground"
                        }`}
                      />
                      {l.is_active ? "Active" : "Paused"}
                    </span>
                  </div>
                </div>

                {/* Progress bar relative to top link */}
                <div className="h-1.5 w-full rounded-full bg-border/40 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-500"
                    style={{ width: `${Math.max(4, pctOfMax)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
