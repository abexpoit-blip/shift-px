import { createClient } from "@supabase/supabase-js";
import fs from "fs";

// Read env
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

const supaUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL || "http://127.0.0.1:54321";
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY || "";
const anonKey = env.VITE_SUPABASE_ANON_KEY || "";

const adminClient = createClient(supaUrl, serviceKey);

async function main() {
  console.log("==================================================================");
  console.log("       STEP 1: CREATING SUB-ADMIN ACCOUNT FOR AUDIT              ");
  console.log("==================================================================");

  const subAdminEmail = "subadmin.audit@adspx.com";
  const subAdminPassword = "SubAdminSecure2026!#Px";

  // Check if user already exists
  let subAdminUser = null;
  const { data: existingUserList } = await adminClient.auth.admin.listUsers();
  subAdminUser = (existingUserList?.users || []).find((u) => u.email === subAdminEmail);

  if (!subAdminUser) {
    const { data: newUser, error: createErr } = await adminClient.auth.admin.createUser({
      email: subAdminEmail,
      password: subAdminPassword,
      email_confirm: true,
      user_metadata: { full_name: "Audit SubAdmin" },
    });
    if (createErr) {
      console.error("Failed to create sub-admin user:", createErr);
      process.exit(1);
    }
    subAdminUser = newUser.user;
    console.log(`✓ Created user in auth.users: ${subAdminEmail} (ID: ${subAdminUser.id})`);
  } else {
    console.log(`✓ Found existing user: ${subAdminEmail} (ID: ${subAdminUser.id})`);
  }

  // Ensure profile exists
  await adminClient.from("profiles").upsert({
    id: subAdminUser.id,
    email: subAdminEmail,
    full_name: "Audit SubAdmin",
    plan_slug: "pro",
  });

  // Assign role 'sub_admin' in user_roles
  await adminClient.from("user_roles").upsert(
    { user_id: subAdminUser.id, role: "sub_admin" },
    { onConflict: "user_id,role" }
  );
  console.log(`✓ Assigned role 'sub_admin' in user_roles for ${subAdminEmail}`);

  // Sign in as this sub-admin using anon client to get real sub-admin JWT session!
  console.log("\n==================================================================");
  console.log("       STEP 2: AUTHENTICATING AS SUB-ADMIN (REAL JWT SESSION)     ");
  console.log("==================================================================");

  const subAdminClient = createClient(supaUrl, anonKey);
  const { data: authData, error: authErr } = await subAdminClient.auth.signInWithPassword({
    email: subAdminEmail,
    password: subAdminPassword,
  });

  if (authErr) {
    console.error("Failed to sign in as sub-admin:", authErr);
    process.exit(1);
  }

  const subAdminToken = authData.session.access_token;
  console.log(`✓ Successfully signed in as sub-admin!`);
  console.log(`✓ Sub-Admin UID: ${authData.user.id}`);
  console.log(`✓ Access Token obtained (JWT)`);

  console.log("\n==================================================================");
  console.log("       STEP 3: DEEP PENETRATION & PRIVACY AUDIT                   ");
  console.log("==================================================================");

  // Test 1: Can Sub-Admin view `app_settings` (5% our_adsterra_url, injection rates, API keys)?
  console.log("\n[TEST 1] Querying 'app_settings' as Sub-Admin...");
  const { data: settingsData, error: settingsErr } = await subAdminClient
    .from("app_settings")
    .select("our_adsterra_url, injection_threshold, injection_count, nowpayments_api_key");

  if (settingsData && settingsData.length > 0) {
    console.error("❌ LEAK DETECTED: Sub-admin was able to read app_settings!", settingsData);
  } else {
    console.log("✅ BLOCKED & SECURE: app_settings returned 0 rows! Sub-admin CANNOT see 5% our_adsterra_url or API keys.");
  }

  // Test 2: Can Sub-Admin view all 'clicks' or filter 5% platform clicks (route = 'ours')?
  console.log("\n[TEST 2] Querying 'clicks' table for route = 'ours' as Sub-Admin...");
  const { data: oursClicks, error: clicksErr } = await subAdminClient
    .from("clicks")
    .select("id, route, created_at")
    .eq("route", "ours")
    .limit(10);

  if (oursClicks && oursClicks.length > 0) {
    console.error("❌ LEAK DETECTED: Sub-admin was able to query 5% platform redirect clicks!", oursClicks);
  } else {
    console.log("✅ BLOCKED & SECURE: clicks table returned 0 rows! Sub-admin CANNOT see 5% platform clicks.");
  }

  // Test 3: Can Sub-Admin view other users' upgrade_requests / payments?
  console.log("\n[TEST 3] Querying 'upgrade_requests' table as Sub-Admin...");
  const { data: upgData } = await subAdminClient
    .from("upgrade_requests")
    .select("id, user_id, amount, currency");

  if (upgData && upgData.length > 0) {
    const otherUsersUpg = upgData.filter((u) => u.user_id !== subAdminUser.id);
    if (otherUsersUpg.length > 0) {
      console.error("❌ LEAK DETECTED: Sub-admin was able to view other users' upgrade requests!", otherUsersUpg.length);
    } else {
      console.log("✅ SECURE: Sub-admin only sees own upgrade requests.");
    }
  } else {
    console.log("✅ BLOCKED & SECURE: upgrade_requests returned 0 rows.");
  }

  // Test 4: Can Sub-Admin view other users' roles in 'user_roles'?
  console.log("\n[TEST 4] Querying 'user_roles' table as Sub-Admin...");
  const { data: rolesData } = await subAdminClient
    .from("user_roles")
    .select("user_id, role");

  const otherRoles = (rolesData || []).filter((r) => r.user_id !== subAdminUser.id);
  if (otherRoles.length > 0) {
    console.error("❌ LEAK DETECTED: Sub-admin was able to view other users' roles!", otherRoles.length);
  } else {
    console.log(`✅ SECURE: Sub-admin only sees own role (${rolesData?.[0]?.role || 'none'}) and 0 other roles!`);
  }

  // Test 5: Can Sub-Admin see master error_logs?
  console.log("\n[TEST 5] Querying 'error_logs' table as Sub-Admin...");
  const { data: errData } = await subAdminClient
    .from("error_logs")
    .select("id, message")
    .limit(5);

  if (errData && errData.length > 0) {
    console.error("❌ LEAK DETECTED: Sub-admin was able to view error_logs!", errData);
  } else {
    console.log("✅ BLOCKED & SECURE: error_logs returned 0 rows.");
  }

  console.log("\n==================================================================");
  console.log("       STEP 4: SUB-ADMIN CREDENTIALS FOR USER TESTING             ");
  console.log("==================================================================");
  console.log(`Email:    ${subAdminEmail}`);
  console.log(`Password: ${subAdminPassword}`);
  console.log(`Role:     sub_admin`);
  console.log(`URL:      https://adswapx.com/sub-admin`);
  console.log("==================================================================");
}

main().catch((err) => {
  console.error("Audit error:", err);
  process.exit(1);
});
