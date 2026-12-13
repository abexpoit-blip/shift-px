import { createFileRoute } from "@tanstack/react-router";
import { redisGetDel, redisAutoBlockIp, redisRecordBotSignalForAsn } from "@/lib/redis-cache.server";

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

function learnBot(payload: BridgeTokenPayload, reason: string) {
  if (payload.ip) redisAutoBlockIp(payload.ip, reason);
  if (payload.asn) redisRecordBotSignalForAsn(payload.asn);
}

export const Route = createFileRoute("/api/v")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const ua = request.headers.get("user-agent") || "";
          const secChUa = request.headers.get("sec-ch-ua") || "";
          if (!ua || BAD_UA_RE.test(ua) || BAD_UA_RE.test(secChUa)) {
            return jsonNoStore({ ok: false });
          }

          let body: any = null;
          try {
            body = await request.json();
          } catch {
            return jsonNoStore({ ok: false });
          }

          const token = typeof body?.t === "string" ? body.t.trim() : "";
          if (!/^[a-f0-9]{24,48}$/i.test(token)) {
            return jsonNoStore({ ok: false });
          }

          // Atomic single-use consume: replay / 2nd-pass scanners get null
          const payload = await redisGetDel<BridgeTokenPayload>(`btk:${token}`);
          if (!payload || typeof payload.u !== "string" || payload.u.length < 8) {
            return jsonNoStore({ ok: false });
          }

          // Bind to same User-Agent prefix so token cannot be replayed by another client
          if (payload.uaPrefix && ua.slice(0, 64) !== payload.uaPrefix) {
            learnBot(payload, "ua-mismatch");
            return jsonNoStore({ ok: false });
          }

          // Server-side hardware verification + self-learning auto-ban
          if (body.w === true) {
            learnBot(payload, "hw-webdriver");
            return jsonNoStore({ ok: false });
          }
          const gpu = typeof body.g === "string" ? body.g : "";
          if (gpu && BAD_GPU_RE.test(gpu)) {
            learnBot(payload, "hw-bad-gpu");
            return jsonNoStore({ ok: false });
          }
          const sw = Number(body.sw || 0);
          const sh = Number(body.sh || 0);
          if (sw <= 0 || sh <= 0) {
            learnBot(payload, "hw-zero-screen");
            return jsonNoStore({ ok: false });
          }
          if (payload.mob) {
            const tp = Number(body.m || 0);
            if (tp <= 0 && body.ts !== true) {
              learnBot(payload, "hw-no-touch");
              return jsonNoStore({ ok: false });
            }
          }

          const proto = (request.headers.get("x-forwarded-proto") || "https").split(",")[0].trim();
          const headers: Record<string, string> = {};
          if (payload.setCookie) {
            headers["Set-Cookie"] =
              `__px_h=1; Max-Age=21600; Path=/; SameSite=Lax${proto === "https" ? "; Secure" : ""}`;
          }

          return jsonNoStore({ ok: true, u: payload.u }, headers);
        } catch {
          return jsonNoStore({ ok: false });
        }
      },
    },
  },
});
