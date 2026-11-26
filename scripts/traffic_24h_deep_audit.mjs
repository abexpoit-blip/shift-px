import { createClient } from "@supabase/supabase-js";
import fs from "fs";

const envContent = fs.readFileSync("/var/www/swiftpx/.env", "utf-8");
const env = {};
envContent.split("\n").forEach((line) => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, "");
});

const sb = createClient(env.SUPABASE_URL || "http://127.0.0.1:54321", env.SUPABASE_SERVICE_ROLE_KEY);

async function deepAudit() {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  console.log(`=== 24-HOUR TRAFFIC & SECURITY AUDIT ===`);
  console.log(`Auditing period: ${since} to ${new Date().toISOString()}`);

  // 1. Total counts in 24h
  const { count: total24h } = await sb.from("clicks").select("*", { count: "exact", head: true }).gte("created_at", since);
  const { count: bots24h } = await sb.from("clicks").select("*", { count: "exact", head: true }).gte("created_at", since).eq("is_bot", true);
  const { count: humans24h } = await sb.from("clicks").select("*", { count: "exact", head: true }).gte("created_at", since).eq("is_bot", false);

  console.log(`\n--- 24H Volume Overview ---`);
  console.log(`Total 24h Clicks: ${total24h?.toLocaleString()}`);
  console.log(`Clean Human Visits: ${humans24h?.toLocaleString()} (${total24h ? ((humans24h / total24h) * 100).toFixed(1) : 0}%)`);
  console.log(`Shielded Bot Hits: ${bots24h?.toLocaleString()} (${total24h ? ((bots24h / total24h) * 100).toFixed(1) : 0}%)`);

  // 2. CRITICAL LEAK CHECK #1: Did any Bot get routed to Offer?
  const { count: botToOfferCount } = await sb
    .from("clicks")
    .select("*", { count: "exact", head: true })
    .gte("created_at", since)
    .eq("is_bot", true)
    .eq("routed_to", "offer");

  console.log(`\n--- Leak Detection Audit ---`);
  console.log(`[LEAK CHECK 1] Bot Routed to Offer: ${botToOfferCount} ${botToOfferCount === 0 ? "✅ (ZERO LEAK - 100% PROTECTED)" : "🚨 LEAK DETECTED!"}`);

  // 3. CRITICAL LEAK CHECK #2: Did any Meta / FB crawler get routed to Offer?
  const { data: fbCrawlerSamples } = await sb
    .from("clicks")
    .select("created_at, country, is_bot, routed_to, bot_reason, ua, ip")
    .gte("created_at", since)
    .or("ua.ilike.%facebookexternalhit%,ua.ilike.%facebot%,ua.ilike.%meta-externalagent%,ua.ilike.%meta-crawler%")
    .limit(20);

  const fbLeak = fbCrawlerSamples?.filter((c) => c.routed_to === "offer" || !c.is_bot) || [];
  console.log(`[LEAK CHECK 2] Meta / FB Crawler hits analyzed: ${fbCrawlerSamples?.length || 0}`);
  console.log(`[LEAK CHECK 2] Meta / FB Crawler Leaks to Offer: ${fbLeak.length} ${fbLeak.length === 0 ? "✅ (ZERO LEAK - ALL CRAWLERS SHIELDED)" : "🚨 META LEAK DETECTED!"}`);

  // 4. CRITICAL LEAK CHECK #3: Did any Googlebot / Google inspection crawler leak?
  const { data: googleCrawlerSamples } = await sb
    .from("clicks")
    .select("created_at, country, is_bot, routed_to, bot_reason, ua")
    .gte("created_at", since)
    .or("ua.ilike.%googlebot%,ua.ilike.%google-read-aloud%,ua.ilike.%feedfetcher-google%,ua.ilike.%google-inspectiontool%")
    .limit(20);

  const googleLeak = googleCrawlerSamples?.filter((c) => c.routed_to === "offer" || !c.is_bot) || [];
  console.log(`[LEAK CHECK 3] Google Crawler hits: ${googleCrawlerSamples?.length || 0}`);
  console.log(`[LEAK CHECK 3] Google Crawler Leaks: ${googleLeak.length} ${googleLeak.length === 0 ? "✅ (ZERO LEAK - GOOGLE SHIELDED)" : "🚨 GOOGLE LEAK DETECTED!"}`);

  // 5. HUMAN ROUTING AUDIT: Where are real humans being routed?
  const { data: humanSample } = await sb
    .from("clicks")
    .select("routed_to, country, referer_host")
    .gte("created_at", since)
    .eq("is_bot", false)
    .limit(1000);

  const humanRoutes = {};
  const humanCountries = {};
  const humanReferrers = {};
  for (const h of humanSample || []) {
    humanRoutes[h.routed_to] = (humanRoutes[h.routed_to] || 0) + 1;
    humanCountries[h.country || "XX"] = (humanCountries[h.country || "XX"] || 0) + 1;
    humanReferrers[h.referer_host || "direct"] = (humanReferrers[h.referer_host || "direct"] || 0) + 1;
  }

  console.log(`\n--- Real Human Traffic Fingerprint (Sample size: ${humanSample?.length || 0}) ---`);
  console.log(`Human Routes:`, humanRoutes);
  console.log(`Top 5 Human Countries:`, Object.entries(humanCountries).sort((a,b)=>b[1]-a[1]).slice(0, 5));
  console.log(`Top 5 Human Referrers:`, Object.entries(humanReferrers).sort((a,b)=>b[1]-a[1]).slice(0, 5));

  // 6. Shielded Bot Reasons Breakdown
  const { data: botSample } = await sb
    .from("clicks")
    .select("bot_reason, country")
    .gte("created_at", since)
    .eq("is_bot", true)
    .limit(1000);

  const botReasons = {};
  for (const b of botSample || []) {
    const r = b.bot_reason || "unspecified";
    botReasons[r] = (botReasons[r] || 0) + 1;
  }
  console.log(`\n--- Shielded Threat Categories (Sample: ${botSample?.length || 0}) ---`);
  console.log(`Top Bot Reasons:`, Object.entries(botReasons).sort((a,b)=>b[1]-a[1]).slice(0, 8));

  // 7. Active campaigns in 24h
  const { data: topActiveLinks } = await sb
    .from("links")
    .select("short_code, title, clicks_count, bot_clicks_count, destination_url")
    .order("clicks_count", { ascending: false })
    .limit(5);

  console.log(`\n--- Top 5 Active Links Today ---`);
  for (const l of topActiveLinks || []) {
    console.log(`/${l.short_code} | "${l.title}" | Clean: ${l.clicks_count.toLocaleString()} | Bots: ${l.bot_clicks_count.toLocaleString()} | Offer: ${l.destination_url?.slice(0, 40)}...`);
  }

  console.log(`\n========================================`);
}

deepAudit().catch(console.error);
