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
const db = createClient(url, key);

async function checkUser(email) {
  const { data: profile } = await db.from("profiles").select("*").eq("email", email).single();
  if (!profile) {
    console.log("User not found:", email);
    return;
  }
  const userId = profile.id;
  const plan = String(profile?.plan_slug ?? "free").toLowerCase();
  const isPremium =
    plan.includes("premium") ||
    plan === "lifetime" ||
    plan === "unlimited" ||
    plan === "monthly" ||
    plan === "yearly";

  const { count: actualCount } = await db
    .from("links")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  const actualUsed = actualCount !== null && actualCount !== undefined ? actualCount : (profile?.links_used ?? 0);

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const { count: todayCount } = await db
    .from("links")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", todayStart.toISOString());

  const dailyUsed = todayCount ?? 0;
  const rawLimit = Number(profile?.link_limit);
  const hasCustomLimit = !isNaN(rawLimit) && rawLimit > 0 && rawLimit !== 1000000;

  let dailyLimit = 10;
  if (hasCustomLimit) {
    dailyLimit = rawLimit;
  } else if (plan === "premium_12m") {
    dailyLimit = 100;
  } else if (plan === "premium_6m") {
    dailyLimit = 50;
  } else if (plan === "premium_1m") {
    dailyLimit = 10;
  }

  console.log(`User: ${email} (${plan})`);
  console.log(`- rawLimit in profile: ${profile.link_limit}`);
  console.log(`- links_used in profile: ${profile.links_used}`);
  console.log(`- actual total links: ${actualUsed}`);
  console.log(`- todayStart UTC: ${todayStart.toISOString()}`);
  console.log(`- todayCount (dailyUsed): ${dailyUsed}`);
  console.log(`- dailyLimit: ${dailyLimit}`);
  console.log(`- isPremium: ${isPremium}`);
  console.log(`- is dailyLimit reached? ${dailyUsed >= dailyLimit}`);

  // Also check client side checks!
}

async function run() {
  await checkUser("asrafulsalman6677@gmail.com");
  await checkUser("adelyassermansour8080@gmail.com");
  await checkUser("emonhossen3444@gmail.com");
  await checkUser("marufvai000000@gmail.com");
  await checkUser("raddiraddi398@gmail.com");
}
run();
