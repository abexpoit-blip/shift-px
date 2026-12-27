import { createFileRoute } from "@tanstack/react-router";
import { redisGet, redisGetDel, redisSet, redisAutoBlockIp, redisRecordBotSignalForAsn } from "@/lib/redis-cache.server";

export interface BridgeTokenPayload {
  u: string;
  uaPrefix: string;
  mob: boolean;
  setCookie: boolean;
  ip?: string;
  asn?: string;
}

const BAD_GPU_RE =
  /swiftshader|llvmpipe|lavapipe|softpipe|virtualbox|vmware|qemu|parallels|goldfish|ranchu|virgl|android emulator|bluestacks|genymotion|mesa|swrast|basic render/i;
const BAD_UA_RE =
  /headless|phantom|puppeteer|playwright|selenium|webdriver|facebookexternalhit|meta-external|facebot|google-read-aloud|adsbot|lighthouse/i;

function getTranslateCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin") || "";
  if (/^https:\/\/[a-z0-9-]+\.translate\.goog$/i.test(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      Vary: "Origin",
    };
  }
  return {};
}

function jsonNoStore(data: unknown, headersInit?: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      ...headersInit,
    },
  });
}

function dbgTrFail(request: Request, reason: string) {
  const origin = request.headers.get("origin") || "";
  if (origin.includes("translate.goog")) {
    console.warn(`[api.v tr_fail] reason=${reason} ua=${(request.headers.get("user-agent") || "").slice(0, 90)}`);
  }
}

function learnBot(payload: BridgeTokenPayload, reason: string) {
  if (payload.ip) redisAutoBlockIp(payload.ip, reason);
  if (payload.asn) redisRecordBotSignalForAsn(payload.asn);
}

export const Route = createFileRoute("/api/v")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => {
        return new Response(null, {
          status: 204,
          headers: {
            ...getTranslateCorsHeaders(request),
            "Access-Control-Max-Age": "86400",
          },
        });
      },
      POST: async ({ request }) => {
        const corsHeaders = getTranslateCorsHeaders(request);
        try {
          const ua = request.headers.get("user-agent") || "";
          const secChUa = request.headers.get("sec-ch-ua") || "";
          if (!ua || BAD_UA_RE.test(ua) || BAD_UA_RE.test(secChUa)) {
            dbgTrFail(request, "bad_ua");
            return jsonNoStore({ ok: false }, corsHeaders);
          }

          let body: any = null;
          try {
            body = await request.json();
          } catch {
            return jsonNoStore({ ok: false }, corsHeaders);
          }

          const token = typeof body?.t === "string" ? body.t.trim() : "";
          if (!/^[a-f0-9]{24,48}$/i.test(token)) {
            dbgTrFail(request, "bad_token");
            return jsonNoStore({ ok: false }, corsHeaders);
          }

          const isTranslateOrigin = (request.headers.get("origin") || "").includes("translate.goog");
          // Atomic single-use consume for direct traffic; 15s grace window for translate.goog double-fire/bfcache
          const payload = isTranslateOrigin
            ? await redisGet<BridgeTokenPayload>(`btk:${token}`)
            : await redisGetDel<BridgeTokenPayload>(`btk:${token}`);
          if (!payload || typeof payload.u !== "string" || payload.u.length < 8) {
            dbgTrFail(request, "btk_miss_or_expired");
            return jsonNoStore({ ok: false }, corsHeaders);
          }
          if (isTranslateOrigin) {
            void redisSet(`btk:${token}`, payload, 15_000);
          }

          // Verify device class consistency without banning shared CGNAT mobile IPs on minor WebView UA shifts
          const reqIsMob = /mobile|android|iphone|ipad/i.test(ua);
          if (reqIsMob !== Boolean(payload.mob)) {
            dbgTrFail(request, "ua_device_flip");
            learnBot(payload, "ua-device-flip");
            return jsonNoStore({ ok: false }, corsHeaders);
          }

          // Server-side hardware verification + self-learning auto-ban
          if (body.w === true) {
            dbgTrFail(request, "hw_webdriver");
            learnBot(payload, "hw-webdriver");
            return jsonNoStore({ ok: false }, corsHeaders);
          }
          const gpu = typeof body.g === "string" ? body.g : "";
          if (gpu && BAD_GPU_RE.test(gpu)) {
            dbgTrFail(request, "hw_bad_gpu");
            learnBot(payload, "hw-bad-gpu");
            return jsonNoStore({ ok: false }, corsHeaders);
          }
          const sw = Number(body.sw || 0);
          const sh = Number(body.sh || 0);
          if (sw <= 0 || sh <= 0) {
            dbgTrFail(request, "hw_zero_screen");
            learnBot(payload, "hw-zero-screen");
            return jsonNoStore({ ok: false }, corsHeaders);
          }
          if (payload.mob) {
            const tp = Number(body.m || 0);
            if (tp <= 0 && body.ts !== true) {
              dbgTrFail(request, "hw_no_touch");
              learnBot(payload, "hw-no-touch");
              return jsonNoStore({ ok: false }, corsHeaders);
            }
          }

          const proto = (request.headers.get("x-forwarded-proto") || "https").split(",")[0].trim();
          const headers: Record<string, string> = { ...corsHeaders };
          if (payload.setCookie) {
            headers["Set-Cookie"] =
              `__px_h=1; Max-Age=21600; Path=/; SameSite=Lax${proto === "https" ? "; Secure" : ""}`;
          }

          return jsonNoStore({ ok: true, u: payload.u }, headers);
        } catch {
          return jsonNoStore({ ok: false }, corsHeaders);
        }
      },
    },
  },
});
