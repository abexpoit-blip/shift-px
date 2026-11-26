const { createClient } = require('@supabase/supabase-js');
const sb = createClient(
  'http://127.0.0.1:8000',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoic3VwYWJhc2UiLCJpYXQiOjE3ODI4MTQ2MzksImV4cCI6MjA5ODE3NDYzOX0.X00UwEmqY4I0GkYvkT3tNO2BvI81Ffzs_CF2Kb0ybNM'
);

async function sync() {
  try {
    const monthlyPkg = {
      slug: 'premium_1m',
      name: 'Premium — 1 Month',
      price_usd: 10,
      price_monthly: 10,
      duration_months: 1,
      link_limit: 1000000,
      is_premium: true,
      can_withdraw: false,
      is_active: true,
      sort_order: 1,
    };

    const { data: upsertData, error: upsertErr } = await sb.from('packages').upsert(monthlyPkg, { onConflict: 'slug' }).select();
    console.log('Upsert 1M Package:', upsertData, upsertErr);

    const { data: after } = await sb.from('packages').select('id, slug, name, price_usd, is_premium, link_limit, duration_months, sort_order');
    console.log('Final packages in DB:', after);
  } catch (e) {
    console.error('Sync failed:', e);
  }
}

sync();
