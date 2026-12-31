import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { redisGet, redisSet, redisDel } from "@/lib/redis-cache.server";

async function fetchAllRows<T = any>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  pageSize = 1000,
): Promise<T[]> {
  const all: T[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await buildQuery(offset, offset + pageSize - 1);
    if (error) throw new Error(error.message || "Query failed");
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden");
}

type PackageQuota = {
  slug: string;
  click_quota: number | null;
  link_limit: number | null;
};

async function applyPackageToProfileIds(userIds: string[], pkg: any) {
  const ids = [...new Set(userIds)];
  const now = new Date();
  const resetAt = now.toISOString();
  const isFree = pkg.slug === "free";
  const durationMonths = Number(pkg.duration_months ?? (pkg.slug === "premium_12m" ? 12 : pkg.slug === "premium_6m" ? 6 : 1));

  for (const id of ids) {
    const baseDate = new Date();
    const months = isFree ? 0 : Math.max(1, durationMonths);
    const expiryDate = isFree ? null : new Date(baseDate.setMonth(baseDate.getMonth() + months)).toISOString();

    const update = {
      plan_slug: pkg.slug,
      click_quota: pkg.click_quota ?? null,
      link_limit: pkg.slug === "lifetime" || pkg.slug === "unlimited" ? null : pkg.link_limit !== undefined && pkg.link_limit !== null ? Number(pkg.link_limit) : isFree ? 5 : pkg.slug === "premium_12m" ? 100 : pkg.slug === "premium_6m" ? 50 : 10,
      can_withdraw: !isFree,
      plan_started_at: isFree ? null : resetAt,
      premium_until: expiryDate,
      plan_expires_at: expiryDate,
    };

    const { error } = await supabaseAdmin
      .from("profiles")
      .update(update as any)
      .eq("id", id);
    if (error) throw new Error(error.message);

    if (!isFree) {
      await supabaseAdmin
        .from("upgrade_requests")
        .update({ status: "paid", updated_at: resetAt } as any)
        .eq("user_id", id)
        .eq("status", "pending");
    }
  }
}

export type AdminStatsResult = {
  users: number;
  links: number;
  active_links: number;
  clicks: number;
  pending: number;
  ours: number;
  offer: number;
  bots: number;
  today_total: number;
  today_ours: number;
  banned_users: number;
  mrr_30d: number;
  total_revenue: number;
  premium_users: number;
  premium_1m_count: number;
  premium_6m_count: number;
  premium_12m_count: number;
};

export const adminStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminStatsResult> => {
    await assertAdmin(context.userId);

    const cacheKey = "admin:stats:cache:v4";
    const cached = await redisGet<AdminStatsResult>(cacheKey);
    if (cached) return cached;

    // Fast platform stats RPC (<1.5s execution, covers all 2,416+ links and lifetime data)
    try {
      const { data: statsRow, error: statsErr } = await (supabaseAdmin as any).rpc(
        "admin_get_platform_stats"
      );

      if (statsRow && !statsErr) {
        const s = statsRow as any;
        const result: AdminStatsResult = {
          users: Number(s.users || 0),
          links: Number(s.links || 0),
          active_links: Number(s.active_links || 0),
          clicks: Number(s.clicks || 0),
          pending: Number(s.pending || 0),
          ours: Number(s.ours || 0),
          offer: Number(s.offer || 0),
          bots: Number(s.bots || 0),
          today_total: Number(s.today_total || 0),
          today_ours: Number(s.today_ours || 0),
          banned_users: Number(s.banned_users || 0),
          mrr_30d: Number(s.mrr_30d || 0),
          total_revenue: Number(s.total_revenue || 0),
          premium_users: Number(s.premium_users || 0),
          premium_1m_count: Number(s.premium_1m_count || 0),
          premium_6m_count: Number(s.premium_6m_count || 0),
          premium_12m_count: Number(s.premium_12m_count || 0),
        };
        void redisSet(cacheKey, result, 60_000);
        return result;
      }
      if (statsErr) console.warn("[adminStats] admin_get_platform_stats failed, using fallback:", statsErr.message);
    } catch (e: any) {
      console.warn("[adminStats] admin_get_platform_stats exception, using fallback:", e.message);
    }

    // Use UTC midnight for Today stats to be accurate
    const now = new Date();
    const todayISO = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    ).toISOString();

    const [
      { count: users },
      { count: links },
      { data: globalClicks },
      { count: pending },
      { count: bannedUsers },
      { count: activeLinks },
      { count: todayTotal, error: todayTotalErr },
      { count: todayOursRaw, error: todayOursErr },
    ] = await Promise.all([
      supabaseAdmin.from("profiles").select("*", { count: "exact", head: true }),
      supabaseAdmin.from("links").select("*", { count: "exact", head: true }),
      fetchAllRows((from, to) =>
        supabaseAdmin
          .from("links")
          .select("clicks_count, lifetime_clicks, ours_clicks_count, offer_clicks_count, bot_clicks_count, lifetime_bot_clicks, human_clicks_count")
          .range(from, to),
      ).then((data) => ({ data })),
      supabaseAdmin
        .from("upgrade_requests")
        .select("*", { count: "exact", head: true })
        .eq("status", "pending"),
      supabaseAdmin
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .eq("is_banned", true),
      supabaseAdmin.from("links").select("*", { count: "exact", head: true }).eq("is_active", true),
      supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .gte("created_at", todayISO),
      supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .eq("routed_to", "ours")
        .gte("created_at", todayISO),
    ]);

    if (todayTotalErr)
      console.error("[adminStats] today_total count failed:", todayTotalErr.message);
    if (todayOursErr) console.error("[adminStats] today_ours count failed:", todayOursErr.message);

    // The routed_to='ours' count is unindexed and can time out on high-traffic
    // days, which silently rendered "Today ours = 0". Fall back to the
    // pre-aggregated timeseries RPC so the card stays accurate.
    let todayOurs = todayOursRaw ?? 0;
    if (todayOursErr || todayOursRaw === null || (todayOurs === 0 && (todayTotal ?? 0) > 0)) {
      const { data: series, error: seriesErr } = await supabaseAdmin.rpc(
        "admin_clicks_timeseries" as never,
        { _days: 1 } as never,
      );
      if (seriesErr) {
        console.error("[adminStats] today_ours fallback failed:", seriesErr.message);
      } else {
        const rows = (series ?? []) as Array<{ date: string; ours: number }>;
        const todayKey = todayISO.slice(0, 10);
        const row =
          rows.find((r) => String(r.date).slice(0, 10) === todayKey) ?? rows[rows.length - 1];
        if (row && Number(row.ours) > 0) todayOurs = Number(row.ours);
      }
    }

    const globalClicksData = globalClicks ?? [];

    // Aggregating human clicks from the links table summary (weekly + archived lifetime)
    const humansTotalFromLinks = globalClicksData.reduce(
      (s, l: any) =>
        s +
        Math.max(Number(l.clicks_count) || 0, Number(l.human_clicks_count) || 0) +
        (Number(l.lifetime_clicks) || 0),
      0,
    );
    const oursTotalFromLinks = globalClicksData.reduce(
      (s, l: any) => s + (Number(l.ours_clicks_count) || 0),
      0,
    );
    const botsTotalFromLinks = globalClicksData.reduce(
      (s, l: any) => s + (Number(l.bot_clicks_count) || 0) + (Number(l.lifetime_bot_clicks) || 0),
      0,
    );
    const offerTotalFromLinks = globalClicksData.reduce(
      (s, l: any) => s + (Number(l.offer_clicks_count) || 0),
      0,
    );

    // EMERGENCY FALLBACK: If link summary is 0 but we know there are clicks, query the clicks table directly
    // This solves the issue if the linking columns like 'ours_clicks_count' haven't updated yet.
    let humansTotal = humansTotalFromLinks;
    let oursTotal = oursTotalFromLinks;
    let botsTotal = botsTotalFromLinks;
    let offerTotal = offerTotalFromLinks;

    if (humansTotal === 0) {
      const { count: absoluteTotal } = await supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .eq("is_bot", false);
      const { count: absoluteOurs } = await supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .eq("is_bot", false)
        .eq("routed_to", "ours");
      const { count: absoluteBots } = await supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .eq("is_bot", true);

      if ((absoluteTotal ?? 0) > 0) {
        humansTotal = absoluteTotal ?? 0;
        oursTotal = absoluteOurs ?? 0;
        botsTotal = absoluteBots ?? 0;
        offerTotal = (absoluteTotal ?? 0) - (absoluteOurs ?? 0);
      }
    }

    const monthISO = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const [{ data: paidRows }, { data: allPaid }, { data: activePremiumProfiles }] = await Promise.all([
      supabaseAdmin
        .from("upgrade_requests")
        .select("amount")
        .or("status.eq.paid,status.eq.completed,status.eq.success,status.eq.finished")
        .gte("created_at", monthISO),
      supabaseAdmin
        .from("upgrade_requests")
        .select("amount")
        .or("status.eq.paid,status.eq.completed,status.eq.success,status.eq.finished"),
      supabaseAdmin
        .from("profiles")
        .select("id, email, plan_slug, plan_expires_at, premium_until")
        .neq("plan_slug", "free"),
    ]);

    const mrr = (paidRows ?? []).reduce((s, r: any) => s + Number(r.amount || 0), 0);
    const totalRevenue = (allPaid ?? []).reduce((s, r: any) => s + Number(r.amount || 0), 0);

    const nowMs = Date.now();
    const activeSubs = (activePremiumProfiles ?? []).filter((p: any) => {
      if (!p.plan_slug || p.plan_slug === "free") return false;
      if (String(p.email || "").toLowerCase() === "admin@adspx.com") return false;
      const exp = p.plan_expires_at || p.premium_until;
      if (exp && new Date(exp).getTime() < nowMs) return false;
      return true;
    });

    const premium1mCount = activeSubs.filter((p: any) => p.plan_slug === "premium_1m").length;
    const premium6mCount = activeSubs.filter((p: any) => p.plan_slug === "premium_6m").length;
    const premium12mCount = activeSubs.filter((p: any) => p.plan_slug === "premium_12m").length;

    const result = {
      users: users ?? 0,
      links: links ?? 0,
      active_links: activeLinks ?? 0,
      clicks: humansTotal,
      pending: pending ?? 0,
      ours: oursTotal,
      offer: offerTotal,
      bots: botsTotal,
      today_total: todayTotal ?? 0,
      today_ours: todayOurs ?? 0,
      banned_users: bannedUsers ?? 0,
      mrr_30d: mrr,
      total_revenue: totalRevenue,
      premium_users: activeSubs.length,
      premium_1m_count: premium1mCount,
      premium_6m_count: premium6mCount,
      premium_12m_count: premium12mCount,
    };
    void redisSet(cacheKey, result, 30_000);
    return result;
  });

export const adminClicksTimeseries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const cacheKey = "admin:timeseries:14d";
    const cached = await redisGet<Array<{
      date: string;
      total: number;
      ours: number;
      offer: number;
      bots: number;
    }>>(cacheKey);
    if (cached) return cached;

    const { data, error } = await supabaseAdmin.rpc(
      "admin_clicks_timeseries" as never,
      { _days: 14 } as never,
    );
    if (error) throw new Error(error.message);
    const res = (data ?? []) as Array<{
      date: string;
      total: number;
      ours: number;
      offer: number;
      bots: number;
    }>;
    void redisSet(cacheKey, res, 300_000);
    return res;
  });

export const adminTopCountries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const cacheKey = "admin:top_countries:7d";
    const cached = await redisGet<Array<{ country: string; count: number }>>(cacheKey);
    if (cached) return cached;

    const { data, error } = await supabaseAdmin.rpc(
      "admin_top_countries" as never,
      { _days: 7, _limit: 12 } as never,
    );
    if (error) throw new Error(error.message);
    const res = (data ?? []) as Array<{ country: string; count: number }>;
    void redisSet(cacheKey, res, 300_000);
    return res;
  });

async function getCachedUsersDailyTraffic(): Promise<any[]> {
  const cacheKey = "admin:users_daily_traffic:v1";
  const cached = await redisGet<any[]>(cacheKey);
  if (cached) return cached;
  const { data } = await supabaseAdmin.rpc("admin_users_daily_traffic" as never);
  const rows = (data ?? []) as any[];
  void redisSet(cacheKey, rows, 60_000);
  return rows;
}

export const adminTopUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const [{ data: links }, dailyStats] = await Promise.all([
      fetchAllRows((from, to) =>
        supabaseAdmin
          .from("links")
          .select("user_id, clicks_count, lifetime_clicks, bot_clicks_count, lifetime_bot_clicks, ours_clicks_count, human_clicks_count")
          .order("id", { ascending: true })
          .range(from, to),
      ).then((data) => ({ data })),
      getCachedUsersDailyTraffic(),
    ]);

    const dailyMap: Record<string, { today_clicks: number; today_human: number; today_ours: number; today_bots: number }> = {};
    (dailyStats ?? []).forEach((d: any) => {
      dailyMap[d.user_id] = {
        today_clicks: Number(d.today_clicks || 0),
        today_human: Number(d.today_human || 0),
        today_ours: Number(d.today_ours || 0),
        today_bots: Number(d.today_bots || 0),
      };
    });

    const totals: Record<string, { humans: number; bots: number; ours: number }> = {};
    (links ?? []).forEach((l: any) => {
      if (!l.user_id) return;
      const t = (totals[l.user_id] ||= { humans: 0, bots: 0, ours: 0 });
      const human = (Number((l as any).lifetime_clicks) || 0) + (Number(l.clicks_count) || 0);
      const bots = (Number((l as any).lifetime_bot_clicks) || 0) + (Number(l.bot_clicks_count) || 0);
      t.humans += human;
      t.bots += bots;
      t.ours += Number(l.ours_clicks_count) || 0;
    });

    const userIdsWithTraffic = Array.from(new Set([...Object.keys(totals), ...Object.keys(dailyMap)]));
    const topIds = userIdsWithTraffic
      .sort((a, b) => (dailyMap[b]?.today_clicks || 0) - (dailyMap[a]?.today_clicks || 0) || (totals[b]?.humans || 0) - (totals[a]?.humans || 0))
      .slice(0, 15);

    if (topIds.length === 0) return [];
    const { data: profs } = await supabaseAdmin
      .from("profiles")
      .select("id, email, plan_slug")
      .in("id", topIds);

    return topIds.map((id) => {
      const p = (profs ?? []).find((x: any) => x.id === id) || {
        id,
        email: "(unknown)",
        plan_slug: null,
      };
      const d = dailyMap[id] || { today_clicks: 0, today_human: 0, today_ours: 0, today_bots: 0 };
      return {
        ...p,
        clicks_used: totals[id]?.humans || 0,
        today_clicks: d.today_clicks,
        today_human: d.today_human,
        today_ours: d.today_ours,
        bot_clicks: totals[id]?.bots || d.today_bots,
        ours_clicks: totals[id]?.ours || d.today_ours,
      };
    });
  });

export const adminRevenueTimeseries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ days: z.number().optional().default(30) }).parse(d))
  .handler(async ({ data: input, context }) => {
    await assertAdmin(context.userId);
    const days = input.days;
    const fromISO = new Date(Date.now() - days * 86_400_000).toISOString();

    // Updated to include all success statuses
    const { data } = await supabaseAdmin
      .from("upgrade_requests")
      .select("created_at, amount, status")
      .gte("created_at", fromISO)
      .or("status.eq.paid,status.eq.completed,status.eq.success,status.eq.finished");

    const buckets: Record<string, { date: string; revenue: number; count: number }> = {};
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      buckets[d] = { date: d, revenue: 0, count: 0 };
    }

    (data ?? []).forEach((r: any) => {
      const d = (r.created_at as string).slice(0, 10);
      if (!buckets[d]) return;
      buckets[d].revenue += Number(r.amount || 0);
      buckets[d].count++;
    });
    return Object.values(buckets);
  });

export const adminListUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const [data, linkRows, gsRows, dailyStats] = await Promise.all([
      fetchAllRows((from, to) =>
        supabaseAdmin
          .from("profiles")
          .select("*")
          .order("created_at", { ascending: false })
          .range(from, to),
      ),
      fetchAllRows((from, to) =>
        supabaseAdmin
          .from("links")
          .select("user_id, short_code, destination_url, adsterra_url, safe_url, ours_clicks_count, created_at")
          .order("id", { ascending: true })
          .range(from, to),
      ),
      fetchAllRows((from, to) =>
        (supabaseAdmin as any)
          .from("google_shorts")
          .select("user_id, short_code, destination_url, google_url, share_google_url, title")
          .order("id", { ascending: true })
          .range(from, to),
      ),
      getCachedUsersDailyTraffic(),
    ]);

    const oursByUser: Record<string, number> = {};
    const linkCodesByUser: Record<string, string[]> = {};
    const searchUrlsByUser: Record<string, string[]> = {};
    const linksTodayByUser: Record<string, number> = {};
    const todayUTC = new Date().toISOString().slice(0, 10);

    (linkRows ?? []).forEach((l: any) => {
      if (!l.user_id) return;
      oursByUser[l.user_id] = (oursByUser[l.user_id] ?? 0) + (l.ours_clicks_count ?? 0);

      if (l.created_at && String(l.created_at).slice(0, 10) === todayUTC) {
        linksTodayByUser[l.user_id] = (linksTodayByUser[l.user_id] ?? 0) + 1;
      }

      const codes = (linkCodesByUser[l.user_id] ||= []);
      if (l.short_code && !codes.includes(l.short_code)) {
        codes.push(l.short_code);
      }

      const urls = (searchUrlsByUser[l.user_id] ||= []);
      if (l.short_code && !urls.includes(l.short_code)) urls.push(l.short_code);
      if (l.destination_url && !urls.includes(l.destination_url)) urls.push(l.destination_url);
      if (l.adsterra_url && !urls.includes(l.adsterra_url)) urls.push(l.adsterra_url);
      if (l.safe_url && !urls.includes(l.safe_url)) urls.push(l.safe_url);
    });

    (gsRows ?? []).forEach((g: any) => {
      if (!g.user_id) return;
      const codes = (linkCodesByUser[g.user_id] ||= []);
      if (g.short_code && !codes.includes(g.short_code)) codes.push(g.short_code);

      const urls = (searchUrlsByUser[g.user_id] ||= []);
      if (g.short_code && !urls.includes(g.short_code)) urls.push(g.short_code);
      if (g.destination_url && !urls.includes(g.destination_url)) urls.push(g.destination_url);
      if (g.google_url && !urls.includes(g.google_url)) urls.push(g.google_url);
      if (g.share_google_url && !urls.includes(g.share_google_url)) urls.push(g.share_google_url);
      if (g.title && !urls.includes(g.title)) urls.push(g.title);
    });

    const dailyTrafficMap: Record<string, { today_clicks: number; today_human: number; today_offer: number; today_ours: number; today_bots: number }> = {};
    (dailyStats ?? []).forEach((d: any) => {
      dailyTrafficMap[d.user_id] = {
        today_clicks: Number(d.today_clicks || 0),
        today_human: Number(d.today_human || 0),
        today_offer: Number(d.today_offer || 0),
        today_ours: Number(d.today_ours || 0),
        today_bots: Number(d.today_bots || 0),
      };
    });

    return (data ?? []).map((u: any) => {
      const plan = String(u.plan_slug ?? "free").toLowerCase();
      const isFree = plan === "free" || plan === "";
      const defaultLimit =
        plan === "lifetime" || plan === "unlimited"
          ? 1_000_000
          : plan === "premium_12m"
            ? 100
            : plan === "premium_6m"
              ? 50
              : isFree
                ? 5
                : 10;
      const linkLimit = u.link_limit !== null && u.link_limit !== undefined
        ? Number(u.link_limit)
        : defaultLimit;
      const planExpiresAt = u.plan_expires_at || u.premium_until || null;
      const daily = dailyTrafficMap[u.id] || { today_clicks: 0, today_human: 0, today_offer: 0, today_ours: 0, today_bots: 0 };
      const linksToday = linksTodayByUser[u.id] ?? 0;

      return {
        ...u,
        plan_expires_at: planExpiresAt,
        link_limit: linkLimit,
        ours_clicks: oursByUser[u.id] ?? 0,
        link_codes: linkCodesByUser[u.id] ?? [],
        searchable_urls: (searchUrlsByUser[u.id] ?? []).slice(0, 100).join(" "),
        links_created_today: linksToday,
        today_clicks: daily.today_clicks,
        today_human: daily.today_human,
        today_offer: daily.today_offer,
        today_ours: daily.today_ours,
        today_bots: daily.today_bots,
      };
    });
  });

export const adminToggleBulkApproval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), approved: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ bulk_links_approved: data.approved } as any)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true, id: data.id, bulk_links_approved: data.approved };
  });

export const adminBanUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), is_banned: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ is_banned: data.is_banned } as any)
      .eq("id", data.id);
    if (error) throw new Error(error.message);

    // Update user links: mark as banned so traffic redirects 100% to our platform offer
    const { data: userLinks } = await supabaseAdmin
      .from("links")
      .select("short_code")
      .eq("user_id", data.id);

    await supabaseAdmin
      .from("links")
      .update({
        status: data.is_banned ? "banned" : "active",
        is_active: true,
        updated_at: new Date().toISOString(),
      } as any)
      .eq("user_id", data.id);

    if (userLinks && userLinks.length > 0) {
      const { invalidateLinkCache } = await import("@/lib/link-cache.server");
      for (const link of userLinks) {
        if (link.short_code) await invalidateLinkCache(link.short_code);
      }
    }

    return { ok: true };
  });

export const adminBulkBan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(500), is_banned: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ is_banned: data.is_banned } as any)
      .in("id", data.ids);
    if (error) throw new Error(error.message);

    // Update their links in bulk
    const { data: userLinks } = await supabaseAdmin
      .from("links")
      .select("short_code")
      .in("user_id", data.ids);

    await supabaseAdmin
      .from("links")
      .update({
        status: data.is_banned ? "banned" : "active",
        is_active: true,
        updated_at: new Date().toISOString(),
      } as any)
      .in("user_id", data.ids);

    if (userLinks && userLinks.length > 0) {
      const { invalidateLinkCache } = await import("@/lib/link-cache.server");
      for (const link of userLinks) {
        if (link.short_code) await invalidateLinkCache(link.short_code);
      }
    }

    return { ok: true, updated: data.ids.length };
  });

export const adminResetUserQuota = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ids: z.array(z.string().uuid()).min(1).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ clicks_used: 0, clicks_period_start: new Date().toISOString() } as any)
      .in("id", data.ids);
    if (error) throw new Error(error.message);
    return { ok: true, updated: data.ids.length };
  });

export const adminBulkSetPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        ids: z.array(z.string().uuid()).min(1).max(500),
        package_slug: z.string().min(1).max(64),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: pkg } = await supabaseAdmin
      .from("packages")
      .select("*")
      .eq("slug", data.package_slug)
      .maybeSingle();
    if (!pkg) throw new Error("Package not found");
    await applyPackageToProfileIds(data.ids, pkg);
    return { ok: true, updated: data.ids.length };
  });

// Repair paid-plan quota drift without applying/renewing a package. The expected
// quota is derived from successful payments in the current plan cycle, so this
// operation is idempotent: clicking it repeatedly cannot add quota or plan days.
export const adminFixUnlimitedMonthly = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);

    const [
      { data: packages, error: pkgErr },
      { data: profiles, error: profileErr },
      { data: paidOrders, error: orderErr },
    ] = await Promise.all([
      supabaseAdmin.from("packages").select("slug, click_quota, link_limit"),
      supabaseAdmin
        .from("profiles")
        .select("id, plan_slug, plan_started_at, plan_expires_at, click_quota, link_limit")
        .neq("plan_slug", "free"),
      supabaseAdmin
        .from("upgrade_requests")
        .select("user_id, package_slug, status, created_at")
        .in("status", ["paid", "completed", "success", "finished"]),
    ]);
    if (pkgErr) throw new Error(pkgErr.message);
    if (profileErr) throw new Error(profileErr.message);
    if (orderErr) throw new Error(orderErr.message);

    const packageMap = new Map((packages ?? []).map((pkg: any) => [pkg.slug, pkg]));
    const ordersByUser = new Map<string, any[]>();
    for (const order of paidOrders ?? []) {
      const list = ordersByUser.get((order as any).user_id) ?? [];
      list.push(order);
      ordersByUser.set((order as any).user_id, list);
    }

    let fixed = 0;
    for (const profile of profiles ?? []) {
      const pkg = packageMap.get((profile as any).plan_slug) as any;
      if (!pkg) continue;

      const isUnlimited =
        pkg.slug === "lifetime" || pkg.slug === "unlimited" || pkg.click_quota == null;
      const startedMs = (profile as any).plan_started_at
        ? Date.parse((profile as any).plan_started_at)
        : Number.NaN;
      // Invoice rows are created shortly before plan_started_at is written by
      // the paid callback. Include a 24-hour margin so the first payment in the
      // current cycle is not accidentally excluded.
      const cycleCutoff = Number.isNaN(startedMs)
        ? Number.NEGATIVE_INFINITY
        : startedMs - 86_400_000;
      const successfulPayments = (ordersByUser.get((profile as any).id) ?? []).filter(
        (order: any) =>
          order.package_slug === pkg.slug && Date.parse(order.created_at) >= cycleCutoff,
      ).length;
      const entitledPeriods = Math.max(1, successfulPayments);
      const expectedClickQuota = isUnlimited ? null : Number(pkg.click_quota) * entitledPeriods;
      const expectedLinkLimit = isUnlimited ? null : pkg.link_limit;
      const expectedExpiry = isUnlimited
        ? null
        : Number.isNaN(startedMs)
          ? (profile as any).plan_expires_at
          : new Date(startedMs + entitledPeriods * 30 * 86_400_000).toISOString();
      const expiryMatches = isUnlimited
        ? (profile as any).plan_expires_at == null
        : Number.isNaN(startedMs) ||
          Date.parse((profile as any).plan_expires_at) === Date.parse(expectedExpiry);

      if (
        (profile as any).click_quota === expectedClickQuota &&
        (profile as any).link_limit === expectedLinkLimit &&
        expiryMatches
      )
        continue;

      const { error } = await supabaseAdmin
        .from("profiles")
        .update({
          click_quota: expectedClickQuota,
          link_limit: expectedLinkLimit,
          plan_expires_at: expectedExpiry,
        } as any)
        .eq("id", (profile as any).id);
      if (error) throw new Error(error.message);
      fixed++;
    }

    return { ok: true, fixed, scanned: profiles?.length ?? 0 };
  });

export const adminUserDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const [{ data: profile }, { data: links }, { data: payments }] = await Promise.all([
      supabaseAdmin.from("profiles").select("*").eq("id", data.id).maybeSingle(),
      supabaseAdmin
        .from("links")
        .select("*")
        .eq("user_id", data.id)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("upgrade_requests")
        .select("*")
        .eq("user_id", data.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    const linkIds = (links ?? []).map((l: any) => l.id);
    let trend: { date: string; clicks: number; bots: number }[] = [];
    if (linkIds.length) {
      const { data: trendData } = await supabaseAdmin.rpc(
        "admin_user_trend" as never,
        { _user_id: data.id, _days: 7 } as never,
      );
      trend = (trendData ?? []) as Array<{ date: string; clicks: number; bots: number }>;
    }

    return { profile, links: links ?? [], payments: payments ?? [], trend };
  });

export const adminSetUserPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ user_id: z.string().uuid(), package_slug: z.string().min(1).max(64) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    let { data: pkg } = await supabaseAdmin
      .from("packages")
      .select("*")
      .eq("slug", data.package_slug)
      .maybeSingle();

    if (!pkg) {
      const is12m = data.package_slug === "premium_12m";
      const is6m = data.package_slug === "premium_6m";
      const isFree = data.package_slug === "free";
      pkg = {
        slug: data.package_slug,
        duration_months: isFree ? 0 : is12m ? 12 : is6m ? 6 : 1,
        link_limit: data.package_slug === "lifetime" || data.package_slug === "unlimited" ? null : isFree ? 5 : is12m ? 100 : is6m ? 50 : 10,
        click_quota: null,
        price_usd: isFree ? 0 : is12m ? 100 : is6m ? 60 : 10,
      } as any;
    }

    await applyPackageToProfileIds([data.user_id], pkg);
    return { ok: true };
  });

export const adminSetUserLinkLimit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        user_id: z.string().uuid(),
        link_limit: z.number().int().min(0).max(10_000_000).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({
        link_limit: data.link_limit,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.user_id);

    if (error) throw new Error(error.message);
    return { ok: true, user_id: data.user_id, link_limit: data.link_limit };
  });

export const adminBulkSetLinkLimit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        user_ids: z.array(z.string().uuid()).min(1),
        link_limit: z.number().int().min(0).max(10_000_000).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({
        link_limit: data.link_limit,
        updated_at: new Date().toISOString(),
      })
      .in("id", data.user_ids);

    if (error) throw new Error(error.message);
    return { ok: true, count: data.user_ids.length, link_limit: data.link_limit };
  });

export const adminListPackages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("packages")
      .select("*")
      .eq("is_active", true)
      .order("sort_order");
    if (error) throw new Error(error.message);
    const list = (data ?? []) as any[];
    if (list.length === 0 || !list.some((p) => p.slug === "premium_1m" || p.slug === "premium_6m" || p.slug === "premium_12m")) {
      return [
        { id: "pkg-free", slug: "free", name: "Free Plan", price_usd: 0, duration_months: 0, link_limit: 50, click_quota: null, is_premium: false, can_withdraw: false, sort_order: 0 },
        { id: "pkg-1m", slug: "premium_1m", name: "Premium — 1 Month", price_usd: 10, duration_months: 1, link_limit: 1000000, click_quota: null, is_premium: true, can_withdraw: true, sort_order: 1 },
        { id: "pkg-6m", slug: "premium_6m", name: "Premium — 6 Months", price_usd: 60, duration_months: 6, link_limit: 1000000, click_quota: null, is_premium: true, can_withdraw: true, sort_order: 2 },
        { id: "pkg-12m", slug: "premium_12m", name: "Premium — 12 Months", price_usd: 100, duration_months: 12, link_limit: 1000000, click_quota: null, is_premium: true, can_withdraw: true, sort_order: 3 }
      ];
    }
    return list;
  });

export const adminListAllPackages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin.from("packages").select("*").order("sort_order");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminUpsertPackage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid().optional(),
        slug: z
          .string()
          .min(1)
          .max(64)
          .regex(/^[a-z0-9_-]+$/),
        name: z.string().min(1).max(120),
        price_usd: z.number().min(0).max(100000),
        click_quota: z.number().int().min(0).nullable(),
        link_limit: z.number().int().min(0).nullable(),
        sort_order: z.number().int().min(0).max(1000),
        is_active: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const payload: any = {
      slug: data.slug,
      name: data.name,
      price_usd: data.price_usd,
      price_monthly: data.price_usd,
      click_quota: data.click_quota,
      link_limit: data.link_limit,
      sort_order: data.sort_order,
      is_active: data.is_active,
    };

    if (data.id) {
      const { error } = await supabaseAdmin.from("packages").update(payload).eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("packages").insert(payload);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const adminDeletePackage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("packages").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListUpgradeRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);

    const { data, error } = await supabaseAdmin
      .from("upgrade_requests")
      .select(
        "id, user_id, package_slug, amount, status, tx_hash, admin_note, payment_id, created_at, updated_at",
      )
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    const ids = Array.from(new Set((data ?? []).map((r: any) => r.user_id)));
    let profMap: Record<string, { email: string; full_name?: string; plan_slug: string; premium_until: string | null }> = {};
    if (ids.length > 0) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("id, email, full_name, plan_slug, premium_until")
        .in("id", ids);
      profMap = Object.fromEntries(
        (profs ?? []).map((p: any) => [
          p.id,
          {
            email: p.email ?? "",
            full_name: p.full_name ?? "",
            plan_slug: p.plan_slug ?? "free",
            premium_until: p.premium_until ?? null,
          },
        ]),
      );
    }

    const rows = (data ?? []).map((r: any) => {
      const prof = profMap[r.user_id];
      const isPaid =
        r.status === "paid" ||
        r.status === "completed" ||
        r.status === "success" ||
        r.status === "finished";

      const effectiveStatus = isPaid ? "paid" : r.status;

      return {
        ...r,
        status: effectiveStatus,
        email: prof?.email ?? "",
        user_email: prof?.email ?? "",
        user_name: prof?.full_name ?? "",
        current_plan: prof?.plan_slug ?? "free",
      };
    });

    return rows;
  });

export const adminDecideUpgradeRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ id: z.string().uuid(), decision: z.enum(["approve", "reject"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: req, error: rErr } = await supabaseAdmin
      .from("upgrade_requests")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (rErr || !req) throw new Error("Request not found");

    if (data.decision === "reject") {
      const { error } = await supabaseAdmin
        .from("upgrade_requests")
        .update({ status: "rejected", updated_at: new Date().toISOString() } as any)
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    let { data: pkg } = await supabaseAdmin
      .from("packages")
      .select("*")
      .eq("slug", req.package_slug)
      .maybeSingle();

    if (!pkg) {
      pkg = {
        slug: req.package_slug,
        duration_months: req.package_slug === "premium_12m" ? 12 : req.package_slug === "premium_6m" ? 6 : 1,
        link_limit: 1000000,
        click_quota: null,
        price_usd: req.package_slug === "premium_12m" ? 100 : req.package_slug === "premium_6m" ? 60 : 10,
      } as any;
    }

    const { error: uErr } = await supabaseAdmin
      .from("upgrade_requests")
      .update({ status: "paid", updated_at: new Date().toISOString() } as any)
      .eq("id", data.id);
    if (uErr) throw new Error(uErr.message);

    await applyPackageToProfileIds([req.user_id], pkg);

    return { ok: true };
  });

export const adminListLinks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const [profilesData, linksData, gsData] = await Promise.all([
      fetchAllRows((from, to) => supabaseAdmin.from("profiles").select("id, email").order("id", { ascending: true }).range(from, to)),
      fetchAllRows((from, to) => supabaseAdmin.from("links").select("*").order("created_at", { ascending: false }).range(from, to)),
      fetchAllRows((from, to) => (supabaseAdmin as any).from("google_shorts").select("link_id, short_code, google_url, share_google_url, domain").order("id", { ascending: true }).range(from, to)),
    ]);
    const profilesRes = { data: profilesData };
    const linksRes = { data: linksData };
    const gsRes = { data: gsData };

    const emailMap = Object.fromEntries((profilesRes.data ?? []).map((p: any) => [p.id, p.email]));
    const gsMap: Record<string, any> = {};
    (gsRes.data ?? []).forEach((g: any) => {
      if (g.link_id) gsMap[g.link_id] = g;
      if (g.short_code) gsMap[g.short_code] = g;
    });

    return (linksRes.data ?? []).map((l: any) => {
      const gs = gsMap[l.id] || gsMap[l.short_code];
      const lifetime = Number(l.lifetime_clicks || 0);
      const active = Number(l.clicks_count || 0);
      const lifetimeBot = Number(l.lifetime_bot_clicks || 0);
      const activeBot = Number(l.bot_clicks_count || 0);
      return {
        ...l,
        clicks_count: lifetime + active,
        bot_clicks_count: lifetimeBot + activeBot,
        weekly_clicks_count: active,
        owner_email: emailMap[l.user_id] ?? "unknown",
        google_url: gs?.google_url || null,
        share_google_url: gs?.share_google_url || null,
        is_google_short: Boolean(l.is_google_short || gs),
      };
    });
  });

export const adminToggleLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), is_active: z.boolean() }).parse)
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { data: row, error } = await supabaseAdmin
      .from("links")
      .update({ is_active: data.is_active, status: data.is_active ? "active" : "paused" } as any)
      .eq("id", data.id)
      .select("short_code")
      .maybeSingle();
    if (error) throw new Error(error.message);
    const { invalidateLinkCache } = await import("@/lib/link-cache.server");
    await invalidateLinkCache((row as any)?.short_code);
    return { ok: true };
  });

// Partial update: the Control Panel edits one field at a time (destination only,
// safe URL only, ...). Requiring every field made those edits fail validation.
export const adminUpdateLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      title: z.string().nullable().optional(),
      adsterra_url: z.string().url().optional(),
      safe_url: z.string().url().optional(),
    }).parse,
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const patch: Record<string, unknown> = {};
    if (data.title !== undefined) patch.title = data.title;
    if (data.adsterra_url !== undefined) {
      const cleanUrl = String(data.adsterra_url).trim();
      patch.adsterra_url = cleanUrl;
      // All destination columns kept in sync so EVERY redirect path and cache reader resolves the new URL immediately
      patch.destination_url = cleanUrl;
      patch.adsterra_direct_link = cleanUrl;
    }
    if (data.safe_url !== undefined) {
      patch.safe_url = String(data.safe_url).trim();
    }
    if (Object.keys(patch).length === 0) throw new Error("Nothing to update");

    const { data: row, error } = await supabaseAdmin
      .from("links")
      .update(patch as any)
      .eq("id", data.id)
      .select("short_code")
      .maybeSingle();
    if (error) throw new Error(error.message);

    const { invalidateLinkCache } = await import("@/lib/link-cache.server");
    await invalidateLinkCache((row as any)?.short_code);
    return { ok: true, short_code: (row as any)?.short_code ?? null };
  });

export const adminDeleteLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { data: row } = await supabaseAdmin
      .from("links")
      .select("short_code")
      .eq("id", data.id)
      .maybeSingle();
    const { error } = await supabaseAdmin.from("links").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    const { invalidateLinkCache } = await import("@/lib/link-cache.server");
    await invalidateLinkCache((row as any)?.short_code);
    return { ok: true };
  });

export const adminListBotRules = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("bot_rules")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminUpsertBotRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid().optional(),
      rule_type: z.string(),
      pattern: z.string(),
      label: z.string().nullable(),
      is_active: z.boolean(),
    }).parse,
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    if (data.id) {
      const { error } = await supabaseAdmin.from("bot_rules").update(data).eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("bot_rules").insert(data);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const adminDeleteBotRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("bot_rules").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListCloakingRules = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("cloaking_rules")
      .select("*")
      .order("priority");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminUpsertCloakingRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid().optional(),
      rule_type: z.string(),
      pattern: z.string(),
      label: z.string().nullable(),
      action: z.string(),
      priority: z.number(),
      is_active: z.boolean(),
    }).parse,
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    if (data.id) {
      const { error } = await supabaseAdmin.from("cloaking_rules").update(data).eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("cloaking_rules").insert(data);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const adminDeleteCloakingRule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("cloaking_rules").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListCountryTiers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin.from("country_tiers").select("*").order("tier");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminUpsertCountryTier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ country_code: z.string(), tier: z.number(), country_name: z.string().nullable() })
      .parse,
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("country_tiers").upsert(data);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteCountryTier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ country_code: z.string() }).parse)
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("country_tiers")
      .delete()
      .eq("country_code", data.country_code);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminImpersonate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ user_id: z.string().uuid() }).parse)
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { data: target } = await supabaseAdmin
      .from("profiles")
      .select("*")
      .eq("id", data.user_id)
      .single();
    if (!target) throw new Error("Target user not found");

    // Generate a secure one-time magic link token for the target user
    const { data: linkData, error } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email: target.email!,
    });

    if (error) throw new Error(error.message);

    return {
      hashed_token: linkData.properties.hashed_token,
      target: {
        id: target.id,
        email: target.email || "unknown",
        full_name: target.full_name,
      },
    };
  });

export const adminListErrors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("error_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return { rows: data ?? [] };
  });

export const adminErrorStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("error_logs")
      .select("source, level, is_resolved, created_at");
    if (error) throw new Error(error.message);

    const now = Date.now();
    const last24h = (data ?? []).filter((e) => now - new Date(e.created_at).getTime() < 86400000);
    const bySource: Record<string, number> = {};
    (data ?? []).forEach((e) => (bySource[e.source] = (bySource[e.source] || 0) + 1));

    return {
      total: data?.length || 0,
      open: data?.filter((e) => !e.is_resolved).length || 0,
      last24h: last24h.length,
      bySource,
    };
  });

export const adminResolveError = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), is_resolved: z.boolean() }).parse)
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("error_logs")
      .update({ is_resolved: data.is_resolved } as any)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteError = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("error_logs").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminClearResolvedErrors = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("error_logs").delete().eq("is_resolved", true);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminGetInactiveUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin.rpc("admin_get_inactive_users" as never);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminGetDormantUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ days: z.number().int().min(1).max(365).default(15) }).parse)
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { data: rows, error } = await supabaseAdmin.rpc(
      "admin_get_dormant_users" as never,
      {
        _days: data.days,
      } as never,
    );
    if (error) throw new Error(error.message);
    return (rows ?? []) as Array<{
      id: string;
      email: string;
      created_at: string;
      last_login_at: string | null;
      days_inactive: number;
      links_count: number;
      total_clicks: number;
    }>;
  });

export const adminRunMaintenance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.rpc("maintenance_purge_old_clicks" as never);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Returns counts of rows eligible for purge (for progress bar baseline)
export const adminGetPurgeStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const clicksCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const errorsCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const [{ count: oldClicks }, { count: oldErrors }] = await Promise.all([
      supabaseAdmin
        .from("clicks")
        .select("id", { count: "exact", head: true })
        .lt("created_at", clicksCutoff),
      supabaseAdmin
        .from("error_logs")
        .select("id", { count: "exact", head: true })
        .lt("created_at", errorsCutoff),
    ]);
    return { oldClicks: oldClicks ?? 0, oldErrors: oldErrors ?? 0 };
  });

// Deletes ONE batch of old rows. Client calls in a loop until done=true.
export const adminPurgeBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      target: z.enum(["clicks", "errors"]),
      batchSize: z.number().int().min(100).max(10000).default(2000),
    }).parse,
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const table = data.target === "clicks" ? "clicks" : "error_logs";
    const days = data.target === "clicks" ? 7 : 30;
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const { data: rows, error: selErr } = await supabaseAdmin
      .from(table)
      .select("id")
      .lt("created_at", cutoff)
      .limit(data.batchSize);
    if (selErr) throw new Error(selErr.message);

    const ids = (rows ?? []).map((r: any) => r.id);
    if (ids.length === 0) return { deleted: 0, done: true };

    const { error: delErr } = await supabaseAdmin.from(table).delete().in("id", ids);
    if (delErr) throw new Error(delErr.message);

    return { deleted: ids.length, done: ids.length < data.batchSize };
  });

export const adminDeleteUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ ids: z.array(z.string().uuid()).min(1).max(100) }).parse)
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);

    let deleted = 0;
    const errors: string[] = [];

    for (const id of data.ids) {
      // 1. Wipe dependent rows first (FKs without cascade would block profile/auth delete)
      const linkIds = (
        (await supabaseAdmin.from("links").select("id").eq("user_id", id)).data ?? []
      ).map((l) => l.id as string);
      if (linkIds.length) {
        await supabaseAdmin.from("clicks").delete().in("link_id", linkIds);
      }
      await supabaseAdmin.from("links").delete().eq("user_id", id);
      await supabaseAdmin.from("user_roles").delete().eq("user_id", id);
      await supabaseAdmin.from("upgrade_requests").delete().eq("user_id", id);
      await supabaseAdmin.from("custom_domains").delete().eq("user_id", id);

      // 2. Record in deleted_inactive_accounts so user receives the inactivity notice on login attempt
      try {
        const { data: userData } = await supabaseAdmin.auth.admin.getUserById(id);
        const email = userData?.user?.email;
        if (email) {
          await (supabaseAdmin as any).from("deleted_inactive_accounts").upsert(
            {
              email: email.toLowerCase().trim(),
              user_id: id,
              reason: "inactive_14_days",
              message:
                "Your account has been deleted due to 14 days of inactivity (no login or traffic sent).",
              deleted_at: new Date().toISOString(),
            },
            { onConflict: "email" },
          );
        }
      } catch {
        /* ignore */
      }

      // 3. Delete profile row
      const { error: pErr } = await supabaseAdmin.from("profiles").delete().eq("id", id);
      if (pErr) errors.push(`profile ${id}: ${pErr.message}`);

      // 4. Delete the auth.users row
      const { error: aErr } = await supabaseAdmin.auth.admin.deleteUser(id);
      if (aErr) errors.push(`auth ${id}: ${aErr.message}`);

      if (!pErr && !aErr) deleted++;
    }

    if (errors.length && deleted === 0) {
      throw new Error(errors.slice(0, 3).join(" | "));
    }
    return { ok: errors.length === 0, deleted, failed: errors.length, errors: errors.slice(0, 5) };
  });
export type AdminTrafficSnapshot = {
  total24h: number;
  humans24h: number;
  bots24h: number;
  offer24h: number;
  ours24h: number;
  safe24h: number;
  total1h: number;
  humans1h: number;
  humanPct: number;
  botPct: number;
  offerSuccessPct: number;
  fbCrawlerBlocked: number;
  topBotReasons: Array<{ key: string; count: number }>;
};

// ===== Mini-dashboard for Control Panel — last 24h live stats =====
export const adminTrafficSnapshot = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminTrafficSnapshot> => {
    await assertAdmin(context.userId);
    const cacheKey = "admin:traffic_snapshot:24h:v2";
    const cached = await redisGet<AdminTrafficSnapshot>(cacheKey);
    if (cached) return cached;

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const since1h = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    const [
      { count: total24h },
      { count: humans24h },
      { count: bots24h },
      { count: offer24h },
      { count: ours24h },
      { count: safe24h },
      { count: total1h },
      { count: humans1h },
      { data: reasonsData },
      { data: fbBlockedData },
    ] = await Promise.all([
      supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .gte("created_at", since),
      supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .gte("created_at", since)
        .eq("is_bot", false),
      supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .gte("created_at", since)
        .eq("is_bot", true),
      supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .gte("created_at", since)
        .eq("routed_to", "offer")
        .eq("is_bot", false),
      supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .gte("created_at", since)
        .eq("routed_to", "ours")
        .eq("is_bot", false),
      supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .gte("created_at", since)
        .in("routed_to", ["safe", "fb-article"]),
      supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .gte("created_at", since1h),
      supabaseAdmin
        .from("clicks")
        .select("*", { count: "exact", head: true })
        .gte("created_at", since1h)
        .eq("is_bot", false),
      supabaseAdmin.rpc("admin_bot_reasons" as never, { _hours: 24, _limit: 6 } as never),
      supabaseAdmin.rpc("admin_fb_blocked_count" as never, { _hours: 24 } as never),
    ]);

    const topReasons = ((reasonsData ?? []) as Array<{ key: string; count: number }>).map((r) => ({
      key: r.key,
      count: Number(r.count),
    }));
    const fbBlocked = Number(fbBlockedData ?? 0);

    const t24 = total24h ?? 0;
    const h24 = humans24h ?? 0;
    const b24 = bots24h ?? 0;
    const o24 = offer24h ?? 0;

    const snapshotResult = {
      total24h: t24,
      humans24h: h24,
      bots24h: b24,
      offer24h: o24,
      ours24h: ours24h ?? 0,
      safe24h: safe24h ?? 0,
      total1h: total1h ?? 0,
      humans1h: humans1h ?? 0,
      humanPct: t24 > 0 ? Math.round((h24 / t24) * 100) : 0,
      botPct: t24 > 0 ? Math.round((b24 / t24) * 100) : 0,
      offerSuccessPct: h24 > 0 ? Math.round((o24 / h24) * 100) : 0,
      fbCrawlerBlocked: fbBlocked,
      topBotReasons: topReasons,
    };
    void redisSet(cacheKey, snapshotResult, 30_000);
    return snapshotResult;
  });

// ===== Reset ALL clicks (admin) =====
export const adminResetAllClicks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin.rpc("reset_all_clicks" as never);
    if (error) throw new Error(error.message);
    await redisDel(
      "admin:stats:cache",
      "admin:timeseries:14d",
      "admin:top_countries:7d",
      "admin:traffic_snapshot:24h",
    );
    return data ?? { ok: true };
  });

// ===== Quota Sync: Read-only verification for one user/package =====
export const adminTestQuotaSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        email: z.string().email(),
        package_slug: z.string().min(1).max(64),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const startedAt = new Date().toISOString();
    const log: string[] = [];
    const push = (msg: string) => log.push(`[${new Date().toISOString()}] ${msg}`);

    push(`Looking up user by email: ${data.email}`);
    const { data: profile, error: pErr } = await supabaseAdmin
      .from("profiles")
      .select(
        "id, email, plan_slug, click_quota, link_limit, clicks_used, plan_started_at, plan_expires_at",
      )
      .ilike("email", data.email)
      .maybeSingle();
    if (pErr) throw new Error(pErr.message);
    if (!profile) {
      push(`❌ User not found.`);
      return { ok: false, log, before: null, expected: null, after: null, pass: false, startedAt };
    }
    push(`✅ Found user id=${profile.id}, current plan=${profile.plan_slug}`);

    const { data: pkg, error: kErr } = await supabaseAdmin
      .from("packages")
      .select("slug, click_quota, link_limit")
      .eq("slug", data.package_slug)
      .maybeSingle();
    if (kErr) throw new Error(kErr.message);
    if (!pkg) {
      push(`❌ Package "${data.package_slug}" not found.`);
      return {
        ok: false,
        log,
        before: profile,
        expected: null,
        after: null,
        pass: false,
        startedAt,
      };
    }
    const { data: paidOrders, error: orderErr } = await supabaseAdmin
      .from("upgrade_requests")
      .select("package_slug, status, created_at")
      .eq("user_id", profile.id)
      .eq("package_slug", pkg.slug)
      .in("status", ["paid", "completed", "success", "finished"]);
    if (orderErr) throw new Error(orderErr.message);

    const startedMs = profile.plan_started_at ? Date.parse(profile.plan_started_at) : Number.NaN;
    const cycleCutoff = Number.isNaN(startedMs) ? Number.NEGATIVE_INFINITY : startedMs - 86_400_000;
    const successfulPayments = (paidOrders ?? []).filter(
      (order: any) => Date.parse(order.created_at) >= cycleCutoff,
    ).length;
    const entitledPeriods = Math.max(1, successfulPayments);
    const unlimitedPlan =
      pkg.slug === "lifetime" || pkg.slug === "unlimited" || pkg.click_quota == null;
    const expectedClickQuota = unlimitedPlan ? null : Number(pkg.click_quota) * entitledPeriods;
    const expectedLinkLimit = unlimitedPlan ? null : pkg.link_limit;
    push(
      `📦 Package "${pkg.slug}" has ${successfulPayments} successful payment(s) in this cycle; expected click_quota=${expectedClickQuota}, link_limit=${expectedLinkLimit}`,
    );

    const before = {
      plan_slug: profile.plan_slug,
      click_quota: profile.click_quota,
      link_limit: profile.link_limit,
      clicks_used: profile.clicks_used,
    };
    push(
      `BEFORE → plan=${before.plan_slug}, click_quota=${before.click_quota}, link_limit=${before.link_limit}, clicks_used=${before.clicks_used}`,
    );

    push(`🔒 Read-only verification — no package, quota, usage, or expiry fields were changed.`);
    const after = profile;
    push(
      `AFTER  → plan=${after?.plan_slug}, click_quota=${after?.click_quota}, link_limit=${after?.link_limit}, clicks_used=${after?.clicks_used}`,
    );

    const planOk = after?.plan_slug === pkg.slug;
    const cqOk = after?.click_quota === expectedClickQuota;
    const llOk = after?.link_limit === expectedLinkLimit;
    const pass = planOk && cqOk && llOk;

    push(
      planOk
        ? `✅ plan_slug matches`
        : `❌ plan_slug mismatch (got ${after?.plan_slug}, expected ${pkg.slug})`,
    );
    push(
      cqOk
        ? `✅ click_quota matches (${expectedClickQuota})`
        : `❌ click_quota mismatch (got ${after?.click_quota}, expected ${expectedClickQuota})`,
    );
    push(
      llOk
        ? `✅ link_limit matches (${expectedLinkLimit})`
        : `❌ link_limit mismatch (got ${after?.link_limit}, expected ${expectedLinkLimit})`,
    );
    push(
      pass
        ? `🎉 PASS — Quota sync is working correctly.`
        : `🚨 FAIL — Quota sync did NOT produce expected values.`,
    );

    return {
      ok: true,
      pass,
      startedAt,
      before,
      expected: {
        plan_slug: pkg.slug,
        click_quota: expectedClickQuota,
        link_limit: expectedLinkLimit,
      },
      after: {
        plan_slug: after?.plan_slug ?? null,
        click_quota: after?.click_quota ?? null,
        link_limit: after?.link_limit ?? null,
        clicks_used: after?.clicks_used ?? null,
      },
      log,
    };
  });

// ===== Quota Sync: Status of all paid users =====
export const adminQuotaSyncStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);

    const { data: packages, error: pkgErr } = await supabaseAdmin
      .from("packages")
      .select("slug, click_quota, link_limit");
    if (pkgErr) throw new Error(pkgErr.message);
    const pkgMap = new Map<string, { click_quota: number | null; link_limit: number | null }>();
    for (const p of packages ?? []) {
      pkgMap.set((p as any).slug, {
        click_quota: (p as any).click_quota,
        link_limit: (p as any).link_limit,
      });
    }

    const [{ data: profiles, error: prErr }, { data: paidOrders, error: orderErr }] =
      await Promise.all([
        supabaseAdmin
          .from("profiles")
          .select(
            "id, email, plan_slug, plan_started_at, click_quota, link_limit, clicks_used, plan_expires_at",
          )
          .neq("plan_slug", "free")
          .order("plan_slug", { ascending: true }),
        supabaseAdmin
          .from("upgrade_requests")
          .select("user_id, package_slug, status, created_at")
          .in("status", ["paid", "completed", "success", "finished"]),
      ]);
    if (prErr) throw new Error(prErr.message);
    if (orderErr) throw new Error(orderErr.message);

    const ordersByUser = new Map<string, any[]>();
    for (const order of paidOrders ?? []) {
      const list = ordersByUser.get((order as any).user_id) ?? [];
      list.push(order);
      ordersByUser.set((order as any).user_id, list);
    }

    const rows = (profiles ?? []).map((p: any) => {
      const unlimitedPlan = p.plan_slug === "unlimited" || p.plan_slug === "lifetime";
      const exp = pkgMap.get(p.plan_slug);
      const startedMs = p.plan_started_at ? Date.parse(p.plan_started_at) : Number.NaN;
      const cycleCutoff = Number.isNaN(startedMs)
        ? Number.NEGATIVE_INFINITY
        : startedMs - 86_400_000;
      const successfulPayments = (ordersByUser.get(p.id) ?? []).filter(
        (order: any) =>
          order.package_slug === p.plan_slug && Date.parse(order.created_at) >= cycleCutoff,
      ).length;
      const entitledPeriods = Math.max(1, successfulPayments);
      const expectedQuota =
        unlimitedPlan || exp?.click_quota == null
          ? null
          : Number(exp.click_quota) * entitledPeriods;
      const expectedLinks = unlimitedPlan ? null : (exp?.link_limit ?? null);
      const cqOk = p.click_quota === expectedQuota;
      const llOk = p.link_limit === expectedLinks;
      return {
        id: p.id,
        email: p.email,
        plan_slug: p.plan_slug,
        click_quota: p.click_quota,
        link_limit: p.link_limit,
        clicks_used: p.clicks_used,
        plan_expires_at: p.plan_expires_at,
        expected_click_quota: expectedQuota,
        expected_link_limit: expectedLinks,
        paid_orders: successfulPayments,
        entitled_periods: entitledPeriods,
        ok: cqOk && llOk,
        issue:
          !cqOk && !llOk
            ? "click_quota + link_limit mismatch"
            : !cqOk
              ? "click_quota mismatch"
              : !llOk
                ? "link_limit mismatch"
                : null,
      };
    });

    const summary = {
      total: rows.length,
      ok: rows.filter((r) => r.ok).length,
      mismatches: rows.filter((r) => !r.ok).length,
      byPlan: rows.reduce((acc: Record<string, number>, r) => {
        acc[r.plan_slug] = (acc[r.plan_slug] ?? 0) + 1;
        return acc;
      }, {}),
    };

    return { summary, rows };
  });

// ─── 15-Day Inactive Links & Users Cleanup Engine ───────────────────────────

export const adminGet15DaysInactiveStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

    // 1. Dead links: no clicks in the last 14 days (either 0 clicks and created >= 14d, or last click was >= 14d ago)
    const { count: deadLinksCount } = await supabaseAdmin
      .from("links")
      .select("id", { count: "exact", head: true })
      .or(`and(clicks_count.eq.0,created_at.lt.${fourteenDaysAgo}),and(last_clicked_at.not.is.null,last_clicked_at.lt.${fourteenDaysAgo})`);

    // 2. Dormant users: >= 14 days inactive (no login and no traffic)
    const { getInactiveAccountsCountFn } = await import("@/lib/inactive-accounts.functions");
    const inactiveResult = await getInactiveAccountsCountFn();

    return {
      deadLinksCount: deadLinksCount ?? 0,
      dormantUsersCount: inactiveResult.inactive14DaysCount ?? 0,
    };
  });

export const adminPurge15DaysInactive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

    // 1. Purge dead links (no clicks in the last 14 days)
    const { data: deadLinks } = await supabaseAdmin
      .from("links")
      .select("id")
      .or(`and(clicks_count.eq.0,created_at.lt.${fourteenDaysAgo}),and(last_clicked_at.not.is.null,last_clicked_at.lt.${fourteenDaysAgo})`)
      .limit(1000);

    const deadLinkIds = (deadLinks ?? []).map((l: any) => l.id);
    let deletedLinksCount = 0;
    if (deadLinkIds.length > 0) {
      await supabaseAdmin.from("clicks").delete().in("link_id", deadLinkIds);
      const { error: linkErr } = await supabaseAdmin.from("links").delete().in("id", deadLinkIds);
      if (!linkErr) deletedLinksCount = deadLinkIds.length;
    }

    // 2. Purge dormant users (14+ days inactive with no login and no traffic) & record in deleted_inactive_accounts
    const { execute14DayInactivePurge } = await import("@/lib/inactive-accounts.functions");
    const purgeResult = await execute14DayInactivePurge(14);

    return {
      ok: true,
      deletedLinksCount,
      deletedUsersCount: purgeResult.purgedUsersCount,
    };
  });

export const adminListPayments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);

    const [{ data: requests, error }, { data: premiumProfiles }] = await Promise.all([
      supabaseAdmin
        .from("upgrade_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500),
      supabaseAdmin
        .from("profiles")
        .select("id, email, full_name, plan_slug, plan_started_at, plan_expires_at, premium_until, created_at")
        .neq("plan_slug", "free"),
    ]);

    if (error) throw new Error(error.message);

    const userIds = Array.from(
      new Set([
        ...(requests ?? []).map((r: any) => r.user_id).filter(Boolean),
        ...(premiumProfiles ?? []).map((p: any) => p.id).filter(Boolean),
      ]),
    );
    let userMap: Record<
      string,
      {
        email: string;
        full_name?: string;
        plan_slug?: string;
        plan_started_at?: string | null;
        plan_expires_at?: string | null;
        premium_until?: string | null;
      }
    > = {};

    if (userIds.length > 0) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("id, email, full_name, plan_slug, plan_started_at, plan_expires_at, premium_until")
        .in("id", userIds);

      (profs ?? []).forEach((p: any) => {
        userMap[p.id] = {
          email: p.email || "",
          full_name: p.full_name || "",
          plan_slug: p.plan_slug || "free",
          plan_started_at: p.plan_started_at || null,
          plan_expires_at: p.plan_expires_at || p.premium_until || null,
          premium_until: p.premium_until || p.plan_expires_at || null,
        };
      });
    }

    const paidUserIds = new Set<string>();

    const rows = (requests ?? []).map((r: any) => {
      const prof = userMap[r.user_id];
      const isPaid =
        r.status === "paid" ||
        r.status === "completed" ||
        r.status === "success" ||
        r.status === "finished";

      if (isPaid && r.user_id) {
        paidUserIds.add(r.user_id);
      }

      return {
        ...r,
        status: isPaid ? "paid" : r.status,
        is_direct_activation: r.payment_id === "admin_manual" || r.payment_id === "Admin / Direct",
        user_email: prof?.email || "Unknown User",
        user_name: prof?.full_name || "",
        current_plan: prof?.plan_slug || "free",
        plan_started_at: prof?.plan_started_at || null,
        plan_expires_at: prof?.plan_expires_at || null,
      };
    });

    // Include active premium users from profiles who were upgraded directly / by admin without an upgrade_requests paid row
    for (const p of premiumProfiles ?? []) {
      const slug = String((p as any).plan_slug || "free");
      const email = String((p as any).email || "");
      if (slug === "free" || email.toLowerCase() === "admin@adspx.com") continue;
      if (paidUserIds.has((p as any).id)) continue;

      const defaultPrice = slug === "premium_12m" ? 100 : slug === "premium_6m" ? 60 : slug === "premium_1m" ? 10 : 0;
      const startedAt = (p as any).plan_started_at || (p as any).created_at || new Date().toISOString();
      const expiresAt = (p as any).plan_expires_at || (p as any).premium_until || null;

      rows.push({
        id: `active-sub-${(p as any).id}`,
        user_id: (p as any).id,
        package_slug: slug,
        amount: defaultPrice,
        status: "paid",
        is_direct_activation: true,
        plisio_invoice_id: null,
        plisio_invoice_url: null,
        payment_id: "Admin / Direct",
        created_at: startedAt,
        updated_at: startedAt,
        user_email: email || "Unknown User",
        user_name: (p as any).full_name || "",
        current_plan: slug,
        plan_started_at: (p as any).plan_started_at || startedAt,
        plan_expires_at: expiresAt,
      });
    }

    rows.sort((a: any, b: any) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return tb - ta;
    });

    return rows;
  });

// ===== Sync NOWPayments Transactions =====
export const adminSyncNowPaymentsTransaction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      request_id: z.string().optional(),
      payment_id: z.string().optional(),
    }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin((context as any).userId);
    const { getNowPaymentStatus, mapNowPaymentStatus } = await import("@/lib/nowpayments.server");
    const { fulfillUpgradeOrder } = await import("@/lib/packages.functions");

    if (data.request_id || data.payment_id) {
      let query = supabaseAdmin.from("upgrade_requests").select("*");
      if (data.request_id) query = query.eq("id", data.request_id);
      else if (data.payment_id) query = query.eq("payment_id", data.payment_id);

      const { data: req } = await query.maybeSingle();
      if (!req) throw new Error("Upgrade request not found");

      if (!req.payment_id || !/^\d+$/.test(req.payment_id)) {
        return { ok: false, message: `Request does not have a numeric NOWPayments ID (Payment ID: ${req.payment_id || "None"})` };
      }

      const npStatus = await getNowPaymentStatus(req.payment_id);
      if (!npStatus) throw new Error(`Could not reach NOWPayments API for payment ID: ${req.payment_id}`);

      const mapped = mapNowPaymentStatus(npStatus.payment_status);
      if (mapped === "paid") {
        await fulfillUpgradeOrder(req.id, {
          txHash: (npStatus as any).payin_hash || (npStatus as any).payout_hash || null,
          actuallyPaid: npStatus.actually_paid || npStatus.pay_amount,
          rawStatus: npStatus.payment_status,
          paymentId: req.payment_id,
        });
        return {
          ok: true,
          status: "paid",
          rawStatus: npStatus.payment_status,
          message: `Payment #${req.payment_id} verified as ${npStatus.payment_status.toUpperCase()}! User plan activated.`,
        };
      }

      if (mapped === "failed") {
        await supabaseAdmin
          .from("upgrade_requests")
          .update({ status: "failed", updated_at: new Date().toISOString() })
          .eq("id", req.id);
        return {
          ok: true,
          status: "failed",
          rawStatus: npStatus.payment_status,
          message: `Payment #${req.payment_id} status is ${npStatus.payment_status}. Request marked failed.`,
        };
      }

      return {
        ok: true,
        status: req.status,
        rawStatus: npStatus.payment_status,
        message: `NOWPayments status is ${npStatus.payment_status} (Amount paid: ${npStatus.actually_paid ?? 0} LTC)`,
      };
    }

    const { data: pendingList } = await supabaseAdmin
      .from("upgrade_requests")
      .select("id, payment_id")
      .eq("status", "pending")
      .not("payment_id", "is", null);

    let checked = 0;
    let activated = 0;

    for (const r of (pendingList ?? [])) {
      if (!r.payment_id || !/^\d+$/.test(r.payment_id)) continue;
      try {
        const npStatus = await getNowPaymentStatus(r.payment_id);
        if (npStatus) {
          checked++;
          const mapped = mapNowPaymentStatus(npStatus.payment_status);
          if (mapped === "paid") {
            await fulfillUpgradeOrder(r.id, {
              txHash: (npStatus as any).payin_hash || (npStatus as any).payout_hash || null,
              actuallyPaid: npStatus.actually_paid || npStatus.pay_amount,
              rawStatus: npStatus.payment_status,
              paymentId: r.payment_id,
            });
            activated++;
          }
        }
      } catch {}
    }

    return {
      ok: true,
      message: `Checked ${checked} pending NOWPayments transactions. Activated ${activated} paid subscriptions.`,
    };
  });

// ===== Live Real-Time Traffic Stream =====
export const adminLiveTrafficStream = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().min(10).max(200).optional().default(50) }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const limit = data.limit || 50;

    const { data: clicks, error } = await supabaseAdmin
      .from("clicks")
      .select("id, link_id, ip, country, ua, is_bot, bot_reason, routed_to, created_at, referer_host, bot_score, challenge_passed")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw new Error(error.message);

    // Fetch link short codes for quick reference
    const linkIds = [...new Set((clicks ?? []).map((c: any) => c.link_id).filter(Boolean))];
    const linkMap: Record<string, { short_code: string; title: string | null }> = {};
    if (linkIds.length > 0) {
      const { data: links } = await supabaseAdmin
        .from("links")
        .select("id, short_code, title")
        .in("id", linkIds);
      (links ?? []).forEach((l: any) => {
        linkMap[l.id] = { short_code: l.short_code, title: l.title };
      });
    }

    return (clicks ?? []).map((c: any) => {
      const link = linkMap[c.link_id];
      return {
        ...c,
        short_code: link?.short_code || "—",
        link_title: link?.title || null,
      };
    });
  });

// ===== User Custom Domains (Admin) =====
export const adminListUserCustomDomains = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);

    const { data: domains, error } = await supabaseAdmin
      .from("custom_domains")
      .select("id, domain, verified, verified_at, created_at, user_id, verification_token")
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);

    // Fetch user profiles / emails for these user_ids
    const userIds = [...new Set((domains ?? []).map((d: any) => d.user_id).filter(Boolean))];
    const userMap: Record<string, { email?: string | null; full_name?: string | null }> = {};

    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, email, full_name")
        .in("id", userIds);

      for (const p of profiles ?? []) {
        userMap[p.id] = p;
      }
    }

    return (domains ?? []).map((d: any) => ({
      ...d,
      user_email: userMap[d.user_id]?.email ?? d.user_id,
      user_name: userMap[d.user_id]?.full_name ?? null,
    }));
  });

export const adminDeleteUserCustomDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    const { data: row } = await supabaseAdmin
      .from("custom_domains")
      .select("domain")
      .eq("id", data.id)
      .maybeSingle();

    if (row?.domain) {
      try {
        const { cfDeleteCustomHostname } = await import("@/lib/cloudflare-saas.server");
        await cfDeleteCustomHostname(row.domain);
      } catch (e) {
        console.error("Cloudflare custom hostname delete failed:", e);
      }
    }

    const { error } = await supabaseAdmin
      .from("custom_domains")
      .delete()
      .eq("id", data.id);

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminVerifyUserCustomDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; verified: boolean }) =>
    z.object({ id: z.string().uuid(), verified: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    const { error } = await supabaseAdmin
      .from("custom_domains")
      .update({
        verified: data.verified,
        verified_at: data.verified ? new Date().toISOString() : null,
      })
      .eq("id", data.id);

    if (error) throw new Error(error.message);
    return { ok: true };
  });
