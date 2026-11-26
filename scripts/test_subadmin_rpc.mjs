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
const anonKey = env.VITE_SUPABASE_ANON_KEY || "";

async function testAdminRpcRejection() {
  const subAdminClient = createClient(supaUrl, anonKey);
  const { data: authData } = await subAdminClient.auth.signInWithPassword({
    email: "subadmin.audit@adspx.com",
    password: "SubAdminSecure2026!#Px",
  });

  const token = authData.session.access_token;
  console.log("Testing Super-Admin Server Functions via HTTP POST as Sub-Admin...");

  // Test adminStats
  try {
    const res = await fetch("http://127.0.0.1:4000/_serverFn/adminStats", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "authorization": `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
    console.log(`adminStats HTTP Status: ${res.status}`);
    const text = await res.text();
    if (res.status === 200) {
      console.error("❌ LEAK: Sub-admin was able to call adminStats!", text.slice(0, 100));
    } else {
      console.log(`✅ BLOCKED: adminStats rejected sub-admin with status ${res.status} (${text.slice(0, 50)})`);
    }
  } catch (err) {
    console.log("adminStats call blocked/failed:", err.message);
  }

  // Test sub-admin dashboard function
  try {
    const res = await fetch("http://127.0.0.1:4000/_serverFn/subAdminGetDashboard", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "authorization": `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
    console.log(`subAdminGetDashboard HTTP Status: ${res.status}`);
    const text = await res.text();
    console.log(`subAdminGetDashboard response:`, text);
  } catch (err) {
    console.log("subAdminGetDashboard call:", err.message);
  }
}

testAdminRpcRejection();
