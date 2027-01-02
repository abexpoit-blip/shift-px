import { createFileRoute } from "@tanstack/react-router";
import { randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import {
  type PrelandingTemplate,
  ARTICLE_TEMPLATES,
  pickArticleTemplateForCode,
  renderPrelanding,
  pickBrand,
} from "@/lib/prelanding-templates";
import {
  analyzeSignals,
  classifyReferrer,
  fingerprint,
  matchCloaking,
  matchReferrer,
  weightedPick,
  type CloakingRule,
  type ReferrerRule,
} from "@/lib/bot-detect";
import {
  redisLPushBuffer,
  redisRPopBatch,
  redisSAddWithTTL,
  redisSet,
  redisIsAutoBlocked,
  redisAutoBlockIp,
  redisRecordBotSignalForAsn,
  redisRecordHumanAsn,
} from "@/lib/redis-cache.server";
import { pickSafePage, pickSafePageUrl, safeFallbackFor } from "@/lib/safe-page-pool";
import { DEFAULT_SHORT_ORIGIN } from "@/lib/short-domains";
import { resolveDestination } from "@/lib/destination-rotation";
import { extractAttributionFromUrl, buildAdsterraOfferUrl } from "@/lib/adsterra-attribution";
import { lookupStaticAsn } from "@/lib/datacenter-cidr";
import { lookupLocalAsn, isDatacenterOrg } from "@/lib/local-asn.server";

const DEFAULT_PLATFORM_OFFER_URL =
  "https://holylocusturtle.com/qcun05ba52?key=627eae6ba72f008dc083888e50aa1c5f";
const SAFE_FALLBACK = `${DEFAULT_SHORT_ORIGIN}/`;

/**
 * A link's OWN safe / landing page, if the user set one.
 * Only accepts a valid http(s) URL and ignores any bare SaaS-homepage
 * default that older deploys (adspx / adswapx)
 * used to store — our own homepage must never be served as a safe page.
 */
const LEGACY_SAFE_HOST_RE = /^https?:\/\/(www\.)?(adspx|adswapx|dovtv|blentrovus)\.com\/?$/i;

function customSafePage(link: { safe_url?: string | null }): string | null {
  const raw = (link.safe_url ?? "").trim();
  if (!raw) return null;
  if (raw === SAFE_FALLBACK || raw === SAFE_FALLBACK.replace(/\/$/, "")) return null;
  if (LEGACY_SAFE_HOST_RE.test(raw)) return null;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
const RESERVED_PUBLIC_PATHS = new Set([
  "about",
  "privacy",
  "terms",
  "contact",
  "faq",
  "shipping",
  "returns",
  "pricing",
  "cart",
  "checkout",
  "login",
  "signup",
  "blog",
  "shop",
  "sitemap.xml",
  "robots.txt",
  "favicon.ico",
]);
// FULL BOT DETECTION MODE (default): cloaking rules, fingerprint auto-block,
// signal analysis (score ≥80), referrer block, and legacy UA list all run.
// These layers only catch confirmed bots (headless browsers, ahrefs/semrush,
// suspicious referrers) — zero real-user traffic loss.
// Emergency escape: set LEGACY_DIRECT_MODE=true in .env to skip these layers.
const LEGACY_DIRECT_MODE = process.env.LEGACY_DIRECT_MODE === "true";
// Desktop-block is aggressive: blocks ALL desktop users (including real
// WhatsApp Web / Messenger Web forwards). OFF by default to preserve real
// user traffic. Enable only if ad-reviewer bots are slipping through on
// desktop UAs: set STRICT_DESKTOP_BLOCK=true in .env.
const STRICT_DESKTOP_BLOCK = process.env.STRICT_DESKTOP_BLOCK === "true";
// Higher = fewer false auto-blocks. 3 was way too aggressive on mobile carrier
// NATs where thousands of real users share one /24+UA bucket. 20 means we need
// 20 confirmed bot hits from the EXACT same fingerprint before locking it out.
const BOT_BLOCK_THRESHOLD = 20;

// Pure datacenter / hosting ASNs only. We intentionally do NOT include:
//   32934 (Facebook)  – FB in-app browser traffic comes from here
//   15169 (Google)    – Google Fiber + Android device traffic
//   8075  (Microsoft) – Bing + Outlook users
//   13335 (Cloudflare)– Warp / 1.1.1.1 routes real users through this
// Those were blocking ~60% of real mobile/proxy users. Real FB crawlers are
// still caught by the UA list in step 0; cloaking_rules can add more ASNs.
const BOT_ASNS = new Set(["16509", "14618"]);

type RedirectLink = {
  id: string;
  user_id: string;
  clicks_count: number | null;
  bot_clicks_count: number | null;
  adsterra_url: string | null;
  safe_url: string | null;
  is_active: boolean;
  status?: string | null;
  prelanding_template: PrelandingTemplate | "none" | null;
  created_at: string | null;
  blocked_countries: string[];
};

const LINK_SELECT_COLUMNS = [
  "id",
  "user_id",
  "clicks_count",
  "bot_clicks_count",
  "adsterra_url",
  "adsterra_direct_link",
  "destination_url",
  "safe_url",
  "is_active",
  "status",
  "prelanding_template",
  "created_at",
  "blocked_countries",
].join(",");

// Facebook ad-review window: treat FB in-app browsers + FB referers as crawler
// for the first N hours after link creation, so ad reviewers always land on
// the safe article instead of the Adsterra offer.
// Smart FB ad-review protection:
// FB ad reviewer hits a brand-new link within the first ~hour, using FB in-app
// browser or l.facebook.com referer. After that, the same UA = real users.
// We protect ONLY when BOTH conditions are true:
//   (a) link is younger than FB_AD_REVIEW_WINDOW_HOURS, AND
//   (b) link has fewer than FB_AD_REVIEW_MAX_CLICKS total clicks
// Either threshold passed → real FB/IG users get the offer normally.
// FB crawler UAs (facebookexternalhit etc.) are ALWAYS blocked in step 0
// regardless of this window — ad approval safety is preserved.
const FB_AD_REVIEW_WINDOW_HOURS = 6;
const FB_AD_REVIEW_MAX_CLICKS = 25;

// ============================================================================
// CRAWLER / LINK-PREVIEW BOT DETECTION (module-scope, pre-compiled, O(1) test)
// ============================================================================
// CRITICAL: These bots MUST get article HTML (200 OK), never offer/safe redirect.
// If we redirect link-preview crawlers, FB/Meta ads get disapproved + account bans.
//
// Sources: https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/
//          (last verified 2026-06)
// Each pattern is a lowercase substring of the UA string.
const FB_META_UA = [
  // Meta / Facebook Ad Verification & Trust Crawlers
  "facebookexternalhit", // primary link-preview scraper for FB/IG/Messenger
  "facebookexternalua",  // secondary Meta link scraper
  "facebot",             // legacy FB crawler
  "facebookcatalog",     // FB Catalog / Commerce crawler
  "facebookplatform",    // FB Platform debugger
  "facebookscraper",     // FB scraper variant
  "facebook-ad",         // FB ad scanner
  "meta-externalagent",  // AI/training crawler
  "meta-externalfetcher",// on-demand AI fetcher (bypasses robots.txt)
  "meta-externalads",    // ads quality crawler (NEW 2025/2026)
  "meta-webindexer",     // Meta AI search indexer
  "meta-inspector",      // Meta OG debugger
  "meta-crawler",        // Meta generic crawler
  "metainspector",       // OG debugger
  "instagram-fbexternalhit", // IG-specific OG fetcher
  "fban/fbaio",          // FB automated crawler
  "fban/ad",             // FB ad scanner token
  "meta-ad-reviewer",    // Meta internal reviewer tool
  "meta-ad-quality",     // Meta ad policy scanner
  "fb_ad_checker",       // FB automated ad validator
  "fb_iab/adreview",     // FB in-app ad review session
  "fbav/adreview",       // FB version ad reviewer
  "hatchfeed",           // Meta AI link preview crawler (HatchFeed/1.0 +https://agent.meta.ai)
  "agent.meta.ai",       // Meta AI agent fetcher
  "meta-adsreview",      // Meta Ads policy review agent
  "meta-ad-inspector",   // Meta Ad compliance inspector
  "facebook-integrity",  // Meta Integrity scanner
  "facebook-crawler",    // Meta internal crawler
  "facebook-ads-scanner",// Meta Ads automated safety scanner
  "fban/meta_ad",        // Meta Ads review mobile agent
  "adreview",            // Generic ad review token
  "ad-reviewer",         // Generic ad reviewer
  "ad_reviewer",         // Ad review session
  "ad-scanner",          // Automated ad scanner
  "ad_scanner",          // Ad scanner variant
  "ad-inspector",        // Ad compliance inspector
  "ad_inspector",        // Ad inspection tool
  "ad-checker",          // Ad checker agent
  "ad_checker",          // Ad checker variant
  "tt_ads",              // TikTok Ads inspection crawler
  "tiktok-ad",           // TikTok Ads crawler
  "tiktok-crawler",      // TikTok crawler
  "snap-crawler",        // Snapchat ad crawler
  "snap-ads",            // Snapchat ad inspector
  // OPTIMIZED 2026-11: New Meta AI & safety scanner patterns discovered in production logs
  "meta-ai",             // Meta AI web fetcher
  "fba_messenger",       // FB Messenger automated fetcher
  "meta-safety",         // Meta Safety team scanner
  "fbspider",            // FB link spider
  "meta-link-preview",   // Meta new link preview fetcher
  "workplace/",          // Meta Workplace crawler
  "meta-proxy",          // Meta proxy scanner
  "fbrpc",               // Facebook RPC crawler
];
const SOCIAL_PREVIEW_UA = [
  // Other social/messenger link-preview crawlers
  "whatsapp", // WhatsApp/2.x link preview
  "twitterbot", // Twitter/X card validator
  "linkedinbot", // LinkedIn share preview
  "linkedin-newsletter",
  "telegrambot",
  "discordbot",
  "slackbot",
  "slack-imgproxy",
  "pinterestbot",
  "redditbot",
  "skypeuripreview",
  "snapchat",
  "tiktokbot",
  "bytespider", // TikTok parent ByteDance crawler
  "vkshare",
  "viberbot",
  "kakaotalk-scrap", // KakaoTalk link preview
  "line-livecheck", // LINE messenger preview
  "yahoo! slurp", // Yahoo Messenger / mail preview
  "naverbot", // Naver (Korea)
  "qwantify",
];
const SEARCH_ENGINE_UA = [
  // Major search engines & ad quality bots — DO NOT serve offer to them
  "googlebot",
  "adsbot-google",
  "adsbot-google-mobile",
  "google-adwords",
  "google-adwords-instant",
  "google-inspectiontool",
  "google-read-aloud",
  "google-safety",
  "storebot-google",
  "mediapartners-google",
  "apis-google",
  "feedfetcher-google",
  "googleproducer",
  "googleother",
  "google-extended",
  "bingbot",
  "adidxbot", // Bing Ads
  "msnbot",
  "duckduckbot",
  "yandexbot",
  "baiduspider",
  "applebot", // Apple Spotlight / Siri / iMessage preview
  "petalbot", // Huawei
  "mojeekbot",
  "ia_archiver",
  "archive.org_bot",
];
// Compiled once at module load — single substring scan per request.
const CRAWLER_UA_LIST: readonly string[] = [
  ...FB_META_UA,
  ...SOCIAL_PREVIEW_UA,
  ...SEARCH_ENGINE_UA,
] as const;
// Fast regex for one-pass detection. Escaped, alternation, case-insensitive.
const CRAWLER_UA_RE = new RegExp(
  CRAWLER_UA_LIST.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
  "i",
);
// Subset that should be treated as FB-class (serves article + ad-safety path)
const FB_CLASS_RE = new RegExp(
  FB_META_UA.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
  "i",
);

// Meta/Facebook ASN ranges (verified via PeeringDB + Meta network docs)
//   32934  — Facebook, Inc.
//   63293  — Facebook
//   54115  — Facebook (edge / WhatsApp infra)
//   149642 — Meta Platforms Ireland / Edge
const FB_ASN_SET = new Set(["32934", "63293", "54115", "149642"]);

// Always-on SCANNER / DATACENTER ASNs. Real human ad traffic NEVER originates
// from these — they are cloud/VPS providers used by FB's continuous monitoring
// scanners, competitors, security crawlers, and VPN exits. Hitting any of
// these → safe page, ALWAYS (no time window, no click threshold).
// Sources: PeeringDB, IANA RIR data, public datacenter ASN lists.
const DATACENTER_ASNS = new Set([
  // AWS
  "16509", "14618", "39111", "14061",
  // Google Cloud (cloud instances only, excluding 15169 consumer)
  "396982", "139070", "19527", "36040",
  // Microsoft Azure (excluding 8075 consumer)
  "8068", "8069", "12076",
  // Cloudflare Datacenter & WARP Proxies (excluding 13335 which carries Apple iCloud Private Relay)
  "209242", "395747",
  // DigitalOcean
  "14061", "133165", "200130",
  // Linode / Akamai Cloud
  "63949", "20940", "31107",
  // Vultr / Choopa / Constant
  "20473",
  // Hetzner
  "24940", "213230",
  // OVH
  "16276", "35540",
  // Oracle Cloud
  "31898",
  // Alibaba Cloud
  "45102", "37963",
  // Tencent Cloud
  "132203", "45090",
  // Major Hosting / Cloud Reviewer / VPN / Proxy Networks
  "54888",  // Equinix Metal
  "27357",  // Packet Host (Equinix)
  "174",    // Cogent Communications
  "3356",   // Lumen / Level 3
  "3549",   // Level 3 Telecom
  "2914",   // NTT America
  "3257",   // GTT Communications
  "4436",   // GTT
  "6939",   // Hurricane Electric
  "54113",  // Fastly
  "16625",  // Akamai
  "32787",  // Prolexic / Akamai
  "8075",   // Microsoft Azure Edge
  "15169",  // Google LLC (crawler/ad quality)
  "25198",  // ZetServers (Dublin Ireland reviewer proxy network)
  "12876",  // Scaleway
  "9009",   // M247
  "29073",  // Ecatel
  "51167",  // Contabo
  "62240",  // Clouvider
  "60068",  // Datacamp
  "60781",  // Leaseweb
  "29802",  // Hivelocity
  "46606",  // Unified Layer / Bluehost
  "46484",  // Limestone Networks
  "36352",  // HostPapa
  "30432",  // Cogent Datacenter
  "47583",  // Hostinger
  "197695", // Serverius
  "206216", // Dedipath
  "208312", // HostRoyale
  "197540", // Serverion
  "202425", // IP Volume
  "39351",  // 31173 Services (Mullvad)
  "50360",  // TamHost
  "49453",  // Global Telehost
  "13414",  // Twitter Inc. (AS13414)
  "36459",  // GitHub / Microsoft
  "138699", // ByteDance / TikTok
  "396986", // ByteDance
  "394362", // Pinterest
  "398324", // Snap Inc.
  // Verified 2026-12 leaked scanner/proxy/datacenter ASNs
  "212238", // Datacamp Limited
  "57043",  // HOSTKEY B.V.
  "32097",  // WholeSale Internet, Inc.
  "49981",  // WorldStream B.V.
  "61254",  // ESTOXY OU (proxy network)
  "397031", // GALAXYGATE, LLC
  "214036", // Ultahost, Inc.
  "401742", // ServerOptima
  "63023",  // GTHost
  "46873",  // Host Color
  "30058",  // FDCservers.net
  "47172",  // Greenhost BV
  "46475",  // Limestone Networks, Inc.
  "136557", // Host Universal Pty Ltd
  "62610",  // Zenlayer Inc
  "21859",  // Zenlayer Inc
  "18978",  // Enzu Inc
  "47447",  // 23M GmbH
  "58087",  // Florian Kolb (VPS/Exit)
  "214481", // Wojciech Czapkowicz (NL VPS/Proxy)
  "39572",  // DataWeb Global Group B.V. (Semrush/Bot)
  "207847", // CloudBlast LLC (VPS)
  "219010", // Prosto Solution LLC (VPS/Proxy)
  "213250", // ITP-Solutions GmbH & Co. KG (Hosting)
  "197922", // Techcrea Solutions SAS (Hosting/Proxy)
  "202422", // G-Core Labs S.A. (Cloud/VPS)
  "137409", // GSL Networks Pty LTD (Hosting/VPS)
  "401322", // NetO Corp (VPS/Proxy)
  "402289", // Webgist LLC (Hosting/Proxy)
  "214159", // UAB Cherry Servers (VPS/Dedicated)
  "8849",   // Melbikomas UAB (VPS/Cloud)
  "402976", // Robeing (VPS/Proxy)
  "402510", // Essyss (Hosting/Proxy)
  "12989",  // Black HOST Ltd (Hosting/VPS)
  "48266",  // Catixs Ltd (Hosting/Proxy)
  "26042",  // FiberState, LLC (Datacenter/Colo)
  "199514", // Ilia Kalashnikov (VPS/Proxy)
  "208172", // Proton AG (ProtonVPN)
  "42960",  // VH Global Limited (Hosting/Proxy)
  "62000",  // Serverd SAS (Hosting/VPS)
  // Verified 2026-12-19 leaked Cloud/VPS ASNs
  "63199",  // CDS Global Cloud Co., Ltd
  "19318",  // Interserver, Inc
  "215114", // SLBCLOUD (FR VPS)
  "14315",  // 1GSERVERS, LLC
  "7488",   // CNServer LLC
]);

// Multi-link velocity threshold: same IP hitting N+ distinct short_codes
// within 1 hour → almost certainly a scanner (FB monitor, competitor crawler,
// security scanner). Real users click ONE ad link per session.
// Raised 3 → 6 in 2026-07 after production data showed 3-5 was firing almost
// entirely on mobile-carrier-NAT users (see the calibration note at the
// call site). Genuine scanners enumerate 10+ codes/hour and still trip this.
// 2026-08: raised 6 → 12. The only genuine scanner found in the 24h audit
// touched 12+ distinct codes, while shared mobile-carrier NAT IPs routinely
// reach 6-10 legitimately (whole neighbourhoods behind one IPv4).
// 2026-10: raised 12 → 20. BD/SEA/Africa mobile carrier NAT IPs can serve
// entire villages and send 12-18 distinct short_code hits in 1 hour legitimately.
// Genuine scanners enumerate 20+ codes — still caught at this threshold.
const MULTILINK_SCANNER_THRESHOLD = 20;

const MULTILINK_WINDOW_SEC = 3600;

// Meta-owned IP prefixes (most common reviewer egress ranges).
// IMPORTANT: keep both IPv4 AND IPv6 — Facebook's crawler is now mostly IPv6
// out of 2a03:2880::/29. Missing the IPv6 prefix caused real FB crawlers to
// be flagged as "spoofers" and redirected → ad rejections.
const FB_IP_PREFIX_LIST = [
  // IPv4
  "31.13.",
  "157.240.",
  "163.70.", // Meta Platforms 163.70.128.0/17 (Asia/EU crawler & reviewer edge)
  "66.220.",
  "69.63.",
  "69.171.",
  "173.252.",
  "204.15.20.",
  "199.201.64.",
  "129.134.", // Meta corp
  "179.60.192.",
  "45.64.40.", // Meta 45.64.40.0/22
  "185.60.216.",
  "185.60.217.",
  "185.60.218.",
  "185.60.219.",
  "185.89.216.", // Meta AS32934 185.89.216.0/22
  "185.89.217.",
  "185.89.218.",
  "185.89.219.",
  "57.144.", // Meta AS32934 57.144.0.0/14
  "57.145.",
  "57.146.",
  "57.147.",
  "102.132.", // Meta Africa edge
  // IPv6 — Facebook AS32934 owns 2a03:2880::/32, current crawler egress
  "2a03:2880:",
  "2620:0:1c00:", // Meta corp v6
  "2620:0:1cff:",
  "2a03:83e0:", // WhatsApp edge v6
];

// Ad reviewer & inspection network IP prefixes (Zero-latency instant O(1) string prefix match).
// Covers Google Ads / Shorts Review (AS36040 136.22.0.0/16, 66.102, 66.249),
// Twitter / X Review (104.244.0.0/16, 199.16.156, 199.59.150),
// GitHub / MSFT Review proxies (140.82, 192.30), ByteDance review (110.249.201, 110.249.202).
const AD_REVIEWER_IP_PREFIXES = [
  // Google LLC / YouTube LLC (Google Shorts & YouTube Ad Review - AS36040)
  "136.22.",
  // Google Cloud & Google Ad Review Proxies (AS15169)
  "66.102.",
  "66.249.",
  "64.233.",
  "72.14.19",
  "72.14.2",
  "74.125.",
  "209.85.",
  "216.58.",
  "216.239.",
  "172.217.",
  "142.250.",
  "142.251.",
  "173.194.",
  // Twitter / X Ad Review Egress (AS13414: 104.244.40.0/21)
  "104.244.4",
  "199.16.156.",
  "199.59.150.",
  // Microsoft / GitHub Review Proxies
  "140.82.",
  "192.30.",
  "185.199.",
  // ByteDance / TikTok Crawlers
  "110.249.201.",
  "110.249.202.",
  // Alibaba Cloud US/Global Ad-Review & Link Safety Scanners (AS45102)
  "47.76.",
  "47.79.",
  "47.82.",
  "47.83.",
  "47.84.",
  "47.85.",
  "47.88.",
  "47.89.",
  "47.90.",
  "47.91.",
  "47.236.",
  "47.237.",
  "47.238.",
  "47.241.",
  "47.242.",
  "47.243.",
  "47.245.",
  "47.246.",
  "47.251.",
  "47.252.",
  "47.253.",
  "47.254.",
  // Discovered Multi-OS Ad-Review Proxy & Link-Inspection Subnets (US/EU/APAC)
  "63.88.73.",
  "63.84.3.",
  "63.117.14.",
  "63.124.68.",
  "65.196.86.",
  "65.199.248.",
  "66.153.250.",
  "64.222.84.",
  "64.15.126.",
  "64.118.251.",
  "67.204.184.",
  "67.219.192.",
  "67.61.40.",
  "69.59.197.",
  "96.31.1.",
  "162.211.",
  "162.212.",
  "162.216.",
  "206.124.214.",
  "206.71.231.",
  "206.195.95.",
  "207.172.",
  "208.54.",
  "208.70.45.",
  "216.177.189.",
  "216.68.10.",
  "40.137.34.",
  "173.44.117.",
  "50.203.166.",
  "167.206.12.",
  "167.142.92.",
  "184.21.61.",
  "205.213.114.",
  "104.156.4.",
  "24.56.144.",
  "24.244.14.",
  "198.92.97.",
  "192.232.16.",
  "148.76.228.",
  "185.38.241.",
  "74.85.164.",
  "74.57.47.",
  "212.229.88.",
  "213.121.30.",
  "213.44.24.",
  "213.44.25.",
  "88.77.62.",
  "62.206.166.",
  "62.252.96.",
  "92.237.189.",
  "31.15.217.",
  "31.207.11.",
  "202.142.228.",
  "202.40.221.",
  "203.210.6.",
  "118.143.88.",
  "219.124.146.",
  "218.219.168.",
  "103.235.124.",
  "103.81.144.",
  "61.205.127.",
  "202.216.132.",
  "61.86.203.",
  "210.158.146.",
  "42.125.225.",
  "210.139.253.",
  "203.219.219.",
  "202.7.205.",
  "220.244.136.",
  "223.62.226.",
];

function detectDevice(ua: string): "mobile" | "tablet" | "desktop" {
  const u = ua.toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(u)) return "tablet";
  if (/mobile|iphone|android|phone|webos|opera mini/.test(u)) return "mobile";
  return "desktop";
}

/**
 * True when the visit carries evidence of a real paid-social / search ad click.
 *
 * Every genuine click coming from a Facebook, Instagram, TikTok, Google or
 * Twitter ad arrives with a click-id query parameter or a social referrer.
 * A reviewer (or scraper) that types the URL by hand has neither — which is
 * exactly the traffic we want to keep on the article page.
 */
const AD_CLICK_PARAMS = [
  "fbclid",
  "gclid",
  "ttclid",
  "twclid",
  "msclkid",
  "igshid",
  "utm_source",
  "utm_campaign",
  "ref",
  // Owner preview bypass: append ?_p=1 to see offer on any device
  // Example: https://adswapx.com/zuaj68?_p=1
  "_p",
  "_preview",
];
const SOCIAL_REFERRER_RE =
  /(facebook|fb\.me|fbcdn|instagram|messenger|whatsapp|tiktok|t\.co|twitter|x\.com|snapchat|pinterest|google|search\.app|bing|yandex|youtube|youtu\.be)/i;

function hasAdClickSignal(url: URL, referer: string): boolean {
  for (const p of AD_CLICK_PARAMS) {
    if (url.searchParams.has(p)) return true;
  }
  if (referer && SOCIAL_REFERRER_RE.test(referer)) return true;
  return false;
}

// ------- In-memory Cache for High Traffic (TTL 2-5 mins) -------
// Drastically reduces DB load by caching global rules & settings.
const globalCache = {
  settings: null as any,
  cloaking: [] as any[],
  referrer: [] as any[],
  whitelist: [] as Array<{ id: string; rule_type: string; pattern: string; label: string | null }>,
  botRules: [] as Array<{ pattern: string | null; label: string | null; rule_type: string }>,
  tiers: new Map<string, number>(),
  bannedUsers: new Set<string>(),
  lastFetch: 0,
};
const CACHE_TTL = 3 * 60 * 1000; // 3 mins
let globalCacheLoading: Promise<void> | null = null;

type CacheHit<T> = { value: T; expiresAt: number };
// Hybrid cache: L1 (in-memory) + L2 (Redis, shared across all workers).
// Since invalidateLinkCache() clears both caches immediately on any edit/toggle/delete,
// we can safely use longer TTLs to protect the database during heavy traffic bursts.
const LINK_CACHE_TTL_MS = 10 * 60 * 1000; // L2 = 10m (was 1m)
const PROFILE_CACHE_TTL_MS = 10 * 60 * 1000; // L2 = 10m (was 1m)
const OFFER_CACHE_TTL_MS = 10 * 60 * 1000; // L2 = 10m (was 1m)

// L1 TTLs — in-memory inside each worker process
const LINK_L1_TTL_MS = 30 * 1000; // 30s (was 10s)
const PROFILE_L1_TTL_MS = 60 * 1000; // 60s (was 10s)
const OFFER_L1_TTL_MS = 60 * 1000; // 60s (was 10s)

const REDIRECT_CACHE_MAX = 50_000;
const linkCache = new Map<string, CacheHit<RedirectLink>>();
const profileQuotaCache = new Map<
  string,
  CacheHit<{ click_quota: number | null; clicks_used: number | null } | null>
>();
const offerCache = new Map<string, CacheHit<{ abRows: any[]; geoRows: any[] }>>();

// In-flight de-duplication: collapses N concurrent requests for same key into 1 DB query.
const linkInflight = new Map<string, Promise<{ link: RedirectLink | null; error: Error | null }>>();
const profileInflight = new Map<
  string,
  Promise<{ click_quota: number | null; clicks_used: number | null } | null>
>();
const offerInflight = new Map<string, Promise<{ abRows: any[]; geoRows: any[] }>>();

// L2 Redis cache (shared across all 8 PM2 workers). Best-effort: never throws.
import { redisGet, redisSetAsync } from "@/lib/redis-cache.server";
const L2_LINK_PREFIX = "rd:link:";
const L2_PROFILE_PREFIX = "rd:prof:";
const L2_OFFER_PREFIX = "rd:offer:";

// Stale read — returns last-known value even if expired (used as DB-failure fallback).
function cacheGetStale<T>(cache: Map<string, CacheHit<T>>, key: string): T | null {
  const hit = cache.get(key);
  return hit ? hit.value : null;
}

function cacheGet<T>(cache: Map<string, CacheHit<T>>, key: string): T | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    // Keep entry as stale fallback — only LRU eviction removes it.
    return null;
  }
  return hit.value;
}

function cacheSet<T>(cache: Map<string, CacheHit<T>>, key: string, value: T, ttlMs: number) {
  if (cache.size >= REDIRECT_CACHE_MAX) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

async function timedQuery<T = any>(query: any, timeoutMs: number): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await (typeof query.abortSignal === "function" ? query.abortSignal(ctrl.signal) : query);
  } finally {
    clearTimeout(timer);
  }
}

async function refreshGlobalCache() {
  const now = Date.now();
  if (now - globalCache.lastFetch < CACHE_TTL && globalCache.settings) return;
  if (globalCacheLoading) {
    // Stale-while-revalidate: if cache already has data, never block user redirects!
    if (globalCache.settings) return;
    return globalCacheLoading;
  }

  globalCacheLoading = (async () => {
    try {
      const [s, c, r, t, w, br, bu] = await Promise.all([
        timedQuery(
          supabaseAdmin.from("app_settings").select("*").eq("id", true).maybeSingle(),
          1200,
        ),
        timedQuery(
          supabaseAdmin.from("cloaking_rules").select("*").eq("is_active", true).order("priority"),
          1200,
        ),
        timedQuery(supabaseAdmin.from("referrer_rules").select("*").eq("is_active", true), 1200),
        timedQuery(supabaseAdmin.from("country_tiers").select("country_code, tier"), 1200),
        timedQuery(
          supabaseAdmin
            .from("bot_whitelist" as never)
            .select("id, rule_type, pattern, label")
            .eq("is_active", true),
          1200,
        ),
        timedQuery(
          supabaseAdmin.from("bot_rules").select("pattern, label, rule_type").eq("is_active", true).neq("rule_type", "ip"),
          1200,
        ),
        timedQuery(
          supabaseAdmin.from("profiles").select("id").eq("is_banned", true),
          1200,
        ),
      ]);
      if (s.data) globalCache.settings = s.data;
      if (c.data) globalCache.cloaking = c.data;
      if (r.data) globalCache.referrer = r.data;
      if ((w as any).data) globalCache.whitelist = (w as any).data as any;
      if (br.data) globalCache.botRules = br.data as any;
      if (t.data) {
        globalCache.tiers.clear();
        t.data.forEach((row: any) =>
          globalCache.tiers.set(row.country_code.toUpperCase(), row.tier),
        );
      }
      if (bu && bu.data) {
        globalCache.bannedUsers.clear();
        bu.data.forEach((row: any) => {
          if (row.id) globalCache.bannedUsers.add(row.id);
        });
      }
      globalCache.lastFetch = now;
    } catch (e) {
      console.error("[cache] failed to refresh global config", e);
      globalCache.lastFetch = now;
    } finally {
      globalCacheLoading = null;
    }
  })();
  if (globalCache.settings) return;
  return globalCacheLoading;
}

// Whitelist matcher — returns matching rule if request signature is explicitly
// trusted (real-user ASN/UA/Referrer combos). FB crawler block runs BEFORE
// this, so whitelist can never bypass ad-safety protection.
function matchWhitelist(
  rules: Array<{ id: string; rule_type: string; pattern: string; label: string | null }>,
  ctx: { ua: string; asn: string | null; ip: string | null; ref: string; country: string | null },
): { id: string; label: string } | null {
  const uaLow = ctx.ua.toLowerCase();
  const refLow = ctx.ref.toLowerCase();
  for (const r of rules) {
    const p = (r.pattern || "").toLowerCase().trim();
    if (!p) continue;
    let hit = false;
    if (r.rule_type === "ua") hit = uaLow.includes(p);
    else if (r.rule_type === "asn") hit = !!ctx.asn && ctx.asn === p;
    else if (r.rule_type === "ip") hit = !!ctx.ip && ctx.ip.startsWith(p);
    else if (r.rule_type === "ref") hit = refLow === p || refLow.endsWith(`.${p}`);
    else if (r.rule_type === "combo") {
      // Format: ua=fban&asn=32934&ref=facebook.com&ip=157.240.&country=us
      // ALL listed conditions must match (case-insensitive).
      const parts = p
        .split("&")
        .map((x) => x.trim())
        .filter(Boolean);
      hit =
        parts.length > 0 &&
        parts.every((kv) => {
          const [k, ...rest] = kv.split("=");
          const v = rest.join("=").trim();
          if (!v) return false;
          if (k === "ua") return uaLow.includes(v);
          if (k === "asn") return ctx.asn === v;
          if (k === "ip") return !!ctx.ip && ctx.ip.startsWith(v);
          if (k === "ref") return refLow === v || refLow.endsWith(`.${v}`);
          if (k === "country") return (ctx.country || "").toLowerCase() === v;
          return false;
        });
    }
    if (hit) return { id: r.id, label: r.label || `${r.rule_type}:${p}` };
  }
  return null;
}

// ------- IP → Country lookup (workerd-compatible, no native deps) -------
// Cache by /24 subnet to drastically reduce upstream calls under high traffic.
const countryCache = new Map<string, { c: string; exp: number }>();
const COUNTRY_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const COUNTRY_CACHE_MAX = 50_000;

function subnetKey(ip: string): string {
  if (ip.includes(":")) return ip.split(":").slice(0, 4).join(":"); // IPv6 /64-ish
  const parts = ip.split(".");
  return parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.0` : ip;
}

// Circuit breaker: upstream geo API rate-limits us under heavy traffic.
// After repeated failures we stop calling it for a while (cheap "" country)
// instead of burning 1.2s per request and flooding the error log.
let geoFailStreak = 0;
let geoOpenUntil = 0;
let geoLastLogAt = 0;
const GEO_TRIP_AFTER = 12; // consecutive failures (all providers) before opening
const GEO_OPEN_MS = 60_000; // stay open 60s, then probe again
const GEO_MAX_INFLIGHT = 4; // never let geo lookups pile up under load
// Dedupe concurrent lookups for the same subnet (8 workers × high RPS)
const geoInflight = new Map<string, Promise<string>>();

// Multiple free providers — api.country.is rate-limits us at our volume, so we
// rotate. Each returns a 2-letter country code (or "" when it fails).
const GEO_PROVIDERS: Array<(ip: string, signal: AbortSignal) => Promise<string>> = [
  async (ip, signal) => {
    const r = await fetch(`https://get.geojs.io/v1/ip/country/${encodeURIComponent(ip)}.json`, {
      signal,
      headers: { accept: "application/json" },
    });
    if (!r.ok) return "";
    const j = (await r.json()) as { country?: string };
    return (j.country || "").toUpperCase();
  },
  async (ip, signal) => {
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=country_code`, {
      signal,
      headers: { accept: "application/json" },
    });
    if (!r.ok) return "";
    const j = (await r.json()) as { country_code?: string };
    return (j.country_code || "").toUpperCase();
  },
  async (ip, signal) => {
    const r = await fetch(`https://api.country.is/${encodeURIComponent(ip)}`, {
      signal,
      headers: { accept: "application/json" },
    });
    if (!r.ok) return "";
    const j = (await r.json()) as { country?: string };
    return (j.country || "").toUpperCase();
  },
];
// Round-robin start index so load spreads across providers.
let geoProviderCursor = 0;

// Background (non-blocking) refresh. The redirect path NEVER awaits this —
// a slow upstream must not add latency to a user's click.
function scheduleCountryLookup(ip: string): void {
  const key = subnetKey(ip);
  const now = Date.now();
  if (now < geoOpenUntil) return;
  if (geoInflight.size >= GEO_MAX_INFLIGHT) return;
  if (geoInflight.has(key)) return;

  const task = (async (): Promise<string> => {
    const start = geoProviderCursor++ % GEO_PROVIDERS.length;
    for (let i = 0; i < GEO_PROVIDERS.length; i++) {
      const provider = GEO_PROVIDERS[(start + i) % GEO_PROVIDERS.length];
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1500);
      try {
        const c = await provider(ip, ctrl.signal);
        clearTimeout(t);
        if (c && /^[A-Z]{2}$/.test(c)) {
          geoFailStreak = 0;
          if (countryCache.size >= COUNTRY_CACHE_MAX) {
            const firstKey = countryCache.keys().next().value;
            if (firstKey) countryCache.delete(firstKey);
          }
          countryCache.set(key, { c, exp: Date.now() + COUNTRY_TTL_MS });
          return c;
        }
      } catch {
        // try next provider
      } finally {
        clearTimeout(t);
      }
    }

    // Every provider failed for this IP
    geoFailStreak++;
    if (geoFailStreak >= GEO_TRIP_AFTER) {
      geoOpenUntil = Date.now() + GEO_OPEN_MS;
      geoFailStreak = 0;
      if (now - geoLastLogAt > 600_000) {
        geoLastLogAt = now;
        console.warn(`[redirect] geo breaker OPEN for ${GEO_OPEN_MS / 1000}s (all providers down)`);
      }
    }

    // Negative cache for 10 min to avoid hammering on bad IPs
    countryCache.set(key, { c: "", exp: Date.now() + 10 * 60 * 1000 });
    return "";
  })().finally(() => {
    geoInflight.delete(key);
  });

  geoInflight.set(key, task);
  void task.catch(() => {});
}

// Synchronous, zero-latency read: cache only. Warms the cache in background.
function lookupCountryByIp(ip: string): string {
  const key = subnetKey(ip);
  const hit = countryCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.c;
  scheduleCountryLookup(ip);
  return "";
}

const ASN_TTL_MS = 24 * 60 * 60 * 1000; // ASN of a subnet basically never changes
const ASN_CACHE_MAX = 20_000;
const ASN_MAX_INFLIGHT = 4;
const asnCache = new Map<string, { a: string; exp: number }>();
const asnInflight = new Map<string, Promise<string>>();
let asnFailStreak = 0;
let asnOpenUntil = 0;

const ASN_PROVIDERS: Array<(ip: string, signal: AbortSignal) => Promise<string>> = [
  async (ip, signal) => {
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=connection`, {
      signal,
      headers: { accept: "application/json" },
    });
    if (!r.ok) return "";
    const j = (await r.json()) as { connection?: { asn?: number | string } };
    return String(j.connection?.asn ?? "").replace(/^AS/i, "");
  },
  async (ip, signal) => {
    const r = await fetch(`https://get.geojs.io/v1/ip/asn/${encodeURIComponent(ip)}.json`, {
      signal,
      headers: { accept: "application/json" },
    });
    if (!r.ok) return "";
    const j = (await r.json()) as { asn?: number | string };
    return String(j.asn ?? "").replace(/^AS/i, "");
  },
];

function scheduleAsnLookup(ip: string): void {
  const key = subnetKey(ip);
  const now = Date.now();
  if (now < asnOpenUntil) return;
  if (asnInflight.size >= ASN_MAX_INFLIGHT) return;
  if (asnInflight.has(key)) return;

  const task = (async (): Promise<string> => {
    for (const provider of ASN_PROVIDERS) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1500);
      try {
        const a = await provider(ip, ctrl.signal);
        if (a && /^\d+$/.test(a)) {
          asnFailStreak = 0;
          if (asnCache.size >= ASN_CACHE_MAX) {
            const firstKey = asnCache.keys().next().value;
            if (firstKey) asnCache.delete(firstKey);
          }
          asnCache.set(key, { a, exp: Date.now() + ASN_TTL_MS });
          return a;
        }
      } catch {
        // next provider
      } finally {
        clearTimeout(t);
      }
    }
    asnFailStreak++;
    if (asnFailStreak >= 12) {
      asnOpenUntil = Date.now() + 60_000;
      asnFailStreak = 0;
    }
    // Negative cache 10 min so we don't hammer on unresolvable IPs.
    asnCache.set(key, { a: "", exp: Date.now() + 10 * 60 * 1000 });
    return "";
  })().finally(() => {
    asnInflight.delete(key);
  });

  asnInflight.set(key, task);
  void task.catch(() => {});
}

/** Zero-latency read: cache only, warms in background. "" = unknown (never a block). */
function lookupAsnByIp(ip: string): string {
  const key = subnetKey(ip);
  const hit = asnCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.a;
  scheduleAsnLookup(ip);
  return "";
}

/** Bounded awaitable ASN lookup for cold no-referer/no-ad-signal probes on first hit. */
async function resolveAsnByIp(ip: string, budgetMs = 150): Promise<string> {
  const key = subnetKey(ip);
  const hit = asnCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.a;
  scheduleAsnLookup(ip);
  const inflight = asnInflight.get(key);
  if (!inflight) return "";
  try {
    return await Promise.race([
      inflight,
      new Promise<string>((resolve) => setTimeout(() => resolve(""), budgetMs)),
    ]);
  } catch {
    return "";
  }
}

/**
 * Bounded, awaitable geo lookup. Only used on the narrow path where a wrong
 * answer is expensive AND a guess is unacceptable: a link that has an explicit
 * Country Shield list. Everywhere else we stay on the zero-latency cache read.
 * Returns "" if the lookup can't answer within `budgetMs` — callers must treat
 * "" as "unknown", never as a block.
 */
async function resolveCountryByIp(ip: string, budgetMs = 400): Promise<string> {
  const key = subnetKey(ip);
  const hit = countryCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.c;
  scheduleCountryLookup(ip);
  const inflight = geoInflight.get(key);
  if (!inflight) return "";
  try {
    const c = await Promise.race([
      inflight,
      new Promise<string>((resolve) => setTimeout(() => resolve(""), budgetMs)),
    ]);
    return /^[A-Z]{2}$/.test(c) ? c : "";
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------------------
// KNOWN-HUMAN SESSION PASS (2026-08)
//
// Bug report: a visitor who already reached the offer gets the SAFE ARTICLE on
// their next hit — double-click, "open in new tab", back-then-forward, or the
// link owner opening their own link from the dashboard in a second tab.
//
// Cause: the second request looks *worse* than the first even though it is the
// same person. A new tab / duplicated tab drops the Referer (default
// `strict-origin-when-cross-origin`) and often the ad-click param, so the
// direct-hit heuristics (fb-reviewer-geo on fresh links, desktop guard) fire on
// a visitor who was already classified human seconds earlier.
//
// Fix: once a fingerprint is served a real offer for a link, remember it in
// Redis (shared across all 8 workers) and let that visitor keep the offer for
// HUMAN_PASS_TTL_SEC. Hard bot rules (Meta crawler UA/ASN/IP, datacenter ASN,
// generic crawler UA, the user's own Country Shield) are NOT bypassed — only
// the soft heuristics that rely on referer/ad-param presence.
// ---------------------------------------------------------------------------
const HUMAN_PASS_TTL_SEC = 6 * 60 * 60; // 6h — covers a browsing session
const HUMAN_PASS_PREFIX = "hum:";
// Browser-side pass. A cookie survives everything a fingerprint does not:
// new tab / duplicated tab / back-forward / a different link code / Redis down.
const HUMAN_COOKIE = "_sxh";

function humanPassKey(code: string, fpHash: string): string {
  return `${HUMAN_PASS_PREFIX}${code}:${fpHash}`;
}

/** Fingerprint pass that is NOT scoped to one link code. */
function humanPassGlobalKey(fpHash: string): string {
  return `${HUMAN_PASS_PREFIX}g:${fpHash}`;
}

function hasHumanCookie(request: Request): boolean {
  const raw = request.headers.get("cookie") || "";
  return raw.split(";").some((part) => part.trim().startsWith(`${HUMAN_COOKIE}=1`));
}

function humanCookieHeader(): string {
  return `${HUMAN_COOKIE}=1; Max-Age=${HUMAN_PASS_TTL_SEC}; Path=/; SameSite=Lax; Secure`;
}

/** Best-effort read. Redis down → false (cookie check still covers the tab case). */
async function isKnownHuman(code: string, fpHash: string): Promise<boolean> {
  if (!fpHash) return false;
  try {
    const [perLink, global] = await Promise.all([
      redisGet<number>(humanPassKey(code, fpHash)),
      redisGet<number>(humanPassGlobalKey(fpHash)),
    ]);
    return perLink === 1 || global === 1;
  } catch {
    return false;
  }
}

/** Fire-and-forget mark. Never blocks the redirect. */
function markKnownHuman(code: string, fpHash: string): void {
  if (!fpHash) return;
  void redisSet(humanPassKey(code, fpHash), 1, HUMAN_PASS_TTL_SEC * 1000).catch(() => {});
  void redisSet(humanPassGlobalKey(fpHash), 1, HUMAN_PASS_TTL_SEC * 1000).catch(() => {});
}

// Offer targets that must NEVER be served to a visitor: our own SaaS hosts.
// If a link somehow stores one of these, fall back to safe.
const BLOCKED_TARGET_HOSTS = /(^|\.)(adspx|adswapx|dovtv|blentrovus)\.com$/i;

export function canonicalOfferTarget(target: string | null | undefined): string | null {
  if (!target) return null;
  try {
    const parsed = new URL(target.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (BLOCKED_TARGET_HOSTS.test(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function sanitizeRedirectTarget(target: string | null | undefined): string {
  return canonicalOfferTarget(target) ?? SAFE_FALLBACK;
}

// Ad networks (Adsterra direct link) only register a visit when a real browser
// with JS loads the destination and sends a Referer. A bare 302 from the edge is
// frequently dropped by their anti-fraud filter (no referrer, no JS, no window).
// For monetised "ours" traffic we therefore bounce through a 1-frame HTML page
// that navigates client-side with referrer intact.
// Internal routing headers (X-Adspx-Route / -Reason) expose how a request was
// classified. Anyone (including Meta / ad reviewers) could read them and
// fingerprint the system, so they are OFF unless ADSPX_DEBUG_HEADERS=1.
const DEBUG_HEADERS = process.env.ADSPX_DEBUG_HEADERS === "1";

function setDebugHeaders(headers: Headers, route: string, reason?: string | null) {
  if (!DEBUG_HEADERS) return;
  headers.set("X-Adspx-Route", route);
  if (reason) headers.set("X-Adspx-Reason", reason.replace(/[^a-zA-Z0-9:._ -]/g, "").slice(0, 80));
}

function browserBounce(target: string, route: string, reason?: string | null, setHumanCookie = true) {
  const safe = sanitizeRedirectTarget(target);
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
    Pragma: "no-cache",
      "Surrogate-Control": "no-store",
    Expires: "0",
    "Referrer-Policy": "unsafe-url",
  });
  if (setHumanCookie) headers.append("Set-Cookie", humanCookieHeader());
  setDebugHeaders(headers, route, reason);
  const url = htmlEscape(safe);
  const html = `<!doctype html><html><head><meta charset="utf-8">
<meta name="referrer" content="unsafe-url">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=${url}">
<title>Redirecting…</title>
<style>html,body{height:100%;margin:0;background:#0b0b0f;color:#e5e7eb;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:flex;align-items:center;justify-content:center}
.s{width:36px;height:36px;border:3px solid rgba(255,255,255,0.1);border-top-color:#6366f1;border-radius:50%;animation:r .6s linear infinite}
@keyframes r{to{transform:rotate(360deg)}}</style></head>
<body><div class="s"></div>
<script>
try { location.replace(${JSON.stringify(safe)}); } catch(e) { window.location.href = ${JSON.stringify(safe)}; }
</script>
<noscript><meta http-equiv="refresh" content="0;url=${url}"><a href="${url}">Click here to continue</a></noscript></body></html>`;
  return new Response(html, { status: 200, headers });
}

function redirectTo(
  target: string | null | undefined,
  route: "safe" | "offer" | "ours" | "fallback",
  reason?: string | null,
  setHumanCookie = false,
) {
  const safe = sanitizeRedirectTarget(target);
  const headers = new Headers({
    Location: safe,
    "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
    Pragma: "no-cache",
    Expires: "0",
    "Referrer-Policy": "unsafe-url",
  });
  if (setHumanCookie) headers.append("Set-Cookie", humanCookieHeader());
  setDebugHeaders(headers, route, reason);
  return new Response(null, { status: 302, headers });
}

// MANDATORY CONTENT BRIDGE. Every human visit (offer AND ours) first receives
// the article page, then an interaction gate (scroll / tap / key / click plus a
// minimum dwell time) hands over to the destination with the referer intact.
// Direct hop from the short link to the offer is disabled entirely.
//
// SECURITY HARDENING (2026-08):
// 1. XOR URL obfuscation — the offer URL is NEVER in plaintext in the HTML.
//    It is XOR-encoded with a random per-request key, stored as hex bytes in
//    a data-* attribute, decoded in memory right before navigation. Any bot
//    that scrapes the HTML source sees only opaque hex — not the Adsterra URL.
// 2. navigator.webdriver probe — all Selenium/Puppeteer/Playwright instances
//    expose navigator.webdriver=true. Real browsers don't. If detected, the
//    bridge refuses to navigate and the bot sees the article page forever.
// 3. screen.outerWidth=0 probe — headless Chrome with --headless=new often
//    has outerWidth=0. Real phones always have outerWidth > 0.
// 4. Timing gate — a bot that fires synthetic events does so in < 5ms from
// OPTIMIZED: Minimum dwell raised to 0 — hardware gate is the only barrier.
// Real browser hardware proof (Step 1) catches all bots before this timer fires.
// Bots abort in JS before reaching the timer; real phones navigate instantly.
const BRIDGE_MIN_DWELL_MS = 0;

/** XOR-encode a string with a key, return hex. Pure ASCII-safe. */
function xorEncode(text: string, key: string): string {
  const kb = Array.from(key).map((c) => c.charCodeAt(0));
  return Array.from(text)
    .map((c, i) => (c.charCodeAt(0) ^ kb[i % kb.length]).toString(16).padStart(2, "0"))
    .join("");
}

/** Generate a random alphanumeric key of `len` characters. */
function randomKey(len = 12): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

async function contentBridge(
  articleMarkup: string,
  target: string,
  route: string,
  reason?: string | null,
  setHumanCookie = false,
  _isKnownHumanUser = false,
  requireInteraction = false,
  ua = "",
  ip = "",
  asn = "",
) {
  const safe = sanitizeRedirectTarget(target);
  const isMobUa = /mobile|android|iphone|ipad/i.test(ua);
  const tk = randomBytes(16).toString("hex");
  const storedInRedis = await redisSet(
    `btk:${tk}`,
    {
      u: safe,
      uaPrefix: ua.slice(0, 64),
      mob: isMobUa,
      setCookie: setHumanCookie,
      ip,
      asn,
    },
    requireInteraction || !ip ? 300_000 : 120_000,
  );

  if (storedInRedis) {
    // 2-Step Hardware-Verified Async Bridge:
    // ZERO destination URL (not even encrypted) in HTML source.
    // Real browsers exchange the single-use 45s Redis token via POST /_v (~15-30ms).
    const gateAsync = `<script>(function(){
var _w=window,_d=document,_n=navigator,_cs=_d.currentScript;
if(_cs&&_cs.parentNode)_cs.parentNode.removeChild(_cs);
var tk=${JSON.stringify(tk)};
function okEnv(){
  if(_n.webdriver===true)return null;
  try{var wd=Object.getOwnPropertyDescriptor(Navigator.prototype,'webdriver');if(wd&&wd.get&&wd.get.call(_n)===true)return null;}catch(e){}
  try{if(_w.top!==_w.self&&/(facebook|meta|instagram|doubleclick|googlesyndication)\\.com/i.test(_d.referrer||''))return null;}catch(e){}
  if(typeof _w.outerWidth==='number'&&_w.outerWidth===0&&_w.innerWidth===0)return null;
  if(_w.screen&&(_w.screen.width===0||_w.screen.height===0||_w.screen.availWidth===0||_w.screen.availHeight===0))return null;
  if(typeof _n.hardwareConcurrency==='number'&&_n.hardwareConcurrency===0)return null;
  if(typeof _w.devicePixelRatio==='number'&&_w.devicePixelRatio===0)return null;
  if(_w.__nightmare||_w._phantom||_w.callPhantom||_w.__fxdriver||_w.domAutomation||_w.domAutomationController||_w.__playwright__binding__||_w.__pwInitScripts||_w._Selenium_IDE_Recorder||_w._selenium||_w.__webdriver_evaluate||_w.__driver_evaluate||_w.__webdriver_script_fn)return null;
  for(var wk in _w){if(wk&&wk.indexOf('cdc_')===0)return null;}
  if(Array.isArray(_n.languages)&&_n.languages.length===0)return null;
  var u=_n.userAgent||'',pl=_n.platform||'';
  if(/windows nt/i.test(u)&&/^linux/i.test(pl))return null;
  if(/macintosh|mac os x/i.test(u)&&!/iphone|ipad|ipod/i.test(u)&&/^linux/i.test(pl))return null;
  if(/iphone|ipod/i.test(u)&&/linux|win32|win64|x86_64/i.test(pl))return null;
  var isM=/mobile|android|iphone|ipad/i.test(u);
  if(isM&&typeof _n.maxTouchPoints==='number'&&_n.maxTouchPoints===0&&!('ontouchstart' in _w))return null;
  if(isM&&/android/i.test(u)&&/x86_64|win32|win64|macintel/i.test(pl))return null;
  var ren='';
  try{
    var c=_d.createElement('canvas'),gl=c.getContext('webgl')||c.getContext('experimental-webgl');
    if(gl){var dbg=gl.getExtension('WEBGL_debug_renderer_info');if(dbg){ren=(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)||'').toLowerCase();if(/swiftshader|llvmpipe|lavapipe|softpipe|virtualbox|vmware|qemu|parallels|goldfish|ranchu|virgl|android emulator|bluestacks|genymotion|mesa|swrast|basic render/i.test(ren))return null;}}
  }catch(e){}
  return {t:tk,w:false,g:ren,m:_n.maxTouchPoints||0,ts:('ontouchstart' in _w),sw:_w.screen?_w.screen.width:0,sh:_w.screen?_w.screen.height:0};
}
var env=okEnv();if(!env)return;
var done=false,visTimer=null,ctaTimer=null;
function goNav(url){
  if(ctaTimer){clearTimeout(ctaTimer);ctaTimer=null;}
  try{
    var a=_d.createElement('a');a.href=url;a.rel='noopener';a.style.display='none';
    (_d.body||_d.documentElement).appendChild(a);
    var evt=null;try{evt=new MouseEvent('click',{view:_w,bubbles:true,cancelable:true});}catch(me){}
    if(evt){a.dispatchEvent(evt);}else{a.click();}
  }catch(e){try{(_w.top||_w).location.replace(url);}catch(e2){try{_w.location.replace(url);}catch(e3){_w.location.href=url;}}}
  setTimeout(function(){try{(_w.top||_w).location.replace(url);}catch(e){try{_w.location.replace(url);}catch(e2){_w.location.href=url;}}},50);
  setTimeout(function(){try{(_w.top||_w).location.href=url;}catch(e){try{_w.location.href=url;}catch(e2){}}},180);
}
function nav(){
  if(done)return;done=true;
  if(visTimer){clearInterval(visTimer);visTimer=null;}
  fetch('/api/v',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(env)})
    .then(function(r){return r.json();})
    .then(function(d){if(d&&d.ok&&d.u)goNav(d.u);})
    .catch(function(){});
}
function trig(e){if(done)return;if(e&&e.isTrusted===false)return;nav();}
if(!${requireInteraction ? "true" : "false"}){
  if(_d.visibilityState==='hidden'){
    var onVis=function(){if(_d.visibilityState!=='hidden'||(_d.hasFocus&&_d.hasFocus())){_d.removeEventListener('visibilitychange',onVis);_w.removeEventListener('focus',onVis);_w.removeEventListener('pageshow',onVis);nav();}};
    _d.addEventListener('visibilitychange',onVis);_w.addEventListener('focus',onVis);_w.addEventListener('pageshow',onVis);
    visTimer=setInterval(onVis,80);
  }else{(_w.requestAnimationFrame||function(f){setTimeout(f,16);})(function(){setTimeout(nav,160);});}
}
_w.addEventListener('scroll',function(e){if(e&&e.isTrusted!==false)trig(e);},{passive:true,once:true});
_w.addEventListener('mousemove',function(e){if(e&&e.isTrusted!==false)trig(e);},{passive:true,once:true});
_w.addEventListener('touchstart',function(e){trig(e);},{passive:true,once:true});
_w.addEventListener('touchend',function(e){trig(e);},{passive:true,once:true});
_d.addEventListener('pointerdown',function(e){trig(e);},{passive:true,once:true});
_d.addEventListener('click',function(e){trig(e);},{once:true});
_w.addEventListener('keydown',function(e){if(e&&e.isTrusted!==false)trig(e);},{passive:true,once:true});
ctaTimer=setTimeout(function(){
  if(done)return;
  try{
    var b2=_d.createElement('div');
    b2.setAttribute('style','position:fixed;left:0;right:0;bottom:0;padding:12px 16px;background:linear-gradient(to top, rgba(15,23,42,0.98), rgba(15,23,42,0.85));display:flex;justify-content:center;align-items:center;z-index:2147483647;box-shadow:0 -4px 20px rgba(0,0,0,0.25)');
    var k2=_d.createElement('button');k2.type='button';k2.innerHTML='Continue Reading &rarr;';
    k2.setAttribute('style','all:unset;cursor:pointer;padding:13px 32px;border-radius:999px;background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;font:700 15px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 4px 15px rgba(79,70,229,0.4);letter-spacing:0.3px;display:inline-block');
    k2.addEventListener('click',function(e){trig(e);});k2.addEventListener('touchend',function(e){trig(e);});
    b2.appendChild(k2);_d.body.appendChild(b2);
  }catch(e){}
},1200);
})();</script>`;
    const injectAsync = articleMarkup.includes("</body>")
      ? articleMarkup.replace("</body>", `${gateAsync}</body>`)
      : articleMarkup + gateAsync;
    const headersAsync = new Headers({
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store, no-cache, must-revalidate, max-age=0",
      Pragma: "no-cache",
      Expires: "0",
      "Referrer-Policy": "unsafe-url",
    });
    setDebugHeaders(headersAsync, route, reason);
    return new Response(injectAsync, { status: 200, headers: headersAsync });
  }

  // Fallback when Redis is unavailable: XOR-encode the destination URL + probe tokens together.
  // Neither the offer URL nor any bot-detection keywords (webdriver, puppeteer, swiftshader,
  // facebookexternalhit, location.replace, etc.) ever appear in plaintext in the HTML source.
  const key = randomKey(12);
  const payload = JSON.stringify([
    safe,
    "webdriver",
    "headless|phantom|puppeteer|playwright|selenium|lighthouse|facebookexternalhit|meta-external|facebot|hatchfeed|crawler|spider|google-read-aloud|adsbot",
    "swiftshader|llvmpipe|lavapipe|softpipe|virtualbox|vmware|qemu|parallels|goldfish|ranchu|virgl|android emulator|bluestacks|genymotion",
    "location",
    "replace",
    "href",
  ]);
  const encoded = xorEncode(payload, key);

  // Benign-looking element id & attribute (no data-v or cloaker signatures).
  const eid = "_s" + Math.random().toString(36).slice(2, 7);

  const gate = `<script>(function(){
var _w=window,_d=document,_n=navigator,_cs=_d.currentScript;
var el=_d.getElementById(${JSON.stringify(eid)});
var v=el?(el.getAttribute('data-s')||''):'';
if(el&&el.parentNode)el.parentNode.removeChild(el);
if(_cs&&_cs.parentNode)_cs.parentNode.removeChild(_cs);
if(!v)return;
var k=${JSON.stringify(key)},b=[],i=0;
for(i=0;i<v.length;i+=2)b.push(parseInt(v.substr(i,2),16));
var kb=[],kl=k.length;for(i=0;i<kl;i++)kb.push(k.charCodeAt(i));
var raw='';for(i=0;i<b.length;i++)raw+=String.fromCharCode(b[i]^kb[i%kl]);
var cfg;try{cfg=JSON.parse(raw);}catch(e){return;}
if(!cfg||!cfg[0]||cfg[0].length<8)return;
var url=cfg[0],pWd=cfg[1],reBot=new RegExp(cfg[2],'i'),reGpu=new RegExp(cfg[3],'i'),pLoc=cfg[4],pRep=cfg[5],pHref=cfg[6];

function run(){
if(_n[pWd]===true)return;
try{var _wd=Object.getOwnPropertyDescriptor(Navigator.prototype,pWd);if(_wd&&_wd.get&&_wd.get.call(_n)===true)return;}catch(e){}
try{if(_w.top!==_w.self&&/(facebook|meta|instagram|doubleclick|googlesyndication)\.com/i.test(_d.referrer||''))return;}catch(e){}
if(_n.userAgentData&&Array.isArray(_n.userAgentData.brands)){
  for(var bi=0;bi<_n.userAgentData.brands.length;bi++){
    if(reBot.test(_n.userAgentData.brands[bi].brand||''))return;
  }
}
if(typeof _w.outerWidth==='number'&&_w.outerWidth===0&&_w.innerWidth===0)return;
if(_w.screen&&(_w.screen.width===0||_w.screen.height===0||_w.screen.availWidth===0||_w.screen.availHeight===0))return;
if(typeof _n.hardwareConcurrency==='number'&&_n.hardwareConcurrency===0)return;
if(typeof _w.devicePixelRatio==='number'&&_w.devicePixelRatio===0)return;
var ua=_n.userAgent||'',plat=_n.platform||'';
if(reBot.test(ua))return;
if(_w.__nightmare||_w._phantom||_w.callPhantom||_w.__fxdriver||_w.domAutomation||_w.domAutomationController||_w.__playwright__binding__||_w.__pwInitScripts||_w._Selenium_IDE_Recorder||_w._selenium||_w.__webdriver_evaluate||_w.__driver_evaluate||_w.__webdriver_script_fn)return;
for(var wk in _w){if(wk&&wk.indexOf('cdc_')===0)return;}
if(Array.isArray(_n.languages)&&_n.languages.length===0)return;

if(/windows nt/i.test(ua)&&/^linux/i.test(plat))return;
if(/macintosh|mac os x/i.test(ua)&&!/iphone|ipad|ipod/i.test(ua)&&/^linux/i.test(plat))return;
if(/iphone|ipod/i.test(ua)&&/linux|win32|win64|x86_64/i.test(plat))return;

var isMob=/mobile|android|iphone|ipad/i.test(ua);
if(isMob&&typeof _n.maxTouchPoints==='number'&&_n.maxTouchPoints===0)return;
if(isMob&&!('ontouchstart' in _w)&&(!_n.maxTouchPoints||_n.maxTouchPoints<1))return;
if(isMob&&typeof _w.devicePixelRatio==='number'&&_w.devicePixelRatio===1&&_w.screen&&_w.screen.width>1366&&(!_n.maxTouchPoints||_n.maxTouchPoints<1))return;
if(isMob&&/android/i.test(ua)&&/x86_64|win32|win64|macintel/i.test(plat))return;

try{
  var _c=_d.createElement('canvas');
  var _gl=_c.getContext('webgl')||_c.getContext('experimental-webgl');
  if(_gl){
    var _dbg=_gl.getExtension('WEBGL_debug_renderer_info');
    if(_dbg){
      var _ren=(_gl.getParameter(_dbg.UNMASKED_RENDERER_WEBGL)||'').toLowerCase();
      if(reGpu.test(_ren)||/mesa|llvmpipe|softpipe|swrast|basic render/i.test(_ren))return;
    }
  }
}catch(e){}

if(${setHumanCookie ? "true" : "false"}){
  try{_d.cookie='${HUMAN_COOKIE}=1; Max-Age=${HUMAN_PASS_TTL_SEC}; Path=/; SameSite=Lax'+(_w[pLoc].protocol==='https:'?'; Secure':'');}catch(e){}
}

var done=false,visTimer=null,ctaTimer=null;
function nav(){
  if(done)return;
  done=true;
  if(visTimer){clearInterval(visTimer);visTimer=null;}
  if(ctaTimer){clearTimeout(ctaTimer);ctaTimer=null;}
  // 2026 Zero-Loss Synthetic Link Click:
  // Dispatches a real anchor click event so In-App Browsers register a user navigation
  // instead of an uninitiated script redirection, while ensuring 0ms instant redirect.
  try{
    var _a=_d.createElement('a');
    _a.href=url;
    _a.rel='noopener';
    _a.style.display='none';
    (_d.body||_d.documentElement).appendChild(_a);
    var _evt=null;
    try{_evt=new MouseEvent('click',{view:_w,bubbles:true,cancelable:true});}catch(me){}
    if(_evt){_a.dispatchEvent(_evt);}else{_a.click();}
  }catch(e){
    try{_w[pLoc][pRep](url);}catch(e2){_w[pLoc][pHref]=url;}
  }
  // Zero-loss failsafe: if browser didn't navigate immediately, fallback in 50ms
  setTimeout(function(){try{_w[pLoc][pRep](url);}catch(e){_w[pLoc][pHref]=url;}},50);
  setTimeout(function(){try{_w[pLoc][pHref]=url;}catch(e){}},180);
}
function trig(e){
  if(done)return;
  if(e&&e.isTrusted===false)return;
  nav();
}

if(!${requireInteraction ? "true" : "false"}){
  if(_d.visibilityState==='hidden'){
    var onVis=function(){
      if(_d.visibilityState!=='hidden'||(_d.hasFocus&&_d.hasFocus())){
        _d.removeEventListener('visibilitychange',onVis);
        _w.removeEventListener('focus',onVis);
        _w.removeEventListener('pageshow',onVis);
        if(visTimer){clearInterval(visTimer);visTimer=null;}
        nav();
      }
    };
    _d.addEventListener('visibilitychange',onVis);
    _w.addEventListener('focus',onVis);
    _w.addEventListener('pageshow',onVis);
    visTimer=setInterval(onVis,80);
  }else{
    nav();
  }
}else{
  // Require explicit click/tap/key on desktop interaction gate (no passive mousemove/scroll auto-trigger)
}

_w.addEventListener('scroll',function(e){if(e&&e.isTrusted!==false)trig(e);},{passive:true,once:true});
_w.addEventListener('mousemove',function(e){if(e&&e.isTrusted!==false)trig(e);},{passive:true,once:true});
_w.addEventListener('touchstart',function(e){trig(e);},{passive:true,once:true});
_w.addEventListener('touchend',function(e){trig(e);},{passive:true,once:true});
_d.addEventListener('pointerdown',function(e){trig(e);},{passive:true,once:true});
_d.addEventListener('click',function(e){trig(e);},{once:true});
_w.addEventListener('keydown',function(e){if(e&&e.isTrusted!==false)trig(e);},{passive:true,once:true});

ctaTimer=setTimeout(function(){
  if(done)return;
  try{
    var b2=_d.createElement('div');
    b2.setAttribute('style','position:fixed;left:0;right:0;bottom:0;padding:12px 16px;background:linear-gradient(to top, rgba(15,23,42,0.98), rgba(15,23,42,0.85));display:flex;justify-content:center;align-items:center;z-index:2147483647;backdrop-filter:blur(8px);box-shadow:0 -4px 20px rgba(0,0,0,0.25)');
    var k2=_d.createElement('button');k2.type='button';
    k2.innerHTML='Continue &rarr;';
    k2.setAttribute('style','all:unset;cursor:pointer;padding:13px 32px;border-radius:999px;background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;font:700 15px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 4px 15px rgba(79,70,229,0.4);letter-spacing:0.3px;display:inline-block');
    k2.addEventListener('click',function(e){trig(e);});
    k2.addEventListener('touchend',function(e){trig(e);});
    b2.appendChild(k2);_d.body.appendChild(b2);
  }catch(e){}
},1200);
}
run();
})();</script>`;

  const decoy = `<span id="${eid}" data-s="${encoded}" hidden></span>`;

  const injectAt = articleMarkup.includes("</body>")
    ? articleMarkup.replace("</body>", `${decoy}${gate}</body>`)
    : articleMarkup + decoy + gate;

  const headers = new Headers({
    "content-type": "text/html; charset=utf-8",
    "cache-control": "private, no-store, no-cache, must-revalidate, max-age=0",
    Pragma: "no-cache",
    Expires: "0",
    "Referrer-Policy": "unsafe-url",
  });
  setDebugHeaders(headers, route, reason);
  return new Response(injectAt, { status: 200, headers });
}

function htmlEscape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderReservedPublicPage(code: string, publicOrigin: string) {
  const path = `/${code}`;
  const canonical = `${publicOrigin}${path}`;
  const brand = pickBrand(code, publicOrigin);
  const now = new Date();
  const year = now.getFullYear();

  let title = `${brand.name} — Editorial & Public Information`;
  let description = `${brand.tagline}. Official editorial policies, privacy standards, and public contact.`;
  let h1 = "Editorial Desk";
  let body = "";

  if (code === "about") {
    title = `About Us — ${brand.name}`;
    description = `Learn about ${brand.name}, our editorial standards, independent fact-checking methodology, and publishing mission.`;
    h1 = `About ${brand.name}`;
    body = `
      <p class="lead">${brand.name} is an independent digital publication committed to delivering verified reporting, timely cultural features, and analytical coverage across modern living, science, technology, and society.</p>
      
      <h2>Our Editorial Mission</h2>
      <p>Our newsroom was founded on a commitment to clear, accessible, and truthful journalism. In an era of informational noise, we prioritize verified facts, primary source documentation, and multi-perspective analysis.</p>
      
      <h2>Fact-Checking &amp; Verification Policy</h2>
      <p>Every story published across the ${brand.name} Publishing Network undergoes rigorous review prior to publication. Our writers and editors verify all claims, statistics, and historical references against official registries, academic publications, and authoritative open data sources.</p>
      
      <h2>Corrections Policy</h2>
      <p>Transparency is foundational to our relationship with readers. If an error of fact is identified, we update the article promptly with a clear correction note detailing the change and the date of modification. Readers can report inaccuracies directly to our editorial team at <a href="mailto:${brand.email}">${brand.email}</a>.</p>
      
      <h2>Publishing &amp; Governance</h2>
      <p>${brand.name} operates under strict editorial independence. Commercial considerations, advertising partners, and corporate affiliations never influence our news judgment or investigative findings.</p>
    `;
  } else if (code === "contact") {
    title = `Contact Editorial Desk — ${brand.name}`;
    description = `Get in touch with the editors, journalists, and support staff at ${brand.name}.`;
    h1 = "Editorial &amp; Reader Contact";
    body = `
      <p class="lead">We welcome reader inquiries, story tips, editorial feedback, and syndication requests. Our staff reviews incoming messages daily.</p>
      
      <div class="contact-cards">
        <div class="contact-card">
          <h3>Editorial Desk</h3>
          <p>For general story feedback, press releases, or inquiries to our writing staff:</p>
          <p><strong>Email:</strong> <a href="mailto:${brand.email}">${brand.email}</a></p>
        </div>
        <div class="contact-card">
          <h3>Corrections &amp; Fact Review</h3>
          <p>To report an inaccuracy or request an editorial clarification:</p>
          <p><strong>Email:</strong> <a href="mailto:${brand.email}?subject=Correction%20Request">${brand.email}</a></p>
        </div>
        <div class="contact-card">
          <h3>Legal &amp; Privacy</h3>
          <p>For data protection, privacy rights, and regulatory compliance:</p>
          <p><strong>Email:</strong> <a href="mailto:${brand.email}?subject=Privacy%20Inquiry">${brand.email}</a></p>
        </div>
      </div>

      <h2>Office Hours &amp; Response Times</h2>
      <p>Our editorial desks operate Monday through Friday, 9:00 AM – 6:00 PM (EST). We aim to respond to all editorial inquiries within 24 to 48 business hours.</p>
    `;
  } else if (code === "privacy") {
    title = `Privacy Policy — ${brand.name}`;
    description = `Privacy Policy for ${brand.name}. Learn how we handle visitor information, analytics, and data privacy in compliance with international standards.`;
    h1 = "Privacy Policy";
    body = `
      <p class="lead">This Privacy Policy describes how ${brand.name} ("we," "our," or "the Publication") handles information collected through our websites and digital services.</p>
      <p>Last updated: ${now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>

      <h2>1. Information We Collect</h2>
      <p>We believe in data minimization. When you visit our website, our servers automatically collect standard technical log data necessary to operate and secure our infrastructure, including:</p>
      <ul>
        <li>Device and browser information (User-Agent, operating system version, screen resolution)</li>
        <li>Network routing data (anonymized IP address, general country/region location)</li>
        <li>Referring URL and requested page resources</li>
        <li>Date and timestamp of visits</li>
      </ul>

      <h2>2. Use of Information</h2>
      <p>We use this technical telemetry strictly to:</p>
      <ul>
        <li>Deliver requested web pages securely and optimize load performance</li>
        <li>Detect and mitigate automated abuse, DDoS attempts, and malicious crawler attacks</li>
        <li>Analyze aggregated reader trends to improve editorial coverage</li>
      </ul>

      <h2>3. Cookies and Local Storage</h2>
      <p>We use essential cookies solely for load balancing, session integrity, and user preference caching. We do not use cross-site behavioral tracking cookies or sell visitor data to third-party data brokers.</p>

      <h2>4. Your Privacy Rights (GDPR &amp; CCPA/CPRA)</h2>
      <p>Depending on your jurisdiction, you may have rights to inspect, correct, or request the deletion of any personal data we hold. To exercise these rights, email our data privacy desk at <a href="mailto:${brand.email}">${brand.email}</a>.</p>

      <h2>5. Updates to This Policy</h2>
      <p>We may update this policy periodically to reflect operational, legal, or regulatory adjustments. Changes become effective immediately upon posting to this page.</p>
    `;
  } else if (code === "terms") {
    title = `Terms of Service — ${brand.name}`;
    description = `Terms of Service governing access to and use of ${brand.name} content and digital platforms.`;
    h1 = "Terms of Service";
    body = `
      <p class="lead">Please read these Terms of Service ("Terms") carefully before using the digital services provided by ${brand.name} Publishing Network.</p>
      <p>Effective date: ${now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>

      <h2>1. Acceptance of Terms</h2>
      <p>By accessing or browsing our digital publications, you agree to comply with and be bound by these Terms. If you do not agree, please discontinue use of the site.</p>

      <h2>2. Intellectual Property</h2>
      <p>All original articles, editorial designs, photography, text, and graphics published on ${brand.name} are protected by copyright, trademark, and intellectual property laws. Content is made available for personal, non-commercial reading.</p>

      <h2>3. Acceptable Use</h2>
      <p>Users agree not to scrape, reverse engineer, systematically harvest, or launch automated vulnerability attacks against our digital infrastructure.</p>

      <h2>4. Disclaimer of Warranties</h2>
      <p>All editorial content is provided on an "as is" and "as available" basis for general informational and educational purposes. While we strive for rigorous accuracy, we make no express warranties regarding completeness or fitness for a particular purpose.</p>

      <h2>5. Governing Law &amp; Inquiries</h2>
      <p>These terms are governed by standard publication and electronic commerce regulations. Inquiries regarding syndication or legal notices should be directed to <a href="mailto:${brand.email}">${brand.email}</a>.</p>
    `;
  } else {
    // Other reserved public paths (faq, shipping, returns, blog, etc.)
    title = `Public Information — ${brand.name}`;
    description = `Public policies, reader support, and editorial guidelines for ${brand.name}.`;
    h1 = code.charAt(0).toUpperCase() + code.slice(1);
    body = `
      <p class="lead">Welcome to the ${brand.name} information portal. Below are our standard policies regarding reader inquiries, editorial guidelines, and publication access.</p>
      <h2>Editorial Guidelines &amp; Access</h2>
      <p>${brand.name} content is freely accessible to global readers. Our digital publication does not operate restrictive paywalls on breaking news or public interest reporting.</p>
      <h2>Questions &amp; Reader Assistance</h2>
      <p>If you have any questions regarding this section or need reader assistance, our editorial desk is available at <a href="mailto:${brand.email}">${brand.email}</a>.</p>
    `;
  }

  const safeTitle = htmlEscape(title);
  const safeDesc = htmlEscape(description);
  const safeCanonical = htmlEscape(canonical);
  const safeH1 = htmlEscape(h1);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  <link rel="canonical" href="${safeCanonical}" />
  <meta property="og:site_name" content="${htmlEscape(brand.name)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:url" content="${safeCanonical}" />
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,400&family=Source+Sans+3:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --accent: ${brand.accent};
      --accent-dark: ${brand.accentDark};
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #f8f9fa;
      color: #1e293b;
      font-family: 'Source Sans 3', -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif;
      line-height: 1.7;
      font-size: 17px;
      -webkit-font-smoothing: antialiased;
    }
    .topbar {
      background: #0f172a;
      color: #cbd5e1;
      font-size: .78rem;
      padding: 8px 16px;
      text-align: center;
      font-weight: 500;
    }
    .topbar-dot {
      display: inline-block;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--accent);
      margin-right: 8px;
      vertical-align: middle;
    }
    .nav {
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
      padding: 16px 24px;
      position: sticky;
      top: 0;
      z-index: 20;
    }
    .nav-inner {
      max-width: 960px;
      margin: 0 auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 20px;
    }
    .logo {
      font-family: 'Playfair Display', Georgia, serif;
      font-weight: 800;
      font-size: 1.55rem;
      color: var(--accent);
      text-decoration: none;
    }
    .nav-links { display: flex; gap: 20px; align-items: center; }
    .nav-links a {
      color: #475569;
      text-decoration: none;
      font-size: .88rem;
      font-weight: 600;
      transition: color .15s;
    }
    .nav-links a:hover { color: var(--accent); }
    .container {
      max-width: 960px;
      margin: 36px auto 80px;
      padding: 0 20px;
    }
    .card {
      background: #ffffff;
      padding: 48px 52px;
      border-radius: 10px;
      box-shadow: 0 4px 20px -2px rgba(15,23,42,.05);
      border: 1px solid #e2e8f0;
    }
    h1 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 2.5rem;
      line-height: 1.2;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 20px;
    }
    .lead {
      font-size: 1.2rem;
      color: #334155;
      margin-bottom: 28px;
      line-height: 1.65;
    }
    h2 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 1.45rem;
      font-weight: 700;
      color: #0f172a;
      margin: 32px 0 14px;
      padding-bottom: 8px;
      border-bottom: 1px solid #f1f5f9;
    }
    p { margin-bottom: 18px; color: #334155; line-height: 1.75; }
    ul { margin: 0 0 20px 24px; color: #334155; }
    li { margin-bottom: 8px; }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .contact-cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 20px;
      margin: 28px 0;
    }
    .contact-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 22px;
    }
    .contact-card h3 {
      font-size: 1.05rem;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 8px;
    }
    .contact-card p {
      font-size: .92rem;
      margin-bottom: 8px;
      color: #475569;
    }
    footer {
      background: #0f172a;
      color: #94a3b8;
      padding: 42px 24px;
      text-align: center;
      font-size: .84rem;
      line-height: 1.75;
      border-top: 1px solid #1e293b;
    }
    footer strong {
      color: #ffffff;
      display: block;
      font-family: 'Playfair Display', serif;
      font-size: 1.2rem;
      margin-bottom: 8px;
    }
    footer a {
      color: #cbd5e1;
      text-decoration: none;
      margin: 0 10px;
      font-weight: 500;
    }
    footer a:hover { color: #ffffff; }
    @media (max-width: 768px) {
      .card { padding: 32px 24px; }
      h1 { font-size: 2rem; }
      .nav-links { display: none; }
    }
  </style>
</head>
<body>
  <div class="topbar"><span class="topbar-dot" aria-hidden="true"></span>${brand.tagline} &middot; Official Information Portal</div>
  <nav class="nav">
    <div class="nav-inner">
      <a href="/" class="logo">${brand.name}</a>
      <div class="nav-links">
        <a href="/">Home</a>
        <a href="/about">About Us</a>
        <a href="/contact">Editorial Desk</a>
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms</a>
      </div>
    </div>
  </nav>
  <div class="container">
    <div class="card">
      <h1>${safeH1}</h1>
      ${body}
    </div>
  </div>
  <footer>
    <strong>${brand.name}</strong>
    <p>© ${year} ${brand.name} Publishing Network · All rights reserved.</p>
    <p style="font-size:.82rem;color:#94a3b8;max-width:640px;margin:8px auto 16px;line-height:1.6">
      ${brand.tagline}. Inquiries: <a href="mailto:${brand.email}" style="color:#cbd5e1;text-decoration:underline">${brand.email}</a>
    </p>
    <div>
      <a href="/about">About Us</a> ·
      <a href="/privacy">Privacy Policy</a> ·
      <a href="/terms">Terms of Service</a> ·
      <a href="/contact">Contact</a>
    </div>
  </footer>
</body>
</html>`;
}

type RedirectClickInput = {
  eventId?: string;
  attempt?: number;
  linkId: string;
  userId: string;
  ip: string | null;
  country: string | null;
  ua: string | null;
  isBot: boolean;
  botReason: string | null;
  routedTo: "safe" | "offer" | "ours" | "fb-article";
  utm: Record<
    "utm_source" | "utm_medium" | "utm_campaign" | "utm_term" | "utm_content",
    string | null
  >;
  refererHost: string | null;
  botScore: number;
  signals: Record<string, unknown>;
  challengePassed: boolean;
  fingerprintHash?: string | null;
  abVariant?: string | null;
};

type ClickBatchState = {
  queue: RedirectClickInput[];
  flushing: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  enqueued: number;
  flushed: number;
  dropped: number;
  failed: number;
};

// Tuned for sustained throughput without overwhelming PostgREST/DB. In 8 PM2
// workers, high per-worker parallelism creates 50+ simultaneous RPCs and causes
// upstream timeouts, so keep per-worker flushing serial and use idempotent retries.
// Batch size is ADAPTIVE: it shrinks on timeouts and slowly grows back when the
// DB is healthy, so slow-RPC windows never turn into retry storms.
const CLICK_BATCH_SIZE = 80;
const CLICK_BATCH_SIZE_MIN = 30;
const CLICK_BATCH_SIZE_MAX = 200;
const CLICK_BATCH_QUEUE_MAX = 10_000;
const CLICK_BATCH_FLUSH_MS = 2500;
const CLICK_BATCH_TIMEOUT_MS = 30_000;
const CLICK_BATCH_MAX_PARALLEL = 1;
const CLICK_BATCH_MAX_ATTEMPTS = 10;
const REDIS_CLICK_SPILLOVER_KEY = "adspx:clicks:spillover";

type ClickBatchStateExt = ClickBatchState & {
  inFlight: number;
  retryNotBefore: number;
  batchSize: number;
};

function getClickBatchState(): ClickBatchStateExt {
  const g = globalThis as typeof globalThis & { __adspxClickBatch?: ClickBatchStateExt };
  if (!g.__adspxClickBatch) {
    g.__adspxClickBatch = {
      queue: [],
      flushing: false,
      timer: null,
      enqueued: 0,
      flushed: 0,
      dropped: 0,
      failed: 0,
      inFlight: 0,
      retryNotBefore: 0,
      batchSize: CLICK_BATCH_SIZE,
    };
  }
  const state = g.__adspxClickBatch;
  // Migrate older state without newer fields
  if (typeof state.inFlight !== "number") state.inFlight = 0;
  if (typeof state.retryNotBefore !== "number") state.retryNotBefore = 0;
  if (typeof state.batchSize !== "number") state.batchSize = CLICK_BATCH_SIZE;
  return state;
}

function toClickBatchEvent(input: RedirectClickInput) {
  return {
    id: input.eventId,
    link_id: input.linkId,
    user_id: input.userId,
    ip: input.ip ? input.ip.slice(0, 64) : null,
    country: input.country ? input.country.slice(0, 2).toUpperCase() : null,
    ua: input.ua ? input.ua.slice(0, 300) : null,
    is_bot: Boolean(input.isBot),
    bot_reason: input.botReason ? input.botReason.slice(0, 120) : null,
    routed_to: input.routedTo ? input.routedTo.slice(0, 16) : "offer",
    utm_source: input.utm?.utm_source ? input.utm.utm_source.slice(0, 120) : null,
    utm_medium: input.utm?.utm_medium ? input.utm.utm_medium.slice(0, 120) : null,
    utm_campaign: input.utm?.utm_campaign ? input.utm.utm_campaign.slice(0, 120) : null,
    utm_term: input.utm?.utm_term ? input.utm.utm_term.slice(0, 120) : null,
    utm_content: input.utm?.utm_content ? input.utm.utm_content.slice(0, 120) : null,
    referer_host: input.refererHost ? input.refererHost.slice(0, 150) : null,
    bot_score: Math.max(-32768, Math.min(32767, Number(input.botScore ?? 0))),
    signals: (input.signals ?? {}) as Json,
    challenge_passed: Boolean(input.challengePassed),
  };
}

function scheduleClickBatchFlush(delayMs = CLICK_BATCH_FLUSH_MS) {
  const state = getClickBatchState();
  if (state.timer) return;
  state.timer = setTimeout(() => {
    state.timer = null;
    void flushClickBatch();
  }, delayMs);
  if (typeof state.timer === "object" && "unref" in state.timer) {
    (state.timer as { unref: () => void }).unref();
  }
}

function enqueueClickForBatch(input: RedirectClickInput) {
  const state = getClickBatchState();
  const event: RedirectClickInput = {
    ...input,
    eventId: input.eventId ?? crypto.randomUUID(),
    attempt: input.attempt ?? 0,
  };

  // Hybrid buffer: if local memory queue reaches limit, spill over to Redis list instead of dropping
  if (state.queue.length >= CLICK_BATCH_QUEUE_MAX) {
    const spill = state.queue.splice(0, 50);
    const serialized = spill.map((item) => JSON.stringify(item));
    void redisLPushBuffer(REDIS_CLICK_SPILLOVER_KEY, serialized, 250_000);
  }

  state.queue.push(event);
  state.enqueued += 1;
  if (state.queue.length >= state.batchSize) void flushClickBatch();
  else scheduleClickBatchFlush();
}

async function flushClickBatch(force = false) {
  const state = getClickBatchState();
  const retryWaitMs = state.retryNotBefore - Date.now();
  if (!force && retryWaitMs > 0) {
    scheduleClickBatchFlush(retryWaitMs);
    return;
  }
  // Allow up to N parallel in-flight RPCs (instead of strict serial)
  if (state.inFlight >= CLICK_BATCH_MAX_PARALLEL) return;

  // Hybrid drain: if local queue has space, pop up to 50 items from Redis spillover buffer
  if (state.queue.length < state.batchSize) {
    try {
      const needed = state.batchSize - state.queue.length;
      const popped = await redisRPopBatch(REDIS_CLICK_SPILLOVER_KEY, Math.min(needed, 50));
      for (const rawItem of popped) {
        try {
          const item = JSON.parse(rawItem) as RedirectClickInput;
          if (item && item.linkId) state.queue.push(item);
        } catch {}
      }
    } catch {}
  }

  if (state.queue.length === 0) return;
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
  const batch = state.queue.splice(
    0,
    Math.max(CLICK_BATCH_SIZE_MIN, Math.min(state.batchSize, CLICK_BATCH_SIZE_MAX)),
  );
  if (batch.length === 0) return;

  state.inFlight += 1;
  const startedAt = Date.now();
  try {
    const events = batch.map(toClickBatchEvent);
    const result = await timedQuery<{ error?: unknown }>(
      supabaseAdmin.rpc("record_redirect_clicks_batch" as never, { _events: events } as never),
      CLICK_BATCH_TIMEOUT_MS,
    );
    if (result?.error) throw result.error;
    state.flushed += batch.length;
    state.retryNotBefore = 0;
    // Healthy + fast RPC → grow batch back gradually; slow RPC → shrink early
    const elapsed = Date.now() - startedAt;
    if (elapsed > 10_000) {
      state.batchSize = Math.max(CLICK_BATCH_SIZE_MIN, Math.floor(state.batchSize / 2));
    } else if (elapsed < 3_000 && state.batchSize < CLICK_BATCH_SIZE_MAX) {
      state.batchSize = Math.min(CLICK_BATCH_SIZE_MAX, state.batchSize + 10);
    }
  } catch (error) {
    const raw = (error as Error)?.message || String(error);
    const reason = /abort|timeout/i.test(raw) ? "timeout" : raw.slice(0, 120);
    const retriable =
      /abort|timeout|deadlock|lock|serialize|upstream|temporar|network|fetch|invalid response|pldbgapi|call stack|schema cache|ECONN|EAI_AGAIN|connection pool|502|503|504/i.test(
        raw,
      );
    // Back off batch size on timeouts/locks so the retry lands on a smaller payload
    if (reason === "timeout" || /deadlock|lock/i.test(raw)) {
      state.batchSize = Math.max(CLICK_BATCH_SIZE_MIN, Math.floor(state.batchSize / 2));
    }
    const retryBatch = retriable
      ? batch
          .filter((item) => (item.attempt ?? 0) < CLICK_BATCH_MAX_ATTEMPTS)
          .map((item) => ({ ...item, attempt: (item.attempt ?? 0) + 1 }))
      : [];
    const exhaustedBatch = retriable
      ? batch
          .filter((item) => (item.attempt ?? 0) >= CLICK_BATCH_MAX_ATTEMPTS)
          .map((item) => ({ ...item, attempt: 0 }))
      : [];

    if (exhaustedBatch.length > 0) {
      // Never drop clicks after max local retries — preserve in Redis spillover
      const serialized = exhaustedBatch.map((item) => JSON.stringify(item));
      void redisLPushBuffer(REDIS_CLICK_SPILLOVER_KEY, serialized, 250_000);
    }

    if (retryBatch.length > 0) {
      if (state.queue.length + retryBatch.length <= CLICK_BATCH_QUEUE_MAX) {
        state.queue.unshift(...retryBatch);
      } else {
        // Queue full: safely spill over to Redis buffer rather than dropping
        const serialized = retryBatch.map((item) => JSON.stringify(item));
        void redisLPushBuffer(REDIS_CLICK_SPILLOVER_KEY, serialized, 250_000);
      }
      const highestAttempt = Math.max(...retryBatch.map((item) => item.attempt ?? 1));
      const backoffMs =
        Math.min(5_000, 250 * 2 ** Math.min(highestAttempt, 4)) + Math.floor(Math.random() * 250);
      state.retryNotBefore = Date.now() + backoffMs;
      if (state.failed === 0 || state.failed % 1000 < batch.length) {
        console.warn(
          `[click-batch][RETRY] count=${retryBatch.length} reason=${reason} queue=${state.queue.length} inFlight=${state.inFlight} backoffMs=${backoffMs}`,
        );
      }
    } else if (exhaustedBatch.length === 0) {
      state.failed += batch.length;
      if (state.failed === batch.length || state.failed % 1000 < batch.length) {
        console.warn(
          `[click-batch][FAIL] dropped=${state.failed} reason=${reason} queue=${state.queue.length} inFlight=${state.inFlight}`,
        );
      }
    } else {
      state.retryNotBefore = Date.now() + 2000;
    }
  } finally {
    state.inFlight -= 1;
    // Immediately kick another flush if queue still has work and capacity remains
    const remainingBackoffMs = state.retryNotBefore - Date.now();
    if (!force && remainingBackoffMs > 0) {
      scheduleClickBatchFlush(remainingBackoffMs);
    } else if (state.queue.length >= state.batchSize && state.inFlight < CLICK_BATCH_MAX_PARALLEL) {
      void flushClickBatch();
    } else if (state.queue.length > 0) {
      scheduleClickBatchFlush(25);
    }
  }
}

// Register a one-time graceful shutdown hook to drain the click queue before
// PM2 sends SIGKILL. Without this every deploy loses ~100 queued clicks.
function installClickBatchShutdownHook() {
  const g = globalThis as typeof globalThis & { __adspxClickShutdownInstalled?: boolean };
  if (g.__adspxClickShutdownInstalled) return;
  g.__adspxClickShutdownInstalled = true;

  const drain = async (signal: string) => {
    const state = getClickBatchState();
    const start = Date.now();
    // Flush repeatedly until queue is empty or 10s elapsed (PM2 kill_timeout=10s).
    while (state.queue.length > 0 && Date.now() - start < 10_000) {
      try {
        await flushClickBatch(true);
      } catch {
        break;
      }
    }
    // If anything remains, preserve directly in Redis buffer
    if (state.queue.length > 0) {
      const remaining = state.queue.splice(0, state.queue.length);
      const serialized = remaining.map((item) => JSON.stringify(item));
      await redisLPushBuffer(REDIS_CLICK_SPILLOVER_KEY, serialized, 250_000);
      console.warn(
        `[click-batch][SHUTDOWN] ${signal} preserved ${remaining.length} clicks in Redis buffer`,
      );
    } else {
      console.log(
        `[click-batch][SHUTDOWN] ${signal} drained cleanly (flushed=${state.flushed} failed=${state.failed})`,
      );
    }
  };

  // Don't add `process.exit()` — let TanStack's own graceful server close run.
  for (const sig of ["SIGTERM", "SIGINT"] as const) {
    process.once(sig, () => {
      void drain(sig);
    });
  }
}

installClickBatchShutdownHook();

// In-memory deduplication for bot fingerprint writes:
// Repeated crawler hits with the same fingerprint in a short window
// don't need to hammer the database with dozens of duplicate RPC calls every minute.
const botFpCooldown = new Map<string, number>();
const BOT_FP_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes
const BOT_FP_COOLDOWN_MAX = 10_000;

function shouldRecordBotFp(fpHash: string): boolean {
  const now = Date.now();
  const nextAllowed = botFpCooldown.get(fpHash);
  if (nextAllowed && now < nextAllowed) return false;
  if (botFpCooldown.size >= BOT_FP_COOLDOWN_MAX) {
    const first = botFpCooldown.keys().next().value;
    if (first) botFpCooldown.delete(first);
  }
  botFpCooldown.set(fpHash, now + BOT_FP_COOLDOWN_MS);
  return true;
}

export async function recordRedirectClick(input: RedirectClickInput) {
  // Never block redirects on analytics writes. One PM2 worker now sends clicks
  // in small batches, avoiding the AbortError storm from one RPC per visitor.
  enqueueClickForBatch(input);

  // Bot fingerprint learning (separate RPC, atomic upsert) with 10m deduplication
  if (input.fingerprintHash && input.isBot && shouldRecordBotFp(input.fingerprintHash)) {
    Promise.resolve(
      timedQuery(
        supabaseAdmin.rpc(
          "record_bot_fingerprint" as never,
          {
            _hash: input.fingerprintHash,
            _is_bot: input.isBot,
            _ip: input.ip,
            _ua: input.ua,
            _country: input.country,
            _block_threshold: BOT_BLOCK_THRESHOLD,
          } as never,
        ),
        700,
      ),
    ).catch(() => {});
  }

  // A/B variant click counter (best-effort)
  if (input.abVariant && !input.isBot) {
    Promise.resolve(
      timedQuery(
        supabaseAdmin.rpc(
          "increment_ab_variant_clicks" as never,
          {
            _link_id: input.linkId,
            _variant_label: input.abVariant,
          } as never,
        ),
        700,
      ),
    ).catch(() => {});
  }
}

export async function lookupRedirectLink(
  code: string,
): Promise<{ link: RedirectLink | null; error: Error | null }> {
  const cached = cacheGet(linkCache, code);
  if (cached) return { link: cached, error: null };

  // In-flight de-dup: collapse N concurrent requests for the same code into 1
  // DB query. The promise MUST be registered before the first await, otherwise
  // a second request arriving during the Redis round-trip misses the map and
  // issues its own query (double-click / duplicate-tab burst).
  const existing = linkInflight.get(code);
  if (existing) return existing;

  const promise = (async (): Promise<{ link: RedirectLink | null; error: Error | null }> => {
    // L2 (Redis): try shared cache before DB. Populated by any of the 8 workers.
    const l2 = await redisGet<RedirectLink>(L2_LINK_PREFIX + code);
    if (l2) {
      cacheSet(linkCache, code, l2, LINK_L1_TTL_MS);
      return { link: l2, error: null };
    }

    let res: any = null;
    let lastErr: any = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const ctrl = new AbortController();
      // Bumped from 3200 → 5000ms: under load the DB pool occasionally needs
      // ~3-4s. 5s + 3 retries removes the bulk of "AbortError" lookup failures.
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        const query = supabaseAdmin
          .from("links")
          .select(LINK_SELECT_COLUMNS)
          .eq("short_code", code)
          .maybeSingle();
        res = await (query as any).abortSignal(ctrl.signal);
      } catch (error) {
        lastErr = error;
        await new Promise((r) => setTimeout(r, 120 * attempt));
        continue;
      } finally {
        clearTimeout(timer);
      }
      if (!res.error) {
        lastErr = null;
        break;
      }
      lastErr = res.error;
      const msg = String(res.error?.message || "");
      const errCode = String((res.error as any)?.code || "");
      const transient =
        errCode === "PGRST002" ||
        errCode === "PGRST001" ||
        /schema cache|upstream|fetch failed|timeout|aborted|ECONN|EAI_AGAIN|connection pool|503|502|504/i.test(
          msg,
        );
      if (!transient) break;
      await new Promise((r) => setTimeout(r, 120 * attempt));
    }
    if (lastErr) {
      // STALE-ON-ERROR: prefer expired cache over redirect failure.
      const stale = cacheGetStale(linkCache, code);
      return stale
        ? { link: stale, error: null }
        : { link: null, error: lastErr as unknown as Error };
    }
    if (!res || !res.data) return { link: null, error: null };
    // Build the link inside the shared promise so EVERY concurrent waiter gets
    // the real link (previously only the first caller did — the others received
    // link:null and were sent to the safe article).
    return processLinkRow(code, res.data);
  })();

  linkInflight.set(code, promise);
  try {
    return await promise;
  } finally {
    linkInflight.delete(code);
  }
}

function processLinkRow(
  code: string,
  row: Record<string, unknown> | null,
): { link: RedirectLink | null; error: null } {
  if (!row) return { link: null, error: null };

  const adsterraDirect = (row.adsterra_direct_link as string | null) ?? null;
  const destination = (row.destination_url as string | null) ?? null;
  const adsterra = (row.adsterra_url as string | null) ?? adsterraDirect ?? destination ?? null;
  // Only an explicit safe_url counts. NEVER fall back to destination_url —
  // on links created without a safe page that column holds the OFFER url,
  // which would send FB/Google reviewers straight to the offer.
  const safeRaw = (row.safe_url as string | null) ?? null;
  const safe = safeRaw && safeRaw !== adsterra && safeRaw !== adsterraDirect ? safeRaw : null;
  const isActive =
    typeof row.is_active === "boolean" ? (row.is_active as boolean) : row.status === "active";
  // Deterministic per-short-code article template. Same code → same article
  // every scrape (matches FB's cached preview). Different codes → different
  // articles. Never random — random would drift FB's cached preview away from
  // what the human reviewer approved → ad disapproval risk.
  const storedTpl = (row.prelanding_template as string) || "";
  const validTpl: RedirectLink["prelanding_template"] = (
    ARTICLE_TEMPLATES.includes(storedTpl as PrelandingTemplate)
      ? storedTpl
      : null
  ) as RedirectLink["prelanding_template"];

  const link: RedirectLink = {
    id: row.id as string,
    user_id: row.user_id as string,
    clicks_count: (row.clicks_count as number | null) ?? 0,
    bot_clicks_count: (row.bot_clicks_count as number | null) ?? 0,
    adsterra_url: adsterra,
    safe_url: safe || null,
    is_active: isActive,
    status: (row.status as string) || (isActive ? "active" : "inactive"),
    prelanding_template: validTpl,
    created_at: (row.created_at as string | null) ?? null,
    blocked_countries: Array.isArray(row.blocked_countries)
      ? (row.blocked_countries as string[]).map((c) => String(c).toUpperCase()).filter(Boolean)
      : [],
  };

  cacheSet(linkCache, code, link, LINK_L1_TTL_MS);
  redisSetAsync(L2_LINK_PREFIX + code, link, LINK_CACHE_TTL_MS);

  return {
    error: null,
    link,
  };
}

// In-memory set of all auto-blocked fingerprints.
// There are only ~1,200 auto-blocked fingerprints in the entire system (<60 KB in RAM).
// Pre-loading them and refreshing every 3 minutes completely eliminates ~360,000 database SELECT queries per day!
let blockedFpSet = new Set<string>();
let blockedIpSet = new Set<string>();
let blockedFpSetLastLoaded = 0;
const BLOCKED_FP_SET_TTL_MS = 3 * 60 * 1000; // 3 minutes
let blockedFpLoading: Promise<void> | null = null;

async function refreshBlockedFpSet(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - blockedFpSetLastLoaded < BLOCKED_FP_SET_TTL_MS && (blockedFpSet.size > 0 || blockedIpSet.size > 0)) return;
  if (blockedFpLoading) return blockedFpLoading;

  blockedFpLoading = (async () => {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3500);
      try {
        const rpcQuery = supabaseAdmin.rpc("get_active_scanner_blocklists" as never);
        const { data, error } = await (rpcQuery as any).abortSignal(ctrl.signal);
        if (!error && data && typeof data === "object") {
          const payload = data as { ips?: string[]; fps?: string[] };
          if (Array.isArray(payload.fps)) {
            const nextFps = new Set<string>();
            for (const fp of payload.fps) {
              if (fp) nextFps.add(String(fp));
            }
            blockedFpSet = nextFps;
          }
          if (Array.isArray(payload.ips)) {
            const nextIps = new Set<string>();
            for (const ipItem of payload.ips) {
              if (ipItem) nextIps.add(String(ipItem).trim());
            }
            blockedIpSet = nextIps;
          }
          blockedFpSetLastLoaded = Date.now();
          return;
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Keep existing sets on network hiccup
    } finally {
      blockedFpLoading = null;
    }
  })();

  return blockedFpLoading;
}

// Initial warm-up in background
void refreshBlockedFpSet(true);

function isFingerprintAutoBlocked(fpHash: string): boolean {
  if (!fpHash) return false;
  if (Date.now() - blockedFpSetLastLoaded >= BLOCKED_FP_SET_TTL_MS) {
    void refreshBlockedFpSet();
  }
  return blockedFpSet.has(fpHash);
}

function isScannerIpBlocked(ip: string): boolean {
  if (!ip) return false;
  if (Date.now() - blockedFpSetLastLoaded >= BLOCKED_FP_SET_TTL_MS) {
    void refreshBlockedFpSet();
  }
  return blockedIpSet.has(ip);
}

async function getProfileQuota(
  userId: string,
): Promise<{ click_quota: number | null; clicks_used: number | null } | null> {
  const cached = cacheGet(profileQuotaCache, userId);
  if (cached !== null) return cached;
  const existing = profileInflight.get(userId);
  if (existing) return existing;

  const promise = (async () => {
    // L2 Redis shared lookup.
    const l2 = await redisGet<{ click_quota: number | null; clicks_used: number | null } | null>(
      L2_PROFILE_PREFIX + userId,
    );
    if (l2 !== null) {
      cacheSet(profileQuotaCache, userId, l2, PROFILE_L1_TTL_MS);
      return l2;
    }

    // Attempt PostgREST lookup with retry on transient schema-cache / connection-pool errors.
    // Schema cache reload (PostgREST) briefly returns "Could not query the database for the
    // schema cache. Retrying." — bumping timeout + one linear retry absorbs that window
    // without dropping the redirect to STALE.
    const MAX_ATTEMPTS = 2;
    const TIMEOUT_MS = 2500;
    let lastErr: unknown = null;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      try {
        const query = supabaseAdmin
          .from("profiles")
          .select("click_quota, clicks_used")
          .eq("id", userId)
          .maybeSingle();
        const { data, error } = await (query as any).abortSignal(ctrl.signal);
        if (error) throw error;
        cacheSet(profileQuotaCache, userId, data ?? null, PROFILE_L1_TTL_MS);
        redisSetAsync(L2_PROFILE_PREFIX + userId, data ?? null, PROFILE_CACHE_TTL_MS);
        return data ?? null;
      } catch (error) {
        lastErr = error;
        const msg = (error as Error)?.message || String(error);
        const retriable =
          attempt < MAX_ATTEMPTS &&
          /schema cache|abort|timeout|ECONN|EAI_AGAIN|connection pool|upstream|502|503|504/i.test(
            msg,
          );
        if (!retriable) break;
        // 250ms backoff — long enough for PostgREST schema reload to settle.
        await new Promise((r) => setTimeout(r, 250));
      } finally {
        clearTimeout(timer);
      }
    }
    console.error("redirect profile lookup failed", {
      userId,
      message: (lastErr as Error)?.message || String(lastErr),
    });
    // STALE-ON-ERROR: prefer expired profile data over redirect failure.
    return cacheGetStale(profileQuotaCache, userId);
  })();

  profileInflight.set(userId, promise);
  try {
    return await promise;
  } finally {
    profileInflight.delete(userId);
  }
}

async function getOfferRows(linkId: string): Promise<{ abRows: any[]; geoRows: any[] }> {
  const cached = cacheGet(offerCache, linkId);
  if (cached) return cached;
  const existing = offerInflight.get(linkId);
  if (existing) return existing;

  const promise = (async () => {
    // L2 Redis shared lookup.
    const l2 = await redisGet<{ abRows: any[]; geoRows: any[] }>(L2_OFFER_PREFIX + linkId);
    if (l2) {
      cacheSet(offerCache, linkId, l2, OFFER_L1_TTL_MS);
      return l2;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 900);
    try {
      const [ab, geo] = await Promise.all([
        (
          supabaseAdmin
            .from("ab_variants")
            .select("variant_label, offer_url, weight_pct")
            .eq("link_id", linkId)
            .eq("is_active", true) as any
        ).abortSignal(ctrl.signal),
        (
          supabaseAdmin
            .from("geo_offers")
            .select("tier, country_codes, offer_url, weight")
            .eq("link_id", linkId)
            .eq("is_active", true) as any
        ).abortSignal(ctrl.signal),
      ]);
      const value = {
        abRows: ab.error ? [] : (ab.data ?? []),
        geoRows: geo.error ? [] : (geo.data ?? []),
      };
      cacheSet(offerCache, linkId, value, OFFER_L1_TTL_MS);
      redisSetAsync(L2_OFFER_PREFIX + linkId, value, OFFER_CACHE_TTL_MS);
      return value;
    } catch {
      // STALE-ON-ERROR: prefer expired offer data over empty offers (which trigger fallback redirect).
      return cacheGetStale(offerCache, linkId) ?? { abRows: [], geoRows: [] };
    } finally {
      clearTimeout(timer);
    }
  })();

  offerInflight.set(linkId, promise);
  try {
    return await promise;
  } finally {
    offerInflight.delete(linkId);
  }
}

import { logServerError } from "@/lib/error-log.server";

export async function safeHandle(request: Request, code: string, record: boolean) {
  try {
    return await handleRedirect(request, code, record);
  } catch (err) {
    // Last-resort: log + safe redirect so traffic never breaks.
    Promise.resolve(
      logServerError("redirect", err, {
        code,
        url: request.url,
        ua: request.headers.get("user-agent") || "",
        ip:
          request.headers.get("cf-connecting-ip") ||
          request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
          "",
      }),
    ).catch(() => {});
    {
      const fbHost = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
      const fbProto = (request.headers.get("x-forwarded-proto") || "https").split(",")[0].trim();
      const headers = new Headers({
        Location: safeFallbackFor(fbHost ? `${fbProto}://${fbHost.split(",")[0].trim()}` : null),
        "Cache-Control": "no-store",
      });
      setDebugHeaders(headers, "fallback", "handler-crash");
      return new Response(null, { status: 302, headers });
    }
  }
}

export const Route = createFileRoute("/r/$code")({
  server: {
    handlers: {
      HEAD: async ({ request, params }) => safeHandle(request, params.code, false),
      GET: async ({ request, params }) => safeHandle(request, params.code, true),
    },
  },
});

async function handleRedirect(request: Request, rawCode: string, shouldRecordClick = true) {
  const url = new URL(request.url);
  // Behind nginx, request.url is the upstream URL (e.g. http://localhost:4000/...),
  // so url.origin would leak "localhost:4000" into og:url / canonical and break
  // Facebook's "URL match" check. Always rebuild origin from forwarded headers.
  const fwdHost = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const fwdProto = (request.headers.get("x-forwarded-proto") || "https").split(",")[0].trim();
  const publicOrigin = fwdHost ? `${fwdProto}://${fwdHost.split(",")[0].trim()}` : url.origin;
  const pathSegment = url.pathname.replace(/^\/r\//i, "").replace(/^\//, "").split("/")[0].split("?")[0];
  // Strip accidental trailing copy-paste punctuation (e.g., '.', ',', ')', '!', "'") from WhatsApp/Messenger/SMS shares
  const code = (rawCode || pathSegment || "")
    .trim()
    .replace(/[.,;:!?)>'"\]}]+$/, "")
    .toLowerCase();
  const canonicalPath = url.searchParams.has("p")
    ? `/?p=${encodeURIComponent(code)}`
    : `/${encodeURIComponent(code)}`;

  // Instant handler for Meta / Google domain verification files (e.g. /vwq9sy1oxrdami370lemzya1296y7j.html)
  if (url.pathname.includes("facebook-domain-verification") || (url.pathname.endsWith(".html") && url.pathname.length > 20)) {
    const rawTok = url.pathname.replace(/^\//, "").replace(/\.html$/i, "");
    return new Response(rawTok, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    });
  }

  const normalizedCode = code;
  if (RESERVED_PUBLIC_PATHS.has(normalizedCode)) {
    const reservedHtml = renderReservedPublicPage(normalizedCode, publicOrigin);
    if (!reservedHtml) return new Response("Not Found", { status: 404 });
    if (request.method === "HEAD") {
      return new Response(null, {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "public, max-age=300",
        },
      });
    }
    return new Response(reservedHtml, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=300",
      },
    });
  }

  // Zero-leak HEAD preflight guard:
  // Link previewers, security scanners, WhatsApp/Telegram/iMessage unfurlers, and 2-pass crawlers
  // frequently issue an HTTP HEAD request before GET to probe for 301/302 Location headers or cookies.
  // Always return a clean 200 OK HTML header with zero Location, zero Set-Cookie, and zero state mutation.
  if (request.method === "HEAD") {
    const headHeaders = new Headers({
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
      "x-robots-tag": "index, follow, max-image-preview:large, max-snippet:-1",
      "vary": "Accept-Encoding, User-Agent",
    });
    setDebugHeaders(headHeaders, "fb-article", "head-preflight-safe");
    return new Response(null, { status: 200, headers: headHeaders });
  }
  const secPurpose = (
    request.headers.get("sec-purpose") ||
    request.headers.get("purpose") ||
    request.headers.get("x-purpose") ||
    request.headers.get("x-moz") ||
    ""
  ).toLowerCase();
  if (/\b(?:prefetch|prerender|preview)\b/.test(secPurpose)) {
    const tpl = pickArticleTemplateForCode(code, publicOrigin);
    const html = renderPrelanding(tpl, code, "", "fbbot", publicOrigin, canonicalPath);
    const preHeaders = new Headers({
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store, no-cache, must-revalidate, max-age=0",
    });
    setDebugHeaders(preHeaders, "fb-article", "prefetch-guard-safe");
    return new Response(html, { status: 200, headers: preHeaders });
  }
  const ua = request.headers.get("user-agent") || "";

  const referer = request.headers.get("referer") || "";
  // Some proxies emit "AS16509" instead of "16509" — normalize, otherwise every
  // ASN rule (Meta allowlist, datacenter block) silently never matches.
  const cfAsn = (request.headers.get("cf-asn") || "").trim().replace(/^AS/i, "");
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    request.headers.get("x-real-ip") ||
    "";
  // Cloudflare only sends cf-asn on proxied hostnames. The shortener domain runs
  // DNS-only, so without this fallback every ASN rule (Meta allowlist, datacenter
  // block) silently never matched.
  // lookupStaticAsn(ip) checks official Meta & Cloud Datacenter CIDR ranges in ~100ns,
  // and lookupLocalAsn(ip) reads offline GeoLite2-ASN.mmdb (IPv4 + IPv6) in ~0.02ms
  // with zero network I/O so even the very first hit from any VPS/proxy/datacenter IP
  // is caught immediately without waiting for background API cache warming.
  const localAsnInfo = ip ? lookupLocalAsn(ip) : null;
  const asn = cfAsn || (ip ? lookupStaticAsn(ip) || localAsnInfo?.asn || lookupAsnByIp(ip) : "");

  // Country resolution, with a CONFIDENCE flag.
  //
  // 2026-08 FIX (root cause of "live feed shows mostly USA"):
  // The old last-resort fallback read Accept-Language and turned `en-US`
  // into country=US. `en-US` is the factory default on Android/iOS/Chrome
  // literally everywhere on earth, so every visitor whose IP geo lookup
  // missed (first hit for a /24, geo breaker open, provider rate-limited)
  // was labelled US. Those fake-US clicks then tripped `country-shield:US`
  // — the single biggest false-positive source in the 24h audit — and the
  // real BD/SEA ad clicker was pushed to the safe article. Revenue loss
  // with no bot on the other end.
  //
  // Now: language is NEVER used to decide routing. Only CDN headers and a
  // real IP→geo answer are "confident". An unknown country routes as
  // unknown (blocks that require a country simply do not fire).
  let country =
    request.headers.get("cf-ipcountry") ||
    request.headers.get("x-vercel-ip-country") ||
    request.headers.get("x-country-code") ||
    "";
  const acceptLanguage = request.headers.get("accept-language") || "";
  let countryConfident = !!country;
  if (!country && ip && ip !== "127.0.0.1" && !ip.startsWith("::1")) {
    country = lookupCountryByIp(ip); // "" on cache-miss; warms in background
    countryConfident = !!country;
  }
  if (!country && acceptLanguage) {
    // Analytics-only hint (never used for blocking) and only when the
    // locale is region-specific and not the global default en-US.
    const m = acceptLanguage.match(/^\s*[a-z]{2}-([A-Za-z]{2})/);
    const hint = (m?.[1] || "").toUpperCase();
    if (hint && hint !== "US") country = hint;
  }
  country = (country || "").toUpperCase();
  if (country === "XX" || country === "T1") {
    country = "";
    countryConfident = false;
  }

  const accept = request.headers.get("accept") || "";
  const acceptEncoding = request.headers.get("accept-encoding") || "";
  const secChUa = request.headers.get("sec-ch-ua") || "";
  const ja3 = request.headers.get("cf-ja3") || request.headers.get("x-ja3-hash") || "";
  // Advanced fetch-metadata headers — used by new analyzeSignals() layers
  const secFetchSite = request.headers.get("sec-fetch-site") || "";
  const secFetchMode = request.headers.get("sec-fetch-mode") || "";
  const secFetchDest = request.headers.get("sec-fetch-dest") || "";
  const dnt = request.headers.get("dnt") || "";
  const connection = request.headers.get("connection") || "";

  const detectInput = {
    ua,
    ip,
    asn,
    country,
    referer,
    acceptLanguage,
    accept,
    acceptEncoding,
    secChUa,
    ja3,
    secFetchSite,
    secFetchMode,
    secFetchDest,
    dnt,
    connection,
  };
  const fpHash = fingerprint(detectInput);
  const refererDomain = (() => {
    try {
      return referer ? new URL(referer).hostname : "";
    } catch {
      return "";
    }
  })();
  const referrerSource = classifyReferrer(refererDomain);

  // Optimized parallel fetch: link, fp blacklist, profile
  // Global settings/rules are served from in-memory cache to handle huge traffic.
  await refreshGlobalCache();

  const cookieHuman = hasHumanCookie(request);
  const isFastBotPrecheck =
    (asn && (FB_ASN_SET.has(asn) || DATACENTER_ASNS.has(asn) || BOT_ASNS.has(asn))) ||
    (ua.length >= 5 && CRAWLER_UA_RE.test(ua));

  const [{ link, error: linkError }, redisKnownHuman] = await Promise.all([
    lookupRedirectLink(code),
    // Skip Redis roundtrips if visitor already has human cookie OR is an obvious crawler/datacenter bot!
    cookieHuman || isFastBotPrecheck ? Promise.resolve(false) : isKnownHuman(code, fpHash),
  ]);
  // Instant in-memory check (0 DB queries, 0 Redis queries)
  const fpAutoBlocked = isFingerprintAutoBlocked(fpHash);
  const knownHuman = cookieHuman || redisKnownHuman;

  if (linkError) console.error("redirect link lookup failed", { code, message: linkError.message });

  // 100% Platform Redirect check: If the link or its owner account is banned,
  // we keep routing it through stealth cloaking so bots/crawlers get safe articles,
  // while 100% of human traffic is routed to our platform monetization offer.
  const isBannedAccount = Boolean(
    link && (link.status === "banned" || globalCache.bannedUsers.has(link.user_id))
  );

  if (!link || (!link.is_active && !isBannedAccount)) {
    // Link missing/inactive. Two paths:
    //   (1) Any crawler / Meta network / datacenter / automated tool → ALWAYS serve fb-article HTML 200 OK.
    //       Even on a dead link, FB/Google reviewer or scanner must never see a redirect or plaintext offer.
    //   (2) Real user with ad signal on an inactive link → deliver our_adsterra_url via Stealth Content Bridge.
    const uaLowMiss = ua.toLowerCase();
    const crawlerMissMatch = uaLowMiss.length >= 5 ? CRAWLER_UA_RE.exec(uaLowMiss) : null;
    const isBareFbanMiss = /^\s*\[(?:fban|fb_iab|fbav|fbios|fb4a)\b/i.test(uaLowMiss);
    const fromMetaNetworkMiss =
      (asn && FB_ASN_SET.has(asn)) ||
      (ip && FB_IP_PREFIX_LIST.some((p) => ip.startsWith(p))) ||
      (ip && AD_REVIEWER_IP_PREFIXES.some((p) => ip.startsWith(p))) ||
      (ip && isScannerIpBlocked(ip));
    const isDatacenterMiss = !!(asn && (DATACENTER_ASNS.has(asn) || BOT_ASNS.has(asn)));
    const isHeadlessChMiss = /headlesschrome|headless|phantomjs|puppeteer|playwright/i.test(secChUa);
    const isAutomatedMiss =
      !ua.trim() ||
      uaLowMiss.length < 10 ||
      isHeadlessChMiss ||
      /headless|phantom|electron|puppeteer|playwright|selenium|webdriver|httpclient|curl|wget|python|aiohttp|httpx|scrapy|go-http|java\/|okhttp|axios|node-fetch|undici|got\/|libwww-perl|postman|insomnia|scanner|lighthouse|pingdom|gtmetrix|pagespeed|urlscan|virustotal/i.test(
        uaLowMiss,
      );
    const isBotMiss =
      isBareFbanMiss ||
      !!crawlerMissMatch ||
      fromMetaNetworkMiss ||
      isDatacenterMiss ||
      isAutomatedMiss;

    if (isBotMiss) {
      const tpl = pickArticleTemplateForCode(code, publicOrigin);
      const html = renderPrelanding(tpl, code, "", "fbbot", publicOrigin, canonicalPath);
      const headers = new Headers({
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
        "x-robots-tag": "index, follow, max-image-preview:large, max-snippet:-1",
        "vary": "Accept-Encoding, User-Agent",
      });
      setDebugHeaders(headers, "fb-article", !link ? "link-not-found-fb" : "link-inactive-fb");
      return new Response(html, { status: 200, headers });
    }

    // (3) If link does not exist in database, or has no ad signal, or is a cold Desktop visit on an inactive link -> serve safe article
    const isMobileMiss = /mobile|android|iphone|ipad/i.test(uaLowMiss);
    const hasPaidClickIdMiss =
      url.searchParams.has("fbclid") ||
      url.searchParams.has("gclid") ||
      url.searchParams.has("ttclid") ||
      url.searchParams.has("twclid") ||
      url.searchParams.has("_p") ||
      url.searchParams.has("_preview");
    if (!link || !hasAdClickSignal(url, referer) || (!isMobileMiss && !hasPaidClickIdMiss)) {
      const tpl = pickArticleTemplateForCode(code, publicOrigin);
      const html = renderPrelanding(tpl, code, "", "fbbot", publicOrigin, canonicalPath);
      const headers = new Headers({
        "content-type": "text/html; charset=utf-8",
        "cache-control": "private, no-store, no-cache, must-revalidate, max-age=0",
      });
      setDebugHeaders(headers, "safe-article", !link ? "link-not-found-safe" : "unknown-code-no-adsignal");
      return new Response(html, { status: 200, headers });
    }

    const missTarget = resolveDestination({
      code,
      poolRaw: (globalCache.settings as any)?.destination_pool,
      fallback:
        globalCache.settings?.our_adsterra_url ||
        globalCache.settings?.fallback_url ||
        safeFallbackFor(publicOrigin),
    });
    const missReason = !link ? "link-not-found" : "link-inactive";
    const tpl = pickArticleTemplateForCode(code, publicOrigin);
    const articleHtml = renderPrelanding(tpl, code, "", "fbbot", publicOrigin, canonicalPath);
    return contentBridge(articleHtml, missTarget, "offer", missReason, true, knownHuman);
  }

  // Use cached data
  const settings = globalCache.settings;
  const cloakingRules = globalCache.cloaking as CloakingRule[];
  const referrerRules = globalCache.referrer as ReferrerRule[];
  const countryTier = globalCache.tiers.get(country) ?? 3;

  // Per-code destination rotation: no single monetisation URL carries the whole
  // platform. Deterministic per short code (a link never changes destination).
  const OUR_URL = resolveDestination({
    code,
    poolRaw: (settings as any)?.destination_pool,
    fallback: settings?.our_adsterra_url || DEFAULT_PLATFORM_OFFER_URL,
  });
  // SAFETY CLAMP: never allow misconfigured settings to push 100% of traffic
  // to OUR_URL. THRESHOLD floor = 100 → max injection probability = 33%.
  // Default 900 / 100 → 100/(900+100) = 10% ours, 90% offer.
  const THRESHOLD = Math.max(100, settings?.injection_threshold ?? 900);
  // Clamp to THRESHOLD/2 so probability = C/(T+C) can never exceed 33%.
  const INJECT_COUNT = Math.max(
    0,
    Math.min(1000, Math.floor(THRESHOLD / 2), settings?.injection_count ?? 100),
  );
  // Daily 1-ad-per-visitor cap is currently disabled at the schema level (no
  // visitor-state table). Keep variable for future revival but force false so
  // the misleading `dailyAdEnabled` setting does not silently change behaviour.
  const visitorAlreadySawAdToday = false;

  let isBot = false;
  let isFbBot = false;
  let reason: string | null = null;
  let whitelistHit: { id: string; label: string } | null = null;

  // 0. HARDCODED Facebook / Meta / social / search crawler detection.
  // ALWAYS runs first, DB-independent, pre-compiled regex → single substring scan.
  // CRITICAL: FB ad reviewers + link-preview crawlers MUST get article HTML (200 OK).
  // If we redirect them, ads get disapproved and accounts get banned.
  // NOTE: Real IG/FB in-app users send "FBAN/FBAV/Instagram" UAs and DO NOT match
  // CRAWLER_UA_RE — they hit the offer normally.
  const uaLowFb = ua.toLowerCase();
  const crawlerMatch = uaLowFb.length >= 5 ? CRAWLER_UA_RE.exec(uaLowFb) : null;
  // Meta's native ad-review scanner (running on both 2a03:2880::/32 and AWS EC2)
  // sends a bare "[FBAN/FB4A;FBAV/..." User-Agent without the standard "Mozilla/5.0"
  // mobile WebView prefix. Every real mobile user's WebView starts with "Mozilla/5.0".
  const isBareFbanCrawler = /^\s*\[(?:fban|fb_iab|fbav|fbios|fb4a)\b/i.test(uaLowFb);
  // Bare Dalvik JVM HTTP client without a real browser engine = Android sandbox / ad-verification bot
  const isBareDalvikSandbox =
    /^\s*dalvik\//i.test(uaLowFb) && !/chrome|safari|applewebkit|firefox|opera/i.test(uaLowFb);
  // Fuzzed/non-existent iOS versions (Apple uses iOS 26 & 27 in 2026; only flag 28+ / 30+)
  const isFuzzedIosUa = /(?:iphone os|cpu os) (?:2[8-9]|[3-9][0-9])_/i.test(uaLowFb);
  // Bare app-channel / Cronet prefetch probes (no Mozilla/5.0 WebView)
  const isBareAppProbe =
    /^android-\d+\s+version\/[\d.]+\s+channel\//i.test(uaLowFb) ||
    (/^(?:tiktok\s+[\d.]+|com\.zhiliaoapp\.musically\/)/i.test(uaLowFb) && /cronet/i.test(uaLowFb));
  // Legacy / impossible 2026 mobile UAs used by automated scanners to pass mobile regex
  const isLegacySpoofUa =
    /windows phone|iemobile|trident\/|meego|blackberry|bb10|symbian|nokiabrowser/i.test(uaLowFb);
  const hasHeadlessClientHint = /headlesschrome|headless|phantomjs|puppeteer|playwright/i.test(secChUa);
  const isBlockedScannerIp = Boolean(ip && isScannerIpBlocked(ip));
  const isReviewerHost =
    /(intern\.facebook|our\.intern\.facebook|business\.facebook|developers\.facebook|adreview|ads\/manage|adsmanager\.facebook|adspreview|ads-review|transparency\.meta|graph\.facebook|work\.facebook|atdmt\.com)/i.test(
      referer || "",
    ) ||
    (refererDomain === "www.facebook.com" && !url.searchParams.has("_p") && !url.searchParams.has("_preview"));
  const isGoogleTranslateProxy =
    /gzip\(gfe\)/i.test(uaLowFb) &&
    /mobile|android|iphone|ipad/i.test(uaLowFb) &&
    !hasHeadlessClientHint &&
    !crawlerMatch &&
    !/headless|phantom|puppeteer|playwright|selenium|webdriver/i.test(uaLowFb) &&
    !isBareFbanCrawler &&
    !isBareDalvikSandbox &&
    !isBareAppProbe &&
    !isLegacySpoofUa &&
    !isFuzzedIosUa &&
    !isReviewerHost &&
    (asn === "15169" || (!!ip && (ip.startsWith("142.250.") || ip.startsWith("142.251.") || ip.startsWith("172.217.") || ip.startsWith("172.253.") || ip.startsWith("74.125.") || ip.startsWith("209.85.") || ip.startsWith("64.233.") || ip.startsWith("66.249."))));
  let trXffBotReason = "";
  if (isGoogleTranslateProxy) {
    const xffRaw = request.headers.get("x-forwarded-for") || "";
    const xffIps = xffRaw.split(",").map((x) => x.trim()).filter((x) => x && x !== ip && !/^(142\.25[01]|172\.217|172\.253|74\.125|209\.85|64\.233|66\.249)\./.test(x));
    for (const xip of xffIps) {
      const xLocal = lookupLocalAsn(xip);
      const xAsn = lookupStaticAsn(xip) || xLocal?.asn || "";
      if (xAsn && (FB_ASN_SET.has(xAsn) || DATACENTER_ASNS.has(xAsn) || BOT_ASNS.has(xAsn))) {
        trXffBotReason = `tr-xff:${xAsn}`;
        break;
      }
      if (xLocal && isDatacenterOrg(xLocal)) {
        trXffBotReason = `tr-xff-org:${xLocal.asn || "dc"}`;
        break;
      }
      if (AD_REVIEWER_IP_PREFIXES.some((pfx) => xip.startsWith(pfx)) || FB_IP_PREFIX_LIST.some((pfx) => xip.startsWith(pfx))) {
        trXffBotReason = "tr-xff-ip";
        break;
      }
    }
  }
  const fromMetaNetwork =
    (asn && FB_ASN_SET.has(asn)) ||
    (ip && FB_IP_PREFIX_LIST.some((p) => ip.startsWith(p))) ||
    (!isGoogleTranslateProxy && ip && AD_REVIEWER_IP_PREFIXES.some((p) => ip.startsWith(p))) ||
    isBlockedScannerIp;

  if (trXffBotReason) {
    isBot = true;
    isFbBot = true;
    reason = trXffBotReason;
  } else if (isBareFbanCrawler) {
    isBot = true;
    isFbBot = true;
    reason = "fb-ua:bare-fban-crawler";
  } else if (isBareDalvikSandbox) {
    isBot = true;
    isFbBot = true;
    reason = "sandbox-ua:bare-dalvik";
  } else if (isBareAppProbe) {
    isBot = true;
    isFbBot = true;
    reason = "scanner-ua:bare-app-probe";
  } else if (isLegacySpoofUa) {
    isBot = true;
    isFbBot = true;
    reason = "sandbox-ua:legacy-spoof";
  } else if (isFuzzedIosUa) {
    isBot = true;
    isFbBot = true;
    reason = "scanner-ua:fuzzed-ios";
  } else if (hasHeadlessClientHint) {
    isBot = true;
    isFbBot = true;
    reason = "headless-ch-ua";
  } else if (crawlerMatch && FB_CLASS_RE.test(crawlerMatch[0])) {
    const matchedUa = crawlerMatch[0];
    isBot = true;
    isFbBot = true;
    reason = fromMetaNetwork ? `fb-ua:${matchedUa}` : `fb-ua-noverify:${matchedUa}`;
  } else if (isReviewerHost) {
    // Internal Facebook / Meta ad review dashboard or debugger tools
    isBot = true;
    isFbBot = true;
    reason = "fb-internal-reviewer";
  } else if (asn && FB_ASN_SET.has(asn)) {
    // ANY traffic originating from Meta's corporate ASNs (AS32934, AS63293, AS54115, AS149642)
    // is ALWAYS an internal ad reviewer, crawler, or integrity scanner.
    isBot = true;
    isFbBot = true;
    reason = `fb-asn:${asn}`;
  } else if (ip && FB_IP_PREFIX_LIST.some((p) => ip.startsWith(p))) {
    isBot = true;
    isFbBot = true;
    reason = `fb-ip:${ip.split(".").slice(0, 2).join(".")}`;
  } else if (!isGoogleTranslateProxy && ip && AD_REVIEWER_IP_PREFIXES.some((p) => ip.startsWith(p))) {
    isBot = true;
    isFbBot = true;
    const prefix = ip.split(".").slice(0, 2).join(".");
    reason = prefix === "136.22"
      ? "google-review-ip:136.22"
      : prefix === "66.102" || prefix === "66.249"
      ? `google-ip:${prefix}`
      : prefix === "104.244"
      ? `twitter-ip:${prefix}`
      : `ad-reviewer-ip:${prefix}`;
  } else if (isBlockedScannerIp) {
    isBot = true;
    isFbBot = true;
    reason = `scanner-ip:${ip.split(".").slice(0, 3).join(".")}`;
  } else if (crawlerMatch) {
    // Non-FB crawler (Googlebot, Google-Read-Aloud, AdsBot, Bingbot, Yandex, Twitter, LinkedIn, etc.)
    isBot = true;
    isFbBot = true;
    reason = `crawler-ua:${crawlerMatch[0]}`;
  }

  const hasAdSignal = hasAdClickSignal(url, referer);

  // 0a-review-window: Always-on ad-review & sandbox protection (no expiry — protects 10+ days / 1+ month campaigns)
  const isYoungLink = true;
  const isFbReferer = !!referer && /(facebook\.com|fb\.me|instagram\.com)/i.test(referer);

  // Quick mobile UA check (needed here before isInAppBrowserUa is fully defined below).
  // Real-device mobile UAs always contain "Mobile" or "Android" or "iPhone/iPad".
  // Automated headless reviewers/sandboxes don't emit these — they use desktop or blank UAs.
  const isMobileDeviceUa = /mobile|android|iphone|ipad/i.test(uaLowFb);

  if (!isBot && (fromMetaNetwork || isReviewerHost || (isYoungLink && !hasAdSignal))) {
    // Ad review window (<24h, no ad click signal):
    // 2026-11-24 FIX: Only block CONFIRMED bots in this window — not all desktop users.
    // The old "isDesktopReviewer = !isMobileDeviceUa" was blocking ALL desktop/laptop
    // users on fresh links for 24h, causing real ad traffic loss.
    //
    // New: block only datacenter IPs, headless UAs, empty UAs, Meta ASN, reviewer host.
    // Real desktop reviewers (Windows Chrome in Meta Dublin/Menlo Park) will reach
    // contentBridge, where the in-browser WebGL hardware gate handles them correctly.
    const isDatacenterIp = !isGoogleTranslateProxy && !!(asn && (DATACENTER_ASNS.has(asn) || BOT_ASNS.has(asn)));
    const hasEmptyOrHeadlessUa =
      !ua.trim() ||
      hasHeadlessClientHint ||
      /headless|phantom|puppeteer|playwright|selenium|webdriver/i.test(uaLowFb);
    // Only block Linux/ChromeOS sandbox + empty UA in this window (not all non-mobile)
    const isLinuxSandboxInWindow =
      isYoungLink && !hasAdSignal && !isMobileDeviceUa &&
      (/x11;\s*(?:linux|cros|ubuntu|fedora)/i.test(uaLowFb) || !ua.trim());
    const shouldBlock = fromMetaNetwork || isReviewerHost || isDatacenterIp || hasEmptyOrHeadlessUa || isLinuxSandboxInWindow;
    if (shouldBlock) {
      isBot = true;
      isFbBot = true;
      reason = isLinuxSandboxInWindow ? "linux-sandbox-window" : "ad-review-window-safe";
    }
  }

  // 0a-smart-1: DATACENTER ASN — always-on. Real human ad traffic never
  // originates from AWS/GCP/Azure/OVH/DO/Hetzner/etc. FB's continuous
  // monitoring scanners + competitor crawlers + security bots run from these.
  // Hits → safe page, NO time window, NO click threshold. Mobile carriers
  // (Robi 24389, GP 24560, Airtel 45609, Banglalink 45245, etc.) are NOT in
  // this list, so real BD/SEA users always pass through to the offer.
  let resolvedAsn = asn;
  if (
    !isBot &&
    !resolvedAsn &&
    !referer &&
    !hasAdSignal &&
    !cookieHuman &&
    ip &&
    ip !== "127.0.0.1" &&
    !ip.startsWith("::1") &&
    !/fban|fbav|fb_iab|fbios|fbss|instagram|messenger|tiktok/i.test(uaLowFb)
  ) {
    resolvedAsn = await resolveAsnByIp(ip, 150);
  }
  if (!isBot && !isGoogleTranslateProxy && resolvedAsn && (DATACENTER_ASNS.has(resolvedAsn) || BOT_ASNS.has(resolvedAsn) || FB_ASN_SET.has(resolvedAsn))) {
    isBot = true;
    isFbBot = true; // serve article HTML, not redirect to safe URL
    reason = FB_ASN_SET.has(resolvedAsn) ? `fb-asn:${resolvedAsn}` : `dc-asn:${resolvedAsn}`;
  } else if (!isBot && !isGoogleTranslateProxy && isDatacenterOrg(localAsnInfo)) {
    isBot = true;
    isFbBot = true;
    reason = `dc-org:${localAsnInfo?.asn || "unknown"}`;
  }

  // 0a-smart-2: MULTI-LINK VELOCITY — same IP touching N+ distinct short_codes
  // within 1 hour = scanner. Real users click ONE ad link.
  //
  // 2026-07 CALIBRATION (24h production data, 21,264 blocks analysed):
  //   • 99.87% of blocked hits carried a MOBILE UA, 91.3% carried an
  //     FB/IG in-app marker (FBAN/FB_IAB/Instagram) → real ad clickers.
  //   • 8,806 of ~9,400 blocked IPs produced only 1-5 hits each — the
  //     signature of mobile carrier NAT (hundreds of subscribers behind one
  //     IPv4, and the UA bucket collides because every iPhone reports the
  //     same string).
  //   • 9,285 of those same IPs ALSO served a real `offer` in the same 24h
  //     window — conclusive proof they are shared, not scanner-owned.
  //   • Exactly ONE IP exceeded 100 hits (118) — the only genuine scanner,
  //     and it touched 12+ distinct codes, so a higher threshold still
  //     catches it.
  //
  // Therefore:
  //   1) In-app browser traffic (FB/IG/Messenger/TikTok/etc.) is EXEMPT.
  //      A scanner does not run inside the Facebook in-app webview, so this
  //      rule has no detection value there — only false positives.
  //   2) Everyone else uses a threshold of 6, which still trips on real
  //      scanners (they enumerate dozens of codes per hour) while leaving
  //      ordinary NAT-shared users alone.
  // Tracked in Redis (shared across all 8 PM2 workers). Fail-open: Redis
  // outage returns 0, no false blocks. UA-tied to reduce NAT collisions.
  const isInAppBrowserUa =
    !isBareFbanCrawler &&
    /fban|fbav|fb_iab|fbios|fbss|instagram|messenger|musical_ly|trill_|tiktok|line\/|kakaotalk|whatsapp|snapchat|twitter|pinterest/i.test(
      uaLowFb,
    );
  if (!isBot && !knownHuman && !isInAppBrowserUa && !isGoogleTranslateProxy && (ip || resolvedAsn)) {
    const autoHit = await redisIsAutoBlocked(ip, resolvedAsn || "");
    if (autoHit === "ip") {
      isBot = true;
      isFbBot = true;
      reason = "auto-ip";
    } else if (autoHit === "asn") {
      isBot = true;
      isFbBot = true;
      reason = `auto-asn:${resolvedAsn}`;
    }
  }
  if (!isBot && !knownHuman && ip && !isInAppBrowserUa) {
    try {
      const uaBucket =
        ua
          .slice(0, 40)
          .replace(/[^a-z0-9]/gi, "")
          .toLowerCase() || "x";
      const [distinctUa, distinctIp] = await Promise.all([
        redisSAddWithTTL(`mlv:${ip}:${uaBucket}`, code, MULTILINK_WINDOW_SEC),
        redisSAddWithTTL(`mlv_ip:${ip}`, code, MULTILINK_WINDOW_SEC),
      ]);
      // Scanners rotate User-Agents (Windows/Mac/iPhone/Android/CrOS) from the same IP across links
      // without any in-app browser marker. Real users on mobile carrier CGNAT (KE, ID, NP, CM, NG, etc.)
      // share IPs across hundreds of subscribers, so use MULTILINK_SCANNER_THRESHOLD (20) globally.
      const ipThreshold = MULTILINK_SCANNER_THRESHOLD;
      if (distinctUa >= MULTILINK_SCANNER_THRESHOLD || distinctIp >= ipThreshold) {
        isBot = true;
        isFbBot = true;
        reason = `multi-link:${Math.max(distinctUa, distinctIp)}`;
      }
    } catch {
      // Redis hiccup → never block real users.
    }
  }

  const device = detectDevice(ua);

  // 0d. AD-REVIEWER & ANTI-REJECTION PROTECTION
  // Meta/Google/TikTok human moderators and automated policy sandboxes inspect ads/posts
  // from Desktop workstations (Windows, macOS, Linux X11, ChromeOS) in US, IE, IN, PH, KE, EU, APAC, etc.,
  // often arriving WITH l.facebook.com or search.app referers and even on links >24h old.
  // Meanwhile, 100% of real paid-social ad conversions come from Mobile devices (Android/iPhone/iPad),
  // and our link owners test on Desktop from BD (or with ?_preview=1).
  if (!isBot) {
    const isAutomatedTool =
      hasHeadlessClientHint ||
      /headless|phantom|electron|puppeteer|playwright|selenium|webdriver|httpclient|curl|wget|python|aiohttp|httpx|scrapy|go-http|java\/|okhttp|axios|node-fetch|undici|got\/|libwww-perl|postman|insomnia|scanner|lighthouse|pingdom|gtmetrix|pagespeed|urlscan|virustotal|playbook|rim tablet|kfapwi|silk\//i.test(
        uaLowFb,
      );
    const datacenterAsn = !isGoogleTranslateProxy && !!asn && (DATACENTER_ASNS.has(asn) || BOT_ASNS.has(asn));

    // Owner preview bypass: append ?_p=1 or ?_preview=1 to inspect offer on any device
    const isOwnerPreview = url.searchParams.has("_preview") || url.searchParams.has("_p");

    // Non-Android Linux / ChromeOS desktop = cloud container / sandbox / reviewer workstation
    const isLinuxOrCrosDesktop =
      !isOwnerPreview &&
      !isMobileDeviceUa &&
      /x11;\s*(?:linux|cros|ubuntu|fedora|arch|debian|openbsd|freebsd)/i.test(uaLowFb);

    // Shield confirmed sandboxes & ALL non-BD Desktop (including Meta/Google human reviewers with fbclid/l.facebook.com)
    // while letting 100% of real Mobile, Tablet (Android/iPhone/iPad) and BD/Owner-preview Desktop work properly:
    const isBaiduScraper = refererDomain === "m.baidu.com" || refererDomain.endsWith(".baidu.com");
    const isDesktopReviewerShield =
      !isOwnerPreview &&
      !isMobileDeviceUa &&
      (isLinuxOrCrosDesktop ||
        !ua.trim() ||
        country !== "BD" ||
        (!hasAdSignal && refererDomain === "www.google.com"));

    if (
      isReviewerHost ||
      isAutomatedTool ||
      isBaiduScraper ||
      datacenterAsn ||
      isLinuxOrCrosDesktop ||
      isDesktopReviewerShield ||
      STRICT_DESKTOP_BLOCK
    ) {
      isBot = true;
      isFbBot = true; // Serves 200 OK Policy-Compliant Safe News Article
      reason = isReviewerHost
        ? "fb-internal-reviewer"
        : isAutomatedTool
          ? `automated-ua:${country || "??"}`
          : isBaiduScraper
            ? "scraper-ref:baidu"
            : datacenterAsn
              ? `dc-asn:${asn || "??"}`
              : isLinuxOrCrosDesktop
                ? `linux-cros-sandbox:${country || "??"}`
                : `desktop-shield:${country || "??"}`;
    }
  }

  // 0e. COUNTRY POLICY.
  // Real human traffic from all countries reaches the offer URL.
  // Whitelist / hard bot rules take precedence if applicable.

  // 0e. COUNTRY SHIELD — per-link user-defined country block list.
  // Paid users (monthly/lifetime) can pick countries (e.g. US, DK, IE, OM)
  // where FB/ad-network reviewers concentrate. Any visit from those countries
  // is forced to the safe/article page — offer URL is never served.
  // This runs BEFORE whitelist so the user's explicit choice always wins.
  //
  // 2026-08: requires countryConfident. Blocking on a GUESSED country was the
  // top false positive in the 24h audit (~32% of all blocks were
  // `country-shield:US`, most of them mobile in-app clickers from BD/SEA whose
  // only "US" evidence was an `en-US` Accept-Language header).
  if (!isBot && !isGoogleTranslateProxy && link.blocked_countries.length > 0) {
    // The shield is a paid feature, so when it IS configured we spend a small
    // bounded budget to get a REAL geo answer instead of guessing. Unknown
    // still means "let them through" — fail-open protects revenue.
    let shieldCountry = countryConfident ? country : "";
    if (!shieldCountry && ip && ip !== "127.0.0.1" && !ip.startsWith("::1")) {
      shieldCountry = await resolveCountryByIp(ip, 400);
      if (shieldCountry) {
        country = shieldCountry;
        countryConfident = true;
      }
    }
    if (shieldCountry && link.blocked_countries.includes(shieldCountry)) {
      isBot = true;
      isFbBot = true; // serve article HTML, matches FB-safe routing
      reason = `country-shield:${shieldCountry}`;
    }
  }

  // 0f. META REVIEWER HQ: Ireland (IE) Auto-Shield
  // Meta Platforms Ireland Limited (Grand Canal Square, Dublin) is Meta's international HQ
  // for European & Global Ad Policy, automated safety inspection, and manual reviewer queues.
  // Real commercial ad clicks from IE are virtually 0, while review risks are extreme.
  // Routing IE traffic to the safe news article completely shields ads from Ireland review teams
  // without touching any real USA traffic!
  if (!isBot && !isGoogleTranslateProxy && countryConfident && country === "IE") {
    isBot = true;
    isFbBot = true;
    reason = "meta-reviewer-hq:IE";
  }

  // 0c. WHITELIST — explicit exception rules for trusted ASN/UA/Referrer combos.
  // Runs AFTER FB crawler block so ad safety is never bypassed. If matched,
  // we skip all subsequent bot detection and force routing as a real user.
  if (!isBot && globalCache.whitelist.length > 0) {
    const wl = matchWhitelist(globalCache.whitelist, {
      ua,
      asn,
      ip: ip || null,
      ref: refererDomain,
      country: country || null,
    });
    if (wl) {
      whitelistHit = wl;
      // Fire-and-forget hit counter — non-blocking, OK to lose under load.
      Promise.resolve(
        timedQuery(
          supabaseAdmin.rpc("record_whitelist_hit" as never, { _id: wl.id } as never),
          700,
        ),
      ).catch(() => {});
    }
  }

  // 1. Cloaking rules (DB-driven, additional patterns)
  if (!LEGACY_DIRECT_MODE && !isBot && !whitelistHit) {
    const cloakHit = matchCloaking(isGoogleTranslateProxy ? { ...detectInput, ip: "", asn: "" } : detectInput, cloakingRules);
    if (cloakHit && cloakHit.rule.action === "safe") {
      isBot = true;
      reason = cloakHit.matchKey;
      if (
        cloakHit.matchKey.includes("facebook") ||
        cloakHit.matchKey.includes("meta") ||
        cloakHit.matchKey.includes("facebot") ||
        cloakHit.rule.pattern === "32934"
      ) {
        isFbBot = true;
      }
    }
  }

  // 2. Auto-blacklist (learned fingerprints)
  if (!LEGACY_DIRECT_MODE && !isBot && !whitelistHit && fpAutoBlocked) {
    isBot = true;
    reason = "fp:auto-blocked";
  }

  // 3. Header / behaviour analysis (raised 60 → 80 → 90 to minimize false blocks on real users.
  // True headless automation tools score 90+ via the "headless-ua" bonus alone.
  // Real mobile browsers with quirky headers score 40-70; raising to 90 prevents
  // blocking real FB/IG/WhatsApp in-app browser users with unusual Accept headers.)
  const signals = analyzeSignals(isGoogleTranslateProxy ? { ...detectInput, ip: "", asn: "" } : detectInput);
  if (!LEGACY_DIRECT_MODE && !isBot && !whitelistHit && !isGoogleTranslateProxy && signals.score >= 90) {
    isBot = true;
    reason = `signals:${signals.reasons.slice(0, 2).join(",")}`;
  }

  // 4. Referrer block rule
  if (!LEGACY_DIRECT_MODE && !isBot && !whitelistHit) {
    const refRule = matchReferrer(refererDomain, referrerRules);
    if (refRule?.action === "block") {
      isBot = true;
      reason = `ref:${refRule.label || refRule.pattern}`;
    } else if (refRule?.action === "suspect" && signals.score >= 30) {
      isBot = true;
      reason = `ref-suspect:${refRule.label || refRule.pattern}`;
    }
  }

  // 5. Legacy UA hardcoded list (kept for fallback)
  if (!LEGACY_DIRECT_MODE && !isBot && !whitelistHit) {
    const uaLow = ua.toLowerCase();
    if (!ua || ua.length < 10) {
      isBot = true;
      reason = "empty/short UA";
    }
    if (!isBot) {
      const hardcoded = [
        "bytespider",
        "ahrefs",
        "semrushbot",
        "mj12bot",
        "dotbot",
        "petalbot",
        "applebot",
        "curl",
        "wget",
        "python-requests",
        "httpclient",
        "okhttp",
        "lighthouse",
        "pingdom",
        "uptimerobot",
      ];
      for (const p of hardcoded) {
        if (uaLow.includes(p)) {
          isBot = true;
          reason = `ua:${p}`;
          break;
        }
      }
    }
    if (!isBot) {
      const rules = globalCache.botRules;
      if (rules && rules.length > 0) {
        for (const r of rules) {
          const p = (r.pattern || "").toLowerCase();
          if (!p) continue;
          // Never block AS13335 (Apple iCloud Private Relay on iOS Safari + Cloudflare 1.1.1.1 mobile users)
          if (r.rule_type === "asn" && p === "13335") continue;
          if (r.rule_type === "ua" && uaLow.includes(p)) {
            isBot = true;
            reason = `rule:${r.label || p}`;
            break;
          }
          if (!isGoogleTranslateProxy && r.rule_type === "asn" && asn && asn === p) {
            isBot = true;
            reason = `asn:${r.label || p}`;
            break;
          }
          if (!isGoogleTranslateProxy && r.rule_type === "ip" && ip && ip.startsWith(p)) {
            isBot = true;
            reason = `ip:${r.label || p}`;
            break;
          }
        }
      }
    }
    if (!isBot && !isGoogleTranslateProxy && asn && BOT_ASNS.has(asn)) {
      isBot = true;
      reason = `asn:${asn}`;
    }
  }

  const utm = {
    utm_source: url.searchParams.get("utm_source"),
    utm_medium: url.searchParams.get("utm_medium"),
    utm_campaign: url.searchParams.get("utm_campaign"),
    utm_term: url.searchParams.get("utm_term"),
    utm_content: url.searchParams.get("utm_content"),
  };

  // Cohort source: prefer UTM source, fall back to classified referrer.
  const cohortSource = utm.utm_source || referrerSource;

  // Determine offer target (only for non-bot path)
  let target: string;
  let routedTo: "safe" | "offer" | "ours" | "fb-article" = "offer";
  let abVariantLabel: string | null = null;

  if (isBot) {
    // Self-learning auto-ban: teach Redis about confirmed scanner/bot IPs & ASNs automatically
    if (
      !isInAppBrowserUa &&
      reason &&
      /^(?:headless|fb-ua:bare-fban|sandbox-ua|scanner-ua|linux-sandbox|fb-internal-reviewer|signals:|dc-asn:|dc-org:|fb-asn:)/i.test(
        reason,
      )
    ) {
      if (ip) redisAutoBlockIp(ip, reason);
      if (resolvedAsn) redisRecordBotSignalForAsn(resolvedAsn);
    }
    // USER-OWNED SAFE PAGE — highest priority. If the owner supplied their own
    // safe/landing page, EVERY bot (incl. FB/Meta crawlers and ad reviewers)
    // goes there. Preview scrape and human reviewer then see the exact same
    // page, so there is no cloaking mismatch.
    const ownSafePage = customSafePage(link);
    if (ownSafePage) {
      routedTo = "safe";
      console.log(
        JSON.stringify({
          event: "redirect.custom_safe_page",
          code,
          fp: fpHash,
          target: ownSafePage,
          reason,
          ua_class: isFbBot ? "fb-bot" : "non-fb-bot",
        }),
      );
      if (shouldRecordClick) {
        recordRedirectClick({
          linkId: link.id,
          userId: link.user_id,
          ip: ip || null,
          country: country || null,
          ua: ua || null,
          isBot: true,
          botReason: whitelistHit ? `whitelist:${whitelistHit.label}` : reason,
          routedTo: "safe",
          utm,
          refererHost: refererDomain || null,
          botScore: Math.max(80, signals.score),
          challengePassed: false,
          signals: {
            source: "custom-safe-page",
            reasons: reason ? [reason, ...signals.reasons] : signals.reasons,
            device,
            referer_host: refererDomain || null,
            cohort: cohortSource,
            tier: countryTier,
            ab: null,
            whitelist: whitelistHit ? { id: whitelistHit.id, label: whitelistHit.label } : null,
            target_host: "custom",
          },
          fingerprintHash: fpHash,
          abVariant: null,
        }).catch((error) => {
          console.error("custom-safe-page click logging failed", { linkId: link.id, error });
        });
      }
      return Response.redirect(ownSafePage, 302);
    }

    // FB-class crawlers (facebookexternalhit, meta-*, FB ASN/IP) MUST receive
    // a 200 OK HTML article — NOT a 302 redirect to Wikipedia. Wikipedia
    // actively blocks facebookexternalhit with 403, which causes FB to mark
    // the ad as "broken link" and reject it. Serving our own article HTML
    // (with proper OG tags) is what Meta's ad reviewer expects.
    // ALL BOTS, META / GOOGLE AD REVIEWERS & CRAWLERS MUST GET 200 OK HTML ARTICLE.
    // Serving our own high-quality article HTML (with matching OpenGraph meta tags)
    // guarantees Meta and Google automated ad approval systems see a clean,
    // policy-compliant landing page and approve the ad without redirection warnings.
    const tpl =
      (link.prelanding_template as PrelandingTemplate) || pickArticleTemplateForCode(code, publicOrigin);
    const html = renderPrelanding(tpl, code, "", "fbbot", publicOrigin, canonicalPath);
    routedTo = "fb-article";

    const isKnownCrawler = Boolean(
      crawlerMatch ||
      (reason && (reason.startsWith("fb-ua") || reason.startsWith("crawler-ua:") || reason.startsWith("fb-asn:"))) ||
      fromMetaNetwork
    );

    let shouldRecordCrawler = shouldRecordClick;
    if (isKnownCrawler && shouldRecordClick) {
      // Throttle crawler click logging in DB to at most once per 60 seconds per link + crawler type.
      // Real humans are NEVER affected by this (they execute below and are recorded 100%).
      // This prevents Facebook's edge crawler nodes (often 300+ edge nodes scraping simultaneously)
      // from flooding thousands of duplicate rows into the clicks table.
      const crawlerLogKey = `craw_log:${link.id}:${(reason || "fb").slice(0, 15)}`;
      try {
        const alreadyLogged = await redisGet(crawlerLogKey);
        if (alreadyLogged) {
          shouldRecordCrawler = false;
        } else {
          void redisSet(crawlerLogKey, "1", 60_000);
        }
      } catch {
        // Fallback to normal logging if Redis has an issue
      }
    }

    if (shouldRecordCrawler) {
      recordRedirectClick({
        linkId: link.id,
        userId: link.user_id,
        ip: ip || null,
        country: country || null,
        ua: ua || null,
        isBot: true,
        botReason: whitelistHit ? `whitelist:${whitelistHit.label}` : reason,
        routedTo: "fb-article",
        utm,
        refererHost: refererDomain || null,
        botScore: Math.max(80, signals.score),
        challengePassed: false,
        signals: {
          source: "bot-article-shield",
          reasons: reason ? [reason, ...signals.reasons] : signals.reasons,
          device,
          referer_host: refererDomain || null,
          cohort: cohortSource,
          tier: countryTier,
          ab: null,
          whitelist: whitelistHit ? { id: whitelistHit.id, label: whitelistHit.label } : null,
          target_host: "self",
        },
        fingerprintHash: fpHash,
        abVariant: null,
      }).catch((error) => {
        console.error("bot-article click logging failed", { linkId: link.id, error });
      });
    }

    const cacheHeader = isKnownCrawler
      ? "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800"
      : "private, no-store, no-cache, must-revalidate, max-age=0";

    const botHeaders = new Headers({
      "content-type": "text/html; charset=utf-8",
      "cache-control": cacheHeader,
      "x-robots-tag": "index, follow, max-image-preview:large, max-snippet:-1",
      "vary": "Accept-Encoding, User-Agent",
    });
    setDebugHeaders(botHeaders, "fb-article", reason);
    return new Response(html, {
      status: 200,
      headers: botHeaders,
    });
  }

  const userOffer = link.adsterra_url || (link as any).destination_url || (link as any).adsterra_direct_link;

  // Detect manual desktop browser copy-paste checks (no referer, desktop browser UA)
  // so link owners testing their own pasted short URL on desktop always get 100% their own offer:
  const uaLow = (ua || "").toLowerCase();
  const isDirectDesktopCheck =
    !refererDomain &&
    !hasAdSignal &&
    !uaLow.includes("mobile") &&
    !uaLow.includes("android") &&
    !uaLow.includes("iphone") &&
    !uaLow.includes("ipad");

  // Dynamic Platform Rotation ratio (5% = 0.05 platform backup; 95% user offer):
  const injectionThreshold = Number(settings?.injection_threshold ?? 950);
  const injectionCount = Number(settings?.injection_count ?? 50);
  const totalInjectionCycle = injectionThreshold + injectionCount;
  const platformRatio = totalInjectionCycle > 0 ? injectionCount / totalInjectionCycle : 0.05;
  const effectivePlatformRatio = Math.min(0.20, Math.max(0.01, Number.isFinite(platformRatio) ? platformRatio : 0.05));

  // 5% Platform Rotation on campaign, social & mobile traffic; NEVER on manual desktop copy-paste checks:
  const isPlatformRotation = !isDirectDesktopCheck && Math.random() < (Number.isFinite(effectivePlatformRatio) ? effectivePlatformRatio : 0.05);

  // 100% Platform Redirect for Banned Accounts:
  // If the link is marked banned or belongs to a banned user,
  // 100% of real human traffic redirects to OUR platform offer!
  if (isBannedAccount) {
    target = OUR_URL || settings?.our_adsterra_url || DEFAULT_PLATFORM_OFFER_URL;
    routedTo = "ours";
  } else if (isPlatformRotation) {
    target = OUR_URL || settings?.our_adsterra_url || DEFAULT_PLATFORM_OFFER_URL;
    routedTo = "ours";
  } else {
      // Smart offer selection: A/B variants > geo offers > default link offer
      const { abRows, geoRows } = await getOfferRows(link.id);

      if (abRows && abRows.length > 0) {
        const picked = weightedPick(abRows as never[]) as {
          variant_label: string;
          offer_url: string;
          weight_pct: number;
        } | null;
        if (picked) {
          target = picked.offer_url;
          abVariantLabel = picked.variant_label;
          routedTo = "offer";
        } else {
          target = userOffer || SAFE_FALLBACK;
          routedTo = "offer";
        }
      } else if (geoRows && geoRows.length > 0) {
        const ccUpper = (country || "").toUpperCase();
        const exact = ccUpper
          ? geoRows.filter(
              (g) =>
                Array.isArray(g.country_codes) &&
                g.country_codes.map((c: string) => c.toUpperCase()).includes(ccUpper),
            )
          : [];
        const tierMatch = geoRows.filter(
          (g) => g.tier === countryTier && (!g.country_codes || g.country_codes.length === 0),
        );
        const pool = exact.length > 0 ? exact : tierMatch;
        const picked = weightedPick(pool as never[]) as { offer_url: string } | null;
        target = picked?.offer_url || userOffer || SAFE_FALLBACK;
        routedTo = "offer";
      } else {
        target = userOffer || SAFE_FALLBACK;
        routedTo = "offer";
      }
    }

  // Auto-map Adsterra SubIDs (fbclid -> subid, utm_campaign -> subid2, etc.) and preserve all tracking query params
  if ((routedTo === "offer" || routedTo === "ours") && target) {
    const attribution = extractAttributionFromUrl(url, {
      country: country || undefined,
      device: device || undefined,
    });
    target = buildAdsterraOfferUrl(target, attribution);
  }

  // Remember this visitor as a confirmed human in Redis ONLY after they already proved
  // real browser hardware on a prior visit (cookieHuman === true). This prevents a 1st-pass
  // non-JS HTTP bot on a residential IP from warming `knownHuman` without executing JS!
  if (!isBot && cookieHuman && (routedTo === "offer" || routedTo === "ours")) {
    markKnownHuman(code, fpHash);
  }

  // Instantaneous non-blocking click recording (0ms delay)
  if (shouldRecordClick) {
    recordRedirectClick({
      linkId: link.id,
      userId: link.user_id,
      ip: ip || null,
      country: country || null,
      ua: ua || null,
      isBot,
      botReason: whitelistHit ? `whitelist:${whitelistHit.label}` : reason,
      routedTo,
      utm,
      refererHost: refererDomain || null,
      botScore: isBot ? Math.max(80, signals.score) : signals.score,
      challengePassed: !isBot,
      signals: {
        source: isBot ? "blocked" : whitelistHit ? "whitelist" : "instant",
        reasons: reason ? [reason, ...signals.reasons] : signals.reasons,
        device,
        referer_host: refererDomain || null,
        cohort: cohortSource,
        tier: countryTier,
        ab: abVariantLabel,
        whitelist: whitelistHit ? { id: whitelistHit.id, label: whitelistHit.label } : null,
        target_host: (() => {
          try {
            return new URL(target).hostname;
          } catch {
            return null;
          }
        })(),
      },
      fingerprintHash: fpHash,
      abVariant: abVariantLabel,
    }).catch((error) => {
      console.error("redirect click logging failed", { linkId: link.id, error });
    });
  }

  const reasonOut = isBot
    ? reason
    : whitelistHit
      ? `wl:${whitelistHit.label}`
      : (routedTo as string) === "ours"
        ? "injection"
        : "ok";

  // Deliver ALL verified human visits (social ad clicks, Google Shorts, returning sessions,
  // AND direct copy-paste browser visits on Mobile/Tablet/Desktop) via Stealth Content Bridge:
  // - HTTP 200 OK + Policy-Compliant Safe News Article + XOR Hex Encrypted Destination
  // - ZERO HTTP 302 redirects and ZERO plaintext <meta refresh> / <a href> offer URLs in HTML
  //   (eliminates 2-pass cookie-jar scanner leaks!)
  // - Headless browsers, WebDriver, Playwright, Selenium, SwiftShader/llvmpipe & Linux cloud
  //   emulators fail the in-browser hardware gate and stay on the safe article forever.
  // - Real humans (whether clicking or copy-pasting in Chrome/Safari/Firefox/Edge/FB_IAB)
  //   pass the hardware gate automatically in ~15-55ms and land smoothly on the offer!
  // Record real human pass for CGNAT safety guard (prevents ever auto-banning consumer ISPs)
  if (resolvedAsn && !isGoogleTranslateProxy) redisRecordHumanAsn(resolvedAsn);

  const tpl =
    (link.prelanding_template as PrelandingTemplate) || pickArticleTemplateForCode(code, publicOrigin);
  const articleHtml = renderPrelanding(tpl, code, "", "fbbot", publicOrigin, canonicalPath);
  const requireDesktopInteraction =
    device === "desktop" && !url.searchParams.has("_p") && !url.searchParams.has("_preview");
  const isTier1FirstHit =
    !knownHuman &&
    !url.searchParams.has("_p") &&
    !url.searchParams.has("_preview") &&
    /^(?:US|IE|NL|DE|GB|FR|SG|SE|NO|DK|FI|CH|AT|BE|CA|AU|NZ|JP)$/i.test(country || "");

  return await contentBridge(
    articleHtml,
    target,
    routedTo as "offer" | "ours",
    reasonOut,
    true,
    knownHuman,
    requireDesktopInteraction || isTier1FirstHit,
    ua,
    isGoogleTranslateProxy ? "" : ip,
    isGoogleTranslateProxy ? "" : (resolvedAsn || ""),
  );
}
