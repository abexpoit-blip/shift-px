import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import type { AuthChangeEvent, User } from "@supabase/supabase-js";
import { LogOut, Ban } from "lucide-react";
import { AdspxMark } from "@/components/AdspxLogo";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { ImpersonationBanner } from "@/components/impersonation-banner";
import { BroadcastLoginPopup } from "@/components/broadcast-login-popup";
import { SecurityWarningPopup } from "@/components/security-warning-popup";
import { WinterIceOverlay } from "@/components/winter-ice-overlay";
import { ChristmasAnniversaryPopup } from "@/components/christmas-anniversary-promo";

export const Route = createFileRoute("/_authenticated")({
  head: () => ({
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&display=swap",
      },
    ],
  }),
  // Auth check is client-only — SSR has no localStorage so getSession() would
  // always be null and bounce users to /login on every hard refresh.
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isBanned, setIsBanned] = useState(false);
  const [banReason, setBanReason] = useState<string | null>(null);
  const [warningNotice, setWarningNotice] = useState<string | null>(null);
  const [banChecked, setBanChecked] = useState(false);
  const authCheckedRef = useRef(false);

  // Client-only auth gate. Wait for session restore before deciding to redirect.
  useEffect(() => {
    let mounted = true;
    const finishInitialAuthCheck = (u: User | null) => {
      if (!mounted) return;
      setUser(u);
      authCheckedRef.current = true;
      setAuthChecked(true);
      if (!u) navigate({ to: "/login" });
    };

    // A transient network failure makes supabase-js emit SIGNED_OUT / null
    // session even though the refresh token in localStorage is still valid.
    // Re-verify once before kicking the user out, so users stop getting
    // randomly logged out mid-session.
    const bounceIfReallySignedOut = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      if (data.session?.user) {
        setUser(data.session.user);
        return;
      }
      navigate({ to: "/login" });
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session) => {
      const u = session?.user ?? null;
      if (u) setUser(u);
      if (event === "SIGNED_OUT") {
        void bounceIfReallySignedOut();
        return;
      }
      if (authCheckedRef.current && !u && event !== "INITIAL_SESSION")
        void bounceIfReallySignedOut();
    });

    // Watchdog: a stalled token refresh can leave getSession() pending
    // forever, which used to freeze the app on "Loading…".
    const authWatchdog = setTimeout(() => {
      if (!authCheckedRef.current) finishInitialAuthCheck(null);
    }, 3000);

    supabase.auth
      .getSession()
      .then(({ data }) => {
        finishInitialAuthCheck(data.session?.user ?? null);
      })
      .catch(() => {
        finishInitialAuthCheck(null);
      });
    return () => {
      mounted = false;
      clearTimeout(authWatchdog);
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const uid = user.id;

    // Fail-open: never let a slow/failing profile lookup trap the user on
    // "Loading…". Worst case we render the dashboard without the ban check.
    const watchdog = setTimeout(() => {
      if (!cancelled) setBanChecked(true);
    }, 2000);

    (async () => {
      try {
        const [roleRes, profRes] = await Promise.all([
          supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", uid)
            .eq("role", "admin")
            .maybeSingle(),
          supabase.from("profiles").select("is_banned, ban_reason, warning_notice" as any).eq("id", uid).maybeSingle(),
        ]);
        if (cancelled) return;
        setIsAdmin(!!roleRes.data);
        setIsBanned(!!(profRes.data as any)?.is_banned);
        setBanReason((profRes.data as any)?.ban_reason || null);
        setWarningNotice((profRes.data as any)?.warning_notice || null);
      } catch {
        /* network hiccup — fail open */
      } finally {
        if (!cancelled) setBanChecked(true);
      }
      // Non-blocking: last-login tracking must never gate the UI.
      void supabase
        .from("profiles")
        .update({ last_login_at: new Date().toISOString() })
        .eq("id", uid);
    })();

    return () => {
      cancelled = true;
      clearTimeout(watchdog);
    };
  }, [user]);

  
  // 10-minute inactivity auto-logout for regular users (preserves VPS resources)
  useEffect(() => {
    if (!user || isAdmin) return;

    let timeoutId: any;
    const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes

    const handleInactivity = async () => {
      await supabase.auth.signOut();
      window.location.href = "/login?reason=inactivity";
    };

    const resetTimer = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(handleInactivity, INACTIVITY_TIMEOUT_MS);
    };

    const events = ["mousedown", "mousemove", "keydown", "scroll", "touchstart", "click"];
    for (const ev of events) {
      window.addEventListener(ev, resetTimer, { passive: true });
    }
    resetTimer();

    return () => {
      clearTimeout(timeoutId);
      for (const ev of events) {
        window.removeEventListener(ev, resetTimer);
      }
    };
  }, [user, isAdmin]);

  const logout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/login" });
  };

  // Don't render protected UI until we've confirmed an authenticated session
  // AND the ban check has completed. Otherwise banned users see a flash of
  // the dashboard before the suspension screen appears.
  if (!authChecked || !user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-pulse flex items-center justify-center">
            <AdspxMark className="h-14 w-14" glow={true} />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase tracking-[0.25em] bg-gradient-to-r from-cyan-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
              AdsPx
            </span>
          </div>
          <div className="h-1 w-24 rounded-full bg-muted/60 overflow-hidden">
            <div className="h-full w-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-purple-500 rounded-full animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // Banned user — block all dashboard access, show suspension notice.
  if (isBanned) {
    return (
      <div
        className="min-h-screen w-full flex items-center justify-center px-6 bg-[#FFF9F5] text-[#4A3728] relative overflow-hidden"
        style={{ fontFamily: "'Outfit', system-ui, sans-serif" }}
      >
        <div className="fixed top-[-15%] left-[-10%] w-[55%] h-[55%] bg-red-400/15 blur-[140px] rounded-full pointer-events-none" />
        <div className="fixed bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-orange-300/20 blur-[140px] rounded-full pointer-events-none" />
        <div className="relative max-w-md w-full bg-white/80 backdrop-blur-2xl border border-white/80 rounded-3xl shadow-2xl p-8 text-center">
          <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-gradient-to-br from-red-500 to-red-700 flex items-center justify-center shadow-lg shadow-red-500/30">
            <Ban className="w-8 h-8 text-white" strokeWidth={2.5} />
          </div>
          <h1 className="text-2xl font-bold text-[#2D1B0D] mb-3">Account Suspended</h1>
          <p className="text-sm text-[#7D6452] leading-relaxed mb-2">
            Your account has been <span className="font-semibold text-red-600">banned</span> by an
            administrator.
          </p>
          {banReason && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-3.5 mb-4 text-left">
              <p className="text-[11px] text-red-500 uppercase tracking-wider font-bold mb-1">
                Reason for Suspension
              </p>
              <p className="text-xs font-semibold text-red-800 leading-relaxed">{banReason}</p>
            </div>
          )}
          <p className="text-sm text-[#7D6452] leading-relaxed mb-6">
            You cannot access the dashboard, create, edit, or delete links. If you believe this is a
            mistake, please contact support.
          </p>
          <div className="bg-[#FFF4ED] border border-[#FFE4D2] rounded-2xl p-4 mb-6 text-left">
            <p className="text-xs text-[#A38D7D] uppercase tracking-wider font-bold mb-1">
              Signed in as
            </p>
            <p className="text-sm font-semibold text-[#2D1B0D] truncate">{user.email}</p>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-[#FF7E5F] to-[#FEB47B] text-white font-semibold rounded-2xl shadow-lg shadow-orange-500/30 hover:shadow-xl transition-all"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      <WinterIceOverlay />
      <ChristmasAnniversaryPopup mode="app" />
      <ImpersonationBanner />
      <Outlet />
      <BroadcastLoginPopup />
      <SecurityWarningPopup warningNotice={warningNotice} userEmail={user.email} />
    </AppShell>
  );
}
