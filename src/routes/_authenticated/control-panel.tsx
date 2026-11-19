import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { GoogleGIcon } from "@/components/GoogleGIcon";
import {
  Users,
  Link2,
  MousePointerClick,
  Sparkles,
  Settings2,
  ShieldCheck,
  CreditCard,
  Bot,
  Target,
  Zap,
  Flame,
  Calendar,
  DollarSign,
  TrendingUp,
  Globe,
  Package,
  Ban,
  RotateCcw,
  Trash2,
  Plus,
  Search,
  X,
  Eye,
  Check,
  Star,
  RefreshCw,
  LifeBuoy,
  Megaphone,
  MessageCircle,
  Send,
  Power,
  PowerOff,
  Clock,
  CheckCircle2,
  Crown,
  Gift,
  AlertTriangle,
  Info,
  Rocket,
  Trophy,
  KeyRound,
  LayoutDashboard,
  Radar,
  Server,
  Wrench,
  Inbox,
  Activity,
  ShieldAlert,
  Tag,
  Percent,
  XCircle,
  Pause,
  Play,
  ChevronDown,
  ChevronUp,
  Pencil,
  ExternalLink,
  UserX,
  Loader2,
  AlertCircle,
  Copy,
  ArrowRight,
  Share2,
  Key,
} from "lucide-react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import {
  adminListPromoCodes,
  adminCreatePromoCode,
  adminDeletePromoCode,
  adminTogglePromoCode,
  adminBulkGeneratePromoCodes,
  type PromoCode,
} from "@/lib/promo-codes.functions";
import {
  adminStats,
  adminListUsers,
  adminListPayments,
  adminSyncNowPaymentsTransaction,
  adminDecideUpgradeRequest,
  adminBanUser,
  adminBulkBan,
  adminResetUserQuota,
  adminBulkSetPlan,
  adminListPackages,
  adminSetUserPlan,
  adminSetUserLinkLimit,
  adminBulkSetLinkLimit,
  adminClicksTimeseries,
  adminTopCountries,
  adminTopUsers,
  adminListLinks,
  adminToggleLink,
  adminUpdateLink,
  adminDeleteLink,
  adminListBotRules,
  adminUpsertBotRule,
  adminDeleteBotRule,
  adminListCloakingRules,
  adminUpsertCloakingRule,
  adminDeleteCloakingRule,
  adminListCountryTiers,
  adminUpsertCountryTier,
  adminDeleteCountryTier,
  adminUserDetail,
  adminImpersonate,
  adminFixUnlimitedMonthly,
  adminListErrors,
  adminErrorStats,
  adminResolveError,
  adminDeleteError,
  adminClearResolvedErrors,
  adminGetInactiveUsers,
  adminGetDormantUsers,
  adminGet15DaysInactiveStatus,
  adminPurge15DaysInactive,
  adminRunMaintenance,
  adminDeleteUsers,
  adminTrafficSnapshot,
  adminLiveTrafficStream,
  adminGetPurgeStatus,
  adminPurgeBatch,
  adminResetAllClicks,
  adminTestQuotaSync,
  adminQuotaSyncStatus,
  adminListUserCustomDomains,
  adminDeleteUserCustomDomain,
  adminVerifyUserCustomDomain,
} from "@/lib/admin.functions";
import {
  adminTraceRedirect,
  adminRegisterInhouseGoogleLink,
  adminGetGoogleLinksState,
  adminDeleteGoogleLink,
  adminUpdateGoogleLink,
  adminGenerateAutoGoogleShort,
  adminVerifyAndPairGoogleToken,
  verifyGoogleTokenLiveFn,
  getGoogleTokenPoolStatsFn,
  addTokensToPoolFn,
  clearTokenPoolFn,
  type TraceResult,
  type HopDetail,
  type StoredGoogleLink,
} from "@/lib/google-link.functions";
import { startImpersonation } from "@/lib/impersonation";
import { getAppSettings, updateAppSettings } from "@/lib/app-settings.functions";
import {
  listShortenerDomains,
  addShortenerDomain,
  verifyShortenerDomain,
  setPrimaryShortenerDomain,
  toggleShortenerDomainActive,
  deleteShortenerDomain,
} from "@/lib/shortener-domains.functions";
import {
  adminListWithdrawals,
  adminApproveWithdrawal,
  adminRejectWithdrawal,
} from "@/lib/earnings.functions";
import {
  getSupportStatus,
  toggleSupport,
  adminListTickets,
  adminReplyTicket,
  adminCloseTicket,
  adminDeleteTicket,
} from "@/lib/support.functions";
import {
  adminListBroadcasts,
  adminCreateBroadcast,
  adminToggleBroadcast,
  adminDeleteBroadcast,
} from "@/lib/broadcasts.functions";
import { BroadcastMarkdown } from "@/components/broadcast-markdown";
import {
  listMonitoredDomains,
  addMonitoredDomain,
  toggleMonitoredDomain,
  deleteMonitoredDomain,
  syncOfferDomainsFromLinks,
  scanMonitoredDomain,
  scanAllMonitoredDomains,
} from "@/lib/domain-monitor.functions";
import { LeakMonitorTab } from "@/components/leak-monitor-tab";

export const Route = createFileRoute("/_authenticated/control-panel")({
  head: () => ({ meta: [{ title: "Control Panel — Adspx" }] }),
  component: AdminPage,
});

const font = { fontFamily: "'Outfit', system-ui, sans-serif" } as const;
const PIE_COLORS = [
  "var(--primary)",
  "var(--primary-glow)",
  "var(--border)",
  "var(--muted-foreground)",
  "var(--border)",
  "var(--foreground)",
  "var(--muted-foreground)",
  "var(--muted-foreground)",
];

function AdminPage() {
  const navigate = useNavigate();
  const [adminChecked, setAdminChecked] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [tab, setTab] = useState("overview");

  useEffect(() => {
    let mounted = true;
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;
      if (!user) {
        navigate({ to: "/sx-vault-9k2m7x" });
        return;
      }
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (!mounted) return;
      if (!data) {
        navigate({ to: "/dashboard" });
        return;
      }
      setAdminEmail(user.email ?? "");
      setAdminChecked(true);
    })();
    return () => {
      mounted = false;
    };
  }, [navigate]);

  if (!adminChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--muted)] text-[var(--muted-foreground)] text-sm">
        Loading…
      </div>
    );
  }

  return (
    <div
      className="relative min-h-screen bg-[var(--muted)] text-[var(--muted-foreground)]"
      style={font}
    >
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <span className="orb orb-indigo w-[520px] h-[520px] -top-40 -left-32" />
        <span className="orb orb-pink w-[420px] h-[420px] bottom-0 -right-24" />
      </div>

      <div className="relative z-10 mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10 py-6 sm:py-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          <AdminNav tab={tab} setTab={setTab} adminEmail={adminEmail} />

          <div className="min-w-0 flex-1 space-y-6">
            <Header />
            <Tabs value={tab} onValueChange={setTab} className="w-full">
              <TabsContent value="overview">
                {tab === "overview" && <OverviewTab />}
              </TabsContent>
              <TabsContent value="users">
                {tab === "users" && <UsersTab />}
              </TabsContent>
              <TabsContent value="payments">
                {tab === "payments" && <PaymentsTab />}
              </TabsContent>
              <TabsContent value="promos">
                {tab === "promos" && <PromoCodesTab />}
              </TabsContent>
              <TabsContent value="links">
                {tab === "links" && <LinksTab />}
              </TabsContent>
              <TabsContent value="withdrawals">
                {tab === "withdrawals" && <WithdrawalsTab />}
              </TabsContent>
              <TabsContent value="traffic">
                {tab === "traffic" && <TrafficTab />}
              </TabsContent>
              <TabsContent value="domains">
                {tab === "domains" && <DomainsTab />}
              </TabsContent>
              <TabsContent value="user_domains">
                {tab === "user_domains" && <UserDomainsTab />}
              </TabsContent>
              <TabsContent value="leaks">
                {tab === "leaks" && <LeakMonitorTab />}
              </TabsContent>
              <TabsContent value="support">
                {tab === "support" && <SupportTab />}
              </TabsContent>
              <TabsContent value="broadcasts">
                {tab === "broadcasts" && <BroadcastsTab />}
              </TabsContent>
              <TabsContent value="errors">
                {tab === "errors" && <ErrorsTab />}
              </TabsContent>
              <TabsContent value="maintenance">
                {tab === "maintenance" && <MaintenanceTab />}
              </TabsContent>
              <TabsContent value="google_links">
                {tab === "google_links" && <GoogleLinksTab />}
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </div>
  );
}

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ value: string; label: string; icon: any }>;
}> = [
  {
    label: "Growth & Cloaking Labs",
    items: [
      { value: "google_links", label: "Google Shorts", icon: GoogleGIcon },
    ],
  },
  {
    label: "Insights",
    items: [
      { value: "overview", label: "Overview", icon: LayoutDashboard },
      { value: "traffic", label: "Traffic Live", icon: Activity },
      { value: "leaks", label: "Leak Monitor", icon: Radar },
    ],
  },
  {
    label: "Monetize & Users",
    items: [
      { value: "users", label: "Users", icon: Users },
      { value: "payments", label: "Payments & Plans", icon: CreditCard },
      { value: "promos", label: "Promo Coupons", icon: Tag },
      { value: "withdrawals", label: "Withdrawals", icon: DollarSign },
      { value: "links", label: "Link Inventory", icon: Link2 },
    ],
  },
  {
    label: "Infrastructure",
    items: [
      { value: "domains", label: "System Domains", icon: Globe },
      { value: "user_domains", label: "User Domains", icon: Server },
      { value: "errors", label: "System Errors", icon: ShieldAlert },
      { value: "maintenance", label: "Maintenance", icon: Wrench },
    ],
  },
  {
    label: "Communication",
    items: [
      { value: "support", label: "Support Tickets", icon: Inbox },
      { value: "broadcasts", label: "Broadcasts", icon: Megaphone },
    ],
  },
];

function AdminNav({
  tab,
  setTab,
  adminEmail,
}: {
  tab: string;
  setTab: (v: string) => void;
  adminEmail: string;
}) {
  return (
    <aside className="lg:sticky lg:top-4 w-full lg:w-64 shrink-0 rounded-2xl border border-border/80 bg-card/80 backdrop-blur-xl p-3 shadow-lg">
      <div className="mb-3 flex items-center gap-2.5 rounded-xl border border-border bg-card/70 px-3 py-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          <ShieldCheck className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0">
          <div className="truncate text-xs font-bold text-[var(--foreground)]">
            {adminEmail || "Admin"}
          </div>
          <div className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-primary">
            Administrator
          </div>
        </div>
      </div>
      <nav className="space-y-3">
        {NAV_GROUPS.map((g) => (
          <div key={g.label}>
            <div className="px-2 pb-1 text-[9px] font-extrabold uppercase tracking-[0.18em] text-muted-foreground/70">
              {g.label}
            </div>
            <div className="space-y-1">
              {g.items.map((it) => {
                const active = tab === it.value;
                return (
                  <button
                    key={it.value}
                    type="button"
                    onClick={() => setTab(it.value)}
                    style={active ? { backgroundImage: "var(--gradient-primary)" } : undefined}
                    className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                      active
                        ? "border-primary/30 text-primary-foreground shadow-glow"
                        : "border-transparent text-muted-foreground hover:border-border hover:bg-muted/60 hover:text-foreground"
                    }`}
                  >
                    <it.icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{it.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}

function Header() {
  const statsFn = useServerFn(adminStats);
  const { data: s } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => statsFn(),
    staleTime: 60_000,
  });

  const chips = [
    { icon: Users, label: "Users", value: (s?.users ?? 0).toLocaleString() },
    { icon: Link2, label: "Links", value: (s?.links ?? 0).toLocaleString() },
    { icon: MousePointerClick, label: "Clicks", value: (s?.clicks ?? 0).toLocaleString() },
    { icon: Bot, label: "Bots blocked", value: (s?.bots ?? 0).toLocaleString() },
  ];

  return (
    <header className="anim-rise relative overflow-hidden rounded-3xl border border-border/80 bg-card/70 backdrop-blur-xl p-6 sm:p-8 shadow-xl">
      <div className="pointer-events-none absolute -top-16 -right-10 h-56 w-56 rounded-full bg-primary/15 blur-3xl" />
      <div className="relative flex flex-wrap items-end justify-between gap-6">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/8 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-primary">
            <span className="live-dot" /> Admin · live
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--foreground)]">
            Control <span className="text-gradient">Panel</span>
          </h1>
          <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
            Users, links, traffic routing, payouts and platform health — one console.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {chips.map((c) => (
            <div key={c.label} className="rounded-xl border border-border bg-card/70 px-3 py-2">
              <div className="flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">
                <c.icon className="h-3 w-3 text-primary" /> {c.label}
              </div>
              <div className="mt-0.5 text-lg font-extrabold tabular-nums text-[var(--foreground)]">
                {c.value}
              </div>
            </div>
          ))}
        </div>
      </div>
    </header>
  );
}

// ===================== OVERVIEW =====================
function OverviewTab() {
  const statsFn = useServerFn(adminStats);
  const tsFn = useServerFn(adminClicksTimeseries);
  const ctyFn = useServerFn(adminTopCountries);
  const topUsersFn = useServerFn(adminTopUsers);
  const stats = useQuery({ queryKey: ["admin-stats"], queryFn: () => statsFn(), staleTime: 60_000 });
  const ts = useQuery({ queryKey: ["admin-ts"], queryFn: () => tsFn(), staleTime: 60_000 });
  const cty = useQuery({ queryKey: ["admin-cty"], queryFn: () => ctyFn(), staleTime: 60_000 });
  const top = useQuery({ queryKey: ["admin-top-users"], queryFn: () => topUsersFn(), staleTime: 60_000 });

  const s = stats.data;
  const botPct = s && s.clicks ? ((s.bots / s.clicks) * 100).toFixed(1) : "0";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi
          icon={Users}
          label="Users"
          value={s?.users ?? "…"}
          sub={`${(s as any)?.premium_users ?? 0} premium · ${s?.banned_users ?? 0} banned`}
        />
        <Kpi
          icon={Link2}
          label="Links"
          value={s?.links ?? "…"}
          sub={`${s?.active_links ?? 0} active`}
        />
        <Kpi
          icon={MousePointerClick}
          label="Total clicks"
          value={(s?.clicks ?? 0).toLocaleString()}
          sub={`${botPct}% bots`}
        />
        <Kpi
          icon={DollarSign}
          label="MRR (30d)"
          value={`$${(s?.mrr_30d ?? 0).toFixed(2)}`}
          sub={`$${(s?.total_revenue ?? 0).toFixed(2)} total · ${(s as any)?.premium_users ?? 0} active subs`}
          accent
        />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi
          icon={Zap}
          label="Ours rotations"
          value={(s?.ours ?? 0).toLocaleString()}
          sub="Quota + Injection"
        />
        <Kpi
          icon={Target}
          label="Offer clicks"
          value={(s?.offer ?? 0).toLocaleString()}
          sub="User destinations"
        />
        <Kpi
          icon={Bot}
          label="Bots blocked"
          value={(s?.bots ?? 0).toLocaleString()}
          sub="Shield active"
        />
        <Kpi
          icon={Calendar}
          label="Today ours/total"
          value={`${(s?.today_ours ?? 0).toLocaleString()} / ${(s?.today_total ?? 0).toLocaleString()}`}
          sub="Target: 100 per 1k (10%)"
          accent
        />
      </div>

      <Panel
        icon={TrendingUp}
        title="Clicks · last 14 days"
        subtitle="Daily breakdown of routing & bot traffic"
      >
        <div className="h-72">
          <ResponsiveContainer>
            <LineChart data={ts.data ?? []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
              <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
              <Tooltip
                contentStyle={{
                  background: "#fff",
                  border: "1px solid var(--border)",
                  borderRadius: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="total" stroke="var(--primary)" strokeWidth={2} />
              <Line type="monotone" dataKey="ours" stroke="var(--primary-glow)" strokeWidth={2} />
              <Line type="monotone" dataKey="offer" stroke="var(--foreground)" strokeWidth={2} />
              <Line
                type="monotone"
                dataKey="bots"
                stroke="var(--muted-foreground)"
                strokeWidth={2}
                strokeDasharray="4 4"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* 7-Day Performance & Traffic Intelligence Breakdown */}
      <Panel
        icon={Calendar}
        title="Weekly Performance Breakdown (Last 7 Days)"
        subtitle="Daily breakdown of total clicks, human offer delivery, platform rotations, and filter rates"
      >
        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[10px] font-bold uppercase tracking-widest text-[var(--muted-foreground)]">
                <th className="px-3 py-3 text-left">Date</th>
                <th className="px-3 py-3 text-center">Total Volume</th>
                <th className="px-3 py-3 text-center">Human (Offer 95%)</th>
                <th className="px-3 py-3 text-center">Platform (Ours 5%)</th>
                <th className="px-3 py-3 text-center">Bots Blocked</th>
                <th className="px-3 py-3 text-center">Human Pass Rate</th>
                <th className="px-3 py-3 text-right">Platform Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {((ts.data ?? []).slice(-7).reverse()).map((row: any) => {
                const total = Number(row.total || 0);
                const offer = Number(row.offer || 0);
                const ours = Number(row.ours || 0);
                const bots = Number(row.bots || 0);
                const humanTotal = offer + ours;
                const passRate = total > 0 ? ((humanTotal / total) * 100).toFixed(1) : "0.0";
                const oursPct = humanTotal > 0 ? ((ours / humanTotal) * 100).toFixed(1) : "0.0";
                const isToday = row.date === new Date().toISOString().slice(0, 10);

                return (
                  <tr key={row.date} className="hover:bg-muted/30 transition-colors">
                    <Td className="font-bold text-xs">
                      <div className="flex items-center gap-1.5">
                        <span>{row.date}</span>
                        {isToday && (
                          <span className="text-[9.5px] font-extrabold px-1.5 py-0.2 rounded bg-primary/10 text-primary border border-primary/20">
                            Today
                          </span>
                        )}
                      </div>
                    </Td>
                    <Td className="text-center font-mono font-bold text-foreground">{total.toLocaleString()}</Td>
                    <Td className="text-center font-mono text-emerald-500 font-bold">{offer.toLocaleString()}</Td>
                    <Td className="text-center font-mono text-primary font-bold">{ours.toLocaleString()}</Td>
                    <Td className="text-center font-mono text-muted-foreground">{bots.toLocaleString()}</Td>
                    <Td className="text-center">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        {passRate}%
                      </span>
                    </Td>
                    <Td className="text-right font-mono font-bold text-xs text-foreground">
                      {oursPct}%
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid lg:grid-cols-2 gap-6">
        <Panel icon={Globe} title="Top countries · 7d">
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={cty.data ?? []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis type="number" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                <YAxis
                  dataKey="country"
                  type="category"
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  width={50}
                />
                <Tooltip
                  contentStyle={{
                    background: "#fff",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                  }}
                />
                <Bar dataKey="count" fill="var(--primary)" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel icon={Users} title="Top users · by clicks">
          <div className="space-y-2">
            {(top.data ?? []).map((u, i) => (
              <div
                key={u.id}
                className="flex items-center justify-between p-2 rounded-lg bg-card/60 border border-[var(--border)]"
              >
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[var(--primary)] to-[var(--primary-glow)] text-primary-foreground text-xs font-bold flex items-center justify-center">
                    {i + 1}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[var(--foreground)]">{u.email}</div>
                    <div className="text-[10px] uppercase font-bold text-[var(--muted-foreground)]">
                      {u.plan_slug}
                    </div>
                  </div>
                </div>
                <span className="font-bold text-[var(--primary)]">
                  {(u.clicks_used ?? 0).toLocaleString()}
                </span>
              </div>
            ))}
            {!top.data?.length && (
              <div className="text-sm text-[var(--muted-foreground)] p-4 text-center">
                No data yet.
              </div>
            )}
          </div>
        </Panel>
      </div>

      <Panel icon={Bot} title="Bot vs Human · all-time">
        <div className="h-64">
          <ResponsiveContainer>
            <PieChart>
              <Pie
                data={[
                  { name: "Human (ours)", value: s?.ours ?? 0 },
                  { name: "Human (offer)", value: s?.offer ?? 0 },
                  { name: "Bots", value: s?.bots ?? 0 },
                ]}
                cx="50%"
                cy="50%"
                outerRadius={90}
                dataKey="value"
                label
              >
                {PIE_COLORS.slice(0, 3).map((c, i) => (
                  <Cell key={i} fill={c} />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </div>
  );
}

// ===================== PAYMENTS & UPGRADES TAB =====================
function PaymentsTab() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListPayments);
  const decideFn = useServerFn(adminDecideUpgradeRequest);
  const paymentsQuery = useQuery({
    queryKey: ["admin-payments"],
    queryFn: () => listFn(),
  });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const syncTxFn = useServerFn(adminSyncNowPaymentsTransaction);
  const syncTxMut = useMutation({
    mutationFn: (v: { request_id?: string; payment_id?: string }) => syncTxFn({ data: v }),
    onSuccess: (res: any) => {
      toast.success(res.message || "Transaction synced!");
      qc.invalidateQueries({ queryKey: ["admin-payments"] });
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (e: Error) => toast.error(e.message || "Failed to sync NOWPayments transaction"),
  });

  const decideMut = useMutation({
    mutationFn: (v: { id: string; decision: "approve" | "reject" }) => decideFn({ data: v }),
    onSuccess: (_, vars) => {
      toast.success(vars.decision === "approve" ? "Upgrade approved & activated!" : "Upgrade request rejected");
      qc.invalidateQueries({ queryKey: ["admin-payments"] });
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const items = paymentsQuery.data ?? [];

  const stats = useMemo(() => {
    let totalRevenue = 0;
    let cryptoRevenue = 0;
    let paidCount = 0;
    let cryptoPaidCount = 0;
    let directPaidCount = 0;
    let pendingCount = 0;
    let expiredCount = 0;
    const activeSubUsers = new Map<string, string>();

    items.forEach((p: any) => {
      const st = String(p.status || "").toLowerCase();
      if (st === "paid" || st === "completed" || st === "success" || st === "finished") {
        const amt = Number(p.amount || 0);
        totalRevenue += amt;
        paidCount++;
        if (p.is_direct_activation) {
          directPaidCount++;
        } else {
          cryptoRevenue += amt;
          cryptoPaidCount++;
        }
        if (p.user_id && !activeSubUsers.has(p.user_id)) {
          activeSubUsers.set(p.user_id, p.current_plan || p.package_slug || "premium_1m");
        }
      } else if (st === "pending") {
        pendingCount++;
      } else {
        expiredCount++;
      }
    });

    let count1m = 0;
    let count6m = 0;
    let count12m = 0;
    activeSubUsers.forEach((slug) => {
      if (slug === "premium_12m") count12m++;
      else if (slug === "premium_6m") count6m++;
      else count1m++;
    });

    return {
      totalRevenue,
      cryptoRevenue,
      paidCount,
      cryptoPaidCount,
      directPaidCount,
      activePremiumUsers: activeSubUsers.size,
      count1m,
      count6m,
      count12m,
      pendingCount,
      expiredCount,
    };
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((p: any) => {
      const q = search.toLowerCase().trim();
      const matchSearch =
        !q ||
        ((p.user_email || p.email) && (p.user_email || p.email).toLowerCase().includes(q)) ||
        (p.package_slug && p.package_slug.toLowerCase().includes(q)) ||
        (p.tx_hash && String(p.tx_hash).toLowerCase().includes(q)) ||
        (p.payment_id && String(p.payment_id).toLowerCase().includes(q)) ||
        (p.id && p.id.toLowerCase().includes(q));

      const st = String(p.status || "").toLowerCase();
      const isPaid = st === "paid" || st === "completed" || st === "success" || st === "finished";

      if (statusFilter === "paid" && !isPaid) return false;
      if (statusFilter === "crypto" && (!isPaid || p.is_direct_activation)) return false;
      if (statusFilter === "pending" && st !== "pending") return false;
      if (statusFilter === "expired" && (isPaid || st === "pending")) return false;

      return matchSearch;
    });
  }, [items, search, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border/80 bg-card/80 backdrop-blur-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-bold uppercase tracking-wider">Active Premium Users</span>
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-primary/10 text-primary">
              <Crown className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-black text-foreground">
            {stats.activePremiumUsers.toLocaleString()}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary">1M: {stats.count1m}</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500">6M: {stats.count6m}</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500">12M: {stats.count12m}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-border/80 bg-card/80 backdrop-blur-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-bold uppercase tracking-wider">Manual & Direct Revenue</span>
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-500/10 text-emerald-500">
              <DollarSign className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-black text-foreground">
            ${stats.cryptoRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {stats.cryptoPaidCount} manual deposits · ${stats.totalRevenue.toFixed(0)} total plan value
          </p>
        </div>

        <div className="rounded-2xl border border-border/80 bg-card/80 backdrop-blur-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-bold uppercase tracking-wider">Paid Upgrades</span>
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-500/10 text-emerald-500">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-black text-foreground">
            {stats.paidCount.toLocaleString()}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {stats.cryptoPaidCount} Crypto Verified · {stats.directPaidCount} Direct/Admin
          </p>
        </div>

        <div className="rounded-2xl border border-border/80 bg-card/80 backdrop-blur-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-bold uppercase tracking-wider">Pending Approvals</span>
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-amber-500/10 text-amber-500">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-black text-amber-500">
            {stats.pendingCount.toLocaleString()} <span className="text-xs font-semibold text-muted-foreground">pending</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">{stats.expiredCount} expired / unpaid requests</p>
        </div>
      </div>

      {/* Pending Approvals Alert Banner */}
      {stats.pendingCount > 0 && (
        <div className="rounded-2xl border-2 border-amber-500/50 bg-amber-500/10 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm animate-pulse">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-black shrink-0">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <div className="font-extrabold text-foreground text-sm sm:text-base">
                Action Required: {stats.pendingCount} Manual Payment{stats.pendingCount > 1 ? "s" : ""} Pending Review
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Users have submitted deposit proofs. Verify the transaction hashes (TXIDs) below and click Approve to activate their subscriptions.
              </div>
            </div>
          </div>
          <button
            onClick={() => setStatusFilter("pending")}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md transition-all shrink-0"
          >
            Review Pending ({stats.pendingCount})
          </button>
        </div>
      )}

      {/* Main Table Panel */}
      <Panel
        icon={CreditCard}
        title="Customer Payments & Manual Upgrade Approvals"
        subtitle="Review deposit proofs, approve manual payments, and monitor active user subscription packages"
      >
        {/* Filter / Search Row */}
        <div className="mb-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative max-w-md flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by user email, plan, or invoice ID…"
              className={`${inputCls} pl-10 w-full`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setStatusFilter("all")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === "all"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              All ({items.length})
            </button>
            <button
              onClick={() => setStatusFilter("paid")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === "paid"
                  ? "bg-emerald-500 text-white shadow-sm"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              Active & Paid ({stats.paidCount})
            </button>
            <button
              onClick={() => setStatusFilter("crypto")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === "crypto"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              Crypto Paid ({stats.cryptoPaidCount})
            </button>
            <button
              onClick={() => setStatusFilter("pending")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === "pending"
                  ? "bg-amber-500 text-white shadow-sm"
                  : "bg-card border border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              Pending ({stats.pendingCount})
            </button>
                        <button
              onClick={() => syncTxMut.mutate({})}
              disabled={syncTxMut.isPending}
              className="px-3 py-1.5 rounded-xl border border-primary/30 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
              title="Sync & check all pending NOWPayments transactions"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncTxMut.isPending ? "animate-spin" : ""}`} />
              Sync NOWPayments
            </button>
            <button
              onClick={() => paymentsQuery.refetch()}
              className="p-2 rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-all"
              title="Refresh payments"
            >
              <RefreshCw className={`w-4 h-4 ${paymentsQuery.isFetching ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                <Th>User Email</Th>
                <Th>Package / Plan</Th>
                <Th>Amount</Th>
                <Th>Status</Th>
                <Th>Transaction ID / Proof</Th>
                <Th>Date</Th>
                <Th>Package Expiry</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-muted-foreground text-xs">
                    {paymentsQuery.isLoading ? "Loading customer payments…" : "No payment records match your query."}
                  </td>
                </tr>
              ) : (
                filtered.map((r: any) => {
                  const st = String(r.status || "").toLowerCase();
                  const isPaid = st === "paid" || st === "completed" || st === "success" || st === "finished";
                  const isPending = st === "pending";
                  const isRejected = st === "rejected";

                  const planName =
                    r.package_slug === "premium_12m"
                      ? "Premium — 12 Months"
                      : r.package_slug === "premium_6m"
                      ? "Premium — 6 Months"
                      : r.package_slug === "premium_1m"
                      ? "Premium — 1 Month"
                      : r.package_slug?.replace(/_/g, " ").toUpperCase() || "Premium Plan";

                  const expDate = r.plan_expires_at ? new Date(r.plan_expires_at) : null;
                  const daysLeft = expDate ? Math.ceil((expDate.getTime() - Date.now()) / 86400000) : null;

                  return (
                    <tr key={r.id} className="border-b border-border/50 hover:bg-card/60 transition-colors">
                      <Td>
                        <div className="font-semibold text-foreground">{r.user_email || r.email || "User"}</div>
                        <div className="text-[10px] font-mono text-muted-foreground">{r.user_id}</div>
                      </Td>
                      <Td>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                          <Crown className="w-3 h-3" />
                          {planName}
                        </span>
                      </Td>
                      <Td>
                        <div className="font-black text-foreground text-sm">
                          ${Number(r.amount || 0).toFixed(2)} USD
                        </div>
                      </Td>
                      <Td>
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                            <CheckCircle2 className="w-3 h-3" /> Paid & Active
                          </span>
                        ) : isPending ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/10 text-amber-500 border border-amber-500/20 animate-pulse">
                            <Clock className="w-3 h-3" /> Pending Review
                          </span>
                        ) : isRejected ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20">
                            <X className="w-3 h-3" /> Rejected
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-muted/40 text-muted-foreground border border-border">
                            <X className="w-3 h-3" /> {r.status || "Expired"}
                          </span>
                        )}
                      </Td>
                      <Td>
                        {r.tx_hash ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <code className="text-xs font-mono font-bold bg-background px-2 py-0.5 rounded border border-border/80 text-foreground max-w-[170px] truncate" title={r.tx_hash}>
                                {r.tx_hash}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(r.tx_hash);
                                  toast.success("TXID copied to clipboard!");
                                }}
                                className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                title="Copy TXID"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <a
                                href={`https://blockchair.com/litecoin/transaction/${r.tx_hash}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 rounded hover:bg-muted text-primary transition-colors"
                                title="Verify on Blockchain Explorer"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                            {r.admin_note && (
                              <div className="text-[10px] text-muted-foreground truncate max-w-[200px]" title={r.admin_note}>
                                {r.admin_note}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground font-mono">
                            {r.payment_id || "Awaiting submission"}
                          </span>
                        )}
                      </Td>
                      <Td>
                        <div className="text-xs text-muted-foreground">
                          {r.created_at ? new Date(r.created_at).toLocaleString() : "—"}
                        </div>
                      </Td>
                      <Td>
                        {isPaid && expDate ? (
                          <div className="text-xs">
                            <div className="font-semibold text-foreground">{expDate.toLocaleDateString()}</div>
                            <div className={`text-[10px] font-bold ${daysLeft != null && daysLeft > 0 ? "text-emerald-500" : "text-rose-500"}`}>
                              {daysLeft != null && daysLeft > 0 ? `${daysLeft}d remaining` : "Expired"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </Td>
                      <Td className="text-right">
                        {isPending ? (
                          <div className="flex items-center justify-end gap-1.5">
                            {r.payment_id && /^\d+$/.test(r.payment_id) && (
                              <button
                                onClick={() => syncTxMut.mutate({ request_id: r.id })}
                                disabled={syncTxMut.isPending}
                                className="px-2 py-1 rounded-lg text-xs font-bold bg-primary/15 text-primary hover:bg-primary hover:text-primary-foreground transition-all flex items-center gap-1 border border-primary/30"
                                title="Check status on NOWPayments"
                              >
                                <RefreshCw className={`w-3 h-3 ${syncTxMut.isPending ? "animate-spin" : ""}`} />
                                Sync
                              </button>
                            )}
                            <button
                              onClick={() => decideMut.mutate({ id: r.id, decision: "approve" })}
                              disabled={decideMut.isPending}
                              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all flex items-center gap-1"
                              title="Approve payment and activate subscription"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Approve
                            </button>
                            <button
                              onClick={() => {
                                if (confirm("Are you sure you want to reject this payment request?")) {
                                  decideMut.mutate({ id: r.id, decision: "reject" });
                                }
                              }}
                              disabled={decideMut.isPending}
                              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-destructive/10 text-destructive hover:bg-destructive hover:text-white transition-all flex items-center gap-1"
                            >
                              <X className="w-3 h-3" />
                              Reject
                            </button>
                          </div>
                        ) : isPaid ? (
                          <span className="text-xs font-bold text-emerald-500">Active</span>
                        ) : isRejected ? (
                          <span className="text-xs font-bold text-rose-500">Rejected</span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </Td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// ===================== PROMO CODES / COUPONS TAB =====================
function PromoCodesTab() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListPromoCodes);
  const createFn = useServerFn(adminCreatePromoCode);
  const deleteFn = useServerFn(adminDeletePromoCode);
  const toggleFn = useServerFn(adminTogglePromoCode);
  const bulkGenFn = useServerFn(adminBulkGeneratePromoCodes);

  // Bulk generator state
  const [bulkCount, setBulkCount] = useState(5);
  const [bulkDiscount, setBulkDiscount] = useState(50);
  const [bulkIsOneTime, setBulkIsOneTime] = useState(true);
  const [bulkGeneratedList, setBulkGeneratedList] = useState<string[]>([]);

  const bulkGenMut = useMutation({
    mutationFn: (v: { count: number; discount_percent: number; max_uses?: number | null }) =>
      bulkGenFn({ data: v }),
    onSuccess: (res) => {
      toast.success(res.message);
      setBulkGeneratedList(res.codes);
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Failed to bulk generate"),
  });

  const promosQuery = useQuery({
    queryKey: ["admin-promos"],
    queryFn: () => listFn(),
  });

  const [code, setCode] = useState("");
  const [discountPercent, setDiscountPercent] = useState(50);
  const [validUntil, setValidUntil] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [description, setDescription] = useState("");

  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin-promos"] });

  const createMut = useMutation({
    mutationFn: (v: {
      code: string;
      discount_percent: number;
      valid_until?: string | null;
      max_uses?: number | null;
      description?: string;
    }) => createFn({ data: v }),
    onSuccess: (res) => {
      toast.success(res.message || "Promo coupon saved!");
      setCode("");
      setDescription("");
      setValidUntil("");
      setMaxUses("");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Failed to create coupon"),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Promo code deleted");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const toggleMut = useMutation({
    mutationFn: (v: { id: string; is_active: boolean }) => toggleFn({ data: v }),
    onSuccess: () => {
      toast.success("Status updated");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const promoList: PromoCode[] = promosQuery.data ?? [];

  return (
    <div className="space-y-6">
      {/* Create New Promo Code Form */}
      <Panel
        icon={Tag}
        title="Create New Discount Coupon"
        subtitle="Add a promo code (e.g. Basic50, Summer30) that users can apply on package upgrades"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!code.trim()) {
              toast.error("Please enter a coupon code");
              return;
            }
            createMut.mutate({
              code: code.trim().toUpperCase(),
              discount_percent: Number(discountPercent),
              valid_until: validUntil ? new Date(validUntil).toISOString() : null,
              max_uses: maxUses ? Number(maxUses) : null,
              description: description.trim() || undefined,
            });
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted-foreground)] block">
                  Coupon Code *
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
                    let rand = "";
                    for (let j = 0; j < 6; j++) rand += chars[Math.floor(Math.random() * chars.length)];
                    const genCode = `ADSPX-${rand}`;
                    setCode(genCode);
                    toast.info(`Generated code: ${genCode}`);
                  }}
                  className="text-[10px] font-extrabold text-primary hover:underline flex items-center gap-1"
                >
                  🎲 Auto-Generate Code
                </button>
              </div>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
                placeholder="e.g. BASIC50"
                required
                className="w-full bg-card/70 border border-border rounded-xl px-4 py-2 text-xs font-mono font-bold text-[var(--foreground)] placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted-foreground)] mb-1.5 block">
                Discount Percent (% off) *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(Math.max(1, Math.min(99, Number(e.target.value))))}
                  required
                  className="w-full bg-card/70 border border-border rounded-xl px-4 py-2 text-xs font-bold text-[var(--foreground)] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                <span className="text-xs font-black text-primary">% OFF</span>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted-foreground)] mb-1.5 block">
                Expiry Date (Optional)
              </label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full bg-card/70 border border-border rounded-xl px-4 py-2 text-xs font-bold text-[var(--foreground)] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted-foreground)] mb-1.5 block">
                Max Uses (Optional)
              </label>
              <input
                type="number"
                min={1}
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                placeholder="Unlimited"
                className="w-full bg-card/70 border border-border rounded-xl px-4 py-2 text-xs font-bold text-[var(--foreground)] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted-foreground)] mb-1.5 block">
              Description / Notes (Optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Special community discount for launch week"
              className="w-full bg-card/70 border border-border rounded-xl px-4 py-2 text-xs text-[var(--foreground)] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              disabled={createMut.isPending || !code.trim()}
              className="bg-gradient-to-r from-[var(--primary)] to-[var(--primary-glow)] text-primary-foreground font-bold rounded-xl px-5 shadow-glow"
            >
              {createMut.isPending ? "Creating…" : "+ Create Coupon"}
            </Button>
          </div>
        </form>
      </Panel>

      {/* Bulk Coupon Generation Panel */}
      <Panel
        icon={Sparkles}
        title="⚡ Bulk Auto-Generate Custom Coupons"
        subtitle="Instantly generate multiple random one-time or multi-use coupons starting with 'ADSPX-'"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted-foreground)] mb-1.5 block">
                How Many Coupons? *
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={bulkCount}
                onChange={(e) => setBulkCount(Math.max(1, Math.min(100, Number(e.target.value))))}
                className="w-full bg-card/70 border border-border rounded-xl px-4 py-2 text-xs font-bold text-[var(--foreground)] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted-foreground)] mb-1.5 block">
                Discount Percentage (% OFF) *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={bulkDiscount}
                  onChange={(e) => setBulkDiscount(Math.max(1, Math.min(99, Number(e.target.value))))}
                  className="w-full bg-card/70 border border-border rounded-xl px-4 py-2 text-xs font-bold text-[var(--foreground)] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                <span className="text-xs font-black text-primary">% OFF</span>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted-foreground)] mb-1.5 block">
                Coupon Type
              </label>
              <label className="flex items-center gap-2 h-9 px-3 bg-card/70 border border-border rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkIsOneTime}
                  onChange={(e) => setBulkIsOneTime(e.target.checked)}
                  className="rounded text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-xs font-bold text-foreground">
                  {bulkIsOneTime ? "One-Time (1 User Only)" : "Unlimited Uses"}
                </span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs text-muted-foreground">
              Generated codes format: <strong className="font-mono text-primary font-bold">ADSPX-XXXXXX</strong>
            </span>
            <Button
              type="button"
              disabled={bulkGenMut.isPending}
              onClick={() => {
                bulkGenMut.mutate({
                  count: Number(bulkCount),
                  discount_percent: Number(bulkDiscount),
                  max_uses: bulkIsOneTime ? 1 : null,
                });
              }}
              className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black rounded-xl px-5 shadow-md hover:opacity-95"
            >
              {bulkGenMut.isPending ? "Generating…" : `🚀 Generate ${bulkCount} Coupons`}
            </Button>
          </div>

          {bulkGeneratedList.length > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-2 mt-3 animate-in fade-in">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-emerald-400">
                  🎉 Generated {bulkGeneratedList.length} New Coupons:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(bulkGeneratedList.join("\n"));
                    toast.success("All generated coupon codes copied to clipboard!");
                  }}
                  className="text-xs font-bold px-3 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-lg hover:bg-emerald-500/30 flex items-center gap-1"
                >
                  <Copy className="h-3 w-3" /> Copy All Codes
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2 bg-background/50 rounded-xl border border-border/80">
                {bulkGeneratedList.map((c) => (
                  <span key={c} className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-card border border-border text-foreground">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </Panel>

      {/* Active Promo Codes List Table */}
      <Panel
        icon={Percent}
        title="Active Coupons & Promo Inventory"
        subtitle="Manage active discounts, verify expiration, and track usage"
      >
        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[10px] font-bold uppercase tracking-widest text-[var(--muted-foreground)]">
                <th className="px-3 py-3 text-left">Coupon Code</th>
                <th className="px-3 py-3 text-center">Discount</th>
                <th className="px-3 py-3 text-center">Validity / Expiry</th>
                <th className="px-3 py-3 text-center">Usage Count</th>
                <th className="px-3 py-3 text-center">Status</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {promoList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-xs text-muted-foreground">
                    No promo codes created yet. Create one above!
                  </td>
                </tr>
              ) : (
                promoList.map((p) => {
                  const isExpired = p.valid_until && new Date(p.valid_until).getTime() < Date.now();
                  const isLimitReached = p.max_uses !== null && p.times_used >= p.max_uses;

                  return (
                    <tr key={p.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-3 py-3 font-bold text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-mono px-2 py-0.5 rounded-md bg-primary/10 border border-primary/20 text-primary font-black text-xs">
                            {p.code}
                          </span>
                          {p.code === "BASIC50" && (
                            <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              System Default
                            </span>
                          )}
                        </div>
                        {p.description && (
                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            {p.description}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 text-center">
                        <span className="inline-flex items-center gap-1 text-xs font-black px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          {p.discount_percent}% OFF
                        </span>
                      </td>

                      <td className="px-3 py-3 text-center text-xs font-semibold">
                        {p.valid_until ? (
                          <span className={isExpired ? "text-rose-400 font-bold" : "text-foreground"}>
                            {new Date(p.valid_until).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                            {isExpired && " (Expired)"}
                          </span>
                        ) : (
                          <span className="text-emerald-400 font-bold">Lifetime / No Expiry</span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-center font-mono text-xs font-bold text-foreground">
                        {p.max_uses === 1 ? (
                          <span className={p.times_used >= 1 ? "text-rose-400 font-black" : "text-amber-400 font-bold"}>
                            {p.times_used >= 1 ? "Used (1/1)" : "Unused (0/1)"}
                          </span>
                        ) : (
                          <span>
                            {p.times_used} {p.max_uses ? `/ ${p.max_uses} max` : "uses"}
                          </span>
                        )}
                        {isLimitReached && p.max_uses !== 1 && (
                          <span className="block text-[9px] text-rose-400 font-bold">Limit Reached</span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-center">
                        {p.max_uses === 1 && p.times_used >= 1 ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                            <CheckCircle2 className="h-3 w-3 text-rose-400" /> Used
                          </span>
                        ) : p.max_uses === 1 && p.times_used === 0 ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            1-Time (Unused)
                          </span>
                        ) : p.is_active && !isExpired && !isLimitReached ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <CheckCircle2 className="h-3 w-3" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30">
                            <XCircle className="h-3 w-3" /> Disabled
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => toggleMut.mutate({ id: p.id, is_active: !p.is_active })}
                            className="h-7 text-xs font-bold px-2.5"
                          >
                            {p.is_active ? "Disable" : "Enable"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              if (confirm(`Delete promo coupon "${p.code}"?`)) {
                                deleteMut.mutate(p.id);
                              }
                            }}
                            className="h-7 text-xs font-bold px-2 border-rose-500/30 text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// ===================== USERS =====================
function UsersTab() {
  const qc = useQueryClient();
  const usersFn = useServerFn(adminListUsers);
  const packagesFn = useServerFn(adminListPackages);
  const banFn = useServerFn(adminBanUser);
  const planFn = useServerFn(adminSetUserPlan);
  const setLimitFn = useServerFn(adminSetUserLinkLimit);
  const bulkLimitFn = useServerFn(adminBulkSetLinkLimit);
  const bulkBanFn = useServerFn(adminBulkBan);
  const bulkPlanFn = useServerFn(adminBulkSetPlan);
  const resetFn = useServerFn(adminResetUserQuota);
  const detailFn = useServerFn(adminUserDetail);
  const impersonateFn = useServerFn(adminImpersonate);
  const navigate = useNavigate();
  const [imperBusyId, setImperBusyId] = useState<string | null>(null);

  const handleImpersonate = async (u: { id: string; email: string | null }) => {
    if (
      !confirm(
        `Sign in as ${u.email ?? u.id}?\n\nYour admin session is saved and can be restored from the orange banner.`,
      )
    )
      return;
    setImperBusyId(u.id);
    try {
      const r = await impersonateFn({ data: { user_id: u.id } });
      await startImpersonation({ hashed_token: r.hashed_token, target: r.target });
      toast.success(`Now signed in as ${r.target.email}`);
      navigate({ to: "/dashboard" });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setImperBusyId(null);
    }
  };

  const users = useQuery({ queryKey: ["admin-users"], queryFn: () => usersFn() });
  const packages = useQuery({ queryKey: ["admin-packages"], queryFn: () => packagesFn() });
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "active_today" | "premium" | "free">("all");
  const [sortBy, setSortBy] = useState<"today_desc" | "clicks_desc" | "newest">("today_desc");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkPlan, setBulkPlan] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const detail = useQuery({
    queryKey: ["admin-user-detail", detailId],
    queryFn: () => detailFn({ data: { id: detailId! } }),
    enabled: !!detailId,
  });

  const userStats = useMemo(() => {
    const list = users.data ?? [];
    let totalTodayClicks = 0;
    let activeTodayCount = 0;
    let premiumCount = 0;
    list.forEach((u: any) => {
      const tc = Number(u.today_clicks || 0);
      if (tc > 0) {
        totalTodayClicks += tc;
        activeTodayCount++;
      }
      if (String(u.plan_slug || "").includes("premium") || u.plan_slug === "lifetime" || u.plan_slug === "unlimited") {
        premiumCount++;
      }
    });
    return { totalTodayClicks, activeTodayCount, premiumCount, totalUsers: list.length };
  }, [users.data]);

  const filtered = useMemo(() => {
    let list = users.data ?? [];

    if (filterMode === "active_today") {
      list = list.filter((u: any) => (u.today_clicks ?? 0) > 0);
    } else if (filterMode === "premium") {
      list = list.filter((u: any) => String(u.plan_slug ?? "").includes("premium") || u.plan_slug === "lifetime" || u.plan_slug === "unlimited");
    } else if (filterMode === "free") {
      list = list.filter((u: any) => !String(u.plan_slug ?? "").includes("premium") && u.plan_slug !== "lifetime" && u.plan_slug !== "unlimited");
    }

    if (search) {
      const q = search.toLowerCase().trim();
      const cleanCode = q.replace(/^https?:\/\//i, "").replace(/^[^\/]+\//, "").replace(/\/.*$/, "").trim();

      list = list.filter((u: any) => {
        const emailMatch = (u.email ?? "").toLowerCase().includes(q);
        const idMatch = (u.id ?? "").toLowerCase().includes(q);
        const planMatch = (u.plan_slug ?? "").toLowerCase().includes(q);
        const urlMatch = (u.searchable_urls ?? "").toLowerCase().includes(q);
        const codeMatch = cleanCode && (u.link_codes ?? []).some((c: string) => c.toLowerCase() === cleanCode || c.toLowerCase().includes(cleanCode));
        return emailMatch || idMatch || planMatch || urlMatch || codeMatch;
      });
    }

    return [...list].sort((a: any, b: any) => {
      if (sortBy === "today_desc") {
        return (b.today_clicks ?? 0) - (a.today_clicks ?? 0) || (b.clicks_used ?? 0) - (a.clicks_used ?? 0);
      }
      if (sortBy === "clicks_desc") {
        return (b.clicks_used ?? 0) - (a.clicks_used ?? 0);
      }
      return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime();
    });
  }, [users.data, search, filterMode, sortBy]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin-users"] });
    qc.invalidateQueries({ queryKey: ["admin-stats"] });
  };

  const banMut = useMutation({
    mutationFn: (v: { id: string; is_banned: boolean }) => banFn({ data: v }),
    onSuccess: () => {
      toast.success("Updated");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const planMut = useMutation({
    mutationFn: (v: { user_id: string; package_slug: string }) => planFn({ data: v }),
    onSuccess: () => {
      toast.success("Plan updated");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const setLimitMut = useMutation({
    mutationFn: (v: { user_id: string; link_limit: number | null }) => setLimitFn({ data: v }),
    onSuccess: (res) => {
      toast.success(`Link limit updated to ${res.link_limit == null ? "Unlimited (∞)" : res.link_limit}`);
      invalidate();
      if (detailId) qc.invalidateQueries({ queryKey: ["admin-user-detail", detailId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const bulkLimitMut = useMutation({
    mutationFn: (v: { user_ids: string[]; link_limit: number | null }) => bulkLimitFn({ data: v }),
    onSuccess: (res) => {
      toast.success(`Updated link limit for ${res.count} users`);
      invalidate();
      setSelected(new Set());
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const bulkBanMut = useMutation({
    mutationFn: (v: { ids: string[]; is_banned: boolean }) => bulkBanFn({ data: v }),
    onSuccess: (r) => {
      toast.success(`Updated ${r.updated} users`);
      setSelected(new Set());
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const bulkPlanMut = useMutation({
    mutationFn: (v: { ids: string[]; package_slug: string }) => bulkPlanFn({ data: v }),
    onSuccess: (r) => {
      toast.success(`${r.updated} users moved`);
      setSelected(new Set());
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const resetMut = useMutation({
    mutationFn: (v: { ids: string[] }) => resetFn({ data: v }),
    onSuccess: (r) => {
      toast.success(`Quota reset for ${r.updated}`);
      setSelected(new Set());
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleAll = () => {
    if (selected.size === filtered.length) setSelected(new Set());
    else setSelected(new Set(filtered.map((u) => u.id)));
  };
  const toggleOne = (id: string) => {
    const n = new Set(selected);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setSelected(n);
  };

  return (
    <Panel
      icon={Users}
      title="Users & Traffic Intelligence"
      subtitle="Search by URL / link / email · daily traffic monitoring · bulk ban · reset quota · plan switch"
    >
      {/* User Traffic Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        <div className="rounded-xl border border-border/70 bg-card/60 p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Today's Total User Traffic</div>
          <div className="mt-1 text-2xl font-black text-foreground font-mono">
            {userStats.totalTodayClicks.toLocaleString()}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">Live clicks sent by users today</p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card/60 p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Active Senders Today</div>
          <div className="mt-1 text-2xl font-black text-emerald-500 font-mono">
            {userStats.activeTodayCount}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">Users actively generating traffic today</p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card/60 p-4 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Registered Users</div>
          <div className="mt-1 text-2xl font-black text-foreground font-mono">
            {userStats.totalUsers}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">{userStats.premiumCount} Premium · {userStats.totalUsers - userStats.premiumCount} Free tier (max 5 links/day)</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[280px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by URL, short link (dovtv.com/xyz), offer URL, email, ID…"
            className={`${inputCls} pl-10`}
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setFilterMode("all")}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${filterMode === "all" ? "bg-primary text-primary-foreground shadow-sm" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}
          >
            All ({userStats.totalUsers})
          </button>
          <button
            onClick={() => setFilterMode("active_today")}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${filterMode === "active_today" ? "bg-emerald-500 text-white shadow-sm" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}
          >
            Active Today ({userStats.activeTodayCount})
          </button>
          <button
            onClick={() => setFilterMode("premium")}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${filterMode === "premium" ? "bg-primary text-primary-foreground shadow-sm" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}
          >
            Premium ({userStats.premiumCount})
          </button>
          <button
            onClick={() => setFilterMode("free")}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${filterMode === "free" ? "bg-amber-500 text-white shadow-sm" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}
          >
            Free ({userStats.totalUsers - userStats.premiumCount})
          </button>
        </div>

        <select
          value={sortBy}
          onChange={(e: any) => setSortBy(e.target.value)}
          className="bg-card/80 border border-[var(--border)] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-foreground"
        >
          <option value="today_desc">Sort: Today Traffic (Highest)</option>
          <option value="clicks_desc">Sort: All-time Clicks (Highest)</option>
          <option value="newest">Sort: Newest Users</option>
        </select>

        <Button
          size="sm"
          variant="outline"
          className="border-[var(--border)] ml-auto"
          onClick={async () => {
            if (
              !confirm(
                "Repair paid-plan quota mismatches from payment history? This will not renew plans or add days.",
              )
            )
              return;
            try {
              const r = await adminFixUnlimitedMonthly();
              toast.success(`Fixed ${r.fixed} of ${r.scanned} monthly users`);
              invalidate();
            } catch (e: any) {
              toast.error(e.message ?? "Failed");
            }
          }}
        >
          <RotateCcw className="w-3 h-3 mr-1" />
          Repair Quota Drift
        </Button>
      </div>

      {selected.size > 0 && (
        <div className="mb-4 p-3 rounded-2xl bg-gradient-to-r from-[var(--primary)]/10 to-[var(--primary-glow)]/10 border border-[var(--border)] flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => bulkBanMut.mutate({ ids: [...selected], is_banned: true })}
            className="border-[var(--border)]"
          >
            <Ban className="w-3 h-3 mr-1" />
            Ban
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => bulkBanMut.mutate({ ids: [...selected], is_banned: false })}
            className="border-[var(--border)]"
          >
            Unban
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (confirm(`Reset quota for ${selected.size} users?`))
                resetMut.mutate({ ids: [...selected] });
            }}
            className="border-[var(--border)]"
          >
            <RotateCcw className="w-3 h-3 mr-1" />
            Reset quota
          </Button>
          <select
            value={bulkPlan}
            onChange={(e) => setBulkPlan(e.target.value)}
            className="bg-card/80 border border-[var(--border)] rounded-lg px-2 py-1 text-xs"
          >
            <option value="">Move to plan…</option>
            <option value="free">Free Plan</option>
            <option value="premium_1m">Premium — 1 Month</option>
            <option value="premium_6m">Premium — 6 Months</option>
            <option value="premium_12m">Premium — 12 Months</option>
          </select>
          <select
            defaultValue=""
            onChange={(e) => {
              const val = e.target.value;
              if (!val) return;
              if (val === "custom") {
                const input = prompt(`Enter custom link limit for ${selected.size} selected users:`);
                if (input !== null) {
                  const n = parseInt(input.trim(), 10);
                  if (!isNaN(n) && n >= 0) {
                    bulkLimitMut.mutate({ user_ids: [...selected], link_limit: n });
                  }
                }
                e.target.value = "";
                return;
              }
              const newLimit = val === "unlimited" ? null : parseInt(val, 10);
              if (confirm(`Set link limit to ${val === "unlimited" ? "Unlimited" : val} for ${selected.size} users?`)) {
                bulkLimitMut.mutate({ user_ids: [...selected], link_limit: newLimit });
              }
              e.target.value = "";
            }}
            className="bg-card/80 border border-[var(--border)] rounded-lg px-2 py-1 text-xs"
          >
            <option value="">Set link limit…</option>
            <option value="5">5 Links (Free Default)</option>
            <option value="10">10 Links (Premium Default)</option>
            <option value="20">20 Links</option>
            <option value="50">50 Links</option>
            <option value="100">100 Links</option>
            <option value="500">500 Links</option>
            <option value="unlimited">Unlimited (∞)</option>
            <option value="custom">✏️ Custom limit…</option>
          </select>
          <Button
            size="sm"
            disabled={!bulkPlan}
            onClick={() => {
              bulkPlanMut.mutate({ ids: [...selected], package_slug: bulkPlan });
              setBulkPlan("");
            }}
            className="bg-gradient-to-r from-[var(--primary)] to-[var(--primary-glow)] text-primary-foreground border-0"
          >
            Apply
          </Button>
        </div>
      )}

      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[10px] font-bold uppercase tracking-widest text-[var(--muted-foreground)]">
              <Th>
                <input
                  type="checkbox"
                  checked={selected.size > 0 && selected.size === filtered.length}
                  onChange={toggleAll}
                />
              </Th>
              <Th>Email & Links</Th>
              <Th>Plan</Th>
              <Th>Change</Th>
              <Th>Today Traffic</Th>
              <Th>All-Time Clicks</Th>
              <Th>Links (Today / Total)</Th>
              <Th>Ours</Th>
              <Th>Started</Th>
              <Th>Expires</Th>
              <Th>Status</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => (
              <tr key={u.id} className="border-t border-[var(--border)]/60 hover:bg-card/40">
                <Td>
                  <input
                    type="checkbox"
                    checked={selected.has(u.id)}
                    onChange={() => toggleOne(u.id)}
                  />
                </Td>
                <Td className="font-medium text-[var(--foreground)]">
                  <div>{u.email}</div>
                  {search && (u.link_codes ?? []).length > 0 && (
                    <div className="text-[10px] text-primary font-mono truncate max-w-[220px]" title={u.link_codes.join(", ")}>
                      Matched links: {u.link_codes.slice(0, 3).join(", ")}{u.link_codes.length > 3 ? ` +${u.link_codes.length - 3}` : ""}
                    </div>
                  )}
                </Td>
                <Td>
                  <Pill>{u.plan_slug}</Pill>
                </Td>
                <Td>
                  <select
                    value={u.plan_slug}
                    onChange={(e) => {
                      if (
                        e.target.value !== u.plan_slug &&
                        confirm(`Change ${u.email} to ${e.target.value}?`)
                      )
                        planMut.mutate({ user_id: u.id, package_slug: e.target.value });
                    }}
                    className="bg-card/80 border border-[var(--border)] rounded-lg px-2 py-1 text-xs font-semibold"
                  >
                    <option value="free">Free Plan</option>
                    <option value="premium_1m">Premium — 1 Month</option>
                    <option value="premium_6m">Premium — 6 Months</option>
                    <option value="premium_12m">Premium — 12 Months</option>
                    {!["free", "premium_1m", "premium_6m", "premium_12m"].includes(u.plan_slug) && (
                      <option value={u.plan_slug}>{u.plan_slug}</option>
                    )}
                  </select>
                </Td>
                <Td>
                  {(u.today_clicks ?? 0) > 0 ? (
                    <div>
                      <div className="font-extrabold text-foreground text-xs font-mono">
                        {(u.today_clicks ?? 0).toLocaleString()}
                      </div>
                      <div className="text-[10px] text-muted-foreground whitespace-nowrap">
                        <span className="text-emerald-500 font-semibold">{((u.today_human ?? 0) - (u.today_ours ?? 0)).toLocaleString()} offer</span>
                        {" · "}
                        <span className="text-primary font-semibold">{(u.today_ours ?? 0).toLocaleString()} ours</span>
                      </div>
                    </div>
                  ) : (
                    <span className="text-[var(--muted-foreground)] text-xs">—</span>
                  )}
                </Td>
                <Td className="text-[var(--muted-foreground)]">
                  {u.clicks_used.toLocaleString()}
                  {u.click_quota == null ? " / ∞" : ` / ${u.click_quota.toLocaleString()}`}
                </Td>
                <Td className="text-[var(--muted-foreground)] text-xs">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-col gap-0.5">
                      {String(u.plan_slug ?? "").includes("premium") || u.plan_slug === "lifetime" || u.plan_slug === "unlimited" ? (
                        <>
                          <span className="font-mono font-bold text-foreground flex items-center gap-1">
                            <span className="text-emerald-400 font-extrabold">{u.links_created_today ?? 0}</span>
                            <span className="text-[10px] text-muted-foreground font-normal">today /</span>
                            <span>{u.link_limit == null ? "∞" : `${u.link_limit}/d`}</span>
                          </span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            Total: {u.links_used}
                          </span>
                        </>
                      ) : (
                        <span className="font-mono font-bold text-foreground">
                          {u.links_used} / {u.link_limit == null ? "5" : u.link_limit} total
                        </span>
                      )}
                    </div>
                    <select
                      value={u.link_limit == null ? "unlimited" : String(u.link_limit)}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "custom") {
                          const input = prompt(`Enter custom link limit for ${u.email}:`, String(u.link_limit ?? 10));
                          if (input !== null) {
                            const n = parseInt(input.trim(), 10);
                            if (!isNaN(n) && n >= 0) {
                              setLimitMut.mutate({ user_id: u.id, link_limit: n });
                            }
                          }
                          return;
                        }
                        const newLimit = val === "unlimited" ? null : parseInt(val, 10);
                        if (confirm(`Set link limit of ${u.email} to ${val === "unlimited" ? "Unlimited" : val}?`)) {
                          setLimitMut.mutate({ user_id: u.id, link_limit: newLimit });
                        }
                      }}
                      className="bg-card/90 border border-[var(--border)] rounded px-1.5 py-0.5 text-[11px] font-mono cursor-pointer hover:border-primary focus:outline-none"
                      title="Select or edit link limit for this user"
                    >
                      <option value="5">5 Links (Free Default)</option>
                      <option value="10">10 Links (Premium Default)</option>
                      <option value="20">20 Links</option>
                      <option value="50">50 Links</option>
                      <option value="100">100 Links</option>
                      <option value="250">250 Links</option>
                      <option value="500">500 Links</option>
                      <option value="1000">1,000 Links</option>
                      <option value="unlimited">Unlimited (∞)</option>
                      <option value="custom">✏️ Custom...</option>
                    </select>
                    <div className="text-[10px] text-muted-foreground">
                      Today: {u.links_created_today ?? 0} created
                    </div>
                  </div>
                </Td>
                <Td>
                  <span className="inline-flex px-2 py-0.5 rounded-md bg-gradient-to-r from-[var(--primary)]/15 to-[var(--primary-glow)]/15 text-[var(--primary)] text-xs font-bold">
                    {(u.ours_clicks ?? 0).toLocaleString()}
                  </span>
                </Td>
                <Td className="text-[var(--muted-foreground)] text-xs whitespace-nowrap">
                  {u.plan_started_at ? new Date(u.plan_started_at).toLocaleDateString() : "—"}
                </Td>
                <Td className="text-xs whitespace-nowrap">
                  {(() => {
                    if (u.plan_slug === "lifetime" || u.plan_slug === "unlimited")
                      return <span className="text-emerald-600 font-semibold">Never</span>;
                    if (!u.plan_expires_at)
                      return <span className="text-[var(--muted-foreground)]">—</span>;
                    const exp = new Date(u.plan_expires_at);
                    const daysLeft = Math.ceil((exp.getTime() - Date.now()) / 86400000);
                    const cls =
                      daysLeft < 0
                        ? "text-rose-600 font-semibold"
                        : daysLeft <= 3
                          ? "text-foreground font-semibold"
                          : "text-[var(--muted-foreground)]";
                    return (
                      <span className={cls} title={exp.toLocaleString()}>
                        {exp.toLocaleDateString()} (
                        {daysLeft < 0 ? `expired ${-daysLeft}d ago` : `${daysLeft}d left`})
                      </span>
                    );
                  })()}
                </Td>
                <Td>
                  {u.is_banned ? (
                    <span className="text-rose-600 font-semibold">Banned</span>
                  ) : (
                    <span className="text-emerald-600 font-semibold">Active</span>
                  )}
                </Td>
                <Td>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDetailId(u.id)}
                      className="border-[var(--border)]"
                      title="View details"
                    >
                      <Eye className="w-3 h-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={imperBusyId === u.id}
                      onClick={() => handleImpersonate(u)}
                      className="border-border text-foreground hover:bg-muted"
                      title="Sign in as this user"
                    >
                      <KeyRound className="w-3 h-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => banMut.mutate({ id: u.id, is_banned: !u.is_banned })}
                      className="border-[var(--border)]"
                    >
                      {u.is_banned ? "Unban" : "Ban"}
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!detailId} onOpenChange={(o) => !o && setDetailId(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detail.data?.profile?.email ?? "User detail"}</DialogTitle>
          </DialogHeader>
          {detail.isLoading && (
            <div className="text-sm text-[var(--muted-foreground)]">Loading…</div>
          )}
          {detail.data && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-sm">
                <Stat label="Plan" value={detail.data.profile?.plan_slug ?? "—"} />
                <Stat
                  label="Links"
                  value={`${detail.data.profile?.links_used ?? 0} / ${detail.data.profile?.link_limit == null ? "∞" : detail.data.profile.link_limit}`}
                />
                <Stat
                  label="Clicks"
                  value={(detail.data.profile?.clicks_used ?? 0).toLocaleString()}
                />
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-card border border-border text-xs">
                <div>
                  <div className="font-bold text-foreground">Custom Link Limit</div>
                  <div className="text-[11px] text-muted-foreground">Adjust maximum link quota for this specific user</div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={detail.data.profile?.link_limit == null ? "unlimited" : String(detail.data.profile.link_limit)}
                    onChange={(e) => {
                      const profId = detail.data?.profile?.id;
                      if (!profId) return;
                      const val = e.target.value;
                      if (val === "custom") {
                        const input = prompt(`Enter custom link limit:`, String(detail.data?.profile?.link_limit ?? 10));
                        if (input !== null) {
                          const n = parseInt(input.trim(), 10);
                          if (!isNaN(n) && n >= 0) {
                            setLimitMut.mutate({ user_id: profId, link_limit: n });
                          }
                        }
                        return;
                      }
                      const newLimit = val === "unlimited" ? null : parseInt(val, 10);
                      setLimitMut.mutate({ user_id: profId, link_limit: newLimit });
                    }}
                    className="bg-card border border-border rounded-lg px-2.5 py-1 font-mono font-bold"
                  >
                    <option value="5">5 Links (Free Default)</option>
                    <option value="10">10 Links (Premium Default)</option>
                    <option value="20">20 Links</option>
                    <option value="50">50 Links</option>
                    <option value="100">100 Links</option>
                    <option value="250">250 Links</option>
                    <option value="500">500 Links</option>
                    <option value="1000">1,000 Links</option>
                    <option value="unlimited">Unlimited (∞)</option>
                    <option value="custom">✏️ Custom number...</option>
                  </select>
                </div>
              </div>
              <div className="h-44">
                <ResponsiveContainer>
                  <LineChart data={detail.data.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="clicks" stroke="var(--primary)" />
                    <Line
                      type="monotone"
                      dataKey="bots"
                      stroke="var(--muted-foreground)"
                      strokeDasharray="4 4"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] mb-2">
                  Links ({detail.data.links.length})
                </h3>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {detail.data.links.map((l) => (
                    <div
                      key={l.id}
                      className="text-xs flex justify-between p-2 rounded bg-card/60 border border-[var(--border)]"
                    >
                      <span className="font-mono">{l.short_code}</span>
                      <span className="text-[var(--muted-foreground)]">
                        {l.clicks_count} clicks · {l.bot_clicks_count} bots
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] mb-2">
                  Payments ({detail.data.payments.length})
                </h3>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {detail.data.payments.map((p) => (
                    <div
                      key={p.id}
                      className="text-xs flex justify-between p-2 rounded bg-card/60 border border-[var(--border)]"
                    >
                      <span>
                        {new Date(p.created_at ?? "").toLocaleDateString()} · {p.package_slug}
                      </span>
                      <span className="font-semibold">
                        ${Number(p.amount).toFixed(2)} · {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

// ===================== LINKS =====================
function LinksTab() {
  const qc = useQueryClient();
  const linksFn = useServerFn(adminListLinks);
  const toggleFn = useServerFn(adminToggleLink);
  const updateFn = useServerFn(adminUpdateLink);
  const delFn = useServerFn(adminDeleteLink);
  const links = useQuery({ queryKey: ["admin-links"], queryFn: () => linksFn() });
  const [search, setSearch] = useState("");
  const inv = () => qc.invalidateQueries({ queryKey: ["admin-links"] });
  const toggleMut = useMutation({
    mutationFn: (v: { id: string; is_active: boolean }) => toggleFn({ data: v }),
    onSuccess: () => {
      toast.success("Toggled");
      inv();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const updateMut = useMutation({
    mutationFn: (v: { id: string; adsterra_url?: string; safe_url?: string; title?: string }) =>
      updateFn({ data: v }),
    onSuccess: () => {
      toast.success("Updated");
      inv();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (v: { id: string }) => delFn({ data: v }),
    onSuccess: () => {
      toast.success("Deleted");
      inv();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const filtered = useMemo(() => {
    const l = links.data ?? [];
    if (!search.trim()) return l;
    const raw = search.trim().toLowerCase();
    const pathSegment = raw.replace(/^https?:\/\//, "").split(/[/?#]/).filter(Boolean).pop() ?? "";
    return l.filter(
      (x: any) =>
        x.short_code.toLowerCase().includes(raw) ||
        (pathSegment && x.short_code.toLowerCase() === pathSegment) ||
        (x.title ?? "").toLowerCase().includes(raw) ||
        (x.owner_email ?? "").toLowerCase().includes(raw) ||
        (x.destination_url ?? "").toLowerCase().includes(raw) ||
        (x.adsterra_url ?? "").toLowerCase().includes(raw) ||
        (x.safe_url ?? "").toLowerCase().includes(raw) ||
        (x.google_url ?? "").toLowerCase().includes(raw) ||
        (x.share_google_url ?? "").toLowerCase().includes(raw),
    );
  }, [links.data, search]);

  const [editingLink, setEditingLink] = useState<{ id: string; short_code: string; title: string; url: string } | null>(null);

  return (
    <Panel
      icon={Link2}
      title="All links"
      subtitle="Force disable, edit destination, search by short code / Google URL / destination, view click/bot stats"
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative max-w-md flex-1 min-w-[280px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search short code, Google URL, destination, title, owner email…"
            className={`${inputCls} pl-10`}
          />
        </div>
        {search.trim() && (
          <div className="text-xs text-muted-foreground font-semibold">
            Found {filtered.length} of {(links.data ?? []).length} links
          </div>
        )}
      </div>
      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[10px] font-bold uppercase tracking-widest text-[var(--muted-foreground)]">
              <Th>Code</Th>
              <Th>Owner</Th>
              <Th>Title</Th>
              <Th>Destination</Th>
              <Th>Clicks</Th>
              <Th>Bots</Th>
              <Th>Status</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((l: any) => (
              <tr key={l.id} className="border-t border-[var(--border)]/60">
                <Td className="font-mono text-xs">
                  <div className="flex items-center gap-1.5">
                    <span>{l.short_code}</span>
                    {(l.is_google_short || l.google_url) && (
                      <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 border border-blue-500/30">
                        Google
                      </span>
                    )}
                  </div>
                  {l.google_url && (
                    <div className="text-[10px] text-emerald-400/90 font-mono truncate max-w-[200px]" title={l.google_url}>
                      {l.google_url}
                    </div>
                  )}
                </Td>
                <Td className="text-xs text-[var(--muted-foreground)]">{l.owner_email}</Td>
                <Td>{l.title || <span className="text-[var(--muted-foreground)]">—</span>}</Td>
                <Td className="max-w-[280px] truncate text-xs">
                  <a
                    href={l.adsterra_url || l.destination_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[var(--primary)] hover:underline font-mono"
                  >
                    {l.adsterra_url || l.destination_url}
                  </a>
                </Td>
                <Td>{l.clicks_count.toLocaleString()}</Td>
                <Td className="text-[var(--muted-foreground)]">
                  {l.bot_clicks_count.toLocaleString()}
                </Td>
                <Td>
                  {l.is_active ? (
                    <span className="text-emerald-600 font-semibold">Active</span>
                  ) : (
                    <span className="text-rose-600 font-semibold">Disabled</span>
                  )}
                </Td>
                <Td>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleMut.mutate({ id: l.id, is_active: !l.is_active })}
                      className="border-[var(--border)]"
                    >
                      {l.is_active ? "Disable" : "Enable"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingLink({
                          id: l.id,
                          short_code: l.short_code,
                          title: l.title || "",
                          url: l.adsterra_url || l.destination_url || "",
                        });
                      }}
                      className="border-[var(--border)]"
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (confirm(`Delete link "${l.short_code}"?`)) delMut.mutate({ id: l.id });
                      }}
                      className="border-rose-300 text-rose-600"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editingLink && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-[var(--card)] border border-[var(--border)] rounded-xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div>
                <h3 className="font-bold text-base text-[var(--foreground)]">
                  Edit Link: <span className="font-mono text-indigo-400">/{editingLink.short_code}</span>
                </h3>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Update destination offer link or title instantly with zero-downtime cache sync.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLink(null)}
                className="text-[var(--muted-foreground)] hover:text-[var(--foreground)] p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--muted-foreground)] mb-1">
                  Link Title (Optional)
                </label>
                <input
                  type="text"
                  value={editingLink.title}
                  onChange={(e) => setEditingLink({ ...editingLink, title: e.target.value })}
                  placeholder="e.g. Adsterra Campaign 1"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--muted-foreground)] mb-1">
                  Destination Offer URL <span className="text-rose-400">*</span>
                </label>
                <input
                  type="url"
                  value={editingLink.url}
                  onChange={(e) => setEditingLink({ ...editingLink, url: e.target.value })}
                  placeholder="https://..."
                  className={`${inputCls} font-mono text-xs`}
                />
                <p className="text-[11px] text-[var(--muted-foreground)] mt-1">
                  Enter direct Adsterra URL or target landing page. Trailing spaces are automatically trimmed.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditingLink(null)}
                disabled={updateMut.isPending}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={updateMut.isPending || !editingLink.url.trim()}
                onClick={() => {
                  const targetUrl = editingLink.url.trim();
                  if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
                    toast.error("URL must start with http:// or https://");
                    return;
                  }
                  updateMut.mutate(
                    {
                      id: editingLink.id,
                      adsterra_url: targetUrl,
                      title: editingLink.title.trim() || undefined,
                    },
                    {
                      onSuccess: () => setEditingLink(null),
                    }
                  );
                }}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
              >
                {updateMut.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}

// ===================== RULES (bot + cloaking) =====================
type RuleForm = {
  id?: string;
  rule_type: string;
  pattern: string;
  action: string;
  label: string;
  is_active: boolean;
  priority?: number;
};

function RulesTab() {
  return (
    <div className="space-y-6">
      <RuleSection
        title="Bot rules"
        icon={Bot}
        listFnRef={adminListBotRules}
        upFnRef={adminUpsertBotRule}
        delFnRef={adminDeleteBotRule}
        keyName="bot-rules"
        showPriority={false}
      />
      <RuleSection
        title="Cloaking rules"
        icon={ShieldCheck}
        listFnRef={adminListCloakingRules}
        upFnRef={adminUpsertCloakingRule}
        delFnRef={adminDeleteCloakingRule}
        keyName="cloak-rules"
        showPriority
      />
    </div>
  );
}

function RuleSection({
  title,
  icon,
  listFnRef,
  upFnRef,
  delFnRef,
  keyName,
  showPriority,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;

  listFnRef: any;
  upFnRef: any;
  delFnRef: any;
  keyName: string;
  showPriority: boolean;
}) {
  const qc = useQueryClient();
  const listFn = useServerFn(listFnRef);
  const upFn = useServerFn(upFnRef);
  const delFn = useServerFn(delFnRef);
  const list = useQuery({ queryKey: [keyName], queryFn: () => listFn() });
  const [edit, setEdit] = useState<RuleForm | null>(null);
  const inv = () => qc.invalidateQueries({ queryKey: [keyName] });
  const upMut = useMutation({
    mutationFn: (v: RuleForm) => upFn({ data: v as never }),
    onSuccess: () => {
      toast.success("Saved");
      inv();
      setEdit(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (v: { id: string }) => delFn({ data: v }),
    onSuccess: () => {
      toast.success("Deleted");
      inv();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Panel icon={icon} title={title}>
      <div className="mb-4">
        <Button
          onClick={() =>
            setEdit({
              rule_type: "ua",
              pattern: "",
              action: "safe",
              label: "",
              is_active: true,
              priority: showPriority ? 100 : undefined,
            })
          }
          className="bg-gradient-to-r from-[var(--primary)] to-[var(--primary-glow)] text-primary-foreground border-0"
        >
          <Plus className="w-4 h-4 mr-1" />
          New rule
        </Button>
      </div>
      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[10px] font-bold uppercase tracking-widest text-[var(--muted-foreground)]">
              <Th>Type</Th>
              <Th>Pattern</Th>
              <Th>Action</Th>
              <Th>Label</Th>
              {showPriority && <Th>Pri</Th>}
              <Th>Active</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {list.data?.map((r: any) => (
              <tr key={r.id} className="border-t border-[var(--border)]/60">
                <Td>
                  <Pill>{r.rule_type}</Pill>
                </Td>
                <Td className="font-mono text-xs max-w-[280px] truncate">{r.pattern}</Td>
                <Td>
                  <Pill>{r.action}</Pill>
                </Td>
                <Td className="text-[var(--muted-foreground)] text-xs">{r.label ?? "—"}</Td>
                {showPriority && <Td>{(r as { priority?: number }).priority}</Td>}
                <Td>
                  {r.is_active ? (
                    <span className="text-emerald-600 font-semibold">Yes</span>
                  ) : (
                    <span className="text-rose-600 font-semibold">No</span>
                  )}
                </Td>
                <Td>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEdit({
                          id: r.id,
                          rule_type: r.rule_type,
                          pattern: r.pattern,
                          action: r.action,
                          label: r.label ?? "",
                          is_active: r.is_active,
                          priority: (r as { priority?: number }).priority,
                        })
                      }
                      className="border-[var(--border)]"
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (confirm("Delete?")) delMut.mutate({ id: r.id });
                      }}
                      className="border-rose-300 text-rose-600"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{edit?.id ? "Edit rule" : "New rule"}</DialogTitle>
          </DialogHeader>
          {edit && (
            <div className="space-y-3">
              <Field label="Type (ua, ip, asn, header…)">
                <input
                  value={edit.rule_type}
                  onChange={(e) => setEdit({ ...edit, rule_type: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Pattern (regex or substring)">
                <input
                  value={edit.pattern}
                  onChange={(e) => setEdit({ ...edit, pattern: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Action (safe, block, allow…)">
                <input
                  value={edit.action}
                  onChange={(e) => setEdit({ ...edit, action: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Label (optional)">
                <input
                  value={edit.label}
                  onChange={(e) => setEdit({ ...edit, label: e.target.value })}
                  className={inputCls}
                />
              </Field>
              {showPriority && (
                <Field label="Priority (lower = earlier)">
                  <input
                    type="number"
                    value={edit.priority ?? 100}
                    onChange={(e) => setEdit({ ...edit, priority: Number(e.target.value) })}
                    className={inputCls}
                  />
                </Field>
              )}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={edit.is_active}
                  onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })}
                />{" "}
                Active
              </label>
              <Button
                onClick={() => upMut.mutate(edit)}
                disabled={upMut.isPending}
                className="w-full bg-gradient-to-r from-[var(--primary)] to-[var(--primary-glow)] text-primary-foreground border-0"
              >
                {upMut.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

// ===================== GEO TIERS =====================
function GeoTab() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListCountryTiers);
  const upFn = useServerFn(adminUpsertCountryTier);
  const delFn = useServerFn(adminDeleteCountryTier);
  const list = useQuery({ queryKey: ["geo-tiers"], queryFn: () => listFn() });
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [tier, setTier] = useState(1);
  const inv = () => qc.invalidateQueries({ queryKey: ["geo-tiers"] });
  const upMut = useMutation({
    mutationFn: (v: { country_code: string; country_name: string | null; tier: number }) =>
      upFn({ data: v }),
    onSuccess: () => {
      toast.success("Saved");
      inv();
      setCode("");
      setName("");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (v: { country_code: string }) => delFn({ data: v }),
    onSuccess: () => {
      toast.success("Deleted");
      inv();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Panel icon={Globe} title="Country tiers" subtitle="Tier 1 = highest payout, Tier 5 = lowest">
      <div className="mb-4 grid grid-cols-1 md:grid-cols-5 gap-2">
        <input
          placeholder="CC (2 letters)"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          maxLength={2}
          className={inputCls}
        />
        <input
          placeholder="Country name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={`${inputCls} md:col-span-2`}
        />
        <select value={tier} onChange={(e) => setTier(Number(e.target.value))} className={inputCls}>
          {[1, 2, 3, 4, 5].map((t) => (
            <option key={t} value={t}>
              Tier {t}
            </option>
          ))}
        </select>
        <Button
          onClick={() => upMut.mutate({ country_code: code, country_name: name || null, tier })}
          disabled={code.length !== 2}
          className="bg-gradient-to-r from-[var(--primary)] to-[var(--primary-glow)] text-primary-foreground border-0"
        >
          Add / Update
        </Button>
      </div>
      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[10px] font-bold uppercase tracking-widest text-[var(--muted-foreground)]">
              <Th>Code</Th>
              <Th>Name</Th>
              <Th>Tier</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {list.data?.map((r) => (
              <tr key={r.country_code} className="border-t border-[var(--border)]/60">
                <Td className="font-mono font-bold">{r.country_code}</Td>
                <Td>{r.country_name ?? "—"}</Td>
                <Td>
                  <Pill>Tier {r.tier}</Pill>
                </Td>
                <Td>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (confirm(`Remove ${r.country_code}?`))
                        delMut.mutate({ country_code: r.country_code });
                    }}
                    className="border-rose-300 text-rose-600"
                  >
                    <X className="w-3 h-3" />
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ===================== TRAFFIC SETTINGS =====================
// ===================== LIVE REAL-TIME TRAFFIC STREAM =====================
function LiveTrafficStreamPanel() {
  const streamFn = useServerFn(adminLiveTrafficStream);
  const [isLive, setIsLive] = useState(true);
  const [limit, setLimit] = useState(50);

  const streamQuery = useQuery({
    queryKey: ["admin-live-stream", limit],
    queryFn: () => streamFn({ data: { limit } }),
    refetchInterval: isLive ? 5000 : false,
    staleTime: 4000,
  });

  const clicks = streamQuery.data ?? [];

  return (
    <Panel
      icon={Activity}
      title="Real-Time Live Traffic Inspector"
      subtitle="Streaming incoming hits with Geo, Referrer, Bot Fingerprint, and Routing targets"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <span className="relative flex h-3 w-3">
            {isLive && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            )}
            <span
              className={`relative inline-flex rounded-full h-3 w-3 ${
                isLive ? "bg-emerald-500" : "bg-muted-foreground/50"
              }`}
            ></span>
          </span>
          <span className="text-xs font-bold uppercase tracking-wider text-foreground">
            {isLive ? "Live Stream (5s auto-poll)" : "Stream Paused"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsLive(!isLive)}
            className="h-8 text-xs font-bold border-border"
          >
            {isLive ? (
              <>
                <Pause className="w-3.5 h-3.5 mr-1.5 text-amber-400" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
                Resume Live
              </>
            )}
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => streamQuery.refetch()}
            disabled={streamQuery.isFetching}
            className="h-8 text-xs font-bold border-border"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 mr-1.5 ${streamQuery.isFetching ? "animate-spin text-primary" : ""}`}
            />
            Refresh
          </Button>

          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="bg-card/80 border border-border rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground"
          >
            <option value={25}>Last 25</option>
            <option value={50}>Last 50</option>
            <option value={100}>Last 100</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] font-bold uppercase tracking-widest text-muted-foreground border-b border-border/70">
              <Th>Time</Th>
              <Th>Country</Th>
              <Th>Routing Target</Th>
              <Th>Short Code</Th>
              <Th>Referrer Host</Th>
              <Th>Bot Score & Reason</Th>
              <Th>IP Address</Th>
            </tr>
          </thead>
          <tbody>
            {clicks.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-8 text-muted-foreground">
                  {streamQuery.isLoading ? "Loading click stream..." : "No recent clicks recorded"}
                </td>
              </tr>
            ) : (
              clicks.map((c: any) => {
                const isHuman = !c.is_bot && c.routed_to === "offer";
                const isOurs = !c.is_bot && c.routed_to === "ours";
                const isSafe = c.routed_to === "safe" || c.is_bot;

                return (
                  <tr
                    key={c.id}
                    className="border-t border-border/50 hover:bg-card/40 transition-colors"
                  >
                    <Td className="font-mono text-[11px] whitespace-nowrap text-muted-foreground">
                      {new Date(c.created_at).toLocaleTimeString()}
                    </Td>
                    <Td>
                      <span className="inline-flex items-center gap-1 font-bold text-foreground">
                        <span>{c.country ? `${c.country}` : "—"}</span>
                      </span>
                    </Td>
                    <Td>
                      {isHuman && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          <CheckCircle2 className="w-3 h-3" />
                          Human Offer (95%)
                        </span>
                      )}
                      {isOurs && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-primary/10 text-primary border border-primary/25">
                          <Sparkles className="w-3 h-3" />
                          Platform (5%)
                        </span>
                      )}
                      {isSafe && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                          <ShieldCheck className="w-3 h-3" />
                          Safe Article Cloaked
                        </span>
                      )}
                    </Td>
                    <Td className="font-mono font-bold text-primary">
                      {c.short_code}
                    </Td>
                    <Td className="max-w-[150px] truncate text-muted-foreground">
                      <span title={c.referer_host}>{c.referer_host || "Direct / None"}</span>
                    </Td>
                    <Td>
                      {c.is_bot ? (
                        <span className="text-rose-400 font-semibold text-[11px]">
                          {c.bot_reason || "bot_detected"} (Score: {c.bot_score ?? "—"})
                        </span>
                      ) : (
                        <span className="text-emerald-400/90 font-medium text-[11px]">
                          Clean Human (Score: {c.bot_score ?? 0})
                        </span>
                      )}
                    </Td>
                    <Td className="font-mono text-muted-foreground text-[11px]">
                      {c.ip || "—"}
                    </Td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function TrafficTab() {
  const qc = useQueryClient();
  const settingsFn = useServerFn(getAppSettings);
  const updateSettingsFn = useServerFn(updateAppSettings);
  const settings = useQuery({ queryKey: ["app-settings"], queryFn: () => settingsFn() });
  const [ourUrl, setOurUrl] = useState("");
  const [destPool, setDestPool] = useState("");
  const [threshold, setThreshold] = useState(900);
  const [count, setCount] = useState(100);
  const [spOn, setSpOn] = useState(false);
  const [spGmail, setSpGmail] = useState(true);
  const [spBlock, setSpBlock] = useState(true);
  const [fbReviewOn, setFbReviewOn] = useState(true);
  useEffect(() => {
    if (settings.data) {
      const s: any = settings.data;
      setOurUrl(s.our_adsterra_url ?? "");
      setDestPool(
        Array.isArray(s.destination_pool)
          ? s.destination_pool
              .map((e: any) => (typeof e === "string" ? e : e?.url))
              .filter(Boolean)
              .join("\n")
          : "",
      );
      setThreshold(s.injection_threshold ?? 900);
      setCount(s.injection_count ?? 100);
      setSpOn(s.signup_protection_enabled ?? false);
      setSpGmail(s.signup_gmail_only ?? true);
      setSpBlock(s.signup_blocklist_enabled ?? true);
      setFbReviewOn(s.fb_review_protection_enabled ?? true);
    }
  }, [settings.data]);

  const saveMut = useMutation({
    mutationFn: () => {
      const s: any = settings.data ?? {};
      const payload: any = {
        // Daily-redirect feature retired — keep stored values untouched.
        fallback_url: s.fallback_url || "https://example.com/",
        our_adsterra_url: ourUrl,
        destination_pool: destPool
          .split(/[\n,]/)
          .map((x) => x.trim())
          .filter((x) => /^https?:\/\//i.test(x)),
        injection_threshold: Number(threshold),
        injection_count: Number(count),
        daily_redirect_enabled: false,
        signup_protection_enabled: spOn,
        signup_gmail_only: spGmail,
        signup_blocklist_enabled: spBlock,
        // Per-IP signup cap retired — unlimited accounts per IP.
        signup_ip_max_per_day: 0,
        fb_review_protection_enabled: fbReviewOn,
      };

      // Only include support_enabled if it exists in the database record
      if ("support_enabled" in (settings.data || {})) {
        payload.support_enabled = (settings.data as any).support_enabled;
      }
      return updateSettingsFn({ data: payload });
    },
    onSuccess: () => {
      toast.success("Settings saved");
      qc.invalidateQueries({ queryKey: ["app-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <TrafficSnapshotPanel />
      <div className="h-6" />
      <Panel icon={Settings2} title="Traffic & Monetization">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Our Adsterra Direct URL">
            <input
              value={ourUrl}
              onChange={(e) => setOurUrl(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Destination pool (one URL per line — each short code gets its own, permanently)">
            <textarea
              value={destPool}
              onChange={(e) => setDestPool(e.target.value)}
              rows={4}
              placeholder={"https://offer-a.example/?key=...\nhttps://offer-b.example/?key=..."}
              className={inputCls}
            />
          </Field>
          <Field label="Injection threshold">
            <input
              type="number"
              min={100}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className={inputCls}
            />
          </Field>
          <Field label="Injection count">
            <input
              type="number"
              min={1}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className={inputCls}
            />
          </Field>
        </div>

        <div className="mt-8 pt-6 border-t border-[var(--border)]">
          <h3 className="text-sm font-bold uppercase tracking-widest text-[var(--primary)] mb-1">
            FB Ad-Review Protection
          </h3>
          <p className="text-xs text-[var(--muted-foreground)] mb-4">
            Shows a safe article page to FB/IG in-app browsers for the first 6 hours or 25 clicks of a new link (preventing ad reviewers from seeing the offer).{" "}
            <b>Turn this OFF once your ad is approved and campaign is live</b> — all FB users will receive the offer,
            and traffic will count 100%.
          </p>
          <label className="flex items-center gap-3 cursor-pointer p-3 rounded-xl bg-card/60 border border-[var(--border)]">
            <input
              type="checkbox"
              checked={fbReviewOn}
              onChange={(e) => setFbReviewOn(e.target.checked)}
              className="w-5 h-5 accent-[var(--primary)]"
            />
            <span className="text-sm font-semibold">
              🛡️ Enable FB Ad-Review Protection (turn OFF after ad approved)
            </span>
          </label>
        </div>

        <div className="mt-8 pt-6 border-t border-[var(--border)]">
          <h3 className="text-sm font-bold uppercase tracking-widest text-[var(--primary)] mb-1">
            Signup Protection
          </h3>
          <p className="text-xs text-[var(--muted-foreground)] mb-4">
            Master switch must be ON for any rule below to apply. Default OFF — turn ON when you're
            ready.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="sm:col-span-2 flex items-center gap-3 cursor-pointer p-3 rounded-xl bg-card/60 border border-[var(--border)]">
              <input
                type="checkbox"
                checked={spOn}
                onChange={(e) => setSpOn(e.target.checked)}
                className="w-5 h-5 accent-[var(--primary)]"
              />
              <span className="text-sm font-semibold">
                🛡️ Enable Signup Protection (master switch)
              </span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer p-3 rounded-xl bg-card/60 border border-[var(--border)]">
              <input
                type="checkbox"
                checked={spGmail}
                onChange={(e) => setSpGmail(e.target.checked)}
                disabled={!spOn}
                className="w-4 h-4 accent-[var(--primary)]"
              />
              <span className="text-sm">Allow only Gmail (@gmail.com)</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer p-3 rounded-xl bg-card/60 border border-[var(--border)]">
              <input
                type="checkbox"
                checked={spBlock}
                onChange={(e) => setSpBlock(e.target.checked)}
                disabled={!spOn}
                className="w-4 h-4 accent-[var(--primary)]"
              />
              <span className="text-sm">Block disposable / temp email domains</span>
            </label>
            <div className="sm:col-span-2 text-[11px] text-[var(--muted-foreground)]">
              Unlimited accounts per IP — no signup cap.
            </div>
          </div>
        </div>

        <div className="mt-6">
          <Button
            onClick={() => saveMut.mutate()}
            disabled={saveMut.isPending}
            className="bg-gradient-to-r from-[var(--primary)] to-[var(--primary-glow)] text-primary-foreground border-0"
          >
            <Sparkles className="w-4 h-4 mr-1.5" />
            {saveMut.isPending ? "Saving…" : "Save settings"}
          </Button>
        </div>
      </Panel>
    </>
  );
}

// ===================== TRAFFIC SNAPSHOT (mini live dashboard) =====================
function TrafficSnapshotPanel() {
  const snapFn = useServerFn(adminTrafficSnapshot);
  const snap = useQuery({
    queryKey: ["admin-traffic-snapshot"],
    queryFn: () => snapFn(),
    refetchInterval: 60_000, // refresh every 60s to reduce DB load
    staleTime: 60_000,
  });
  const d = snap.data;
  return (
    <Panel
      icon={TrendingUp}
      title="Live Traffic Snapshot (last 24h)"
      subtitle="Auto-refresh every 60s"
    >
      {!d ? (
        <div className="text-sm text-[var(--muted-foreground)]">Loading…</div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Kpi
              icon={MousePointerClick}
              label="Total clicks 24h"
              value={d.total24h.toLocaleString()}
              sub={`${d.total1h.toLocaleString()} in last 1h`}
            />
            <Kpi
              icon={Users}
              label="Real users (humans)"
              value={`${d.humans24h.toLocaleString()}`}
              sub={`${d.humanPct}% of total`}
              accent
            />
            <Kpi
              icon={Bot}
              label="Bots blocked"
              value={d.bots24h.toLocaleString()}
              sub={`${d.botPct}% of total`}
            />
            <Kpi
              icon={Target}
              label="Offer success"
              value={`${d.offerSuccessPct}%`}
              sub={`${d.offer24h.toLocaleString()} hit offer`}
            />
          </div>
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat label="Offer (real)" value={d.offer24h.toLocaleString()} />
            <Stat label="Our Adsterra" value={d.ours24h.toLocaleString()} />
            <Stat label="Safe / blocked" value={d.safe24h.toLocaleString()} />
            <Stat label="FB crawler blocked" value={d.fbCrawlerBlocked.toLocaleString()} />
          </div>
          {d.botPct > 40 && (
            <div className="mt-4 p-3 rounded-xl bg-muted border border-border text-foreground text-xs flex gap-2 items-start">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                Bot rate <b>{d.botPct}%</b> — if your FB ad campaign is already approved and live, turn OFF{" "}
                <b>FB Ad-Review Protection</b> below. Top bot reasons:&nbsp;
                {d.topBotReasons.map((r: { key: string; count: number }) => `${r.key}(${r.count})`).join(", ")}
              </div>
            </div>
          )}
          {d.botPct <= 40 && d.topBotReasons.length > 0 && (
            <div className="mt-4 text-xs text-[var(--muted-foreground)]">
              <b>Top bot reasons:</b>{" "}
              {d.topBotReasons.map((r: { key: string; count: number }) => `${r.key} (${r.count})`).join(" · ")}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

// ===================== shared UI =====================
const inputCls =
  "w-full bg-card/70 border border-border rounded-xl px-4 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 focus:bg-card transition-all";

function Kpi({
  icon: Icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border p-4 sm:p-5 backdrop-blur-xl transition-all hover:-translate-y-0.5 ${
        accent
          ? "border-primary/30 bg-primary-gradient text-white shadow-glow"
          : "border-border/80 bg-card/70 text-[var(--foreground)] shadow-sm hover:border-primary/30"
      }`}
    >
      <div className="pointer-events-none absolute -top-10 -right-8 h-28 w-28 rounded-full bg-white/10 blur-2xl" />
      <div className="relative flex items-start justify-between">
        <div
          className={`text-[10px] font-extrabold uppercase tracking-[0.16em] ${accent ? "text-white/80" : "text-[var(--muted-foreground)]"}`}
        >
          {label}
        </div>
        <span
          className={`grid h-8 w-8 place-items-center rounded-xl border transition-transform group-hover:scale-110 ${
            accent
              ? "border-white/25 bg-white/15 text-white"
              : "border-border bg-card/80 text-primary"
          }`}
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="relative mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums">
        {value}
      </div>
      {sub && (
        <div
          className={`relative mt-1 text-[11px] font-semibold ${accent ? "text-white/80" : "text-[var(--muted-foreground)]"}`}
        >
          {sub}
        </div>
      )}
    </div>
  );
}
function Panel({
  icon: Icon,
  title,
  subtitle,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="anim-rise rounded-3xl border border-border/80 bg-card/70 backdrop-blur-xl p-5 sm:p-7 shadow-lg">
      <div className="mb-5 flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary-gradient text-white shadow-glow">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-[var(--foreground)]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs sm:text-sm text-[var(--muted-foreground)]">{subtitle}</p>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--muted-foreground)] mb-2 block">
        {label}
      </label>
      {children}
    </div>
  );
}
function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card/70 p-3 transition-colors hover:border-primary/30">
      <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[var(--muted-foreground)]">
        {label}
      </div>
      <div className="mt-1 text-base font-extrabold tabular-nums text-[var(--foreground)]">
        {value}
      </div>
    </div>
  );
}
function Th({ children }: { children?: React.ReactNode }) {
  return (
    <th className="px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[var(--muted-foreground)]">
      {children}
    </th>
  );
}
function Td({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-3 py-3 ${className}`}>{children}</td>;
}
function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex px-2 py-0.5 rounded-md border border-primary/20 bg-primary/10 text-primary text-xs font-bold">
      {children}
    </span>
  );
}
function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    paid: "bg-emerald-500/12 text-emerald-600 border-emerald-500/25",
    completed: "bg-emerald-500/12 text-emerald-600 border-emerald-500/25",
    successful: "bg-emerald-500/12 text-emerald-600 border-emerald-500/25",
    pending: "bg-amber-500/12 text-amber-600 border-amber-500/25",
    expired: "bg-rose-500/12 text-rose-600 border-rose-500/25",
    cancelled: "bg-rose-500/12 text-rose-600 border-rose-500/25",
    rejected: "bg-rose-500/12 text-rose-600 border-rose-500/25",
  };
  const label = status === "paid" ? "successful" : status;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold capitalize ${map[status] ?? "border-border bg-muted text-[var(--muted-foreground)]"}`}
    >
      {label}
    </span>
  );
}

/* ============== Shortener Domains (admin) ============== */
function DomainsTab() {
  const qc = useQueryClient();
  const listFn = useServerFn(listShortenerDomains);
  const addFn = useServerFn(addShortenerDomain);
  const verifyFn = useServerFn(verifyShortenerDomain);
  const primaryFn = useServerFn(setPrimaryShortenerDomain);
  const toggleFn = useServerFn(toggleShortenerDomainActive);
  const delFn = useServerFn(deleteShortenerDomain);

  const q = useQuery({ queryKey: ["sd-list"], queryFn: () => listFn(), staleTime: 15_000 });
  const [domain, setDomain] = useState("");
  const [note, setNote] = useState("");

  const invalidate = () => qc.invalidateQueries({ queryKey: ["sd-list"] });

  const add = useMutation({
    mutationFn: () => addFn({ data: { domain, note: note || undefined } }),
    onSuccess: () => {
      setDomain("");
      setNote("");
      toast.success("Domain added — now verify DNS");
      invalidate();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const verify = useMutation({
    mutationFn: (id: string) => verifyFn({ data: { id } }),
    onSuccess: (r: any) => {
      if (r?.ok) toast.success(r.message);
      else toast.error(r?.message ?? "Verification failed");
      invalidate();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const setPrimary = useMutation({
    mutationFn: (id: string) => primaryFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Primary domain switched. All new short URLs use this domain.");
      invalidate();
      qc.invalidateQueries({ queryKey: ["primary-shortener-domain"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const toggleActive = useMutation({
    mutationFn: (v: { id: string; is_active: boolean }) => toggleFn({ data: v }),
    onSuccess: () => invalidate(),
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const del = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Deleted");
      invalidate();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const domains: any[] = q.data?.domains ?? [];

  return (
    <section className="rounded-3xl border border-border/80 bg-card/60 backdrop-blur-xl p-6 sm:p-8 shadow-[0_20px_60px_-30px_rgba(255,126,95,0.35)]">
      <div className="flex items-center gap-2 mb-4">
        <Globe className="w-5 h-5 text-[var(--primary)]" />
        <h3 className="text-lg font-bold text-[var(--foreground)]">Shortener Domain Pool</h3>
      </div>
      <p className="text-sm text-[var(--muted-foreground)] mb-5">
        Add backup domains that point to your VPS (A record →{" "}
        <span className="font-mono">185.158.133.1</span>). If the current primary gets blocked,
        verify a new one and click <strong>Set Primary</strong> — every short URL instantly uses the
        new domain. Old short URLs on still-resolving domains keep working too.
      </p>

      <div className="grid md:grid-cols-[1fr_1fr_auto] gap-3 mb-6 p-4 rounded-2xl bg-card/60 border border-border/80">
        <input
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="e.g. trk.example.com"
          className="px-4 py-2.5 rounded-xl bg-card border border-[var(--border)] text-sm font-mono outline-none focus:border-[var(--primary)]"
        />
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (optional)"
          className="px-4 py-2.5 rounded-xl bg-card border border-[var(--border)] text-sm outline-none focus:border-[var(--primary)]"
        />
        <Button
          onClick={() => domain.trim() && add.mutate()}
          disabled={add.isPending}
          className="bg-gradient-to-r from-[var(--primary)] to-[var(--primary-glow)] text-primary-foreground"
        >
          <Plus className="w-4 h-4 mr-1" /> Add Domain
        </Button>
      </div>

      {q.isLoading ? (
        <p className="text-sm text-[var(--muted-foreground)]">Loading…</p>
      ) : domains.length === 0 ? (
        <p className="text-sm text-[var(--muted-foreground)]">No domains in pool yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-card/70">
          <table className="w-full text-sm">
            <thead className="bg-[var(--muted)] text-[var(--muted-foreground)]">
              <tr>
                <th className="text-left px-4 py-3">Domain</th>
                <th className="text-left px-4 py-3">DNS Target</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Note</th>
                <th className="text-right px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {domains.map((d) => (
                <tr key={d.id} className="hover:bg-[var(--muted)]">
                  <td className="px-4 py-3 font-mono font-semibold text-[var(--foreground)]">
                    {d.domain}
                    {d.is_primary && (
                      <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
                        <Star className="w-3 h-3" />
                        Primary
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--muted-foreground)]">
                    {d.dns_target}
                  </td>
                  <td className="px-4 py-3">
                    {d.verified ? (
                      <Pill>Verified</Pill>
                    ) : (
                      <span className="text-xs text-foreground font-semibold">Pending DNS</span>
                    )}
                    {!d.is_active && (
                      <span className="ml-2 text-xs text-rose-600 font-semibold">Inactive</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--muted-foreground)]">
                    {d.note ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5 flex-wrap">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => verify.mutate(d.id)}
                        disabled={verify.isPending}
                      >
                        <RefreshCw className="w-3 h-3 mr-1" /> Verify
                      </Button>
                      {!d.is_primary && d.verified && d.is_active && (
                        <Button
                          size="sm"
                          onClick={() => {
                            if (
                              confirm(
                                `Switch primary to ${d.domain}? All new short URLs will use it.`,
                              )
                            )
                              setPrimary.mutate(d.id);
                          }}
                          className="bg-emerald-600 hover:bg-emerald-700 text-primary-foreground"
                        >
                          <Check className="w-3 h-3 mr-1" /> Set Primary
                        </Button>
                      )}
                      {!d.is_primary && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => toggleActive.mutate({ id: d.id, is_active: !d.is_active })}
                        >
                          {d.is_active ? "Disable" : "Enable"}
                        </Button>
                      )}
                      {!d.is_primary && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (confirm(`Delete ${d.domain}?`)) del.mutate(d.id);
                          }}
                          className="border-rose-300 text-rose-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-6 p-4 rounded-2xl bg-muted border border-border text-xs text-foreground space-y-1">
        <p className="font-bold">Setup steps for a new domain:</p>
        <ol className="list-decimal pl-5 space-y-0.5">
          <li>
            At your registrar, add an <strong>A record</strong>:{" "}
            <span className="font-mono">@ → 185.158.133.1</span> (and optionally{" "}
            <span className="font-mono">www → 185.158.133.1</span>).
          </li>
          <li>On the VPS, add the domain to Nginx/Caddy config and issue an SSL cert.</li>
          <li>
            Click <strong>Verify</strong> — DNS check via Cloudflare DoH.
          </li>
          <li>
            Click <strong>Set Primary</strong> when ready. All short links auto-switch.
          </li>
        </ol>
      </div>
    </section>
  );
}

function UserDomainsTab() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListUserCustomDomains);
  const delFn = useServerFn(adminDeleteUserCustomDomain);
  const verifyFn = useServerFn(adminVerifyUserCustomDomain);

  const [search, setSearch] = useState("");

  const q = useQuery({
    queryKey: ["admin-user-custom-domains"],
    queryFn: () => listFn(),
    staleTime: 15_000,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin-user-custom-domains"] });

  const delMut = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Domain deleted successfully");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message || "Failed to delete domain"),
  });

  const verifyMut = useMutation({
    mutationFn: (vars: { id: string; verified: boolean }) => verifyFn({ data: vars }),
    onSuccess: (_, vars) => {
      toast.success(vars.verified ? "Domain marked as Verified" : "Domain marked as Pending");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message || "Failed to update domain status"),
  });

  const allDomains: any[] = q.data ?? [];
  const domains = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return allDomains;
    return allDomains.filter(
      (d) =>
        (d.domain || "").toLowerCase().includes(term) ||
        (d.user_email || "").toLowerCase().includes(term) ||
        (d.user_name || "").toLowerCase().includes(term) ||
        (d.user_id || "").toLowerCase().includes(term),
    );
  }, [allDomains, search]);

  return (
    <Panel
      icon={Globe}
      title="User Custom Domains"
      subtitle={`Manage and monitor all custom domains added by platform users (${allDomains.length} total)`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-xs text-[var(--muted-foreground)]">
          All custom domains registered by users are listed here. You can monitor verification status or manually verify/delete any domain.
        </p>
        <div className="flex items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search domain or user..."
            className="w-56 h-8 text-xs bg-[var(--card)]"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => invalidate()}
            disabled={q.isFetching}
            className="h-8"
            title="Refresh domains"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${q.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-card/70">
        <table className="w-full text-sm">
          <thead className="bg-[var(--muted)] text-[var(--muted-foreground)]">
            <tr>
              <th className="text-left px-4 py-3 font-semibold">Domain</th>
              <th className="text-left px-4 py-3 font-semibold">Owner / Account</th>
              <th className="text-left px-4 py-3 font-semibold">Status</th>
              <th className="text-left px-4 py-3 font-semibold">Created</th>
              <th className="text-right px-4 py-3 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {q.isLoading ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-[var(--muted-foreground)]">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />
                  Loading user domains...
                </td>
              </tr>
            ) : domains.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-[var(--muted-foreground)]">
                  {search ? "No user domains match your search." : "No user custom domains added yet."}
                </td>
              </tr>
            ) : (
              domains.map((d: any) => (
                <tr key={d.id} className="hover:bg-[var(--muted)]/50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-primary shrink-0" />
                      <span className="font-mono font-bold text-[var(--foreground)]">{d.domain}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-medium text-[var(--foreground)]">{d.user_email || d.user_id}</div>
                    {d.user_name && (
                      <div className="text-[11px] text-[var(--muted-foreground)]">{d.user_name}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => verifyMut.mutate({ id: d.id, verified: !d.verified })}
                      disabled={verifyMut.isPending}
                      title="Click to toggle verification status"
                      className="cursor-pointer focus:outline-none"
                    >
                      {d.verified ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold hover:bg-emerald-500/25 transition-all">
                          <Check className="w-3 h-3" />
                          <span>Verified</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-bold hover:bg-amber-500/25 transition-all">
                          <AlertCircle className="w-3 h-3" />
                          <span>Pending DNS</span>
                        </span>
                      )}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--muted-foreground)]">
                    {new Date(d.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => verifyMut.mutate({ id: d.id, verified: !d.verified })}
                        disabled={verifyMut.isPending}
                        title={d.verified ? "Mark as Pending" : "Force Verify Domain"}
                        className="h-7 text-xs px-2"
                      >
                        {d.verified ? "Unverify" : "Verify"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (confirm(`Are you sure you want to delete user domain "${d.domain}"?`)) {
                            delMut.mutate(d.id);
                          }
                        }}
                        disabled={delMut.isPending}
                        className="h-7 w-7 p-0 border-rose-300 text-rose-600 hover:bg-rose-500/10"
                        title="Delete domain"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ============================================================================
// SUPPORT TAB (Admin)
// ============================================================================
function SupportTab() {
  const qc = useQueryClient();
  const statusFn = useServerFn(getSupportStatus);
  const toggleFn = useServerFn(toggleSupport);
  const listFn = useServerFn(adminListTickets);
  const replyFn = useServerFn(adminReplyTicket);
  const closeFn = useServerFn(adminCloseTicket);
  const delFn = useServerFn(adminDeleteTicket);

  const [filter, setFilter] = useState<"all" | "open" | "replied" | "closed">("open");
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  const statusQ = useQuery({
    queryKey: ["support-status-admin"],
    queryFn: () => statusFn(),
    staleTime: 30_000,
  });
  const ticketsQ = useQuery({
    queryKey: ["admin-tickets", filter],
    queryFn: () => listFn({ data: { status: filter, limit: 200 } }),
    staleTime: 15_000,
  });

  const toggleMut = useMutation({
    mutationFn: (enabled: boolean) => toggleFn({ data: { enabled } }),
    onSuccess: (r) => {
      toast.success(r.enabled ? "Support enabled" : "Support disabled");
      qc.invalidateQueries({ queryKey: ["support-status-admin"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const replyMut = useMutation({
    mutationFn: (d: { ticket_id: string; reply: string }) => replyFn({ data: d }),
    onSuccess: (_r, vars) => {
      toast.success("Reply sent");
      setReplyMap((m) => ({ ...m, [vars.ticket_id]: "" }));
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const closeMut = useMutation({
    mutationFn: (id: string) => closeFn({ data: { ticket_id: id } }),
    onSuccess: () => {
      toast.success("Closed");
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
    },
  });
  const delMut = useMutation({
    mutationFn: (id: string) => delFn({ data: { ticket_id: id } }),
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["admin-tickets"] });
    },
  });

  const enabled = statusQ.data?.enabled !== false;
  const tickets = ticketsQ.data ?? [];

  return (
    <section className="mt-6 space-y-5">
      <div className="rounded-2xl glass-card p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center ${enabled ? "bg-gradient-to-br from-emerald-400 to-emerald-600" : "bg-gradient-to-br from-gray-400 to-gray-600"} shadow-md`}
          >
            <LifeBuoy className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-[var(--foreground)]">Support System</div>
            <div className="text-[11px] text-[var(--muted-foreground)]">
              {enabled ? "Users can send messages" : "New tickets are disabled"}
            </div>
          </div>
        </div>
        <button
          onClick={() => toggleMut.mutate(!enabled)}
          disabled={toggleMut.isPending}
          className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition-all ${enabled ? "bg-red-50 text-red-700 hover:bg-red-100 border border-red-200" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"}`}
        >
          {enabled ? (
            <>
              <PowerOff className="w-3.5 h-3.5" /> Disable
            </>
          ) : (
            <>
              <Power className="w-3.5 h-3.5" /> Enable
            </>
          )}
        </button>
      </div>

      <div className="flex gap-1 bg-[var(--border)]/60 p-1 rounded-xl w-fit">
        {(["all", "open", "replied", "closed"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold capitalize transition-all ${filter === s ? "bg-[var(--primary)] text-primary-foreground shadow-sm" : "text-[var(--muted-foreground)] hover:text-[var(--muted-foreground)]"}`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {ticketsQ.isLoading && (
          <div className="text-xs text-[var(--muted-foreground)] p-6 text-center">Loading…</div>
        )}
        {!ticketsQ.isLoading && tickets.length === 0 && (
          <div className="text-xs text-[var(--muted-foreground)] p-10 text-center glass-card rounded-2xl">
            No tickets
          </div>
        )}
        {tickets.map((t: any) => (
          <div key={t.id} className="rounded-2xl glass-card p-5">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className={`text-[9.5px] font-extrabold uppercase px-2 py-0.5 rounded-full ${t.status === "open" ? "bg-muted text-foreground" : t.status === "replied" ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"}`}
                  >
                    {t.status}
                  </span>
                  <span className="text-[10px] text-[var(--muted-foreground)]">
                    {new Date(t.created_at).toLocaleString()}
                  </span>
                </div>
                <div className="font-bold text-sm text-[var(--foreground)]">{t.subject}</div>
                <div className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                  From: {t.user_email ?? t.user_name ?? t.user_id}
                </div>
              </div>
              <div className="flex gap-1.5 shrink-0">
                {t.status !== "closed" && (
                  <button
                    onClick={() => closeMut.mutate(t.id)}
                    className="w-8 h-8 rounded-lg bg-muted hover:bg-border text-muted-foreground flex items-center justify-center"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={() => {
                    if (confirm("Delete?")) delMut.mutate(t.id);
                  }}
                  className="w-8 h-8 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="rounded-xl bg-[var(--muted)] border border-[var(--border)] p-3 mb-3">
              <div className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase mb-1">
                User message
              </div>
              <div className="text-[12.5px] whitespace-pre-wrap leading-relaxed">{t.message}</div>
            </div>
            {t.admin_reply && (
              <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-3 mb-3">
                <div className="text-[10px] font-bold text-emerald-700 uppercase mb-1">
                  Previous reply
                </div>
                <div className="text-[12.5px] whitespace-pre-wrap leading-relaxed">
                  {t.admin_reply}
                </div>
              </div>
            )}
            {t.status !== "closed" && (
              <div className="flex gap-2">
                <textarea
                  value={replyMap[t.id] ?? ""}
                  onChange={(e) => setReplyMap((m) => ({ ...m, [t.id]: e.target.value }))}
                  placeholder="Type your reply…"
                  rows={2}
                  className="flex-1 bg-muted/70 border border-border rounded-xl py-2 px-3 text-sm focus:outline-none focus:border-[var(--primary)]/50 resize-none"
                />
                <button
                  onClick={() => {
                    const r = (replyMap[t.id] ?? "").trim();
                    if (!r) return toast.error("Reply empty");
                    replyMut.mutate({ ticket_id: t.id, reply: r });
                  }}
                  disabled={replyMut.isPending}
                  className="px-4 rounded-xl bg-primary-gradient text-white font-bold text-xs shadow-md hover:shadow-lg inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

// ============================================================================
// BROADCASTS TAB (Admin)
// ============================================================================
const BROADCAST_ICONS = [
  { id: "sparkles", Icon: Sparkles },
  { id: "megaphone", Icon: Megaphone },
  { id: "gift", Icon: Gift },
  { id: "crown", Icon: Crown },
  { id: "rocket", Icon: Rocket },
  { id: "trophy", Icon: Trophy },
  { id: "star", Icon: Star },
  { id: "zap", Icon: Zap },
  { id: "info", Icon: Info },
  { id: "warning", Icon: AlertTriangle },
];
const BROADCAST_TONES = [
  { id: "premium", label: "Premium", cls: "from-[var(--primary)] to-[var(--primary-glow)]" },
  { id: "info", label: "Info", cls: "from-blue-500 to-blue-600" },
  { id: "success", label: "Success", cls: "from-emerald-500 to-emerald-600" },
  { id: "warning", label: "Warning", cls: "from-primary to-primary-glow" },
] as const;

function BroadcastsTab() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListBroadcasts);
  const createFn = useServerFn(adminCreateBroadcast);
  const toggleFn = useServerFn(adminToggleBroadcast);
  const delFn = useServerFn(adminDeleteBroadcast);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const icon = "sparkles";
  const [tone, setTone] = useState<"premium" | "info" | "success" | "warning">("premium");

  const listQ = useQuery({
    queryKey: ["admin-broadcasts"],
    queryFn: () => listFn(),
    staleTime: 30_000,
  });

  const createMut = useMutation({
    mutationFn: (d: any) => createFn({ data: d }),
    onSuccess: () => {
      toast.success("Broadcast sent to all users");
      setTitle("");
      setBody("");
      qc.invalidateQueries({ queryKey: ["admin-broadcasts"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const toggleMut = useMutation({
    mutationFn: (d: { id: string; is_active: boolean }) => toggleFn({ data: d }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-broadcasts"] }),
  });
  const delMut = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["admin-broadcasts"] });
    },
  });

  const items = listQ.data ?? [];
  const PreviewIcon = BROADCAST_ICONS.find((i) => i.id === icon)?.Icon ?? Sparkles;
  const previewTone = BROADCAST_TONES.find((t) => t.id === tone) ?? BROADCAST_TONES[0];

  return (
    <section className="mt-6 grid grid-cols-1 lg:grid-cols-5 gap-5">
      {/* Composer */}
      <div className="lg:col-span-2 space-y-4">
        <div className="rounded-2xl glass-card overflow-hidden">
          <div className="px-5 py-4 bg-primary/5 border-b border-border flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[var(--primary)]" />
            <h3 className="text-sm font-extrabold">Send Broadcast</h3>
          </div>
          <div className="p-5 space-y-3">
            <div>
              <label className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase">
                Title
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                className="mt-1 w-full bg-muted/70 border border-border rounded-xl py-2 px-3 text-sm focus:outline-none focus:border-[var(--primary)]/50"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase">
                  Message ({body.length}/2000) — Markdown supported
                </label>
              </div>
              <div className="flex flex-wrap gap-1 mb-1.5">
                {[
                  { label: "B", title: "Bold", wrap: "**" },
                  { label: "I", title: "Italic", wrap: "*" },
                  { label: "H", title: "Heading", prefix: "## " },
                  { label: "• List", title: "Bullet", prefix: "- " },
                  { label: "1. List", title: "Numbered", prefix: "1. " },
                  { label: "Link", title: "Link", insert: "[text](https://)" },
                  { label: "---", title: "Divider", insert: "\n---\n" },
                ].map((b) => (
                  <button
                    key={b.label}
                    type="button"
                    onClick={() => {
                      const el = document.getElementById(
                        "broadcast-body",
                      ) as HTMLTextAreaElement | null;
                      if (!el) return;
                      const s = el.selectionStart,
                        e = el.selectionEnd;
                      const sel = body.slice(s, e);
                      let next = body;
                      if (b.wrap)
                        next =
                          body.slice(0, s) +
                          b.wrap +
                          (sel || b.title.toLowerCase()) +
                          b.wrap +
                          body.slice(e);
                      else if (b.prefix)
                        next = body.slice(0, s) + b.prefix + (sel || b.title) + body.slice(e);
                      else if (b.insert) next = body.slice(0, s) + b.insert + body.slice(e);
                      setBody(next.slice(0, 2000));
                      setTimeout(() => el.focus(), 0);
                    }}
                    title={b.title}
                    className="text-[10px] font-bold px-2 py-1 rounded-md bg-[var(--muted)] border border-[var(--border)] text-[var(--muted-foreground)] hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <textarea
                id="broadcast-body"
                value={body}
                onChange={(e) => setBody(e.target.value.slice(0, 2000))}
                rows={8}
                placeholder={
                  "## 🏆 The Prize: $500 Bonus\n\nDear members,\n\n**Event Timeline:**\n- Start: Right now\n- End: July 15th\n\n1. Fire up your links\n2. Scale your traffic\n3. Monitor dashboard"
                }
                className="w-full bg-muted/70 border border-border rounded-xl py-2 px-3 text-sm focus:outline-none focus:border-[var(--primary)]/50 resize-y font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase">
                Tone
              </label>
              <div className="mt-1 grid grid-cols-2 gap-1.5">
                {BROADCAST_TONES.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTone(t.id)}
                    className={`py-2 rounded-lg text-[11px] font-bold transition-all ${tone === t.id ? `bg-gradient-to-r ${t.cls} text-primary-foreground shadow-md` : "bg-[var(--muted)] border border-[var(--border)] text-[var(--muted-foreground)]"}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <button
              onClick={() => {
                if (!title.trim() || !body.trim()) return toast.error("Title + message required");
                createMut.mutate({ title: title.trim(), body: body.trim(), icon, tone });
              }}
              disabled={createMut.isPending}
              className="w-full bg-primary-gradient text-white font-bold text-sm py-3 rounded-xl shadow-lg shadow-glow hover:shadow-xl flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />{" "}
              {createMut.isPending ? "Sending…" : "Broadcast to all users"}
            </button>
          </div>
        </div>

        {/* Preview */}
        {(title || body) && (
          <div className="rounded-2xl glass-card p-4">
            <div className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase mb-3">
              Live preview
            </div>
            <div className="flex gap-3">
              <div
                className={`w-10 h-10 rounded-xl bg-gradient-to-br ${previewTone.cls} flex items-center justify-center shadow-md`}
              >
                <PreviewIcon className="w-5 h-5 text-primary-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-extrabold text-[var(--foreground)]">
                  {title || "Title…"}
                </div>
                <div className="mt-1">
                  {body ? (
                    <BroadcastMarkdown>{body}</BroadcastMarkdown>
                  ) : (
                    <div className="text-[11.5px] text-[var(--muted-foreground)]">
                      Your message…
                    </div>
                  )}
                </div>
                {tone === "premium" && (
                  <span
                    className={`inline-block mt-2 text-[9.5px] font-extrabold px-2 py-0.5 rounded-full bg-gradient-to-r ${previewTone.cls} text-primary-foreground uppercase`}
                  >
                    ✨ Premium
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* List */}
      <div className="lg:col-span-3 space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--muted-foreground)]">
            Published notices
          </div>
          <div className="flex items-center gap-2 text-[10px] font-bold">
            <span className="px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
              {items.filter((b: any) => b.is_active).length} live
            </span>
            <span className="px-2 py-1 rounded-full bg-[var(--muted)] text-[var(--muted-foreground)] border border-[var(--border)]">
              {items.length} total
            </span>
          </div>
        </div>
        {listQ.isLoading && (
          <div className="text-xs text-[var(--muted-foreground)] p-6 text-center">Loading…</div>
        )}
        {!listQ.isLoading && items.length === 0 && (
          <div className="text-xs text-[var(--muted-foreground)] p-10 text-center glass-card rounded-2xl">
            No broadcasts yet
          </div>
        )}
        {items.map((b: any) => {
          const Icon = BROADCAST_ICONS.find((i) => i.id === b.icon)?.Icon ?? Sparkles;
          const t = BROADCAST_TONES.find((x) => x.id === b.tone) ?? BROADCAST_TONES[0];
          return (
            <div
              key={b.id}
              className={`group relative rounded-2xl glass-card overflow-hidden transition-all duration-300 hover:-translate-y-0.5 ${b.is_active ? "" : "opacity-55"}`}
            >
              <span className={`absolute inset-y-0 left-0 w-1 bg-gradient-to-b ${t.cls}`} />
              <div className="p-4 pl-5 flex gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${t.cls} flex items-center justify-center shadow-lg shrink-0 group-hover:scale-105 transition-transform`}
                >
                  <Icon className="w-5 h-5 text-primary-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold text-sm truncate">{b.title}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] font-semibold text-[var(--muted-foreground)]">
                        <span
                          className={`px-1.5 py-0.5 rounded-md bg-gradient-to-r ${t.cls} text-primary-foreground uppercase tracking-wide`}
                        >
                          {t.label}
                        </span>
                        <span>{new Date(b.created_at).toLocaleString()}</span>
                      </div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => toggleMut.mutate({ id: b.id, is_active: !b.is_active })}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition-colors ${b.is_active ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30" : "bg-[var(--muted)] text-[var(--muted-foreground)] border-[var(--border)]"}`}
                      >
                        {b.is_active ? "● Live" : "Paused"}
                      </button>
                      <button
                        onClick={() => {
                          if (confirm("Delete?")) delMut.mutate(b.id);
                        }}
                        className="w-7 h-7 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-500 flex items-center justify-center"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2">
                    <BroadcastMarkdown muted>{b.body}</BroadcastMarkdown>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================
// Errors Tab — runtime error / bug viewer (admin debugging)
// ============================================================
function ErrorsTab() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListErrors);
  const statsFn = useServerFn(adminErrorStats);
  const resolveFn = useServerFn(adminResolveError);
  const deleteFn = useServerFn(adminDeleteError);
  const clearFn = useServerFn(adminClearResolvedErrors);
  const [source, setSource] = useState<string>("");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const stats = useQuery({
    queryKey: ["adminErrorStats"],
    queryFn: () => statsFn(),
    refetchInterval: 60_000,
    staleTime: 60_000,
  });
  const rows = useQuery({
    queryKey: ["adminListErrors", source, onlyOpen],
    queryFn: () => listFn(),
    refetchInterval: 60_000,
    staleTime: 60_000,
  });

  const resolveM = useMutation({
    mutationFn: (v: { id: string; is_resolved: boolean }) => resolveFn({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["adminListErrors"] });
      qc.invalidateQueries({ queryKey: ["adminErrorStats"] });
    },
  });
  const deleteM = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["adminListErrors"] });
      qc.invalidateQueries({ queryKey: ["adminErrorStats"] });
      toast.success("Deleted");
    },
  });
  const clearM = useMutation({
    mutationFn: () => clearFn(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["adminListErrors"] });
      qc.invalidateQueries({ queryKey: ["adminErrorStats"] });
      toast.success("Cleared resolved");
    },
  });

  const sources = Object.keys(stats.data?.bySource ?? {}).sort();

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatBox
          label="Total"
          value={stats.data?.total ?? 0}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <StatBox
          label="Last 24h"
          value={stats.data?.last24h ?? 0}
          icon={<Clock className="h-4 w-4" />}
        />
        <StatBox label="Open" value={stats.data?.open ?? 0} icon={<Bot className="h-4 w-4" />} />
        <StatBox label="Sources" value={sources.length} icon={<Info className="h-4 w-4" />} />
      </div>

      <div className="flex flex-wrap items-center gap-2 bg-card/60 backdrop-blur border border-[var(--primary)]/20 rounded-2xl p-3">
        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="text-sm bg-card border border-[var(--primary)]/30 rounded-lg px-3 py-1.5"
        >
          <option value="">All sources</option>
          {sources.map((s) => (
            <option key={s} value={s}>
              {s} ({stats.data?.bySource?.[s] ?? 0})
            </option>
          ))}
        </select>
        <label className="text-sm flex items-center gap-2">
          <input
            type="checkbox"
            checked={onlyOpen}
            onChange={(e) => setOnlyOpen(e.target.checked)}
          />
          Only unresolved
        </label>
        <Button size="sm" variant="outline" onClick={() => rows.refetch()}>
          <RefreshCw className="h-4 w-4 mr-1" /> Refresh
        </Button>
        <Button
          size="sm"
          variant="destructive"
          onClick={() => {
            if (confirm("Delete all resolved errors?")) clearM.mutate();
          }}
        >
          <Trash2 className="h-4 w-4 mr-1" /> Clear resolved
        </Button>
        <span className="ml-auto text-xs text-[var(--muted-foreground)]/60">
          Auto-refresh 15s • cap 10k rows
        </span>
      </div>

      <div className="bg-card/60 backdrop-blur border border-[var(--primary)]/20 rounded-2xl overflow-hidden">
        {rows.isLoading ? (
          <div className="p-8 text-center text-[var(--muted-foreground)]/60">Loading…</div>
        ) : (rows.data?.rows.length ?? 0) === 0 ? (
          <div className="p-8 text-center text-[var(--muted-foreground)]/60">No errors 🎉</div>
        ) : (
          <ul className="divide-y divide-[var(--primary)]/15">
            {rows.data?.rows.map((r) => {
              const isOpen = expanded === r.id;
              return (
                <li key={r.id} className="p-3 hover:bg-[var(--muted)]/60">
                  <div className="flex items-start gap-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        r.level === "error"
                          ? "bg-red-100 text-red-700"
                          : r.level === "warn"
                            ? "bg-yellow-100 text-yellow-700"
                            : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {r.level}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] bg-[var(--primary)]/15 text-[var(--primary)] font-semibold">
                      {r.source}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{r.message}</div>
                      <div className="text-xs text-[var(--muted-foreground)]/60">
                        {new Date(r.created_at).toLocaleString()}
                        {r.link_id ? ` • link:${r.link_id.slice(0, 8)}` : ""}
                        {r.is_resolved ? " • ✅ resolved" : ""}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setExpanded(isOpen ? null : r.id)}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => resolveM.mutate({ id: r.id, is_resolved: !r.is_resolved })}
                      title={r.is_resolved ? "Mark unresolved" : "Mark resolved"}
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (confirm("Delete this error?")) deleteM.mutate(r.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                  {isOpen && (
                    <div className="mt-2 ml-2 space-y-2 text-xs">
                      {r.context && (
                        <pre className="bg-black/5 rounded p-2 overflow-x-auto whitespace-pre-wrap break-all">
                          {typeof r.context === "string"
                            ? r.context
                            : JSON.stringify(r.context, null, 2)}
                        </pre>
                      )}
                      {r.stack && (
                        <pre className="bg-black/5 rounded p-2 overflow-x-auto whitespace-pre-wrap break-all max-h-64">
                          {r.stack}
                        </pre>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function StatBox({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="bg-card/60 backdrop-blur border border-[var(--primary)]/20 rounded-2xl p-4">
      <div className="flex items-center gap-2 text-[var(--muted-foreground)]/70 text-xs">
        {icon} {label}
      </div>
      <div className="text-2xl font-bold mt-1">{value.toLocaleString()}</div>
    </div>
  );
}

function ResetAllClicksPanel() {
  const qc = useQueryClient();
  const resetFn = useServerFn(adminResetAllClicks);
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<{ cleared?: number; reset_at?: string } | null>(
    null,
  );

  const onReset = async () => {
    if (
      !confirm(
        "Reset ALL clicks for every user now? Links and accounts will NOT be affected. This cannot be undone.",
      )
    )
      return;
    if (!confirm("Are you absolutely sure? Type OK in the next prompt to confirm.")) return;
    const ans = prompt('Type "RESET" to confirm:');
    if (ans !== "RESET") {
      toast.error("Cancelled");
      return;
    }
    try {
      setRunning(true);
      const r: any = await resetFn();
      setLastResult({ cleared: r?.cleared, reset_at: r?.reset_at });
      toast.success(
        `Cleared ${Number(r?.cleared ?? 0).toLocaleString()} click rows. All users will see a notice on next login.`,
      );
      qc.invalidateQueries({ queryKey: ["admin-purge-status"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Reset failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <Panel
      icon={RefreshCw}
      title="Reset All Clicks"
      subtitle="Wipe every click record across all users (links & accounts preserved)"
    >
      <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200">
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1">
            <h4 className="font-bold text-rose-800">Full Click Reset</h4>
            <p className="text-sm text-rose-700 mt-1">
              Deletes every raw click, daily stat, and resets all link/user click counters to 0.
              Runs automatically every Sunday 03:00 UTC. Users will see a one-time popup on next
              login.
            </p>
            {lastResult && (
              <p className="text-xs text-rose-700/80 mt-2 font-mono">
                Last manual reset: {lastResult.cleared?.toLocaleString()} rows cleared @{" "}
                {lastResult.reset_at?.slice(0, 19).replace("T", " ")} UTC
              </p>
            )}
          </div>
          <Button
            onClick={onReset}
            disabled={running}
            className="bg-rose-600 hover:bg-rose-700 text-primary-foreground"
          >
            {running ? "Resetting…" : "Reset Now"}
          </Button>
        </div>
      </div>
    </Panel>
  );
}

function MaintenanceTab() {
  const qc = useQueryClient();
  const inactiveFn = useServerFn(adminGetInactiveUsers);
  const delUsersFn = useServerFn(adminDeleteUsers);
  const getStatusFn = useServerFn(adminGetPurgeStatus);
  const purgeBatchFn = useServerFn(adminPurgeBatch);

  const dormantFn = useServerFn(adminGetDormantUsers);
  const status15Fn = useServerFn(adminGet15DaysInactiveStatus);
  const purge15Fn = useServerFn(adminPurge15DaysInactive);

  const status15Q = useQuery({
    queryKey: ["admin-15d-status"],
    queryFn: () => status15Fn(),
    staleTime: 30_000,
  });
  const [purge14Pending, setPurge14Pending] = useState(false);
  const [dormantDays, setDormantDays] = useState(14);
  const [dormantSelected, setDormantSelected] = useState<Set<string>>(new Set());

  const q = useQuery({ queryKey: ["admin-inactive-users"], queryFn: () => inactiveFn() });
  const dormantQ = useQuery({
    queryKey: ["admin-dormant-users", dormantDays],
    queryFn: () => dormantFn({ data: { days: dormantDays } }),
  });
  const statusQ = useQuery({ queryKey: ["admin-purge-status"], queryFn: () => getStatusFn() });

  const [purging, setPurging] = useState(false);
  const [progress, setProgress] = useState({
    total: 0,
    deleted: 0,
    phase: "" as "" | "clicks" | "errors" | "done",
  });

  const runBatchedPurge = async () => {
    if (!confirm("Run maintenance now? This will purge old click logs in batches.")) return;
    try {
      setPurging(true);
      const status = await getStatusFn();
      const total = (status.oldClicks ?? 0) + (status.oldErrors ?? 0);
      setProgress({ total, deleted: 0, phase: "clicks" });

      if (total === 0) {
        setProgress({ total: 0, deleted: 0, phase: "done" });
        toast.success("Nothing to purge — already clean ✨");
        setPurging(false);
        return;
      }

      let deletedSoFar = 0;
      // Phase 1: clicks
      while (true) {
        const r = await purgeBatchFn({ data: { target: "clicks", batchSize: 2000 } });
        deletedSoFar += r.deleted;
        setProgress({ total, deleted: deletedSoFar, phase: "clicks" });
        if (r.done) break;
      }
      // Phase 2: error_logs
      setProgress({ total, deleted: deletedSoFar, phase: "errors" });
      while (true) {
        const r = await purgeBatchFn({ data: { target: "errors", batchSize: 2000 } });
        deletedSoFar += r.deleted;
        setProgress({ total, deleted: deletedSoFar, phase: "errors" });
        if (r.done) break;
      }

      setProgress({ total, deleted: deletedSoFar, phase: "done" });
      toast.success(`Maintenance completed: ${deletedSoFar.toLocaleString()} rows purged.`);
      qc.invalidateQueries({ queryKey: ["admin-purge-status"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Purge failed");
    } finally {
      setPurging(false);
    }
  };

  const delUsers = useMutation({
    mutationFn: (ids: string[]) => delUsersFn({ data: { ids } }),
    onSuccess: () => {
      toast.success("Selected accounts deleted.");
      qc.invalidateQueries({ queryKey: ["admin-inactive-users"] });
      qc.invalidateQueries({ queryKey: ["admin-dormant-users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const inactiveUsers = q.data ?? [];
  const pct =
    progress.total > 0 ? Math.min(100, Math.round((progress.deleted / progress.total) * 100)) : 0;
  const eligible = (statusQ.data?.oldClicks ?? 0) + (statusQ.data?.oldErrors ?? 0);

  return (
    <div className="space-y-6">
      <Panel icon={RefreshCw} title="System Maintenance" subtitle="Run manual maintenance tasks">
        <div className="p-4 rounded-2xl bg-muted border border-border">
          <div className="flex items-center justify-between gap-4">
            <div className="flex-1">
              <h4 className="font-bold text-foreground">Purge Raw Click Logs</h4>
              <p className="text-sm text-foreground mt-1">
                Archives lifetime totals first, then deletes raw per-click records older than 7
                days. Totals, earnings and daily charts are kept forever.
              </p>
              <p className="text-xs text-foreground/80 mt-1">
                Eligible for purge: <b>{(statusQ.data?.oldClicks ?? 0).toLocaleString()}</b> clicks
                {" + "}
                <b>{(statusQ.data?.oldErrors ?? 0).toLocaleString()}</b> error logs
                {" = "}
                <b>{eligible.toLocaleString()}</b> total
              </p>
            </div>
            <Button
              onClick={runBatchedPurge}
              disabled={purging}
              className="bg-foreground hover:bg-foreground text-primary-foreground"
            >
              {purging ? "Purging…" : "Run Now"}
            </Button>
          </div>

          {(purging || progress.phase === "done") && (
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-foreground">
                <span>
                  {progress.phase === "clicks" && "Phase 1/2: Purging old clicks…"}
                  {progress.phase === "errors" && "Phase 2/2: Purging old error logs…"}
                  {progress.phase === "done" && "✅ Completed"}
                </span>
                <span className="font-mono">
                  {progress.deleted.toLocaleString()} / {progress.total.toLocaleString()} ({pct}%)
                </span>
              </div>
              <Progress value={pct} className="h-3" />
            </div>
          )}
        </div>
      </Panel>

      <ResetAllClicksPanel />

      <QuotaSyncTestPanel />
      <QuotaSyncStatusPanel />

      <Panel
        icon={UserX}
        title="14-Day Inactive Auto-Purge"
        subtitle="Deletes accounts inactive for >= 14 days (no login & no traffic) and dead links (0 clicks, >= 14 days). Notifies purged users upon login."
      >
        <div className="p-4 rounded-2xl bg-muted border border-border flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5 flex-1">
            <h4 className="font-bold text-foreground">14-Day Inactive Accounts & Dead Links</h4>
            <p className="text-sm text-foreground/80">
              Users who have not logged in and have generated 0 traffic in the last 14 days will have their accounts, links, and data permanently deleted. Admin accounts are permanently protected.
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-2 text-xs font-mono">
              <span className="bg-rose-500/10 text-rose-500 px-2.5 py-1 rounded-md border border-rose-500/20">
                Dormant accounts: <b>{status15Q.data?.dormantUsersCount ?? 0}</b>
              </span>
              <span className="bg-amber-500/10 text-amber-500 px-2.5 py-1 rounded-md border border-amber-500/20">
                Dead links (0 clicks, &ge;14d): <b>{status15Q.data?.deadLinksCount ?? 0}</b>
              </span>
            </div>
          </div>
          <Button
            variant="destructive"
            disabled={purge14Pending || status15Q.isLoading}
            onClick={async () => {
              if (
                !confirm(
                  `Are you sure you want to purge all accounts inactive for 14+ days (${status15Q.data?.dormantUsersCount ?? 0} users) and dead links (${status15Q.data?.deadLinksCount ?? 0} links)?\n\nDeleted users will see an English inactivity notice when they attempt to log in.`
                )
              ) {
                return;
              }
              try {
                setPurge14Pending(true);
                const res = await purge15Fn();
                toast.success(
                  `Purged ${res.deletedUsersCount} inactive accounts and ${res.deletedLinksCount} dead links.`
                );
                qc.invalidateQueries({ queryKey: ["admin-15d-status"] });
                qc.invalidateQueries({ queryKey: ["admin-dormant-users"] });
                qc.invalidateQueries({ queryKey: ["admin-inactive-users"] });
              } catch (err: any) {
                toast.error(err?.message || "Failed to purge inactive accounts");
              } finally {
                setPurge14Pending(false);
              }
            }}
          >
            <Trash2 className="w-4 h-4 mr-2" />
            {purge14Pending ? "Purging Inactive…" : "Purge 14-Day Inactive Now"}
          </Button>
        </div>
      </Panel>

      <Panel
        icon={Users}
        title="Dormant Users"
        subtitle="Filter accounts with no login for N days — delete them with all links & click data"
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <label className="text-sm text-[var(--muted-foreground)]">No login for</label>
          <select
            value={dormantDays}
            onChange={(e) => {
              setDormantDays(Number(e.target.value));
              setDormantSelected(new Set());
            }}
            className="rounded-lg border border-[var(--border)] bg-card px-3 py-1.5 text-sm"
          >
            {[14, 30, 45, 60, 90, 180].map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </select>
          <span className="text-sm text-[var(--muted-foreground)]">
            {(dormantQ.data ?? []).length} account(s) matched
          </span>
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const all = (dormantQ.data ?? []).map((u: any) => u.id);
                setDormantSelected((prev) => (prev.size === all.length ? new Set() : new Set(all)));
              }}
            >
              Select all
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={dormantSelected.size === 0 || delUsers.isPending}
              onClick={() => {
                if (
                  confirm(
                    `Delete ${dormantSelected.size} dormant account(s) with all links and click data? This cannot be undone.`,
                  )
                ) {
                  delUsers.mutate([...dormantSelected]);
                  setDormantSelected(new Set());
                }
              }}
            >
              <Trash2 className="w-4 h-4 mr-1.5" /> Delete selected
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-card/70">
          <table className="w-full text-sm">
            <thead className="bg-[var(--muted)] text-[var(--muted-foreground)]">
              <tr>
                <th className="px-4 py-3 w-10"></th>
                <th className="text-left px-4 py-3">Email</th>
                <th className="text-left px-4 py-3">Joined</th>
                <th className="text-left px-4 py-3">Last login</th>
                <th className="text-right px-4 py-3">Idle days</th>
                <th className="text-right px-4 py-3">Links</th>
                <th className="text-right px-4 py-3">Lifetime clicks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {(dormantQ.data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[var(--muted-foreground)]">
                    No dormant accounts for this filter.
                  </td>
                </tr>
              ) : (
                (dormantQ.data ?? []).map((u: any) => (
                  <tr key={u.id} className="hover:bg-[var(--muted)]">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${u.email}`}
                        checked={dormantSelected.has(u.id)}
                        onChange={() =>
                          setDormantSelected((prev) => {
                            const next = new Set(prev);
                            if (next.has(u.id)) next.delete(u.id);
                            else next.add(u.id);
                            return next;
                          })
                        }
                        className="w-4 h-4 accent-primary cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3 font-medium">{u.email}</td>
                    <td className="px-4 py-3 text-xs">
                      {new Date(u.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {u.last_login_at ? new Date(u.last_login_at).toLocaleDateString() : "Never"}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{u.days_inactive}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{u.links_count}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">
                      {Number(u.total_clicks).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-[var(--muted-foreground)]">
          Nothing is deleted automatically. Data is only removed when you delete an account here.
        </p>
      </Panel>

      <Panel
        icon={Users}
        title="Never-activated Users"
        subtitle="Signed up >7 days ago and never used the service"
      >
        <p className="text-sm text-[var(--muted-foreground)]">
          Found {inactiveUsers.length} such accounts.
        </p>
      </Panel>
    </div>
  );
}

function QuotaSyncTestPanel() {
  const testFn = useServerFn(adminTestQuotaSync);
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [pkg, setPkg] = useState("monthly");
  const [result, setResult] = useState<Awaited<ReturnType<typeof testFn>> | null>(null);
  const [running, setRunning] = useState(false);

  const run = async () => {
    if (!email.trim()) {
      toast.error("Enter a user email");
      return;
    }
    setRunning(true);
    setResult(null);
    try {
      const r = await testFn({ data: { email: email.trim().toLowerCase(), package_slug: pkg } });
      setResult(r);
      if (r.pass) toast.success("Quota sync test PASSED ✅");
      else toast.error("Quota sync test FAILED ❌ — see log below");
      qc.invalidateQueries({ queryKey: ["admin-quota-sync-status"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Test failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <Panel
      icon={ShieldCheck}
      title="Quota Sync Test"
      subtitle="Read-only verification — this never changes quota, usage, or expiry"
    >
      <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <Label className="text-xs font-bold text-sky-900">Test user email</Label>
            <Input
              type="email"
              placeholder="user@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <Label className="text-xs font-bold text-sky-900">Package to apply</Label>
            <select
              value={pkg}
              onChange={(e) => setPkg(e.target.value)}
              className="mt-1 w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="monthly">monthly</option>
              <option value="lifetime">lifetime</option>
              <option value="unlimited">unlimited</option>
              <option value="free">free</option>
            </select>
          </div>
        </div>
        <Button
          onClick={run}
          disabled={running}
          className="bg-sky-600 hover:bg-sky-700 text-primary-foreground"
        >
          {running ? "Checking…" : "Check Quota Sync"}
        </Button>

        {result && (
          <div className="space-y-3 pt-2">
            <div
              className={`p-3 rounded-xl border ${result.pass ? "bg-emerald-50 border-emerald-300 text-emerald-900" : "bg-rose-50 border-rose-300 text-rose-900"}`}
            >
              <div className="font-bold text-sm">
                {result.pass
                  ? "🎉 PASS — Quota sync is working"
                  : "🚨 FAIL — Quota sync did NOT apply expected values"}
              </div>
              <div className="text-xs mt-1 opacity-80">Started at {result.startedAt}</div>
            </div>

            {result.before && result.expected && result.after && (
              <div className="overflow-x-auto rounded-xl border border-sky-200 bg-card">
                <table className="w-full text-xs">
                  <thead className="bg-sky-100 text-sky-900">
                    <tr>
                      <th className="text-left px-3 py-2">Field</th>
                      <th className="text-left px-3 py-2">BEFORE</th>
                      <th className="text-left px-3 py-2">EXPECTED</th>
                      <th className="text-left px-3 py-2">AFTER</th>
                      <th className="text-left px-3 py-2">Match</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100 font-mono">
                    <Row
                      label="plan_slug"
                      before={result.before.plan_slug}
                      expected={result.expected.plan_slug}
                      after={result.after.plan_slug}
                    />
                    <Row
                      label="click_quota"
                      before={result.before.click_quota}
                      expected={result.expected.click_quota}
                      after={result.after.click_quota}
                    />
                    <Row
                      label="link_limit"
                      before={result.before.link_limit}
                      expected={result.expected.link_limit}
                      after={result.after.link_limit}
                    />
                  </tbody>
                </table>
              </div>
            )}

            <details
              open
              className="rounded-xl border border-sky-200 bg-slate-900 text-slate-100 overflow-hidden"
            >
              <summary className="cursor-pointer px-3 py-2 text-xs font-bold bg-slate-800">
                Detailed log ({result.log.length} entries)
              </summary>
              <pre className="p-3 text-[11px] leading-relaxed overflow-x-auto whitespace-pre-wrap font-mono">
                {result.log.join("\n")}
              </pre>
            </details>
          </div>
        )}
      </div>
    </Panel>
  );
}

function Row({
  label,
  before,
  expected,
  after,
}: {
  label: string;
  before: any;
  expected: any;
  after: any;
}) {
  const match = after === expected;
  return (
    <tr>
      <td className="px-3 py-2 font-bold">{label}</td>
      <td className="px-3 py-2 text-slate-500">{before === null ? "NULL" : String(before)}</td>
      <td className="px-3 py-2">{expected === null ? "NULL (unlimited)" : String(expected)}</td>
      <td className="px-3 py-2 font-bold">{after === null ? "NULL" : String(after)}</td>
      <td className="px-3 py-2">{match ? "✅" : "❌"}</td>
    </tr>
  );
}

function QuotaSyncStatusPanel() {
  const statusFn = useServerFn(adminQuotaSyncStatus);
  const fixFn = useServerFn(adminFixUnlimitedMonthly);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-quota-sync-status"], queryFn: () => statusFn() });

  const fix = useMutation({
    mutationFn: () => fixFn(),
    onSuccess: (r: any) => {
      toast.success(`Fixed ${r.fixed} monthly users (scanned ${r.scanned}).`);
      qc.invalidateQueries({ queryKey: ["admin-quota-sync-status"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const data = q.data;
  const rows = data?.rows ?? [];
  const summary = data?.summary;
  const mismatches = rows.filter((r: any) => !r.ok);

  return (
    <Panel
      icon={ShieldCheck}
      title="Quota Sync Status"
      subtitle="Live verification from package allowance + successful renewals; repair never adds quota or days"
    >
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <Button size="sm" variant="outline" onClick={() => q.refetch()}>
          <RefreshCw className={`w-3 h-3 mr-2 ${q.isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
        {mismatches.length > 0 && (
          <Button
            size="sm"
            onClick={() => fix.mutate()}
            disabled={fix.isPending}
            className="bg-foreground hover:bg-foreground text-primary-foreground"
          >
            {fix.isPending ? "Repairing…" : `Repair ${mismatches.length} mismatched`}
          </Button>
        )}
        {summary && (
          <div className="ml-auto flex items-center gap-2 text-xs">
            <span className="px-2 py-1 rounded-md bg-emerald-100 text-emerald-800 font-bold">
              ✅ OK: {summary.ok}
            </span>
            <span
              className={`px-2 py-1 rounded-md font-bold ${summary.mismatches > 0 ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-slate-600"}`}
            >
              ❌ Mismatch: {summary.mismatches}
            </span>
            <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-700">
              Total paid: {summary.total}
            </span>
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-card/70">
        <table className="w-full text-sm">
          <thead className="bg-[var(--muted)] text-[var(--muted-foreground)]">
            <tr>
              <th className="text-left px-4 py-3">Email</th>
              <th className="text-left px-4 py-3">Plan</th>
              <th className="text-right px-4 py-3">click_quota</th>
              <th className="text-right px-4 py-3">expected</th>
              <th className="text-right px-4 py-3">link_limit</th>
              <th className="text-right px-4 py-3">expected</th>
              <th className="text-left px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[var(--muted-foreground)]">
                  {q.isLoading ? "Loading…" : "No paid users."}
                </td>
              </tr>
            ) : (
              rows.map((r: any) => (
                <tr
                  key={r.id}
                  className={r.ok ? "hover:bg-emerald-50/40" : "bg-rose-50/60 hover:bg-rose-50"}
                >
                  <td className="px-4 py-3 font-medium">{r.email}</td>
                  <td className="px-4 py-3">
                    <span className="text-xs font-mono px-2 py-1 rounded bg-slate-100">
                      {r.plan_slug}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs">
                    {r.click_quota === null ? "NULL" : Number(r.click_quota).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                    {r.expected_click_quota === null
                      ? "NULL"
                      : Number(r.expected_click_quota).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs">
                    {r.link_limit === null ? "NULL" : r.link_limit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                    {r.expected_link_limit === null ? "NULL" : r.expected_link_limit}
                  </td>
                  <td className="px-4 py-3">
                    {r.ok ? (
                      <span className="text-xs font-bold text-emerald-700">✅ OK</span>
                    ) : (
                      <span className="text-xs font-bold text-rose-700">❌ {r.issue}</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ============================================================================
// Offer Domain Health Monitor — SSL + DNS + HTTP + Blacklist
// ============================================================================
function DomainHealthTab() {
  const qc = useQueryClient();
  const listFn = useServerFn(listMonitoredDomains);
  const addFn = useServerFn(addMonitoredDomain);
  const toggleFn = useServerFn(toggleMonitoredDomain);
  const delFn = useServerFn(deleteMonitoredDomain);
  const syncFn = useServerFn(syncOfferDomainsFromLinks);
  const scanOneFn = useServerFn(scanMonitoredDomain);
  const scanAllFn = useServerFn(scanAllMonitoredDomains);

  const q = useQuery({
    queryKey: ["monitored-domains"],
    queryFn: () => listFn(),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const [domain, setDomain] = useState("");
  const invalidate = () => qc.invalidateQueries({ queryKey: ["monitored-domains"] });

  const add = useMutation({
    mutationFn: () => addFn({ data: { domain } }),
    onSuccess: () => {
      setDomain("");
      toast.success("Domain added");
      invalidate();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const toggle = useMutation({
    mutationFn: (v: { id: string; is_active: boolean }) => toggleFn({ data: v }),
    onSuccess: invalidate,
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const del = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Removed");
      invalidate();
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const sync = useMutation({
    mutationFn: () => syncFn(),
    onSuccess: (r: any) => {
      toast.success(`Synced ${r.total} domain(s) from active links`);
      invalidate();
    },
    onError: (e: any) => toast.error(e?.message ?? "Sync failed"),
  });
  const scanOne = useMutation({
    mutationFn: (id: string) => scanOneFn({ data: { id } }),
    onSuccess: (r: any) => {
      toast.success(`Scanned — ${r.result.status}`);
      invalidate();
    },
    onError: (e: any) => toast.error(e?.message ?? "Scan failed"),
  });
  const scanAll = useMutation({
    mutationFn: () => scanAllFn(),
    onSuccess: (r: any) => {
      toast.success(`Scanned ${r.scanned} (${r.critical} critical)`);
      invalidate();
    },
    onError: (e: any) => toast.error(e?.message ?? "Scan failed"),
  });

  const list: any[] = q.data?.domains ?? [];
  const counts = useMemo(() => {
    const c = { healthy: 0, warning: 0, critical: 0, unknown: 0 };
    for (const d of list) {
      if (d.status === "healthy") c.healthy++;
      else if (d.status === "warning") c.warning++;
      else if (d.status === "critical") c.critical++;
      else c.unknown++;
    }
    return c;
  }, [list]);

  const statusBadge = (s: string | null) => {
    const map: Record<string, string> = {
      healthy: "bg-emerald-100 text-emerald-700 border-emerald-200",
      warning: "bg-muted text-foreground border-border",
      critical: "bg-rose-100 text-rose-700 border-rose-200",
    };
    const cls = s
      ? (map[s] ?? "bg-muted text-muted-foreground border-gray-200")
      : "bg-gray-100 text-gray-500 border-gray-200";
    return (
      <span
        className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full border ${cls}`}
      >
        {s ?? "—"}
      </span>
    );
  };

  return (
    <section className="rounded-3xl border border-border/80 bg-card/60 backdrop-blur-xl p-6 sm:p-8 shadow-[0_20px_60px_-30px_rgba(255,126,95,0.35)]">
      <div className="flex items-center gap-2 mb-4">
        <ShieldCheck className="w-5 h-5 text-[var(--primary)]" />
        <h2 className="text-xl font-bold text-[var(--foreground)]">Offer Domain Health Monitor</h2>
      </div>
      <p className="text-sm text-[var(--muted-foreground)] mb-6">
        SSL certificate expiry, DNS/HTTP reachability, and DNSBL (Spamhaus / SURBL / URIBL)
        blacklist checks for every offer domain. Auto-scans daily.
      </p>

      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <KpiCard label="Healthy" value={counts.healthy} tone="emerald" />
        <KpiCard label="Warning" value={counts.warning} tone="amber" />
        <KpiCard label="Critical" value={counts.critical} tone="rose" />
        <KpiCard label="Not yet scanned" value={counts.unknown} tone="gray" />
      </div>

      {/* Add + actions */}
      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <input
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="example.com"
          className="flex-1 px-3 py-2 rounded-xl border border-[var(--border)] bg-card text-sm"
        />
        <Button
          onClick={() => add.mutate()}
          disabled={!domain || add.isPending}
          className="bg-[var(--primary)] hover:bg-[var(--primary)] text-primary-foreground"
        >
          <Plus className="w-4 h-4 mr-1" /> Add
        </Button>
        <Button onClick={() => sync.mutate()} disabled={sync.isPending} variant="outline">
          <RefreshCw className={`w-4 h-4 mr-1 ${sync.isPending ? "animate-spin" : ""}`} /> Sync from
          links
        </Button>
        <Button onClick={() => scanAll.mutate()} disabled={scanAll.isPending} variant="outline">
          <Zap className={`w-4 h-4 mr-1 ${scanAll.isPending ? "animate-pulse" : ""}`} /> Scan all
        </Button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-card">
        <table className="w-full text-sm">
          <thead className="bg-[var(--muted)] text-[var(--muted-foreground)] text-xs uppercase">
            <tr>
              <th className="text-left p-3">Domain</th>
              <th className="text-left p-3">Status</th>
              <th className="text-left p-3">SSL</th>
              <th className="text-left p-3">DNS / HTTP</th>
              <th className="text-left p-3">Blacklist</th>
              <th className="text-left p-3">Last check</th>
              <th className="text-left p-3">Source</th>
              <th className="text-right p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {q.isLoading && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-[var(--muted-foreground)]">
                  Loading…
                </td>
              </tr>
            )}
            {!q.isLoading && list.length === 0 && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-[var(--muted-foreground)]">
                  No domains yet. Click <strong>"Sync from links"</strong> to auto-import your offer
                  URLs, or add one manually above.
                </td>
              </tr>
            )}
            {list.map((d) => {
              const sslDays = d.ssl_days_remaining;
              const sslText =
                sslDays == null
                  ? "—"
                  : sslDays < 0
                    ? `Expired ${Math.abs(sslDays)}d ago`
                    : sslDays <= 14
                      ? `⚠ ${sslDays}d left`
                      : `${sslDays}d left`;
              const sslCls =
                sslDays == null
                  ? "text-gray-500"
                  : sslDays < 0
                    ? "text-rose-700 font-semibold"
                    : sslDays <= 14
                      ? "text-foreground font-semibold"
                      : "text-emerald-700";
              return (
                <tr key={d.id} className="border-t border-[var(--border)] hover:bg-[var(--muted)]">
                  <td className="p-3 font-mono text-[var(--foreground)] break-all">{d.domain}</td>
                  <td className="p-3">{statusBadge(d.status)}</td>
                  <td className={`p-3 ${sslCls}`}>
                    {sslText}
                    {d.ssl_issuer && (
                      <div className="text-[10px] text-gray-500">{d.ssl_issuer}</div>
                    )}
                  </td>
                  <td className="p-3">
                    <div className={d.dns_ok ? "text-emerald-700" : "text-rose-700 font-semibold"}>
                      DNS {d.dns_ok ? "OK" : "FAIL"}
                    </div>
                    <div className="text-xs text-gray-600">
                      HTTP {d.http_status ?? "—"}
                      {d.redirect_count ? ` · ${d.redirect_count} redirects` : ""}
                    </div>
                  </td>
                  <td className="p-3">
                    {d.blacklisted ? (
                      <span className="text-rose-700 font-semibold text-xs">
                        ⛔ {(d.blacklist_sources || []).join(", ") || "Listed"}
                      </span>
                    ) : (
                      <span className="text-emerald-700 text-xs">Clean</span>
                    )}
                  </td>
                  <td className="p-3 text-xs text-[var(--muted-foreground)]">
                    {d.last_checked_at ? new Date(d.last_checked_at).toLocaleString() : "never"}
                  </td>
                  <td className="p-3 text-xs">
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] ${
                        d.source === "auto"
                          ? "bg-blue-50 text-blue-700 border-blue-200"
                          : "bg-purple-50 text-purple-700 border-purple-200"
                      }`}
                    >
                      {d.source}
                    </span>
                    {!d.is_active && <span className="ml-1 text-gray-500">(paused)</span>}
                  </td>
                  <td className="p-3 text-right">
                    <div className="inline-flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => scanOne.mutate(d.id)}
                        disabled={scanOne.isPending}
                      >
                        <RefreshCw className="w-3 h-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => toggle.mutate({ id: d.id, is_active: !d.is_active })}
                      >
                        {d.is_active ? (
                          <PowerOff className="w-3 h-3" />
                        ) : (
                          <Power className="w-3 h-3" />
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (confirm(`Remove ${d.domain}?`)) del.mutate(d.id);
                        }}
                      >
                        <Trash2 className="w-3 h-3 text-rose-600" />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function WithdrawalsTab() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListWithdrawals);
  const approveFn = useServerFn(adminApproveWithdrawal);
  const rejectFn = useServerFn(adminRejectWithdrawal);

  const { data: withdrawals = [], isLoading } = useQuery({
    queryKey: ["admin-withdrawals"],
    queryFn: () => listFn(),
  });

  const approveMut = useMutation({
    mutationFn: (vars: { id: string; tx_hash?: string }) => approveFn({ data: vars }),
    onSuccess: () => {
      toast.success("Withdrawal marked as Paid");
      qc.invalidateQueries({ queryKey: ["admin-withdrawals"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Approval failed"),
  });

  const rejectMut = useMutation({
    mutationFn: (vars: { id: string; admin_note: string }) => rejectFn({ data: vars }),
    onSuccess: () => {
      toast.success("Withdrawal rejected");
      qc.invalidateQueries({ queryKey: ["admin-withdrawals"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Rejection failed"),
  });

  const pending = withdrawals.filter((w: any) => w.status === "pending");
  const paid = withdrawals.filter((w: any) => w.status === "paid");
  const totalPaidAmount = paid.reduce((s: number, w: any) => s + Number(w.amount_usd || 0), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="text-xs uppercase font-extrabold tracking-wider text-muted-foreground">Pending Requests</div>
          <div className="text-3xl font-black text-amber-500 mt-2">{pending.length}</div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="text-xs uppercase font-extrabold tracking-wider text-muted-foreground">Paid Payouts</div>
          <div className="text-3xl font-black text-emerald-500 mt-2">{paid.length}</div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="text-xs uppercase font-extrabold tracking-wider text-muted-foreground">Total Cash Paid</div>
          <div className="text-3xl font-black text-primary mt-2">${totalPaidAmount.toFixed(2)}</div>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-card">
        <div className="px-5 py-4 border-b border-border/80 flex items-center justify-between">
          <h3 className="font-bold text-base text-foreground flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-primary" /> User Withdrawal Requests
          </h3>
          <span className="text-xs text-muted-foreground font-semibold">
            {withdrawals.length} Total Records
          </span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading withdrawal requests...</div>
        ) : withdrawals.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">No withdrawal requests found yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Network</th>
                  <th className="px-5 py-3">Wallet Address</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-center">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {withdrawals.map((w: any) => (
                  <tr key={w.id} className="hover:bg-muted/20 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-foreground">{w.profiles?.email || "Unknown"}</div>
                      <div className="text-xs text-muted-foreground font-mono">{w.profiles?.full_name || (w.user_id ? w.user_id.slice(0, 8) : "")}</div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs font-bold text-primary">
                      {w.network}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-mono text-xs max-w-[180px] sm:max-w-xs truncate" title={w.wallet_address}>
                        {w.wallet_address}
                      </div>
                      {w.tx_hash && (
                        <div className="text-[10px] text-emerald-500 font-mono mt-0.5 truncate" title={w.tx_hash}>
                          TX: {w.tx_hash}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right font-black text-foreground">
                      ${Number(w.amount_usd).toFixed(2)}
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold capitalize ${
                          w.status === "paid"
                            ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
                            : w.status === "pending"
                            ? "bg-amber-500/15 text-amber-500 border border-amber-500/30"
                            : "bg-rose-500/15 text-rose-500 border border-rose-500/30"
                        }`}
                      >
                        {w.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {w.status === "pending" ? (
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-8 px-3"
                            onClick={() => {
                              const hash = prompt("Transaction Hash (optional):") || undefined;
                              approveMut.mutate({ id: w.id, tx_hash: hash });
                            }}
                          >
                            Pay / Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="text-xs h-8 px-3"
                            onClick={() => {
                              const reason = prompt("Rejection reason:") || "Invalid wallet or security hold";
                              rejectMut.mutate({ id: w.id, admin_note: reason });
                            }}
                          >
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs font-semibold text-muted-foreground">Settled</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "emerald" | "amber" | "rose" | "gray";
}) {
  const map = {
    emerald: "bg-emerald-50 border-emerald-200 text-emerald-700",
    amber: "bg-muted border-border text-foreground",
    rose: "bg-rose-50 border-rose-200 text-rose-700",
    gray: "bg-gray-50 border-gray-200 text-gray-600",
  } as const;
  return (
    <div className={`rounded-2xl border p-4 ${map[tone]}`}>
      <div className="text-xs uppercase font-semibold opacity-80">{label}</div>
      <div className="text-3xl font-bold mt-1">{value}</div>
    </div>
  );
}

function GoogleLinksTab() {
  const queryClient = useQueryClient();
  const getGoogleStateFn = useServerFn(adminGetGoogleLinksState);
  const deleteFn = useServerFn(adminDeleteGoogleLink);
  const updateGoogleFn = useServerFn(adminUpdateGoogleLink);
  const autoShortFn = useServerFn(adminGenerateAutoGoogleShort);
  const listDomainsFn = useServerFn(listShortenerDomains);
  const verifyTokenFn = useServerFn(verifyGoogleTokenLiveFn);
  const getPoolStatsFn = useServerFn(getGoogleTokenPoolStatsFn);
  const addTokensFn = useServerFn(addTokensToPoolFn);
  const clearPoolFn = useServerFn(clearTokenPoolFn);

  const { data: state, isLoading, isRefetching } = useQuery({
    queryKey: ["admin-google-links-state"],
    queryFn: () => getGoogleStateFn(),
  });

  const poolQ = useQuery({
    queryKey: ["admin-google-token-pool-stats"],
    queryFn: () => getPoolStatsFn(),
    staleTime: 10_000,
  });

  const [bulkTokensInput, setBulkTokensInput] = useState("");
  const [bulkTokenDomain, setBulkTokenDomain] = useState("blentrovus.com");
  const addTokensMut = useMutation({
    mutationFn: (tokens: string[]) => addTokensFn({ data: { tokens, domain: bulkTokenDomain } }),
    onSuccess: (res: any) => {
      toast.success(`Added ${res.addedCount} tokens to buffer pool for ${res.domain || bulkTokenDomain}!`);
      if (res.errors && res.errors.length > 0) {
        toast.error(`Some tokens failed: ${res.errors.join(", ")}`);
      }
      setBulkTokensInput("");
      queryClient.invalidateQueries({ queryKey: ["admin-google-token-pool-stats"] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to add tokens"),
  });

  const clearPoolMut = useMutation({
    mutationFn: (status: "available" | "all") =>
      clearPoolFn({ data: { status } }),
    onSuccess: (_res, status) => {
      toast.success(
        status === "all"
          ? "🗑️ All tokens cleared from pool!"
          : "🗑️ Available tokens cleared from pool!"
      );
      queryClient.invalidateQueries({ queryKey: ["admin-google-token-pool-stats"] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to clear pool"),
  });

  const domainsQ = useQuery({
    queryKey: ["sd-list"],
    queryFn: () => listDomainsFn(),
    staleTime: 30_000,
  });

  const availableDomains = useMemo(() => {
    const fromDb = (domainsQ.data?.domains ?? [])
      .filter((d: any) => d.is_active && d.domain !== "adswapx.com")
      .map((d: any) => d.domain);
    const combined = ["dovtv.com", ...fromDb];
    return Array.from(new Set(combined.filter((d) => Boolean(d) && d !== "adswapx.com")));
  }, [domainsQ.data]);

  // Modes: "token" (Clean q=) | "fast" (In-house link=)
  const [generatorMode, setGeneratorMode] = useState<"token" | "fast">("token");
  const [autoOfferUrl, setAutoOfferUrl] = useState("");
  const [autoDomain, setAutoDomain] = useState("dovtv.com");
  const [autoNotes, setAutoNotes] = useState("");
  const [googleTokenInput, setGoogleTokenInput] = useState("");
  const [isVerifyingToken, setIsVerifyingToken] = useState(false);
  const [tokenVerificationResult, setTokenVerificationResult] = useState<{
    valid?: boolean;
    destination?: string;
    error?: string;
  } | null>(null);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);

  const [autoResult, setAutoResult] = useState<{
    googleUrl: string;
    shareGoogleUrl?: string;
    destinationShortUrl: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string, label = "Link") => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
      } else {
        fallbackCopy(text);
      }
      setCopiedId(id);
      toast.success(`${label} copied!`);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.error("Clipboard copy failed");
    }
  };

  const fallbackCopy = (text: string) => {
    const el = document.createElement("textarea");
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand("copy");
    document.body.removeChild(el);
  };

  const handleVerifyToken = async (val: string) => {
    const input = val.trim();
    if (!input) return;
    setIsVerifyingToken(true);
    setTokenVerificationResult(null);
    try {
      const res = await verifyTokenFn({ data: { tokenOrUrl: input } });
      setTokenVerificationResult(res);
      if (res.valid) {
        toast.success("Google Token verified! Live 301 confirmed.");
      } else {
        toast.error(res.error || "Token returned error or not registered");
      }
    } catch (e: any) {
      toast.error(e.message || "Verification failed");
      setTokenVerificationResult({ valid: false, error: e.message });
    } finally {
      setIsVerifyingToken(false);
    }
  };

  const autoShortMut = useMutation({
    mutationFn: (data: {
      offerUrl: string;
      domain?: string;
      notes?: string;
      googleShareCode?: string;
      mode?: "token" | "fast";
    }) => autoShortFn({ data }),
    onSuccess: (res: any) => {
      setAutoResult({
        googleUrl: res.googleUrl,
        shareGoogleUrl: res.shareGoogleUrl,
        destinationShortUrl: res.destinationShortUrl,
      });
      setAutoOfferUrl("");
      setGoogleTokenInput("");
      setTokenVerificationResult(null);
      setAutoNotes("");
      toast.success("Google Short Link generated successfully!");
      queryClient.invalidateQueries({ queryKey: ["admin-google-links-state"] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to generate Google Short"),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Link deleted");
      queryClient.invalidateQueries({ queryKey: ["admin-google-links-state"] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to delete link"),
  });

  const updateGoogleMut = useMutation({
    mutationFn: (data: { id: string; destination_url: string; title?: string }) =>
      updateGoogleFn({ data }),
    onSuccess: () => {
      toast.success("Destination offer link updated successfully!");
      queryClient.invalidateQueries({ queryKey: ["admin-google-links-state"] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to update link"),
  });

  const [editingGoogleLink, setEditingGoogleLink] = useState<{
    id: string;
    title: string;
    google_url: string;
    destination_url: string;
    short_code: string;
    domain: string;
  } | null>(null);

  const links = state?.links ?? [];
  const [googleSearch, setGoogleSearch] = useState("");

  const filteredGoogleLinks = useMemo(() => {
    if (!googleSearch.trim()) return links;
    const q = googleSearch.trim().toLowerCase();
    const pathSegment = q.replace(/^https?:\/\//, "").split(/[/?#]/).filter(Boolean).pop() ?? "";
    return links.filter((l: any) =>
      (l.title || "").toLowerCase().includes(q) ||
      (l.short_code || "").toLowerCase().includes(q) ||
      (pathSegment && (l.short_code || "").toLowerCase() === pathSegment) ||
      (l.google_url || "").toLowerCase().includes(q) ||
      (l.share_google_url || "").toLowerCase().includes(q) ||
      (l.destination_url || "").toLowerCase().includes(q) ||
      (l.user_email || "").toLowerCase().includes(q) ||
      (l.domain || "").toLowerCase().includes(q)
    );
  }, [links, googleSearch]);

  const totalCleanClicks = links.reduce((sum: number, l: any) => sum + (l.clicks_count || 0), 0);
  const totalShieldedBots = links.reduce((sum: number, l: any) => sum + (l.bot_clicks_count || 0), 0);
  const totalTraffic = totalCleanClicks + totalShieldedBots;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-8">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl border border-border/80 bg-gradient-to-br from-card via-card/90 to-background p-6 sm:p-7 shadow-xl backdrop-blur-xl">
        <div className="pointer-events-none absolute -top-20 -right-12 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-12 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-blue-400">
                <GoogleGIcon className="h-3.5 w-3.5" /> High Deliverability
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" /> Smart Shield Active
              </span>
              <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2.5 py-0.5 text-[11px] font-bold text-purple-400">
                DA 100 Domain Authority
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-foreground flex items-center gap-3">
              <GoogleGIcon className="h-7 w-7 sm:h-8 sm:w-8" />
              <span>AdsPx Google Shorts (In-House Engine)</span>
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl leading-relaxed">
              Generate official Google domain links paired with AdsPx cloaking. High click-through rates, clean social previews, zero subdomains in URL, and 0% traffic drop.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => queryClient.invalidateQueries({ queryKey: ["admin-google-links-state"] })}
            className="h-9 gap-1.5 text-xs font-semibold"
            disabled={isLoading || isRefetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Google Token Slot Inventory & Stock Manager */}
      <div className="rounded-3xl border border-blue-500/40 bg-gradient-to-b from-blue-950/20 via-card to-card p-6 shadow-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-500 text-white shadow-md shadow-blue-500/20">
              <Server className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-foreground flex items-center gap-2">
                <span>Google Token Slot Stock Inventory</span>
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  (poolQ.data?.available ?? 0) > 0
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                    : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                }`}>
                  <span className={`h-2 w-2 rounded-full ${
                    (poolQ.data?.available ?? 0) > 0 ? "bg-emerald-400 animate-pulse" : "bg-rose-400"
                  }`} />
                  {(poolQ.data?.available ?? 0) > 0 ? "Stock Ready" : "Stock Empty · Run Worker"}
                </span>
              </h3>
              <p className="text-xs text-muted-foreground">Real-time stock of pre-minted Google ?q= token slots for instant user shortlinks</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => queryClient.invalidateQueries({ queryKey: ["admin-google-token-pool-stats"] })}
              className="h-8 gap-1.5 text-xs font-semibold"
            >
              <RefreshCw className="h-3 w-3" /> Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={clearPoolMut.isPending || (poolQ.data?.available ?? 0) === 0}
              onClick={() => {
                if (confirm("Delete all AVAILABLE tokens from pool? (Assigned tokens will be kept)")) {
                  clearPoolMut.mutate("available");
                }
              }}
              className="h-8 gap-1.5 text-xs font-semibold text-rose-400 border-rose-500/30 hover:bg-rose-500/10"
            >
              {clearPoolMut.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
              Clear Available
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={clearPoolMut.isPending}
              onClick={() => {
                if (confirm("⚠️ DELETE ALL TOKENS including assigned ones? This cannot be undone!")) {
                  clearPoolMut.mutate("all");
                }
              }}
              className="h-8 gap-1.5 text-xs font-semibold text-rose-600 border-rose-700/40 hover:bg-rose-700/10"
            >
              {clearPoolMut.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
              Clear ALL
            </Button>
          </div>
        </div>

        {/* Stock Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">Available Stock</div>
            <div className="text-2xl sm:text-3xl font-black text-emerald-300 mt-1 font-mono">
              {(poolQ.data?.available ?? 0).toLocaleString()}
            </div>
            <div className="text-[10px] text-emerald-400/80 mt-1 font-medium">Ready for instant assignment</div>
          </div>

          <div className="rounded-2xl border border-blue-500/30 bg-blue-950/20 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-400">Assigned / Used</div>
            <div className="text-2xl sm:text-3xl font-black text-blue-300 mt-1 font-mono">
              {(poolQ.data?.assigned ?? 0).toLocaleString()}
            </div>
            <div className="text-[10px] text-blue-400/80 mt-1 font-medium">Paired with short links</div>
          </div>

          <div className="rounded-2xl border border-purple-500/30 bg-purple-950/20 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-purple-400">Total Minted</div>
            <div className="text-2xl sm:text-3xl font-black text-purple-300 mt-1 font-mono">
              {(poolQ.data?.total ?? 0).toLocaleString()}
            </div>
            <div className="text-[10px] text-purple-400/80 mt-1 font-medium">Lifetime tokens in pool</div>
          </div>

          <div className="rounded-2xl border border-border/80 bg-background/60 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Active Links</div>
            <div className="text-2xl sm:text-3xl font-black text-foreground mt-1 font-mono">
              {links.length}
            </div>
            <div className="text-[10px] text-muted-foreground mt-1 font-medium">Currently receiving traffic</div>
          </div>
        </div>

        {/* Domain Stock Breakdown Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Available Stock by Domain:</span>
          {availableDomains.map((dom) => {
            const count = (poolQ.data as any)?.byDomain?.[dom] ?? (dom === "dovtv.com" ? poolQ.data?.available : 0) ?? 0;
            return (
              <div
                key={dom}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-bold ${
                  count > 0
                    ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-300"
                    : "bg-muted/40 border-border text-muted-foreground"
                }`}
              >
                <Globe className="h-3.5 w-3.5 text-indigo-400" />
                <span>{dom}:</span>
                <span className={count > 0 ? "text-emerald-400 font-black" : "text-rose-400"}>{count} in stock</span>
              </div>
            );
          })}
        </div>

        {/* Refill / PC Worker Instruction */}
        <div className="rounded-2xl border border-border/70 bg-background/60 p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Zap className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>
              <strong className="text-foreground">Automated PC Refill:</strong> Open <code className="text-emerald-400 font-mono bg-muted/60 px-1.5 py-0.5 rounded">AdsPx_Token_Worker.bat</code> on your PC desktop to mint and auto-add tokens for any domain anytime.
            </span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 flex-wrap">
            <select
              value={bulkTokenDomain}
              onChange={(e) => setBulkTokenDomain(e.target.value)}
              className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-mono text-foreground focus:outline-none"
            >
              {availableDomains.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <Input
              value={bulkTokensInput}
              onChange={(e) => setBulkTokensInput(e.target.value)}
              placeholder="Or paste token / link here..."
              className="text-xs font-mono h-8 w-full sm:w-48 bg-background/90"
            />
            <Button
              type="button"
              size="sm"
              className="h-8 px-3 text-xs font-bold shrink-0 bg-blue-600 hover:bg-blue-500 text-white"
              disabled={!bulkTokensInput.trim() || addTokensMut.isPending}
              onClick={() => {
                const lines = bulkTokensInput
                  .split("\n")
                  .map((l) => l.trim())
                  .filter(Boolean);
                if (lines.length > 0) addTokensMut.mutate(lines);
              }}
            >
              {addTokensMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : `Add to ${bulkTokenDomain}`}
            </Button>
          </div>
        </div>
      </div>

      {/* Generator Container with Clean 2-Mode Selector */}
      <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-b from-emerald-950/20 via-card to-card p-6 sm:p-7 shadow-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-white shadow-md shadow-emerald-500/20">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-foreground">Create Google Short Link</h3>
              <p className="text-xs text-muted-foreground">Select link format and enter your CPA destination URL</p>
            </div>
          </div>
          <span className="text-[11px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
            Stock: {(poolQ.data?.available ?? 0)} Available
          </span>
        </div>

        {/* Mode Selector Tabs (Clean 2-Tab: Token vs Fast) */}
        <div className="grid grid-cols-2 gap-2 bg-muted/40 p-1.5 rounded-2xl border border-border/60">
          <button
            type="button"
            onClick={() => setGeneratorMode("token")}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
              generatorMode === "token"
                ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-500/20"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`}
          >
            <GoogleGIcon className="h-3.5 w-3.5" />
            <span>Clean Token (?q=)</span>
            <span className="text-[10px] opacity-75 font-normal">(Zero Subdomain)</span>
          </button>

          <button
            type="button"
            onClick={() => setGeneratorMode("fast")}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
              generatorMode === "fast"
                ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-500/20"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Direct Link (?link=)</span>
            <span className="text-[10px] opacity-75 font-normal">(Instant 1-Click)</span>
          </button>
        </div>

        {/* Form Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
          <div className="md:col-span-6 space-y-1.5">
            <Label className="text-xs font-bold text-foreground">Offer URL / CPA Direct Link *</Label>
            <Input
              value={autoOfferUrl}
              onChange={(e) => setAutoOfferUrl(e.target.value)}
              placeholder="https://beta.publishers.adsterra.com/... or https://..."
              className="text-xs font-mono h-11 border-border/80 focus:border-emerald-500 bg-background/70"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <Label className="text-xs font-bold text-foreground">Cloak Domain</Label>
            <select
              value={autoDomain}
              onChange={(e) => setAutoDomain(e.target.value)}
              className="w-full h-11 rounded-xl border border-input bg-background/70 px-3 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              {availableDomains.map((d) => (
                <option key={d} value={d}>
                  {d} {d === "dovtv.com" ? "(Primary)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <Label className="text-xs font-bold text-foreground">Campaign Label (Optional)</Label>
            <Input
              value={autoNotes}
              onChange={(e) => setAutoNotes(e.target.value)}
              placeholder="e.g. FB Reels Campaign #1"
              className="text-xs h-11 border-border/80 bg-background/70"
            />
          </div>
        </div>

        {/* Clean Token Mode Specific Fields */}
        {generatorMode === "token" && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/15 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs font-black text-foreground flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
                <span>Google Share Token or URL (`q=` or `share.google/`)*</span>
              </Label>

              <button
                type="button"
                onClick={() => setShowAndroidGuide(!showAndroidGuide)}
                className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
              >
                <span>Use custom token (optional)</span>
                {showAndroidGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              ⚡ <strong>1-Click Instant Assignment (0.05s):</strong> Automatically claims a pre-verified Google token (<code className="text-emerald-400 font-mono">share.google?q=...</code>) minted for <strong className="text-emerald-400 font-mono">{autoDomain}</strong> ({((poolQ.data as any)?.byDomain?.[autoDomain] ?? (autoDomain === "dovtv.com" ? poolQ.data?.available : 0) ?? 0)} available) with <strong>ZERO subdomains</strong> exposed.
            </p>

            {(((poolQ.data as any)?.byDomain?.[autoDomain] ?? (autoDomain === "dovtv.com" ? poolQ.data?.available : 0) ?? 0) === 0) && !googleTokenInput.trim() && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                <div className="space-y-1">
                  <p className="font-bold text-amber-200">Token Slot Stock for "{autoDomain}" is empty (0 Available)</p>
                  <p className="text-[11px] text-amber-300/90 leading-relaxed">
                    To generate a clean token with zero subdomains for {autoDomain}, run <code className="font-mono text-amber-200 bg-amber-950/40 px-1 py-0.5 rounded">AdsPx_Token_Worker.bat</code> on your PC (Select Option 1 for {autoDomain}), or enter a custom token below.
                  </p>
                </div>
              </div>
            )}

            {showAndroidGuide && (
              <div className="rounded-xl border border-emerald-500/20 bg-background/80 p-3.5 text-xs text-muted-foreground space-y-3 animate-in fade-in duration-200">
                <p className="font-bold text-foreground">Optional: Provide a specific custom Google token (`q=`)</p>
                <div className="flex items-center gap-2">
                  <Input
                    value={googleTokenInput}
                    onChange={(e) => {
                      setGoogleTokenInput(e.target.value);
                      setTokenVerificationResult(null);
                    }}
                    placeholder="e.g. pqATPUPGq8j0jZDLI or leave blank for auto-pool"
                    className="text-xs font-mono h-11 border-border/80 focus:border-emerald-500 bg-background/90"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 px-4 text-xs font-semibold gap-1.5 shrink-0"
                    disabled={!googleTokenInput.trim() || isVerifyingToken}
                    onClick={() => handleVerifyToken(googleTokenInput)}
                  >
                    {isVerifyingToken ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Verifying...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Verify Live
                      </>
                    )}
                  </Button>
                </div>

                {tokenVerificationResult && (
                  <div
                    className={`rounded-xl p-2.5 text-xs flex items-center gap-2 ${
                      tokenVerificationResult.valid
                        ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-400"
                        : "bg-rose-500/10 border border-rose-500/30 text-rose-400"
                    }`}
                  >
                    {tokenVerificationResult.valid ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>Token is live on Google! Redirect target: {tokenVerificationResult.destination}</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{tokenVerificationResult.error || "Token returned error on Google"}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Generate Button */}
        <Button
          className="w-full h-11 text-sm font-bold gap-2 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white shadow-lg shadow-emerald-500/20 border-0"
          disabled={
            !autoOfferUrl.trim() ||
            autoShortMut.isPending ||
            (generatorMode === "token" && (poolQ.data?.available ?? 0) === 0 && !googleTokenInput.trim())
          }
          onClick={() =>
            autoShortMut.mutate({
              offerUrl: autoOfferUrl.trim(),
              domain: autoDomain,
              notes: autoNotes.trim() || undefined,
              mode: generatorMode,
              googleShareCode: googleTokenInput.trim() || undefined,
            })
          }
        >
          {autoShortMut.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Generating Google Short...
            </>
          ) : (
            <>
              <GoogleGIcon className="h-4 w-4" />
              <span>
                {generatorMode === "token"
                  ? "Generate Clean Google Token Link (?q=)"
                  : "Generate Instant Google Link (?link=)"}
              </span>
            </>
          )}
        </Button>

        {/* Result Card */}
        {autoResult && (
          <div className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-950/25 p-5 space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/20 pb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-emerald-400">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Active & Ready for Facebook Reels & Description
              </span>
              <span className="text-[11px] font-mono text-emerald-300/80 font-bold">
                DA 100 Whitelisted Domain
              </span>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Official Google Domain Link (Clean - No Subdomain):
              </span>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={autoResult.googleUrl}
                  className="font-mono text-xs h-11 bg-background/80 text-emerald-300 border-emerald-500/40 select-all font-bold"
                />
                <Button
                  className="h-11 px-5 text-xs font-bold gap-2 shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-500/20"
                  onClick={() => copyToClipboard(autoResult.googleUrl, "res-main", "Google Link")}
                >
                  {copiedId === "res-main" ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedId === "res-main" ? "Copied!" : "Copy Google Link"}
                </Button>
              </div>
            </div>

            {autoResult.shareGoogleUrl && (
              <div className="space-y-1 pt-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Alternative Google Domain Link (share.google):
                </span>
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={autoResult.shareGoogleUrl}
                    className="font-mono text-xs h-10 bg-background/80 text-muted-foreground border-border select-all"
                  />
                  <Button
                    variant="outline"
                    className="h-10 px-4 text-xs font-bold gap-2 shrink-0"
                    onClick={() => copyToClipboard(autoResult.shareGoogleUrl!, "res-alt", "Alternative Link")}
                  >
                    {copiedId === "res-alt" ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copiedId === "res-alt" ? "Copied" : "Copy"}
                  </Button>
                </div>
              </div>
            )}

            {autoResult.destinationShortUrl && (
              <div className="space-y-1 pt-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                  Google search.app Direct URL (Clean FDL • 0% Tokens):
                </span>
                <div className="flex items-center gap-2">
                  <Input
                    readOnly
                    value={`https://search.app/fdl?link=${autoResult.destinationShortUrl}`}
                    className="font-mono text-xs h-10 bg-background/80 text-blue-300 border-blue-500/30 select-all font-semibold"
                  />
                  <Button
                    variant="outline"
                    className="h-10 px-4 text-xs font-bold gap-2 shrink-0 border-blue-500/30 text-blue-400 hover:bg-blue-500/10"
                    onClick={() => copyToClipboard(`https://search.app/fdl?link=${autoResult.destinationShortUrl}`, "res-searchapp", "search.app Link")}
                  >
                    {copiedId === "res-searchapp" ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copiedId === "res-searchapp" ? "Copied" : "Copy search.app"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Aggregate Stats Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Total Traffic</span>
            <div className="text-xl sm:text-2xl font-black text-foreground mt-0.5">{totalTraffic.toLocaleString()}</div>
          </div>
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
            <TrendingUp className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">Clean Human Clicks</span>
            <div className="text-xl sm:text-2xl font-black text-emerald-400 mt-0.5">{totalCleanClicks.toLocaleString()}</div>
          </div>
          <div className="h-10 w-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400">
            <Zap className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">Shielded Bots</span>
            <div className="text-xl sm:text-2xl font-black text-amber-400 mt-0.5">{totalShieldedBots.toLocaleString()}</div>
          </div>
          <div className="h-10 w-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Link-Wise Statistics Table */}
      <div className="rounded-3xl border border-border/80 bg-card/80 backdrop-blur-xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <GoogleGIcon className="h-5 w-5" />
            <h3 className="text-base font-extrabold text-foreground">Active Google Shorts Directory</h3>
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-mono font-bold text-muted-foreground">
              {filteredGoogleLinks.length} / {links.length} Links
            </span>
          </div>

          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            <span>Links with 0 clicks in 14 days auto-cleared</span>
          </div>
        </div>

        {links.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative max-w-md flex-1 min-w-[280px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                value={googleSearch}
                onChange={(e) => setGoogleSearch(e.target.value)}
                placeholder="Search Google URL, short code, creator email, destination, notes…"
                className="pl-10 text-xs h-10 bg-background/80"
              />
            </div>
            {googleSearch.trim() && (
              <div className="text-xs text-muted-foreground font-semibold">
                Found {filteredGoogleLinks.length} matching links
              </div>
            )}
          </div>
        )}

        {isLoading ? (
          <div className="py-12 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading Google Shorts...
          </div>
        ) : links.length === 0 ? (
          <div className="py-14 text-center text-xs text-muted-foreground border border-dashed border-border/80 rounded-2xl p-6">
            <GoogleGIcon className="h-10 w-10 mx-auto mb-3 opacity-60" />
            <p className="font-bold text-foreground text-sm">No Google Shorts Created Yet</p>
            <p className="mt-1 text-muted-foreground">
              Paste an Adsterra CPA direct link above to generate an instant Google-powered short link.
            </p>
          </div>
        ) : filteredGoogleLinks.length === 0 ? (
          <div className="py-10 text-center text-xs text-muted-foreground border border-dashed border-border/80 rounded-2xl p-4">
            <Search className="h-8 w-8 mx-auto mb-2 text-muted-foreground/60" />
            <p className="font-bold text-foreground text-sm">No Google Shorts found</p>
            <p className="mt-1 text-muted-foreground">
              No links matched &quot;{googleSearch}&quot;. Try a different short code, URL, or email.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border/70">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-muted/50 text-muted-foreground font-semibold border-b border-border/70">
                <tr>
                  <th className="p-3.5 font-bold text-foreground">Campaign / Google Link</th>
                  <th className="p-3.5 font-bold text-foreground">Creator</th>
                  <th className="p-3.5 font-bold text-foreground">Target Destination</th>
                  <th className="p-3.5 text-center font-bold text-foreground">Clean Visits</th>
                  <th className="p-3.5 text-center font-bold text-foreground">Shielded Bots</th>
                  <th className="p-3.5 text-center font-bold text-foreground">Total</th>
                  <th className="p-3.5 text-right font-bold text-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredGoogleLinks.map((link: any) => {
                  const isHot = (link.clicks_count || 0) >= 50;
                  const isSearchApp = link.google_url?.includes("search.app");
                  return (
                    <tr key={link.id} className="hover:bg-muted/30 transition-colors">
                      <td className="p-3.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-foreground text-xs">{link.title}</span>
                            {/* Method Indicator Badge */}
                            {isSearchApp ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-mono font-bold">
                                <Sparkles className="h-2.5 w-2.5" /> search.app
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 px-1.5 py-0.5 text-[10px] font-mono font-bold">
                                <Zap className="h-2.5 w-2.5" /> share.google
                              </span>
                            )}
                            {isHot && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-500/15 text-orange-400 border border-orange-500/30 px-1.5 py-0.2 text-[10px] font-bold">
                                <Flame className="h-3 w-3 fill-current" /> Hot
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className={`font-mono text-[11px] font-bold truncate max-w-[280px] select-all ${
                              isSearchApp ? "text-emerald-400" : "text-indigo-300"
                            }`}>
                              {link.google_url}
                            </span>
                            <button
                              onClick={() => copyToClipboard(link.google_url, `row-${link.id}`, isSearchApp ? "search.app Link" : "share.google Link")}
                              className="text-muted-foreground hover:text-foreground p-1 rounded hover:bg-muted"
                              title={`Copy ${isSearchApp ? "search.app" : "share.google"} URL`}
                            >
                              {copiedId === `row-${link.id}` ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <a
                              href={link.google_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-muted-foreground hover:text-primary p-1 rounded hover:bg-muted"
                              title="Open Link"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </div>
                      </td>

                      <td className="p-3.5">
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/25 text-indigo-300 font-mono text-[11px] font-medium max-w-[170px] truncate"
                          title={link.user_email || link.user_id}
                        >
                          {link.user_email || (link.user_id ? link.user_id.slice(0, 8) + "…" : "Admin")}
                        </span>
                      </td>

                      <td className="p-3.5">
                        <div className="font-mono text-[11px] text-muted-foreground max-w-[200px] truncate">
                          {link.destination_url}
                        </div>
                        <div className="text-[10px] text-muted-foreground/60 mt-0.5">
                          via {link.domain}/{link.short_code}
                        </div>
                      </td>

                      <td className="p-3.5 text-center">
                        <span className="inline-flex items-center gap-1 font-mono font-black text-sm text-emerald-400">
                          {(link.clicks_count || 0).toLocaleString()}
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/15 border border-emerald-500/30 uppercase">
                            Clean
                          </span>
                        </span>
                      </td>

                      <td className="p-3.5 text-center">
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-amber-400/90 font-semibold">
                          {(link.bot_clicks_count || 0).toLocaleString()}
                          <span className="text-[10px] text-muted-foreground">shielded</span>
                        </span>
                      </td>

                      <td className="p-3.5 text-center">
                        <span className="font-mono font-bold text-xs text-foreground">
                          {(link.total_clicks || 0).toLocaleString()}
                        </span>
                        {link.total_clicks > 0 && (
                          <div className="text-[10px] font-mono text-muted-foreground">
                            {link.human_rate}% clean
                          </div>
                        )}
                      </td>

                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs font-semibold gap-1 px-2.5"
                            onClick={() => copyToClipboard(link.google_url, `btn-${link.id}`, "Google Link")}
                          >
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs font-semibold gap-1 px-2.5 border-border hover:border-primary/50"
                            onClick={() => {
                              setEditingGoogleLink({
                                id: link.id,
                                title: link.title || "",
                                google_url: link.google_url,
                                destination_url: link.destination_url || "",
                                short_code: link.short_code,
                                domain: link.domain || "dovtv.com",
                              });
                            }}
                          >
                            <span>Edit</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-400"
                            disabled={deleteMut.isPending}
                            onClick={() => {
                              if (window.confirm("Delete this Google Short link?")) {
                                deleteMut.mutate(link.id);
                              }
                            }}
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editingGoogleLink && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-[var(--card)] border border-[var(--border)] rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <GoogleGIcon className="h-4 w-4" />
                  <h3 className="font-bold text-base text-[var(--foreground)]">
                    Edit Google Short Target
                  </h3>
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Google URL remains identical. Only the final landing destination changes with zero delay.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingGoogleLink(null)}
                className="text-[var(--muted-foreground)] hover:text-[var(--foreground)] p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div className="p-3 rounded-xl bg-muted/40 border border-border/70 space-y-1">
                <div className="text-[11px] font-semibold text-muted-foreground">Permanent Google Link:</div>
                <div className="font-mono text-xs text-emerald-400 font-semibold break-all">
                  {editingGoogleLink.google_url}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--muted-foreground)] mb-1">
                  Campaign Title (Optional)
                </label>
                <input
                  type="text"
                  value={editingGoogleLink.title}
                  onChange={(e) => setEditingGoogleLink({ ...editingGoogleLink, title: e.target.value })}
                  placeholder="e.g. Adsterra Direct Link #1"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--muted-foreground)] mb-1">
                  Destination Offer URL <span className="text-rose-400">*</span>
                </label>
                <input
                  type="url"
                  value={editingGoogleLink.destination_url}
                  onChange={(e) => setEditingGoogleLink({ ...editingGoogleLink, destination_url: e.target.value })}
                  placeholder="https://..."
                  className={`${inputCls} font-mono text-xs`}
                />
                <p className="text-[11px] text-[var(--muted-foreground)] mt-1">
                  Enter new direct Adsterra CPA link. Cache is instantly purged across all PM2 workers.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditingGoogleLink(null)}
                disabled={updateGoogleMut.isPending}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={updateGoogleMut.isPending || !editingGoogleLink.destination_url.trim()}
                onClick={() => {
                  const targetUrl = editingGoogleLink.destination_url.trim();
                  if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
                    toast.error("URL must start with http:// or https://");
                    return;
                  }
                  updateGoogleMut.mutate(
                    {
                      id: editingGoogleLink.id,
                      destination_url: targetUrl,
                      title: editingGoogleLink.title.trim() || undefined,
                    },
                    {
                      onSuccess: () => setEditingGoogleLink(null),
                    }
                  );
                }}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
              >
                {updateGoogleMut.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
