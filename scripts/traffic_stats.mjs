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

  const [
    { count: total },
    { count: bots },
    { count: humans },
    { count: fbArticles },
    { count: offers },
    { count: ours },
    { count: safeRedirects }
  ] = await Promise.all([
    sb.from("clicks").select("*", { count: "exact", head: true }).gte("created_at", since),
    sb.from("clicks").select("*", { count: "exact", head: true }).gte("created_at", since).eq("is_bot", true),
    sb.from("clicks").select("*", { count: "exact", head: true }).gte("created_at", since).eq("is_bot", false),
    sb.from("clicks").select("*", { count: "exact", head: true }).gte("created_at", since).eq("routed_to", "fb-article"),
    sb.from("clicks").select("*", { count: "exact", head: true }).gte("created_at", since).eq("routed_to", "offer"),
    sb.from("clicks").select("*", { count: "exact", head: true }).gte("created_at", since).eq("routed_to", "ours"),
    sb.from("clicks").select("*", { count: "exact", head: true }).gte("created_at", since).eq("routed_to", "safe"),
  ]);

  console.log("=== 24-HOUR AGGREGATE TRAFFIC STATS ===");
  console.log({
    total_clicks: total,
    human_clicks: humans,
    bot_clicks: bots,
    routed_to_offer: offers,
    routed_to_platform_ours: ours,
    routed_to_fb_article: fbArticles,
    routed_to_safe: safeRedirects
  });

  const humanPct = total ? ((humans / total) * 100).toFixed(2) : 0;
  const botPct = total ? ((bots / total) * 100).toFixed(2) : 0;
  const offerPct = total ? ((offers / total) * 100).toFixed(2) : 0;
  const oursPct = total ? ((ours / total) * 100).toFixed(2) : 0;

  console.log(`Human: ${humanPct}% | Bot: ${botPct}% | Offers: ${offerPct}% | Ours: ${oursPct}%`);
}

run();
