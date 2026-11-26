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

const apiKey = env.NOWPAYMENTS_API_KEY;
if (!apiKey) {
  console.log("No NOWPAYMENTS_API_KEY found");
  process.exit(1);
}

const paymentIds = [
  { id: '4573057247', user: 'shuvokh34@gmail.com' },
  { id: '6064771271', user: 'asifasd472@gmail.com' },
  { id: '5453007598', user: 'dpalashroy143@gmail.com' },
  { id: '6053085695', user: 'shorifulislam36536590@gmail.com' },
  { id: '5767120366', user: 'bashirkhansbk111@gmail.com' },
  { id: '4920051411', user: '76246adil@gmail.com' },
  { id: '5780623251', user: 'jksumonbd@gmail.com' },
  { id: '5968453909', user: 'marufvai000000@gmail.com' },
  { id: '6142913019', user: 'raddiraddi398@gmail.com' }
];

async function checkAll() {
  console.log("===============================================================");
  console.log("     NOWPAYMENTS API LIVE BLOCKCHAIN PAYMENT VERIFICATION       ");
  console.log("===============================================================");

  for (const item of paymentIds) {
    try {
      const res = await fetch(`https://api.nowpayments.io/v1/payment/${item.id}`, {
        headers: { 'x-api-key': apiKey }
      });
      if (!res.ok) {
        console.log(`❌ ${item.user} (ID: ${item.id}) -> HTTP ${res.status}: ${await res.text()}`);
        continue;
      }
      const data = await res.json();
      console.log(`User: ${item.user}`);
      console.log(`  Payment ID: ${data.payment_id}`);
      console.log(`  Status on NOWPayments: [${data.payment_status.toUpperCase()}]`);
      console.log(`  Price: $${data.price_amount} ${data.price_currency}`);
      console.log(`  Actually Paid: ${data.actually_paid} ${data.pay_currency} (Requested: ${data.pay_amount} ${data.pay_currency})`);
      console.log(`  Created: ${data.created_at} | Updated: ${data.updated_at}`);
      console.log("---------------------------------------------------------------");
    } catch (e) {
      console.error(`Error checking ${item.id}:`, e.message);
    }
  }
}

checkAll();
