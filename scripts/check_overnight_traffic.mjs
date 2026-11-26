import { readFileSync } from 'fs';
import { createClient } from '@supabase/supabase-js';

const envText = readFileSync('/var/www/swiftpx/.env', 'utf8');
const env = {};
for (const line of envText.split('\n')) {
  const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
  if (m) {
    let v = m[2] || '';
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    env[m[1]] = v;
  }
}

const supabase = createClient(
  env.SUPABASE_URL || 'http://127.0.0.1:54321',
  env.SUPABASE_SERVICE_ROLE_KEY || ''
);

async function main() {
  console.log("===============================================================");
  console.log("       OVERNIGHT TRAFFIC & AD REVIEW AUDIT (POST-UPDATE)      ");
  console.log("===============================================================");

  const now = new Date();
  // Yesterday's update was around 15:00 UTC (21:00 BD time). That is ~10 hours ago.
  const tenHoursAgo = new Date(Date.now() - 10 * 3600 * 1000).toISOString();
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

  console.log(`Current Time (UTC): ${now.toISOString()}`);
  console.log(`Audit Window: Since ${tenHoursAgo} (Last 10 Hours post-update)\n`);

  // 1. Total click counts in last 10 hours
  const { count: totalClicks10h, error: cErr1 } = await supabase
    .from('clicks')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', tenHoursAgo);

  const { count: humanClicks10h } = await supabase
    .from('clicks')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', tenHoursAgo)
    .eq('is_bot', false);

  const { count: botClicks10h } = await supabase
    .from('clicks')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', tenHoursAgo)
    .eq('is_bot', true);

  console.log("1. OVERNIGHT TRAFFIC SUMMARY (Last 10h):");
  console.log(`   Total Clicks: ${totalClicks10h ?? 0}`);
  console.log(`   Human Clicks: ${humanClicks10h ?? 0} (${totalClicks10h ? ((humanClicks10h / totalClicks10h) * 100).toFixed(1) : 0}%)`);
  console.log(`   Bot / Reviewer Hits: ${botClicks10h ?? 0} (${totalClicks10h ? ((botClicks10h / totalClicks10h) * 100).toFixed(1) : 0}%)`);

  // 2. Full 24 Hours summary for comparison
  const { count: totalClicks24h } = await supabase
    .from('clicks')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', twentyFourHoursAgo);

  const { count: humanClicks24h } = await supabase
    .from('clicks')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', twentyFourHoursAgo)
    .eq('is_bot', false);

  console.log(`\n2. 24-HOUR TOTALS:`);
  console.log(`   Total 24h: ${totalClicks24h ?? 0}`);
  console.log(`   Human 24h: ${humanClicks24h ?? 0} (${totalClicks24h ? ((humanClicks24h / totalClicks24h) * 100).toFixed(1) : 0}%)`);

  // 3. Routing Breakdown (Last 10h sample)
  const { data: sampleClicks } = await supabase
    .from('clicks')
    .select('routed_to, is_bot, bot_reason, country, referer_host')
    .gte('created_at', tenHoursAgo)
    .limit(1000);

  const routingCounts = {};
  const botReasons = {};
  const countryCounts = {};
  const refererCounts = {};

  for (const c of sampleClicks || []) {
    routingCounts[c.routed_to || 'unknown'] = (routingCounts[c.routed_to || 'unknown'] || 0) + 1;
    if (c.is_bot && c.bot_reason) {
      botReasons[c.bot_reason] = (botReasons[c.bot_reason] || 0) + 1;
    }
    if (c.country) {
      countryCounts[c.country] = (countryCounts[c.country] || 0) + 1;
    }
    if (c.referer_host) {
      refererCounts[c.referer_host] = (refererCounts[c.referer_host] || 0) + 1;
    }
  }

  console.log("\n3. ROUTING BREAKDOWN (Sample 1000 clicks):");
  console.log(JSON.stringify(routingCounts, null, 2));

  console.log("\n4. TOP BOT / REVIEWER REASONS (Sample):");
  const sortedBotReasons = Object.entries(botReasons).sort((a,b) => b[1] - a[1]).slice(0, 15);
  console.log(JSON.stringify(Object.fromEntries(sortedBotReasons), null, 2));

  console.log("\n5. TOP COUNTRIES (Sample):");
  const sortedCountries = Object.entries(countryCounts).sort((a,b) => b[1] - a[1]).slice(0, 10);
  console.log(JSON.stringify(Object.fromEntries(sortedCountries), null, 2));

  // 6. Meta / Facebook Reviewer Specific Audit
  console.log("\n6. FACEBOOK / META / GOOGLE REVIEWER HITS (Last 10h):");
  const { data: reviewerClicks } = await supabase
    .from('clicks')
    .select('id, ua, ip, country, routed_to, bot_reason, created_at')
    .gte('created_at', tenHoursAgo)
    .or('bot_reason.ilike.%fb%,bot_reason.ilike.%meta%,bot_reason.ilike.%google%,bot_reason.ilike.%crawler%,bot_reason.ilike.%reviewer%')
    .order('created_at', { ascending: false })
    .limit(20);

  if (!reviewerClicks || reviewerClicks.length === 0) {
    console.log("   No explicit crawler/reviewer bot_reasons in recent sample.");
  } else {
    console.log(`   Found ${reviewerClicks.length} recent reviewer/crawler hits:\n`);
    for (const rc of reviewerClicks.slice(0, 10)) {
      console.log(`   [${rc.created_at}] Country: ${rc.country} | Reason: ${rc.bot_reason} | Routed: ${rc.routed_to}`);
      console.log(`     UA: ${(rc.ua || '').slice(0, 100)}`);
    }
  }

  // 7. Error logs in last 10 hours
  console.log("\n7. SYSTEM & CRAWLER ERROR LOGS (Last 10h):");
  const { data: recentErrors } = await supabase
    .from('error_logs')
    .select('source, level, message, created_at')
    .gte('created_at', tenHoursAgo)
    .order('created_at', { ascending: false })
    .limit(10);

  if (!recentErrors || recentErrors.length === 0) {
    console.log("   🎉 ZERO errors logged in the last 10 hours!");
  } else {
    for (const err of recentErrors) {
      console.log(`   [${err.created_at}] [${err.level}] [${err.source}] ${err.message.slice(0, 120)}`);
    }
  }

  console.log("\n===============================================================");
}

main();
