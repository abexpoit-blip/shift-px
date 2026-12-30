import { type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar";
import { AdspxMark } from "@/components/AdspxLogo";
import { IceIcicleBar } from "@/components/winter-ice-overlay";
import { TopBar } from "@/components/TopBar";
import { SupportButton } from "@/components/SupportButton";
import { supabase } from "@/integrations/supabase/client";
import {
  LayoutDashboard,
  BarChart3,
  Trophy,
  Wallet,
  Inbox,
  Shield,
  Users,
  DollarSign,
  Megaphone,
  Settings,
  ArrowRight,
  LifeBuoy,
  Link2 as LinkIcon,
  Crown,
  Zap,
  Globe,
  Code,
} from "lucide-react";
import { GoogleGIcon } from "@/components/GoogleGIcon";
import { GoogleTranslateIcon } from "@/components/GoogleTranslateIcon";

type NavChild = { title: string; to: string; search?: Record<string, string>; icon: any; badge?: string };
type NavGroup = { label: string; items: (NavChild & { children?: NavChild[] })[] };

function BalanceWidget({ balance }: { balance: number }) {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const formatted = `$${balance.toFixed(2)}`;

  if (collapsed) {
    return (
      <a
        href="/withdraw"
        title={`Available: ${formatted}`}
        className="mx-auto my-2 flex h-9 w-9 items-center justify-center rounded-xl text-primary
          bg-gradient-to-b from-white to-slate-100
          shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_-1px_0_rgba(0,0,0,0.06),0_2px_6px_rgba(15,23,42,0.10)]
          hover:-translate-y-0.5 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_14px_rgba(99,102,241,0.25)]
          active:translate-y-0 active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.15)]
          transition-all duration-150"
      >
        <Wallet className="h-4 w-4 drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]" />
      </a>
    );
  }

  return (
    <div className="mx-2 my-2 rounded-lg border bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Wallet className="h-3.5 w-3.5" />
        <span>Available balance</span>
      </div>
      <div className="mt-1 text-lg font-bold tracking-tight tabular-nums">{formatted}</div>
      <a
        href="/withdraw"
        className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-md bg-primary text-primary-foreground text-xs font-medium py-1.5 hover:opacity-90 transition"
      >
        Withdraw (Service Off) <ArrowRight className="h-3 w-3" />
      </a>
    </div>
  );
}

function AppSidebar({
  isAdmin,
  isSubAdmin,
  balance,
}: {
  isAdmin: boolean;
  isSubAdmin: boolean;
  balance: number;
}) {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const search = useRouterState({ select: (r) => r.location.search }) as unknown as Record<
    string,
    string
  >;

  const groups: NavGroup[] = [
    {
      label: "Main",
      items: [
        { title: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
        { title: "Links", to: "/links", icon: LinkIcon },
        { title: "Google Shorts", to: "/google-shorts", icon: GoogleGIcon },
        {
          title: "Google Translate",
          to: "/google-translate",
          icon: GoogleTranslateIcon,
          badge: "Beta",
          children: [
            { title: "Method 1 (Proxy)", to: "/google-translate", icon: GoogleTranslateIcon },
            {
              title: "Method 2 (Trial)",
              to: "/google-translate",
              search: { mode: "decoy_suffix" },
              icon: LinkIcon,
            },
          ],
        },
        { title: "API & Tools", to: "/api-tools", icon: Code },
        { title: "Custom Domains", to: "/domains", icon: Globe },
        { title: "Statistics", to: "/statistics", icon: BarChart3 },
        { title: "Leaderboard", to: "/leaderboard", icon: Trophy },
      ],
    },
    {
      label: "Membership",
      items: [
        { title: "Upgrade to Premium", to: "/upgrade", icon: Crown },
        { title: "Withdraw (Service Off)", to: "/withdraw", icon: Wallet },
        
      ],
    },
    {
      label: "Communication",
      items: [
        { title: "Notices", to: "/notices", icon: Inbox },
        { title: "Support", to: "/support", icon: LifeBuoy },
      ],
    },
  ];

  if (isAdmin) {
    groups.push({
      label: "Control Center",
      items: [
        { title: "Control Panel", to: "/control-panel", icon: Shield },
        { title: "Sub-Admin Portal", to: "/sub-admin", icon: Users },
      ],
    });
  } else if (isSubAdmin) {
    groups.push({
      label: "Sub-Admin",
      items: [{ title: "Sub-Admin Portal", to: "/sub-admin", icon: Shield }],
    });
  }

  const isActive = (item: NavChild) => {
    if (pathname !== item.to) return false;
    if (!item.search) {
      return item.to === "/google-translate" ? !search?.mode : true;
    }
    return Object.entries(item.search).every(([k, v]) => search?.[k] === v);
  };

  const anyChildActive = (children?: NavChild[]) => !!children?.some((c) => isActive(c));

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="relative border-b border-sky-100 dark:border-slate-800">
        <Link
          to="/dashboard"
          className={
            collapsed
              ? "flex items-center justify-center px-2 py-2"
              : "flex items-center gap-2 px-2 py-2"
          }
          aria-label="AdsPx home"
        >
          <AdspxMark className={collapsed ? "h-7 w-7" : "h-8 w-8 shrink-0"} glow />
          {!collapsed && (
            <span className="font-display text-lg font-bold tracking-tight bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 bg-clip-text text-transparent">
              AdsPx
            </span>
          )}
        </Link>
        <IceIcicleBar />
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            {!collapsed && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const active = isActive(item) || anyChildActive(item.children);
                  const Icon = item.icon;
                  return (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton
                        asChild
                        isActive={active && !item.children}
                        tooltip={item.title}
                        className="group/btn relative h-10 md:h-9 rounded-xl transition-all duration-150
                          md:hover:-translate-y-0.5 md:hover:shadow-[0_4px_10px_-2px_rgba(99,102,241,0.25)]
                          active:translate-y-0 active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.12)]
                          data-[active=true]:bg-gradient-to-b data-[active=true]:from-indigo-500 data-[active=true]:to-purple-600
                          data-[active=true]:text-white
                          data-[active=true]:shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_14px_-4px_rgba(99,102,241,0.55)]
                          data-[active=true]:before:absolute data-[active=true]:before:left-0 data-[active=true]:before:top-1.5 data-[active=true]:before:bottom-1.5 data-[active=true]:before:w-1 data-[active=true]:before:rounded-r-full data-[active=true]:before:bg-white/80"
                      >
                        <Link
                          to={item.to as any}
                          search={item.search as any}
                          className="flex items-center gap-2"
                        >
                          <span
                            className="grid h-6 w-6 shrink-0 place-items-center rounded-lg
                              bg-gradient-to-b from-white to-slate-100
                              shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_-1px_0_rgba(0,0,0,0.06),0_1px_2px_rgba(15,23,42,0.10)]
                              group-hover/btn:from-indigo-50 group-hover/btn:to-purple-50
                              group-data-[active=true]/btn:from-white/25 group-data-[active=true]/btn:to-white/10
                              group-data-[active=true]/btn:shadow-[inset_0_1px_0_rgba(255,255,255,0.4),inset_0_-1px_0_rgba(0,0,0,0.15)]
                              transition-all"
                          >
                            <Icon className="h-3.5 w-3.5 text-indigo-600 group-data-[active=true]/btn:text-white drop-shadow-[0_1px_0_rgba(255,255,255,0.7)]" />
                          </span>
                          {!collapsed && (
                            <span className="flex flex-1 items-center justify-between gap-1.5 min-w-0">
                              <span className="font-medium truncate">{item.title}</span>
                              {item.badge && (
                                <span className="shrink-0 rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow-sm group-data-[active=true]/btn:bg-white/25 group-data-[active=true]/btn:from-white/25 group-data-[active=true]/btn:to-white/15">
                                  {item.badge}
                                </span>
                              )}
                            </span>
                          )}
                        </Link>
                      </SidebarMenuButton>

                      {item.children && !collapsed && (
                        <SidebarMenuSub>
                          {item.children.map((child) => {
                            const ChildIcon = child.icon;
                            return (
                              <SidebarMenuSubItem key={child.title}>
                                <SidebarMenuSubButton asChild isActive={isActive(child)}>
                                  <Link
                                    to={child.to as any}
                                    search={child.search as any}
                                    className="flex items-center gap-2"
                                  >
                                    <ChildIcon className="h-3.5 w-3.5" />
                                    <span>{child.title}</span>
                                  </Link>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            );
                          })}
                        </SidebarMenuSub>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data } = useQuery({
    queryKey: ["app-shell-session"],
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data: sess } = await supabase.auth.getSession();
      const user = sess.session?.user;
      if (!user) {
        return { isAdmin: false, email: "", fullName: "", balance: 0, hasUser: false };
      }
      const [rolesRes, profileRes] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase
          .from("profiles")
          .select("full_name, balance_available, plan_slug, premium_until, can_withdraw")
          .eq("id", user.id)
          .maybeSingle(),
      ]);
      const isPremiumActive =
        (profileRes.data as any)?.premium_until
          ? new Date((profileRes.data as any).premium_until) > new Date()
          : false;
      const roleList = (rolesRes.data || []).map((r: any) => r.role);
      const isSuper = roleList.includes("admin") || roleList.includes("super_admin") || user.email === "admin@adspx.com";
      const isSub = roleList.includes("sub_admin");
      return {
        hasUser: true,
        isAdmin: isSuper,
        isSubAdmin: isSub,
        role: isSuper ? "admin" : isSub ? "sub_admin" : "user",
        email: user.email ?? "",
        fullName: (profileRes.data as any)?.full_name ?? "",
        balance: Number((profileRes.data as any)?.balance_available ?? 0),
        planSlug: (profileRes.data as any)?.plan_slug ?? "free",
        isPremium: isPremiumActive,
        canWithdraw: (profileRes.data as any)?.can_withdraw ?? false,
      };
    },
  });

  const { isAdmin = false, isSubAdmin = false, email = "", fullName = "", balance = 0 } = data ?? {};

  return (
    <SidebarProvider defaultOpen>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar isAdmin={isAdmin} isSubAdmin={isSubAdmin} balance={balance} />
        <div className="flex-1 flex flex-col min-w-0">
          <TopBar email={email} fullName={fullName} isAdmin={isAdmin} />
          <main className="flex-1 min-w-0">{children}</main>
        </div>
        <SupportButton />
      </div>
    </SidebarProvider>
  );
}

export default AppShell;
