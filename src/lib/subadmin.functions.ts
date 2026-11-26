import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import crypto from "node:crypto";

/**
 * Asserts the user is either a Sub-Admin or Super-Admin.
 * Sub-admins are strictly isolated from system secrets, revenue, and the 5% platform redirect.
 */
async function assertSubAdminOrAdmin(userId: string) {
  const { data: roles } = await (supabaseAdmin as any)
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);

  const isSuperAdmin = roles?.some((r: any) => r.role === "admin");
  const isSubAdmin = roles?.some((r: any) => r.role === "sub_admin");

  if (!isSuperAdmin && !isSubAdmin) {
    throw new Error("Forbidden: Sub-Admin privileges required");
  }

  return { isSuperAdmin: Boolean(isSuperAdmin), subAdminId: userId };
}

async function assertSuperAdmin(userId: string) {
  const { data: roleRow } = await (supabaseAdmin as any)
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();

  if (!roleRow) {
    throw new Error("Forbidden: Super-Admin privileges required");
  }
}

/**
 * Check whether the current session is a sub-admin or admin.
 */
export const checkSubAdminAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const userId = context.userId;
    const { data: roles } = await (supabaseAdmin as any)
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);

    const isSuperAdmin = roles?.some((r: any) => r.role === "admin");
    const isSubAdmin = roles?.some((r: any) => r.role === "sub_admin");

    return {
      isSubAdmin: Boolean(isSubAdmin),
      isSuperAdmin: Boolean(isSuperAdmin),
      hasAccess: Boolean(isSubAdmin || isSuperAdmin),
    };
  });

/**
 * Sub-admin Dashboard Overview Stats
 * Strictly aggregates ONLY assigned users.
 * ABSOLUTELY ZERO visibility into:
 * - 5% platform redirect / Adsterra links
 * - Platform revenue / MRR
 * - System error logs / Master settings
 */
export const subAdminGetDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { subAdminId } = await assertSubAdminOrAdmin(context.userId);

    // Get assigned users
    const { data: users, error: userErr } = await (supabaseAdmin as any)
      .from("profiles")
      .select("id, plan_slug, is_banned, created_at")
      .eq("assigned_admin_id", subAdminId);

    if (userErr) {
      console.error("[subAdminGetDashboard] users error:", userErr);
      throw new Error("Failed to load sub-admin dashboard");
    }

    const assignedUsers = users || [];
    const userIds = assignedUsers.map((u: any) => u.id);

    let totalLinks = 0;
    let totalClicks = 0;

    if (userIds.length > 0) {
      // Chunk user IDs to prevent query parameter limits
      const { data: links } = await (supabaseAdmin as any)
        .from("links")
        .select("clicks_count, human_clicks_count")
        .in("user_id", userIds);

      if (links) {
        totalLinks = links.length;
        totalClicks = links.reduce(
          (sum: number, l: any) => sum + (Number(l.human_clicks_count ?? l.clicks_count) || 0),
          0
        );
      }
    }

    const premiumCount = assignedUsers.filter(
      (u: any) => u.plan_slug && u.plan_slug !== "free"
    ).length;

    const activeCount = assignedUsers.filter((u: any) => !u.is_banned).length;

    return {
      totalUsers: assignedUsers.length,
      activeUsers: activeCount,
      premiumUsers: premiumCount,
      totalLinks,
      totalClicks,
    };
  });

/**
 * Sub-admin List Users
 * Returns only users assigned to this sub-admin.
 */
export const subAdminListUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { subAdminId } = await assertSubAdminOrAdmin(context.userId);

    const { data: users, error } = await (supabaseAdmin as any)
      .from("profiles")
      .select("id, email, full_name, plan_slug, plan_expires_at, premium_until, is_banned, created_at, last_login_at")
      .eq("assigned_admin_id", subAdminId)
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error("Failed to fetch assigned users: " + error.message);
    }

    const userList = users || [];
    const userIds = userList.map((u: any) => u.id);

    const statsByUser: Record<string, { links: number; clicks: number }> = {};

    if (userIds.length > 0) {
      const { data: links } = await (supabaseAdmin as any)
        .from("links")
        .select("user_id, clicks_count, human_clicks_count")
        .in("user_id", userIds);

      if (links) {
        for (const l of links) {
          if (!statsByUser[l.user_id]) {
            statsByUser[l.user_id] = { links: 0, clicks: 0 };
          }
          statsByUser[l.user_id].links += 1;
          statsByUser[l.user_id].clicks += Number(l.human_clicks_count ?? l.clicks_count) || 0;
        }
      }
    }

    return userList.map((u: any) => ({
      id: u.id,
      email: u.email,
      fullName: u.full_name || "",
      planSlug: u.plan_slug,
      planExpiresAt: u.plan_expires_at || u.premium_until || null,
      isBanned: Boolean(u.is_banned),
      createdAt: u.created_at,
      lastLoginAt: u.last_login_at,
      totalLinks: statsByUser[u.id]?.links || 0,
      totalClicks: statsByUser[u.id]?.clicks || 0,
    }));
  });

/**
 * Sub-admin Upgrade / Set Plan for User
 * Strictly checks that the target user is assigned to this sub-admin.
 */
export const subAdminUpgradeUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        targetUserId: z.string().uuid(),
        planSlug: z.enum(["free", "starter", "pro", "premium_1m", "premium_6m", "premium_12m", "unlimited"]),
        durationMonths: z.number().int().min(0).max(60).optional(),
      })
      .parse(d)
  )
  .handler(async ({ data, context }) => {
    const { subAdminId, isSuperAdmin } = await assertSubAdminOrAdmin(context.userId);

    // Verify ownership of the target user (Super admin can bypass)
    if (!isSuperAdmin) {
      const { data: targetProfile } = await (supabaseAdmin as any)
        .from("profiles")
        .select("id, assigned_admin_id")
        .eq("id", data.targetUserId)
        .maybeSingle();

      if (!targetProfile || targetProfile.assigned_admin_id !== subAdminId) {
        throw new Error("Access Denied: You can only manage users assigned under your account.");
      }
    }

    const isFree = data.planSlug === "free";
    const now = new Date();
    let expiryDate: string | null = null;

    if (!isFree) {
      const months = data.durationMonths ?? (
        data.planSlug === "premium_12m" ? 12 :
        data.planSlug === "premium_6m" ? 6 :
        data.planSlug === "unlimited" ? 12 : 1
      );
      const exp = new Date(now);
      exp.setMonth(exp.getMonth() + months);
      expiryDate = exp.toISOString();
    }

    const tierLinkLimit =
      data.planSlug === "unlimited" ? 1000000 :
      data.planSlug === "premium_12m" ? 100 :
      data.planSlug === "premium_6m" ? 50 :
      data.planSlug === "premium_1m" ? 10 :
      isFree ? 5 : 10;

    const updatePayload: any = {
      plan_slug: data.planSlug,
      plan_started_at: isFree ? null : now.toISOString(),
      plan_expires_at: expiryDate,
      premium_until: expiryDate,
      link_limit: tierLinkLimit,
      click_quota: isFree ? 10000 : null,
      can_withdraw: !isFree,
    };

    const { error } = await (supabaseAdmin as any)
      .from("profiles")
      .update(updatePayload)
      .eq("id", data.targetUserId);

    if (error) {
      throw new Error("Failed to update user plan: " + error.message);
    }

    return { success: true, planSlug: data.planSlug, expiresAt: expiryDate };
  });

/**
 * Sub-admin Coupons Management
 */
export const subAdminListCoupons = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { subAdminId } = await assertSubAdminOrAdmin(context.userId);

    const { data: rows, error } = await (supabaseAdmin as any)
      .from("broadcasts")
      .select("id, title, body, is_active, created_at, expires_at, created_by")
      .eq("created_by", subAdminId)
      .like("title", "PROMO:%")
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error("Failed to load coupons: " + error.message);
    }

    return (rows || []).map((row: any) => {
      let payload: any = {};
      try {
        if (typeof row.body === "string" && row.body.startsWith("{")) {
          payload = JSON.parse(row.body);
        }
      } catch {}

      return {
        id: row.id,
        code: (payload.code || row.title.replace(/^PROMO:/i, "")).trim().toUpperCase(),
        discountPercent: Number(payload.discount_percent || 50),
        maxUses: payload.max_uses ? Number(payload.max_uses) : null,
        timesUsed: Number(payload.times_used || 0),
        description: payload.description || "Sub-Admin Promo",
        isActive: Boolean(row.is_active),
        expiresAt: payload.valid_until || row.expires_at || null,
        createdAt: row.created_at,
      };
    });
  });

export const subAdminCreateCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        code: z.string().trim().min(3).max(30),
        discountPercent: z.number().int().min(1).max(99),
        maxUses: z.number().int().positive().nullable().optional(),
        expiresAt: z.string().nullable().optional(),
        description: z.string().max(200).optional(),
      })
      .parse(d)
  )
  .handler(async ({ data, context }) => {
    const { subAdminId } = await assertSubAdminOrAdmin(context.userId);
    const cleanCode = data.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");

    // Check if code already exists
    const { data: existing } = await (supabaseAdmin as any)
      .from("broadcasts")
      .select("id")
      .eq("title", `PROMO:${cleanCode}`)
      .maybeSingle();

    if (existing) {
      throw new Error(`Coupon code '${cleanCode}' is already taken.`);
    }

    const payload = {
      code: cleanCode,
      discount_percent: data.discountPercent,
      valid_until: data.expiresAt || null,
      max_uses: data.maxUses ?? null,
      times_used: 0,
      description: data.description || `Sub-admin discount (${data.discountPercent}%)`,
      created_by_subadmin: subAdminId,
    };

    const { data: inserted, error } = await (supabaseAdmin as any)
      .from("broadcasts")
      .insert({
        title: `PROMO:${cleanCode}`,
        body: JSON.stringify(payload),
        icon: "sparkles",
        tone: "premium",
        is_active: true,
        expires_at: data.expiresAt || null,
        created_by: subAdminId,
      })
      .select("id")
      .single();

    if (error) {
      throw new Error("Failed to create coupon: " + error.message);
    }

    return { success: true, couponId: inserted.id, code: cleanCode };
  });

export const subAdminToggleCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ couponId: z.string().uuid(), isActive: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { subAdminId, isSuperAdmin } = await assertSubAdminOrAdmin(context.userId);

    const query = (supabaseAdmin as any)
      .from("broadcasts")
      .update({ is_active: data.isActive })
      .eq("id", data.couponId);

    if (!isSuperAdmin) {
      query.eq("created_by", subAdminId);
    }

    const { error } = await query;
    if (error) throw new Error("Failed to update coupon status: " + error.message);
    return { success: true };
  });

export const subAdminDeleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ couponId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { subAdminId, isSuperAdmin } = await assertSubAdminOrAdmin(context.userId);

    const query = (supabaseAdmin as any)
      .from("broadcasts")
      .delete()
      .eq("id", data.couponId);

    if (!isSuperAdmin) {
      query.eq("created_by", subAdminId);
    }

    const { error } = await query;
    if (error) throw new Error("Failed to delete coupon: " + error.message);
    return { success: true };
  });

/**
 * Sub-admin API Key Generation & Management
 */
export const subAdminGetApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { subAdminId } = await assertSubAdminOrAdmin(context.userId);

    const { data: keyRow } = await (supabaseAdmin as any)
      .from("api_keys")
      .select("id, key_name, api_key, is_active, last_used_at, created_at")
      .eq("user_id", subAdminId)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .maybeSingle();

    return { apiKey: keyRow || null };
  });

export const subAdminGenerateApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ keyName: z.string().max(50).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { subAdminId } = await assertSubAdminOrAdmin(context.userId);

    // Deactivate previous active keys
    await (supabaseAdmin as any)
      .from("api_keys")
      .update({ is_active: false })
      .eq("user_id", subAdminId);

    const rawKey = `adspx_live_${crypto.randomBytes(24).toString("hex")}`;

    const { data: newKey, error } = await (supabaseAdmin as any)
      .from("api_keys")
      .insert({
        user_id: subAdminId,
        key_name: data.keyName || "Default Sub-Admin Key",
        api_key: rawKey,
        is_active: true,
      })
      .select("id, key_name, api_key, is_active, created_at")
      .single();

    if (error) {
      throw new Error("Failed to generate API key: " + error.message);
    }

    return { success: true, apiKey: newKey };
  });

export const subAdminGetApiLogs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { subAdminId } = await assertSubAdminOrAdmin(context.userId);

    const { data: logs, error } = await (supabaseAdmin as any)
      .from("api_request_logs")
      .select("id, endpoint, method, status_code, ip_address, request_payload, response_payload, created_at")
      .eq("user_id", subAdminId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      throw new Error("Failed to load API logs: " + error.message);
    }

    return logs || [];
  });

// ═══════════════════════════════════════════════════════════════════════════════
// SUPER-ADMIN MANAGEMENT FUNCTIONS (For Master Control Panel)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Super Admin: List all sub-admins and their stats
 */
export const adminListSubAdmins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.userId);

    // Get all users who have sub_admin role
    const { data: subAdminRoles } = await (supabaseAdmin as any)
      .from("user_roles")
      .select("user_id, created_at")
      .eq("role", "sub_admin");

    if (!subAdminRoles || subAdminRoles.length === 0) {
      return [];
    }

    const subAdminIds = subAdminRoles.map((r: any) => r.user_id);

    const { data: profiles } = await (supabaseAdmin as any)
      .from("profiles")
      .select("id, email, full_name, is_banned, created_at, last_login_at")
      .in("id", subAdminIds);

    // Count assigned users, upgraded members, and clicks for each sub-admin
    const { data: assignedUsers } = await (supabaseAdmin as any)
      .from("profiles")
      .select("id, assigned_admin_id, plan_slug")
      .in("assigned_admin_id", subAdminIds);

    const assignedCountMap: Record<string, number> = {};
    const upgradedCountMap: Record<string, number> = {};
    const userToSubAdmin: Record<string, string> = {};
    const allAssignedUserIds: string[] = [];

    for (const u of assignedUsers || []) {
      if (u.assigned_admin_id) {
        assignedCountMap[u.assigned_admin_id] = (assignedCountMap[u.assigned_admin_id] || 0) + 1;
        if (u.plan_slug && u.plan_slug !== "free") {
          upgradedCountMap[u.assigned_admin_id] = (upgradedCountMap[u.assigned_admin_id] || 0) + 1;
        }
        userToSubAdmin[u.id] = u.assigned_admin_id;
        allAssignedUserIds.push(u.id);
      }
    }

    // Fetch coupons created by sub-admins
    const { data: couponRows } = await (supabaseAdmin as any)
      .from("broadcasts")
      .select("created_by, body")
      .in("created_by", subAdminIds)
      .like("title", "PROMO:%");

    const couponsCreatedMap: Record<string, number> = {};
    const couponsRedeemedMap: Record<string, number> = {};
    for (const c of couponRows || []) {
      if (c.created_by) {
        couponsCreatedMap[c.created_by] = (couponsCreatedMap[c.created_by] || 0) + 1;
        try {
          const parsed = typeof c.body === "string" && c.body.startsWith("{") ? JSON.parse(c.body) : {};
          couponsRedeemedMap[c.created_by] = (couponsRedeemedMap[c.created_by] || 0) + (Number(parsed.times_used) || 0);
        } catch {}
      }
    }

    // Fetch total clicks from assigned users' links
    const clicksMap: Record<string, number> = {};
    if (allAssignedUserIds.length > 0) {
      const { data: linkRows } = await (supabaseAdmin as any)
        .from("links")
        .select("user_id, clicks_count, human_clicks_count")
        .in("user_id", allAssignedUserIds);

      for (const l of linkRows || []) {
        const saId = userToSubAdmin[l.user_id];
        if (saId) {
          clicksMap[saId] = (clicksMap[saId] || 0) + (Number(l.human_clicks_count ?? l.clicks_count) || 0);
        }
      }
    }

    return (profiles || []).map((p: any) => ({
      id: p.id,
      email: p.email,
      fullName: p.full_name || "",
      isBanned: Boolean(p.is_banned),
      assignedUsersCount: assignedCountMap[p.id] || 0,
      upgradedMembersCount: upgradedCountMap[p.id] || 0,
      couponsCreatedCount: couponsCreatedMap[p.id] || 0,
      couponsRedeemedCount: couponsRedeemedMap[p.id] || 0,
      assignedTotalClicks: clicksMap[p.id] || 0,
      createdAt: p.created_at,
      lastLoginAt: p.last_login_at,
    }));
  });

/**
 * Super Admin: Assign or Remove Sub-Admin Role
 */
export const adminSetSubAdminRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        targetUserId: z.string().uuid(),
        enable: z.boolean(),
      })
      .parse(d)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);

    if (data.enable) {
      const { error } = await (supabaseAdmin as any)
        .from("user_roles")
        .upsert(
          { user_id: data.targetUserId, role: "sub_admin" },
          { onConflict: "user_id,role" }
        );
      if (error) throw new Error("Failed to assign sub_admin role: " + error.message);
    } else {
      const { error } = await (supabaseAdmin as any)
        .from("user_roles")
        .delete()
        .eq("user_id", data.targetUserId)
        .eq("role", "sub_admin");
      if (error) throw new Error("Failed to remove sub_admin role: " + error.message);
    }

    return { success: true };
  });

/**
 * Super Admin: Assign User to Sub-Admin
 */
export const adminAssignUserToSubAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        targetUserId: z.string().uuid(),
        subAdminId: z.string().uuid().nullable(),
      })
      .parse(d)
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.userId);

    const { error } = await (supabaseAdmin as any)
      .from("profiles")
      .update({ assigned_admin_id: data.subAdminId })
      .eq("id", data.targetUserId);

    if (error) {
      throw new Error("Failed to assign user to sub-admin: " + error.message);
    }

    return { success: true };
  });

/**
 * Super Admin: Global API Usage Stats & Logs
 */
export const adminGetApiUsageOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.userId);

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const [totalCallsRes, todayCallsRes, activeKeysDataRes, recentLogsRes, allLogsAggRes] = await Promise.all([
      (supabaseAdmin as any)
        .from("api_request_logs")
        .select("*", { count: "exact", head: true }),
      (supabaseAdmin as any)
        .from("api_request_logs")
        .select("*", { count: "exact", head: true })
        .gte("created_at", todayStart.toISOString()),
      (supabaseAdmin as any)
        .from("api_keys")
        .select("id, user_id, key_name, last_used_at, created_at")
        .eq("is_active", true),
      (supabaseAdmin as any)
        .from("api_request_logs")
        .select("id, user_id, endpoint, method, status_code, ip_address, request_payload, response_payload, created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      (supabaseAdmin as any)
        .from("api_request_logs")
        .select("user_id, status_code, created_at")
        .not("user_id", "is", null)
        .limit(5000),
    ]);

    const activeKeysList = activeKeysDataRes.data || [];
    const logs = recentLogsRes.data || [];
    const aggLogs = allLogsAggRes.data || [];

    const allUserIds = Array.from(
      new Set([
        ...logs.map((l: any) => l.user_id).filter(Boolean),
        ...activeKeysList.map((k: any) => k.user_id).filter(Boolean),
        ...aggLogs.map((l: any) => l.user_id).filter(Boolean),
      ])
    ) as string[];

    const userProfileMap: Record<string, { email: string; planSlug: string }> = {};
    const userRoleMap: Record<string, string> = {};

    if (allUserIds.length > 0) {
      const [{ data: users }, { data: roles }] = await Promise.all([
        (supabaseAdmin as any)
          .from("profiles")
          .select("id, email, plan_slug")
          .in("id", allUserIds),
        (supabaseAdmin as any)
          .from("user_roles")
          .select("user_id, role")
          .in("user_id", allUserIds),
      ]);
      for (const u of users || []) {
        userProfileMap[u.id] = { email: u.email, planSlug: u.plan_slug || "free" };
      }
      for (const r of roles || []) {
        if (r.role === "admin") userRoleMap[r.user_id] = "admin";
        else if (r.role === "sub_admin" && userRoleMap[r.user_id] !== "admin") userRoleMap[r.user_id] = "sub_admin";
        else if (!userRoleMap[r.user_id]) userRoleMap[r.user_id] = r.role;
      }
    }

    const perUserStats: Record<string, { totalRequests: number; todayRequests: number; linksCreated: number; lastUsedAt: string | null }> = {};
    const todayIso = todayStart.toISOString();

    for (const k of activeKeysList) {
      if (!perUserStats[k.user_id]) {
        perUserStats[k.user_id] = { totalRequests: 0, todayRequests: 0, linksCreated: 0, lastUsedAt: k.last_used_at || k.created_at };
      }
    }

    for (const l of aggLogs) {
      const uid = l.user_id;
      if (!uid) continue;
      if (!perUserStats[uid]) {
        perUserStats[uid] = { totalRequests: 0, todayRequests: 0, linksCreated: 0, lastUsedAt: l.created_at };
      }
      perUserStats[uid].totalRequests += 1;
      if (l.created_at >= todayIso) perUserStats[uid].todayRequests += 1;
      if (l.status_code === 200) perUserStats[uid].linksCreated += 1;
      if (!perUserStats[uid].lastUsedAt || l.created_at > perUserStats[uid].lastUsedAt!) {
        perUserStats[uid].lastUsedAt = l.created_at;
      }
    }

    const apiUsersBreakdown = Object.entries(perUserStats)
      .map(([uid, st]) => ({
        userId: uid,
        email: userProfileMap[uid]?.email || "Unknown User",
        planSlug: userProfileMap[uid]?.planSlug || "free",
        role: userRoleMap[uid] || "user",
        ...st,
      }))
      .sort((a, b) => b.totalRequests - a.totalRequests);

    const formattedLogs = logs.map((l: any) => ({
      id: l.id,
      userId: l.user_id,
      userEmail: userProfileMap[l.user_id]?.email || "Unknown User",
      endpoint: l.endpoint,
      method: l.method,
      statusCode: l.status_code,
      ipAddress: l.ip_address,
      shortCode: l.response_payload?.data?.short_code || l.request_payload?.short_code || "-",
      searchAppUrl: l.response_payload?.data?.search_app_url || l.response_payload?.data?.google_url || "-",
      createdAt: l.created_at,
    }));

    return {
      totalCalls: totalCallsRes.count ?? 0,
      todayCalls: todayCallsRes.count ?? 0,
      activeKeys: activeKeysList.length,
      totalApiUsers: apiUsersBreakdown.length,
      apiUsersBreakdown,
      recentLogs: formattedLogs,
    };
  });
