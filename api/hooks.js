import { isAuthorized } from "../lib/auth.mjs";
import {
  deleteDeclaredHook,
  listDeclaredHooks,
  recordHookDelivery,
  upsertDeclaredHook,
} from "../lib/control-plane.mjs";
import { resolveRequestOrigin } from "../lib/dpop.mjs";
import { readJsonBody, sendJson } from "../lib/http.mjs";
import { HOOK_PAYLOAD_CONTRACTS, sendHookTestPing } from "../lib/wake-forwarder.mjs";

export default async function handler(req, res) {
  if (!isAuthorized(req)) {
    sendJson(res, 401, {
      error: "Owner authentication required",
      authRequired: Boolean(process.env.CONSOLE_ACCESS_TOKEN?.trim()),
    });
    return;
  }

  const origin = resolveRequestOrigin(req);

  try {
    if (req.method === "GET") {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const boardId = url.searchParams.get("board") || url.searchParams.get("boardId") || "";
      const data = await listDeclaredHooks({ boardId });
      sendJson(res, 200, {
        ...data,
        contracts: HOOK_PAYLOAD_CONTRACTS,
      });
      return;
    }

    if (req.method !== "POST") {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    const body = await readJsonBody(req);
    const boardId = body.boardId || body.board || "";
    const action = String(body.action || "upsert").trim().toLowerCase();

    if (action === "upsert" || action === "toggle") {
      const hookInput = action === "toggle"
        ? { id: body.id, enabled: Boolean(body.enabled) }
        : (body.hook || body);
      const updated = await upsertDeclaredHook({ boardId, hook: hookInput });
      sendJson(res, 200, {
        ok: true,
        ...updated,
        contracts: HOOK_PAYLOAD_CONTRACTS,
      });
      return;
    }

    if (action === "delete") {
      const updated = await deleteDeclaredHook({ boardId, id: body.id });
      sendJson(res, 200, {
        ok: true,
        ...updated,
        contracts: HOOK_PAYLOAD_CONTRACTS,
      });
      return;
    }

    if (action === "test") {
      const listed = await listDeclaredHooks({ boardId });
      const hook = listed.hooks.find((h) => h.id === body.id);
      if (!hook) {
        sendJson(res, 404, { error: `Unknown hook "${body.id}".` });
        return;
      }
      let result;
      try {
        result = await sendHookTestPing({
          hook,
          boardName: listed.board?.name || "General",
          publicOrigin: origin,
        });
      } catch (pingErr) {
        result = {
          hookId: hook.id,
          hookName: hook.name,
          targetUrl: hook.targetUrl,
          delivered: false,
          status: 0,
          latencyMs: 0,
          signed: false,
          error: pingErr?.message || "Test ping failed",
        };
      }
      await recordHookDelivery({ boardId: listed.board?.id || boardId, id: hook.id, result }).catch(() => null);
      const refreshed = await listDeclaredHooks({ boardId: listed.board?.id || boardId });
      sendJson(res, 200, {
        ok: Boolean(result.delivered),
        test: result,
        ...refreshed,
        contracts: HOOK_PAYLOAD_CONTRACTS,
      });
      return;
    }

    sendJson(res, 400, { error: `Unsupported hook action: ${action}` });
  } catch (error) {
    sendJson(res, error?.status || 500, { error: error?.message || "Hooks error" });
  }
}
