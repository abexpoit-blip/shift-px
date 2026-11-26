import { createClient } from "@supabase/supabase-js";
import fs from "fs";

const envContent = fs.readFileSync(".env", "utf-8");
const env = {};
envContent.split("\n").forEach((line) => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, "");
});

const sb = createClient(env.SUPABASE_URL || env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

async function run() {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  console.log(`Auditing traffic since: ${since}`);

  // Fetch count and sample of clicks in the last 24h
  const { count, error: countErr } = await sb
    .from("clicks")
    .select("*", { count: "exact", head: true })
    .gte("created_at", since);

  if (countErr) {
    console.error("Count error:", countErr);
    return;
  }

  console.log(`Total clicks in last 24 hours: ${count}`);

  // Fetch last 1000 clicks in the last 24h for detailed statistical breakdown
  const { data: clicks, error } = await sb
    .from("clicks")
    .select("created_at, country, is_bot, bot_reason, routed_to, referer_host, ua, ip")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    console.error("Error fetching clicks:", error);
    return;
  }

  const routes = {};
  const bots = { bot: 0, human: 0 };
  const botReasons = {};
  const referrers = {};
  const countries = {};
  const fbCrawlerHits = [];
  const adReviewerHits = [];

  for (const c of clicks) {
    routes[c.routed_to] = (routes[c.routed_to] || 0) + 1;
    if (c.is_bot) {
      bots.bot++;
      const r = c.bot_reason || "unknown";
      botReasons[r] = (botReasons[r] || 0) + 1;
    } else {
      bots.human++;
    }

    const ref = c.referer_host || "direct";
    referrers[ref] = (referrers[ref] || 0) + 1;

    const cnt = c.country || "XX";
    countries[cnt] = (countries[cnt] || 0) + 1;

    const ua = (c.ua || "").toLowerCase();
    if (ua.includes("facebook") || ua.includes("meta") || (c.bot_reason && c.bot_reason.includes("fb"))) {
      fbCrawlerHits.push(c);
    }
    if (c.bot_reason && (c.bot_reason.includes("ad-review") || c.bot_reason.includes("meta-reviewer"))) {
      adReviewerHits.push(c);
    }
  }

  console.log("\n=== 24H SAMPLE STATS (Sample size: " + clicks.length + ") ===");
  console.log("Human vs Bot:", bots);
  console.log("Routes:", routes);
  console.log("\nTop Countries:", Object.entries(countries).sort((a,b)=>b[1]-a[1]).slice(0, 10));
  console.log("\nTop Referrers:", Object.entries(referrers).sort((a,b)=>b[1]-a[1]).slice(0, 10));
  console.log("\nTop Bot Reasons:", Object.entries(botReasons).sort((a,b)=>b[1]-a[1]).slice(0, 10));
  console.log(`\nFacebook/Meta related hits: ${fbCrawlerHits.length}`);
  console.log(`Ad Reviewer hits: ${adReviewerHits.length}`);

  if (fbCrawlerHits.length > 0) {
    console.log("\nSample FB Crawler / Bot hits:");
    fbCrawlerHits.slice(0, 5).forEach(h => {
      console.log(`- ${h.created_at} | ${h.country} | route=${h.routed_to} | reason=${h.bot_reason} | ref=${h.referer_host} | ua=${h.ua?.slice(0, 60)}`);
    });
  }
}

run();
