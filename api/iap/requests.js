import { isAuthorized } from "../../lib/auth.mjs";
import { readJsonBody, sendJson } from "../../lib/http.mjs";
import { createTokenBroker, resolveRequestOrigin } from "../../lib/dpop.mjs";
import { listDeclaredHooks } from "../../lib/control-plane.mjs";
import { openDurableRegistry } from "../../lib/iap-store.mjs";
import { forwardJoinRequestNotification } from "../../lib/wake-forwarder.mjs";

export default async function handler(req, res) {
  const issuer = resolveRequestOrigin(req);

  try {
    if (req.method === "GET") {
      if (!isAuthorized(req)) {
        sendJson(res, 401, {
          error: "Owner authentication required",
          authRequired: Boolean(process.env.CONSOLE_ACCESS_TOKEN?.trim()),
        });
        return;
      }
      const store = await openDurableRegistry();
      sendJson(res, 200, {
        issuer,
        requests: store.registry.listJoinRequests(),
      });
      return;
    }

    if (req.method !== "POST") {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    const body = await readJsonBody(req);
    const action = String(body.action || "create").trim().toLowerCase();

    if (action === "approve" || action === "deny") {
      if (!isAuthorized(req)) {
        sendJson(res, 401, {
          error: "Owner authentication required",
          authRequired: Boolean(process.env.CONSOLE_ACCESS_TOKEN?.trim()),
        });
        return;
      }
      const store = await openDurableRegistry();
      const result = action === "approve"
        ? store.registry.approveJoinRequest(body)
        : store.registry.denyJoinRequest(body);
      await store.save();
      sendJson(res, 200, {
        ok: true,
        action,
        ...result,
        requests: store.registry.listJoinRequests(),
        identities: store.registry.list(),
      });
      return;
    }

    if (action === "poll") {
      const store = await openDurableRegistry();
      const broker = createTokenBroker({ registry: store.registry });
      const polled = broker.pollJoinRequest({
        requestId: body.requestId || body.id,
        pollToken: body.pollToken,
        issuer,
      });
      if (polled.claimed) {
        await store.save();
      }
      sendJson(res, 200, {
        status: polled.status,
        request: polled.request,
        ...(polled.identity ? { identity: polled.identity } : {}),
        ...(polled.lease ? { lease: polled.lease, leaseToken: polled.lease.access_token } : {}),
      });
      return;
    }

    if (action === "create") {
      const store = await openDurableRegistry();
      const created = store.registry.createJoinRequest(body);
      await store.save();
      let notification = { skipped: true, reason: "no_wake_url" };
      try {
        const declared = await listDeclaredHooks({ boardId: created.request?.boards?.[0] || "" }).catch(() => ({ hooks: [] }));
        notification = await forwardJoinRequestNotification({
          request: created.request,
          publicOrigin: issuer,
          hooks: declared.hooks.length ? declared.hooks : null,
        });
      } catch (notifyErr) {
        notification = { delivered: false, error: notifyErr?.message || "Webhook notification failed" };
      }
      sendJson(res, 201, {
        requestId: created.requestId,
        userCode: created.userCode,
        pollToken: created.pollToken,
        ttlSeconds: created.ttlSeconds,
        status: "pending",
        approveUrl: `${issuer}/#access`,
        request: created.request,
        notification,
      });
      return;
    }

    sendJson(res, 400, { error: `Unsupported join request action: ${action}` });
  } catch (error) {
    sendJson(res, error?.status || 500, { error: error?.message || "Join request error" });
  }
}
