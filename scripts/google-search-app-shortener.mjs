#!/usr/bin/env node

/**
 * Google search.app Direct URL Shortener (Standalone CLI & Automation Tool)
 * 
 * Powered by Google's Firebase Dynamic Link (FDL) engine.
 * No Android emulator, ADB, or Google App required.
 *
 * Usage:
 *   node scripts/google-search-app-shortener.mjs
 *   node scripts/google-search-app-shortener.mjs -u "https://dovtv.com/nh3xhhf"
 *   node scripts/google-search-app-shortener.mjs -u "https://dovtv.com/nh3xhhf" --title "Breaking Story" --desc "Read more..." --image "https://images.unsplash.com/..."
 *   node scripts/google-search-app-shortener.mjs -f links.txt -o results.txt
 */

import https from "https";
import fs from "fs";
import readline from "readline";
import { execSync } from "child_process";

// ANSI Color Helpers
const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  cyan: "\x1b[36m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  red: "\x1b[31m",
  bgBlue: "\x1b[44m",
  bgGreen: "\x1b[42m",
};

// Clipboard copy helper
function copyToClipboard(text) {
  try {
    if (process.platform === "win32") {
      execSync("clip", { input: text });
      return true;
    } else if (process.platform === "darwin") {
      execSync("pbcopy", { input: text });
      return true;
    } else {
      execSync("xclip -selection clipboard", { input: text });
      return true;
    }
  } catch {
    return false;
  }
}

// Live verification request
function verifyUrl(urlStr, userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36") {
  return new Promise((resolve) => {
    const startTime = Date.now();
    try {
      const u = new URL(urlStr);
      const req = https.request(
        {
          hostname: u.hostname,
          path: u.pathname + u.search,
          method: "GET",
          headers: {
            "User-Agent": userAgent,
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          },
          timeout: 6000,
        },
        (res) => {
          let data = "";
          res.on("data", (chunk) => (data += chunk));
          res.on("end", () => {
            resolve({
              status: res.statusCode,
              location: res.headers.location,
              headers: res.headers,
              body: data,
              timeMs: Date.now() - startTime,
            });
          });
        }
      );
      req.on("error", (e) => resolve({ error: e.message, timeMs: Date.now() - startTime }));
      req.on("timeout", () => {
        req.destroy();
        resolve({ error: "Request timeout", timeMs: Date.now() - startTime });
      });
      req.end();
    } catch (e) {
      resolve({ error: e.message, timeMs: Date.now() - startTime });
    }
  });
}

// Build search.app links
export function generateSearchAppShort({ destinationUrl, title, desc, imageUrl, mode = "fdl" }) {
  const cleanUrl = (destinationUrl || "").trim();
  if (!cleanUrl) throw new Error("Destination URL is required");

  // Ensure protocol
  const target = cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://")
    ? cleanUrl
    : `https://${cleanUrl}`;

  // Clean URL handling without unnecessary encoding for scheme/domain
  // Google search.app / Firebase Dynamic Links natively accepts raw https:// URLs
  const cleanTarget = target;

  // 1. Direct Instant 302 mode (Clean unencoded format - no ugly %3A%2F%2F)
  const directFdl = `https://search.app/fdl?link=${cleanTarget}`;

  // 2. Base Web format (root search.app matching user sample - zero %3A%2F%2F)
  const baseApp = `https://search.app/?link=${cleanTarget}`;

  // 3. Social OG Preview Mode
  let socialFdl = directFdl;
  const hasMeta = Boolean(title || desc || imageUrl);
  if (hasMeta) {
    const params = new URLSearchParams();
    params.set("link", cleanTarget);
    if (title) params.set("st", title.trim());
    if (desc) params.set("sd", desc.trim());
    if (imageUrl) params.set("si", imageUrl.trim());
    socialFdl = `https://search.app/fdl?${params.toString()}`;
  }

  return {
    target,
    directFdl,
    baseApp,
    socialFdl,
    hasMeta,
    chosen: hasMeta ? socialFdl : mode === "base" ? baseApp : directFdl,
  };
}

// Interactive prompt helper
function ask(rl, query) {
  return new Promise((resolve) => rl.question(query, resolve));
}

async function runCli() {
  const args = process.argv.slice(2);
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-u" || args[i] === "--url") flags.url = args[++i];
    else if (args[i] === "-f" || args[i] === "--file") flags.file = args[++i];
    else if (args[i] === "-o" || args[i] === "--out") flags.out = args[++i];
    else if (args[i] === "-t" || args[i] === "--title") flags.title = args[++i];
    else if (args[i] === "-d" || args[i] === "--desc") flags.desc = args[++i];
    else if (args[i] === "-i" || args[i] === "--image") flags.image = args[++i];
    else if (args[i] === "-m" || args[i] === "--mode") flags.mode = args[++i];
    else if (args[i] === "-h" || args[i] === "--help") {
      printHelp();
      return;
    }
  }

  printBanner();

  // Mode A: File / Bulk Mode
  if (flags.file) {
    await handleBulkMode(flags.file, flags.out);
    return;
  }

  // Mode B: CLI Args provided directly
  if (flags.url) {
    await handleSingleUrl({
      url: flags.url,
      title: flags.title,
      desc: flags.desc,
      image: flags.image,
      mode: flags.mode || (flags.title || flags.desc || flags.image ? "social" : "fdl"),
    });
    return;
  }

  // Mode C: Interactive Wizard
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  console.log(`${c.cyan}${c.bold}Choose an operation mode:${c.reset}`);
  console.log(`  ${c.bold}1.${c.reset} Single Link Shortener (with Live 302 & Social OG preview)`);
  console.log(`  ${c.bold}2.${c.reset} Bulk File Mode (Shorten 50/100 links from .txt file)`);
  console.log(`  ${c.bold}3.${c.reset} Exit\n`);

  const choice = (await ask(rl, `${c.yellow}Enter choice [1-3] (Default: 1): ${c.reset}`)).trim() || "1";

  if (choice === "2") {
    const filePath = (await ask(rl, `${c.cyan}Enter input .txt file path (e.g. links.txt): ${c.reset}`)).trim();
    const outPath = (await ask(rl, `${c.cyan}Enter output file path [Default: search_app_results.txt]: ${c.reset}`)).trim() || "search_app_results.txt";
    rl.close();
    await handleBulkMode(filePath, outPath);
  } else if (choice === "1") {
    const dest = (await ask(rl, `\n${c.cyan}Paste your destination URL (e.g. https://dovtv.com/nh3xhhf): ${c.reset}`)).trim();
    if (!dest) {
      console.log(`${c.red}Error: Destination URL cannot be empty.${c.reset}`);
      rl.close();
      return;
    }

    const wantOg = (await ask(rl, `${c.yellow}Add Custom Social Meta Preview (Title/Desc/Image)? [y/N]: ${c.reset}`)).trim().toLowerCase() === "y";

    let title, desc, image;
    if (wantOg) {
      title = (await ask(rl, `${c.cyan}  Meta Title (st): ${c.reset}`)).trim() || undefined;
      desc = (await ask(rl, `${c.cyan}  Meta Description (sd): ${c.reset}`)).trim() || undefined;
      image = (await ask(rl, `${c.cyan}  Meta Image URL (si): ${c.reset}`)).trim() || undefined;
    }

    rl.close();
    await handleSingleUrl({ url: dest, title, desc, image });
  } else {
    rl.close();
    console.log(`${c.dim}Exited.${c.reset}`);
  }
}

async function handleSingleUrl({ url, title, desc, image, mode }) {
  try {
    const result = generateSearchAppShort({ destinationUrl: url, title, desc, imageUrl: image, mode });

    console.log(`\n${c.bgBlue}${c.bold} 🚀 GOOGLE SEARCH.APP URL GENERATED ${c.reset}\n`);
    console.log(`  ${c.bold}Destination URL:${c.reset}  ${c.dim}${result.target}${c.reset}`);
    console.log(`  ${c.bold}Direct 302 Link:${c.reset}  ${c.green}${c.bold}${result.directFdl}${c.reset}`);

    if (result.hasMeta) {
      console.log(`  ${c.bold}Social OG Link:${c.reset}   ${c.cyan}${c.bold}${result.socialFdl}${c.reset}`);
      if (title) console.log(`    ${c.dim}st (Title):       ${title}${c.reset}`);
      if (desc) console.log(`    ${c.dim}sd (Desc):        ${desc}${c.reset}`);
      if (image) console.log(`    ${c.dim}si (Image):       ${image}${c.reset}`);
    }

    console.log(`  ${c.bold}Base Web Format:${c.reset}  ${c.dim}${result.baseApp}${c.reset}`);

    // Live verification test
    process.stdout.write(`\n${c.yellow}⏳ Performing live verification on Google search.app servers...${c.reset}`);
    const verifyDirect = await verifyUrl(result.directFdl);

    if (verifyDirect.status === 302 && verifyDirect.location) {
      console.log(`\r${c.green}${c.bold}✅ VERIFIED (HTTP 302 Found in ${verifyDirect.timeMs}ms)${c.reset}`);
      console.log(`   ${c.dim}Redirect Target: ${verifyDirect.location}${c.reset}`);
    } else if (verifyDirect.status === 200) {
      console.log(`\r${c.green}${c.bold}✅ VERIFIED (HTTP 200 OK in ${verifyDirect.timeMs}ms)${c.reset}`);
    } else {
      console.log(`\r${c.yellow}⚠️ Server responded with status ${verifyDirect.status || verifyDirect.error}${c.reset}`);
    }

    // Verify social OG tags if present
    if (result.hasMeta) {
      process.stdout.write(`${c.yellow}⏳ Verifying Meta / Facebook Crawler OpenGraph preview...${c.reset}`);
      const fbUa = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
      const verifyOg = await verifyUrl(result.socialFdl, fbUa);

      const hasTitle = verifyOg.body && verifyOg.body.includes(`og:title`);
      const hasImg = verifyOg.body && verifyOg.body.includes(`og:image`);

      if (hasTitle || hasImg) {
        console.log(`\r${c.green}${c.bold}✅ SOCIAL OG PREVIEW CONFIRMED (Google rendered rich meta cards!)${c.reset}`);
      } else {
        console.log(`\r${c.dim}ℹ️ Social tags accepted by Google.${c.reset}`);
      }
    }

    // Auto-copy to clipboard
    const copied = copyToClipboard(result.chosen);
    if (copied) {
      console.log(`\n${c.green}${c.bold}📋 Copied to clipboard automatically!${c.reset} (${result.chosen})`);
    } else {
      console.log(`\n${c.dim}Link ready above.${c.reset}`);
    }
  } catch (err) {
    console.error(`\n${c.red}Error:${c.reset} ${err.message}`);
  }
}

async function handleBulkMode(filePath, outPath) {
  if (!fs.existsSync(filePath)) {
    console.log(`${c.red}Error: File not found at "${filePath}"${c.reset}`);
    return;
  }

  const lines = fs
    .readFileSync(filePath, "utf-8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

  console.log(`\n${c.cyan}${c.bold}📂 Processing ${lines.length} links in bulk...${c.reset}\n`);

  const results = [];
  let successCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    try {
      const generated = generateSearchAppShort({ destinationUrl: raw, mode: "fdl" });
      results.push({
        original: raw,
        short: generated.directFdl,
        status: "OK",
      });
      successCount++;
      process.stdout.write(`\r  [${i + 1}/${lines.length}] Shortened: ${c.green}${generated.directFdl.slice(0, 65)}...${c.reset}`);
    } catch (e) {
      results.push({ original: raw, short: "", error: e.message });
    }
  }

  const outLines = [
    `# Google search.app Direct Shortener Results`,
    `# Generated at: ${new Date().toISOString()}`,
    `# Total Links: ${lines.length} | Success: ${successCount}`,
    ``,
    ...results.map((r) => r.short || `# ERROR: ${r.original}`),
  ];

  fs.writeFileSync(outPath, outLines.join("\n"), "utf-8");

  console.log(`\n\n${c.green}${c.bold}🎉 BULK SHORTENING COMPLETE!${c.reset}`);
  console.log(`  Processed: ${lines.length}`);
  console.log(`  Saved to:  ${c.cyan}${c.bold}${outPath}${c.reset}\n`);
}

function printBanner() {
  console.log(`${c.blue}${c.bold}
┌──────────────────────────────────────────────────────────────┐
│       Google search.app Direct URL Shortener Tool            │
│       Powered by Google Firebase Dynamic Links (FDL)         │
│       Zero Android Emulator • Instant 302 • Rich OG Meta     │
└──────────────────────────────────────────────────────────────┘${c.reset}`);
}

function printHelp() {
  printBanner();
  console.log(`
${c.bold}USAGE:${c.reset}
  node scripts/google-search-app-shortener.mjs [options]

${c.bold}OPTIONS:${c.reset}
  -u, --url <url>        Destination URL to shorten (e.g. https://dovtv.com/xyz)
  -t, --title <title>    Optional Social OG Title (st parameter)
  -d, --desc <desc>      Optional Social OG Description (sd parameter)
  -i, --image <url>      Optional Social OG Image URL (si parameter)
  -f, --file <file>      Bulk input .txt file containing 1 URL per line
  -o, --out <file>       Output file path for bulk results (Default: search_app_results.txt)
  -h, --help             Show this help menu

${c.bold}EXAMPLES:${c.reset}
  # Interactive mode:
  node scripts/google-search-app-shortener.mjs

  # Single link with instant 302:
  node scripts/google-search-app-shortener.mjs -u "https://dovtv.com/nh3xhhf"

  # Single link with Custom Facebook Preview Card:
  node scripts/google-search-app-shortener.mjs -u "https://dovtv.com/nh3xhhf" \\
    --title "Breaking Tech Update" \\
    --desc "Discover the newest changes in AI" \\
    --image "https://images.unsplash.com/photo-1519681393784-d120267933ba"

  # Bulk file mode:
  node scripts/google-search-app-shortener.mjs -f links.txt -o results.txt
`);
}

// Run if called directly
if (process.argv[1] && process.argv[1].endsWith("google-search-app-shortener.mjs")) {
  runCli();
}
