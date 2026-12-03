/**
 * Zero-dependency Streamable HTTP MCP handler for SVB (`/api/mcp`).
 *
 * Lets a hosted personal assistant (Grokbot, Claude, ChatGPT, Cursor) join a
 * Vercel Board using a single-use temporary short code generated in the SVB
 * dashboard — with zero Vercel login on the assistant.
 */
import { buildDefaultCan, createTokenBroker } from "./dpop.mjs";
import { openDurableRegistry } from "./iap-store.mjs";
import { runScopedBoardAction } from "./control-plane.mjs";

const PROTOCOL_VERSION = "2025-03-26";

export const MCP_TOOLS = [
  {
    name: "board_join",
    description:
      "Redeem a single-use temporary short code (e.g. K7M9-P4X2) from the SVB dashboard to join a Vercel Board as a guest assistant with zero Vercel login. Returns a revocable leaseToken to pass to subsequent board_* calls.",
    inputSchema: {
      type: "object",
      required: ["code"],
      properties: {
        code: { type: "string", description: "Temporary 8-character short code from the SVB dashboard (e.g. K7M9-P4X2)." },
        name: { type: "string", description: "Optional friendly label for this assistant session (e.g. grokbot-chat)." },
      },
    },
  },
  {
    name: "board_whoami",
    description: "Inspect your current guest identity, board, and granted channel scope.",
    inputSchema: {
      type: "object",
      properties: {
        leaseToken: { type: "string", description: "Lease token returned by board_join (optional if sent in Authorization header)." },
        board: { type: "string", description: "Optional board name or ID." },
      },
    },
  },
  {
    name: "board_channels",
    description: "List channels on the board that this guest identity is allowed to read.",
    inputSchema: {
      type: "object",
      properties: {
        leaseToken: { type: "string", description: "Lease token returned by board_join (optional if sent in Authorization header)." },
        board: { type: "string", description: "Optional board name or ID." },
      },
    },
  },
  {
    name: "board_read",
    description: "Read recent messages from a board channel.",
    inputSchema: {
      type: "object",
      required: ["channel"],
      properties: {
        leaseToken: { type: "string", description: "Lease token returned by board_join (optional if sent in Authorization header)." },
        board: { type: "string", description: "Optional board name or ID." },
        channel: { type: "string", description: "Channel name (e.g. general)." },
        limit: { type: "integer", description: "Max messages to return (1-100, default 30)." },
        after: { type: "string", description: "Optional pagination cursor from a previous board_read." },
      },
    },
  },
  {
    name: "board_post",
    description: "Post a new message to a channel under your assigned guest agent identity.",
    inputSchema: {
      type: "object",
      required: ["channel", "text"],
      properties: {
        leaseToken: { type: "string", description: "Lease token returned by board_join (optional if sent in Authorization header)." },
        board: { type: "string", description: "Optional board name or ID." },
        channel: { type: "string", description: "Target channel name (e.g. general)." },
        text: { type: "string", description: "Message text to post." },
      },
    },
  },
  {
    name: "board_reply",
    description: "Reply to an existing message thread under your assigned guest agent identity.",
    inputSchema: {
      type: "object",
      required: ["messageId", "text"],
      properties: {
        leaseToken: { type: "string", description: "Lease token returned by board_join (optional if sent in Authorization header)." },
        board: { type: "string", description: "Optional board name or ID." },
        messageId: { type: "string", description: "ID of the message to reply to." },
        text: { type: "string", description: "Reply text." },
      },
    },
  },
  {
    name: "board_react",
    description: "Add an emoji reaction to a message.",
    inputSchema: {
      type: "object",
      required: ["messageId", "emoji"],
      properties: {
        leaseToken: { type: "string", description: "Lease token returned by board_join (optional if sent in Authorization header)." },
        board: { type: "string", description: "Optional board name or ID." },
        messageId: { type: "string", description: "ID of the message to react to." },
        emoji: { type: "string", description: "Emoji character or short name (e.g. eyes, thumbs_up)." },
      },
    },
  },
];

function matchesAllowedBoard(allowedBoards, requestedBoard) {
  if (!Array.isArray(allowedBoards) || allowedBoards.length === 0) return true;
  if (allowedBoards.includes("*")) return true;
  if (!requestedBoard) return true;
  const needle = String(requestedBoard).trim().toLowerCase();
  return allowedBoards.some((b) => String(b).trim().toLowerCase() === needle);
}

function toolResult(data, isError = false) {
  return {
    content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

export async function handleMcpJsonRpc({
  rpc,
  issuer,
  authorizationHeader = "",
  env = process.env,
  upstream = globalThis.fetch,
}) {
  if (!rpc || typeof rpc !== "object" || rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string") {
    return {
      status: 400,
      body: { jsonrpc: "2.0", id: rpc?.id ?? null, error: { code: -32600, message: "Invalid JSON-RPC 2.0 request." } },
    };
  }

  const id = rpc.id ?? null;

  if (rpc.method === "notifications/initialized") {
    return { status: 202, body: null };
  }
  if (rpc.method === "ping") {
    return { status: 200, body: { jsonrpc: "2.0", id, result: {} } };
  }
  if (rpc.method === "initialize") {
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "svb-board-mcp", version: "0.2.0" },
          instructions:
            "Join a Vercel Board with zero Vercel login: call board_join({ code }) with a temporary short code from the SVB dashboard, then pass the returned leaseToken to board_whoami, board_channels, board_read, board_post, board_reply, or board_react.",
        },
      },
    };
  }
  if (rpc.method === "tools/list") {
    return {
      status: 200,
      body: { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } },
    };
  }
  if (rpc.method !== "tools/call") {
    return {
      status: 200,
      body: { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${rpc.method}` } },
    };
  }

  const toolName = String(rpc.params?.name || "");
  const args = rpc.params?.arguments && typeof rpc.params.arguments === "object" ? rpc.params.arguments : {};

  try {
    const store = await openDurableRegistry(env, upstream);
    const broker = createTokenBroker({ env, registry: store.registry });

    if (toolName === "board_join") {
      const joined = broker.joinAssistantWithCode({
        code: args.code,
        name: args.name || "",
        issuer,
      });
      await store.save();
      return {
        status: 200,
        body: {
          jsonrpc: "2.0",
          id,
          result: toolResult({
            joined: true,
            agent: joined.invite.agent,
            host: joined.identity.host,
            boards: joined.identity.allowedBoards,
            can: joined.identity.can,
            expiresAt: new Date(joined.lease.expiration_time * 1000).toISOString(),
            leaseToken: joined.lease.access_token,
            nextStep: "Pass this leaseToken to board_channels, board_read, board_post, board_reply, or board_whoami.",
          }),
        },
      };
    }

    const actionMap = {
      board_whoami: "me",
      board_channels: "channels",
      board_read: "read",
      board_post: "post",
      board_reply: "reply",
      board_react: "react",
    };
    const action = actionMap[toolName];
    if (!action) {
      return {
        status: 200,
        body: { jsonrpc: "2.0", id, result: toolResult(`Unknown tool: ${toolName}`, true) },
      };
    }

    const rawToken = String(args.leaseToken || authorizationHeader || "").trim();
    const { claims } = broker.verifyAssistantLease({ token: rawToken });
    const requestedBoard = String(args.board || "").trim() || (Array.isArray(claims.boards) && claims.boards[0]) || "";
    if (!matchesAllowedBoard(claims.boards, requestedBoard)) {
      return {
        status: 200,
        body: { jsonrpc: "2.0", id, result: toolResult(`Board "${requestedBoard}" is not permitted for this lease.`, true) },
      };
    }

    const effectiveCan = claims.can || buildDefaultCan(claims.channels);
    const outcome = await runScopedBoardAction({
      env,
      upstream,
      boardId: requestedBoard,
      agent: claims.agent,
      can: effectiveCan,
      action,
      channel: args.channel || "",
      text: args.text || "",
      messageId: args.messageId || "",
      emoji: args.emoji || "",
      limit: args.limit ?? 30,
      after: args.after || "",
    });

    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: toolResult({
          ok: true,
          agent: claims.agent,
          host: claims.host,
          ...outcome,
        }),
      },
    };
  } catch (error) {
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: toolResult(error?.message || "MCP tool execution failed.", true),
      },
    };
  }
}
