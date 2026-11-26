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

const apiKey = env.NOWPAYMENTS_API_KEY;

async function investigate() {
  console.log("===============================================================");
  console.log("     DEEP FORENSIC INVESTIGATION: shuvokh34@gmail.com          ");
  console.log("===============================================================");

  // 1. Get profile
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('email', 'shuvokh34@gmail.com')
    .maybeSingle();

  console.log("1. PROFILE DETAILS:");
  console.log(JSON.stringify(profile, null, 2));

  if (!profile) {
    console.log("User not found!");
    return;
  }

  // 2. All upgrade_requests for this user
  const { data: requests } = await supabase
    .from('upgrade_requests')
    .select('*')
    .eq('user_id', profile.id)
    .order('created_at', { ascending: false });

  console.log("\n2. UPGRADE REQUESTS (ALL):");
  console.log(JSON.stringify(requests, null, 2));

  // 3. Check nowpayments_event_logs if exists
  try {
    const { data: logs } = await supabase
      .from('nowpayments_event_logs')
      .select('*')
      .eq('user_id', profile.id);
    console.log("\n3. NOWPAYMENTS EVENT LOGS:");
    console.log(JSON.stringify(logs, null, 2));
  } catch (e) {
    console.log("No nowpayments_event_logs table or error:", e.message);
  }

  // 4. Check NOWPayments API for each payment_id found
  console.log("\n4. NOWPAYMENTS API LOOKUP:");
  for (const r of requests || []) {
    if (r.payment_id) {
      console.log(`Checking NOWPayments for payment_id: ${r.payment_id}...`);
      try {
        const res = await fetch(`https://api.nowpayments.io/v1/payment/${r.payment_id}`, {
          headers: { 'x-api-key': apiKey }
        });
        const npData = await res.json();
        console.log(JSON.stringify(npData, null, 2));

        // 5. Check Blockchain for the pay_address
        const addr = npData.pay_address || r.crypto_address;
        if (addr) {
          console.log(`\n5. CHECKING LITECOIN BLOCKCHAIN FOR ADDRESS: ${addr}...`);
          try {
            const bcRes = await fetch(`https://api.blockcypher.com/v1/ltc/main/addrs/${addr}/balance`);
            if (bcRes.ok) {
              const bcData = await bcRes.json();
              console.log("BlockCypher LTC Balance data:", JSON.stringify(bcData, null, 2));
            } else {
              console.log("BlockCypher returned status:", bcRes.status);
              // Fallback to blockchair
              const bchairRes = await fetch(`https://api.blockchair.com/litecoin/dashboards/address/${addr}`);
              if (bchairRes.ok) {
                const bchairData = await bchairRes.json();
                console.log("Blockchair LTC Address data:", JSON.stringify(bchairData.data?.[addr]?.address, null, 2));
              } else {
                console.log("Blockchair returned status:", bchairRes.status);
              }
            }
          } catch (bErr) {
            console.error("Blockchain lookup error:", bErr.message);
          }
        }
      } catch (err) {
        console.error("NOWPayments lookup error:", err.message);
      }
    }
  }
}

investigate();
