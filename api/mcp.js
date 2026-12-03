import { readJsonBody, sendJson } from "../lib/http.mjs";
import { resolveRequestOrigin } from "../lib/dpop.mjs";
import { handleMcpJsonRpc, MCP_TOOLS } from "../lib/mcp-board.mjs";

export default async function handler(req, res) {
  const issuer = resolveRequestOrigin(req);
  if (req.method === "GET") {
    sendJson(res, 200, {
      name: "svb-board-mcp",
      transport: "streamable-http",
      endpoint: `${issuer}/api/mcp`,
      instructionsUrl: `${issuer}/agents.md`,
      tools: MCP_TOOLS.map((t) => t.name),
    });
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  try {
    const rpc = await readJsonBody(req);
    const outcome = await handleMcpJsonRpc({
      rpc,
      issuer,
      authorizationHeader: req.headers?.authorization || "",
    });
    if (outcome.body === null) {
      res.statusCode = outcome.status;
      res.end();
      return;
    }
    sendJson(res, outcome.status, outcome.body);
  } catch (error) {
    sendJson(res, 400, {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: error?.message || "Parse error" },
    });
  }
}
