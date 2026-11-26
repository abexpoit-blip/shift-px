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

async function checkUsersUpgrades() {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: users } = await supabase
    .from('profiles')
    .select('id, email, plan_slug, link_limit, created_at, updated_at')
    .gte('created_at', since);

  const uids = (users || []).map(u => u.id);
  const { data: reqs } = await supabase
    .from('upgrade_requests')
    .select('*')
    .in('user_id', uids);

  console.log(`Of the ${users?.length || 0} new users registered in the last 24h, ${reqs?.length || 0} initiated an upgrade request:`);
  for (const r of reqs || []) {
    const u = users.find(x => x.id === r.user_id);
    console.log({
      email: u?.email,
      orderId: r.id,
      status: r.status,
      package: r.package_slug,
      amount: r.amount,
      payment_id: r.payment_id,
      crypto_address: r.crypto_address,
      created_at: r.created_at,
      admin_note: r.admin_note
    });
  }
}

checkUsersUpgrades().catch(console.error);
