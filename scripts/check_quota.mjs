import { createClient } from "@supabase/supabase-js";
import fs from "fs";

const envContent = fs.readFileSync(".env", "utf-8");
const env = {};
envContent.split("\n").forEach((line) => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, "");
});

const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;

const sb = createClient(url, key);

async function run() {
  const { data: premiumUsers, error } = await sb
    .from("profiles")
    .select("id, email, plan_slug, link_limit, links_used, is_banned, created_at")
    .neq("plan_slug", "free");

  console.log("=== NON-FREE USERS ===");
  console.table(premiumUsers);

  const { data: customLimitUsers } = await sb
    .from("profiles")
    .select("id, email, plan_slug, link_limit, links_used, is_banned, created_at")
    .neq("link_limit", 1)
    .limit(30);

  console.log("=== USERS WITH LINK_LIMIT != 1 ===");
  console.table(customLimitUsers);
}
run();
