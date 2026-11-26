import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, useMemo } from "react";
import { toast } from "sonner";
import {
  KeyRound,
  Copy,
  RefreshCw,
  Code,
  Zap,
  Sparkles,
  CheckCircle2,
  Loader2,
  Crown,
  Lock,
  Terminal,
  Clock,
  Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getUserApiPortalData, generateUserApiKey } from "@/lib/api-keys.functions";
import { listShortenerDomains } from "@/lib/shortener-domains.functions";

export const Route = createFileRoute("/_authenticated/api-tools")({
  head: () => ({ meta: [{ title: "API & Automation Tools — Adspx" }] }),
  component: ApiToolsPage,
});

function ApiToolsPage() {
  const queryClient = useQueryClient();
  const getPortalFn = useServerFn(getUserApiPortalData);
  const genKeyFn = useServerFn(generateUserApiKey);
  const listDomainsFn = useServerFn(listShortenerDomains);

  const [testUrl, setTestUrl] = useState("");
  const [testDomain, setTestDomain] = useState("dovtv.com");
  const [testMode, setTestMode] = useState<"search_app" | "share_google">("search_app");
  const [testTitle, setTestTitle] = useState("");
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);
  const [snippetTab, setSnippetTab] = useState<"curl" | "python" | "js">("curl");

  const { data, isLoading } = useQuery({
    queryKey: ["user-api-portal"],
    queryFn: () => getPortalFn(),
  });

  const domainsQ = useQuery({
    queryKey: ["sd-list"],
    queryFn: () => listDomainsFn(),
    staleTime: 30_000,
  });

  const availableDomains = useMemo(() => {
    const fromDb = (domainsQ.data?.domains ?? [])
      .filter((d: any) => d.is_active && d.domain !== "adspx.com" && d.domain !== "adswapx.com")
      .map((d: any) => d.domain);
    return Array.from(new Set(["dovtv.com", ...fromDb]));
  }, [domainsQ.data]);

  const genKeyMut = useMutation({
    mutationFn: () => genKeyFn({ data: { keyName: "Premium Member API Key" } }),
    onSuccess: () => {
      toast.success("New API Key generated! Previous keys have been deactivated.");
      queryClient.invalidateQueries({ queryKey: ["user-api-portal"] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to generate API key"),
  });

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
  };

  const handleTestApi = async (e: React.FormEvent) => {
    e.preventDefault();
    const apiKey = data?.apiKey?.api_key;
    if (!apiKey) {
      toast.error("Please generate an API Key first.");
      return;
    }
    if (!testUrl.trim()) return;

    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/v1/shorten", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": apiKey,
        },
        body: JSON.stringify({
          url: testUrl.trim(),
          domain: testDomain,
          mode: testMode,
          title: testTitle.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "API request failed");
      } else {
        setTestResult(json.data);
        toast.success("Shortlink generated via API!");
        queryClient.invalidateQueries({ queryKey: ["user-api-portal"] });
      }
    } catch (err: any) {
      toast.error(err.message || "Network error");
    } finally {
      setTestLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const hasAccess = Boolean(data?.hasApiAccess);
  const apiKeyStr = data?.apiKey?.api_key || "YOUR_API_KEY";
  const quota = data?.quota;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6 pb-16">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl border border-border/80 bg-gradient-to-br from-card via-card/90 to-background p-6 sm:p-8 shadow-xl">
        <div className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-indigo-400">
              <Code className="h-3.5 w-3.5" /> Developer & Automation REST API v1
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              API & Tools Integration
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl">
              Connect your external bots, shortener tools, and campaign scripts directly to Adspx. Automatically generate cloaked links & <span className="text-emerald-400 font-semibold">search.app</span> URLs with zero manual effort.
            </p>
          </div>
          {hasAccess && quota && (
            <div className="rounded-2xl border border-border/60 bg-muted/40 px-4 py-3 text-right">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Daily API Link Quota
              </div>
              <div className="text-xl font-black font-mono text-foreground mt-0.5">
                {quota.dailyLimit === null
                  ? "Unlimited"
                  : `${quota.dailyUsed ?? 0} / ${quota.dailyLimit}`}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Free Tier Gate */}
      {!hasAccess ? (
        <div className="rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-card to-card p-8 text-center space-y-4 shadow-lg">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
            <Lock className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold text-foreground">
            Premium Feature: REST API & Tool Integration
          </h2>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto">
            API access for external bots, automated link shorteners, and bulk campaign tools is exclusively available for active <strong>Premium Members</strong>.
          </p>
          <div className="pt-2">
            <Link to="/upgrade">
              <Button className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-bold px-6 h-11 shadow-lg shadow-amber-500/20">
                <Crown className="h-4 w-4 mr-2" /> Upgrade to Premium to Unlock API
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* API Key Card */}
          <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-indigo-500" /> Your Personal API Key
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Keep this key secret. Pass it in the <code className="px-1.5 py-0.5 rounded bg-muted font-mono">X-API-Key</code> header for all requests.
                </p>
              </div>
              <Button
                onClick={() => {
                  if (data?.apiKey && !confirm("Generating a new key will immediately deactivate your old key. Continue?")) {
                    return;
                  }
                  genKeyMut.mutate();
                }}
                disabled={genKeyMut.isPending}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold h-9 px-4"
              >
                {genKeyMut.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-1.5" />
                )}
                {data?.apiKey ? "Regenerate Key" : "Generate API Key"}
              </Button>
            </div>

            {data?.apiKey ? (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 p-3.5 rounded-2xl border border-indigo-500/30 bg-indigo-500/5">
                <code className="flex-1 font-mono text-xs sm:text-sm font-bold text-indigo-400 break-all select-all">
                  {data.apiKey.api_key}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyToClipboard(data.apiKey.api_key, "API Key")}
                  className="rounded-xl shrink-0"
                >
                  <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy Key
                </Button>
              </div>
            ) : (
              <div className="p-4 rounded-2xl border border-dashed border-border text-center text-xs text-muted-foreground">
                No active API key yet. Click "Generate API Key" above to create one.
              </div>
            )}
          </div>

          {/* Live API Tester */}
          <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Zap className="h-5 w-5 text-emerald-500" /> Quick API Shortener Tester
            </h2>
            <form onSubmit={handleTestApi} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4 space-y-1.5">
                <Label className="text-xs font-semibold">Destination / Offer URL *</Label>
                <Input
                  type="url"
                  required
                  value={testUrl}
                  onChange={(e) => setTestUrl(e.target.value)}
                  placeholder="https://your-offer-link.com"
                  className="h-10 rounded-xl font-mono text-xs"
                />
              </div>
              <div className="md:col-span-3 space-y-1.5">
                <Label className="text-xs font-semibold">Cloak Domain</Label>
                <select
                  value={testDomain}
                  onChange={(e) => setTestDomain(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs font-mono"
                >
                  {availableDomains.map((d) => (
                    <option key={d} value={d}>
                      {d} {d === "dovtv.com" ? "(Primary)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3 space-y-1.5">
                <Label className="text-xs font-semibold">Google Wrapper Mode</Label>
                <select
                  value={testMode}
                  onChange={(e) => setTestMode(e.target.value as "search_app" | "share_google")}
                  className="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs font-mono"
                >
                  <option value="search_app">search.app (0 Tokens, Daily Limit)</option>
                  <option value="share_google">share.google (Token Pool)</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <Button
                  type="submit"
                  disabled={testLoading || !data?.apiKey}
                  className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                >
                  {testLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 mr-1.5" />}
                  Test API
                </Button>
              </div>
            </form>

            {testResult && (
              <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> API Shortlink Created Successfully! ({testResult.mode === "share_google" ? "share.google Token" : "search.app Direct"})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-background/80 border border-border flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase font-bold text-muted-foreground">
                        {testResult.mode === "share_google" ? "share.google URL" : "search.app URL"}
                      </span>
                      <span className="font-mono font-bold text-emerald-400 truncate block">
                        {testResult.share_google_url || testResult.google_url || testResult.search_app_url}
                      </span>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => copyToClipboard(testResult.share_google_url || testResult.google_url || testResult.search_app_url, "Google URL")}>
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="p-3 rounded-xl bg-background/80 border border-border flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase font-bold text-muted-foreground">Cloaked Short URL</span>
                      <span className="font-mono font-bold text-indigo-400 truncate block">{testResult.short_url}</span>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => copyToClipboard(testResult.short_url, "Short URL")}>
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Code Snippets */}
          <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Terminal className="h-5 w-5 text-purple-500" /> Code Integration Examples
              </h2>
              <div className="flex items-center gap-1.5 bg-muted p-1 rounded-xl">
                {(["curl", "python", "js"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setSnippetTab(t)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                      snippetTab === t
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t === "curl" ? "cURL" : t === "python" ? "Python" : "JavaScript"}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-slate-950 text-slate-100 rounded-2xl p-4 font-mono text-xs overflow-x-auto border border-slate-800 relative">
              {snippetTab === "curl" && (
                <pre className="text-slate-300">{`curl -X POST https://adswapx.com/api/v1/shorten \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${apiKeyStr}" \\
  -d '{
    "url": "https://your-offer-link.com",
    "domain": "${testDomain}",
    "mode": "${testMode}",
    "title": "My Campaign"
  }'`}</pre>
              )}
              {snippetTab === "python" && (
                <pre className="text-slate-300">{`import requests

res = requests.post(
    "https://adswapx.com/api/v1/shorten",
    headers={"X-API-Key": "${apiKeyStr}"},
    json={
        "url": "https://your-offer-link.com",
        "domain": "${testDomain}",
        "mode": "${testMode}",
        "title": "My Campaign"
    }
)
print(res.json())`}</pre>
              )}
              {snippetTab === "js" && (
                <pre className="text-slate-300">{`const res = await fetch("https://adswapx.com/api/v1/shorten", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-API-Key": "${apiKeyStr}"
  },
  body: JSON.stringify({
    url: "https://your-offer-link.com",
    domain: "${testDomain}",
    mode: "${testMode}",
    title: "My Campaign"
  })
});
const data = await res.json();
console.log(data);`}</pre>
              )}
            </div>
          </div>

          {/* Recent API Logs */}
          <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Activity className="h-5 w-5 text-indigo-500" /> Your Recent API Requests
            </h2>
            {(!data?.logs || data.logs.length === 0) ? (
              <div className="text-center py-8 text-xs text-muted-foreground">
                No API requests recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border/60 text-[10px] uppercase text-muted-foreground">
                      <th className="py-2.5 px-3">Time</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Short Code</th>
                      <th className="py-2.5 px-3">Destination</th>
                      <th className="py-2.5 px-3 text-right">Copy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {data.logs.map((log: any) => {
                      const code = log.response_payload?.data?.short_code || "-";
                      const searchApp = log.response_payload?.data?.share_google_url || log.response_payload?.data?.google_url || log.response_payload?.data?.search_app_url || "";
                      const dest = log.request_payload?.url || "-";
                      return (
                        <tr key={log.id} className="hover:bg-muted/30">
                          <td className="py-2.5 px-3 text-muted-foreground whitespace-nowrap">
                            {new Date(log.created_at).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              log.status_code === 200 ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"
                            }`}>
                              {log.status_code}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-bold text-indigo-400">{code}</td>
                          <td className="py-2.5 px-3 max-w-xs truncate text-muted-foreground">{dest}</td>
                          <td className="py-2.5 px-3 text-right">
                            {searchApp && (
                              <Button size="sm" variant="ghost" onClick={() => copyToClipboard(searchApp, "search.app link")}>
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
