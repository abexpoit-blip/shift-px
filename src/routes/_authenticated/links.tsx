import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import {
  Copy,
  Trash2,
  Plus,
  Search,
  RefreshCw,
  Link2,
  Sparkles,
  Check,
  Flame,
  Zap,
  ExternalLink,
  Edit2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Globe
} from "lucide-react";

import {
  getDashboardData,
  refreshDashboardData,
  createLink,
  createBulkLinks,
  updateLink,
  deleteLink,
  toggleLink,
} from "@/lib/links.functions";
import { generateGoogleShort, generateBulkGoogleShorts, getGoogleTokenPoolStatsFn } from "@/lib/google-link.functions";
import { BulkCountSelector } from "@/components/BulkCountSelector";
import { downloadLinksTxt } from "@/lib/bulk-download";
import { listCustomDomains } from "@/lib/custom-domains.functions";
import { getPrimaryShortenerDomain, listShortenerDomains } from "@/lib/shortener-domains.functions";
import { DEFAULT_SHORT_HOST, isFlaggedShortDomain } from "@/lib/short-domains";


export const Route = createFileRoute("/_authenticated/links")({
  head: () => ({
    meta: [
      { title: "Smart links — AdsPx" },
      {
        name: "description",
        content: "Create and manage your AdsPx smart links. Lifetime click totals are stored permanently.",
      },
    ],
  }),
  component: LinksPage,
});

const display = { fontFamily: "'Outfit', system-ui, sans-serif" } as const;

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`relative overflow-hidden rounded-3xl bg-card border border-border/80 shadow-xl transition-all ${className}`}
    >
      {children}
    </div>
  );
}

function EditLinkModal({
  link,
  onClose,
  onSaved,
}: {
  link: { id: string; title: string | null; adsterra_url?: string | null; short_code: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(link.title || "");
  const [adsterra, setAdsterra] = useState(link.adsterra_url || "");
  const updateFn = useServerFn(updateLink);

  const editMut = useMutation({
    mutationFn: () => updateFn({ data: { id: link.id, title: title.trim() || undefined, adsterra_url: adsterra.trim() } }),
    onSuccess: () => {
      toast.success("Link updated successfully!");
      onSaved();
      onClose();
    },
    onError: (e: Error) => toast.error(e.message || "Failed to update link"),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!adsterra.trim()) {
      toast.error("Please enter a destination / Adsterra URL");
      return;
    }
    editMut.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-md rounded-3xl bg-card border border-border shadow-2xl p-6 space-y-5 animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-border/70 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <Edit2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-lg text-foreground">Edit Link</h3>
              <p className="text-xs text-muted-foreground font-mono">/{link.short_code}</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Link Title (Optional)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Facebook Campaign #1"
              className="w-full bg-muted/50 border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Destination / Adsterra URL *</label>
            <input
              type="url"
              required
              value={adsterra}
              onChange={(e) => setAdsterra(e.target.value)}
              placeholder="https://..."
              className="w-full bg-muted/50 border border-border rounded-xl px-3.5 py-2.5 text-sm font-mono text-foreground focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editMut.isPending}
              className="flex-1 h-11 rounded-xl bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90 shadow-glow"
            >
              {editMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function LinksPage() {
  const qc = useQueryClient();
  const dash = useServerFn(getDashboardData);
  const refreshDash = useServerFn(refreshDashboardData);
  const create = useServerFn(createLink);
  const createBulk = useServerFn(createBulkLinks);
  const update = useServerFn(updateLink);
  const remove = useServerFn(deleteLink);
  const toggle = useServerFn(toggleLink);
  const generateShort = useServerFn(generateGoogleShort);
  const generateBulkShort = useServerFn(generateBulkGoogleShorts);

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
      toast.success("Links updated");
    },
    onError: (e: Error) => toast.error(e.message || "Refresh failed"),
  });

  const [adsterra, setAdsterra] = useState("");
  const [title, setTitle] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  // Token form state
  const [tokenAdsterra, setTokenAdsterra] = useState("");
  const [tokenTitle, setTokenTitle] = useState("");

  const [search, setSearch] = useState("");
  const [editingLink, setEditingLink] = useState<any>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const listDomainsFn = useServerFn(listCustomDomains);
  const getPrimaryDomainFn = useServerFn(getPrimaryShortenerDomain);
  const listShortenerDomainsFn = useServerFn(listShortenerDomains);
  const getPoolStatsFn = useServerFn(getGoogleTokenPoolStatsFn);

  const customDomainsQ = useQuery({
    queryKey: ["user-verified-custom-domains"],
    queryFn: () => listDomainsFn(),
    staleTime: 30_000,
  });
  const primaryDomainQ = useQuery({
    queryKey: ["primary-shortener-domain"],
    queryFn: () => getPrimaryDomainFn(),
    staleTime: 60_000,
  });
  const shortenerDomainsQ = useQuery({
    queryKey: ["all-system-shortener-domains"],
    queryFn: () => listShortenerDomainsFn(),
    staleTime: 30_000,
  });
  const poolQ = useQuery({
    queryKey: ["google-token-pool-stats"],
    queryFn: () => getPoolStatsFn(),
    staleTime: 10_000,
  });
  const userQuota = (poolQ.data as any)?.userQuota;

  const verifiedCustomDomains = useMemo(() => {
    return ((customDomainsQ.data?.domains as any[]) || []).filter((d: any) => d.verified);
  }, [customDomainsQ.data]);

  // The platform primary domain (dovtv.com)
  const primaryDomain = primaryDomainQ.data?.domain ?? "dovtv.com";

  const allAvailableDomains = useMemo(() => {
    const sys = (shortenerDomainsQ.data?.domains ?? [])
      .filter((d: any) => d.is_active && d.domain !== "adswapx.com" && d.domain !== "adspx.com")
      .map((d: any) => d.domain);
    const custom = (verifiedCustomDomains ?? []).map((d: any) => d.domain);
    const combined = ["dovtv.com", ...sys, ...custom];
    return Array.from(new Set(combined.filter(Boolean)));
  }, [shortenerDomainsQ.data, verifiedCustomDomains]);

  const [domainFilter, setDomainFilter] = useState("all");
  const [createDomain, setCreateDomain] = useState("");
  const [tokenDomain, setTokenDomain] = useState("blentrovus.com");
  const [tokenService, setTokenService] = useState<"share_google" | "search_app">("share_google");
  const [bulkCount, setBulkCount] = useState(1);
  const [tokenBulkCount, setTokenBulkCount] = useState(1);

  // Sync createDomain to the primary domain once it loads (only on first load)
  useEffect(() => {
    if (primaryDomain && !createDomain) {
      setCreateDomain(primaryDomain);
    }
  }, [primaryDomain]);

  const createMut = useMutation({
    mutationFn: async (vars: { title?: string; adsterra_url: string; custom_domain?: string; count: number }) => {
      if (vars.count > 1) {
        return createBulk({ data: vars });
      }
      const single = await create({ data: { title: vars.title, adsterra_url: vars.adsterra_url, custom_domain: vars.custom_domain } });
      return { links: [single] };
    },
    onSuccess: (res: any, vars) => {
      const created = res?.links ?? [];
      if (vars.count > 1 && created.length > 0) {
        const urls = created.map((l: any) => `https://${(l.custom_domain || primaryDomain).trim()}/${l.short_code}`);
        downloadLinksTxt(urls, "adspx-links");
        toast.success(`Created ${created.length} links & downloaded .txt!`);
      } else {
        toast.success("Link created successfully!");
      }
      setAdsterra("");
      setTitle("");
      setShowCreate(false);
      refreshMut.mutate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      toast.success("Link deleted");
      refreshMut.mutate();
    },
  });

  const togMut = useMutation({
    mutationFn: (v: { id: string; is_active: boolean }) => toggle({ data: v }),
    onSuccess: () => refreshMut.mutate(),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!adsterra.trim()) return;
    createMut.mutate({
      title: title.trim() || undefined,
      adsterra_url: adsterra.trim(),
      custom_domain: createDomain && createDomain !== primaryDomain ? createDomain : undefined,
      count: bulkCount,
    });
  };

  // Token link mutation — uses pool token for selected domain
  const tokenMut = useMutation({
    mutationFn: async (vars: { adsterra_url: string; title?: string; domain?: string; googleService?: "share_google" | "search_app"; count: number }) => {
      if (vars.count > 1) {
        return generateBulkShort({
          data: {
            offerUrl: vars.adsterra_url,
            notes: vars.title,
            domain: vars.domain || tokenDomain,
            mode: "token",
            googleService: vars.googleService || tokenService,
            count: vars.count,
          },
        });
      }
      const res = await generateShort({
        data: {
          offerUrl: vars.adsterra_url,
          adsterra_url: vars.adsterra_url,
          notes: vars.title,
          title: vars.title,
          domain: vars.domain || tokenDomain,
          mode: "token",
          googleService: vars.googleService || tokenService,
        },
      });
      return { items: [res], urls: [res.googleUrl] };
    },
    onSuccess: (res: any, vars) => {
      const urls: string[] = res?.urls ?? [];
      if (vars.count > 1 && urls.length > 0) {
        downloadLinksTxt(urls, "adspx-share-google");
        toast.success(`🎯 Minted ${urls.length} token links & downloaded .txt!`);
      } else {
        toast.success("🎯 Token link created successfully!");
      }
      setTokenAdsterra("");
      setTokenTitle("");
      setShowCreate(false);
      refreshMut.mutate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const onTokenSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!tokenAdsterra.trim()) return;
    tokenMut.mutate({
      adsterra_url: tokenAdsterra.trim(),
      title: tokenTitle.trim() || undefined,
      domain: tokenDomain,
      googleService: tokenService,
      count: tokenBulkCount,
    });
  };

  const links = dashQ.data?.links ?? [];

  const filtered = useMemo(() => {
    let result = links;
    if (domainFilter !== "all") {
      result = result.filter((l: any) => {
        const d = l.custom_domain || primaryDomain;
        return d.toLowerCase() === domainFilter.toLowerCase();
      });
    }
    const q = search.trim().toLowerCase();
    if (!q) return result;
    return result.filter(
      (l: any) =>
        (l.title ?? "").toLowerCase().includes(q) ||
        l.short_code.toLowerCase().includes(q) ||
        (l.custom_domain ?? "").toLowerCase().includes(q) ||
        (l.adsterra_url ?? "").toLowerCase().includes(q),
    );
  }, [links, domainFilter, search]);

  const activeLinks = links.filter((l: any) => l.is_active).length;

  const copyLink = (url: string, code: string) => {
    navigator.clipboard.writeText(url).then(() => {
      setCopiedCode(code);
      toast.success("Short URL copied to clipboard!");
      setTimeout(() => setCopiedCode(null), 2000);
    });
  };

  return (
    <div className="min-h-screen w-full text-foreground pb-12" style={display}>
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Page Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 border border-primary/20 px-3 py-1 mb-2">
              <Zap className="w-3.5 h-3.5 text-primary" />
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
                Link Manager
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2">
              <Link2 className="w-7 h-7 text-primary" /> Smart Short Links
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <span className="text-xs sm:text-sm text-muted-foreground">
                {activeLinks} Active · {links.length} Total
              </span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20">
                {(() => {
                  const p = dashQ.data?.profile;
                  const slug = String(p?.plan_slug ?? "free").toLowerCase();
                  const isPrem = slug.includes("premium") || slug === "lifetime" || slug === "unlimited";
                  if (!isPrem) {
                    return `${links.length}/5 Total Links (Free Tier Limit)`;
                  }
                  const rawL = Number(p?.link_limit);
                  const maxL = (rawL > 0 && rawL !== 1000000) ? rawL : (slug === "premium_12m" ? 100 : slug === "premium_6m" ? 50 : 10);
                  const todayCount = links.filter((l) => l.created_at && l.created_at.slice(0, 10) === new Date().toISOString().slice(0, 10)).length;
                  return `Today: ${todayCount}/${maxL} Links (Daily Limit)`;
                })()}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Domain Filter */}
            <div className="flex items-center gap-1.5 bg-card border border-border/80 rounded-xl px-3 py-2 text-xs">
              <Globe className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="text-muted-foreground font-bold hidden sm:inline">Filter:</span>
              <select
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value)}
                className="bg-transparent font-mono font-bold text-foreground focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-card text-foreground">
                  All Domains ({links.length})
                </option>
                <option value={primaryDomain} className="bg-card text-foreground">
                  {primaryDomain} (Primary)
                </option>
                {verifiedCustomDomains.map((d: any) => (
                  <option key={d.id} value={d.domain} className="bg-card text-foreground">
                    {d.domain} (Custom ✓)
                  </option>
                ))}
              </select>
            </div>

            <div className="relative min-w-[180px] sm:min-w-[240px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search links..."
                className="w-full bg-card border border-border/80 rounded-xl py-2 pl-10 pr-4 text-xs sm:text-sm placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-all"
              />
            </div>
            <button
              onClick={() => refreshMut.mutate()}
              disabled={refreshMut.isPending}
              title="Refresh links"
              className="w-9 h-9 rounded-xl border border-border/80 bg-card text-muted-foreground hover:text-primary hover:border-primary/50 flex items-center justify-center transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshMut.isPending ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm text-white bg-gradient-to-r from-indigo-500 to-purple-600 shadow-lg shadow-indigo-500/20 hover:scale-[1.02] transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>+ Create Link</span>
            </button>
          </div>
        </header>

        {/* Create Link Panel — 2 column: Default (left) | Token (right) */}
        {showCreate && (
          <Panel className="p-6 animate-in fade-in zoom-in-95 duration-150">
            {/* Panel Header */}
            <div className="flex items-center gap-3 pb-4 mb-5 border-b border-border/60">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-foreground">Create New Protected Link</h3>
                <p className="text-xs text-muted-foreground">Choose your link type — Default or Google Token powered.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="ml-auto px-3 py-1.5 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted"
              >
                ✕ Close
              </button>
            </div>

            {/* Two Column Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

              {/* ── LEFT: Default Link ── */}
              <div className="rounded-2xl border border-border/70 bg-muted/20 p-5 space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-border/50">
                  <Link2 className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm font-extrabold text-foreground">Default Link</span>
                  <span className="ml-auto text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-muted text-muted-foreground">Standard</span>
                </div>
                <p className="text-xs text-muted-foreground -mt-1">Direct short link on your domain. Zero token needed &amp; 100% Google search.app direct compatible.</p>

                <form onSubmit={onSubmit} className="space-y-3">
                  {/* Domain select */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Target Domain</label>
                    <select
                      value={createDomain || primaryDomain}
                      onChange={(e) => setCreateDomain(e.target.value)}
                      className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-xs font-mono text-foreground focus:outline-none focus:border-primary"
                    >
                      {allAvailableDomains.map((dom) => (
                        <option key={dom} value={dom}>
                          {dom} {dom === primaryDomain ? "(Primary)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Title */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Title (Optional)</label>
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Meta Ads Campaign #1"
                      className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-xs text-foreground focus:outline-none focus:border-primary"
                    />
                  </div>

                  {/* Destination URL */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Destination / Offer URL *</label>
                    <input
                      required
                      type="url"
                      value={adsterra}
                      onChange={(e) => setAdsterra(e.target.value)}
                      placeholder="https://your-offer-link.com"
                      className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-xs font-mono text-foreground focus:outline-none focus:border-primary"
                    />
                  </div>

                  <BulkCountSelector value={bulkCount} onChange={setBulkCount} compact />
                  <button
                    type="submit"
                    disabled={createMut.isPending || !adsterra.trim()}
                    className="w-full py-2.5 rounded-xl bg-muted border border-border text-xs font-bold flex items-center justify-center gap-2 hover:bg-muted/80 transition-colors disabled:opacity-50"
                  >
                    {createMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    {bulkCount > 1 ? `Generate ${bulkCount} Links + .txt` : "Generate Default Link"}
                  </button>
                </form>
              </div>

              {/* ── RIGHT: Google Token Link ── */}
              <div className="rounded-2xl border border-indigo-500/40 bg-indigo-500/5 p-5 space-y-4 relative overflow-hidden">
                {/* Glow accent */}
                <div className="absolute -top-6 -right-6 w-24 h-24 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

                <div className="flex items-center gap-2 pb-2 border-b border-indigo-500/30">
                  <Zap className="w-4 h-4 text-indigo-400" />
                  <span className="text-sm font-extrabold text-foreground">Google Token Link</span>
                  <span className="ml-auto text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                    {((poolQ.data as any)?.byDomain?.[tokenDomain] ?? (tokenDomain === "dovtv.com" ? poolQ.data?.available : 0) ?? 0)} in stock
                  </span>
                </div>
                <p className="text-xs text-muted-foreground -mt-1">
                  Uses official <span className="text-indigo-400 font-bold">share.google</span> token — pre-minted for your selected domain.
                </p>

                {/* User Token Quota Card */}
                {userQuota && (
                  <div
                    className={`p-3 rounded-xl border flex flex-col gap-1 transition-all ${
                      !userQuota.canMintToken
                        ? "bg-amber-500/10 border-amber-500/35 text-amber-800 dark:text-amber-300"
                        : "bg-indigo-500/10 border-indigo-500/30 text-indigo-800 dark:text-indigo-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 font-bold text-xs">
                        <Zap className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                        <span>
                          {userQuota.isUnlimited
                            ? "share.google Quota: Unlimited"
                            : userQuota.limitType === "lifetime"
                            ? `share.google Limit: ${userQuota.tokensUsed}/1 Used (Free Lifetime)`
                            : `${userQuota.tokenLimit === 100 ? "12-Month" : userQuota.tokenLimit === 50 ? "6-Month" : "1-Month"} Plan: ${userQuota.tokensUsed}/${userQuota.tokenLimit} Today`}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                          !userQuota.canMintToken
                            ? "bg-amber-500/20 text-amber-400 border border-amber-500/40"
                            : "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
                        }`}
                      >
                        {userQuota.isUnlimited
                          ? "Unlimited"
                          : !userQuota.canMintToken
                          ? "Limit Reached"
                          : `${userQuota.tokensRemaining} Left`}
                      </span>
                    </div>
                    {!userQuota.canMintToken && (
                      <p className="text-[11px] text-amber-300/95 leading-relaxed mt-0.5">
                        {userQuota.limitType === "lifetime" ? (
                          <>
                            ⚠️ Free tier allows only 1 share.google token link max. Use <strong>Default Link</strong> on the left (unlimited) or visit <strong>Google Shorts</strong> for unlimited search.app links!
                          </>
                        ) : (
                          <>
                            ⚠️ Daily share.google limit reached ({userQuota.tokensUsed}/{userQuota.tokenLimit} today). Use Default Link or visit Google Shorts for unlimited search.app links.
                          </>
                        )}
                      </p>
                    )}
                  </div>
                )}

                <form onSubmit={onTokenSubmit} className="space-y-3">
                  {/* Cloaking Domain Select */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Cloak Domain</label>
                      <span className="text-[10px] font-mono font-semibold text-indigo-400">
                        {((poolQ.data as any)?.byDomain?.[tokenDomain] ?? (tokenDomain === "dovtv.com" ? poolQ.data?.available : 0) ?? 0)} ready
                      </span>
                    </div>
                    <select
                      value={tokenDomain}
                      onChange={(e) => setTokenDomain(e.target.value)}
                      className="w-full bg-background border border-indigo-500/30 rounded-xl px-3 py-2.5 text-xs font-mono text-foreground focus:outline-none focus:border-indigo-400"
                    >
                      {allAvailableDomains.map((dom) => {
                        const count = (poolQ.data as any)?.byDomain?.[dom] ?? (dom === "dovtv.com" ? poolQ.data?.available : 0) ?? 0;
                        return (
                          <option key={dom} value={dom}>
                            {dom} ({count} in stock) {dom === primaryDomain ? "(Primary)" : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Title */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Title (Optional)</label>
                    <input
                      value={tokenTitle}
                      onChange={(e) => setTokenTitle(e.target.value)}
                      placeholder="e.g. FB Traffic Campaign"
                      className="w-full bg-background border border-indigo-500/30 rounded-xl px-4 py-2.5 text-xs text-foreground focus:outline-none focus:border-indigo-400"
                    />
                  </div>

                  {/* Destination URL */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Destination / Offer URL *</label>
                    <input
                      required
                      type="url"
                      value={tokenAdsterra}
                      onChange={(e) => setTokenAdsterra(e.target.value)}
                      placeholder="https://your-offer-link.com"
                      className="w-full bg-background border border-indigo-500/30 rounded-xl px-4 py-2.5 text-xs font-mono text-foreground focus:outline-none focus:border-indigo-400"
                    />
                  </div>

                  <BulkCountSelector value={tokenBulkCount} onChange={setTokenBulkCount} compact />
                  <button
                    type="submit"
                    disabled={
                      tokenMut.isPending ||
                      !tokenAdsterra.trim() ||
                      Boolean(userQuota && !userQuota.canMintToken) ||
                      (((poolQ.data as any)?.byDomain?.[tokenDomain] ?? (tokenDomain === "dovtv.com" ? poolQ.data?.available : 0) ?? 0) === 0)
                    }
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-xs font-bold flex items-center justify-center gap-2 hover:opacity-90 shadow-lg shadow-indigo-500/20 transition-all disabled:opacity-50"
                  >
                    {tokenMut.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Minting from Pool...
                      </>
                    ) : userQuota && !userQuota.canMintToken ? (
                      <>
                        <AlertCircle className="h-4 w-4" />
                        <span>
                          {userQuota.limitType === "lifetime"
                            ? "Free Token Limit Reached (1/1) · Use Default Link"
                            : `Daily Token Limit (${userQuota.tokensUsed}/${userQuota.tokenLimit}) · Use Default Link`}
                        </span>
                      </>
                    ) : (((poolQ.data as any)?.byDomain?.[tokenDomain] ?? (tokenDomain === "dovtv.com" ? poolQ.data?.available : 0) ?? 0) === 0) ? (
                      <>
                        <AlertCircle className="h-4 w-4" />
                        <span>Pool Empty for {tokenDomain}</span>
                      </>
                    ) : (
                      <>
                        <Zap className="h-4 w-4" />
                        <span>Create share.google Token Link ({tokenDomain})</span>
                      </>
                    )}
                  </button>
                </form>
              </div>

            </div>
          </Panel>
        )}

        {/* Links Table (100% width, no horizontal scroll bar) */}
        <Panel className="p-0 overflow-hidden">
          <div className="w-full">
            <table className="w-full text-left text-xs sm:text-sm border-collapse table-auto">
              <thead>
                <tr className="border-b border-border/80 bg-muted/30 text-muted-foreground font-bold">
                  <th className="px-4 sm:px-6 py-3.5 font-extrabold text-foreground">Campaign / Short URL</th>
                  <th className="px-4 sm:px-6 py-3.5 text-center font-extrabold text-foreground">Traffic / Clean Clicks</th>
                  <th className="px-4 sm:px-6 py-3.5 text-center font-extrabold text-foreground">Status</th>
                  <th className="px-4 sm:px-6 py-3.5 text-right font-extrabold text-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-16 text-center text-muted-foreground">
                      <Link2 className="h-8 w-8 mx-auto mb-2 text-muted-foreground/50" />
                      <p className="font-bold">No short links found</p>
                      <p className="text-xs mt-1">Create your first link above to start redirecting traffic and earning.</p>
                    </td>
                  </tr>
                ) : (
                  filtered.map((l: any) => {
                    const linkDomain = l.custom_domain || primaryDomain;
                    const shortUrl = `https://${linkDomain}/${l.short_code}`;
                    const clicks = Number(l.clicks_count || 0);
                    const botClicks = Number(l.bot_clicks_count || 0);
                    const totalTraffic = clicks + botClicks;
                    const isHot = clicks >= 100;

                    return (
                      <tr key={l.id} className="hover:bg-muted/20 transition-colors">
                        {/* Campaign & URL */}
                        <td className="px-4 sm:px-6 py-4">
                          <div className="space-y-1.5">
                            <div className="font-bold text-foreground text-sm flex items-center gap-2">
                              <span>{l.title || "Untitled Link"}</span>
                              {isHot && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-500/15 text-orange-400 border border-orange-500/30 px-2 py-0.2 text-[10px] font-bold">
                                  <Flame className="h-3 w-3 fill-current" /> Hot
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-muted border border-border/60 text-muted-foreground">
                                <Globe className="w-3 h-3 text-primary shrink-0" />
                                {linkDomain}
                              </span>
                              <span className="font-mono text-xs text-primary font-bold">
                                /{l.short_code}
                              </span>
                              <button
                                onClick={() => copyLink(shortUrl, l.short_code)}
                                title={`Copy https://${linkDomain}/${l.short_code}`}
                                className="h-6 px-2 rounded-md bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground text-[11px] font-mono flex items-center gap-1 transition-colors"
                              >
                                {copiedCode === l.short_code ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-500" />
                                    <span className="text-emerald-500 font-bold">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>Copy URL</span>
                                  </>
                                )}
                              </button>
                              <button
                                onClick={() => copyLink(`https://search.app/fdl?link=${shortUrl}`, `${l.short_code}-searchapp`)}
                                title={`Copy clean Google search.app short URL`}
                                className="h-6 px-2 rounded-md bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 hover:text-blue-300 border border-blue-500/20 text-[11px] font-mono flex items-center gap-1 transition-colors"
                              >
                                {copiedCode === `${l.short_code}-searchapp` ? (
                                  <>
                                    <Check className="h-3 w-3 text-blue-400" />
                                    <span className="text-blue-400 font-bold">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <ExternalLink className="h-3 w-3" />
                                    <span>search.app</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </td>

                        {/* Clicks */}
                        <td className="px-4 sm:px-6 py-4 text-center">
                          <div className="flex flex-col items-center justify-center gap-0.5">
                            <span className="inline-flex items-center gap-1.5 font-mono font-black text-base text-foreground">
                              {isHot && <Flame className="w-4 h-4 text-orange-500" />}
                              {clicks.toLocaleString()}
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 uppercase tracking-wider">
                                Clean
                              </span>
                            </span>
                            {Number((l as any).weekly_clicks_count || 0) > 0 && Number(l.lifetime_clicks || 0) > 0 && (
                              <span className="text-[10px] font-mono text-muted-foreground/75" title="This Week's Clean Traffic">
                                This Week: {Number((l as any).weekly_clicks_count || 0).toLocaleString()}
                              </span>
                            )}
                            {botClicks > 0 ? (
                              <span
                                className="text-[11px] font-mono text-muted-foreground/80 cursor-help flex items-center gap-1"
                                title={`${totalTraffic.toLocaleString()} total visits (${clicks.toLocaleString()} verified humans, ${botClicks.toLocaleString()} scrapers/bots shielded)`}
                              >
                                <span>{totalTraffic.toLocaleString()} total</span>
                                <span>·</span>
                                <span className="text-amber-400/90">{botClicks.toLocaleString()} shielded</span>
                              </span>
                            ) : (
                              <span className="text-[10px] font-mono text-muted-foreground/50">
                                100% clean
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Status Toggle Switch */}
                        <td className="px-4 sm:px-6 py-4 text-center">
                          <button
                            type="button"
                            onClick={() => togMut.mutate({ id: l.id, is_active: !l.is_active })}
                            role="switch"
                            aria-checked={l.is_active}
                            className="inline-flex items-center gap-2 focus:outline-none"
                          >
                            <span
                              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                                l.is_active ? "bg-emerald-500" : "bg-muted-foreground/30"
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${
                                  l.is_active ? "translate-x-4" : "translate-x-0"
                                }`}
                              />
                            </span>
                            <span className={`text-xs font-bold uppercase ${l.is_active ? "text-emerald-500" : "text-muted-foreground"}`}>
                              {l.is_active ? "Active" : "Paused"}
                            </span>
                          </button>
                        </td>

                        {/* Action Buttons: Open, Edit, Delete */}
                        <td className="px-4 sm:px-6 py-4 text-right">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            {/* Open in new tab */}
                            <a
                              href={shortUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Test / Visit Short URL"
                              className="h-8 w-8 rounded-lg bg-card border border-border/80 text-muted-foreground hover:text-emerald-400 hover:border-emerald-500/40 flex items-center justify-center transition-all shadow-sm"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>

                            {/* Edit Link */}
                            <button
                              onClick={() => setEditingLink(l)}
                              title="Edit Link Details"
                              className="h-8 w-8 rounded-lg bg-card border border-border/80 text-muted-foreground hover:text-primary hover:border-primary/50 flex items-center justify-center transition-all shadow-sm"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            {/* Delete Link */}
                            <button
                              onClick={() => {
                                if (confirm("Are you sure you want to delete this short link?")) {
                                  delMut.mutate(l.id);
                                }
                              }}
                              title="Delete Link"
                              className="h-8 w-8 rounded-lg bg-card border border-border/80 text-muted-foreground hover:text-rose-500 hover:border-rose-500/40 flex items-center justify-center transition-all shadow-sm"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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

        <p className="text-xs text-muted-foreground text-center">
          Storage policy: Link statistics and lifetime verified click totals are stored permanently in the platform ledger.
        </p>
      </div>

      {/* Edit Modal */}
      {editingLink && (
        <EditLinkModal
          link={editingLink}
          onClose={() => setEditingLink(null)}
          onSaved={() => refreshMut.mutate()}
        />
      )}
    </div>
  );
}
