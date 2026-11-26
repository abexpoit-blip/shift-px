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

async function checkRecentUsers() {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: users } = await supabase
    .from('profiles')
    .select('id, email, plan_slug, link_limit, created_at, updated_at')
    .gte('created_at', since)
    .order('created_at', { ascending: false });

  console.log(`New users registered in last 24 hours: ${users?.length || 0}`);
  for (const u of users || []) {
    console.log(u);
  }
}

checkRecentUsers().catch(console.error);
