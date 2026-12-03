import { isAuthorized } from "../lib/auth.mjs";
import { listBoardMessages, postBoardMessage } from "../lib/control-plane.mjs";
import { readJsonBody, sendJson } from "../lib/http.mjs";

export default async function handler(req, res) {
  if (!isAuthorized(req)) {
    sendJson(res, 401, {
      error: "Owner authentication required",
      authRequired: Boolean(process.env.CONSOLE_ACCESS_TOKEN?.trim()),
    });
    return;
  }

  try {
    if (req.method === "GET") {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const boardId = url.searchParams.get("board") || url.searchParams.get("boardId") || "";
      const channel = url.searchParams.get("channel") || "general";
      const limit = Number(url.searchParams.get("limit") || 60);
      const after = url.searchParams.get("after") || "";
      const feed = await listBoardMessages({ boardId, channel, limit, after });
      sendJson(res, 200, feed);
      return;
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const outcome = await postBoardMessage({
        boardId: body.boardId || body.board || "",
        channel: body.channel || "general",
        action: body.action || "post",
        text: body.text || "",
        messageId: body.messageId || "",
        emoji: body.emoji || "",
      });
      sendJson(res, 200, outcome);
      return;
    }

    sendJson(res, 405, { error: "Method not allowed" });
  } catch (error) {
    sendJson(res, error?.status || 500, { error: error?.message || "Board messages error" });
  }
}
