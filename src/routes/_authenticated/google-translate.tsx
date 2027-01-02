import { useState, useMemo, useEffect } from "react";
import { createFileRoute, useRouterState } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  getTranslateWorkspaceFn,
  addTranslateDomainFn,
  verifyTranslateDomainFn,
  toggleTranslateDomainFn,
  deleteTranslateDomainFn,
  generateTranslateLinkFn,
  generateBulkTranslateLinksFn,
  deleteTranslateLinkFn,
  type TranslateEngineMode,
} from "@/lib/translate.functions";
import { BulkCountSelector } from "@/components/BulkCountSelector";
import { downloadLinksTxt } from "@/lib/bulk-download";
import { GoogleTranslateIcon } from "@/components/GoogleTranslateIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Copy,
  ExternalLink,
  Trash2,
  CheckCircle2,
  Loader2,
  Sparkles,
  ShieldCheck,
  Globe,
  Languages,
  Cpu,
  Plus,
  RefreshCw,
  Search,
  AlertCircle,
  Power,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/google-translate")({
  component: GoogleTranslatePage,
});

const ENGINE_MODES: {
  id: TranslateEngineMode;
  name: string;
  tag: string;
  desc: string;
  sample: string;
}[] = [
  {
    id: "translate_proxy",
    name: "Translate Proxy",
    tag: "Recommended",
    desc: "Routes via translate.google.com -> *.translate.goog with real-IP /api/v verification.",
    sample: "translate.google.com/translate?sl=auto&tl=en&u=...",
  },
  {
    id: "translate_goog",
    name: "Direct .translate.goog",
    tag: "Zero-Hop",
    desc: "Direct Google Translate proxy host with zero 302 hop and interaction shield.",
    sample: "domain-com.translate.goog/code?_x_tr_sl=auto",
  },
  {
    id: "decoy_suffix",
    name: "Method 2 (Trial)",
    tag: "Trial",
    desc: "Shortener host with ?https://translate.google.com/translate?u= suffix + AdsPx /api/v hardware shield.",
    sample: "domain.com/code?https://translate.google.com/...",
  },
];

const TARGET_LANGS = [
  { code: "en", label: "English (en)" },
  { code: "es", label: "Spanish (es)" },
  { code: "fr", label: "French (fr)" },
  { code: "de", label: "German (de)" },
  { code: "pt", label: "Portuguese (pt)" },
  { code: "ar", label: "Arabic (ar)" },
  { code: "hi", label: "Hindi (hi)" },
  { code: "bn", label: "Bengali (bn)" },
  { code: "id", label: "Indonesian (id)" },
  { code: "tr", label: "Turkish (tr)" },
];

const ARTICLE_ENGINES = [
  { id: "article", label: "Safe News Article (Best)" },
  { id: "verify", label: "Quick Verify Bridge" },
  { id: "reward", label: "Reward / Content Gate" },
  { id: "countdown", label: "Timed Article Bridge" },
  { id: "none", label: "Direct Bridge" },
];

function GoogleTranslatePage() {
  const queryClient = useQueryClient();
  const getWorkspace = useServerFn(getTranslateWorkspaceFn);
  const addDomain = useServerFn(addTranslateDomainFn);
  const verifyDomain = useServerFn(verifyTranslateDomainFn);
  const toggleDomain = useServerFn(toggleTranslateDomainFn);
  const deleteDomain = useServerFn(deleteTranslateDomainFn);
  const generateLink = useServerFn(generateTranslateLinkFn);
  const generateBulkLinks = useServerFn(generateBulkTranslateLinksFn);
  const deleteLink = useServerFn(deleteTranslateLinkFn);

  const { data: ws, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["google-translate-workspace"],
    queryFn: () => getWorkspace(),
    refetchInterval: 15_000,
    staleTime: 10_000,
  });

  const activeDomains = useMemo(
    () => (ws?.domains ?? []).filter((d) => d.is_active),
    [ws?.domains],
  );

  const urlMode = useRouterState({
    select: (r) => (r.location.search as Record<string, string> | undefined)?.mode,
  });
  const [engineMode, setEngineMode] = useState<TranslateEngineMode>(
    urlMode === "decoy_suffix" || urlMode === "translate_goog" ? urlMode : "translate_proxy",
  );
  useEffect(() => {
    if (urlMode === "decoy_suffix" || urlMode === "translate_goog" || urlMode === "translate_proxy") {
      setEngineMode(urlMode);
    } else if (!urlMode) {
      setEngineMode("translate_proxy");
    }
  }, [urlMode]);
  const [targetLang, setTargetLang] = useState("en");
  const [articleEngine, setArticleEngine] = useState("article");
  const [selectedDomain, setSelectedDomain] = useState("");
  const [title, setTitle] = useState("");
  const [destinationUrl, setDestinationUrl] = useState("");
  const [lastCreatedUrl, setLastCreatedUrl] = useState<string | null>(null);

  const [newDomain, setNewDomain] = useState("");
  const [asShared, setAsShared] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const effectiveDomain = selectedDomain || activeDomains[0]?.domain || "";

  const copyText = async (text: string, id = "latest") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success("Copied Google Translate link!");
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      toast.error("Failed to copy");
    }
  };

  const [bulkCount, setBulkCount] = useState(1);
  const generateMut = useMutation({
    mutationFn: async () => {
      if (bulkCount > 1) {
        return generateBulkLinks({
          data: {
            title: title.trim() || undefined,
            destinationUrl: destinationUrl.trim(),
            domain: effectiveDomain,
            sourceLang: "auto",
            targetLang,
            engineMode,
            prelandingTemplate: articleEngine,
            count: bulkCount,
          },
        });
      }
      const single = await generateLink({
        data: {
          title: title.trim() || undefined,
          destinationUrl: destinationUrl.trim(),
          domain: effectiveDomain,
          sourceLang: "auto",
          targetLang,
          engineMode,
          prelandingTemplate: articleEngine,
        },
      });
      return { items: [single], urls: [single.generated_url] };
    },
    onSuccess: (res: any) => {
      const urls: string[] = res?.urls ?? [];
      if (urls[0]) setLastCreatedUrl(urls[0]);
      setTitle("");
      setDestinationUrl("");
      queryClient.invalidateQueries({ queryKey: ["google-translate-workspace"] });
      if (bulkCount > 1 && urls.length > 0) {
        downloadLinksTxt(urls, "adspx-translate-links");
        toast.success(`Generated ${urls.length} Translate links & downloaded .txt!`);
      } else {
        toast.success("Translate link generated!");
      }
    },
    onError: (err: any) => toast.error(err?.message || "Failed to generate link"),
  });

  const addDomainMut = useMutation({
    mutationFn: () =>
      addDomain({
        data: {
          domain: newDomain.trim(),
          asShared: Boolean(ws?.isAdmin && asShared),
        },
      }),
    onSuccess: (dom) => {
      setNewDomain("");
      setSelectedDomain(dom.domain);
      queryClient.invalidateQueries({ queryKey: ["google-translate-workspace"] });
      toast.success(`Added ${dom.domain} to Translate domains`);
    },
    onError: (err: any) => toast.error(err?.message || "Failed to add domain"),
  });

  const verifyDomainMut = useMutation({
    mutationFn: (id: string) => verifyDomain({ data: { id } }),
    onSuccess: (dom) => {
      queryClient.invalidateQueries({ queryKey: ["google-translate-workspace"] });
      toast[dom.verified ? "success" : "info"](dom.dns_notes || "DNS check completed");
    },
    onError: (err: any) => toast.error(err?.message || "DNS verification failed"),
  });

  const toggleDomainMut = useMutation({
    mutationFn: (vars: { id: string; isActive: boolean }) => toggleDomain({ data: vars }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["google-translate-workspace"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to update domain"),
  });

  const deleteDomainMut = useMutation({
    mutationFn: (id: string) => deleteDomain({ data: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["google-translate-workspace"] });
      toast.success("Domain removed");
    },
    onError: (err: any) => toast.error(err?.message || "Failed to remove domain"),
  });

  const deleteLinkMut = useMutation({
    mutationFn: (id: string) => deleteLink({ data: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["google-translate-workspace"] });
      toast.success("Translate link deleted");
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete link"),
  });

  const filteredLinks = useMemo(() => {
    const list = ws?.links ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (l) =>
        l.generated_url.toLowerCase().includes(q) ||
        l.domain.toLowerCase().includes(q) ||
        l.short_code.toLowerCase().includes(q) ||
        (l.title || "").toLowerCase().includes(q) ||
        l.destination_url.toLowerCase().includes(q),
    );
  }, [ws?.links, searchQuery]);

  return (
    <div className="space-y-6 pb-10">
      {/* Eye-catching Hero Header */}
      <div className="relative overflow-hidden rounded-2xl border border-indigo-500/20 bg-gradient-to-br from-slate-950 via-indigo-950/90 to-sky-950/80 p-6 text-white shadow-xl">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />

        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/95 shadow-lg ring-1 ring-white/40">
              <GoogleTranslateIcon className="h-9 w-9" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight">Google Translate</h1>
                <span className="rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-950 shadow">
                  Beta
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  {engineMode === "decoy_suffix"
                    ? "Method 2 (Trial) Active"
                    : engineMode === "translate_goog"
                      ? "Direct .translate.goog Active"
                      : "Translate Proxy Engine Active"}
                </span>
              </div>
              <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
                Dedicated Google Translate cloaker engine & isolated domain pool. Crawlers see safe articles while
                real mobile visitors verify via <code className="rounded bg-white/10 px-1.5 py-0.5 text-sky-300">/api/v</code> on their real IP.
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="self-start bg-white/10 text-white hover:bg-white/20 border border-white/15"
          >
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {/* Quick Stats */}
        <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
            <div className="text-xs text-slate-300">Translate Links</div>
            <div className="mt-1 text-2xl font-bold">{ws?.stats.totalLinks ?? 0}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
            <div className="text-xs text-slate-300">Human Clicks</div>
            <div className="mt-1 text-2xl font-bold text-emerald-300">{ws?.stats.totalHuman ?? 0}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
            <div className="text-xs text-slate-300">Bots Shielded</div>
            <div className="mt-1 text-2xl font-bold text-amber-300">{ws?.stats.totalBot ?? 0}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm">
            <div className="text-xs text-slate-300">Active Domains</div>
            <div className="mt-1 text-2xl font-bold text-sky-300">{ws?.stats.activeDomains ?? 0}</div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Engine & Link Generator */}
        <div className="lg:col-span-7 space-y-5 rounded-2xl border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-500/10 text-indigo-600">
                <Cpu className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold">Translate Engine & Link Builder</h2>
                <p className="text-xs text-muted-foreground">Choose engine mode, language & domain</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-600">
              <ShieldCheck className="h-3.5 w-3.5" /> Tier-1 Shield On
            </span>
          </div>

          {/* 3 Engine Mode Cards */}
          <div>
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              1. Select Translate Engine
            </Label>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {ENGINE_MODES.map((m) => {
                const selected = engineMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setEngineMode(m.id)}
                    className={`group rounded-xl border p-3 text-left transition-all ${
                      selected
                        ? "border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/20"
                        : "border-border hover:border-indigo-300 hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-semibold">{m.name}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          selected
                            ? "bg-indigo-600 text-white"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {m.tag}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{m.desc}</p>
                    <div className="mt-2 truncate font-mono text-[10px] text-indigo-600/80 dark:text-indigo-400">
                      {m.sample}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Domain + Language + Safe Article Engine */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="tr-domain" className="text-xs font-medium">
                Translate Domain
              </Label>
              <select
                id="tr-domain"
                value={effectiveDomain}
                onChange={(e) => setSelectedDomain(e.target.value)}
                className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {activeDomains.length === 0 ? (
                  <option value="">No active domain â€” add one</option>
                ) : (
                  activeDomains.map((d) => (
                    <option key={d.id} value={d.domain}>
                      {d.domain} {d.is_shared ? "(Pool)" : "(Yours)"}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <Label htmlFor="tr-lang" className="text-xs font-medium">
                Target Language
              </Label>
              <select
                id="tr-lang"
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {TARGET_LANGS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="tr-article" className="text-xs font-medium">
                Safe Article Engine
              </Label>
              <select
                id="tr-article"
                value={articleEngine}
                onChange={(e) => setArticleEngine(e.target.value)}
                className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {ARTICLE_ENGINES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Destination & Title */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Label htmlFor="tr-dest" className="text-xs font-medium">
                Offer / Destination URL *
              </Label>
              <Input
                id="tr-dest"
                placeholder="https://your-offer-link.com/..."
                value={destinationUrl}
                onChange={(e) => setDestinationUrl(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="tr-title" className="text-xs font-medium">
                Campaign Label (Optional)
              </Label>
              <Input
                id="tr-title"
                placeholder="e.g. Reels US #1"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5"
              />
            </div>
          </div>

          <BulkCountSelector value={bulkCount} onChange={setBulkCount} />

          <Button
            onClick={() => generateMut.mutate()}
            disabled={generateMut.isPending || !destinationUrl.trim() || !effectiveDomain}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-500 text-white font-semibold shadow-lg shadow-indigo-500/25 hover:opacity-95"
          >
            {generateMut.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="mr-2 h-4 w-4" />
            )}
            Generate Google Translate Link
          </Button>

          {lastCreatedUrl && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> Ready to use in Boosting & Reels
                </span>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => copyText(lastCreatedUrl, "latest")}>
                    <Copy className="mr-1 h-3.5 w-3.5" />
                    {copiedId === "latest" ? "Copied!" : "Copy"}
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <a href={lastCreatedUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>
              </div>
              <div className="mt-2 break-all rounded-lg bg-background/80 px-3 py-2 font-mono text-xs">
                {lastCreatedUrl}
              </div>
            </div>
          )}
        </div>

        {/* Right: Dedicated Translate Domain Add & Pool System */}
        <div className="lg:col-span-5 space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-sky-500/10 text-sky-600">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Translate Domain System</h2>
              <p className="text-xs text-muted-foreground">Isolated domains for Google Translate only</p>
            </div>
          </div>

          <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-xs text-muted-foreground space-y-2">
            <div className="font-medium text-foreground">Easy 3-Step Setup: 1. Add Domain → 2. Point DNS → 3. Generate Link</div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => copyText(ws?.vpsIp || "109.205.180.183", "ip-copy")}
                className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 font-mono text-[11px] hover:border-sky-500"
              >
                <span>A: {ws?.vpsIp || "109.205.180.183"}</span>
                <Copy className="h-3 w-3 text-sky-600" />
              </button>
              <button
                type="button"
                onClick={() => copyText("cname.adspx.com", "cname-copy")}
                className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 font-mono text-[11px] hover:border-sky-500"
              >
                <span>CNAME: cname.adspx.com</span>
                <Copy className="h-3 w-3 text-sky-600" />
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex gap-2">
              <Input
                placeholder="e.g. freshnews.xyz (press Enter)"
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newDomain.trim() && !addDomainMut.isPending) {
                    addDomainMut.mutate();
                  }
                }}
              />
              <Button
                onClick={() => addDomainMut.mutate()}
                disabled={addDomainMut.isPending || !newDomain.trim()}
                className="shrink-0"
              >
                {addDomainMut.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-1 h-4 w-4" />
                )}
                Add
              </Button>
            </div>

            {ws?.isAdmin && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={asShared}
                  onChange={(e) => setAsShared(e.target.checked)}
                  className="rounded border-input"
                />
                <span>Add to Shared Translate Pool (visible to all users)</span>
              </label>
            )}
          </div>

          <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
            {isLoading ? (
              <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading domains...
              </div>
            ) : (ws?.domains ?? []).length === 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                No Translate domains yet. Add a domain above.
              </div>
            ) : (
              (ws?.domains ?? []).map((d) => {
                const canManage = ws?.isAdmin || !d.is_shared;
                return (
                  <div
                    key={d.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      d.is_active ? "bg-background" : "bg-muted/40 opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate font-mono text-sm font-semibold">{d.domain}</span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            d.is_shared
                              ? "bg-indigo-500/10 text-indigo-600"
                              : "bg-slate-500/10 text-slate-600"
                          }`}
                        >
                          {d.is_shared ? "Shared" : "Personal"}
                        </span>
                        {d.verified ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">
                            <CheckCircle2 className="h-3 w-3" /> Verified
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-600">
                            <AlertCircle className="h-3 w-3" /> Check DNS
                          </span>
                        )}
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            title="Verify DNS"
                            onClick={() => verifyDomainMut.mutate(d.id)}
                            disabled={verifyDomainMut.isPending}
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            title={d.is_active ? "Pause domain" : "Activate domain"}
                            onClick={() => toggleDomainMut.mutate({ id: d.id, isActive: !d.is_active })}
                          >
                            <Power className={`h-3.5 w-3.5 ${d.is_active ? "text-emerald-600" : "text-muted-foreground"}`} />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive hover:text-destructive"
                            title="Remove domain"
                            onClick={() => deleteDomainMut.mutate(d.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                    {d.dns_notes && (
                      <p className="mt-1 truncate text-[11px] text-muted-foreground">{d.dns_notes}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Generated Translate Links List */}
      <div className="rounded-2xl border bg-card p-5 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Languages className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold">Your Google Translate Links</h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {filteredLinks.length}
            </span>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search links, domains, codes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading Translate links...
          </div>
        ) : filteredLinks.length === 0 ? (
          <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            No Google Translate links generated yet. Use the Engine Builder above to create your first link!
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredLinks.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border bg-background p-4 transition-colors hover:border-indigo-500/30 md:flex-row md:items-center md:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm">
                      {item.title || `Translate /${item.short_code}`}
                    </span>
                    <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-600">
                      {item.engine_mode.replace("_", " ")}
                    </span>
                    <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-600">
                      {item.source_lang} â†’ {item.target_lang}
                    </span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                      {item.domain}
                    </span>
                  </div>

                  <div className="truncate font-mono text-xs text-indigo-600 dark:text-indigo-400">
                    {item.generated_url}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    Target: {item.destination_url}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="flex items-center gap-3 rounded-lg bg-muted/60 px-3 py-1.5 text-xs">
                    <div>
                      <span className="text-muted-foreground">Human: </span>
                      <strong className="text-emerald-600">{item.human_clicks_count}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Bot: </span>
                      <strong className="text-amber-600">{item.bot_clicks_count}</strong>
                    </div>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyText(item.generated_url, item.id)}
                  >
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                    {copiedId === item.id ? "Copied!" : "Copy"}
                  </Button>
                  <Button size="icon" variant="outline" asChild title="Open Translate Link">
                    <a href={item.generated_url} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => deleteLinkMut.mutate(item.id)}
                    disabled={deleteLinkMut.isPending}
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
