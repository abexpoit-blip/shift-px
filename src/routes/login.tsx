import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";

import { toast } from "sonner";
import { Loader2, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { checkInactiveAccountStatus } from "@/lib/inactive-accounts.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AdspxMark } from "@/components/AdspxLogo";
import { WinterIceOverlay } from "@/components/winter-ice-overlay";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Sign in — Adspx" }] }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const checkInactive = useServerFn(checkInactiveAccountStatus);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [inactiveNotice, setInactiveNotice] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setInactiveNotice(null);
    const normalizedEmail = email.trim().toLowerCase();

    try {
      const result = await Promise.race([
        supabase.auth.signInWithPassword({ email: normalizedEmail, password }),
        new Promise<never>((_, reject) => {
          window.setTimeout(
            () => reject(new Error("The login server took too long to respond. Please try again.")),
            20_000,
          );
        }),
      ]);
      if (result.error || !result.data.session) {
        // Check if account was deleted due to 14 days of inactivity
        try {
          const inactiveCheck = await checkInactive({ data: { email: normalizedEmail } });
          if (inactiveCheck?.isDeleted) {
            const msg =
              inactiveCheck.message ||
              "Your account has been deleted due to 14 days of inactivity (no login or traffic sent).";
            setInactiveNotice(msg);
            toast.error(msg, { duration: 8000 });
            return;
          }
        } catch {
          // fail-open to normal error message
        }

        toast.error(result.error?.message ?? "Login failed");
        return;
      }

      // Session is in localStorage. Try SPA nav; hard-redirect as a guaranteed fallback.
      const fallback = window.setTimeout(() => {
        window.location.replace("/dashboard");
      }, 1200);
      try {
        await navigate({ to: "/dashboard", replace: true });
        window.clearTimeout(fallback);
      } catch {
        window.clearTimeout(fallback);
        window.location.replace("/dashboard");
      }
    } catch {
      toast.error("Could not reach the login server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen grid place-items-center bg-background px-6">
      <WinterIceOverlay />
      <div className="relative z-10 w-full max-w-md">
        <Link to="/" className="flex items-center justify-center gap-3 mb-8 group">
          <AdspxMark className="h-12 w-12 transition-transform duration-300 group-hover:scale-105" glow />
          <span className="font-display font-black text-2xl tracking-tight">
            Ads<span className="text-gradient">Px</span>
          </span>
        </Link>

        <div className="rounded-2xl border border-border bg-card p-8 shadow-elegant">
          <h1 className="font-display text-2xl font-semibold mb-1">Sign in</h1>
          <p className="text-sm text-muted-foreground mb-6">
            Sign in to your AdsPx account to keep earning.
          </p>

          {inactiveNotice && (
            <div className="mb-6 p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-sm leading-relaxed animate-in fade-in slide-in-from-top-2 duration-300">
              <div className="font-semibold text-rose-300 mb-1 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                Account Inactive & Purged
              </div>
              <p className="text-xs text-rose-200/90">{inactiveNotice}</p>
              <div className="mt-3 pt-2.5 border-t border-rose-500/20 text-xs text-muted-foreground flex items-center justify-between">
                <span>Want to start fresh?</span>
                <Link to="/signup" className="text-primary font-semibold hover:underline">
                  Create new account →
                </Link>
              </div>
            </div>
          )}

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={255}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                maxLength={72}
                className="mt-1.5"
              />
            </div>
            <Button
              type="submit"
              className="w-full bg-primary-gradient shadow-glow"
              disabled={loading}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Sign in"}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            No account?{" "}
            <Link to="/signup" className="text-primary hover:underline">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
