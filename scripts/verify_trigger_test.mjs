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

async function testUser(email) {
  const { data: user } = await sb.from("profiles").select("id, email, plan_slug, link_limit, links_used").eq("email", email).single();
  console.log(`\nTesting for: ${email}`);
  console.log(`- Plan: ${user.plan_slug}, link_limit: ${user.link_limit}, links_used: ${user.links_used}`);

  // Try inserting a test link (we'll delete it right after)
  const code = "test" + Math.floor(Math.random() * 89999 + 10000);
  const { data: link, error } = await sb.from("links").insert({
    user_id: user.id,
    short_code: code,
    destination_url: "https://example.com/test",
    adsterra_url: "https://example.com/test",
    title: "Test Link Limit Verification",
  }).select("id, short_code").single();

  if (error) {
    console.error("❌ FAILED to insert link:", error.message);
  } else {
    console.log("✅ SUCCESS! Link inserted with ID:", link.id, "short_code:", link.short_code);
    // Cleanup test link
    await sb.from("links").delete().eq("id", link.id);
    console.log("🧹 Cleaned up test link.");
  }
}

async function run() {
  await testUser("adelyassermansour8080@gmail.com"); // Has 10 links, limit 10
  await testUser("asrafulsalman6677@gmail.com");     // Has 66 links, limit 10
}
run();
