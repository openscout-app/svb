import { isAuthorized } from "../../lib/auth.mjs";
import { readJsonBody, sendJson } from "../../lib/http.mjs";
import { resolveRequestOrigin } from "../../lib/dpop.mjs";
import { openDurableRegistry } from "../../lib/iap-store.mjs";

export default async function handler(req, res) {
  if (!isAuthorized(req)) {
    sendJson(res, 401, { error: "Owner authentication required", authRequired: Boolean(process.env.CONSOLE_ACCESS_TOKEN?.trim()) });
    return;
  }
  const issuer = resolveRequestOrigin(req);

  try {
    const store = await openDurableRegistry();
    const { registry } = store;
    if (req.method === "GET") {
      sendJson(res, 200, {
        issuer,
        invites: registry.listInvites(),
        identities: registry.list(),
        requests: registry.listJoinRequests(),
      });
      return;
    }
    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const { code, ttlSeconds, invite } = registry.createInvite(body);
      await store.save();
      const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() || "";
      const bypassQuery = bypass ? `?x-vercel-protection-bypass=${encodeURIComponent(bypass)}` : "";
      sendJson(res, 201, {
        code,
        ttlSeconds,
        issuer,
        mcpUrl: `${issuer}/api/mcp${bypassQuery}`,
        agentsUrl: `${issuer}/agents.md${bypassQuery}`,
        recipeUrl: `${issuer}/personal-agent.md${bypassQuery}`,
        invite,
        joinCommand: bypass
          ? `npx @openscout/svb join ${code} --issuer ${issuer} --bypass ${bypass}`
          : `npx @openscout/svb join ${code} --issuer ${issuer}`,
      });
      return;
    }
    if (req.method === "DELETE") {
      const body = await readJsonBody(req);
      const revoked = registry.revokeInvite(body.id);
      await store.save();
      sendJson(res, 200, { invite: revoked });
      return;
    }
    sendJson(res, 405, { error: "Method not allowed" });
  } catch (error) {
    sendJson(res, error?.status || 500, { error: error?.message || "Invite error" });
  }
}
