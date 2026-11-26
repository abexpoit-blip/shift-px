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
  console.log("       RECENT UPGRADE REQUESTS & ACTUAL PAYMENT AUDIT          ");
  console.log("===============================================================");

  // 1. Fetch all upgrade requests
  const { data: requests, error } = await supabase
    .from('upgrade_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error("Error fetching upgrade_requests:", error);
    return;
  }

  console.log(`Total Upgrade Requests Found: ${requests?.length || 0}\n`);

  for (const r of requests || []) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('email, plan_slug, plan_expires_at, is_banned')
      .eq('id', r.user_id)
      .maybeSingle();

    console.log(`User: ${profile?.email || r.user_id}`);
    console.log(`  Current Plan in DB: [${profile?.plan_slug}] (Expires: ${profile?.plan_expires_at || 'Never'})`);
    console.log(`  Request ID: ${r.id}`);
    console.log(`  Package: ${r.package || r.plan} | Status: ${r.status?.toUpperCase()}`);
    console.log(`  Amount: ${r.amount || r.price} | Currency: ${r.currency || r.pay_currency || 'USD'}`);
    console.log(`  TXID / Proof: ${r.txid || r.transaction_id || r.payment_id || 'NONE'}`);
    console.log(`  Method: ${r.payment_method || r.method || 'crypto'}`);
    console.log(`  Created: ${r.created_at} | Updated: ${r.updated_at || r.created_at}`);
    if (r.admin_notes || r.notes || r.note) console.log(`  Admin Note: ${r.admin_notes || r.notes || r.note}`);
    console.log("---------------------------------------------------------------");
  }
}

main();
