import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import { Client } from "pg";

const envContent = fs.readFileSync(".env", "utf-8");
const env = {};
envContent.split("\n").forEach((line) => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, "");
});

let dbUrl = env.DATABASE_URL;
const sbUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;

if (dbUrl && sbUrl) {
  try {
    const projectRef = new URL(sbUrl).hostname.split(".")[0];
    const parsed = new URL(dbUrl);
    if (!parsed.username.includes(".")) {
      parsed.username = `postgres.${projectRef}`;
      dbUrl = parsed.toString();
    }
  } catch (e) {
    console.error("URL parse error:", e);
  }
}

async function run() {
  const client = new Client({ connectionString: dbUrl });
  await client.connect();
  console.log("Connected to PostgreSQL successfully!");

  // Find all triggers on links table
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

  // Search pg_proc for the message
  const funcs = await client.query(`
    SELECT 
      proname, 
      prosrc 
    FROM pg_proc 
    WHERE prosrc ILIKE '%Total link limit reached%' OR prosrc ILIKE '%link limit reached%';
  `);
  console.log("Matching functions found:", funcs.rows.length);
  funcs.rows.forEach(f => {
    console.log(`\n=== FUNCTION: ${f.proname} ===`);
    console.log(f.prosrc);
  });

  await client.end();
}
run().catch(console.error);
