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

async function inspectSpecific() {
  console.log('--- SPECIFIC AUDIT OF REQUEST 59a3d609-b905-47bb-a240-d3a49fda5b89 ---');
  const { data: req } = await supabase
    .from('upgrade_requests')
    .select('*')
    .eq('id', '59a3d609-b905-47bb-a240-d3a49fda5b89')
    .single();

  if (req) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('id, email, plan_slug, link_limit, updated_at')
      .eq('id', req.user_id)
      .single();

    console.log('UPGRADE REQUEST:');
    console.log(JSON.stringify(req, null, 2));
    console.log('USER PROFILE:');
    console.log(JSON.stringify(prof, null, 2));
  } else {
    console.log('Request not found');
  }

  // Also check all requests created in the last 24h
  console.log('\n--- ALL REQUESTS IN LAST 24 HOURS ---');
  const since24 = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: reqs24 } = await supabase
    .from('upgrade_requests')
    .select('*')
    .gte('created_at', since24)
    .order('created_at', { ascending: false });

  for (const r of reqs24 || []) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('email, plan_slug, link_limit')
      .eq('id', r.user_id)
      .single();

    console.log({
      id: r.id,
      created_at: r.created_at,
      status: r.status,
      package_slug: r.package_slug,
      payment_id: r.payment_id,
      email: prof?.email,
      current_plan: prof?.plan_slug,
      admin_note: r.admin_note,
    });
  }
}

inspectSpecific().catch(console.error);
