import { readJsonBody, sendJson } from "../../lib/http.mjs";
import {
  createTokenBroker,
  resolveRequestOrigin,
  resolveRequestUrl,
} from "../../lib/dpop.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  try {
    const body = await readJsonBody(req);
    const dpopHeader = String(req.headers?.dpop || body.dpop || "").trim();
    const broker = createTokenBroker();
    const issued = await broker.issueToken({
      dpopHeader,
      method: req.method,
      url: resolveRequestUrl(req),
      issuer: resolveRequestOrigin(req),
      host: body.host,
      agent: body.agent,
      board: body.board,
      channels: body.channels,
      scope: body.scope,
      audience: body.audience ?? body.aud,
      ttlSeconds: body.ttlSeconds ?? body.ttl,
    });
    sendJson(res, 200, issued);
  } catch (error) {
    sendJson(res, error?.status || 500, {
      error: error?.message || "DPoP token exchange failed",
      ...(error?.code ? { code: error.code } : {}),
    });
  }
}
