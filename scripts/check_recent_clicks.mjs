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
  const { data: clicks, error } = await sb
    .from("clicks")
    .select("created_at, link_id, ip, country, ua, is_bot, bot_reason, routed_to, referer_host")
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) {
    console.error("Error:", error);
    return;
  }

  console.log(`=== LATEST ${clicks?.length} CLICKS ===`);
  clicks?.forEach((c) => {
    console.log(
      `${c.created_at} | country=${c.country} | route=${c.routed_to} | bot=${c.is_bot} (${c.bot_reason || "human"}) | ref=${c.referer_host} | ua=${(c.ua || "").slice(0, 50)}`
    );
  });
}
run();
