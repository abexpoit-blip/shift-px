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
  console.log("=== LATEST 10 SHORT LINKS (links table) ===");
  const { data: links } = await sb
    .from("links")
    .select("id, short_code, custom_domain, destination_url, created_at, is_active, clicks_count, bot_clicks_count, ours_clicks_count")
    .order("created_at", { ascending: false })
    .limit(10);
  console.table(links);

  console.log("\n=== LATEST 10 GOOGLE SHORTS (google_shorts table) ===");
  const { data: gshorts } = await sb
    .from("google_shorts")
    .select("id, short_code, google_url, share_google_url, destination_url, clicks_count, created_at")
    .order("created_at", { ascending: false })
    .limit(10);
  console.table(gshorts);
}
run();
