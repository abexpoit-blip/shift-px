import { readFileSync } from 'fs';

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

async function listNowPaymentsHistory() {
  console.log('=== QUERYING NOWPAYMENTS API FOR RECENT PAYMENTS ===');
  const apiKey = env.NOWPAYMENTS_API_KEY;
  if (!apiKey) {
    console.log('No NOWPAYMENTS_API_KEY found');
    return;
  }

  const res = await fetch('https://api.nowpayments.io/v1/payment/?limit=25&page=0&sortBy=created_at&orderBy=desc', {
    headers: {
      'x-api-key': apiKey
    }
  });

  if (!res.ok) {
    console.error('NOWPayments API error:', res.status, await res.text());
    return;
  }

  const data = await res.json();
  console.log(`Retrieved ${data.data?.length || 0} payments from NOWPayments:\n`);

  for (const p of data.data || []) {
    console.log({
      payment_id: p.payment_id,
      order_id: p.order_id,
      payment_status: p.payment_status,
      actually_paid: p.actually_paid,
      pay_amount: p.pay_amount,
      pay_currency: p.pay_currency,
      created_at: p.created_at,
      updated_at: p.updated_at,
      price_amount: p.price_amount,
      price_currency: p.price_currency
    });
  }
}

listNowPaymentsHistory().catch(console.error);
