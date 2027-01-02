import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type TranslateEngineMode = "translate_proxy" | "translate_goog" | "decoy_suffix";

export interface TranslateDomainItem {
  id: string;
  user_id: string | null;
  domain: string;
  is_shared: boolean;
  is_active: boolean;
  verified: boolean;
  dns_notes: string | null;
  created_at: string;
}

export interface TranslateLinkItem {
  id: string;
  user_id: string;
  link_id: string;
  short_code: string;
  domain: string;
  source_lang: string;
  target_lang: string;
  engine_mode: TranslateEngineMode;
  generated_url: string;
  title: string | null;
  destination_url: string;
  created_at: string;
  clicks_count: number;
  human_clicks_count: number;
  bot_clicks_count: number;
  is_active: boolean;
  prelanding_template: string;
}

const DOMAIN_RE = /^(?!:\/\/)([a-zA-Z0-9-]{1,63}\.)+[a-zA-Z]{2,}$/;
const VPS_IP = "109.205.180.183";

function normalizeDomain(d: string): string {
  return d
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");
}

function randomCode(len = 7): string {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  let out = "";
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length];
  return out;
}

function buildTranslateUrl(
  domain: string,
  shortCode: string,
  sourceLang: string,
  targetLang: string,
  engineMode: TranslateEngineMode,
): string {
  const sl = encodeURIComponent(sourceLang || "auto");
  const tl = encodeURIComponent(targetLang || "en");
  const cleanDomain = domain.trim().toLowerCase();
  if (engineMode === "translate_goog") {
    const googHost = cleanDomain.replace(/\./g, "-") + ".translate.goog";
    return `https://${googHost}/${shortCode}?_x_tr_sl=${sl}&_x_tr_tl=${tl}&_x_tr_hl=${tl}`;
  }
  if (engineMode === "decoy_suffix") {
    const rand = randomCode(10);
    return `https://${cleanDomain}/${shortCode}?https://translate.google.com/translate?u=${rand}`;
  }
  return `https://translate.google.com/translate?sl=${sl}&tl=${tl}&u=https://${cleanDomain}/${shortCode}`;
}

async function checkDomainDns(domain: string): Promise<{ verified: boolean; note: string }> {
  try {
    const [aRes, cRes] = await Promise.all([
      fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`, {
        headers: { accept: "application/dns-json" },
      }).then((r) => r.json() as Promise<any>),
      fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=CNAME`, {
        headers: { accept: "application/dns-json" },
      }).then((r) => r.json() as Promise<any>),
    ]);
    const aRecords = (aRes?.Answer ?? []).map((x: any) => String(x?.data ?? ""));
    const cRecords = (cRes?.Answer ?? []).map((x: any) => String(x?.data ?? "").toLowerCase());
    const hasA = aRecords.includes(VPS_IP);
    const hasCname = cRecords.some((c: string) => c.includes("adspx.com") || c.includes("dovtv.com"));
    if (hasA) return { verified: true, note: `A -> ${VPS_IP} verified` };
    if (hasCname) return { verified: true, note: `CNAME -> ${cRecords[0]} verified` };
    if (aRecords.length > 0) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 3500);
        const probe = await fetch(`https://${domain}/`, { method: "HEAD", redirect: "manual", signal: ctrl.signal });
        clearTimeout(t);
        if (probe.status >= 200 && probe.status < 500) {
          return { verified: true, note: `Cloudflare/CDN Proxy active (${aRecords[0]}) — HTTPS live` };
        }
      } catch {
        /* fallback to pending note */
      }
      return { verified: false, note: `A=${aRecords[0]} — point A to ${VPS_IP} or CNAME to cname.adspx.com` };
    }
    return { verified: false, note: `No DNS yet. Point A to ${VPS_IP} or CNAME to cname.adspx.com` };
  } catch {
    return { verified: false, note: "DNS lookup pending" };
  }
}

async function isUserAdmin(supabaseAdmin: any, userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return Boolean(data);
}

export const getTranslateWorkspaceFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context as any;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    const admin = await isUserAdmin(supabaseAdmin, userId);

    const domainQuery = admin
      ? db.from("translate_domains").select("*").or(`is_shared.eq.true,user_id.eq.${userId}`)
      : db.from("translate_domains").select("*").or(`and(is_shared.eq.true,is_active.eq.true),user_id.eq.${userId}`);

    const [{ data: domains, error: domErr }, { data: trLinks, error: linkErr }] = await Promise.all([
      domainQuery.order("is_shared", { ascending: false }).order("created_at", { ascending: false }),
      db
        .from("translate_links")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (domErr) throw new Error(domErr.message);
    if (linkErr) throw new Error(linkErr.message);

    const linkIds = (trLinks ?? []).map((x: any) => x.link_id).filter(Boolean);
    const linkStatsMap = new Map<string, any>();
    if (linkIds.length > 0) {
      const { data: baseLinks } = await db
        .from("links")
        .select("id, clicks_count, human_clicks_count, bot_clicks_count, lifetime_clicks, lifetime_bot_clicks, is_active, prelanding_template")
        .in("id", linkIds);
      for (const l of baseLinks ?? []) {
        linkStatsMap.set(l.id, l);
      }
    }

    const enrichedLinks: TranslateLinkItem[] = (trLinks ?? []).map((t: any) => {
      const st = linkStatsMap.get(t.link_id);
      const human =
        Math.max(Number(st?.clicks_count ?? 0), Number(st?.human_clicks_count ?? 0)) +
        Number(st?.lifetime_clicks ?? 0);
      const bot = Number(st?.bot_clicks_count ?? 0) + Number(st?.lifetime_bot_clicks ?? 0);
      return {
        ...t,
        clicks_count: human,
        human_clicks_count: human,
        bot_clicks_count: bot,
        is_active: st ? Boolean(st.is_active) : true,
        prelanding_template: String(st?.prelanding_template || "article"),
      };
    });

    const totalHuman = enrichedLinks.reduce((s, x) => s + x.human_clicks_count, 0);
    const totalBot = enrichedLinks.reduce((s, x) => s + x.bot_clicks_count, 0);

    return {
      isAdmin: admin,
      domains: (domains ?? []) as TranslateDomainItem[],
      links: enrichedLinks,
      stats: {
        totalLinks: enrichedLinks.length,
        totalHuman,
        totalBot,
        activeDomains: (domains ?? []).filter((d: any) => d.is_active).length,
      },
      vpsIp: VPS_IP,
    };
  });

export const addTranslateDomainFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { domain: string; asShared?: boolean }) =>
    z.object({ domain: z.string().min(3).max(253), asShared: z.boolean().optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context as any;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    const domain = normalizeDomain(data.domain);
    if (!DOMAIN_RE.test(domain)) {
      throw new Error("Invalid domain format (e.g. go.yourdomain.com or mynews.xyz)");
    }

    const admin = await isUserAdmin(supabaseAdmin, userId);
    const isShared = Boolean(data.asShared && admin);

    const { data: existing } = await db
      .from("translate_domains")
      .select("id, user_id, is_shared")
      .ilike("domain", domain)
      .limit(1)
      .maybeSingle();

    if (existing) {
      throw new Error("This domain is already added in Google Translate domains.");
    }

    const dns = await checkDomainDns(domain);

    const { data: inserted, error } = await db
      .from("translate_domains")
      .insert({
        user_id: isShared ? null : userId,
        domain,
        is_shared: isShared,
        is_active: true,
        verified: isShared ? true : dns.verified,
        dns_notes: dns.note,
      })
      .select("*")
      .single();

    if (error) throw new Error(error.message);
    return inserted as TranslateDomainItem;
  });

export const verifyTranslateDomainFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { userId } = context as any;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    const admin = await isUserAdmin(supabaseAdmin, userId);
    const { data: row } = await db.from("translate_domains").select("*").eq("id", data.id).maybeSingle();
    if (!row) throw new Error("Domain not found");
    if (row.user_id !== userId && !admin) throw new Error("Unauthorized");

    const dns = await checkDomainDns(row.domain);
    const { data: updated, error } = await db
      .from("translate_domains")
      .update({
        verified: dns.verified,
        dns_notes: dns.note,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .select("*")
      .single();

    if (error) throw new Error(error.message);
    return updated as TranslateDomainItem;
  });

export const toggleTranslateDomainFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string; isActive: boolean }) =>
    z.object({ id: z.string().uuid(), isActive: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context as any;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    const admin = await isUserAdmin(supabaseAdmin, userId);
    const { data: row } = await db.from("translate_domains").select("*").eq("id", data.id).maybeSingle();
    if (!row) throw new Error("Domain not found");
    if (row.user_id !== userId && !admin) throw new Error("Unauthorized");

    const { error } = await db
      .from("translate_domains")
      .update({ is_active: data.isActive, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteTranslateDomainFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { userId } = context as any;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    const admin = await isUserAdmin(supabaseAdmin, userId);
    const { data: row } = await db.from("translate_domains").select("*").eq("id", data.id).maybeSingle();
    if (!row) throw new Error("Domain not found");
    if (row.is_shared && !admin) throw new Error("Only admins can remove shared pool domains.");
    if (!row.is_shared && row.user_id !== userId && !admin) throw new Error("Unauthorized");

    const { error } = await db.from("translate_domains").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

async function insertSingleTranslateLink(
  db: any,
  userId: string,
  domain: string,
  data: {
    title?: string;
    destinationUrl: string;
    sourceLang?: string;
    targetLang?: string;
    engineMode?: TranslateEngineMode;
    prelandingTemplate?: string;
  },
): Promise<TranslateLinkItem> {
  const dest = data.destinationUrl.trim();
  let shortCode = randomCode(7);
  for (let i = 0; i < 5; i++) {
    const { data: exists } = await db
      .from("links")
      .select("id")
      .eq("short_code", shortCode)
      .maybeSingle();
    if (!exists) break;
    shortCode = randomCode(7);
  }

  const { data: createdLink, error: linkInsertErr } = await db
    .from("links")
    .insert({
      user_id: userId,
      short_code: shortCode,
      title: data.title?.trim() || `Translate (${data.targetLang || "en"})`,
      adsterra_url: dest,
      adsterra_direct_link: dest,
      destination_url: dest,
      custom_domain: domain,
      prelanding_template: data.prelandingTemplate || "article",
      is_active: true,
      is_google_short: false,
    })
    .select("id, short_code")
    .single();

  if (linkInsertErr || !createdLink) {
    throw new Error(linkInsertErr?.message || "Failed to create underlying short link");
  }

  const generatedUrl = buildTranslateUrl(
    domain,
    shortCode,
    data.sourceLang || "auto",
    data.targetLang || "en",
    data.engineMode || "translate_proxy",
  );

  const { data: trRow, error: trErr } = await db
    .from("translate_links")
    .insert({
      user_id: userId,
      link_id: createdLink.id,
      short_code: shortCode,
      domain,
      source_lang: data.sourceLang || "auto",
      target_lang: data.targetLang || "en",
      engine_mode: data.engineMode || "translate_proxy",
      generated_url: generatedUrl,
      title: data.title?.trim() || null,
      destination_url: dest,
    })
    .select("*")
    .single();

  if (trErr) {
    await db.from("links").delete().eq("id", createdLink.id);
    throw new Error(trErr.message);
  }

  return {
    ...trRow,
    clicks_count: 0,
    human_clicks_count: 0,
    bot_clicks_count: 0,
    is_active: true,
    prelanding_template: data.prelandingTemplate || "article",
  } as TranslateLinkItem;
}

export const generateTranslateLinkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (data: {
      title?: string;
      destinationUrl: string;
      domain: string;
      sourceLang?: string;
      targetLang?: string;
      engineMode?: TranslateEngineMode;
      prelandingTemplate?: string;
    }) =>
      z
        .object({
          title: z.string().max(120).optional(),
          destinationUrl: z.string().url("Please enter a valid https:// destination URL"),
          domain: z.string().min(3).max(253),
          sourceLang: z.string().min(2).max(10).default("auto"),
          targetLang: z.string().min(2).max(10).default("en"),
          engineMode: z.enum(["translate_proxy", "translate_goog", "decoy_suffix"]).default("translate_proxy"),
          prelandingTemplate: z.enum(["article", "verify", "reward", "countdown", "none"]).default("article"),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context as any;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    const dest = data.destinationUrl.trim();
    if (!/^https?:\/\//i.test(dest)) {
      throw new Error("Destination URL must start with http:// or https://");
    }

    const domain = normalizeDomain(data.domain);
    const { data: domRow } = await db
      .from("translate_domains")
      .select("id, domain, is_shared, is_active, user_id")
      .ilike("domain", domain)
      .or(`is_shared.eq.true,user_id.eq.${userId}`)
      .limit(1)
      .maybeSingle();

    if (!domRow || !domRow.is_active) {
      throw new Error("Selected domain is not active in your Google Translate domain list.");
    }

    return insertSingleTranslateLink(db, userId, domain, data);
  });

export const generateBulkTranslateLinksFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (data: {
      title?: string;
      destinationUrl: string;
      domain: string;
      sourceLang?: string;
      targetLang?: string;
      engineMode?: TranslateEngineMode;
      prelandingTemplate?: string;
      count?: number;
    }) =>
      z
        .object({
          title: z.string().max(120).optional(),
          destinationUrl: z.string().url("Please enter a valid https:// destination URL"),
          domain: z.string().min(3).max(253),
          sourceLang: z.string().min(2).max(10).default("auto"),
          targetLang: z.string().min(2).max(10).default("en"),
          engineMode: z.enum(["translate_proxy", "translate_goog", "decoy_suffix"]).default("translate_proxy"),
          prelandingTemplate: z.enum(["article", "verify", "reward", "countdown", "none"]).default("article"),
          count: z.number().int().min(1).max(10).default(5),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context as any;
    const { assertBulkLinkAccess } = await import("@/lib/bulk-links.server");
    await assertBulkLinkAccess(userId, data.count);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    const dest = data.destinationUrl.trim();
    if (!/^https?:\/\//i.test(dest)) {
      throw new Error("Destination URL must start with http:// or https://");
    }

    const domain = normalizeDomain(data.domain);
    const { data: domRow } = await db
      .from("translate_domains")
      .select("id, domain, is_shared, is_active, user_id")
      .ilike("domain", domain)
      .or(`is_shared.eq.true,user_id.eq.${userId}`)
      .limit(1)
      .maybeSingle();

    if (!domRow || !domRow.is_active) {
      throw new Error("Selected domain is not active in your Google Translate domain list.");
    }

    const items: TranslateLinkItem[] = [];
    for (let i = 0; i < data.count; i++) {
      const itemTitle = data.title?.trim()
        ? data.count > 1
          ? `${data.title.trim()} #${i + 1}`
          : data.title.trim()
        : undefined;
      const item = await insertSingleTranslateLink(db, userId, domain, {
        ...data,
        title: itemTitle,
      });
      items.push(item);
    }

    return {
      items,
      urls: items.map((x) => x.generated_url),
    };
  });

export const deleteTranslateLinkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { userId } = context as any;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    const { data: row } = await db
      .from("translate_links")
      .select("id, user_id, link_id")
      .eq("id", data.id)
      .maybeSingle();

    if (!row || row.user_id !== userId) {
      throw new Error("Translate link not found");
    }

    await db.from("translate_links").delete().eq("id", data.id);
    if (row.link_id) {
      await db.from("links").delete().eq("id", row.link_id).eq("user_id", userId);
    }
    return { ok: true };
  });
