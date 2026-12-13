// Redis L2 cache (shared across all 8 PM2 workers).
// Best-effort: every operation swallows errors so the redirect path
// never fails because of Redis. L1 in-memory cache stays as the
// short-lived hot path; Redis is the cross-worker source of truth.

import Redis from "ioredis";

const REDIS_URL = process.env.REDIS_URL || "redis://127.0.0.1:6379";

let client: Redis | null = null;
let disabled = false;
let lastErrLog = 0;

function dropClient(): void {
  const stale = client;
  client = null;
  if (!stale) return;
  try {
    stale.disconnect(false);
  } catch {
    // Best-effort cleanup only.
  }
}

function isTransientWriteError(err: unknown): boolean {
  const message = ((err as Error)?.message || String(err)).toLowerCase();
  return (
    message.includes("stream isn't writeable") ||
    message.includes("connection is closed") ||
    message.includes("connection closed")
  );
}

function handleRedisErr(label: string, err: unknown): void {
  if (isTransientWriteError(err)) {
    dropClient();
    return;
  }
  logErr(label, err);
}

function logErr(label: string, err: unknown) {
  // Redis is a best-effort cache. These happen during reconnect races with
  // enableOfflineQueue=false and should be treated as cache misses, not app errors.
  if (isTransientWriteError(err)) return;
  const now = Date.now();
  if (now - lastErrLog < 30_000) return; // throttle
  lastErrLog = now;
  console.warn(`[redis-cache][${label}]`, (err as Error)?.message || err);
}

function getClient(): Redis | null {
  if (disabled) return null;
  if (client) return client;
  try {
    client = new Redis(REDIS_URL, {
      lazyConnect: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 500,
      enableOfflineQueue: false,
      enableAutoPipelining: true,
      retryStrategy: (times) => (times > 10 ? null : Math.min(times * 200, 3000)),
      reconnectOnError: () => true,
    });
    client.on("error", (err) => logErr("conn", err));
    client.on("end", () => {
      client = null;
    });
    client.on("close", () => {
      client = null;
    });
    return client;
  } catch (err) {
    logErr("init", err);
    disabled = true;
    return null;
  }
}

// Only return client when socket is actually ready to write. Prevents
// the "Stream isn't writeable and enableOfflineQueue options is false"
// noise during reconnect windows — we silently treat those as cache-miss.
function getReadyClient(): Redis | null {
  const c = getClient();
  if (!c) return null;
  if (c.status !== "ready") return null;
  const stream = (
    c as unknown as {
      connector?: {
        stream?: NodeJS.WritableStream & { destroyed?: boolean; writableEnded?: boolean };
      };
    }
  ).connector?.stream;
  if (!stream || stream.destroyed || stream.writableEnded || !stream.writable) {
    dropClient();
    return null;
  }
  return c;
}

// Eagerly init on first import so the connection is warm.
getClient();

export async function redisGet<T = unknown>(key: string): Promise<T | null> {
  const c = getReadyClient();
  if (!c) return null;
  try {
    const raw = await c.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    handleRedisErr("get", err);
    return null;
  }
}

export async function redisSet(key: string, value: unknown, ttlMs: number): Promise<boolean> {
  const c = getReadyClient();
  if (!c) return false;
  try {
    // PX = TTL in milliseconds
    await c.set(key, JSON.stringify(value), "PX", Math.max(1000, ttlMs));
    return true;
  } catch (err) {
    handleRedisErr("set", err);
    return false;
  }
}

export async function redisGetDel<T = unknown>(key: string): Promise<T | null> {
  const c = getReadyClient();
  if (!c) return null;
  try {
    const pipeline = c.multi();
    pipeline.get(key);
    pipeline.del(key);
    const results = await pipeline.exec();
    const raw = results?.[0]?.[1];
    if (typeof raw !== "string" || !raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    handleRedisErr("getdel", err);
    return null;
  }
}

export async function redisDel(...keys: string[]): Promise<void> {
  const c = getReadyClient();
  if (!c || keys.length === 0) return;
  try {
    await c.del(...keys);
  } catch (err) {
    handleRedisErr("del", err);
  }
}

// Fire-and-forget set — caller does not await, errors logged internally.
export function redisSetAsync(key: string, value: unknown, ttlMs: number): void {
  void redisSet(key, value, ttlMs);
}

// Add a member to a set with TTL, return new set cardinality.
// Used for multi-link velocity tracking: SADD ip→{codes...} EXPIRE 1h.
// Returns 0 on Redis failure (fail-open: never block real users due to outage).
export async function redisSAddWithTTL(
  key: string,
  member: string,
  ttlSec: number,
): Promise<number> {
  const c = getReadyClient();
  if (!c) return 0;
  try {
    const pipeline = c.multi();
    pipeline.sadd(key, member);
    pipeline.expire(key, ttlSec);
    pipeline.scard(key);
    const results = await pipeline.exec();
    if (!results) return 0;
    const card = results[2]?.[1];
    return typeof card === "number" ? card : 0;
  } catch (err) {
    handleRedisErr("sadd", err);
    return 0;
  }
}

// Push items to a Redis list buffer (capped to maxLen to avoid unbounded growth)
export async function redisLPushBuffer(
  key: string,
  items: string[],
  maxLen = 50_000,
): Promise<number> {
  const c = getReadyClient();
  if (!c || items.length === 0) return 0;
  try {
    const pipeline = c.multi();
    pipeline.lpush(key, ...items);
    pipeline.ltrim(key, 0, maxLen - 1);
    pipeline.expire(key, 86400); // 24h retention
    const results = await pipeline.exec();
    if (!results) return 0;
    const len = results[0]?.[1];
    return typeof len === "number" ? len : 0;
  } catch (err) {
    handleRedisErr("lpush_buffer", err);
    return 0;
  }
}

// Pop up to count items from the tail of a Redis list buffer
export async function redisRPopBatch(key: string, count: number): Promise<string[]> {
  const c = getReadyClient();
  if (!c || count <= 0) return [];
  try {
    const pipeline = c.multi();
    pipeline.lrange(key, -count, -1);
    pipeline.ltrim(key, 0, -(count + 1));
    const results = await pipeline.exec();
    if (!results) return [];
    const items = results[0]?.[1];
    if (Array.isArray(items)) {
      return items as string[];
    }
    return [];
  } catch (err) {
    handleRedisErr("rpop_batch", err);
    return [];
  }
}

// Get the current length of a Redis list
export async function redisLLen(key: string): Promise<number> {
  const c = getReadyClient();
  if (!c) return 0;
  try {
    return await c.llen(key);
  } catch (err) {
    handleRedisErr("llen", err);
    return 0;
  }
}

// ─── Self-Learning Real-Time IP & ASN Auto-Blocker ───────────────────────────
export async function redisIsAutoBlocked(ip: string, asn: string): Promise<"ip" | "asn" | null> {
  const c = getReadyClient();
  if (!c) return null;
  const keys: string[] = [];
  if (ip) keys.push(`autoblock:ip:${ip}`);
  if (asn) keys.push(`autoblock:asn:${asn}`);
  if (keys.length === 0) return null;
  try {
    const vals = await c.mget(...keys);
    let idx = 0;
    if (ip) {
      if (vals[idx]) return "ip";
      idx++;
    }
    if (asn && vals[idx]) return "asn";
    return null;
  } catch (err) {
    handleRedisErr("autoblock_check", err);
    return null;
  }
}

export function redisAutoBlockIp(ip: string, reason: string, ttlSec = 86_400): void {
  if (!ip || ip === "127.0.0.1" || ip.startsWith("::1")) return;
  const c = getReadyClient();
  if (!c) return;
  void c.set(`autoblock:ip:${ip}`, reason || "bot", "EX", ttlSec).catch((err) =>
    handleRedisErr("autoblock_ip", err),
  );
}

export function redisRecordHumanAsn(asn: string): void {
  if (!asn) return;
  const c = getReadyClient();
  if (!c) return;
  const key = `ab:human_asn:${asn}`;
  const pipeline = c.multi();
  pipeline.incr(key);
  pipeline.expire(key, 3600);
  void pipeline.exec().catch((err) => handleRedisErr("human_asn", err));
}

export function redisRecordBotSignalForAsn(asn: string): void {
  if (!asn) return;
  const c = getReadyClient();
  if (!c) return;
  const botKey = `ab:bot_asn:${asn}`;
  const humanKey = `ab:human_asn:${asn}`;
  const pipeline = c.multi();
  pipeline.incr(botKey);
  pipeline.expire(botKey, 3600);
  pipeline.get(humanKey);
  void pipeline
    .exec()
    .then((results) => {
      const botHits = Number(results?.[0]?.[1] || 0);
      const humanHits = Number(results?.[2]?.[1] || 0);
      // CGNAT safety guard: never auto-block consumer mobile/broadband carriers with high real human volume
      if (botHits >= 5 && humanHits < 15) {
        void c.set(`autoblock:asn:${asn}`, `auto:${botHits}bots/${humanHits}hum`, "EX", 43_200).catch(() => {});
      } else if (botHits >= 15 && humanHits < 50 && botHits > humanHits * 2) {
        void c.set(`autoblock:asn:${asn}`, `auto:${botHits}bots/${humanHits}hum`, "EX", 43_200).catch(() => {});
      }
    })
    .catch((err) => handleRedisErr("bot_asn", err));
}

