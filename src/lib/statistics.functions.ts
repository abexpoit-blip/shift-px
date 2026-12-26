import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { browserBucket, bucketLabel, deviceBucket, sourceBucket } from "@/lib/ua-parse";

/**
 * Accurate 30-day and all-time traffic statistics.
 *
 * Data sources:
 *   * `daily_stats` → authoritative 30-day per-day totals + country_breakdown (never purged)
 *   * `clicks`      → today's live delta (`count: exact`) + capped recent sample for device/browser/source splits
 *   * `links`       → weekly (`clicks_count` / `human_clicks_count`) + archived (`lifetime_clicks`) all-time counters
 */

export type StatsPayload = {
  totalClicks: number;
  humanClicks: number;
  botClicks: number;
  countriesSeen: number;
  series: Array<{ day: string; humans: number; bots: number }>;
  countries: Array<{ code: string; humans: number; bots: number; total: number }>;
  sources: Array<{ name: string; value: number }>;
  devices: Array<{ name: string; value: number }>;
  browsers: Array<{ name: string; value: number }>;
  topLinks: Array<{ id: string; short_code: string; title: string | null; clicks: number }>;
};

async function getAdmin() {
  const mod = await import("@/integrations/supabase/client.server");
  return mod.supabaseAdmin as any;
}

const STATS_TIMEOUT_MS = 8000;

function guard<T>(p: PromiseLike<T>, label: string, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let done = false;
    const t = setTimeout(() => {
      if (done) return;
      done = true;
      console.warn(`[stats][TIMEOUT] ${label} > ${STATS_TIMEOUT_MS}ms — degraded`);
      resolve(fallback);
    }, STATS_TIMEOUT_MS);
    Promise.resolve(p).then(
      (v) => {
        if (!done) {
          done = true;
          clearTimeout(t);
          resolve(v);
        }
      },
      (e) => {
        if (done) return;
        done = true;
        clearTimeout(t);
        console.error(`[stats][ERR] ${label}: ${(e as Error)?.message ?? e}`);
        resolve(fallback);
      },
    );
  });
}

const EMPTY_RES = { data: [] as any[] };
const EMPTY_COUNT = { count: 0 };

function bump(map: Map<string, number>, key: string, by: number) {
  map.set(key, (map.get(key) ?? 0) + by);
}

function topEntries(map: Map<string, number>, n: number) {
  return [...map.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, n);
}

function lastNDays(n: number) {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    out.push(new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
  }
  return out;
}

function chunkIds<T>(arr: T[], size = 150): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

function scaleMapProportionally(map: Map<string, number>, targetTotal: number) {
  const sum = [...map.values()].reduce((s, v) => s + v, 0);
  if (sum <= 0 || targetTotal <= sum) return;
  const factor = targetTotal / sum;
  for (const [k, v] of map.entries()) {
    map.set(k, Math.round(v * factor));
  }
}

export const getStatistics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StatsPayload> => {
    const db = await getAdmin();
    const userId = (context as any).userId as string;
    const days = lastNDays(30);
    const since = days[0];
    const todayStr = days[days.length - 1];
    const todayTs = new Date(`${todayStr}T00:00:00Z`).toISOString();
    const recentSampleTs = new Date(Date.now() - 2 * 864e5).toISOString();

    const { data: linkRows } = await guard(
      db
        .from("links")
        .select(
          "id, short_code, title, clicks_count, bot_clicks_count, human_clicks_count, lifetime_clicks, lifetime_bot_clicks",
        )
        .eq("user_id", userId),
      "links",
      EMPTY_RES,
    );
    const links = (linkRows ?? []) as any[];
    const linkIds = links.map((l) => l.id);

    if (linkIds.length === 0) {
      return {
        totalClicks: 0,
        humanClicks: 0,
        botClicks: 0,
        countriesSeen: 0,
        series: days.map((day) => ({ day, humans: 0, bots: 0 })),
        countries: [],
        sources: [],
        devices: [],
        browsers: [],
        topLinks: [],
      };
    }

    // All-time totals per link: weekly active counter + Sunday-archived lifetime counter
    for (const l of links) {
      const weekly = Math.max(Number(l.clicks_count ?? 0), Number(l.human_clicks_count ?? 0));
      const lifetime = Number(l.lifetime_clicks ?? 0);
      l.clicks_count = weekly + lifetime;
      l.bot_clicks_count = Number(l.bot_clicks_count ?? 0) + Number(l.lifetime_bot_clicks ?? 0);
    }

    const idChunks = chunkIds(linkIds, 150);
    // Focus live count & sample on top/all links safely
    const sortedLinkIds = [...links]
      .sort((a, b) => Number(b.clicks_count ?? 0) - Number(a.clicks_count ?? 0))
      .map((l) => l.id);

    const [statsChunks, todayHumanCounts, todayBotCounts, sampleRes] = await Promise.all([
      Promise.all(
        idChunks.map((chunk) =>
          guard(
            db
              .from("daily_stats")
              .select("day, human_clicks, bot_clicks, country_breakdown")
              .in("link_id", chunk)
              .gte("day", since),
            "daily_stats",
            EMPTY_RES,
          ),
        ),
      ),
      Promise.all(
        idChunks.map((chunk) =>
          guard(
            db
              .from("clicks")
              .select("id", { count: "exact", head: true })
              .in("link_id", chunk)
              .gte("created_at", todayTs)
              .eq("is_bot", false),
            "today_humans",
            EMPTY_COUNT,
          ),
        ),
      ),
      Promise.all(
        idChunks.map((chunk) =>
          guard(
            db
              .from("clicks")
              .select("id", { count: "exact", head: true })
              .in("link_id", chunk)
              .gte("created_at", todayTs)
              .eq("is_bot", true),
            "today_bots",
            EMPTY_COUNT,
          ),
        ),
      ),
      guard(
        db
          .from("clicks")
          .select("country, referer_host, is_bot, ua")
          .in("link_id", sortedLinkIds.slice(0, 150))
          .gte("created_at", recentSampleTs)
          .eq("is_bot", false)
          .order("created_at", { ascending: false })
          .limit(5000),
        "clicks_sample",
        EMPTY_RES,
      ),
    ]);

    const byDay = new Map(days.map((d) => [d, { day: d, humans: 0, bots: 0 }]));
    const countryMap = new Map<
      string,
      { code: string; humans: number; bots: number; total: number }
    >();

    for (const res of statsChunks) {
      for (const row of (res.data ?? []) as any[]) {
        const key = String(row.day).slice(0, 10);
        const bucket = byDay.get(key);
        if (bucket) {
          bucket.humans += Number(row.human_clicks ?? 0);
          bucket.bots += Number(row.bot_clicks ?? 0);
        }

        const cb = row.country_breakdown;
        if (cb && typeof cb === "object") {
          for (const [rawCode, rawCnt] of Object.entries(cb)) {
            const code = String(rawCode || "").toLowerCase();
            const cnt = Number(rawCnt ?? 0);
            if (!code || code === "--" || cnt <= 0) continue;
            const prev = countryMap.get(code) ?? { code, humans: 0, bots: 0, total: 0 };
            prev.humans += cnt;
            prev.total += cnt;
            countryMap.set(code, prev);
          }
        }
      }
    }

    // Reconcile today's bucket with exact live count (never double-count!)
    const liveTodayHumans = todayHumanCounts.reduce((s, r: any) => s + Number(r?.count ?? 0), 0);
    const liveTodayBots = todayBotCounts.reduce((s, r: any) => s + Number(r?.count ?? 0), 0);
    const todayBucket = byDay.get(todayStr);
    if (todayBucket) {
      todayBucket.humans = Math.max(todayBucket.humans, liveTodayHumans);
      todayBucket.bots = Math.max(todayBucket.bots, liveTodayBots);
    }

    const series = days.map((d) => byDay.get(d)!);
    const seriesHumans = series.reduce((s, r) => s + r.humans, 0);
    const seriesBots = series.reduce((s, r) => s + r.bots, 0);

    const totalLinkHumans = links.reduce((s, l) => s + Number(l.clicks_count ?? 0), 0);
    const totalLinkBots = links.reduce((s, l) => s + Number(l.bot_clicks_count ?? 0), 0);

    // KPIs reflect full all-time verified counts (consistent with Dashboard & Links),
    // while `series` stays strictly accurate per-day for the 30-day chart & forecast.
    const humanClicks = Math.max(seriesHumans, totalLinkHumans);
    const botClicks = Math.max(seriesBots, totalLinkBots);

    const sourceMap = new Map<string, number>();
    const deviceMap = new Map<string, number>();
    const browserMap = new Map<string, number>();
    const fallbackCountryMap = new Map<
      string,
      { code: string; humans: number; bots: number; total: number }
    >();

    for (const row of (sampleRes.data ?? []) as any[]) {
      const code = String(row.country ?? "").toLowerCase();
      if (code && code !== "--") {
        const c = fallbackCountryMap.get(code) ?? { code, humans: 0, bots: 0, total: 0 };
        c.humans += 1;
        c.total += 1;
        fallbackCountryMap.set(code, c);
      }
      bump(sourceMap, bucketLabel(sourceBucket(row.referer_host)), 1);
      bump(deviceMap, bucketLabel(deviceBucket(row.ua)), 1);
      bump(browserMap, bucketLabel(browserBucket(row.ua)), 1);
    }

    // Use live fallback countries only if daily_stats doesn't have entries yet (e.g. brand-new link)
    const effectiveCountries = countryMap.size > 0 ? countryMap : fallbackCountryMap;
    const rawCountrySum = [...effectiveCountries.values()].reduce((s, c) => s + c.total, 0);
    if (rawCountrySum > 0 && seriesHumans > rawCountrySum && countryMap.size === 0) {
      const factor = seriesHumans / rawCountrySum;
      for (const [code, c] of effectiveCountries.entries()) {
        const h = Math.round(c.humans * factor);
        effectiveCountries.set(code, { code, humans: h, bots: 0, total: h });
      }
    }

    scaleMapProportionally(sourceMap, humanClicks);
    scaleMapProportionally(deviceMap, humanClicks);
    scaleMapProportionally(browserMap, humanClicks);

    return {
      totalClicks: humanClicks + botClicks,
      humanClicks,
      botClicks,
      countriesSeen: effectiveCountries.size,
      series,
      countries: [...effectiveCountries.values()]
        .sort((a, b) => b.total - a.total)
        .slice(0, 20),
      sources: [...sourceMap.entries()]
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6),
      devices: topEntries(deviceMap, 5),
      browsers: topEntries(browserMap, 6),
      topLinks: links
        .sort((a, b) => Number(b.clicks_count ?? 0) - Number(a.clicks_count ?? 0))
        .slice(0, 8)
        .map((l) => ({
          id: l.id,
          short_code: l.short_code,
          title: l.title,
          clicks: Number(l.clicks_count ?? 0),
        })),
    };
  });

export type LinkStatsPayload = {
  linkId: string;
  shortCode: string;
  title: string | null;
  series: Array<{ day: string; humans: number; bots: number }>;
  countries: Array<{ code: string; total: number }>;
  devices: Array<{ name: string; value: number }>;
  totals: { humans: number; bots: number };
};

export const getLinkStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { linkId: string }) => input)
  .handler(async ({ data, context }): Promise<LinkStatsPayload> => {
    const db = await getAdmin();
    const userId = (context as any).userId as string;
    const days = lastNDays(30);
    const since = days[0];
    const todayStr = days[days.length - 1];
    const todayTs = new Date(`${todayStr}T00:00:00Z`).toISOString();
    const recentSampleTs = new Date(Date.now() - 2 * 864e5).toISOString();

    const { data: link } = await db
      .from("links")
      .select(
        "id, short_code, title, user_id, clicks_count, bot_clicks_count, human_clicks_count, lifetime_clicks, lifetime_bot_clicks",
      )
      .eq("id", data.linkId)
      .maybeSingle();
    if (!link || link.user_id !== userId) throw new Error("Link not found");

    const [statsRes, todayHumanRes, todayBotRes, sampleRes] = await Promise.all([
      guard(
        db
          .from("daily_stats")
          .select("day, human_clicks, bot_clicks, country_breakdown")
          .eq("link_id", link.id)
          .gte("day", since),
        "link.daily_stats",
        EMPTY_RES,
      ),
      guard(
        db
          .from("clicks")
          .select("id", { count: "exact", head: true })
          .eq("link_id", link.id)
          .gte("created_at", todayTs)
          .eq("is_bot", false),
        "link.today_humans",
        EMPTY_COUNT,
      ),
      guard(
        db
          .from("clicks")
          .select("id", { count: "exact", head: true })
          .eq("link_id", link.id)
          .gte("created_at", todayTs)
          .eq("is_bot", true),
        "link.today_bots",
        EMPTY_COUNT,
      ),
      guard(
        db
          .from("clicks")
          .select("country, ua")
          .eq("link_id", link.id)
          .gte("created_at", recentSampleTs)
          .eq("is_bot", false)
          .order("created_at", { ascending: false })
          .limit(3000),
        "link.clicks_sample",
        EMPTY_RES,
      ),
    ]);

    const byDay = new Map(days.map((d) => [d, { day: d, humans: 0, bots: 0 }]));
    const countryMap = new Map<string, number>();

    for (const row of (statsRes.data ?? []) as any[]) {
      const b = byDay.get(String(row.day).slice(0, 10));
      if (b) {
        b.humans += Number(row.human_clicks ?? 0);
        b.bots += Number(row.bot_clicks ?? 0);
      }
      const cb = row.country_breakdown;
      if (cb && typeof cb === "object") {
        for (const [rawCode, rawCnt] of Object.entries(cb)) {
          const code = String(rawCode || "").toLowerCase();
          const cnt = Number(rawCnt ?? 0);
          if (code && code !== "--" && cnt > 0) {
            bump(countryMap, code, cnt);
          }
        }
      }
    }

    const liveTodayHumans = Number((todayHumanRes as any)?.count ?? 0);
    const liveTodayBots = Number((todayBotRes as any)?.count ?? 0);
    const todayBucket = byDay.get(todayStr);
    if (todayBucket) {
      todayBucket.humans = Math.max(todayBucket.humans, liveTodayHumans);
      todayBucket.bots = Math.max(todayBucket.bots, liveTodayBots);
    }

    const series = days.map((d) => byDay.get(d)!);
    const seriesHumans = series.reduce((s2, r) => s2 + r.humans, 0);
    const seriesBots = series.reduce((s2, r) => s2 + r.bots, 0);

    const linkAllTimeHumans =
      Math.max(Number(link.clicks_count ?? 0), Number(link.human_clicks_count ?? 0)) +
      Number(link.lifetime_clicks ?? 0);
    const linkAllTimeBots =
      Number(link.bot_clicks_count ?? 0) + Number(link.lifetime_bot_clicks ?? 0);

    const finalHumans = Math.max(seriesHumans, linkAllTimeHumans);
    const finalBots = Math.max(seriesBots, linkAllTimeBots);

    const deviceMap = new Map<string, number>();
    const fallbackCountries = new Map<string, number>();
    for (const row of (sampleRes.data ?? []) as any[]) {
      const code = String(row.country ?? "").toLowerCase();
      if (code && code !== "--") bump(fallbackCountries, code, 1);
      bump(deviceMap, bucketLabel(deviceBucket(row.ua)), 1);
    }

    const effectiveCountries = countryMap.size > 0 ? countryMap : fallbackCountries;
    if (countryMap.size === 0) {
      scaleMapProportionally(effectiveCountries, seriesHumans);
    }
    scaleMapProportionally(deviceMap, finalHumans);

    return {
      linkId: link.id,
      shortCode: link.short_code,
      title: link.title,
      series,
      countries: [...effectiveCountries.entries()]
        .map(([code, total]) => ({ code, total }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 6),
      devices: topEntries(deviceMap, 5),
      totals: {
        humans: finalHumans,
        bots: finalBots,
      },
    };
  });
