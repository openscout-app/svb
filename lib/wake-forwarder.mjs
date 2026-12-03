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

export async function forwardBoardWakeEvent({
  event,
  boardName,
  publicOrigin,
  env = process.env,
  upstreamFetch = globalThis.fetch,
}) {
  const targetUrl = env.SCOUT_HUB_WAKE_URL?.trim();
  if (!targetUrl) return { skipped: true, reason: "no_wake_url" };
  if (!event || event.type !== "message.posted") return { skipped: true, reason: "not_message_posted" };
  const msg = event.message;
  if (!msg || msg.deleted || msg.channel === SCOUT_CONTROL_CHANNEL) {
    return { skipped: true, reason: "ignored_channel" };
  }

  const ignoreAgents = (env.SCOUT_HUB_IGNORE_AGENTS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (isIgnoredAuthor(msg, ignoreAgents)) {
    return { skipped: true, reason: "self_authored" };
  }

  const url = validateForwardUrl(targetUrl);
  const payload = buildBoardWakePayload({
    event,
    boardName,
    publicOrigin,
    targetAgent: ignoreAgents[0] || "",
  });
  const rawBody = JSON.stringify(payload);
  const secret = env.SCOUT_HUB_WAKE_SECRET?.trim() || "";
  const bearer = env.SCOUT_HUB_WAKE_TOKEN?.trim() || "";

  const headers = {
    "content-type": "application/json",
    "user-agent": "svb-board-wake/0.2",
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
 * Push a signed `board.join_request` notification to `SCOUT_HUB_WAKE_URL`
 * whenever a new bot, assistant, or machine requests access via Device Flow,
 * so the operator can approve with one tap.
 */
export async function forwardJoinRequestNotification({
  request,
  publicOrigin,
  env = process.env,
  upstreamFetch = globalThis.fetch,
}) {
  const targetUrl = env.SCOUT_HUB_WAKE_URL?.trim();
  if (!targetUrl) return { skipped: true, reason: "no_wake_url" };
  if (!request?.id) return { skipped: true, reason: "invalid_request" };

  const url = validateForwardUrl(targetUrl);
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
  const rawBody = JSON.stringify(payload);
  const secret = env.SCOUT_HUB_WAKE_SECRET?.trim() || "";
  const bearer = env.SCOUT_HUB_WAKE_TOKEN?.trim() || "";
  const headers = {
    "content-type": "application/json",
    "user-agent": "svb-board-wake/0.3",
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
