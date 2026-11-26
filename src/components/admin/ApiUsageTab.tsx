import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  KeyRound,
  Activity,
  Server,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Copy,
  Code,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminGetApiUsageOverview } from "@/lib/subadmin.functions";

export function ApiUsageTab() {
  const getOverviewFn = useServerFn(adminGetApiUsageOverview);
  const [search, setSearch] = useState("");

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["adminApiUsageOverview"],
    queryFn: () => getOverviewFn(),
  });

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
  };

  const filteredLogs = (data?.recentLogs || []).filter((l: any) =>
    l.userEmail?.toLowerCase().includes(search.toLowerCase()) ||
    l.ipAddress?.includes(search) ||
    l.shortCode?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-500" />
            API Usage & Google Shortlink Monitor
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Monitor incoming REST API requests, bot scripts, sub-admin tool usage, and generated search.app links.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            refetch();
            toast.success("API logs refreshed");
          }}
          className="rounded-xl border-border h-9"
        >
          <RefreshCw className="h-4 w-4 mr-1" /> Refresh
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Activity className="h-4 w-4 text-indigo-500" />
            <span>Today's API Calls</span>
          </div>
          <div className="text-2xl font-black mt-2 text-foreground font-mono">
            {isLoading ? "..." : (data?.todayCalls ?? 0).toLocaleString()}
          </div>
        </div>

        <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Zap className="h-4 w-4 text-purple-500" />
            <span>All-Time API Requests</span>
          </div>
          <div className="text-2xl font-black mt-2 text-purple-600 dark:text-purple-400 font-mono">
            {isLoading ? "..." : (data?.totalCalls ?? 0).toLocaleString()}
          </div>
        </div>

        <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Server className="h-4 w-4 text-emerald-500" />
            <span>Active API Keys</span>
          </div>
          <div className="text-2xl font-black mt-2 text-emerald-600 dark:text-emerald-400 font-mono">
            {isLoading ? "..." : (data?.activeKeys ?? 0).toLocaleString()}
          </div>
        </div>

        <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-amber-500" />
            <span>Total API Users</span>
          </div>
          <div className="text-2xl font-black mt-2 text-amber-500 font-mono">
            {isLoading ? "..." : ((data as any)?.totalApiUsers ?? 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Per-User API Usage Breakdown */}
      <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-foreground">API Usage by User / Member</h3>
            <p className="text-xs text-muted-foreground">
              Shows how many users &amp; sub-admins have generated API keys or sent requests.
            </p>
          </div>
          <span className="text-xs font-mono text-muted-foreground">
            {((data as any)?.apiUsersBreakdown || []).length} users
          </span>
        </div>

        {isLoading ? (
          <div className="flex py-8 justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : ((data as any)?.apiUsersBreakdown || []).length === 0 ? (
          <div className="text-center py-6 text-xs text-muted-foreground">
            No users have used the API yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/50 uppercase text-[10px] font-bold text-muted-foreground">
                  <th className="py-2 px-3">User Email</th>
                  <th className="py-2 px-3">Role / Plan</th>
                  <th className="py-2 px-3 text-right">Today Calls</th>
                  <th className="py-2 px-3 text-right">Total Calls</th>
                  <th className="py-2 px-3 text-right">Links Created</th>
                  <th className="py-2 px-3 text-right">Last Used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {((data as any)?.apiUsersBreakdown || []).map((u: any) => (
                  <tr key={u.userId} className="hover:bg-muted/30">
                    <td className="py-2.5 px-3 font-semibold text-foreground">{u.email}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 font-mono text-[10px] font-bold mr-1.5">
                        {u.role}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground font-mono text-[10px]">
                        {u.planSlug}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-500">
                      {u.todayRequests.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">
                      {u.totalRequests.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-indigo-400 font-bold">
                      {u.linksCreated.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right text-muted-foreground">
                      {u.lastUsedAt ? new Date(u.lastUsedAt).toLocaleString() : "Never"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Logs Table */}
      <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by email, IP, or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 rounded-xl text-xs"
            />
          </div>
          <div className="text-xs text-muted-foreground font-mono">
            Showing last {filteredLogs.length} requests
          </div>
        </div>

        {isLoading ? (
          <div className="flex py-12 justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="text-center py-12 text-xs text-muted-foreground">
            No API request logs found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-border/50 uppercase text-[10px] font-bold text-muted-foreground">
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">User / Sub-Admin</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">IP Address</th>
                  <th className="py-2.5 px-3">Endpoint</th>
                  <th className="py-2.5 px-3">Generated Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {filteredLogs.map((log: any) => (
                  <tr key={log.id} className="hover:bg-muted/40 transition-colors">
                    <td className="py-3 px-3 text-muted-foreground whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleTimeString()}
                    </td>
                    <td className="py-3 px-3 font-sans font-medium text-foreground">
                      {log.userEmail}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                          log.statusCode === 200
                            ? "bg-emerald-500/15 text-emerald-600"
                            : "bg-red-500/15 text-red-600"
                        }`}
                      >
                        {log.statusCode}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-muted-foreground">
                      {log.ipAddress}
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-indigo-500 font-bold">{log.method}</span> {log.endpoint}
                    </td>
                    <td className="py-3 px-3 font-sans max-w-xs truncate">
                      {log.shortCode !== "-" ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-purple-600 dark:text-purple-400 font-bold">
                            /{log.shortCode}
                          </span>
                          <button
                            onClick={() => copyToClipboard(log.searchAppUrl, "Google search.app link")}
                            className="text-muted-foreground hover:text-foreground"
                            title="Copy search.app URL"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* REST API Reference Card */}
      <div className="rounded-2xl border border-border/60 bg-muted/20 p-5 space-y-3">
        <h3 className="text-sm font-bold flex items-center gap-2">
          <Code className="h-4 w-4 text-indigo-500" /> Live REST API Specification
        </h3>
        <p className="text-xs text-muted-foreground">
          Any authorized tool, bot, or sub-admin script can shorten links by sending:
        </p>
        <div className="bg-slate-950 text-slate-100 p-4 rounded-xl font-mono text-xs overflow-x-auto border border-slate-800">
          <pre className="text-slate-300">
{`Endpoint: POST https://adswapx.com/api/v1/shorten
Headers:
  Content-Type: application/json
  X-API-Key: <ADSPX_API_KEY>

Body:
{
  "url": "https://your-landing-offer.com",
  "domain": "dovtv.com", // or blentrovus.com
  "mode": "search_app",  // wraps with https://search.app/fdl?link=...
  "title": "Campaign Name"
}`}
          </pre>
        </div>
      </div>
    </div>
  );
}
