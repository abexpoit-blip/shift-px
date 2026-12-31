import { createServerFn } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type BulkLinkStatus = {
  isAdmin: boolean;
  isPremium: boolean;
  bulkApproved: boolean;
  maxBulkCount: number;
};

export async function getUserBulkCapabilities(userId: string): Promise<BulkLinkStatus> {
  const [{ data: profile }, { data: roleRow }] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("email, plan_slug, plan_expires_at, premium_until, bulk_links_approved")
      .eq("id", userId)
      .maybeSingle(),
    supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle(),
  ]);

  const p = profile as any;
  const isAdmin = Boolean(roleRow) || p?.email === "admin@adspx.com";
  const slug = String(p?.plan_slug || "free").toLowerCase();
  const exp = p?.plan_expires_at || p?.premium_until;
  const notExpired = !exp || new Date(exp) > new Date();
  const isPremium = isAdmin || (slug !== "free" && notExpired);
  const bulkApproved = isAdmin || (isPremium && Boolean(p?.bulk_links_approved));

  return {
    isAdmin,
    isPremium,
    bulkApproved,
    maxBulkCount: 10,
  };
}

export async function assertBulkLinkAccess(userId: string, count: number): Promise<BulkLinkStatus> {
  if (!Number.isInteger(count) || count < 1 || count > 10) {
    throw new Error("Bulk link count must be between 1 and 10.");
  }
  const status = await getUserBulkCapabilities(userId);
  if (count === 1) return status;

  if (!status.isPremium) {
    throw new Error("Bulk link generation (5–10 links) is only available for Premium members.");
  }
  if (!status.bulkApproved) {
    throw new Error(
      "Bulk link generation is not approved for your account yet. Please contact Admin to enable bulk creation.",
    );
  }
  return status;
}

export const getBulkLinkStatusFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<BulkLinkStatus> => {
    return getUserBulkCapabilities(context.userId);
  });
