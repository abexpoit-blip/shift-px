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

async function checkPendingAndBlockchain() {
  console.log('=== CHECKING ALL TIME PENDING / CONFIRMING REQUESTS ===');
  const { data: pendings } = await supabase
    .from('upgrade_requests')
    .select('*')
    .in('status', ['pending', 'waiting', 'confirming', 'partially_paid']);

  console.log(`Found ${pendings?.length || 0} non-terminal requests across ALL time.`);
  for (const p of pendings || []) {
    console.log(p);
  }

  // Also check paid requests where user is still free/starter across ALL time
  console.log('\n=== CHECKING ALL TIME PAID BUT FREE/STARTER PROFILES ===');
  const { data: paidReqs } = await supabase
    .from('upgrade_requests')
    .select('*')
    .in('status', ['paid', 'completed', 'success']);

  let stuckCount = 0;
  for (const pr of paidReqs || []) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('email, plan_slug, link_limit')
      .eq('id', pr.user_id)
      .single();

    if (prof && (prof.plan_slug === 'free' || prof.plan_slug === 'starter')) {
      stuckCount++;
      console.log('🚨 STUCK FOUND:', {
        orderId: pr.id,
        email: prof.email,
        package_slug: pr.package_slug,
        created_at: pr.created_at,
        current_plan: prof.plan_slug,
        admin_note: pr.admin_note
      });
    }
  }
  if (stuckCount === 0) {
    console.log('✔ ZERO stuck paid users found across entire database history!');
  }
}

checkPendingAndBlockchain().catch(console.error);
