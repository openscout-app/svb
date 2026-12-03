import { readJsonBody, sendJson } from "../../lib/http.mjs";
import {
  createTokenBroker,
  resolveRequestOrigin,
  resolveRequestUrl,
} from "../../lib/dpop.mjs";
import { openDurableRegistry } from "../../lib/iap-store.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  try {
    const body = await readJsonBody(req);
    const store = await openDurableRegistry();
    const broker = createTokenBroker({ registry: store.registry });
    const issuer = resolveRequestOrigin(req);
    const joined = await broker.joinWithCode({
      code: body.code,
      host: body.host || "",
      publicKeyJwk: body.publicKeyJwk,
      dpopHeader: req.headers?.dpop || req.headers?.DPoP || "",
      method: "POST",
      url: resolveRequestUrl(req),
      issuer,
    });
    await store.save();
    sendJson(res, 201, {
      issuer,
      ...joined,
    });
  } catch (error) {
    sendJson(res, error?.status || 500, { error: error?.message || "Join failed" });
  }
}
