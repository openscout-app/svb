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
export const MAX_DPOP_AGE_SECONDS = 120;      // 2 minutes
export const CLOCK_SKEW_SECONDS = 30;

const HOST_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,127}$/i;
const AGENT_NAME_RE = /^[a-z0-9][a-z0-9._:-]{0,127}$/i;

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

function normalizeHostRecord(raw) {
  const host = String(raw?.host || "").trim();
  if (!HOST_NAME_RE.test(host)) {
    throw Object.assign(new Error("Valid host name is required (letters, digits, ., _, -)."), { status: 400 });
  }
  const pub = raw?.publicKeyJwk;
  if (!pub || pub.kty !== "OKP" || pub.crv !== "Ed25519" || typeof pub.x !== "string" || !pub.x) {
    throw Object.assign(new Error("publicKeyJwk must be an Ed25519 public JWK ({ kty: 'OKP', crv: 'Ed25519', x })."), { status: 400 });
  }
  const thumbprint = jwkThumbprint(pub);
  const publicKeyJwk = {
    kty: "OKP",
    crv: "Ed25519",
    x: pub.x,
    kid: typeof pub.kid === "string" && pub.kid ? pub.kid : thumbprint.slice(0, 16),
    alg: "EdDSA",
    use: "sig",
  };
  const cleanList = (v) =>
    Array.isArray(v) ? [...new Set(v.map((s) => String(s || "").trim()).filter(Boolean))] : [];

  return {
    host,
    publicKeyJwk,
    thumbprint,
    allowedAgents: cleanList(raw.allowedAgents ?? raw.agents),
    allowedBoards: cleanList(raw.allowedBoards ?? raw.boards),
    allowedChannels: cleanList(raw.allowedChannels ?? raw.channels),
    operatorPrincipal: String(raw.operatorPrincipal || "operator").trim(),
    revoked: Boolean(raw.revoked),
    enrolledAt: raw.enrolledAt || new Date().toISOString(),
    revokedAt: raw.revoked ? (raw.revokedAt || new Date().toISOString()) : null,
  };
}

const globalRegistryState = {
  hosts: new Map(),
  loadedFrom: null,
};

export function createIdentityRegistry({ env = process.env, filePath = env.SVB_IAP_REGISTRY_FILE?.trim() || "" } = {}) {
  const hosts = new Map();
  const loadList = (parsed) => {
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.hosts) ? parsed.hosts : [];
    for (const item of list) {
      const rec = normalizeHostRecord(item);
      hosts.set(rec.host, rec);
    }
  };
  if (env.SVB_IAP_HOSTS_JSON?.trim()) {
    try {
      loadList(JSON.parse(env.SVB_IAP_HOSTS_JSON));
    } catch {
      throw Object.assign(new Error("SVB_IAP_HOSTS_JSON is not valid JSON."), { status: 500 });
    }
  }
  if (filePath && existsSync(filePath)) {
    try {
      loadList(JSON.parse(readFileSync(filePath, "utf8")));
    } catch {
      // Ignore unreadable local dev file.
    }
  }
  const persist = () => {
    if (!filePath) return;
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, JSON.stringify({ hosts: [...hosts.values()] }, null, 2), { mode: 0o600 });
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
  };
}

export function getSharedRegistry(env = process.env) {
  const key = `${env.SVB_IAP_HOSTS_JSON || ""}::${env.SVB_IAP_REGISTRY_FILE || ""}`;
  if (globalRegistryState.loadedFrom !== key) {
    const reg = createIdentityRegistry({ env });
    globalRegistryState.hosts = new Map(reg.list().map((r) => [r.host, r]));
    globalRegistryState.loadedFrom = key;
  }
  const filePath = env.SVB_IAP_REGISTRY_FILE?.trim() || "";
  const persist = () => {
    if (!filePath) return;
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, JSON.stringify({ hosts: [...globalRegistryState.hosts.values()] }, null, 2), { mode: 0o600 });
  };
  return {
    list: () => [...globalRegistryState.hosts.values()],
    get: (host) => globalRegistryState.hosts.get(String(host || "").trim()) || null,
    enroll: (recordInput) => {
      const rec = normalizeHostRecord(recordInput);
      globalRegistryState.hosts.set(rec.host, rec);
      persist();
      return rec;
    },
    revoke: (host) => {
      const h = String(host || "").trim();
      const existing = globalRegistryState.hosts.get(h);
      if (!existing) throw Object.assign(new Error(`Unknown host: ${h}`), { status: 404 });
      const updated = { ...existing, revoked: true, revokedAt: new Date().toISOString() };
      globalRegistryState.hosts.set(h, updated);
      persist();
      return updated;
    },
  };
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
  };
}
