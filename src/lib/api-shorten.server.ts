import { supabaseAdmin } from "@/integrations/supabase/client.server";

export async function handleShortenGet() {
  return new Response(
    JSON.stringify({
      status: "online",
      endpoint: "/api/v1/shorten",
      docs: {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": "YOUR_API_KEY",
        },
        body: {
          url: "https://your-destination-url.com",
          domain: "dovtv.com (optional, active shortener domain)",
          mode: "search_app (default) or share_google (uses token pool & quota)",
          title: "Campaign Title (optional)",
        },
      },
    }),
    {
      status: 200,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
      },
    }
  );
}

export async function handleShortenPost(request: Request) {
  const clientIp =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const userAgent = request.headers.get("user-agent") || "API-Client";

  // 1. Authenticate via API Key
  const rawAuthHeader =
    request.headers.get("x-api-key") ||
    request.headers.get("authorization") ||
    request.headers.get("apikey") ||
    "";

  let apiKey = rawAuthHeader.trim();
  if (apiKey.toLowerCase().startsWith("bearer ")) {
    apiKey = apiKey.slice(7).trim();
  }

  if (!apiKey) {
    return new Response(
      JSON.stringify({
        success: false,
        error: "Missing API Key. Provide header 'X-API-Key: <key>' or 'Authorization: Bearer <key>'",
      }),
      {
        status: 401,
        headers: { "content-type": "application/json" },
      }
    );
  }

  // Look up key in public.api_keys
  const { data: keyRow, error: keyErr } = await (supabaseAdmin as any)
    .from("api_keys")
    .select("id, user_id, is_active")
    .eq("api_key", apiKey)
    .maybeSingle();

  if (keyErr || !keyRow || !keyRow.is_active) {
    // Log unauthorized attempt
    try {
      await (supabaseAdmin as any).from("api_request_logs").insert({
        endpoint: "/api/v1/shorten",
        method: "POST",
        status_code: 401,
        ip_address: clientIp,
        user_agent: userAgent,
        request_payload: { error: "Invalid or inactive API key", key_prefix: apiKey.slice(0, 8) },
      });
    } catch {}

    return new Response(
      JSON.stringify({
        success: false,
        error: "Unauthorized: Invalid or inactive API Key",
      }),
      {
        status: 401,
        headers: { "content-type": "application/json" },
      }
    );
  }

  const userId = keyRow.user_id;

  // Check user subscription / role / ban status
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
    return new Response(
      JSON.stringify({ success: false, error: "Account suspended." }),
      { status: 403, headers: { "content-type": "application/json" } }
    );
  }

  const isStaff = (roles || []).some((r: any) => r.role === "admin" || r.role === "sub_admin");
  const rawPlan = String(profile?.plan_slug ?? "free").toLowerCase();
  const isExpired = profile?.plan_expires_at && new Date(profile.plan_expires_at).getTime() < Date.now();
  const effectivePlan = isExpired ? "free" : rawPlan;
  const isPremium =
    effectivePlan.includes("premium") ||
    effectivePlan === "lifetime" ||
    effectivePlan === "unlimited" ||
    effectivePlan === "monthly" ||
    effectivePlan === "yearly" ||
    effectivePlan === "pro" ||
    effectivePlan === "starter";

  if (!isStaff && !isPremium) {
    return new Response(
      JSON.stringify({
        success: false,
        error: "API access requires an active Premium plan. Please upgrade your account.",
      }),
      { status: 403, headers: { "content-type": "application/json" } }
    );
  }

  // Enforce daily link quota (respects Main Admin custom overrides)
  const { getProfileQuota } = await import("@/lib/links.functions");
  const quota = await getProfileQuota(supabaseAdmin, userId);
  if (!isStaff) {
    if (quota.dailyLimit !== null && quota.dailyLimit !== undefined && (quota.dailyUsed ?? 0) >= quota.dailyLimit) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Daily link creation limit reached (${quota.dailyUsed}/${quota.dailyLimit} today). Contact Main Admin to increase your limit.`,
        }),
        { status: 429, headers: { "content-type": "application/json" } }
      );
    }
  }

  // Update last_used_at on api_key
  await (supabaseAdmin as any)
    .from("api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", keyRow.id);

  // 2. Parse Request Body
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return new Response(
      JSON.stringify({ success: false, error: "Invalid JSON request body" }),
      { status: 400, headers: { "content-type": "application/json" } }
    );
  }

  const targetUrlRaw = (body.url || body.destination_url || body.offerUrl || "").trim();
  if (!targetUrlRaw) {
    return new Response(
      JSON.stringify({ success: false, error: "Field 'url' is required" }),
      { status: 400, headers: { "content-type": "application/json" } }
    );
  }

  let cleanOffer = targetUrlRaw;
  if (!/^https?:\/\//i.test(cleanOffer)) {
    cleanOffer = "https://" + cleanOffer;
  }

  // Determine domain (exclude adspx.com and adswapx.com from shortener domains)
  let chosenDomain = (body.domain || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!chosenDomain || chosenDomain === "adspx.com" || chosenDomain === "adswapx.com") {
    const reqHost = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
    const hostClean = reqHost.split(":")[0].toLowerCase();
    if (
      hostClean &&
      !hostClean.includes("localhost") &&
      !hostClean.includes("127.0.0.1") &&
      hostClean !== "adspx.com" &&
      hostClean !== "adswapx.com"
    ) {
      chosenDomain = hostClean;
    } else {
      chosenDomain = "dovtv.com";
    }
  }

  const title = (body.title || body.notes || "API Short Link").trim().slice(0, 100);
  const rawMode = (body.mode || "search_app").trim().toLowerCase();
  const isShareGoogleMode =
    rawMode === "share_google" || rawMode === "google_share" || rawMode === "token";

  // 3. Delegate to canonical Google Short architecture (enforces quota, token pool, and link limits)
  const { createGoogleShortForUser } = await import("@/lib/google-link.functions");
  let result: any;
  try {
    result = await createGoogleShortForUser(userId, {
      offerUrl: cleanOffer,
      domain: chosenDomain,
      notes: title,
      mode: isShareGoogleMode ? "token" : "fast",
      googleService: isShareGoogleMode ? "share_google" : "search_app",
    });
  } catch (err: any) {
    const errMsg = err?.message || "Failed to generate shortlink";
    const statusCode = /limit|quota|empty|stock/i.test(errMsg) ? 429 : 400;

    try {
      await (supabaseAdmin as any).from("api_request_logs").insert({
        user_id: userId,
        api_key_id: keyRow.id,
        endpoint: "/api/v1/shorten",
        method: "POST",
        status_code: statusCode,
        ip_address: clientIp,
        user_agent: userAgent,
        request_payload: { url: cleanOffer, domain: chosenDomain, mode: rawMode, title },
        response_payload: { success: false, error: errMsg },
      });
    } catch {}

    return new Response(
      JSON.stringify({ success: false, error: errMsg }),
      { status: statusCode, headers: { "content-type": "application/json" } }
    );
  }

  const responseData = {
    success: true,
    data: {
      short_code: result.shortCode,
      short_url: result.destinationShortUrl,
      search_app_url: isShareGoogleMode ? undefined : result.googleUrl,
      google_url: result.googleUrl,
      share_google_url: result.shareGoogleUrl,
      used_pool_token: Boolean(result.usedPoolToken),
      mode: isShareGoogleMode ? "share_google" : "search_app",
      destination_url: cleanOffer,
      domain: chosenDomain,
      title,
      created_at: new Date().toISOString(),
    },
  };

  // 4. Log API Request in public.api_request_logs
  try {
    await (supabaseAdmin as any).from("api_request_logs").insert({
      user_id: userId,
      api_key_id: keyRow.id,
      endpoint: "/api/v1/shorten",
      method: "POST",
      status_code: 200,
      ip_address: clientIp,
      user_agent: userAgent,
      request_payload: {
        url: cleanOffer,
        domain: chosenDomain,
        mode: isShareGoogleMode ? "share_google" : "search_app",
        title,
      },
      response_payload: responseData,
    });
  } catch (logErr) {
    console.error("[api/v1/shorten] Logging error:", logErr);
  }

  return new Response(JSON.stringify(responseData), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}
