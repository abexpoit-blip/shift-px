import fs from "fs";
import { Client } from "pg";

const envContent = fs.readFileSync(".env", "utf-8");
const env = {};
envContent.split("\n").forEach((line) => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, "");
});

const client = new Client({ connectionString: env.DATABASE_URL });

async function run() {
  await client.connect();
  console.log("Connected to local PostgreSQL successfully!");

  // 1. Triggers on links table
  const res = await client.query(`
    SELECT 
      trigger_name,
      event_manipulation,
      event_object_table,
      action_statement
    FROM information_schema.triggers
    WHERE event_object_table = 'links';
  `);
  console.log("Triggers on links table:");
  console.table(res.rows);

  // 2. Search all functions on links or with 'limit'
  const funcs = await client.query(`
    SELECT 
      p.proname, 
      pg_get_functiondef(p.oid) as def
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND (
      p.prosrc ILIKE '%limit%' OR 
      p.prosrc ILIKE '%links%'
    );
  `);
  console.log("Found functions:", funcs.rows.length);
  funcs.rows.forEach(f => {
    if (f.def.includes("limit") || f.def.includes("Limit")) {
      console.log(`\n================= FUNCTION: ${f.proname} =================`);
      console.log(f.def);
    }
  });

  await client.end();
}
run().catch(console.error);
