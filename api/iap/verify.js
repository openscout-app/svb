import { sendJson } from "../../lib/http.mjs";
import { createTokenBroker, resolveRequestUrl } from "../../lib/dpop.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST" && req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  try {
    const broker = createTokenBroker();
    const { claims } = broker.verifyRequest({
      authorizationHeader: req.headers?.authorization,
      dpopHeader: req.headers?.dpop,
      method: req.method,
      url: resolveRequestUrl(req),
    });
    sendJson(res, 200, { ok: true, claims });
  } catch (error) {
    sendJson(res, error?.status || 401, { ok: false, error: error?.message || "DPoP verification failed" });
  }
}
