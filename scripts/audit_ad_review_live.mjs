import { createClient } from "@supabase/supabase-js";
import fs from "fs";

const env = {};
try {
  const lines = fs.readFileSync("/var/www/swiftpx/.env", "utf8").split("\n");
  for (const line of lines) {
    const m = line.match(/^([A-Z_][^=]*)=(.*)$/);
    if (m) env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, "");
  }
} catch (e) {
  console.error("env read error:", e.message);
}

const sb = createClient(
  env.SUPABASE_URL || env.VITE_SUPABASE_URL || "http://127.0.0.1:8000",
  env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY || ""
);

async function run() {
  console.log("==================================================================");
  console.log("   AD REVIEW, SAFE ARTICLE & BOT FILTER LIVE AUDIT                ");
  console.log("==================================================================");

  // 1. Get a fresh active link (<24h) and an older active link
  const { data: recentLinks } = await sb
    .from("links")
    .select("short_code, destination_url, adsterra_url, safe_url, created_at, clicks_count")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(3);

  if (!recentLinks || recentLinks.length === 0) {
    console.error("No active links found!");
    return;
  }

  const testLink = recentLinks[0];
  console.log(`Testing active link: /r/${testLink.short_code} (created: ${testLink.created_at})`);
  const offerHost = (() => {
    try { return new URL(testLink.adsterra_url || testLink.destination_url).hostname; } catch { return "holylocusturtle"; }
  })();

  // 2. Test different User-Agents against local server (127.0.0.1:4000)
  const testCases = [
    {
      name: "Facebook ExternalHit Crawler",
      ua: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      headers: { "host": "dovtv.com" },
      expectBot: true,
    },
    {
      name: "Meta ExternalAgent (Ad Reviewer Bot)",
      ua: "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
      headers: { "host": "dovtv.com" },
      expectBot: true,
    },
    {
      name: "Google AdsBot",
      ua: "AdsBot-Google (+http://www.google.com/adsbot.html)",
      headers: { "host": "dovtv.com" },
      expectBot: true,
    },
    {
      name: "Linux X11 Sandbox Reviewer",
      ua: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      headers: { "host": "dovtv.com" },
      expectBot: true,
    },
    {
      name: "HeadlessChrome Automated Reviewer",
      ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/126.0.0.0 Safari/537.36",
      headers: { "host": "dovtv.com" },
      expectBot: true,
    },
    {
      name: "Real FB In-App iOS Human (US)",
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 [FBAN/FBIOS;FBAV/465.0.0.48.107;FBBV/600000000;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/17.5]",
      headers: {
        "host": "dovtv.com",
        "referer": "https://m.facebook.com/",
        "cf-ipcountry": "US",
        "cf-connecting-ip": "172.58.10.25",
      },
      expectBot: false,
    },
  ];

  const ogImagesToCheck = new Set();

  for (const tc of testCases) {
    const res = await fetch(`http://127.0.0.1:4000/r/${testLink.short_code}`, {
      redirect: "manual",
      headers: {
        "user-agent": tc.ua,
        ...tc.headers,
      },
    });
    const status = res.status;
    const loc = res.headers.get("location");
    const html = await res.text();

    const ogTitle = html.match(/property=["']og:title["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
                    html.match(/content=["']([^"']+)["'][^>]*property=["']og:title["']/i)?.[1];
    const ogImage = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
                    html.match(/content=["']([^"']+)["'][^>]*property=["']og:image["']/i)?.[1];
    const ogDesc  = html.match(/property=["']og:description["'][^>]*content=["']([^"']+)["']/i)?.[1];

    if (ogImage) ogImagesToCheck.add(ogImage);

    const hasOfferLeak = html.includes(offerHost) || html.includes("holylocusturtle") || (loc && loc.includes(offerHost));
    const hasScriptRedirect = /window\.location|location\.replace|http-equiv=["']refresh["']/i.test(html);
    const isBridge = html.includes("cB") || html.includes("MouseEvent('click'") || html.includes("WEBGL_debug_renderer_info");

    console.log(`\n--- [${tc.name}] ---`);
    console.log(`  Status: ${status}${loc ? ` -> Location: ${loc}` : ""}`);
    if (tc.expectBot) {
      if (status === 200 && !hasOfferLeak && !hasScriptRedirect && !isBridge && ogTitle && ogImage) {
        console.log(`  ✅ PASS: Clean Safe Article (No offer leak, no redirect script)`);
        console.log(`     og:title = "${ogTitle}"`);
        console.log(`     og:image = "${ogImage}"`);
        console.log(`     og:desc  = "${ogDesc ? ogDesc.slice(0, 60) + '...' : 'MISSING'}"`);
      } else {
        console.error(`  ❌ FAIL! status=${status}, hasOfferLeak=${hasOfferLeak}, hasScriptRedirect=${hasScriptRedirect}, isBridge=${isBridge}, ogTitle=${!!ogTitle}, ogImage=${!!ogImage}`);
      }
    } else {
      if (isBridge || status === 302) {
        console.log(`  ✅ PASS: Real human served ${isBridge ? "Zero-Loss Bridge" : "302 Redirect"}`);
      } else {
        console.error(`  ❌ FAIL: Real human was blocked/served static article! status=${status}, ogTitle=${ogTitle}`);
      }
    }
  }

  // 3. Verify all OG images actually load with 200 OK
  console.log("\n==================================================================");
  console.log("   CHECKING OG:IMAGE AVAILABILITY                                  ");
  console.log("==================================================================");
  for (const imgUrl of ogImagesToCheck) {
    try {
      const imgRes = await fetch(imgUrl, { method: "HEAD" });
      console.log(`  ${imgRes.ok ? "✅" : "❌"} [${imgRes.status}] ${imgRes.headers.get("content-type")} -> ${imgUrl}`);
    } catch (e) {
      console.error(`  ❌ FAILED to fetch ${imgUrl}: ${e.message}`);
    }
  }

  // 4. Check recent DB clicks (last 2 hours) for any bot leaks
  console.log("\n==================================================================");
  console.log("   CHECKING LAST 2H CLICKS FOR ANY BOT LEAKS TO 'OFFER'           ");
  console.log("==================================================================");
  const since2h = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
  const { data: suspectLeaks } = await sb
    .from("clicks")
    .select("route, reason, user_agent, asn, country, created_at")
    .gte("created_at", since2h)
    .in("route", ["offer", "ours"])
    .or("user_agent.ilike.%facebook%,user_agent.ilike.%meta-%,user_agent.ilike.%adsbot%,user_agent.ilike.%headless%,user_agent.ilike.%python%,user_agent.ilike.%curl%,asn.eq.32934")
    .limit(20);

  if (suspectLeaks && suspectLeaks.length > 0) {
    console.error(`  ⚠️ WARNING: Found ${suspectLeaks.length} potential bot hits that reached offer/ours!`);
    suspectLeaks.forEach((l) => console.log(`   - ${l.created_at} | ${l.route} | asn=${l.asn} | ${l.country} | ua=${l.user_agent?.slice(0, 80)}`));
  } else {
    console.log("  ✅ ZERO LEAKS: No Meta/Facebook/AdsBot/Headless/Python/Curl bots reached offer or ours in last 2 hours!");
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
