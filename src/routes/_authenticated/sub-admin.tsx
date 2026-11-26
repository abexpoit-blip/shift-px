import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, useMemo } from "react";
import { toast } from "sonner";
import {
  Users,
  KeyRound,
  Tag,
  Link2,
  Sparkles,
  Search,
  Plus,
  Shield,
  Clock,
  CheckCircle2,
  Copy,
  ExternalLink,
  ChevronDown,
  Power,
  PowerOff,
  Trash2,
  ArrowUpRight,
  Code,
  Zap,
  Globe,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  checkSubAdminAccess,
  subAdminGetDashboard,
  subAdminListUsers,
  subAdminUpgradeUser,
  subAdminListCoupons,
  subAdminCreateCoupon,
  subAdminToggleCoupon,
  subAdminDeleteCoupon,
  subAdminGetApiKey,
  subAdminGenerateApiKey,
  subAdminGetApiLogs,
} from "@/lib/subadmin.functions";
import { getGoogleTokenPoolStatsFn } from "@/lib/google-link.functions";

export const Route = createFileRoute("/_authenticated/sub-admin")({
  head: () => ({ meta: [{ title: "Sub-Admin Portal — AdsPx" }] }),
  component: SubAdminDashboardPage,
});

export function SubAdminDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const checkAccessFn = useServerFn(checkSubAdminAccess);
  const getStatsFn = useServerFn(subAdminGetDashboard);
  const listUsersFn = useServerFn(subAdminListUsers);
  const upgradeUserFn = useServerFn(subAdminUpgradeUser);
  const listCouponsFn = useServerFn(subAdminListCoupons);
  const createCouponFn = useServerFn(subAdminCreateCoupon);
  const toggleCouponFn = useServerFn(subAdminToggleCoupon);
  const deleteCouponFn = useServerFn(subAdminDeleteCoupon);
  const getApiKeyFn = useServerFn(subAdminGetApiKey);
  const generateApiKeyFn = useServerFn(subAdminGenerateApiKey);
  const getApiLogsFn = useServerFn(subAdminGetApiLogs);
  const getPoolStatsFn = useServerFn(getGoogleTokenPoolStatsFn);

  const [activeTab, setActiveTab] = useState("users");
  const [userSearch, setUserSearch] = useState("");

  // Upgrade Modal State
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [selectedPlan, setSelectedPlan] = useState<string>("premium_1m");

  // Create Coupon Modal State
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [newCouponCode, setNewCouponCode] = useState("");
  const [newCouponDiscount, setNewCouponDiscount] = useState("50");
  const [newCouponMaxUses, setNewCouponMaxUses] = useState("");
  const [newCouponDesc, setNewCouponDesc] = useState("");

  // Quick API Link Tester State
  const [testUrl, setTestUrl] = useState("");
  const [testDomain, setTestDomain] = useState("dovtv.com");
  const [testMode, setTestMode] = useState("search_app");
  const [testResult, setTestResult] = useState<any>(null);
  const [testLoading, setTestLoading] = useState(false);

  // 1. Verify access
  const { data: access, isLoading: accessLoading } = useQuery({
    queryKey: ["subAdminAccess"],
    queryFn: async () => {
      const res = await checkAccessFn();
      if (!res.hasAccess) {
        toast.error("Access denied: You do not have Sub-Admin permissions.");
        navigate({ to: "/dashboard" });
      }
      return res;
    },
  });

  // 2. Dashboard Stats
  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQuery({
    queryKey: ["subAdminStats"],
    queryFn: () => getStatsFn(),
    enabled: Boolean(access?.hasAccess),
  });

  // 3. User List
  const { data: users, isLoading: usersLoading, refetch: refetchUsers } = useQuery({
    queryKey: ["subAdminUsers"],
    queryFn: () => listUsersFn(),
    enabled: Boolean(access?.hasAccess),
  });

  // 4. Coupons List
  const { data: coupons, isLoading: couponsLoading, refetch: refetchCoupons } = useQuery({
    queryKey: ["subAdminCoupons"],
    queryFn: () => listCouponsFn(),
    enabled: Boolean(access?.hasAccess),
  });

  // 5. API Key & Logs
  const { data: apiKeyData, refetch: refetchApiKey } = useQuery({
    queryKey: ["subAdminApiKey"],
    queryFn: () => getApiKeyFn(),
    enabled: Boolean(access?.hasAccess),
  });

  const { data: apiLogs, refetch: refetchLogs } = useQuery({
    queryKey: ["subAdminApiLogs"],
    queryFn: () => getApiLogsFn(),
    enabled: Boolean(access?.hasAccess),
  });

  const { data: poolStats, refetch: refetchPoolStats } = useQuery({
    queryKey: ["subAdminGoogleTokenPoolStats"],
    queryFn: () => getPoolStatsFn(),
    enabled: Boolean(access?.hasAccess),
    staleTime: 10_000,
  });

  // Mutations
  const upgradeMutation = useMutation({
    mutationFn: (vars: { targetUserId: string; planSlug: any }) =>
      upgradeUserFn({ data: vars }),
    onSuccess: () => {
      toast.success("User plan updated successfully!");
      setUpgradeModalOpen(false);
      refetchUsers();
      refetchStats();
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to update user plan");
    },
  });

  const createCouponMutation = useMutation({
    mutationFn: (vars: any) => createCouponFn({ data: vars }),
    onSuccess: (res) => {
      toast.success(`Coupon ${res.code} created successfully!`);
      setCouponModalOpen(false);
      setNewCouponCode("");
      setNewCouponDesc("");
      refetchCoupons();
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to create coupon");
    },
  });

  const toggleCouponMutation = useMutation({
    mutationFn: (vars: { couponId: string; isActive: boolean }) =>
      toggleCouponFn({ data: vars }),
    onSuccess: () => {
      toast.success("Coupon status updated");
      refetchCoupons();
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteCouponMutation = useMutation({
    mutationFn: (vars: { couponId: string }) => deleteCouponFn({ data: vars }),
    onSuccess: () => {
      toast.success("Coupon deleted");
      refetchCoupons();
    },
    onError: (err: any) => toast.error(err.message),
  });

  const generateApiKeyMutation = useMutation({
    mutationFn: () => generateApiKeyFn({ data: { keyName: "Sub-Admin Key" } }),
    onSuccess: () => {
      toast.success("New API Key generated successfully!");
      refetchApiKey();
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Filtered Users
  const filteredUsers = useMemo(() => {
    if (!users) return [];
    if (!userSearch.trim()) return users;
    const q = userSearch.toLowerCase();
    return users.filter(
      (u: any) =>
        u.email?.toLowerCase().includes(q) ||
        u.fullName?.toLowerCase().includes(q) ||
        u.planSlug?.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard!`);
  };

  const handleTestShorten = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testUrl.trim()) {
      toast.error("Please enter a destination URL");
      return;
    }
    const key = apiKeyData?.apiKey?.api_key;
    if (!key) {
      toast.error("Please generate an API key first");
      return;
    }

    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/v1/shorten", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": key,
        },
        body: JSON.stringify({
          url: testUrl.trim(),
          domain: testDomain,
          mode: testMode,
          title: "Dashboard Quick Test",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to generate link");
      }
      setTestResult(data.data);
      toast.success("Shortlink generated successfully!");
      refetchLogs();
      refetchStats();
    } catch (err: any) {
      toast.error(err.message || "Failed to test API");
    } finally {
      setTestLoading(false);
    }
  };

  if (accessLoading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-mesh p-4 sm:p-6 lg:p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-white/40 shadow-xl bg-gradient-to-r from-indigo-900/10 via-purple-900/10 to-pink-900/10 backdrop-blur-xl">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 flex items-center justify-center text-white shadow-lg shadow-purple-500/25">
              <Shield className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
                  Sub-Admin Portal
                </h1>
                <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                  {access?.isSuperAdmin ? "Super Admin Mode" : "Reseller Mode"}
                </span>
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                Manage your assigned users, create promotional coupons, and connect external tools via Google Shortlink API.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              refetchStats();
              refetchUsers();
              refetchCoupons();
              refetchLogs();
              refetchPoolStats();
              toast.success("Dashboard data refreshed");
            }}
            className="rounded-xl border-white/50 backdrop-blur"
          >
            <RefreshCw className="h-4 w-4 mr-2" /> Refresh
          </Button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mt-6">
          <div className="glass-panel rounded-2xl p-4 border border-white/40 bg-white/50 dark:bg-black/20">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Users className="h-4 w-4 text-indigo-500" />
              <span>Assigned Users</span>
            </div>
            <div className="text-2xl font-black mt-2 text-foreground">
              {statsLoading ? "..." : (stats?.totalUsers ?? 0)}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4 border border-white/40 bg-white/50 dark:bg-black/20">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              <span>Active Accounts</span>
            </div>
            <div className="text-2xl font-black mt-2 text-emerald-600 dark:text-emerald-400">
              {statsLoading ? "..." : (stats?.activeUsers ?? 0)}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4 border border-white/40 bg-white/50 dark:bg-black/20">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <span>Premium Users</span>
            </div>
            <div className="text-2xl font-black mt-2 text-amber-600 dark:text-amber-400">
              {statsLoading ? "..." : (stats?.premiumUsers ?? 0)}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4 border border-white/40 bg-white/50 dark:bg-black/20">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Link2 className="h-4 w-4 text-purple-500" />
              <span>User Links</span>
            </div>
            <div className="text-2xl font-black mt-2 text-purple-600 dark:text-purple-400">
              {statsLoading ? "..." : (stats?.totalLinks ?? 0)}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4 border border-white/40 bg-white/50 dark:bg-black/20 col-span-2 sm:col-span-1">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Zap className="h-4 w-4 text-pink-500" />
              <span>Total Clicks</span>
            </div>
            <div className="text-2xl font-black mt-2 text-pink-600 dark:text-pink-400">
              {statsLoading ? "..." : (stats?.totalClicks ?? 0).toLocaleString()}
            </div>
          </div>
        </div>

        {/* Google Engine & Token Stock Transparency Card */}
        <div className="mt-6 rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/40 via-purple-950/30 to-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-md">
                <Globe className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-2">
                  <span>Google Shorts Engine & Token Stock Status</span>
                  <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold ${
                    (poolStats?.available ?? 0) > 0
                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                      : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                  }`}>
                    {(poolStats?.available ?? 0) > 0 ? "Tokens In Stock" : "Tokens Empty (search.app still active)"}
                  </span>
                </h3>
                <p className="text-xs text-muted-foreground">
                  Real-time stock breakdown for share.google tokens vs token-free search.app engine.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-indigo-300 bg-indigo-500/15 px-3 py-1 rounded-full border border-indigo-500/30">
                Total Pool: {poolStats?.available ?? 0} Available
              </span>
            </div>
          </div>

          {/* Engine Differences */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-emerald-400">
                <Zap className="h-3.5 w-3.5" />
                <span>search.app Direct Link (Token-Free Engine)</span>
              </div>
              <p className="text-muted-foreground text-[11px] leading-relaxed">
                Uses <strong className="text-emerald-400">0 tokens</strong> from pool. Does NOT require any token stock! Users can create unlimited links (subject to their account daily plan limit).
              </p>
            </div>

            <div className="p-3 rounded-xl border border-blue-500/30 bg-blue-950/20 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-blue-400">
                <Sparkles className="h-3.5 w-3.5" />
                <span>share.google Official Link (Token Pool Engine)</span>
              </div>
              <p className="text-muted-foreground text-[11px] leading-relaxed">
                Consumes <strong className="text-blue-400">1 pre-minted token</strong> per link from domain stock below. Strictly enforces quota (Free: 1 lifetime, Premium: 10/50/100/day).
              </p>
            </div>
          </div>

          {/* Domain Breakdown */}
          <div>
            <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-2">
              Domain Token Stock Breakdown (share.google):
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {Object.entries(poolStats?.byDomain || { "dovtv.com": 0, "blentrovus.com": 0 }).map(([dom, count]: any) => (
                <div
                  key={dom}
                  className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${
                    count > 0
                      ? "bg-emerald-950/20 border-emerald-500/30 text-emerald-300"
                      : "bg-rose-950/15 border-rose-500/25 text-rose-300"
                  }`}
                >
                  <span className="font-mono font-medium truncate">{dom}</span>
                  <span className="font-bold font-mono px-2 py-0.5 rounded-full bg-background/50 border border-current text-[11px]">
                    {count} {count === 1 ? "token" : "tokens"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="p-1.5 rounded-2xl border border-white/20 bg-black/40 backdrop-blur-xl grid grid-cols-3 max-w-md h-auto gap-1 shadow-lg">
          <TabsTrigger
            value="users"
            className="rounded-xl py-2.5 px-3 font-bold text-slate-700 dark:text-slate-300 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-purple-600 data-[state=active]:!text-white data-[state=active]:shadow-lg transition-all flex items-center justify-center gap-2 text-xs"
          >
            <Users className="h-4 w-4 shrink-0" />
            <span>Users</span>
          </TabsTrigger>
          <TabsTrigger
            value="coupons"
            className="rounded-xl py-2.5 px-3 font-bold text-slate-700 dark:text-slate-300 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-purple-600 data-[state=active]:!text-white data-[state=active]:shadow-lg transition-all flex items-center justify-center gap-2 text-xs"
          >
            <Tag className="h-4 w-4 shrink-0" />
            <span>Coupons</span>
          </TabsTrigger>
          <TabsTrigger
            value="api"
            className="rounded-xl py-2.5 px-3 font-bold text-slate-700 dark:text-slate-300 data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-purple-600 data-[state=active]:!text-white data-[state=active]:shadow-lg transition-all flex items-center justify-center gap-2 text-xs"
          >
            <Code className="h-4 w-4 shrink-0" />
            <span>API & Tools</span>
          </TabsTrigger>
        </TabsList>

        {/* ─── TAB 1: USERS ─────────────────────────────────────────────────── */}
        <TabsContent value="users" className="space-y-4">
          <div className="glass-panel rounded-3xl p-6 border border-white/40 shadow-lg bg-white/50 dark:bg-black/20 backdrop-blur-xl">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-xl font-bold">Assigned Users</h2>
                <p className="text-xs text-muted-foreground">
                  View and upgrade subscriptions for users registered under your sub-admin account.
                </p>
              </div>
              <div className="w-full sm:w-72 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search user email or plan..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="pl-9 h-10 rounded-xl bg-white/60 dark:bg-black/40 border-white/40"
                />
              </div>
            </div>

            {usersLoading ? (
              <div className="flex py-12 justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">
                No users found under your sub-admin profile.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border/50 text-xs font-semibold text-muted-foreground uppercase">
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Current Plan</th>
                      <th className="py-3 px-4">Plan Expires</th>
                      <th className="py-3 px-4">Links / Clicks</th>
                      <th className="py-3 px-4">Joined</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {filteredUsers.map((u: any) => {
                      const isPrem = u.planSlug && u.planSlug !== "free";
                      return (
                        <tr key={u.id} className="hover:bg-white/40 dark:hover:bg-white/5 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-foreground">{u.email}</div>
                            {u.fullName && (
                              <div className="text-xs text-muted-foreground">{u.fullName}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                isPrem
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                  : "bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/20"
                              }`}
                            >
                              {u.planSlug.toUpperCase()}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-muted-foreground">
                            {u.planExpiresAt
                              ? new Date(u.planExpiresAt).toLocaleDateString()
                              : "Lifetime / None"}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono">
                            <span className="font-semibold text-foreground">{u.totalLinks}</span> links /{" "}
                            <span className="font-semibold text-pink-600">{u.totalClicks}</span> clicks
                          </td>
                          <td className="py-3.5 px-4 text-xs text-muted-foreground">
                            {new Date(u.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedUser(u);
                                setSelectedPlan(u.planSlug || "premium_1m");
                                setUpgradeModalOpen(true);
                              }}
                              className="rounded-xl h-8 px-3 text-xs font-semibold bg-gradient-to-r from-indigo-500/10 to-purple-500/10 hover:from-indigo-500/20 hover:to-purple-500/20 border-indigo-500/30 text-indigo-700 dark:text-indigo-300"
                            >
                              <ArrowUpRight className="h-3.5 w-3.5 mr-1" /> Upgrade
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </TabsContent>

        {/* ─── TAB 2: COUPONS ───────────────────────────────────────────────── */}
        <TabsContent value="coupons" className="space-y-4">
          <div className="glass-panel rounded-3xl p-6 border border-white/40 shadow-lg bg-white/50 dark:bg-black/20 backdrop-blur-xl">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-xl font-bold">Promotional Coupons</h2>
                <p className="text-xs text-muted-foreground">
                  Create custom discount coupons for your marketing campaigns and users.
                </p>
              </div>
              <Button
                onClick={() => setCouponModalOpen(true)}
                className="rounded-xl h-10 px-4 font-semibold bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-500/20"
              >
                <Plus className="h-4 w-4 mr-1.5" /> Create Coupon
              </Button>
            </div>

            {couponsLoading ? (
              <div className="flex py-12 justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (coupons || []).length === 0 ? (
              <div className="text-center py-12 text-muted-foreground text-sm">
                You have not created any promo coupons yet. Click "Create Coupon" to start.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border/50 text-xs font-semibold text-muted-foreground uppercase">
                      <th className="py-3 px-4">Coupon Code</th>
                      <th className="py-3 px-4">Discount</th>
                      <th className="py-3 px-4">Usage</th>
                      <th className="py-3 px-4">Expires</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {(coupons || []).map((c: any) => (
                      <tr key={c.id} className="hover:bg-white/40 dark:hover:bg-white/5 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-foreground text-base tracking-wider bg-primary/10 px-2 py-0.5 rounded-lg border border-primary/20">
                              {c.code}
                            </span>
                            <button
                              onClick={() => copyToClipboard(c.code, "Coupon code")}
                              className="text-muted-foreground hover:text-foreground"
                              title="Copy code"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {c.description && (
                            <div className="text-xs text-muted-foreground mt-0.5">{c.description}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                          {c.discountPercent}% OFF
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono">
                          {c.timesUsed} used {c.maxUses ? `/ ${c.maxUses} max` : "(unlimited)"}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-muted-foreground">
                          {c.expiresAt ? new Date(c.expiresAt).toLocaleDateString() : "Never"}
                        </td>
                        <td className="py-3.5 px-4">
                          <button
                            onClick={() =>
                              toggleCouponMutation.mutate({ couponId: c.id, isActive: !c.isActive })
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition ${
                              c.isActive
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                                : "bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30"
                            }`}
                          >
                            {c.isActive ? <Power className="h-3 w-3" /> : <PowerOff className="h-3 w-3" />}
                            {c.isActive ? "Active" : "Disabled"}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (confirm(`Are you sure you want to delete coupon ${c.code}?`)) {
                                deleteCouponMutation.mutate({ couponId: c.id });
                              }
                            }}
                            className="text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/20 h-8 w-8 p-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </TabsContent>

        {/* ─── TAB 3: API & TOOLS ───────────────────────────────────────────── */}
        <TabsContent value="api" className="space-y-6">
          {/* API Key Box */}
          <div className="glass-panel rounded-3xl p-6 border border-white/40 shadow-lg bg-white/50 dark:bg-black/20 backdrop-blur-xl">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-indigo-500" />
                  Google Shortlink REST API Access
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Generate cloaked shortlinks with Google <code className="font-bold text-foreground">search.app</code> wrappers for tools, bots, and reels scripts.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (confirm("Generating a new API key will invalidate any existing key. Continue?")) {
                    generateApiKeyMutation.mutate();
                  }
                }}
                disabled={generateApiKeyMutation.isPending}
                className="rounded-xl border-indigo-500/30 text-indigo-700 dark:text-indigo-300"
              >
                <RefreshCw className="h-4 w-4 mr-1.5" />
                {apiKeyData?.apiKey ? "Regenerate Key" : "Generate API Key"}
              </Button>
            </div>

            {apiKeyData?.apiKey ? (
              <div className="bg-slate-950 text-slate-100 rounded-2xl p-4 font-mono text-xs flex items-center justify-between gap-4 overflow-x-auto border border-slate-800">
                <div className="truncate">
                  <span className="text-slate-500">X-API-Key: </span>
                  <span className="text-emerald-400 font-bold select-all">{apiKeyData.apiKey.api_key}</span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => copyToClipboard(apiKeyData.apiKey.api_key, "API Key")}
                  className="shrink-0 h-8 px-2.5 text-xs text-slate-300 hover:text-white hover:bg-slate-800"
                >
                  <Copy className="h-3.5 w-3.5 mr-1" /> Copy
                </Button>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No active API key. Click "Generate API Key" above to generate your secret token.
              </div>
            )}
          </div>

          {/* Quick Tester Widget */}
          <div className="glass-panel rounded-3xl p-6 border border-white/40 shadow-lg bg-white/50 dark:bg-black/20 backdrop-blur-xl">
            <h3 className="text-lg font-bold mb-1">1-Click Shortlink Generator (API Simulation)</h3>
            <p className="text-xs text-muted-foreground mb-4">
              Test generating a live search.app shortlink right here.
            </p>

            <form onSubmit={handleTestShorten} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <Label htmlFor="dest-url" className="text-xs">Destination URL (Target Offer)</Label>
                  <Input
                    id="dest-url"
                    placeholder="https://my-offer.com/landing"
                    value={testUrl}
                    onChange={(e) => setTestUrl(e.target.value)}
                    required
                    className="mt-1 h-10 rounded-xl"
                  />
                </div>
                <div>
                  <Label htmlFor="test-domain" className="text-xs">Shortlink Domain</Label>
                  <select
                    id="test-domain"
                    value={testDomain}
                    onChange={(e) => setTestDomain(e.target.value)}
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-input bg-background text-sm"
                  >
                    <option value="dovtv.com">dovtv.com (Primary)</option>
                    <option value="blentrovus.com">blentrovus.com</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="test-mode" className="text-xs">Google Wrapper Mode</Label>
                  <select
                    id="test-mode"
                    value={testMode}
                    onChange={(e) => setTestMode(e.target.value)}
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-input bg-background text-sm"
                  >
                    <option value="search_app">search.app (Recommended)</option>
                    <option value="google_share">share.google</option>
                  </select>
                </div>
              </div>

              <Button
                type="submit"
                disabled={testLoading}
                className="rounded-xl h-10 px-6 font-semibold bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 text-white"
              >
                {testLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Sparkles className="h-4 w-4 mr-2" />
                )}
                Generate Shortlink
              </Button>
            </form>

            {testResult && (
              <div className="mt-6 p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800 space-y-3">
                <div className="font-bold text-sm text-indigo-950 dark:text-indigo-200 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Shortlink Created Successfully!
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-indigo-900 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-muted-foreground block text-[10px] uppercase">Google search.app Link (Reels Safe):</span>
                      <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 select-all">{testResult.search_app_url}</span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => copyToClipboard(testResult.search_app_url, "Google search.app Link")}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-indigo-900 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-muted-foreground block text-[10px] uppercase">Cloaked AdsPx Direct Shortlink:</span>
                      <span className="font-mono font-semibold text-purple-600 dark:text-purple-400 select-all">{testResult.short_url}</span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => copyToClipboard(testResult.short_url, "Cloaked shortlink")}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Code Integration Example */}
          <div className="glass-panel rounded-3xl p-6 border border-white/40 shadow-lg bg-white/50 dark:bg-black/20 backdrop-blur-xl space-y-3">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Code className="h-4 w-4 text-indigo-500" /> External Bot & Tool Integration Snippet
            </h3>
            <p className="text-xs text-muted-foreground">
              Send a simple HTTP POST request to shorten any link programmatically.
            </p>
            <div className="bg-slate-950 text-slate-100 rounded-2xl p-4 font-mono text-xs overflow-x-auto border border-slate-800">
              <pre className="text-slate-300">
{`curl -X POST https://adswapx.com/api/v1/shorten \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${apiKeyData?.apiKey?.api_key || "YOUR_API_KEY"}" \\
  -d '{
    "url": "https://your-landing-offer.com",
    "domain": "dovtv.com",
    "mode": "search_app"
  }'`}
              </pre>
            </div>
          </div>

          {/* Recent API Logs */}
          <div className="glass-panel rounded-3xl p-6 border border-white/40 shadow-lg bg-white/50 dark:bg-black/20 backdrop-blur-xl">
            <h3 className="text-base font-bold mb-3 flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" /> Recent API Activity Logs
            </h3>
            {(!apiLogs || apiLogs.length === 0) ? (
              <div className="text-center py-6 text-xs text-muted-foreground">
                No API calls recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border/50 text-[10px] text-muted-foreground uppercase">
                      <th className="py-2 px-3">Time</th>
                      <th className="py-2 px-3">Method & Endpoint</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">IP Address</th>
                      <th className="py-2 px-3">Generated Link</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {apiLogs.slice(0, 15).map((log: any) => (
                      <tr key={log.id} className="hover:bg-white/40 dark:hover:bg-white/5">
                        <td className="py-2 px-3 text-muted-foreground">
                          {new Date(log.created_at).toLocaleTimeString()}
                        </td>
                        <td className="py-2 px-3">
                          <span className="font-bold text-indigo-500">{log.method}</span> {log.endpoint}
                        </td>
                        <td className="py-2 px-3">
                          <span className={`px-2 py-0.5 rounded font-bold ${log.status_code === 200 ? "bg-emerald-500/15 text-emerald-600" : "bg-red-500/15 text-red-600"}`}>
                            {log.status_code}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-muted-foreground">{log.ip_address}</td>
                        <td className="py-2 px-3 truncate max-w-xs text-foreground font-sans">
                          {log.response_payload?.data?.short_url || log.response_payload?.data?.short_code || "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* ─── MODAL: UPGRADE USER ────────────────────────────────────────────── */}
      <Dialog open={upgradeModalOpen} onOpenChange={setUpgradeModalOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <ArrowUpRight className="h-5 w-5 text-indigo-500" />
              Upgrade User Subscription
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="bg-muted/40 p-3 rounded-2xl text-xs space-y-1">
              <div><span className="text-muted-foreground font-semibold">User:</span> {selectedUser?.email}</div>
              <div><span className="text-muted-foreground font-semibold">Current Plan:</span> {selectedUser?.planSlug?.toUpperCase()}</div>
            </div>

            <div>
              <Label htmlFor="plan-select" className="text-xs">Select Subscription Plan</Label>
              <select
                id="plan-select"
                value={selectedPlan}
                onChange={(e) => setSelectedPlan(e.target.value)}
                className="mt-1.5 w-full h-11 px-3 rounded-xl border border-input bg-background text-sm font-semibold"
              >
                <option value="premium_1m">Premium — 1 Month</option>
                <option value="premium_6m">Premium — 6 Months</option>
                <option value="premium_12m">Premium — 12 Months</option>
                <option value="unlimited">Unlimited — 1 Year</option>
                <option value="free">Free Tier (Reset)</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setUpgradeModalOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button
                onClick={() => {
                  if (!selectedUser) return;
                  upgradeMutation.mutate({
                    targetUserId: selectedUser.id,
                    planSlug: selectedPlan as any,
                  });
                }}
                disabled={upgradeMutation.isPending}
                className="rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold"
              >
                {upgradeMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                Confirm Upgrade
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── MODAL: CREATE COUPON ──────────────────────────────────────────── */}
      <Dialog open={couponModalOpen} onOpenChange={setCouponModalOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <Tag className="h-5 w-5 text-indigo-500" />
              Create Promotional Coupon
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label htmlFor="coupon-code" className="text-xs">Coupon Code</Label>
              <Input
                id="coupon-code"
                placeholder="e.g. VIP50, SUMMER20"
                value={newCouponCode}
                onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                className="mt-1 h-10 rounded-xl font-mono uppercase"
              />
            </div>

            <div>
              <Label htmlFor="coupon-discount" className="text-xs">Discount Percentage (%)</Label>
              <Input
                id="coupon-discount"
                type="number"
                min="1"
                max="99"
                placeholder="50"
                value={newCouponDiscount}
                onChange={(e) => setNewCouponDiscount(e.target.value)}
                className="mt-1 h-10 rounded-xl font-bold"
              />
            </div>

            <div>
              <Label htmlFor="coupon-max" className="text-xs">Max Redemptions (Optional, blank for unlimited)</Label>
              <Input
                id="coupon-max"
                type="number"
                placeholder="100"
                value={newCouponMaxUses}
                onChange={(e) => setNewCouponMaxUses(e.target.value)}
                className="mt-1 h-10 rounded-xl"
              />
            </div>

            <div>
              <Label htmlFor="coupon-desc" className="text-xs">Description (Optional)</Label>
              <Input
                id="coupon-desc"
                placeholder="Special partner discount"
                value={newCouponDesc}
                onChange={(e) => setNewCouponDesc(e.target.value)}
                className="mt-1 h-10 rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setCouponModalOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button
                onClick={() => {
                  if (!newCouponCode.trim()) {
                    toast.error("Please enter a coupon code");
                    return;
                  }
                  const disc = parseInt(newCouponDiscount, 10);
                  if (isNaN(disc) || disc < 1 || disc > 99) {
                    toast.error("Discount must be between 1% and 99%");
                    return;
                  }
                  createCouponMutation.mutate({
                    code: newCouponCode.trim(),
                    discountPercent: disc,
                    maxUses: newCouponMaxUses ? parseInt(newCouponMaxUses, 10) : null,
                    description: newCouponDesc.trim() || undefined,
                  });
                }}
                disabled={createCouponMutation.isPending}
                className="rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold"
              >
                {createCouponMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                Create Coupon
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
