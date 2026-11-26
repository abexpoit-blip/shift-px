import { createClient } from "@supabase/supabase-js";
import fs from "fs";

const envContent = fs.readFileSync("/var/www/swiftpx/.env", "utf-8");
const env = {};
envContent.split("\n").forEach((line) => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, "");
});

const sb = createClient(env.SUPABASE_URL || "http://127.0.0.1:54321", env.SUPABASE_SERVICE_ROLE_KEY);

async function run() {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

  // Fetch sample of clicks where is_bot = false
  const { data: clicks, error } = await sb
    .from("clicks")
    .select("created_at, country, is_bot, bot_reason, routed_to, referer_host, ua, ip, signals")
    .gte("created_at", since)
    .eq("is_bot", false)
    .order("created_at", { ascending: false })
    .limit(5000);

  if (error) {
    console.error(error);
    return;
  }

  let mobileCount = 0;
  let desktopCount = 0;
  const desktopHits = [];
  const suspiciousHumanHits = [];

  for (const c of clicks) {
    const ua = (c.ua || "").toLowerCase();
    const isMob = /mobile|android|iphone|ipad|ipod/.test(ua);
    if (isMob) {
      mobileCount++;
    } else {
      desktopCount++;
      desktopHits.push(c);
    }

    // Check for reviewer countries (US, IE, GB, DE, NL, SG, CA, SE, DK, IL) on desktop or without FB in-app browser
    const isInApp = /fban|fbav|fb_iab|instagram|whatsapp|messenger|tiktok/.test(ua);
    if (!isInApp && ["US", "IE", "GB", "DE", "NL", "SG", "CA", "SE", "DK", "IL", "FI", "FR"].includes(c.country)) {
      suspiciousHumanHits.push(c);
    }
  }

  console.log(`=== 5,000 CLEAN HUMAN CLICKS SAMPLE ===`);
  console.log(`Mobile hits: ${mobileCount} (${((mobileCount / clicks.length) * 100).toFixed(2)}%)`);
  console.log(`Desktop hits allowed to OFFER: ${desktopCount} (${((desktopCount / clicks.length) * 100).toFixed(2)}%)`);
  console.log(`Tier-1 / Reviewer Country Non-InApp hits allowed to OFFER: ${suspiciousHumanHits.length}`);

  console.log(`\n--- Sample Desktop Hits Routed to OFFER ---`);
  desktopHits.slice(0, 20).forEach((h) => {
    console.log(`${h.created_at} | country=${h.country} | ip=${h.ip} | ref=${h.referer_host} | route=${h.routed_to} | ua=${(h.ua || "").slice(0, 90)}`);
  });

  console.log(`\n--- Sample Tier-1 Non-InApp Hits Routed to OFFER ---`);
  suspiciousHumanHits.slice(0, 20).forEach((h) => {
    console.log(`${h.created_at} | country=${h.country} | ip=${h.ip} | ref=${h.referer_host} | route=${h.routed_to} | ua=${(h.ua || "").slice(0, 90)}`);
  });
}

run().catch(console.error);
