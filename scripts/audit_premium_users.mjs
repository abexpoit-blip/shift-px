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

const supaUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL || "";
const supaKey = env.SUPABASE_SERVICE_KEY || env.SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || "";

const sb = createClient(supaUrl, supaKey);

async function check() {
  console.log("==================================================");
  console.log("       RECENT PREMIUM USERS & PAYMENTS AUDIT      ");
  console.log("==================================================");

  // 1. All users with active premium / non-free plans
  const { data: premiumProfiles, error: pErr } = await sb
    .from("profiles")
    .select("id, email, plan_slug, plan_expires_at, created_at")
    .neq("plan_slug", "free")
    .order("created_at", { ascending: false });

  if (pErr) {
    console.error("Error fetching profiles:", pErr);
    return;
  }

  console.log(`\nFound ${premiumProfiles?.length || 0} users with plan_slug != 'free':\n`);

  for (const p of premiumProfiles || []) {
    // Check orders for this user
    const { data: orders } = await sb
      .from("payment_orders")
      .select("id, status, package, amount, pay_currency, payment_id, actually_paid, created_at, updated_at, admin_note")
      .eq("user_id", p.id)
      .order("created_at", { ascending: false });

    // Check if promo code used
    const { data: promoRedemptions } = await sb
      .from("promo_code_redemptions")
      .select("id, code, created_at")
      .eq("user_id", p.id);

    console.log(`User: ${p.email || p.id}`);
    console.log(`  Plan: ${p.plan_slug} | Expires: ${p.plan_expires_at || "Never/Lifetime"}`);
    console.log(`  Joined: ${p.created_at}`);

    if (promoRedemptions && promoRedemptions.length > 0) {
      console.log(`  🎁 Promo code used: ${JSON.stringify(promoRedemptions)}`);
    }

    if (!orders || orders.length === 0) {
      console.log(`  ⚠️ Payment Orders: NO ORDERS FOUND (Admin Manual Upgrade or Free Promo)`);
    } else {
      console.log(`  Payment Orders (${orders.length}):`);
      for (const o of orders) {
        console.log(`    - Order ${o.id.slice(0, 8)}: pkg=${o.package}, amt=$${o.amount}, status=${o.status}, actually_paid=${o.actually_paid || '0'}, pay_id=${o.payment_id || 'none'}, time=${o.created_at}`);
        if (o.admin_note) console.log(`      Note: ${o.admin_note}`);
      }
    }
    console.log("--------------------------------------------------");
  }

  // 2. Also check recent PAID orders in payment_orders table
  console.log("\n==================================================");
  console.log("    ALL RECENT PAID / COMPLETED ORDERS (All Users)");
  console.log("==================================================");

  const { data: paidOrders } = await sb
    .from("payment_orders")
    .select("id, user_id, status, package, amount, pay_currency, payment_id, actually_paid, created_at, updated_at")
    .in("status", ["paid", "confirmed", "completed", "sending"])
    .order("created_at", { ascending: false })
    .limit(20);

  if (!paidOrders || paidOrders.length === 0) {
    console.log("No orders marked as paid in payment_orders.");
  } else {
    for (const po of paidOrders) {
      const { data: u } = await sb.from("profiles").select("email, plan_slug").eq("id", po.user_id).maybeSingle();
      console.log(`Order: ${po.id}`);
      console.log(`  User: ${u?.email || po.user_id} (Current plan: ${u?.plan_slug})`);
      console.log(`  Status: ${po.status} | Package: ${po.package} | Amount: $${po.amount} | Actually Paid: ${po.actually_paid}`);
      console.log(`  Payment ID: ${po.payment_id} | Currency: ${po.pay_currency} | Created: ${po.created_at}`);
      console.log("");
    }
  }
}

check();
