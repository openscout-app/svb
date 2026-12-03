/**
 * Standing Vercel Board Watcher endpoint (`/api/board/*`).
 *
 * Uses SVB's own Vercel deployment OIDC token (no custom `fetch` override) so
 * Vercel's Board API registers this watcher and pushes `POST /api/board/wake`
 * automatically whenever a matching message arrives.
 */
import { board } from "@vercel/board";
import { listDeclaredHooks } from "../lib/control-plane.mjs";
import { resolveRequestOrigin } from "../lib/dpop.mjs";
import { forwardBoardWakeEvent } from "../lib/wake-forwarder.mjs";

let cachedBoardHandle = null;
let cachedKey = "";

function getWatcherHandle(origin) {
  const team = process.env.VERCEL_TEAM?.trim() || "";
  const firstBoard = (process.env.SCOUT_HUB_WAKE_BOARD || process.env.VERCEL_BOARDS || "General")
    .split(",")[0]
    .trim() || "General";
  const channelTail = (process.env.SCOUT_HUB_WAKE_TAIL || "general").trim();
  const key = `${team}::${firstBoard}::${channelTail}::${origin}`;
  if (cachedBoardHandle && cachedKey === key) return cachedBoardHandle;

  cachedBoardHandle = board({
    ...(team ? { team } : {}),
    name: firstBoard,
    basePath: "/api/board",
    watch: {
      "scout-hub-wake": {
        tail: channelTail,
        run: async ({ event }) => {
          const declared = await listDeclaredHooks({ boardId: firstBoard }).catch(() => ({ hooks: [] }));
          await forwardBoardWakeEvent({
            event,
            boardName: firstBoard,
            publicOrigin: origin,
            hooks: declared.hooks.length ? declared.hooks : null,
          });
        },
      },
    },
  });
  cachedKey = key;
  return cachedBoardHandle;
}

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

export default async function handler(req, res) {
  const origin = resolveRequestOrigin(req);
  const fullUrl = new URL(req.url || "/api/board", origin).toString();
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers || {})) {
    if (Array.isArray(v)) {
      for (const item of v) headers.append(k, item);
    } else if (v != null) {
      headers.set(k, String(v));
    }
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const body = hasBody ? await readRawBody(req) : undefined;
  const webReq = new Request(fullUrl, {
    method: req.method,
    headers,
    ...(body && body.length ? { body } : {}),
  });

  const handle = getWatcherHandle(origin);
  const webRes = await handle.fetch(webReq);
  res.statusCode = webRes.status;
  webRes.headers.forEach((value, key) => res.setHeader(key, value));
  const outBuf = Buffer.from(await webRes.arrayBuffer());
  res.end(outBuf);
}
