import { timingSafeEqual } from "node:crypto";

/**
 * Access gate for owner Console UI and admin APIs (`/api/boards`, `/api/channels`,
 * `/api/hosts`, `/api/defaults`, `/api/iap/invites`, `/api/iap/identities`).
 *
 * Modes:
 *  1. `CONSOLE_ACCESS_TOKEN` set: requires `Authorization: Bearer <token>` or
 *     the `scout_console_token` HttpOnly cookie (explicit self-hosted login gate).
 *  2. `SVB_VERCEL_SSO=1` (default for `svb deploy` on Vercel):
 *     - Human browser users sign in natively via Vercel Authentication (`_vercel_jwt`
 *       cookie set by Vercel's edge, zero extra console token prompt).
 *     - Owner CLI calls authenticate via `Authorization: Bearer <SVB_ADMIN_TOKEN>`.
 *     - Requests carrying `x-vercel-protection-bypass` (used by guest machines and
 *       assistants to reach `/api/iap/join`, `/api/iap/board`, `/api/mcp`) are
 *       strictly blocked from owner routes unless `SVB_ADMIN_TOKEN` is also valid.
 *  3. Local dev (neither set): open on localhost.
 */

const COOKIE_NAME = "scout_console_token";

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function readCookie(cookieHeader, name) {
  for (const part of String(cookieHeader || "").split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return "";
}

function hasAutomationBypass(req) {
  if (req?.headers?.["x-vercel-protection-bypass"]) return true;
  if (req?.headers?.["x-vercel-set-bypass-cookie"]) return true;
  try {
    const u = new URL(req?.url || "/", "http://localhost");
    if (u.searchParams.has("x-vercel-protection-bypass") || u.searchParams.has("x-vercel-set-bypass-cookie")) {
      return true;
    }
  } catch {
    // ignore malformed url
  }
  return false;
}

function isBypassJwtCookie(jwtValue) {
  try {
    const seg = String(jwtValue || "").split(".")[1];
    if (!seg) return false;
    const payload = JSON.parse(Buffer.from(seg, "base64url").toString("utf8"));
    // Vercel SSO cookies carry a user identity (`sub` / `email` / `user_id` / `aud` sso);
    // automation bypass cookies lack a human subject or explicitly mark bypass.
    if (payload?.bypass || payload?.type === "bypass") return true;
    return false;
  } catch {
    return false;
  }
}

export function isAuthConfigured(env = process.env) {
  return Boolean(env.CONSOLE_ACCESS_TOKEN?.trim());
}

export function isAuthorized(req, env = process.env) {
  const authHeader = String(req?.headers?.authorization || "");
  const bearer = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";

  const adminToken = env.SVB_ADMIN_TOKEN?.trim();
  if (adminToken && bearer && safeEqual(bearer, adminToken)) {
    return true;
  }

  const consoleToken = env.CONSOLE_ACCESS_TOKEN?.trim();
  if (consoleToken) {
    if (bearer && safeEqual(bearer, consoleToken)) return true;
    const cookieToken = readCookie(req?.headers?.cookie, COOKIE_NAME);
    if (cookieToken && safeEqual(cookieToken, consoleToken)) return true;
    return false;
  }

  if (env.SVB_VERCEL_SSO === "1") {
    // Never let a guest holding the automation bypass secret reach owner routes.
    if (hasAutomationBypass(req)) return false;
    if (env.VERCEL === "1") {
      const vercelJwt = readCookie(req?.headers?.cookie, "_vercel_jwt");
      if (!vercelJwt || isBypassJwtCookie(vercelJwt)) return false;
    }
    return true;
  }

  return true;
}

export function tokenCookieHeader(token, secure = true) {
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}; Max-Age=2592000`;
}
