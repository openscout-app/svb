/**
 * Self-serve RFC 9449 DPoP (Demonstrating Proof-of-Possession) Identity-Aware
 * Proxy for SVB, with a clean `TokenFederationAdapter` escalation boundary.
 *
 * Open-source SVB ships `local-dpop` out of the box:
 *  - Every Mac or Linux VM holds its own Ed25519 keypair (never leaves the host).
 *  - Hosts prove possession on every request with an RFC 9449 `DPoP` JWT header
 *    (`typ: "dpop+jwt"`, `alg: "EdDSA"`, `htm`, `htu`, `jti`, optional `ath`).
 *  - SVB issues short-lived (10m) sender-constrained `DPoP` access tokens bound
 *    to that host's JWK thumbprint (`cnf.jkt`) and scoped to allowed agents,
 *    boards, and channels. Stolen tokens are useless on any other machine.
 *
 * Escalation to hosted Cloud IAM federation (GCP Workload Identity Federation,
 * AWS STS, Azure Entra):
 *  - Configure `SVB_FEDERATION_HOOK_URL` (plus optional `SVB_FEDERATION_HOOK_SECRET`)
 *    to point at hosted OpenScout / SVB Cloud. The exact same enrolled host
 *    identities and DPoP proofs escalate seamlessly to cloud federation without
 *    changing a single line on the host machines.
 */
import {
  createHash,
  createHmac,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign as cryptoSign,
  timingSafeEqual,
  verify as cryptoVerify,
} from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const DEFAULT_TOKEN_TTL_SECONDS = 600; // 10 minutes
export const MAX_TOKEN_TTL_SECONDS = 900;     // 15 minutes
export const DEFAULT_INVITE_TTL_SECONDS = 600; // 10 minutes
export const MAX_INVITE_TTL_SECONDS = 3600;    // 60 minutes
export const DEFAULT_REQUEST_TTL_SECONDS = 900; // 15 minutes
export const MAX_REQUEST_TTL_SECONDS = 3600;    // 60 minutes
export const MAX_DPOP_AGE_SECONDS = 120;      // 2 minutes
export const CLOCK_SKEW_SECONDS = 30;
const INVITE_FAILURE_WINDOW_MS = 5 * 60 * 1000;
const MAX_INVITE_FAILURES = 10;
const REQUEST_CREATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_REQUEST_CREATES = 20;

const HOST_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,127}$/i;
const AGENT_NAME_RE = /^[a-z0-9][a-z0-9._:-]{0,127}$/i;
const SHORT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars, no 0/O/1/I/l

export function generateShortCode() {
  const bytes = randomBytes(8);
  let raw = "";
  for (let i = 0; i < 8; i++) {
    raw += SHORT_CODE_ALPHABET[bytes[i] & 31];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export function normalizeInviteCode(raw) {
  return String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function buildDefaultCan(channels = []) {
  if (Array.isArray(channels) && channels.length > 0) {
    return channels.map((ch) => `${ch}=read,post,react,label`).join(";");
  }
  return "*=read,post,react,label;scout/control=";
}

function b64urlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), "utf8");
  return buf.toString("base64url");
}

function b64urlDecodeJson(segment) {
  try {
    return JSON.parse(Buffer.from(String(segment), "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function normalizeHttpUri(rawUrl) {
  const u = new URL(String(rawUrl));
  return `${u.origin}${u.pathname}`;
}

export function sha256Base64Url(value) {
  return createHash("sha256").update(String(value), "utf8").digest("base64url");
}

/**
 * Keyed HMAC-SHA256 digest (prevents offline brute-force of short codes or
 * guest secrets even if the board's `scout/control` record is read).
 */
export function hmacBase64Url(value, secret) {
  return createHmac("sha256", String(secret)).update(String(value), "utf8").digest("base64url");
}

/**
 * RFC 7638 JWK Thumbprint (SHA-256, base64url).
 */
export function jwkThumbprint(jwk) {
  if (!jwk || typeof jwk !== "object") throw new Error("Invalid JWK");
  if (jwk.kty === "OKP" && jwk.crv === "Ed25519" && typeof jwk.x === "string") {
    return sha256Base64Url(JSON.stringify({ crv: jwk.crv, kty: "OKP", x: jwk.x }));
  }
  throw new Error(`Unsupported JWK for DPoP: expected Ed25519 OKP, got ${jwk.kty}/${jwk.crv}`);
}

export function generateHostKeyPair() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const privJwk = privateKey.export({ format: "jwk" });
  const pubJwk = publicKey.export({ format: "jwk" });
  const thumbprint = jwkThumbprint(pubJwk);
  const kid = thumbprint.slice(0, 16);
  return {
    kid,
    thumbprint,
    privateJwk: { kty: "OKP", crv: "Ed25519", x: privJwk.x, d: privJwk.d, kid, alg: "EdDSA", use: "sig" },
    publicJwk: { kty: "OKP", crv: "Ed25519", x: pubJwk.x, kid, alg: "EdDSA", use: "sig" },
  };
}

let cachedDevSigningSecret = null;

export function resetDevIapState() {
  cachedDevSigningSecret = null;
  globalRegistryState.hosts.clear();
  globalRegistryState.invites.clear();
  globalRegistryState.failures.length = 0;
  globalRegistryState.loadedFrom = null;
  globalReplayCache.clear();
}

export function loadDpopSigningSecret(env = process.env) {
  const explicit = env.SVB_DPOP_SIGNING_SECRET?.trim() || env.CONSOLE_ACCESS_TOKEN?.trim();
  if (explicit) return explicit;
  if (env.VERCEL === "1" && env.SVB_ALLOW_EPHEMERAL_SECRET !== "1") {
    throw Object.assign(
      new Error("SVB_DPOP_SIGNING_SECRET is required in production to sign self-serve DPoP tokens."),
      { status: 503 },
    );
  }
  if (!cachedDevSigningSecret) {
    cachedDevSigningSecret = randomBytes(32).toString("base64url");
  }
  return cachedDevSigningSecret;
}

export function resolveRequestOrigin(req, env = process.env) {
  const explicit = env.SVB_PUBLIC_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  if (env.VERCEL_PROJECT_PRODUCTION_URL?.trim()) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  if (env.VERCEL_URL?.trim()) {
    return `https://${env.VERCEL_URL.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  const proto = String(req?.headers?.["x-forwarded-proto"] || "http").split(",")[0].trim();
  const host = String(req?.headers?.["x-forwarded-host"] || req?.headers?.host || "127.0.0.1:43220").split(",")[0].trim();
  return `${proto}://${host}`;
}

export function resolveRequestUrl(req, env = process.env) {
  const origin = resolveRequestOrigin(req, env);
  const path = new URL(req?.url || "/", origin).pathname;
  return `${origin}${path}`;
}

/**
 * Signs an RFC 9449 DPoP proof JWT (`typ: "dpop+jwt"`, `alg: "EdDSA"`).
 */
export function signDpopProof({
  method,
  url,
  privateKeyJwk,
  accessToken = "",
  nonce = "",
  nowSec = Math.floor(Date.now() / 1000),
  jti = randomUUID(),
}) {
  const publicJwk = {
    kty: "OKP",
    crv: "Ed25519",
    x: privateKeyJwk.x,
  };
  const header = {
    typ: "dpop+jwt",
    alg: "EdDSA",
    jwk: publicJwk,
  };
  const payload = {
    jti,
    htm: String(method || "POST").toUpperCase(),
    htu: normalizeHttpUri(url),
    iat: nowSec,
    ...(accessToken ? { ath: sha256Base64Url(accessToken) } : {}),
    ...(nonce ? { nonce } : {}),
  };
  const signingInput = `${b64urlEncode(JSON.stringify(header))}.${b64urlEncode(JSON.stringify(payload))}`;
  const keyObj = createPrivateKey({ key: privateKeyJwk, format: "jwk" });
  const sig = cryptoSign(null, Buffer.from(signingInput, "utf8"), keyObj);
  return `${signingInput}.${b64urlEncode(sig)}`;
}

const globalReplayCache = new Map();

function pruneReplayCache(cache, nowSec) {
  for (const [key, exp] of cache.entries()) {
    if (exp <= nowSec) cache.delete(key);
  }
}

/**
 * Verifies an RFC 9449 DPoP proof JWT (signature, `htm`, `htu`, `ath`, clock, replay).
 */
export function verifyDpopProof({
  proof,
  expectedMethod,
  expectedUrl,
  expectedThumbprint = "",
  expectedAccessToken = "",
  replayCache = globalReplayCache,
  nowSec = Math.floor(Date.now() / 1000),
}) {
  const parts = String(proof || "").split(".");
  if (parts.length !== 3) {
    throw Object.assign(new Error("Missing or malformed DPoP proof header."), { status: 401 });
  }
  const [hSeg, pSeg, sSeg] = parts;
  const header = b64urlDecodeJson(hSeg);
  const payload = b64urlDecodeJson(pSeg);
  if (!header || !payload) {
    throw Object.assign(new Error("Unreadable DPoP proof JWT."), { status: 401 });
  }
  if (header.typ !== "dpop+jwt") {
    throw Object.assign(new Error(`Invalid DPoP typ: ${header.typ}`), { status: 401 });
  }
  if (header.alg !== "EdDSA") {
    throw Object.assign(new Error(`Unsupported DPoP alg: ${header.alg}`), { status: 401 });
  }
  const jwk = header.jwk;
  if (!jwk || jwk.kty !== "OKP" || jwk.crv !== "Ed25519" || typeof jwk.x !== "string" || jwk.d) {
    throw Object.assign(new Error("DPoP header jwk must be a public Ed25519 JWK."), { status: 401 });
  }

  const thumbprint = jwkThumbprint(jwk);
  if (expectedThumbprint && thumbprint !== expectedThumbprint) {
    throw Object.assign(new Error("DPoP proof key does not match enrolled or bound host key."), { status: 401 });
  }

  const pubKey = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: jwk.x }, format: "jwk" });
  const validSig = cryptoVerify(
    null,
    Buffer.from(`${hSeg}.${pSeg}`, "utf8"),
    pubKey,
    Buffer.from(sSeg, "base64url"),
  );
  if (!validSig) {
    throw Object.assign(new Error("Invalid Ed25519 signature on DPoP proof."), { status: 401 });
  }

  if (String(payload.htm || "").toUpperCase() !== String(expectedMethod || "").toUpperCase()) {
    throw Object.assign(new Error(`DPoP htm mismatch (expected ${expectedMethod}).`), { status: 401 });
  }
  if (normalizeHttpUri(payload.htu) !== normalizeHttpUri(expectedUrl)) {
    throw Object.assign(new Error(`DPoP htu mismatch (expected ${normalizeHttpUri(expectedUrl)}).`), { status: 401 });
  }
  if (typeof payload.iat !== "number") {
    throw Object.assign(new Error("DPoP proof missing iat."), { status: 401 });
  }
  if (nowSec - payload.iat > MAX_DPOP_AGE_SECONDS || payload.iat - nowSec > CLOCK_SKEW_SECONDS) {
    throw Object.assign(new Error("DPoP proof expired or clock skewed."), { status: 401 });
  }
  if (typeof payload.jti !== "string" || payload.jti.length < 8) {
    throw Object.assign(new Error("DPoP proof must carry a unique jti."), { status: 401 });
  }

  if (expectedAccessToken) {
    const expectedAth = sha256Base64Url(expectedAccessToken);
    if (payload.ath !== expectedAth) {
      throw Object.assign(new Error("DPoP proof ath does not match presented access token."), { status: 401 });
    }
  }

  pruneReplayCache(replayCache, nowSec);
  const replayKey = `${thumbprint}:${payload.jti}`;
  if (replayCache.has(replayKey)) {
    throw Object.assign(new Error("DPoP proof replay detected."), { status: 401 });
  }
  replayCache.set(replayKey, nowSec + MAX_DPOP_AGE_SECONDS + CLOCK_SKEW_SECONDS);

  return { header, payload, thumbprint };
}

function sanitizeWebhookUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    throw Object.assign(new Error("webhookUrl must be a valid URL."), { status: 400 });
  }
  const isLocal = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if (parsed.protocol !== "https:" && !isLocal) {
    throw Object.assign(new Error("webhookUrl must use https:// (except localhost in local tests)."), { status: 400 });
  }
  if (parsed.username || parsed.password) {
    throw Object.assign(new Error("webhookUrl must not embed credentials."), { status: 400 });
  }
  return parsed.toString();
}

function normalizeHostRecord(raw) {
  const host = String(raw?.host || "").trim();
  if (!HOST_NAME_RE.test(host)) {
    throw Object.assign(new Error("Valid host name is required (letters, digits, ., _, -)."), { status: 400 });
  }
  const kind = raw?.kind === "assistant" ? "assistant" : "dpop";
  let publicKeyJwk = null;
  let thumbprint = "";
  if (kind === "dpop") {
    const pub = raw?.publicKeyJwk;
    if (!pub || pub.kty !== "OKP" || pub.crv !== "Ed25519" || typeof pub.x !== "string" || !pub.x) {
      throw Object.assign(new Error("publicKeyJwk must be an Ed25519 public JWK ({ kty: 'OKP', crv: 'Ed25519', x })."), { status: 400 });
    }
    thumbprint = jwkThumbprint(pub);
    publicKeyJwk = {
      kty: "OKP",
      crv: "Ed25519",
      x: pub.x,
      kid: typeof pub.kid === "string" && pub.kid ? pub.kid : thumbprint.slice(0, 16),
      alg: "EdDSA",
      use: "sig",
    };
  }
  const cleanList = (v) =>
    Array.isArray(v) ? [...new Set(v.map((s) => String(s || "").trim()).filter(Boolean))] : [];

  const allowedChannels = cleanList(raw.allowedChannels ?? raw.channels);
  const can = typeof raw.can === "string" && raw.can.trim()
    ? raw.can.trim()
    : buildDefaultCan(allowedChannels);
  const webhookUrl = raw.webhookUrl ? sanitizeWebhookUrl(raw.webhookUrl) : "";

  return {
    host,
    kind,
    publicKeyJwk,
    thumbprint,
    ...(typeof raw.secretHash === "string" && raw.secretHash ? { secretHash: raw.secretHash } : {}),
    ...(webhookUrl ? { webhookUrl } : {}),
    allowedAgents: cleanList(raw.allowedAgents ?? raw.agents),
    allowedBoards: cleanList(raw.allowedBoards ?? raw.boards),
    allowedChannels,
    can,
    operatorPrincipal: String(raw.operatorPrincipal || "operator").trim(),
    revoked: Boolean(raw.revoked),
    enrolledAt: raw.enrolledAt || new Date().toISOString(),
    revokedAt: raw.revoked ? (raw.revokedAt || new Date().toISOString()) : null,
  };
}

function summarizeInvite(inv, nowMs = Date.now()) {
  const expiresAtMs = Date.parse(inv.expiresAt);
  const expired = Number.isFinite(expiresAtMs) ? nowMs >= expiresAtMs : false;
  return {
    id: inv.id,
    agent: inv.agent,
    host: inv.host || null,
    boards: inv.boards,
    channels: inv.channels,
    can: inv.can,
    operatorPrincipal: inv.operatorPrincipal,
    createdAt: inv.createdAt,
    expiresAt: inv.expiresAt,
    used: Boolean(inv.used),
    usedAt: inv.usedAt || null,
    usedByHost: inv.usedByHost || null,
    revoked: Boolean(inv.revoked),
    expired,
    status: inv.revoked ? "revoked" : inv.used ? "used" : expired ? "expired" : "pending",
  };
}

function summarizeJoinRequest(req, nowMs = Date.now()) {
  const expiresAtMs = Date.parse(req.expiresAt);
  const expired = Number.isFinite(expiresAtMs) ? nowMs >= expiresAtMs : false;
  const effectiveStatus = req.status === "pending" && expired ? "expired" : req.status;
  return {
    id: req.id,
    userCode: req.userCode,
    kind: req.kind,
    agent: req.agent,
    host: req.host,
    boards: req.boards,
    channels: req.channels,
    can: req.can,
    ...(req.webhookUrl ? { webhookUrl: req.webhookUrl } : {}),
    ...(req.note ? { note: req.note } : {}),
    status: effectiveStatus,
    expired,
    createdAt: req.createdAt,
    expiresAt: req.expiresAt,
    decidedAt: req.decidedAt || null,
    decidedBy: req.decidedBy || null,
    enrolledHost: req.enrolledHost || null,
  };
}

function makeRegistryOps(hosts, invites, requests, failures, requestCreates, persist, hashKey = "") {
  const cleanList = (v) =>
    Array.isArray(v) ? [...new Set(v.map((s) => String(s || "").trim()).filter(Boolean))] : [];
  const hashCode = (normalized) =>
    hashKey ? `hmac:${hmacBase64Url(`invite:${normalized}`, hashKey)}` : sha256Base64Url(normalized);
  const codeMatches = (storedHash, normalized) => {
    if (!storedHash) return false;
    const candidate = storedHash.startsWith("hmac:") && hashKey
      ? `hmac:${hmacBase64Url(`invite:${normalized}`, hashKey)}`
      : sha256Base64Url(normalized);
    const a = Buffer.from(storedHash, "utf8");
    const b = Buffer.from(candidate, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const hashPollToken = (token) =>
    hashKey ? `hmac:${hmacBase64Url(`poll:${token}`, hashKey)}` : sha256Base64Url(token);
  const pollTokenMatches = (storedHash, token) => {
    if (!storedHash || !token) return false;
    const candidate = storedHash.startsWith("hmac:") && hashKey
      ? `hmac:${hmacBase64Url(`poll:${token}`, hashKey)}`
      : sha256Base64Url(token);
    const a = Buffer.from(storedHash, "utf8");
    const b = Buffer.from(candidate, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  };

  return {
    list: () => [...hosts.values()],
    get: (host) => hosts.get(String(host || "").trim()) || null,
    enroll: (recordInput) => {
      const rec = normalizeHostRecord(recordInput);
      hosts.set(rec.host, rec);
      persist();
      return rec;
    },
    revoke: (host) => {
      const key = String(host || "").trim();
      const existing = hosts.get(key);
      if (!existing) throw Object.assign(new Error(`Unknown host: ${key}`), { status: 404 });
      const updated = { ...existing, revoked: true, revokedAt: new Date().toISOString() };
      hosts.set(key, updated);
      persist();
      return updated;
    },
    createInvite: (input = {}, nowMs = Date.now()) => {
      const agent = String(input.agent || "").trim();
      if (!AGENT_NAME_RE.test(agent)) {
        throw Object.assign(new Error("Valid agent name is required for invite (letters, digits, ., _, -, :)."), { status: 400 });
      }
      const hostHint = input.host ? String(input.host).trim() : "";
      if (hostHint && !HOST_NAME_RE.test(hostHint)) {
        throw Object.assign(new Error("Invalid host hint on invite."), { status: 400 });
      }
      const boards = cleanList(input.boards ?? (input.board ? [input.board] : []));
      const channels = cleanList(input.channels);
      const can = typeof input.can === "string" && input.can.trim()
        ? input.can.trim()
        : buildDefaultCan(channels);
      const ttlSeconds = Math.min(
        MAX_INVITE_TTL_SECONDS,
        Math.max(60, Math.round(Number(input.ttlSeconds) || DEFAULT_INVITE_TTL_SECONDS)),
      );
      const code = generateShortCode();
      const codeHash = hashCode(normalizeInviteCode(code));
      const id = `inv_${randomBytes(6).toString("hex")}`;
      const record = {
        id,
        codeHash,
        agent,
        host: hostHint || null,
        boards,
        channels,
        can,
        operatorPrincipal: String(input.operatorPrincipal || "operator").trim(),
        createdAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + ttlSeconds * 1000).toISOString(),
        used: false,
        usedAt: null,
        usedByHost: null,
        revoked: false,
      };
      invites.set(id, record);
      persist();
      return { code, ttlSeconds, invite: summarizeInvite(record, nowMs) };
    },
    listInvites: (nowMs = Date.now()) => [...invites.values()].map((inv) => summarizeInvite(inv, nowMs)),
    revokeInvite: (id, nowMs = Date.now()) => {
      const key = String(id || "").trim();
      const existing = invites.get(key);
      if (!existing) throw Object.assign(new Error(`Unknown invite: ${key}`), { status: 404 });
      const updated = { ...existing, revoked: true };
      invites.set(key, updated);
      persist();
      return summarizeInvite(updated, nowMs);
    },
    exportState: () => ({
      hosts: [...hosts.values()],
      invites: [...invites.values()],
      requests: [...requests.values()],
    }),
    createJoinRequest: (input = {}, nowMs = Date.now()) => {
      const cutoff = nowMs - REQUEST_CREATE_WINDOW_MS;
      while (requestCreates.length > 0 && requestCreates[0] < cutoff) requestCreates.shift();
      if (requestCreates.length >= MAX_REQUEST_CREATES) {
        throw Object.assign(new Error("Too many enrollment requests. Try again in a few minutes."), { status: 429 });
      }
      const agent = String(input.agent || input.name || "").trim();
      if (!AGENT_NAME_RE.test(agent)) {
        throw Object.assign(new Error("Valid agent name is required (letters, digits, ., _, -, :)."), { status: 400 });
      }
      const kind = input.kind === "dpop" || input.publicKeyJwk ? "dpop" : "assistant";
      let publicKeyJwk = null;
      if (kind === "dpop") {
        const pub = input.publicKeyJwk;
        if (!pub || pub.kty !== "OKP" || pub.crv !== "Ed25519" || typeof pub.x !== "string" || !pub.x) {
          throw Object.assign(new Error("publicKeyJwk must be a public Ed25519 JWK for machine join requests."), { status: 400 });
        }
        const thumbprint = jwkThumbprint(pub);
        publicKeyJwk = {
          kty: "OKP",
          crv: "Ed25519",
          x: pub.x,
          kid: typeof pub.kid === "string" && pub.kid ? pub.kid : thumbprint.slice(0, 16),
          alg: "EdDSA",
          use: "sig",
        };
      }
      const defaultHost = kind === "assistant"
        ? `assistant-${agent}-${randomBytes(3).toString("hex")}`
        : `${agent}-${randomBytes(3).toString("hex")}`;
      const rawHost = String(input.host || defaultHost).trim();
      const host = rawHost.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || agent;
      const boards = cleanList(input.boards ?? (input.board ? [input.board] : []));
      const channels = cleanList(input.channels);
      const rawCan = typeof input.can === "string" && input.can.trim()
        ? input.can.trim()
        : buildDefaultCan(channels.length ? channels : ["general"]);
      // Never allow unapproved self-requests to ask for scout/control directly.
      const safeCan = rawCan.includes("scout/control") ? "general=read,post,react,label;scout/control=" : rawCan;
      const webhookUrl = input.webhookUrl ? sanitizeWebhookUrl(input.webhookUrl) : "";
      const note = String(input.note || "").trim().slice(0, 180);
      const ttlSeconds = Math.min(
        MAX_REQUEST_TTL_SECONDS,
        Math.max(120, Math.round(Number(input.ttlSeconds) || DEFAULT_REQUEST_TTL_SECONDS)),
      );
      const id = `req_${randomBytes(8).toString("hex")}`;
      const userCode = generateShortCode();
      const pollToken = `svb_poll_${randomBytes(24).toString("base64url")}`;
      const record = {
        id,
        userCode,
        pollTokenHash: hashPollToken(pollToken),
        kind,
        agent,
        host,
        publicKeyJwk,
        boards,
        channels,
        can: safeCan,
        ...(webhookUrl ? { webhookUrl } : {}),
        ...(note ? { note } : {}),
        status: "pending",
        createdAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + ttlSeconds * 1000).toISOString(),
        decidedAt: null,
        decidedBy: null,
        enrolledHost: null,
      };
      requestCreates.push(nowMs);
      requests.set(id, record);
      persist();
      return {
        requestId: id,
        userCode,
        pollToken,
        ttlSeconds,
        request: summarizeJoinRequest(record, nowMs),
      };
    },
    listJoinRequests: (nowMs = Date.now()) =>
      [...requests.values()]
        .map((r) => summarizeJoinRequest(r, nowMs))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    approveJoinRequest: (input = {}, nowMs = Date.now()) => {
      const id = String(input.id || input.requestId || "").trim();
      const existing = requests.get(id);
      if (!existing) throw Object.assign(new Error(`Unknown join request: ${id}`), { status: 404 });
      if (existing.status === "denied") {
        throw Object.assign(new Error("Join request was already denied."), { status: 409 });
      }
      if (existing.status === "consumed") {
        throw Object.assign(new Error("Join request was already approved and claimed."), { status: 409 });
      }
      if (existing.status === "pending" && nowMs >= Date.parse(existing.expiresAt)) {
        throw Object.assign(new Error("Join request has expired."), { status: 410 });
      }
      const agent = input.agent ? String(input.agent).trim() : existing.agent;
      if (!AGENT_NAME_RE.test(agent)) {
        throw Object.assign(new Error("Valid agent name is required."), { status: 400 });
      }
      const host = input.host
        ? String(input.host).trim().replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || existing.host
        : existing.host;
      const boards = input.boards !== undefined || input.board !== undefined
        ? cleanList(input.boards ?? (input.board ? [input.board] : []))
        : existing.boards;
      const channels = input.channels !== undefined ? cleanList(input.channels) : existing.channels;
      const can = typeof input.can === "string" && input.can.trim() ? input.can.trim() : existing.can;
      const operatorPrincipal = String(input.operatorPrincipal || "operator").trim();

      let enrolledIdentity = null;
      if (existing.kind === "dpop") {
        enrolledIdentity = normalizeHostRecord({
          host,
          kind: "dpop",
          publicKeyJwk: existing.publicKeyJwk,
          ...(existing.webhookUrl ? { webhookUrl: existing.webhookUrl } : {}),
          allowedAgents: [agent],
          allowedBoards: boards,
          allowedChannels: channels,
          can,
          operatorPrincipal,
        });
        hosts.set(enrolledIdentity.host, enrolledIdentity);
      }

      const updated = {
        ...existing,
        agent,
        host,
        boards,
        channels,
        can,
        status: "approved",
        decidedAt: new Date(nowMs).toISOString(),
        decidedBy: operatorPrincipal,
        enrolledHost: host,
      };
      requests.set(id, updated);
      persist();
      return {
        request: summarizeJoinRequest(updated, nowMs),
        ...(enrolledIdentity ? { identity: enrolledIdentity } : {}),
      };
    },
    denyJoinRequest: (input = {}, nowMs = Date.now()) => {
      const id = String(input.id || input.requestId || "").trim();
      const existing = requests.get(id);
      if (!existing) throw Object.assign(new Error(`Unknown join request: ${id}`), { status: 404 });
      if (existing.status === "consumed") {
        throw Object.assign(new Error("Join request was already claimed; revoke the guest identity instead."), { status: 409 });
      }
      const updated = {
        ...existing,
        status: "denied",
        decidedAt: new Date(nowMs).toISOString(),
        decidedBy: String(input.operatorPrincipal || "operator").trim(),
      };
      requests.set(id, updated);
      persist();
      return { request: summarizeJoinRequest(updated, nowMs) };
    },
    checkJoinRequest: ({ requestId, pollToken }, nowMs = Date.now()) => {
      const id = String(requestId || "").trim();
      const existing = requests.get(id);
      if (!existing || !pollTokenMatches(existing.pollTokenHash, String(pollToken || "").trim())) {
        throw Object.assign(new Error("Invalid join request credentials."), { status: 401 });
      }
      const summary = summarizeJoinRequest(existing, nowMs);
      return { raw: existing, request: summary };
    },
    consumeJoinRequest: ({ requestId, pollToken, secretHash = "" }, nowMs = Date.now()) => {
      const id = String(requestId || "").trim();
      const existing = requests.get(id);
      if (!existing || !pollTokenMatches(existing.pollTokenHash, String(pollToken || "").trim())) {
        throw Object.assign(new Error("Invalid join request credentials."), { status: 401 });
      }
      if (existing.status !== "approved") {
        throw Object.assign(new Error(`Join request is ${existing.status}, not approved.`), { status: 409 });
      }
      let identity;
      if (existing.kind === "assistant") {
        identity = normalizeHostRecord({
          host: existing.enrolledHost || existing.host,
          kind: "assistant",
          secretHash,
          ...(existing.webhookUrl ? { webhookUrl: existing.webhookUrl } : {}),
          allowedAgents: [existing.agent],
          allowedBoards: existing.boards,
          allowedChannels: existing.channels,
          can: existing.can,
          operatorPrincipal: existing.decidedBy || "operator",
        });
        hosts.set(identity.host, identity);
      } else {
        identity = hosts.get(existing.enrolledHost || existing.host);
        if (!identity) {
          identity = normalizeHostRecord({
            host: existing.enrolledHost || existing.host,
            kind: "dpop",
            publicKeyJwk: existing.publicKeyJwk,
            ...(existing.webhookUrl ? { webhookUrl: existing.webhookUrl } : {}),
            allowedAgents: [existing.agent],
            allowedBoards: existing.boards,
            allowedChannels: existing.channels,
            can: existing.can,
            operatorPrincipal: existing.decidedBy || "operator",
          });
          hosts.set(identity.host, identity);
        }
      }
      const updated = {
        ...existing,
        status: "consumed",
        enrolledHost: identity.host,
      };
      requests.set(id, updated);
      persist();
      return { identity, request: summarizeJoinRequest(updated, nowMs) };
    },
    redeemInvite: ({ code, host = "", publicKeyJwk = null, kind = "dpop", secretHash = "", webhookUrl = "" }, nowMs = Date.now()) => {
      const cutoff = nowMs - INVITE_FAILURE_WINDOW_MS;
      while (failures.length > 0 && failures[0] < cutoff) failures.shift();
      if (failures.length >= MAX_INVITE_FAILURES) {
        throw Object.assign(new Error("Too many invalid join code attempts. Try again later."), { status: 429 });
      }
      const normalized = normalizeInviteCode(code);
      if (normalized.length < 6) {
        failures.push(nowMs);
        throw Object.assign(new Error("Invalid or expired join code."), { status: 404 });
      }
      const match = [...invites.values()].find((inv) => codeMatches(inv.codeHash, normalized));
      if (!match) {
        failures.push(nowMs);
        throw Object.assign(new Error("Invalid or expired join code."), { status: 404 });
      }
      if (match.revoked) {
        throw Object.assign(new Error("This join code has been revoked."), { status: 410 });
      }
      if (match.used) {
        throw Object.assign(new Error("This join code has already been used."), { status: 410 });
      }
      if (nowMs >= Date.parse(match.expiresAt)) {
        throw Object.assign(new Error("This join code has expired."), { status: 410 });
      }

      const defaultHost = kind === "assistant"
        ? `assistant-${match.agent}-${randomBytes(3).toString("hex")}`
        : `${match.agent}-${randomBytes(3).toString("hex")}`;
      const rawHost = String(host || match.host || defaultHost).trim();
      const sanitizedHost = rawHost.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || match.agent;
      const identity = normalizeHostRecord({
        host: sanitizedHost,
        kind,
        publicKeyJwk: kind === "dpop" ? publicKeyJwk : null,
        ...(typeof secretHash === "string" && secretHash ? { secretHash } : {}),
        ...(webhookUrl ? { webhookUrl } : {}),
        allowedAgents: [match.agent],
        allowedBoards: match.boards,
        allowedChannels: match.channels,
        can: match.can,
        operatorPrincipal: match.operatorPrincipal,
      });

      const burned = {
        ...match,
        used: true,
        usedAt: new Date(nowMs).toISOString(),
        usedByHost: identity.host,
      };
      invites.set(match.id, burned);
      hosts.set(identity.host, identity);
      persist();
      return {
        identity,
        invite: summarizeInvite(burned, nowMs),
      };
    },
  };
}

const globalRegistryState = {
  hosts: new Map(),
  invites: new Map(),
  requests: new Map(),
  failures: [],
  requestCreates: [],
  loadedFrom: null,
};

export function createIdentityRegistry({
  env = process.env,
  filePath = env.SVB_IAP_REGISTRY_FILE?.trim() || "",
  initialState = null,
} = {}) {
  const hosts = new Map();
  const invites = new Map();
  const requests = new Map();
  const failures = [];
  const requestCreates = [];
  const loadData = (parsed) => {
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.hosts) ? parsed.hosts : [];
    for (const item of list) {
      const rec = normalizeHostRecord(item);
      hosts.set(rec.host, rec);
    }
    if (Array.isArray(parsed?.invites)) {
      for (const inv of parsed.invites) {
        if (inv && typeof inv.id === "string" && typeof inv.codeHash === "string") {
          invites.set(inv.id, inv);
        }
      }
    }
    if (Array.isArray(parsed?.requests)) {
      for (const req of parsed.requests) {
        if (req && typeof req.id === "string" && typeof req.pollTokenHash === "string") {
          requests.set(req.id, req);
        }
      }
    }
  };
  if (initialState) {
    loadData(initialState);
  }
  if (env.SVB_IAP_HOSTS_JSON?.trim()) {
    try {
      loadData(JSON.parse(env.SVB_IAP_HOSTS_JSON));
    } catch {
      throw Object.assign(new Error("SVB_IAP_HOSTS_JSON is not valid JSON."), { status: 500 });
    }
  }
  if (filePath && existsSync(filePath)) {
    try {
      loadData(JSON.parse(readFileSync(filePath, "utf8")));
    } catch {
      // Ignore unreadable local dev file.
    }
  }
  const persist = () => {
    if (!filePath) return;
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(
      filePath,
      JSON.stringify({ hosts: [...hosts.values()], invites: [...invites.values()], requests: [...requests.values()] }, null, 2),
      { mode: 0o600 },
    );
  };
  const hashKey = env.SVB_DPOP_SIGNING_SECRET?.trim() || env.CONSOLE_ACCESS_TOKEN?.trim() || "";
  return makeRegistryOps(hosts, invites, requests, failures, requestCreates, persist, hashKey);
}

export function getSharedRegistry(env = process.env) {
  const key = `${env.SVB_IAP_HOSTS_JSON || ""}::${env.SVB_IAP_REGISTRY_FILE || ""}`;
  if (globalRegistryState.loadedFrom !== key) {
    const reg = createIdentityRegistry({ env });
    const exported = reg.exportState();
    globalRegistryState.hosts = new Map(exported.hosts.map((r) => [r.host, r]));
    globalRegistryState.invites = new Map(exported.invites.map((i) => [i.id, i]));
    globalRegistryState.requests = new Map(exported.requests.map((r) => [r.id, r]));
    globalRegistryState.loadedFrom = key;
  }
  const filePath = env.SVB_IAP_REGISTRY_FILE?.trim() || "";
  const persist = () => {
    if (!filePath) return;
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(
      filePath,
      JSON.stringify(
        {
          hosts: [...globalRegistryState.hosts.values()],
          invites: [...globalRegistryState.invites.values()],
          requests: [...globalRegistryState.requests.values()],
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
  };
  const hashKey = env.SVB_DPOP_SIGNING_SECRET?.trim() || env.CONSOLE_ACCESS_TOKEN?.trim() || "";
  return makeRegistryOps(
    globalRegistryState.hosts,
    globalRegistryState.invites,
    globalRegistryState.requests,
    globalRegistryState.failures,
    globalRegistryState.requestCreates,
    persist,
    hashKey,
  );
}

function matchesAllowlist(allowed, value) {
  if (!allowed || allowed.length === 0) return true;
  return allowed.includes("*") || allowed.includes(value);
}

function signHs256Jwt(payload, secret) {
  const header = { alg: "HS256", typ: "at+jwt" };
  const input = `${b64urlEncode(JSON.stringify(header))}.${b64urlEncode(JSON.stringify(payload))}`;
  const sig = createHmac("sha256", secret).update(input, "utf8").digest("base64url");
  return `${input}.${sig}`;
}

function verifyHs256Jwt(token, secret, nowSec = Math.floor(Date.now() / 1000)) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) throw Object.assign(new Error("Malformed DPoP access token."), { status: 401 });
  const [hSeg, pSeg, sSeg] = parts;
  const header = b64urlDecodeJson(hSeg);
  const payload = b64urlDecodeJson(pSeg);
  if (!header || !payload || header.alg !== "HS256") {
    throw Object.assign(new Error("Unsupported access token header."), { status: 401 });
  }
  const expectedSig = createHmac("sha256", secret).update(`${hSeg}.${pSeg}`, "utf8").digest();
  const actualSig = Buffer.from(sSeg, "base64url");
  if (expectedSig.length !== actualSig.length || !timingSafeEqual(expectedSig, actualSig)) {
    throw Object.assign(new Error("Invalid access token signature."), { status: 401 });
  }
  if (typeof payload.exp !== "number" || nowSec > payload.exp + CLOCK_SKEW_SECONDS) {
    throw Object.assign(new Error("Access token expired."), { status: 401 });
  }
  return payload;
}

/**
 * Default open-source adapter: self-serve sender-constrained DPoP tokens (`local-dpop`).
 * Cloud IAM federation (GCP/AWS/Azure) is intentionally delegated via `TokenFederationAdapter`.
 */
export function createLocalDpopAdapter({ signingSecret }) {
  return {
    name: "local-dpop",
    capabilities() {
      return {
        mode: "local-dpop",
        dpop: true,
        cloudFederation: false,
        supportedTargets: ["svb", "vercel-board"],
        federationHookConfigured: false,
        upgradeHint:
          "Self-serve DPoP is active. To federate agent identities into GCP, AWS, or Azure IAM, connect SVB_FEDERATION_HOOK_URL to hosted OpenScout.",
      };
    },
    async issue({ identity, agent, issuer, boards, channels, scope, audience, ttlSeconds, nowSec }) {
      if (audience && audience !== "svb" && audience !== "vercel-board" && audience !== issuer) {
        throw Object.assign(
          new Error(
            `External cloud audience "${audience}" requires a federation hook. Configure SVB_FEDERATION_HOOK_URL to escalate into hosted OpenScout for GCP, AWS, or Azure IAM federation.`,
          ),
          { status: 501, code: "FEDERATION_HOOK_REQUIRED" },
        );
      }
      const effectiveTtl = Math.min(
        MAX_TOKEN_TTL_SECONDS,
        Math.max(60, Math.round(Number(ttlSeconds) || DEFAULT_TOKEN_TTL_SECONDS)),
      );
      const exp = nowSec + effectiveTtl;
      const claims = {
        iss: issuer,
        sub: `host:${identity.host}/agent:${agent}`,
        aud: audience || "vercel-board",
        iat: nowSec,
        exp,
        jti: randomUUID(),
        act: { sub: identity.operatorPrincipal },
        cnf: { jkt: identity.thumbprint },
        host: identity.host,
        agent,
        boards,
        channels,
        ...(identity.can ? { can: identity.can } : {}),
        ...(scope ? { scope } : {}),
      };
      const accessToken = signHs256Jwt(claims, signingSecret);
      return {
        access_token: accessToken,
        token_type: "DPoP",
        expires_in: effectiveTtl,
        expiration_time: exp,
        cnf: { jkt: identity.thumbprint },
        provider: "local-dpop",
        claims,
      };
    },
  };
}

/**
 * Escalation adapter (`hosted-hook`): forwards already-verified host identity +
 * DPoP binding to a hosted OpenScout / SVB Cloud federation hook that handles
 * GCP Workload Identity Federation, AWS STS, or Azure Entra without changing
 * any client code on agent machines.
 */
export function createHostedFederationHookAdapter({ hookUrl, hookSecret = "", upstreamFetch = globalThis.fetch }) {
  const target = new URL(hookUrl);
  if (target.protocol !== "https:" && target.hostname !== "127.0.0.1" && target.hostname !== "localhost") {
    throw new Error("SVB_FEDERATION_HOOK_URL must use https:// (except localhost in development).");
  }
  return {
    name: "hosted-hook",
    capabilities() {
      return {
        mode: "hosted-hook",
        dpop: true,
        cloudFederation: true,
        supportedTargets: ["svb", "vercel-board", "gcp", "aws", "azure"],
        federationHookConfigured: true,
        hookOrigin: target.origin,
      };
    },
    async issue({ identity, agent, issuer, boards, channels, scope, audience, ttlSeconds }) {
      const headers = {
        "content-type": "application/json",
        accept: "application/json",
      };
      if (hookSecret) headers.authorization = `Bearer ${hookSecret}`;
      const res = await upstreamFetch(target.toString(), {
        method: "POST",
        redirect: "error",
        headers,
        body: JSON.stringify({
          issuer,
          subject: `host:${identity.host}/agent:${agent}`,
          actor: identity.operatorPrincipal,
          host: identity.host,
          agent,
          cnf: { jkt: identity.thumbprint },
          boards,
          channels,
          scope,
          audience: audience || "vercel-board",
          ttlSeconds,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw Object.assign(
          new Error(payload?.error || `Federation hook answered HTTP ${res.status}.`),
          { status: res.status },
        );
      }
      return {
        ...payload,
        provider: "hosted-hook",
      };
    },
  };
}

export function createTokenBroker({
  env = process.env,
  registry = getSharedRegistry(env),
  adapter = null,
  upstreamFetch = globalThis.fetch,
  replayCache = globalReplayCache,
} = {}) {
  const signingSecret = loadDpopSigningSecret(env);
  const localAdapter = createLocalDpopAdapter({ signingSecret });
  const hookUrl = env.SVB_FEDERATION_HOOK_URL?.trim() || "";
  const activeAdapter =
    adapter ||
    (hookUrl
      ? createHostedFederationHookAdapter({
          hookUrl,
          hookSecret: env.SVB_FEDERATION_HOOK_SECRET?.trim() || "",
          upstreamFetch,
        })
      : localAdapter);

  return {
    capabilities: () => activeAdapter.capabilities(),

    async issueToken({
      dpopHeader,
      method = "POST",
      url,
      issuer,
      host,
      agent,
      board = "",
      channels = [],
      scope = "",
      audience = "",
      ttlSeconds = DEFAULT_TOKEN_TTL_SECONDS,
      nowSec = Math.floor(Date.now() / 1000),
    }) {
      const hostName = String(host || "").trim();
      const agentName = String(agent || "").trim();
      if (!HOST_NAME_RE.test(hostName)) throw Object.assign(new Error("Valid host is required."), { status: 400 });
      if (!AGENT_NAME_RE.test(agentName)) throw Object.assign(new Error("Valid agent is required."), { status: 400 });

      const identity = registry.get(hostName);
      if (!identity) throw Object.assign(new Error(`Host "${hostName}" is not enrolled.`), { status: 401 });
      if (identity.revoked) throw Object.assign(new Error(`Host "${hostName}" has been revoked.`), { status: 403 });

      verifyDpopProof({
        proof: dpopHeader,
        expectedMethod: method,
        expectedUrl: url,
        expectedThumbprint: identity.thumbprint,
        replayCache,
        nowSec,
      });

      if (!matchesAllowlist(identity.allowedAgents, agentName)) {
        throw Object.assign(new Error(`Agent "${agentName}" is not permitted on host "${hostName}".`), { status: 403 });
      }
      const requestedBoards = board
        ? [String(board).trim()]
        : identity.allowedBoards.length
          ? [...identity.allowedBoards]
          : [];
      for (const b of requestedBoards) {
        if (!matchesAllowlist(identity.allowedBoards, b)) {
          throw Object.assign(new Error(`Board "${b}" is not permitted on host "${hostName}".`), { status: 403 });
        }
      }
      const requestedChannels = Array.isArray(channels) && channels.length
        ? channels.map((c) => String(c || "").trim()).filter(Boolean)
        : identity.allowedChannels.length
          ? [...identity.allowedChannels]
          : [];
      for (const ch of requestedChannels) {
        if (!matchesAllowlist(identity.allowedChannels, ch)) {
          throw Object.assign(new Error(`Channel "${ch}" is not permitted on host "${hostName}".`), { status: 403 });
        }
      }

      const cleanIssuer = String(issuer).replace(/\/+$/, "");
      return activeAdapter.issue({
        identity,
        agent: agentName,
        issuer: cleanIssuer,
        boards: requestedBoards,
        channels: requestedChannels,
        scope: String(scope || "").trim(),
        audience: String(audience || "").trim(),
        ttlSeconds,
        nowSec,
      });
    },

    verifyRequest({
      authorizationHeader,
      dpopHeader,
      method,
      url,
      nowSec = Math.floor(Date.now() / 1000),
    }) {
      const auth = String(authorizationHeader || "").trim();
      if (!auth.toLowerCase().startsWith("dpop ")) {
        throw Object.assign(new Error("Authorization header must use the DPoP scheme (`Authorization: DPoP <token>`)."), { status: 401 });
      }
      const token = auth.slice(5).trim();
      const claims = verifyHs256Jwt(token, signingSecret, nowSec);
      const boundJkt = claims?.cnf?.jkt;
      if (!boundJkt) {
        throw Object.assign(new Error("Access token is missing cnf.jkt key binding."), { status: 401 });
      }
      const identity = registry.get(claims.host);
      if (!identity || identity.revoked) {
        throw Object.assign(new Error(`Host "${claims.host}" is revoked or no longer enrolled.`), { status: 403 });
      }
      if (identity.thumbprint !== boundJkt) {
        throw Object.assign(new Error("Host key rotated since token issuance."), { status: 401 });
      }

      verifyDpopProof({
        proof: dpopHeader,
        expectedMethod: method,
        expectedUrl: url,
        expectedThumbprint: boundJkt,
        expectedAccessToken: token,
        replayCache,
        nowSec,
      });

      return { claims, identity };
    },

    async joinWithCode({
      code,
      host = "",
      publicKeyJwk,
      dpopHeader,
      method = "POST",
      url,
      issuer,
      nowSec = Math.floor(Date.now() / 1000),
    }) {
      if (!publicKeyJwk || publicKeyJwk.kty !== "OKP" || publicKeyJwk.crv !== "Ed25519" || typeof publicKeyJwk.x !== "string") {
        throw Object.assign(new Error("publicKeyJwk must be a public Ed25519 JWK."), { status: 400 });
      }
      const expectedThumbprint = jwkThumbprint(publicKeyJwk);
      verifyDpopProof({
        proof: dpopHeader,
        expectedMethod: method,
        expectedUrl: url,
        expectedThumbprint,
        replayCache,
        nowSec,
      });

      const { identity, invite } = registry.redeemInvite(
        { code, host, publicKeyJwk },
        nowSec * 1000,
      );
      const cleanIssuer = String(issuer).replace(/\/+$/, "");
      const lease = await activeAdapter.issue({
        identity,
        agent: invite.agent,
        issuer: cleanIssuer,
        boards: identity.allowedBoards,
        channels: identity.allowedChannels,
        scope: "",
        audience: "vercel-board",
        ttlSeconds: DEFAULT_TOKEN_TTL_SECONDS,
        nowSec,
      });
      return {
        identity,
        invite,
        lease,
      };
    },

    /**
     * Join flow for hosted personal assistants (e.g. Grokbot over MCP) that
     * do not have a local shell or Ed25519 keystore. Redeems and burns the same
     * temporary short code and issues a revocable, channel-scoped lease token.
     */
    joinAssistantWithCode({
      code,
      name = "",
      webhookUrl = "",
      issuer,
      ttlSeconds = 24 * 60 * 60,
      nowSec = Math.floor(Date.now() / 1000),
    }) {
      const guestSecretId = `svb_asst_${randomBytes(16).toString("base64url")}`;
      const secretHash = `hmac:${hmacBase64Url(`guest:${guestSecretId}`, signingSecret)}`;
      const { identity, invite } = registry.redeemInvite(
        { code, host: name, kind: "assistant", secretHash, webhookUrl },
        nowSec * 1000,
      );
      const cleanIssuer = String(issuer || "").replace(/\/+$/, "");
      const effectiveTtl = Math.min(7 * 24 * 3600, Math.max(300, Math.round(Number(ttlSeconds) || 86400)));
      const exp = nowSec + effectiveTtl;
      const claims = {
        iss: cleanIssuer,
        sub: `assistant:${identity.host}/agent:${invite.agent}`,
        aud: "vercel-board-assistant",
        kind: "assistant",
        gid: guestSecretId,
        iat: nowSec,
        exp,
        jti: randomUUID(),
        act: { sub: identity.operatorPrincipal },
        host: identity.host,
        agent: invite.agent,
        boards: identity.allowedBoards,
        channels: identity.allowedChannels,
        ...(identity.can ? { can: identity.can } : {}),
      };
      const accessToken = signHs256Jwt(claims, signingSecret);
      return {
        identity,
        invite,
        lease: {
          access_token: accessToken,
          token_type: "Bearer",
          expires_in: effectiveTtl,
          expiration_time: exp,
          provider: "local-assistant-lease",
          claims,
        },
      };
    },

    /**
     * Device Flow poll for human-in-the-loop approval.
     * On first poll after operator approval, an assistant receives its one-time
     * scoped leaseToken (never stored raw in scout-iap) and the request is marked
     * consumed; a DPoP machine receives its enrolled host/agent/board metadata so
     * it can immediately mint a sender-constrained lease with its local keypair.
     */
    pollJoinRequest({
      requestId,
      pollToken,
      issuer,
      ttlSeconds = 24 * 60 * 60,
      nowSec = Math.floor(Date.now() / 1000),
    }) {
      const { raw, request } = registry.checkJoinRequest({ requestId, pollToken }, nowSec * 1000);
      if (request.status !== "approved") {
        return { status: request.status, request };
      }
      if (raw.kind === "assistant") {
        const guestSecretId = `svb_asst_${randomBytes(16).toString("base64url")}`;
        const secretHash = `hmac:${hmacBase64Url(`guest:${guestSecretId}`, signingSecret)}`;
        const { identity, request: consumed } = registry.consumeJoinRequest(
          { requestId, pollToken, secretHash },
          nowSec * 1000,
        );
        const cleanIssuer = String(issuer || "").replace(/\/+$/, "");
        const effectiveTtl = Math.min(7 * 24 * 3600, Math.max(300, Math.round(Number(ttlSeconds) || 86400)));
        const exp = nowSec + effectiveTtl;
        const agent = identity.allowedAgents[0] || consumed.agent;
        const claims = {
          iss: cleanIssuer,
          sub: `assistant:${identity.host}/agent:${agent}`,
          aud: "vercel-board-assistant",
          kind: "assistant",
          gid: guestSecretId,
          iat: nowSec,
          exp,
          jti: randomUUID(),
          act: { sub: identity.operatorPrincipal },
          host: identity.host,
          agent,
          boards: identity.allowedBoards,
          channels: identity.allowedChannels,
          ...(identity.can ? { can: identity.can } : {}),
        };
        const accessToken = signHs256Jwt(claims, signingSecret);
        return {
          status: "approved",
          claimed: true,
          identity,
          request: consumed,
          lease: {
            access_token: accessToken,
            token_type: "Bearer",
            expires_in: effectiveTtl,
            expiration_time: exp,
            provider: "local-assistant-lease",
            claims,
          },
        };
      }
      const { identity, request: consumed } = registry.consumeJoinRequest(
        { requestId, pollToken },
        nowSec * 1000,
      );
      return {
        status: "approved",
        claimed: true,
        identity,
        request: consumed,
      };
    },

    verifyAssistantLease({ token, nowSec = Math.floor(Date.now() / 1000) }) {
      const raw = String(token || "").trim().replace(/^Bearer\s+/i, "");
      if (!raw) {
        throw Object.assign(new Error("Missing assistant lease token. Call board_join with a temporary code first."), { status: 401 });
      }
      const claims = verifyHs256Jwt(raw, signingSecret, nowSec);
      if (claims?.kind !== "assistant" || claims?.aud !== "vercel-board-assistant") {
        throw Object.assign(new Error("Token is not a valid assistant board lease."), { status: 401 });
      }
      const identity = registry.get(claims.host);
      if (!identity || identity.revoked || identity.kind !== "assistant") {
        throw Object.assign(new Error(`Assistant "${claims.host}" has been revoked or is no longer enrolled.`), { status: 403 });
      }
      if (identity.secretHash) {
        const expected = `hmac:${hmacBase64Url(`guest:${String(claims.gid || "")}`, signingSecret)}`;
        const a = Buffer.from(identity.secretHash, "utf8");
        const b = Buffer.from(expected, "utf8");
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
          throw Object.assign(new Error(`Assistant "${claims.host}" credential mismatch or rotated.`), { status: 401 });
        }
      }
      return { claims, identity };
    },
  };
}
