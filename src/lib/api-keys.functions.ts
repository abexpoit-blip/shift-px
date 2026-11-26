import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import crypto from "node:crypto";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getProfileQuota } from "@/lib/links.functions";

async function checkApiAccess(userId: string) {
  const [{ data: profile }, { data: roles }] = await Promise.all([
    (supabaseAdmin as any)
      .from("profiles")
      .select("plan_slug, plan_expires_at, is_banned")
      .eq("id", userId)
      .maybeSingle(),
    (supabaseAdmin as any)
      .from("user_roles")
      .select("role")
      .eq("user_id", userId),
  ]);

  if (profile?.is_banned) {
    throw new Error("Account suspended.");
  }

  const isStaff = (roles || []).some((r: any) => r.role === "admin" || r.role === "sub_admin");
  const rawPlan = String(profile?.plan_slug ?? "free").toLowerCase();
  const isExpired = profile?.plan_expires_at && new Date(profile.plan_expires_at).getTime() < Date.now();
  const planSlug = isExpired ? "free" : rawPlan;
  const isPremium =
    planSlug.includes("premium") ||
    planSlug === "lifetime" ||
    planSlug === "unlimited" ||
    planSlug === "monthly" ||
    planSlug === "yearly" ||
    planSlug === "pro" ||
    planSlug === "starter";

  return {
    hasApiAccess: isStaff || isPremium,
    isStaff,
    isPremium,
    planSlug,
  };
}

export const getUserApiPortalData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const access = await checkApiAccess(context.userId);
    const quota = await getProfileQuota(supabaseAdmin, context.userId);

    if (!access.hasApiAccess) {
      return {
        ...access,
        quota,
        apiKey: null,
        logs: [],
      };
    }

    const [{ data: keyRow }, { data: logs }] = await Promise.all([
      (supabaseAdmin as any)
        .from("api_keys")
        .select("id, key_name, api_key, is_active, last_used_at, created_at")
        .eq("user_id", context.userId)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .maybeSingle(),
      (supabaseAdmin as any)
        .from("api_request_logs")
        .select("id, endpoint, method, status_code, ip_address, request_payload, response_payload, created_at")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

    return {
      ...access,
      quota,
      apiKey: keyRow || null,
      logs: logs || [],
    };
  });

export const generateUserApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ keyName: z.string().max(50).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const access = await checkApiAccess(context.userId);
    if (!access.hasApiAccess) {
      throw new Error("API access requires an active Premium plan. Please upgrade to generate an API key.");
    }

    // Deactivate previous keys
    await (supabaseAdmin as any)
      .from("api_keys")
      .update({ is_active: false })
      .eq("user_id", context.userId);

    const rawKey = `adspx_live_${crypto.randomBytes(24).toString("hex")}`;

    const { data: newKey, error } = await (supabaseAdmin as any)
      .from("api_keys")
      .insert({
        user_id: context.userId,
        key_name: data.keyName || "Premium Member API Key",
        api_key: rawKey,
        is_active: true,
      })
      .select("id, key_name, api_key, is_active, created_at")
      .single();

    if (error) {
      throw new Error("Failed to generate API key: " + error.message);
    }

    return { success: true, apiKey: newKey };
  });
