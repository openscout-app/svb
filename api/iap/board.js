import { readJsonBody, sendJson } from "../../lib/http.mjs";
import {
  buildDefaultCan,
  createTokenBroker,
  resolveRequestUrl,
} from "../../lib/dpop.mjs";
import { openDurableRegistry } from "../../lib/iap-store.mjs";
import { runScopedBoardAction, runScopedHostCheckin } from "../../lib/control-plane.mjs";

function matchesAllowedBoard(allowedBoards, requestedBoard) {
  if (!Array.isArray(allowedBoards) || allowedBoards.length === 0) return true;
  if (allowedBoards.includes("*")) return true;
  if (!requestedBoard) return true;
  const needle = String(requestedBoard).trim().toLowerCase();
  return allowedBoards.some((b) => String(b).trim().toLowerCase() === needle);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  try {
    const store = await openDurableRegistry();
    const broker = createTokenBroker({ registry: store.registry });
    const { claims, identity } = broker.verifyRequest({
      authorizationHeader: req.headers?.authorization || "",
      dpopHeader: req.headers?.dpop || req.headers?.DPoP || "",
      method: "POST",
      url: resolveRequestUrl(req),
    });

    const body = await readJsonBody(req);
    const requestedBoard = String(body.board || "").trim() || (Array.isArray(claims.boards) && claims.boards[0]) || "";
    if (!matchesAllowedBoard(claims.boards, requestedBoard)) {
      sendJson(res, 403, { error: `Board "${requestedBoard}" is not permitted for this lease.` });
      return;
    }

    // Machine A check-in: locked strictly to this host's own scout-host@2 card.
    if (String(body.action || "").trim().toLowerCase() === "host-checkin") {
      if (identity.kind !== "dpop") {
        sendJson(res, 403, { error: "host-checkin requires a DPoP machine identity." });
        return;
      }
      const outcome = await runScopedHostCheckin({
        boardId: requestedBoard,
        host: claims.host,
        state: body.state || "online",
        agentCount: body.agentCount,
        specs: body.specs || null,
      });
      sendJson(res, 200, { ok: true, agent: claims.agent, ...outcome });
      return;
    }

    const effectiveCan = claims.can || buildDefaultCan(claims.channels);
    const outcome = await runScopedBoardAction({
      boardId: requestedBoard,
      agent: claims.agent,
      can: effectiveCan,
      action: body.action,
      channel: body.channel || "",
      text: body.text || "",
      messageId: body.messageId || "",
      emoji: body.emoji || "",
      limit: body.limit,
      after: body.after || "",
    });

    sendJson(res, 200, {
      ok: true,
      host: claims.host,
      agent: claims.agent,
      ...outcome,
    });
  } catch (error) {
    sendJson(res, error?.status || 500, { error: error?.message || "Scoped board action failed" });
  }
}
