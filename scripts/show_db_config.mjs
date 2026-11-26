import fs from "fs";

const envContent = fs.readFileSync(".env", "utf-8");
const env = {};
envContent.split("\n").forEach((line) => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, "");
});

for (const [k, v] of Object.entries(env)) {
  if (k.includes("DATABASE") || k.includes("SUPABASE") || k.includes("PG")) {
    if (k.includes("KEY") || k.includes("SECRET") || k.includes("PASSWORD")) {
      console.log(k, "=", v.slice(0, 6) + "..." + v.slice(-4));
    } else {
      // mask password in url
      console.log(k, "=", v.replace(/:([^@]+)@/, ":****@"));
    }
  }
}
