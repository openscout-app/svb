import { isAuthorized } from "../../lib/auth.mjs";
import { readJsonBody, sendJson } from "../../lib/http.mjs";
import { createTokenBroker, resolveRequestOrigin } from "../../lib/dpop.mjs";
import { openDurableRegistry } from "../../lib/iap-store.mjs";

export default async function handler(req, res) {
  if (!isAuthorized(req)) {
    sendJson(res, 401, { error: "Console access token required", authRequired: true });
    return;
  }
  try {
    const store = await openDurableRegistry();
    const { registry } = store;
    if (req.method === "GET") {
      const broker = createTokenBroker({ registry });
      sendJson(res, 200, {
        issuer: resolveRequestOrigin(req),
        capabilities: broker.capabilities(),
        identities: registry.list(),
      });
      return;
    }
    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const enrolled = registry.enroll(body);
      await store.save();
      sendJson(res, 201, { identity: enrolled });
      return;
    }
    if (req.method === "DELETE") {
      const body = await readJsonBody(req);
      const revoked = registry.revoke(body.host);
      await store.save();
      sendJson(res, 200, { identity: revoked });
      return;
    }
    sendJson(res, 405, { error: "Method not allowed" });
  } catch (error) {
    sendJson(res, error?.status || 500, { error: error?.message || "Identity registry error" });
  }
}
