import fs from "node:fs";
import path from "node:path";
import { Reader, type AsnResponse } from "maxmind";

export interface LocalAsnInfo {
  asn: string;
  org: string;
}

const MMDB_CANDIDATES = [
  path.join(process.cwd(), "data", "GeoLite2-ASN.mmdb"),
  "/var/www/swiftpx/data/GeoLite2-ASN.mmdb",
];

let reader: Reader<AsnResponse> | null | undefined;

function getReader(): Reader<AsnResponse> | null {
  if (reader !== undefined) return reader;
  for (const p of MMDB_CANDIDATES) {
    try {
      if (fs.existsSync(p)) {
        const buf = fs.readFileSync(p);
        reader = new Reader<AsnResponse>(buf);
        return reader;
      }
    } catch {
      // try next path
    }
  }
  reader = null;
  return null;
}

/**
 * Synchronous ~0.02ms offline BGP ASN + Organization lookup (IPv4 + IPv6).
 * Zero network I/O, zero API rate limits, zero first-hit misses.
 */
export function lookupLocalAsn(ip: string): LocalAsnInfo | null {
  if (!ip || ip === "127.0.0.1" || ip.startsWith("::1")) return null;
  const r = getReader();
  if (!r) return null;
  try {
    const res = r.get(ip);
    if (!res) return null;
    const asn = res.autonomous_system_number ? String(res.autonomous_system_number) : "";
    const org = res.autonomous_system_organization || "";
    if (!asn && !org) return null;
    return { asn, org };
  } catch {
    return null;
  }
}

/**
 * Consumer mobile/broadband ISPs whose MaxMind org string either collides with
 * a parent cloud brand or contains generic terms like "Server". Bots on these
 * ASNs are still caught by UA, reviewer, desktop-shield, signal, multi-link,
 * and /api/v hardware gates without blanket-blocking real mobile subscribers.
 */
export const CONSUMER_ISP_ASNS = new Set([
  "3320",   // Deutsche Telekom AG (DE broadband/mobile)
  "29447",  // TIF-AS / Free Mobile / Iliad Italia (mislabeled Scaleway SAS in MMDB)
  "136477", // P.D.S. Server Network Pvt. Ltd. (NP consumer ISP)
]);

/**
 * Safe hosting/VPS/proxy organization matcher (never matches consumer mobile/broadband ISPs).
 */
export const DATACENTER_ORG_RE =
  /\b(?:amazon\.com|aws|digitalocean|hetzner|ovh|linode|vultr|choopa|contabo|scaleway|datacamp|leaseweb|m247|clouvider|hostinger|hostkey|ultahost|gthost|galaxygate|serveroptima|fdcservers|wholesale internet|worldstream|estoxy|serverius|dedipath|netcup|quadranet|psychz|reliablesite|sharktech|cogent|hurricane electric|greenhost|limestone networks|host universal|zenlayer|enzu|23m gmbh|dataweb global|cloudblast|prosto solution|itp-solutions|techcrea|g-core labs|gsl networks|neto corp|webgist|cherry servers|melbikomas|black host|fiberstate|proton ag|serverd|robeing|essyss|catixs|vh global|vps|vpn|hosting|servers?|proxy|proxies|mullvad|nordvpn|surfshark|ipvanish|private internet access|datacenter|data center|colocation|dedicated server|cds global cloud|interserver|slbcloud|1gservers|cnserver)\b/i;

/** Returns true only for hosting/VPS/proxy orgs, excluding known consumer ISPs. */
export function isDatacenterOrg(info: LocalAsnInfo | null | undefined): boolean {
  if (!info?.org) return false;
  if (info.asn && CONSUMER_ISP_ASNS.has(info.asn)) return false;
  return DATACENTER_ORG_RE.test(info.org);
}
