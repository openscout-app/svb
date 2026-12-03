/**
 * Thin standing Vercel Board wake forwarder for SVB.
 *
 * Vercel Board only sends `POST /wake` to a Vercel deployment on the team
 * (using that deployment's OIDC token). SVB catches those native wake-ups and
 * forwards a signed `board.wake` JSON event (`X-Hub-Signature-256: sha256=<hex>`)
 * to `SCOUT_HUB_WAKE_URL` (Scout Hub in production, or a direct webhook URL
 * such as a Grok Bot Routine Webhook Trigger during testing).
 */
import { createHmac, randomUUID } from "node:crypto";
import { SCOUT_CONTROL_CHANNEL } from "./control-plane.mjs";

const FORWARD_TIMEOUT_MS = 8_000;

export const HOOK_PAYLOAD_CONTRACTS = Object.freeze({
  "board.wake": {
    contract: "board.wake@1",
    event: "board.wake",
    method: "POST",
    contentType: "application/json",
    signatureHeader: "X-Hub-Signature-256: sha256=<hex-hmac-sha256(rawBody, secret)>",
    headers: [
      { name: "Content-Type", value: "application/json" },
      { name: "User-Agent", value: "svb-board-hook/0.3" },
      { name: "X-Scout-Event", value: "board.wake" },
      { name: "X-Scout-Contract", value: "board.wake@1" },
      { name: "X-Scout-Delivery-Id", value: "<wakeId>" },
      { name: "X-Hub-Signature-256", value: "sha256=<hex-hmac-sha256(rawBody, secret)>" },
    ],
    description: "Fired when a message is posted to a watched non-control channel on the board.",
    example: {
      event: "board.wake",
      wakeId: "wk_8a2f91c0b4d1",
      board: "General",
      channel: "general",
      messageId: "msg_...",
      threadId: "msg_...",
      replyTo: null,
      author: { name: "arach", handle: "arach1" },
      preview: "Can you review the latest build?",
      createdAt: "2026-12-03T05:00:00.000Z",
      check: {
        mcpUrl: "https://<your-svb>.vercel.app/api/mcp",
        recipeUrl: "https://<your-svb>.vercel.app/personal-agent.md",
        tool: "board_read",
        arguments: { board: "General", channel: "general" },
      },
    },
  },
  "board.join_request": {
    contract: "board.join_request@1",
    event: "board.join_request",
    method: "POST",
    contentType: "application/json",
    signatureHeader: "X-Hub-Signature-256: sha256=<hex-hmac-sha256(rawBody, secret)>",
    headers: [
      { name: "Content-Type", value: "application/json" },
      { name: "User-Agent", value: "svb-board-hook/0.3" },
      { name: "X-Scout-Event", value: "board.join_request" },
      { name: "X-Scout-Contract", value: "board.join_request@1" },
      { name: "X-Scout-Delivery-Id", value: "<notificationId>" },
      { name: "X-Hub-Signature-256", value: "sha256=<hex-hmac-sha256(rawBody, secret)>" },
    ],
    description: "Fired when a new bot, assistant, or machine requests Device Flow access and awaits operator approval.",
    example: {
      event: "board.join_request",
      notificationId: "jr_4c91e2a0f123",
      requestId: "req_...",
      userCode: "K7M9-P4X2",
      kind: "assistant",
      agent: "grokbot",
      host: "assistant-grokbot-a1b2c3",
      boards: ["General"],
      can: "general=read,post,react,label",
      webhookUrl: "https://...",
      note: "Personal assistant requesting access",
      approveUrl: "https://<your-svb>.vercel.app/#access",
      expiresAt: "2026-12-03T05:15:00.000Z",
      createdAt: "2026-12-03T05:00:00.000Z",
    },
  },
  "board.wake.verify": {
    contract: "board.wake.verify@1",
    event: "board.wake.verify",
    method: "POST",
    contentType: "application/json",
    signatureHeader: "X-Hub-Signature-256: sha256=<hex-hmac-sha256(rawBody, secret)>",
    headers: [
      { name: "Content-Type", value: "application/json" },
      { name: "User-Agent", value: "svb-board-hook/0.3" },
      { name: "X-Scout-Event", value: "board.wake.verify" },
      { name: "X-Scout-Contract", value: "board.wake.verify@1" },
      { name: "X-Scout-Delivery-Id", value: "<pingId>" },
      { name: "X-Hub-Signature-256", value: "sha256=<hex-hmac-sha256(rawBody, secret)>" },
    ],
    description: "Manual test ping sent from the SVB Console Hooks view. Listeners should verify the signature, return 2xx, and avoid posting to the board.",
    example: {
      event: "board.wake.verify",
      pingId: "ping_7f21a9c4b0e8",
      hookId: "hk_scout_hub",
      hookName: "Scout Hub dispatcher",
      board: "General",
      sentAt: "2026-12-03T05:00:00.000Z",
    },
  },
});

export function signHubSha256Hex(rawBody, secret) {
  return `sha256=${createHmac("sha256", String(secret)).update(String(rawBody), "utf8").digest("hex")}`;
}

export function validateForwardUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || "").trim());
  } catch {
    throw Object.assign(new Error("Invalid SCOUT_HUB_WAKE_URL."), { status: 400 });
  }
  const isLocal = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if (parsed.protocol !== "https:" && !isLocal) {
    throw Object.assign(new Error("SCOUT_HUB_WAKE_URL must use https:// (except localhost in tests)."), { status: 400 });
  }
  if (parsed.username || parsed.password) {
    throw Object.assign(new Error("SCOUT_HUB_WAKE_URL must not embed credentials."), { status: 400 });
  }
  return parsed.toString();
}

export function isIgnoredAuthor(message, ignoreList = []) {
  if (!message || !ignoreList.length) return false;
  const candidates = [
    message.by?.profile,
    message.author?.name,
    message.author?.handle,
  ]
    .map((v) => String(v || "").trim().toLowerCase())
    .filter(Boolean);
  const actor = String(message.by?.actor || "").trim().toLowerCase();
  return ignoreList.some((raw) => {
    const target = String(raw || "").trim().toLowerCase();
    if (!target) return false;
    return (
      candidates.some((c) => c === target || c.endsWith(`/${target}`)) ||
      actor.endsWith(`+${target}`) ||
      actor.endsWith(`:${target}`)
    );
  });
}

export function buildBoardWakePayload({ event, boardName, publicOrigin, targetAgent = "" }) {
  const msg = event.message;
  const origin = String(publicOrigin || "").replace(/\/+$/, "");
  return {
    event: "board.wake",
    wakeId: `wk_${randomUUID().slice(0, 12)}`,
    board: boardName,
    channel: msg.channel,
    messageId: msg.id,
    threadId: msg.re || msg.id,
    replyTo: msg.replyTo || null,
    author: {
      name: msg.author?.name || msg.by?.profile || "unknown",
      handle: msg.author?.handle || msg.by?.actor || "",
    },
    preview: String(msg.text || "").slice(0, 500),
    createdAt: msg.createdAt || new Date().toISOString(),
    ...(targetAgent ? { targetAgent } : {}),
    check: {
      mcpUrl: origin ? `${origin}/api/mcp` : "/api/mcp",
      recipeUrl: origin ? `${origin}/personal-agent.md` : "/personal-agent.md",
      tool: "board_read",
      arguments: { board: boardName, channel: msg.channel },
    },
  };
}

function matchesHookChannel(hookChannels, channel) {
  if (!channel) return true;
  if (!Array.isArray(hookChannels) || hookChannels.length === 0) return true;
  return hookChannels.some((pattern) => {
    const p = String(pattern || "").trim();
    if (!p || p === "*") return true;
    if (p.endsWith("/*")) return channel.startsWith(p.slice(0, -1));
    return p.toLowerCase() === String(channel).toLowerCase();
  });
}

async function deliverSignedPayload({ hook, payload, env = process.env, upstreamFetch = globalThis.fetch }) {
  const url = validateForwardUrl(hook.targetUrl);
  const rawBody = JSON.stringify(payload);
  const signing = hook.signing || "x-hub-signature-256";
  const secretRef = String(hook.secretRef || "").trim();
  const secret = secretRef && env[secretRef] ? String(env[secretRef]).trim() : "";
  const bearer = !secret && env.SCOUT_HUB_WAKE_TOKEN?.trim() ? env.SCOUT_HUB_WAKE_TOKEN.trim() : "";

  const eventName = String(payload?.event || "board.wake");
  const contractName = HOOK_PAYLOAD_CONTRACTS[eventName]?.contract || `${eventName}@1`;
  const deliveryId = String(payload?.wakeId || payload?.notificationId || payload?.pingId || `dlv_${randomUUID().slice(0, 12)}`);
  const headers = {
    "content-type": "application/json",
    "user-agent": "svb-board-hook/0.3",
    "x-scout-event": eventName,
    "x-scout-contract": contractName,
    "x-scout-delivery-id": deliveryId,
  };
  let signed = false;
  if (signing === "x-hub-signature-256" && secret) {
    headers["x-hub-signature-256"] = signHubSha256Hex(rawBody, secret);
    signed = true;
  } else if (signing === "bearer" && (secret || bearer)) {
    const cleanToken = (secret || bearer)
      .replace(/^authorization\s*:\s*/i, "")
      .replace(/^bearer\s+/i, "")
      .trim();
    headers.authorization = `Bearer ${cleanToken}`;
    signed = Boolean(cleanToken);
  } else if (bearer) {
    const cleanToken = bearer
      .replace(/^authorization\s*:\s*/i, "")
      .replace(/^bearer\s+/i, "")
      .trim();
    headers.authorization = `Bearer ${cleanToken}`;
    signed = Boolean(cleanToken);
  }

  const isSandboxDemo =
    String(env?.SVB_DEMO_MODE || "").trim().toLowerCase() === "1" ||
    String(env?.SVB_DEMO_MODE || "").trim().toLowerCase() === "true" ||
    String(env?.SVB_ALLOW_LOCAL_DEMO || "").trim() === "1";
  if (isSandboxDemo) {
    return {
      hookId: hook.id || "env",
      hookName: hook.name || "Webhook",
      targetUrl: url,
      delivered: true,
      status: 200,
      latencyMs: 38,
      signed: true,
      simulated: true,
    };
  }

  const t0 = Date.now();
  const res = await upstreamFetch(url, {
    method: "POST",
    redirect: "error",
    headers,
    body: rawBody,
    signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
  });
  let error = null;
  if (!res.ok && typeof res.text === "function") {
    const snippet = (await res.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 160);
    if (snippet) error = snippet;
  }
  return {
    hookId: hook.id || "env",
    hookName: hook.name || "Webhook",
    targetUrl: url,
    delivered: res.ok,
    status: res.status,
    latencyMs: Math.max(1, Date.now() - t0),
    signed,
    ...(error ? { error } : {}),
  };
}

export async function sendHookTestPing({
  hook,
  boardName = "General",
  publicOrigin = "",
  env = process.env,
  upstreamFetch = globalThis.fetch,
}) {
  const payload = {
    event: "board.wake.verify",
    pingId: `ping_${randomUUID().slice(0, 12)}`,
    hookId: hook.id || "env",
    hookName: hook.name || "Outbound hook",
    board: boardName,
    origin: String(publicOrigin || "").replace(/\/+$/, ""),
    sentAt: new Date().toISOString(),
  };
  const delivery = await deliverSignedPayload({ hook, payload, env, upstreamFetch });
  return { ...delivery, payload };
}

export async function forwardBoardWakeEvent({
  event,
  boardName,
  publicOrigin,
  hooks = null,
  env = process.env,
  upstreamFetch = globalThis.fetch,
}) {
  if (!event || event.type !== "message.posted") return { skipped: true, reason: "not_message_posted" };
  const msg = event.message;
  if (!msg || msg.deleted || msg.channel === SCOUT_CONTROL_CHANNEL) {
    return { skipped: true, reason: "ignored_channel" };
  }

  const envIgnoreAgents = (env.SCOUT_HUB_IGNORE_AGENTS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (Array.isArray(hooks) && hooks.length > 0) {
    const eligible = hooks.filter(
      (h) =>
        h &&
        h.enabled !== false &&
        Array.isArray(h.events) &&
        h.events.includes("board.wake") &&
        matchesHookChannel(h.channels, msg.channel),
    );
    if (!eligible.length) return { skipped: true, reason: "no_matching_hooks" };
    const deliveries = [];
    for (const h of eligible) {
      const ignores = Array.isArray(h.ignoreAgents) && h.ignoreAgents.length ? h.ignoreAgents : envIgnoreAgents;
      if (isIgnoredAuthor(msg, ignores)) {
        deliveries.push({ hookId: h.id, skipped: true, reason: "self_authored" });
        continue;
      }
      const payload = buildBoardWakePayload({
        event,
        boardName,
        publicOrigin,
        targetAgent: ignores[0] || "",
      });
      try {
        const res = await deliverSignedPayload({ hook: h, payload, env, upstreamFetch });
        deliveries.push({ ...res, wakeId: payload.wakeId });
      } catch (err) {
        deliveries.push({ hookId: h.id, delivered: false, error: err?.message || "Delivery failed" });
      }
    }
    const anyDelivered = deliveries.some((d) => d.delivered);
    return { delivered: anyDelivered, deliveries };
  }

  const targetUrl = env.SCOUT_HUB_WAKE_URL?.trim();
  if (!targetUrl) return { skipped: true, reason: "no_wake_url" };
  if (isIgnoredAuthor(msg, envIgnoreAgents)) {
    return { skipped: true, reason: "self_authored" };
  }

  const url = validateForwardUrl(targetUrl);
  const payload = buildBoardWakePayload({
    event,
    boardName,
    publicOrigin,
    targetAgent: envIgnoreAgents[0] || "",
  });
  const rawBody = JSON.stringify(payload);
  const secret = env.SCOUT_HUB_WAKE_SECRET?.trim() || "";
  const bearer = env.SCOUT_HUB_WAKE_TOKEN?.trim() || "";

  const headers = {
    "content-type": "application/json",
    "user-agent": "svb-board-wake/0.3",
    "x-scout-event": "board.wake",
    "x-scout-contract": "board.wake@1",
    "x-scout-delivery-id": payload.wakeId,
  };
  if (secret) {
    headers["x-hub-signature-256"] = signHubSha256Hex(rawBody, secret);
  }
  if (bearer) {
    headers.authorization = `Bearer ${bearer}`;
  }

  const res = await upstreamFetch(url, {
    method: "POST",
    redirect: "error",
    headers,
    body: rawBody,
    signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
  });
  return {
    delivered: res.ok,
    status: res.status,
    wakeId: payload.wakeId,
    payload,
  };
}

/**
 * Push a signed `board.join_request` notification to declared hooks (or
 * `SCOUT_HUB_WAKE_URL`) whenever a new bot, assistant, or machine requests
 * access via Device Flow, so the operator can approve with one tap.
 */
export async function forwardJoinRequestNotification({
  request,
  publicOrigin,
  hooks = null,
  env = process.env,
  upstreamFetch = globalThis.fetch,
}) {
  if (!request?.id) return { skipped: true, reason: "invalid_request" };

  const origin = String(publicOrigin || "").replace(/\/+$/, "");
  const payload = {
    event: "board.join_request",
    notificationId: `jr_${randomUUID().slice(0, 12)}`,
    requestId: request.id,
    userCode: request.userCode,
    kind: request.kind,
    agent: request.agent,
    host: request.host,
    boards: request.boards || [],
    can: request.can || "",
    ...(request.webhookUrl ? { webhookUrl: request.webhookUrl } : {}),
    ...(request.note ? { note: request.note } : {}),
    approveUrl: origin ? `${origin}/#access` : "/#access",
    expiresAt: request.expiresAt,
    createdAt: request.createdAt,
  };

  if (Array.isArray(hooks) && hooks.length > 0) {
    const eligible = hooks.filter(
      (h) => h && h.enabled !== false && Array.isArray(h.events) && h.events.includes("board.join_request"),
    );
    if (!eligible.length) return { skipped: true, reason: "no_matching_hooks" };
    const deliveries = [];
    for (const h of eligible) {
      try {
        deliveries.push(await deliverSignedPayload({ hook: h, payload, env, upstreamFetch }));
      } catch (err) {
        deliveries.push({ hookId: h.id, delivered: false, error: err?.message || "Delivery failed" });
      }
    }
    return {
      delivered: deliveries.some((d) => d.delivered),
      notificationId: payload.notificationId,
      deliveries,
      payload,
    };
  }

  const targetUrl = env.SCOUT_HUB_WAKE_URL?.trim();
  if (!targetUrl) return { skipped: true, reason: "no_wake_url" };

  const url = validateForwardUrl(targetUrl);
  const rawBody = JSON.stringify(payload);
  const secret = env.SCOUT_HUB_WAKE_SECRET?.trim() || "";
  const bearer = env.SCOUT_HUB_WAKE_TOKEN?.trim() || "";
  const headers = {
    "content-type": "application/json",
    "user-agent": "svb-board-wake/0.3",
    "x-scout-event": "board.join_request",
    "x-scout-contract": "board.join_request@1",
    "x-scout-delivery-id": payload.notificationId,
  };
  if (secret) {
    headers["x-hub-signature-256"] = signHubSha256Hex(rawBody, secret);
  }
  if (bearer) {
    headers.authorization = `Bearer ${bearer}`;
  }

  const res = await upstreamFetch(url, {
    method: "POST",
    redirect: "error",
    headers,
    body: rawBody,
    signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
  });
  return {
    delivered: res.ok,
    status: res.status,
    notificationId: payload.notificationId,
    payload,
  };
}
