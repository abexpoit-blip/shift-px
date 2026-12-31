import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getRequestAuth } from "@/lib/request-auth.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export interface GoogleShortItem {
  id: string;
  link_id: string;
  short_code: string;
  domain: string;
  destination_url: string;
  google_url: string;
  share_google_url?: string | null;
  title: string | null;
  created_at: string;
  clicks_count: number;
  bot_clicks_count: number;
  total_clicks: number;
  human_rate: number;
  is_active: boolean;
  user_id?: string;
  user_email?: string | null;
  lifetime_clicks?: number;
  lifetime_bot_clicks?: number;
}

export interface StoredGoogleLink {
  id: string;
  original_url: string;
  google_url: string;
  intermediate_url?: string;
  mode: "inhouse_share" | "inhouse_script" | "tracer";
  status: "active" | "error" | "tested";
  created_at: string;
  hops_count: number;
  last_tested_at?: string;
  latency_ms?: number;
  notes?: string;
}

export interface HopDetail {
  hop: number;
  url: string;
  status: number;
  statusText?: string;
  server?: string;
  location?: string | null;
  latencyMs: number;
  contentType?: string | null;
  error?: string;
}

export interface TraceResult {
  initialUrl: string;
  finalUrl: string;
  totalLatencyMs: number;
  hops: HopDetail[];
  isGoogleDomain: boolean;
  metaPostSafe: boolean;
  verdict: string;
}

export function extractGoogleToken(input: string): { token?: string; error?: string; scriptUrl?: string } {
  const trimmed = input.trim();
  if (!trimmed) return {};

  if (/^https?:\/\/script\.google\.com\//i.test(trimmed)) {
    return { token: trimmed, scriptUrl: trimmed };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.includes("google.com") && (parsed.pathname.includes("share.google") || parsed.pathname === "/share.google")) {
        const q = parsed.searchParams.get("q");
        if (q) return { token: q.trim() };
      } else if (parsed.hostname.includes("share.google")) {
        const q = parsed.searchParams.get("q");
        if (q) return { token: q.trim() };
        const code = parsed.pathname.replace(/^\/+/, "").split("/")[0];
        if (code && code !== "error") return { token: code.trim() };
      } else if (parsed.hostname.includes("search.app")) {
        const link = parsed.searchParams.get("link");
        if (link) return { token: link.trim() };
        const code = parsed.pathname.replace(/^\/+/, "").split("/")[0];
        if (code && code !== "error" && code !== "fdl") return { token: code.trim() };
      } else {
        return {
          error: "Invalid Google Share token format. Expected share.google, search.app, or token code",
        };
      }
    } catch {
      return { error: "Invalid URL format." };
    }
  }

  if (/^[a-zA-Z0-9_-]{4,128}$/.test(trimmed)) {
    return { token: trimmed };
  }

  return {
    error: "Invalid Google Share token format.",
  };
}

export async function verifyGoogleTokenLive(
  tokenOrUrl: string
): Promise<{ valid: boolean; destination?: string; error?: string }> {
  try {
    let url = tokenOrUrl.trim();
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      url = `https://www.google.com/share.google?q=${encodeURIComponent(tokenOrUrl.trim())}`;
    }

    if (url.includes("share.google") && url.includes("link=")) {
      try {
        const parsed = new URL(url);
        const dest = parsed.searchParams.get("link");
        if (dest && (dest.startsWith("http://") || dest.startsWith("https://"))) {
          return { valid: true, destination: dest };
        }
      } catch {
        // fall through
      }
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const res = await fetch(url, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });
    clearTimeout(timeout);

    const location = res.headers.get("location") || "";
    if (location.includes("share.google/error")) {
      return {
        valid: false,
        error: "Google returned https://share.google/error: Unregistered token.",
      };
    }

    if (res.status >= 300 && res.status < 400 && location) {
      return { valid: true, destination: location };
    }

    const body = await res.text();
    if (body.includes("share.google/error")) {
      return {
        valid: false,
        error: "Google returned https://share.google/error: Unregistered token.",
      };
    }

    const match = body.match(/<A HREF="([^"]+)">here<\/A>/i);
    if (match && match[1]) {
      if (match[1].includes("share.google/error")) {
        return {
          valid: false,
          error: "Google returned https://share.google/error: Unregistered token.",
        };
      }
      return { valid: true, destination: match[1] };
    }

    const metaMatch = body.match(/content=["'][0-9]+;url=([^"']+)["']/i);
    if (metaMatch && metaMatch[1]) {
      const metaDest = metaMatch[1].replace(/&amp;/g, "&");
      if (!metaDest.includes("share.google/error")) {
        return { valid: true, destination: metaDest };
      }
    }

    return {
      valid: false,
      error: "Google did not return a valid 301 redirect for this URL.",
    };
  } catch (err: any) {
    return {
      valid: false,
      error: err.name === "AbortError" ? "Google verification timed out (>6s)" : err.message,
    };
  }
}

export type GoogleTokenQuotaInfo = {
  planSlug: string;
  isPremium: boolean;
  isUnlimited: boolean;
  limitType: "lifetime" | "daily" | "unlimited";
  tokenLimit: number | null; // 1 for Free, 10 for 1m, 50 for 6m, 100 for 12m, null for Unlimited
  tokensUsed: number;
  tokensRemaining: number | null;
  canMintToken: boolean;
  rejectionReason?: string;
};

/**
 * Checks exact quota for share.google tokens:
 * - Free: 1 token lifetime max
 * - 1-Month (premium_1m): 10 tokens/day
 * - 6-Month (premium_6m): 50 tokens/day
 * - 12-Month (premium_12m): 100 tokens/day
 * - Unlimited / Admin: Unlimited
 */
export async function checkGoogleTokenQuota(userId: string): Promise<GoogleTokenQuotaInfo> {
  const [{ data: profile }, { data: roleRow }] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("plan_slug, plan_expires_at")
      .eq("id", userId)
      .maybeSingle(),
    supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle(),
  ]);

  const isAdmin = roleRow?.role === "admin";
  const rawPlan = String(profile?.plan_slug ?? "free").toLowerCase();
  const isExpired = profile?.plan_expires_at && new Date(profile.plan_expires_at).getTime() < Date.now();
  const planSlug = isExpired ? "free" : rawPlan;

  const isUnlimited = isAdmin || planSlug === "unlimited" || planSlug === "lifetime";
  if (isUnlimited) {
    return {
      planSlug,
      isPremium: true,
      isUnlimited: true,
      limitType: "unlimited",
      tokenLimit: null,
      tokensUsed: 0,
      tokensRemaining: null,
      canMintToken: true,
    };
  }

  const isPremium = planSlug.includes("premium") || planSlug === "monthly" || planSlug === "yearly";

  if (!isPremium) {
    // Free Tier: Lifetime maximum 1 share.google token link per user!
    const [{ count: poolCount }, { count: shortsCount }] = await Promise.all([
      (supabaseAdmin as any)
        .from("google_token_pool")
        .select("id", { count: "exact", head: true })
        .eq("assigned_user_id", userId),
      (supabaseAdmin as any)
        .from("google_shorts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .ilike("google_url", "%share.google%"),
    ]);

    const tokensUsed = Math.max(poolCount ?? 0, shortsCount ?? 0);
    const tokenLimit = 1;
    const canMintToken = tokensUsed < tokenLimit;
    const tokensRemaining = Math.max(0, tokenLimit - tokensUsed);

    return {
      planSlug: "free",
      isPremium: false,
      isUnlimited: false,
      limitType: "lifetime",
      tokenLimit,
      tokensUsed,
      tokensRemaining,
      canMintToken,
      rejectionReason: canMintToken
        ? undefined
        : "Free accounts are limited to 1 official share.google token link. Please use Google search.app Direct Link (unlimited & 0 tokens) or upgrade to Premium for daily share.google tokens!",
    };
  }

  // Premium Tier Daily Limits: 1m = 10/day, 6m = 50/day, 12m = 100/day
  let dailyLimit = 10;
  if (
    planSlug === "premium_12m" ||
    planSlug.includes("12m") ||
    planSlug.includes("1y") ||
    planSlug.includes("yearly")
  ) {
    dailyLimit = 100;
  } else if (planSlug === "premium_6m" || planSlug.includes("6m")) {
    dailyLimit = 50;
  } else {
    dailyLimit = 10;
  }

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const [{ count: todayPoolCount }, { count: todayShortsCount }] = await Promise.all([
    (supabaseAdmin as any)
      .from("google_token_pool")
      .select("id", { count: "exact", head: true })
      .eq("assigned_user_id", userId)
      .gte("assigned_at", todayStart.toISOString()),
    (supabaseAdmin as any)
      .from("google_shorts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .ilike("google_url", "%share.google%")
      .gte("created_at", todayStart.toISOString()),
  ]);

  const tokensUsed = Math.max(todayPoolCount ?? 0, todayShortsCount ?? 0);
  const canMintToken = tokensUsed < dailyLimit;
  const tokensRemaining = Math.max(0, dailyLimit - tokensUsed);
  const planName = dailyLimit === 100 ? "12-Month" : dailyLimit === 50 ? "6-Month" : "1-Month";

  return {
    planSlug,
    isPremium: true,
    isUnlimited: false,
    limitType: "daily",
    tokenLimit: dailyLimit,
    tokensUsed,
    tokensRemaining,
    canMintToken,
    rejectionReason: canMintToken
      ? undefined
      : `Daily share.google token limit reached (${tokensUsed}/${dailyLimit} used today for ${planName} Plan). You can generate unlimited Google search.app Direct Links or upgrade for a higher daily quota!`,
  };
}

export const getGoogleTokenQuotaFn = createServerFn({ method: "GET" }).handler(async () => {
  const context = await getRequestAuth();
  return checkGoogleTokenQuota(context.userId);
});

/**
 * Core generator for Google Short links (used by UI and Public REST API v1)
 */
export async function createGoogleShortForUser(
  userId: string,
  data: {
    offerUrl: string;
    domain?: string;
    notes?: string;
    googleShareCode?: string;
    mode?: "token" | "fast";
    googleService?: "share_google" | "search_app";
  }
) {
    let cleanOffer = data.offerUrl.trim();
    if (!/^https?:\/\//i.test(cleanOffer)) {
      cleanOffer = "https://" + cleanOffer;
    }

    let destinationShortUrl = "";
    let shortCode = "";
    let linkId = "";

    const selectedDomain = (data.domain || "dovtv.com")
      .trim()
      .replace(/^https?:\/\//, "")
      .replace(/\/$/, "");

    const isTokenMintRequest =
      data.mode === "token" || (data.googleService === "share_google" && !data.googleShareCode);

    if (isTokenMintRequest) {
      // 1. Enforce strict share.google token quotas:
      // - Free user: 1 token lifetime
      // - 1-Month (premium_1m): 10 tokens/day
      // - 6-Month (premium_6m): 50 tokens/day
      // - 12-Month (premium_12m): 100 tokens/day
      // - Unlimited / Admin: Unlimited
      const tokenQuota = await checkGoogleTokenQuota(userId);
      if (!tokenQuota.canMintToken) {
        throw new Error(
          tokenQuota.rejectionReason || "You have reached your share.google token limit."
        );
      }

      // 2. Pre-check Token Stock for selectedDomain before creating rows in DB
      const { count: domainStock } = await (supabaseAdmin as any)
        .from("google_token_pool")
        .select("id", { count: "exact", head: true })
        .eq("status", "available")
        .eq("domain", selectedDomain);

      if ((domainStock ?? 0) === 0 && selectedDomain !== "dovtv.com") {
        throw new Error(
          `Token Pool is currently empty for ${selectedDomain}. Please select dovtv.com or use Google search.app Direct Link (instant active with 0 tokens)!`
        );
      }
    }

    // Check if input is already an AdsPx short URL on built-in or active shortener/custom domain
    let isExistingShortener =
      cleanOffer.includes("adswapx.com/") ||
      cleanOffer.includes("dovtv.com/") ||
      cleanOffer.includes("blentrovus.com/") ||
      cleanOffer.includes("localhost:");

    if (!isExistingShortener) {
      try {
        const parsedHost = new URL(cleanOffer).hostname.replace(/^www\./i, "").toLowerCase();
        if (parsedHost) {
          const [{ data: sysDom }, { data: usrDom }] = await Promise.all([
            (supabaseAdmin as any)
              .from("shortener_domains")
              .select("domain")
              .eq("domain", parsedHost)
              .eq("is_active", true)
              .maybeSingle(),
            supabaseAdmin
              .from("custom_domains")
              .select("domain")
              .eq("domain", parsedHost)
              .eq("verified", true)
              .maybeSingle(),
          ]);
          if (sysDom || usrDom) isExistingShortener = true;
        }
      } catch {}
    }

    if (isExistingShortener) {
      destinationShortUrl = cleanOffer;
      try {
        const parsed = new URL(cleanOffer);
        shortCode = parsed.pathname.replace(/^\/+/, "").split("/")[0] || "";
        const { data: existingLink } = await supabaseAdmin
          .from("links")
          .select("id")
          .eq("short_code", shortCode)
          .maybeSingle();
        if (existingLink) linkId = existingLink.id;
      } catch {}
    } else {
      // Check quotas: Premium = 10 links/day (or custom), Free = 5 total links max (or custom)
      const { getProfileQuota } = await import("@/lib/links.functions");
      const quota = await getProfileQuota(supabaseAdmin, userId);
      if (quota.isPremium) {
        if (quota.dailyLimit !== null && quota.dailyLimit !== undefined) {
          if ((quota.dailyUsed ?? 0) >= quota.dailyLimit) {
            throw new Error(`Daily link creation limit reached (${quota.dailyLimit} links/day max for Premium members). You can create more links tomorrow or upgrade for higher limits!`);
          }
        }
      } else {
        if (quota.limit !== null && quota.limit !== undefined) {
          if ((quota.used ?? 0) >= quota.limit) {
            throw new Error(`Free tier limit reached (${quota.limit} total links max). Upgrade to Premium for Google Short links!`);
          }
        }
      }

      // Auto-create cloaked AdsPx link
      const chars = "abcdefghijkmnpqrstuvwxyz23456789";
      let code = "";
      for (let attempt = 0; attempt < 10; attempt++) {
        code = "";
        for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
        const { data: existing } = await supabaseAdmin
          .from("links")
          .select("id")
          .eq("short_code", code)
          .maybeSingle();
        if (!existing) break;
      }
      shortCode = code;

      const { data: insertedLink, error: insertErr } = await (supabaseAdmin as any)
        .from("links")
        .insert({
          user_id: userId,
          short_code: code,
          title: data.notes || "Google Short Campaign",
          destination_url: cleanOffer,
          adsterra_url: cleanOffer,
          adsterra_direct_link: cleanOffer,
          custom_domain: selectedDomain,
          status: "active",
          is_active: true,
          is_google_short: true,
        })
        .select("id")
        .single();

      if (insertErr || !insertedLink) {
        console.error("[google-link] Failed to create short link:", insertErr);
        throw new Error("Failed to create cloaked link: " + (insertErr?.message || "Unknown error"));
      }

      linkId = insertedLink.id;
      destinationShortUrl = `https://${selectedDomain}/${code}`;
    }

    // In-House Google URL Routing
    const rawGoogleInput = (data.googleShareCode || "").trim();
    let officialGoogleUrl = "";
    let shareGoogleAltUrl = "";
    let usedPoolToken = false;

    if (rawGoogleInput) {
      const parsedToken = extractGoogleToken(rawGoogleInput);
      if (parsedToken.error || !parsedToken.token) {
        throw new Error(parsedToken.error || "Invalid Google Share token or URL");
      }
      if (parsedToken.scriptUrl) {
        officialGoogleUrl = parsedToken.scriptUrl;
        shareGoogleAltUrl = parsedToken.scriptUrl;
      } else {
        const token = parsedToken.token;
        officialGoogleUrl = `https://www.google.com/share.google?q=${encodeURIComponent(token)}`;
        shareGoogleAltUrl = `https://share.google/${encodeURIComponent(token)}`;
      }
    } else if (data.mode === "token") {
      // Clean Token Mode (?q=) — Auto-claim available pre-verified token for selectedDomain from google_token_pool (<5ms instant)
      let claimed: any = null;
      try {
        // First try to find token for the exact selectedDomain
        let query = (supabaseAdmin as any)
          .from("google_token_pool")
          .select("id, token, google_url, share_google_url, short_code, domain")
          .eq("status", "available")
          .eq("domain", selectedDomain)
          .order("created_at", { ascending: true })
          .limit(1);

        let { data: candidates } = await query;

        // Backwards compatibility: if selectedDomain is dovtv.com and none matched, check domain is null or dovtv.com
        if ((!candidates || candidates.length === 0) && selectedDomain === "dovtv.com") {
          const { data: fallbackCandidates } = await (supabaseAdmin as any)
            .from("google_token_pool")
            .select("id, token, google_url, share_google_url, short_code, domain")
            .eq("status", "available")
            .order("created_at", { ascending: true })
            .limit(1);
          candidates = fallbackCandidates;
        }

        if (candidates && candidates.length > 0) {
          const candidate = candidates[0];
          const { data: updatedRow } = await (supabaseAdmin as any)
            .from("google_token_pool")
            .update({
              status: "assigned",
              assigned_link_id: linkId,
              assigned_user_id: userId,
              assigned_at: new Date().toISOString(),
            })
            .eq("id", candidate.id)
            .eq("status", "available")
            .select()
            .single();

          if (updatedRow) {
            claimed = updatedRow;
            usedPoolToken = true;

            if (claimed.short_code && claimed.short_code !== shortCode) {
              await (supabaseAdmin as any)
                .from("links")
                .update({ short_code: claimed.short_code, custom_domain: selectedDomain })
                .eq("id", linkId);
              shortCode = claimed.short_code;
              destinationShortUrl = `https://${selectedDomain}/${shortCode}`;
            }
          }
        }
      } catch (poolErr) {
        console.warn("[google-link] token pool query notice:", poolErr);
      }

      if (claimed) {
        if (data.googleService === "search_app") {
          officialGoogleUrl = `https://search.app/fdl?link=${destinationShortUrl}`;
          shareGoogleAltUrl = `https://search.app/?link=${destinationShortUrl}`;
        } else {
          officialGoogleUrl =
            claimed.google_url ||
            `https://www.google.com/share.google?q=${encodeURIComponent(claimed.token)}`;
          shareGoogleAltUrl =
            claimed.share_google_url ||
            `https://share.google/${encodeURIComponent(claimed.token)}`;
        }
      } else {
        throw new Error(
          `Token Buffer Pool for "${selectedDomain}" is currently empty (0 available in stock). Please run the AdsPx Token Worker with --domain ${selectedDomain} on your PC to refill token stock.`
        );
      }
    } else {
      // Direct / Instant Link Mode (/fdl?link=) — Instant 302 for FB Crawler & Browsers, Zero token pool consumed
      if (data.googleService === "search_app") {
        officialGoogleUrl = `https://search.app/fdl?link=${destinationShortUrl}`;
        shareGoogleAltUrl = `https://search.app/?link=${destinationShortUrl}`;
      } else {
        officialGoogleUrl = `https://www.google.com/share.google?link=${encodeURIComponent(destinationShortUrl)}`;
        shareGoogleAltUrl = `https://share.google/?link=${encodeURIComponent(destinationShortUrl)}`;
      }
    }

    // Record in public.google_shorts table
    if (linkId) {
      try {
        await (supabaseAdmin as any).from("google_shorts").insert({
          user_id: userId,
          link_id: linkId,
          short_code: shortCode,
          domain: selectedDomain,
          destination_url: cleanOffer,
          google_url: officialGoogleUrl,
          share_google_url: shareGoogleAltUrl,
          title: data.notes || "Google Short Campaign",
        });
      } catch (gsErr) {
        console.warn("[google-link] google_shorts table insert note:", gsErr);
      }
    }

    return {
      success: true,
      paired: true,
      googleUrl: officialGoogleUrl,
      shareGoogleUrl: shareGoogleAltUrl,
      destinationShortUrl,
      shortCode,
      adsterraOfferUrl: cleanOffer,
      usedPoolToken: Boolean(usedPoolToken),
    };
}

export const generateGoogleShort = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => {
    const raw = (d || {}) as any;
    return z
      .object({
        offerUrl: z.string().min(3),
        domain: z.string().optional(),
        notes: z.string().max(100).optional(),
        googleShareCode: z.string().optional(),
        mode: z.enum(["token", "fast"]).optional(),
        googleService: z.enum(["share_google", "search_app"]).optional(),
      })
      .parse({
        offerUrl: raw.offerUrl || raw.destinationUrl || raw.adsterra_url || raw.url || "",
        domain: raw.domain,
        notes: raw.notes || raw.title,
        googleShareCode: raw.googleShareCode,
        mode: raw.mode,
        googleService: raw.googleService || "share_google",
      });
  })
  .handler(async ({ data }) => {
    const context = await getRequestAuth();
    return await createGoogleShortForUser(context.userId, data);
  });

export const generateBulkGoogleShorts = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => {
    const raw = (d || {}) as any;
    return z
      .object({
        offerUrl: z.string().min(3),
        domain: z.string().optional(),
        notes: z.string().max(100).optional(),
        mode: z.enum(["token", "fast"]).optional(),
        googleService: z.enum(["share_google", "search_app"]).optional(),
        count: z.number().int().min(1).max(10).default(5),
      })
      .parse({
        offerUrl: raw.offerUrl || raw.destinationUrl || raw.adsterra_url || raw.url || "",
        domain: raw.domain,
        notes: raw.notes || raw.title,
        mode: raw.mode,
        googleService: raw.googleService || "share_google",
        count: Number(raw.count ?? 5),
      });
  })
  .handler(async ({ data }) => {
    const context = await getRequestAuth();
    const { assertBulkLinkAccess } = await import("@/lib/bulk-links.server");
    await assertBulkLinkAccess(context.userId, data.count);

    const isTokenMintRequest =
      data.mode === "token" || data.googleService === "share_google";
    if (isTokenMintRequest) {
      const tokenQuota = await checkGoogleTokenQuota(context.userId);
      if (!tokenQuota.isUnlimited) {
        const remaining = tokenQuota.tokensRemaining ?? 0;
        if (remaining < data.count) {
          throw new Error(
            `Not enough daily share.google token quota for ${data.count} links (${remaining} remaining today).`,
          );
        }
      }
      const selectedDomain = (data.domain || "dovtv.com")
        .trim()
        .replace(/^https?:\/\//, "")
        .replace(/\/$/, "");
      const { count: stock } = await (supabaseAdmin as any)
        .from("google_token_pool")
        .select("id", { count: "exact", head: true })
        .eq("status", "available")
        .eq("domain", selectedDomain);
      if ((stock ?? 0) < data.count) {
        throw new Error(
          `Not enough tokens in "${selectedDomain}" pool (${stock ?? 0} available, need ${data.count}).`,
        );
      }
    }

    const items = [];
    for (let i = 0; i < data.count; i++) {
      const itemNotes = data.notes?.trim()
        ? data.count > 1
          ? `${data.notes.trim()} #${i + 1}`
          : data.notes.trim()
        : undefined;
      const res = await createGoogleShortForUser(context.userId, {
        offerUrl: data.offerUrl,
        domain: data.domain,
        notes: itemNotes,
        mode: data.mode,
        googleService: data.googleService,
      });
      items.push(res);
    }

    return {
      items,
      urls: items.map((x) => x.googleUrl).filter(Boolean),
    };
  });

export const adminGenerateAutoGoogleShort = generateGoogleShort;

export const verifyGoogleTokenLiveFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ tokenOrUrl: z.string() }).parse(d))
  .handler(async ({ data }) => {
    return verifyGoogleTokenLive(data.tokenOrUrl);
  });

/**
 * Public/User & Admin query for Google Short Links with real-time click metrics
 */
export const getGoogleShortsList = createServerFn({ method: "GET" }).handler(async () => {
  const context = await getRequestAuth();
  const userId = context.userId;

  // Check if user is admin
  const { data: roleRow } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();

  const isAdmin = roleRow?.role === "admin";

  // Query google_shorts table
  let gsQuery = (supabaseAdmin as any)
    .from("google_shorts")
    .select("id, link_id, short_code, domain, destination_url, google_url, share_google_url, title, created_at, user_id")
    .order("created_at", { ascending: false });

  if (!isAdmin) {
    gsQuery = gsQuery.eq("user_id", userId);
  }

  const { data: gsRows, error: gsError } = await gsQuery;

  // Fallback: If google_shorts table is empty or just migrated, also check links with is_google_short or matching
  const gsList = Array.isArray(gsRows) ? gsRows : [];
  const linkIds = Array.from(new Set(gsList.map((r: any) => r.link_id).filter(Boolean)));
  const userIds = Array.from(new Set(gsList.map((r: any) => r.user_id).filter(Boolean)));

  const chunkArray = <T>(arr: T[], size: number): T[][] => {
    const chunks: T[][] = [];
    for (let i = 0; i < arr.length; i += size) {
      chunks.push(arr.slice(i, i + size));
    }
    return chunks;
  };

  // If admin, fetch creator emails from profiles table (chunked to prevent header overflow)
  let userEmailMap = new Map<string, string>();
  if (isAdmin && userIds.length > 0) {
    const userChunks = chunkArray(userIds, 60);
    const profileResponses = await Promise.all(
      userChunks.map((chunk) =>
        (supabaseAdmin as any)
          .from("profiles")
          .select("id, email")
          .in("id", chunk)
      )
    );
    for (const res of profileResponses) {
      for (const p of res.data || []) {
        if (p.id && p.email) userEmailMap.set(p.id, p.email);
      }
    }
  }

  // If no records in google_shorts yet, also check links table for user's links
  if (gsList.length === 0) {
    let linksQuery = (supabaseAdmin as any)
      .from("links")
      .select("id, short_code, custom_domain, destination_url, adsterra_url, title, created_at, clicks_count, bot_clicks_count, human_clicks_count, is_active, user_id")
      .eq("is_google_short", true)
      .order("created_at", { ascending: false });

    if (!isAdmin) {
      linksQuery = linksQuery.eq("user_id", userId);
    }

    const { data: legacyLinks } = await linksQuery;
    if (legacyLinks && legacyLinks.length > 0) {
      const legUserIds = Array.from(new Set(legacyLinks.map((r: any) => r.user_id).filter(Boolean)));
      if (isAdmin && legUserIds.length > 0) {
        const legChunks = chunkArray(legUserIds, 60);
        const legProfiles = await Promise.all(
          legChunks.map((chunk) =>
            (supabaseAdmin as any)
              .from("profiles")
              .select("id, email")
              .in("id", chunk)
          )
        );
        for (const res of legProfiles) {
          for (const p of res.data || []) {
            if (p.id && p.email) userEmailMap.set(p.id, p.email);
          }
        }
      }

      const items: GoogleShortItem[] = legacyLinks.map((l: any) => {
        const dom = l.custom_domain || "dovtv.com";
        const cloaked = `https://${dom}/${l.short_code}`;
        const gUrl = `https://www.google.com/share.google?link=${encodeURIComponent(cloaked)}`;
        const shareUrl = `https://share.google/?link=${encodeURIComponent(cloaked)}`;
        const clicks = Math.max(Number(l.clicks_count || 0), Number(l.human_clicks_count || 0));
        const botClicks = Number(l.bot_clicks_count || 0);
        const total = clicks + botClicks;
        return {
          id: l.id,
          link_id: l.id,
          short_code: l.short_code,
          domain: dom,
          destination_url: l.destination_url || l.adsterra_url || "",
          google_url: gUrl,
          share_google_url: shareUrl,
          title: l.title || "Google Short",
          created_at: l.created_at,
          clicks_count: clicks,
          bot_clicks_count: botClicks,
          total_clicks: total,
          human_rate: total > 0 ? Math.round((clicks / total) * 100) : 100,
          is_active: l.is_active !== false,
          user_id: l.user_id,
          user_email: userEmailMap.get(l.user_id) || null,
        };
      });
      return { links: items, isAdmin };
    }
  }

  // Fetch live link counters from links table for accurate stats (chunked to prevent header overflow)
  let linksMap = new Map<string, any>();
  if (linkIds.length > 0) {
    const linkChunks = chunkArray(linkIds, 60);
    const linkResponses = await Promise.all(
      linkChunks.map((chunk) =>
        (supabaseAdmin as any)
          .from("links")
          .select("id, clicks_count, bot_clicks_count, human_clicks_count, lifetime_clicks, lifetime_bot_clicks, is_active, status")
          .in("id", chunk)
      )
    );

    for (const res of linkResponses) {
      for (const l of (res.data as any[]) || []) {
        linksMap.set(l.id, l);
      }
    }
  }

  const items: GoogleShortItem[] = gsList.map((gs: any) => {
    const link = linksMap.get(gs.link_id);
    const clicks = Math.max(Number(link?.clicks_count || 0), Number(link?.human_clicks_count || 0));
    const botClicks = Number(link?.bot_clicks_count || 0);
    const total = clicks + botClicks;
    const isActive = link ? link.is_active !== false && link.status !== "inactive" : true;
    const lifetimeClicks = Number(link?.lifetime_clicks || 0);
    const lifetimeBotClicks = Number(link?.lifetime_bot_clicks || 0);

    const normalizedGoogleUrl = typeof gs.google_url === "string"
      ? gs.google_url.replace(/^https:\/\/search\.app\/\?link=/i, "https://search.app/fdl?link=")
      : gs.google_url;

    return {
      id: gs.id,
      link_id: gs.link_id,
      short_code: gs.short_code,
      domain: gs.domain || "dovtv.com",
      destination_url: gs.destination_url,
      google_url: normalizedGoogleUrl,
      share_google_url: gs.share_google_url,
      title: gs.title || "Google Short",
      created_at: gs.created_at,
      clicks_count: clicks,
      bot_clicks_count: botClicks,
      total_clicks: total,
      lifetime_clicks: lifetimeClicks,
      lifetime_bot_clicks: lifetimeBotClicks,
      human_rate: total > 0 ? Math.round((clicks / total) * 100) : 100,
      is_active: isActive,
      user_id: gs.user_id,
      user_email: userEmailMap.get(gs.user_id) || null,
    };
  });

  return { links: items, isAdmin };
});

export const adminGetGoogleLinksState = getGoogleShortsList;

/**
 * Public/User & Admin delete function for Google Shorts
 */
export const deleteGoogleShort = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        id: z.string(),
      })
      .parse(d)
  )
  .handler(async ({ data }) => {
    const context = await getRequestAuth();
    const userId = context.userId;

    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    const isAdmin = roleRow?.role === "admin";

    // Find in google_shorts
    const { data: gsRecord } = await (supabaseAdmin as any)
      .from("google_shorts")
      .select("id, user_id, link_id")
      .eq("id", data.id)
      .maybeSingle();

    if (gsRecord) {
      if (!isAdmin && gsRecord.user_id !== userId) {
        throw new Error("Unauthorized to delete this link");
      }
      await (supabaseAdmin as any).from("google_shorts").delete().eq("id", data.id);
      if (gsRecord.link_id) {
        await supabaseAdmin.from("clicks").delete().eq("link_id", gsRecord.link_id);
        await supabaseAdmin.from("links").delete().eq("id", gsRecord.link_id);
      }
      return { success: true };
    }

    // Fallback: Check links table directly
    const { data: linkRecord } = await supabaseAdmin
      .from("links")
      .select("id, user_id")
      .eq("id", data.id)
      .maybeSingle();

    if (linkRecord) {
      if (!isAdmin && linkRecord.user_id !== userId) {
        throw new Error("Unauthorized to delete this link");
      }
      await supabaseAdmin.from("clicks").delete().eq("link_id", linkRecord.id);
      await (supabaseAdmin as any).from("google_shorts").delete().eq("link_id", linkRecord.id);
      await supabaseAdmin.from("links").delete().eq("id", linkRecord.id);
      return { success: true };
    }

    return { success: true };
  });

export const adminDeleteGoogleLink = deleteGoogleShort;

/**
 * Update Google Short destination URL and title (Admin or Link Owner)
 */
export const updateGoogleShort = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        id: z.string(),
        destination_url: z.string().url(),
        title: z.string().optional(),
      })
      .parse(d)
  )
  .handler(async ({ data }) => {
    const context = await getRequestAuth();
    const userId = context.userId;

    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    const isAdmin = roleRow?.role === "admin";
    const cleanUrl = String(data.destination_url).trim();

    // 1. Check in google_shorts table
    const { data: gsRecord } = await (supabaseAdmin as any)
      .from("google_shorts")
      .select("id, user_id, link_id, short_code")
      .eq("id", data.id)
      .maybeSingle();

    if (gsRecord) {
      if (!isAdmin && gsRecord.user_id !== userId) {
        throw new Error("Unauthorized to edit this link");
      }

      const updateGs: Record<string, any> = { destination_url: cleanUrl };
      if (data.title !== undefined) updateGs.title = data.title.trim();
      await (supabaseAdmin as any).from("google_shorts").update(updateGs).eq("id", gsRecord.id);

      if (gsRecord.link_id) {
        const updateLink: Record<string, any> = {
          destination_url: cleanUrl,
          adsterra_url: cleanUrl,
          adsterra_direct_link: cleanUrl,
        };
        if (data.title !== undefined) updateLink.title = data.title.trim();
        await (supabaseAdmin.from("links") as any).update(updateLink).eq("id", gsRecord.link_id);
      }

      const { invalidateLinkCache } = await import("@/lib/link-cache.server");
      await invalidateLinkCache(gsRecord.short_code);
      return { success: true, short_code: gsRecord.short_code };
    }

    // 2. Fallback: Check links table directly
    const { data: linkRecord } = await supabaseAdmin
      .from("links")
      .select("id, user_id, short_code")
      .eq("id", data.id)
      .maybeSingle();

    if (linkRecord) {
      if (!isAdmin && linkRecord.user_id !== userId) {
        throw new Error("Unauthorized to edit this link");
      }

      const updateLink: Record<string, any> = {
        destination_url: cleanUrl,
        adsterra_url: cleanUrl,
        adsterra_direct_link: cleanUrl,
      };
      if (data.title !== undefined) updateLink.title = data.title.trim();
      await (supabaseAdmin.from("links") as any).update(updateLink).eq("id", linkRecord.id);

      await (supabaseAdmin as any)
        .from("google_shorts")
        .update({ destination_url: cleanUrl, ...(data.title ? { title: data.title.trim() } : {}) })
        .eq("link_id", linkRecord.id);

      const { invalidateLinkCache } = await import("@/lib/link-cache.server");
      await invalidateLinkCache(linkRecord.short_code);
      return { success: true, short_code: linkRecord.short_code };
    }

    throw new Error("Link not found");
  });

export const adminUpdateGoogleLink = updateGoogleShort;


export const adminRegisterInhouseGoogleLink = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        googleUrl: z.string().min(3),
        destinationUrl: z.string().url(),
        mode: z.enum(["inhouse_share", "inhouse_script"]).default("inhouse_share"),
        notes: z.string().optional(),
      })
      .parse(d)
  )
  .handler(async ({ data }) => {
    return generateGoogleShort({
      data: {
        offerUrl: data.destinationUrl,
        notes: data.notes,
      },
    });
  });

export const adminVerifyAndPairGoogleToken = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        shortCode: z.string().min(1),
        googleInput: z.string().min(1),
        notes: z.string().optional(),
      })
      .parse(d)
  )
  .handler(async ({ data }) => {
    return generateGoogleShort({
      data: {
        offerUrl: `https://dovtv.com/${data.shortCode}`,
        googleShareCode: data.googleInput,
        notes: data.notes,
      },
    });
  });

export const adminTraceRedirect = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        url: z.string().min(1),
      })
      .parse(d)
  )
  .handler(async ({ data }) => {
    const context = await getRequestAuth();
    let targetUrl = data.url.trim();
    if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
      targetUrl = "https://" + targetUrl;
    }

    const hops: HopDetail[] = [];
    let cur = targetUrl;
    let totalLatency = 0;
    const maxHops = 6;

    for (let i = 0; i < maxHops; i++) {
      const start = Date.now();
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 7000);

        const res = await fetch(cur, {
          method: "GET",
          redirect: "manual",
          signal: controller.signal,
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            Accept:
              "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
          },
        });
        clearTimeout(timeout);

        const latency = Date.now() - start;
        totalLatency += latency;
        const loc = res.headers.get("location");
        const server = res.headers.get("server") || undefined;
        const contentType = res.headers.get("content-type") || undefined;

        hops.push({
          hop: i + 1,
          url: cur,
          status: res.status,
          statusText: res.statusText,
          server,
          location: loc,
          contentType,
          latencyMs: latency,
        });

        if (res.status >= 300 && res.status < 400 && loc) {
          cur = new URL(loc, cur).toString();
        } else {
          break;
        }
      } catch (err: any) {
        const latency = Date.now() - start;
        totalLatency += latency;
        hops.push({
          hop: i + 1,
          url: cur,
          status: 0,
          error: err.name === "AbortError" ? "Request timed out (>7s)" : err.message,
          latencyMs: latency,
        });
        break;
      }
    }

    const firstHop = hops[0]?.url || targetUrl;
    const lastHop = hops[hops.length - 1]?.url || targetUrl;

    const isGoogleDomain =
      firstHop.includes("google.com") ||
      firstHop.includes("share.google") ||
      firstHop.includes("goo.gl");

    return {
      initialUrl: targetUrl,
      finalUrl: lastHop,
      totalLatencyMs: totalLatency,
      hops,
      isGoogleDomain,
      metaPostSafe: isGoogleDomain,
      verdict: isGoogleDomain
        ? "Verified Official Google Domain: Post scanners whitelist this link (DA 100)."
        : "External domain.",
    };
  });

/**
 * Get Google Token Pool statistics
 */
export const getGoogleTokenPoolStatsFn = createServerFn({ method: "GET" }).handler(async () => {
  const context = await getRequestAuth();
  const userId = context.userId;

  const { data: roleRow } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();

  const isAdmin = roleRow?.role === "admin";

  // Fetch active shortener domains to guarantee all domains are represented
  const { data: activeDomainsData } = await (supabaseAdmin as any)
    .from("shortener_domains")
    .select("domain")
    .eq("is_active", true);

  const activeDomains = Array.from(
    new Set([
      "dovtv.com",
      ...(activeDomainsData || []).map((d: any) => d.domain).filter(Boolean),
    ])
  ).filter((d) => d !== "adspx.com" && d !== "adswapx.com");

  const [
    tokenQuota,
    { count: availableCount },
    { count: assignedCount },
    { count: totalCount },
    { data: availableRows },
    { data: assignedRows },
  ] = await Promise.all([
    checkGoogleTokenQuota(userId),
    (supabaseAdmin as any)
      .from("google_token_pool")
      .select("*", { count: "exact", head: true })
      .eq("status", "available"),
    (supabaseAdmin as any)
      .from("google_token_pool")
      .select("*", { count: "exact", head: true })
      .eq("status", "assigned"),
    (supabaseAdmin as any)
      .from("google_token_pool")
      .select("*", { count: "exact", head: true }),
    (async () => {
      const rows: any[] = [];
      for (let off = 0; off < 10000; off += 1000) {
        const { data } = await (supabaseAdmin as any).from("google_token_pool").select("domain").eq("status", "available").order("id", { ascending: true }).range(off, off + 999);
        if (!data || data.length === 0) break;
        rows.push(...data);
        if (data.length < 1000) break;
      }
      return { data: rows };
    })(),
    (async () => {
      const rows: any[] = [];
      for (let off = 0; off < 10000; off += 1000) {
        const { data } = await (supabaseAdmin as any).from("google_token_pool").select("domain").eq("status", "assigned").order("id", { ascending: true }).range(off, off + 999);
        if (!data || data.length === 0) break;
        rows.push(...data);
        if (data.length < 1000) break;
      }
      return { data: rows };
    })(),
  ]);

  const byDomain: Record<string, number> = {};
  const domainStats: Record<string, { available: number; assigned: number; total: number }> = {};

  for (const d of activeDomains) {
    byDomain[d] = 0;
    domainStats[d] = { available: 0, assigned: 0, total: 0 };
  }

  for (const row of availableRows || []) {
    const d = (row.domain || "dovtv.com").toLowerCase().trim();
    byDomain[d] = (byDomain[d] || 0) + 1;
    if (!domainStats[d]) domainStats[d] = { available: 0, assigned: 0, total: 0 };
    domainStats[d].available = (domainStats[d].available || 0) + 1;
    domainStats[d].total = (domainStats[d].total || 0) + 1;
  }

  for (const row of assignedRows || []) {
    const d = (row.domain || "dovtv.com").toLowerCase().trim();
    if (!domainStats[d]) domainStats[d] = { available: 0, assigned: 0, total: 0 };
    domainStats[d].assigned = (domainStats[d].assigned || 0) + 1;
    domainStats[d].total = (domainStats[d].total || 0) + 1;
  }

  return {
    available: availableCount || 0,
    assigned: assignedCount || 0,
    total: totalCount || 0,
    byDomain,
    domainStats,
    activeDomains,
    isAdmin,
    userQuota: tokenQuota,
  };
});

/**
 * Add verified tokens to Google Token Pool (Admin only)
 */
export const addTokensToPoolFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        tokens: z.array(z.string()).min(1),
        domain: z.string().optional().default("blentrovus.com"),
      })
      .parse(d)
  )
  .handler(async ({ data }) => {
    const context = await getRequestAuth();
    const userId = context.userId;

    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    if (roleRow?.role !== "admin") {
      throw new Error("Unauthorized: Admin access required to manage token pool.");
    }

    const targetDomain = (data.domain || "blentrovus.com")
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "")
      .toLowerCase();

    const inserted: string[] = [];
    const errors: string[] = [];

    for (const raw of data.tokens) {
      const parsed = extractGoogleToken(raw);
      if (parsed.token) {
        const clean = parsed.token;
        const gUrl = `https://www.google.com/share.google?q=${encodeURIComponent(clean)}`;
        const sUrl = `https://share.google/${encodeURIComponent(clean)}`;
        try {
          const { error: insErr } = await (supabaseAdmin as any).from("google_token_pool").upsert(
            {
              token: clean,
              domain: targetDomain,
              google_url: gUrl,
              share_google_url: sUrl,
              status: "available",
              verified_at: new Date().toISOString(),
            },
            { onConflict: "token" }
          );
          if (insErr) {
            errors.push(`Token ${clean}: ${insErr.message}`);
          } else {
            inserted.push(clean);
          }
        } catch (e: any) {
          errors.push(`Token ${clean}: ${e.message}`);
        }
      } else {
        errors.push(`Invalid token format: ${raw}`);
      }
    }

    return {
      success: true,
      addedCount: inserted.length,
      domain: targetDomain,
      errors,
    };
  });

/**
 * Clear available (unassigned) tokens from the pool — Admin only
 */
export const clearTokenPoolFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        status: z
          .enum(["available", "all"])
          .default("available")
          .optional(),
      })
      .parse(d)
  )
  .handler(async ({ data }) => {
    const context = await getRequestAuth();

    // Verify admin via user_roles (same pattern as addTokensToPoolFn)
    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();

    if (roleRow?.role !== "admin") {
      throw new Error("Unauthorized: Admin access required.");
    }

    const deleteStatus = data?.status ?? "available";

    // Perform the actual delete (cast to any — google_token_pool not in typed schema)
    let del = (supabaseAdmin as any).from("google_token_pool").delete();
    if (deleteStatus === "available") {
      del = del.eq("status", "available");
    } else {
      // delete all — use a truthy filter to satisfy PostgREST safety requirement
      del = del.gt("created_at", "2000-01-01");
    }
    const { error: delError } = await del;
    if (delError) throw new Error(delError.message);

    return { ok: true, deletedStatus: deleteStatus };
  });
