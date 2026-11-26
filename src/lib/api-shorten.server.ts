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
          mode: "search_app (optional, default search_app)",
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

  // 3. Generate 6-char Short Code
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  let shortCode = "";
  for (let attempt = 0; attempt < 10; attempt++) {
    shortCode = "";
    for (let i = 0; i < 6; i++) {
      shortCode += chars[Math.floor(Math.random() * chars.length)];
    }
    const { data: existing } = await (supabaseAdmin as any)
      .from("links")
      .select("id")
      .eq("short_code", shortCode)
      .maybeSingle();
    if (!existing) break;
  }

  const title = (body.title || body.notes || "API Short Link").trim().slice(0, 100);

  // 4. Insert link into public.links
  const { data: insertedLink, error: insertErr } = await (supabaseAdmin as any)
    .from("links")
    .insert({
      user_id: userId,
      short_code: shortCode,
      title,
      destination_url: cleanOffer,
      adsterra_url: cleanOffer,
      adsterra_direct_link: cleanOffer,
      custom_domain: chosenDomain,
      status: "active",
      is_active: true,
      is_google_short: true,
    })
    .select("id")
    .single();

  if (insertErr || !insertedLink) {
    console.error("[api/v1/shorten] Insert link error:", insertErr);
    return new Response(
      JSON.stringify({
        success: false,
        error: "Database error creating short link: " + (insertErr?.message || "unknown"),
      }),
      { status: 500, headers: { "content-type": "application/json" } }
    );
  }

  // 5. Build Short URLs
  const destinationShortUrl = `https://${chosenDomain}/${shortCode}`;
  const searchAppFdlUrl = `https://search.app/fdl?link=${encodeURIComponent(destinationShortUrl)}`;
  const searchAppDirectUrl = `https://search.app/?link=${encodeURIComponent(destinationShortUrl)}`;
  const googleShareUrl = `https://www.google.com/share.google?link=${encodeURIComponent(destinationShortUrl)}`;
  const shareGoogleDirect = `https://share.google/?link=${encodeURIComponent(destinationShortUrl)}`;

  const mode = (body.mode || "search_app").trim().toLowerCase();
  const primaryGoogleUrl = mode === "google_share" ? googleShareUrl : searchAppFdlUrl;

  // Record in public.google_shorts
  try {
    await (supabaseAdmin as any).from("google_shorts").insert({
      user_id: userId,
      link_id: insertedLink.id,
      short_code: shortCode,
      domain: chosenDomain,
      destination_url: cleanOffer,
      google_url: primaryGoogleUrl,
      share_google_url: searchAppDirectUrl,
      title,
    });
  } catch (gsErr) {
    console.warn("[api/v1/shorten] google_shorts insert note:", gsErr);
  }

  const responseData = {
    success: true,
    data: {
      short_code: shortCode,
      short_url: destinationShortUrl,
      search_app_url: searchAppFdlUrl,
      google_url: primaryGoogleUrl,
      share_google_url: shareGoogleDirect,
      destination_url: cleanOffer,
      domain: chosenDomain,
      title,
      created_at: new Date().toISOString(),
    },
  };

  // 6. Log API Request in public.api_request_logs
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
        mode,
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
