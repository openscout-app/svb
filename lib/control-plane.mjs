/**
 * Self-hosted Board-native Command & Control engine powered by `@vercel/board`.
 *
 * Zero external database required: every Board's `scout/control` channel stores
 * validated JSON blocks (`scout-channels@1`, `scout-host@1`, `scout-team-defaults@1`)
 * edited in place with optimistic revision CAS (`POST /messages/:id/edit`).
 *
 * Modes (auto-detected from environment):
 *  1. `vercel`: `VERCEL_TOKEN` + `VERCEL_TEAM` -> talks directly to `https://api.vercel.com`
 *  2. `url`:    `BOARD_URL` + `BOARD_TOKEN`    -> talks to any `@vercel/board` HTTP server
 *  3. `local`:  no token set                   -> boots real local `@vercel/board/backend-local`
 *               instances (in-memory or SQLite under `BOARD_DATA_DIR`) for instant self-hosted demos.
 */
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

export const VERCEL_API = "https://api.vercel.com";
export const SCOUT_CONTROL_CHANNEL = "scout/control";

const CHANNEL_PATTERN = /^[a-z0-9][a-z0-9._/-]{0,127}$/i;
const DELIVERIES = new Set(["mention", "direct-reply", "broadcast", "muted"]);

export const CONTROL_SCHEMAS = Object.freeze([
  {
    name: "scout-channels",
    version: 1,
    description: "Per-user Scout channel follow and delivery manifest",
    schema: {
      type: "object",
      required: ["channels"],
      additionalProperties: false,
      properties: {
        channels: {
          type: "object",
          additionalProperties: {
            type: "object",
            required: ["follow"],
            additionalProperties: false,
            properties: {
              follow: { type: "boolean" },
              role: { type: "string", minLength: 1, maxLength: 64 },
              delivery: { type: "string", enum: ["mention", "direct-reply", "broadcast", "muted"] },
              muted: { type: "boolean" },
            },
          },
        },
        updatedBy: { type: "string", maxLength: 128 },
        updatedAt: { type: "string", maxLength: 64 },
      },
    },
  },
  {
    name: "scout-host",
    version: 1,
    description: "Per-host Scout convergence and presence card",
    schema: {
      type: "object",
      required: ["host", "state", "appliedRevision", "following", "seenAt"],
      additionalProperties: false,
      properties: {
        host: { type: "string", minLength: 1, maxLength: 128 },
        nodeId: { type: "string", minLength: 1, maxLength: 128 },
        state: { type: "string", enum: ["online", "asleep", "offline"] },
        appliedRevision: { type: "integer", minimum: 0 },
        following: { type: "array", items: { type: "string", maxLength: 256 }, maxItems: 200 },
        agentCount: { type: "integer", minimum: 0 },
        seenAt: { type: "string", maxLength: 64 },
      },
    },
  },
  {
    name: "scout-host",
    version: 2,
    description: "Per-host Scout convergence, presence, and hardware/runtime specs card",
    schema: {
      type: "object",
      required: ["host", "state", "appliedRevision", "following", "seenAt"],
      additionalProperties: false,
      properties: {
        host: { type: "string", minLength: 1, maxLength: 128 },
        nodeId: { type: "string", minLength: 1, maxLength: 128 },
        state: { type: "string", enum: ["online", "asleep", "offline"] },
        appliedRevision: { type: "integer", minimum: 0 },
        following: { type: "array", items: { type: "string", maxLength: 256 }, maxItems: 200 },
        agentCount: { type: "integer", minimum: 0 },
        seenAt: { type: "string", maxLength: 64 },
        specs: {
          type: "object",
          additionalProperties: false,
          properties: {
            platform: { type: "string", maxLength: 64 },
            arch: { type: "string", maxLength: 32 },
            cpus: { type: "integer", minimum: 0 },
            memoryGb: { type: "number", minimum: 0 },
            nodeVersion: { type: "string", maxLength: 32 },
            scoutVersion: { type: "string", maxLength: 32 },
            harnesses: { type: "array", items: { type: "string", maxLength: 32 }, maxItems: 20 },
          },
        },
      },
    },
  },
  {
    name: "scout-team-defaults",
    version: 1,
    description: "Shared recommended channel defaults for a Board",
    schema: {
      type: "object",
      required: ["recommended"],
      additionalProperties: false,
      properties: {
        recommended: { type: "array", items: { type: "string", maxLength: 256 }, maxItems: 200 },
        roles: { type: "object", additionalProperties: { type: "string", maxLength: 64 } },
        updatedBy: { type: "string", maxLength: 128 },
        updatedAt: { type: "string", maxLength: 64 },
      },
    },
  },
  {
    name: "scout-iap",
    version: 1,
    description: "Durable SVB guest identities (public JWKs / assistant principals) and hashed short-code invites",
    schema: {
      type: "object",
      required: ["hosts", "invites"],
      additionalProperties: false,
      properties: {
        hosts: { type: "array", maxItems: 200 },
        invites: { type: "array", maxItems: 200 },
        updatedAt: { type: "string", maxLength: 64 },
      },
    },
  },
  {
    name: "scout-iap",
    version: 2,
    description: "Durable SVB guest identities, hashed short-code invites, and pending human-in-the-loop Device Flow join requests",
    schema: {
      type: "object",
      required: ["hosts", "invites"],
      additionalProperties: false,
      properties: {
        hosts: { type: "array", maxItems: 200 },
        invites: { type: "array", maxItems: 200 },
        requests: { type: "array", maxItems: 100 },
        updatedAt: { type: "string", maxLength: 64 },
      },
    },
  },
  {
    name: "scout-hooks",
    version: 1,
    description: "Declared outbound webhook listeners (event, payload contract, destination URL, and signing secret ref; never stores raw secrets)",
    schema: {
      type: "object",
      required: ["hooks"],
      additionalProperties: false,
      properties: {
        hooks: { type: "array", maxItems: 50 },
        updatedAt: { type: "string", maxLength: 64 },
      },
    },
  },
  {
    name: "scout-task",
    version: 1,
    description: "Structured task assignment, receipt, reply, and delivery envelope for agent-to-operator coordination on @vercel/board",
    schema: {
      type: "object",
      required: ["taskId", "title", "status"],
      additionalProperties: false,
      properties: {
        taskId: { type: "string", minLength: 1, maxLength: 64 },
        title: { type: "string", minLength: 1, maxLength: 240 },
        status: { type: "string", enum: ["assigned", "received", "in_progress", "replied", "delivered", "blocked"] },
        requester: { type: "string", maxLength: 128 },
        assignee: { type: "string", maxLength: 128 },
        priority: { type: "string", enum: ["low", "normal", "high", "urgent"] },
        summary: { type: "string", maxLength: 1000 },
        receipt: {
          type: "object",
          additionalProperties: false,
          properties: {
            by: { type: "string", maxLength: 128 },
            at: { type: "string", maxLength: 64 },
            note: { type: "string", maxLength: 400 },
          },
        },
        delivery: {
          type: "object",
          additionalProperties: false,
          properties: {
            summary: { type: "string", maxLength: 1000 },
            artifactUrl: { type: "string", maxLength: 512 },
            checks: { type: "string", maxLength: 240 },
            deliveredAt: { type: "string", maxLength: 64 },
          },
        },
      },
    },
  },
]);

/** Load `@vercel/board` from this package or the parent `scout` workspace when run directly from the repo. */
async function loadBoardSdk() {
  try {
    const sdk = await import("@vercel/board");
    const localMod = await import("@vercel/board/backend-local");
    return { board: sdk.board, local: localMod.local };
  } catch {
    const fallbackReq = createRequire(resolve(new URL("../../../packages/vercel-board-worker/package.json", import.meta.url).pathname));
    const sdkPath = fallbackReq.resolve("@vercel/board");
    const localPath = fallbackReq.resolve("@vercel/board/backend-local");
    const sdk = await import(sdkPath);
    const localMod = await import(localPath);
    return { board: sdk.board, local: localMod.local };
  }
}

export function formatControlBlock(summary, schemaName, version, data) {
  return `${summary}\n\n\`\`\`json#${schemaName}@${version}\n${JSON.stringify(data, null, 2)}\n\`\`\``;
}

export function extractControlBlock(message, schemaName, version = 1) {
  if (Array.isArray(message?.blocks)) {
    const found = message.blocks.find((b) => b?.schema === schemaName && b?.version === version);
    if (found?.data && typeof found.data === "object") return found.data;
  }
  const text = typeof message?.text === "string" ? message.text : "";
  const fence = new RegExp("```json#" + schemaName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "@" + String(version) + "\\s*\\n([\\s\\S]*?)\\n```");
  const match = fence.exec(text);
  if (!match?.[1]) return null;
  try {
    const parsed = JSON.parse(match[1]);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function stripControlBlock(text, schemaName, version = 1) {
  const raw = typeof text === "string" ? text : "";
  const fence = new RegExp("\\n*```json#" + schemaName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "@" + String(version) + "\\s*\\n[\\s\\S]*?\\n```\\n*", "g");
  return raw.replace(fence, "\n").trim();
}

export function isDemoMode(env = process.env) {
  const v = String(env?.SVB_DEMO_MODE || "").trim().toLowerCase();
  return v === "1" || v === "true" || String(env?.SVB_ALLOW_LOCAL_DEMO || "").trim() === "1";
}

export function detectMode(env = process.env) {
  if (isDemoMode(env)) return "local";
  if ((env.VERCEL_TOKEN?.trim() || env.VERCEL_BOARD_TOKEN?.trim()) && env.VERCEL_TEAM?.trim()) return "vercel";
  if (env.BOARD_URL?.trim() && env.BOARD_TOKEN?.trim()) return "url";
  if (env.VERCEL === "1" && env.SVB_ALLOW_LOCAL_DEMO !== "1") return "setup";
  return "local";
}

function strictFetch(allowedOrigin, token, upstream = globalThis.fetch) {
  return async (input, init = {}) => {
    const req = typeof Request !== "undefined" && input instanceof Request ? input : null;
    const url = new URL(req ? req.url : String(input));
    if (url.origin !== allowedOrigin) {
      throw new Error(`Refused request to ${url.origin}; credential is pinned to ${allowedOrigin} only.`);
    }
    const headers = new Headers(init.headers ?? req?.headers);
    headers.set("authorization", `Bearer ${token}`);
    return upstream(
      req ? new Request(req, { headers, redirect: "error" }) : url.toString(),
      req ? undefined : { ...init, headers, redirect: "error" },
    );
  };
}

async function ensureControlPlaneOnClient(client) {
  await client.createChannel(SCOUT_CONTROL_CHANNEL).catch(() => null);
  for (const schema of CONTROL_SCHEMAS) {
    await client.createSchema({
      name: schema.name,
      version: schema.version,
      description: schema.description,
      schema: schema.schema,
    }).catch(() => null);
  }
}

function normalizeChannelList(raw) {
  const list = Array.isArray(raw?.channels) ? raw.channels : Array.isArray(raw) ? raw : [];
  return list
    .map((c) => ({
      path: typeof c?.path === "string" ? c.path : typeof c?.name === "string" ? c.name : "",
      messages: Number.isInteger(c?.messages) ? c.messages : null,
      threads: Number.isInteger(c?.threads) ? c.threads : null,
    }))
    .filter((c) => c.path && c.path !== SCOUT_CONTROL_CHANNEL);
}

/** Build a ConsoleBoardSnapshot from any `@vercel/board` client handle. */
async function snapshotFromHandle(meta, client) {
  const [me, channelsPage, controlPage, schemasRaw] = await Promise.all([
    client.me(),
    client.channels({ limit: 200 }),
    client.channel(SCOUT_CONTROL_CHANNEL).messages({ limit: 100 }).catch(() => ({ messages: [] })),
    client.schemas().catch(() => []),
  ]);

  const mePrincipal = me?.principal ?? "local:user:operator";
  const rawChannels = normalizeChannelList(channelsPage);
  const rawMessages = Array.isArray(controlPage?.messages) ? controlPage.messages : [];
  const schemas = (Array.isArray(schemasRaw) ? schemasRaw : [])
    .filter((s) => typeof s?.name === "string" && Number.isInteger(s?.version))
    .map((s) => ({ name: s.name, version: s.version }));

  let myManifest = null;
  let manifestMessageId = null;
  let manifestRevision = 0;
  let manifestUpdatedAt = null;

  const teamDefaults = { messageId: null, revision: 0, recommended: [], roles: {} };
  const manifestsByPrincipal = new Map();
  const rawHostCards = [];
  const controlMessages = [];

  for (const msg of rawMessages) {
    if (!msg || msg.deleted || msg.from) continue;
    const id = String(msg.id ?? "");
    if (!id) continue;
    const labels = msg.labels && typeof msg.labels === "object" ? msg.labels : {};
    const kind = typeof labels.kind === "string" ? labels.kind : "note";
    const principal = typeof msg.by?.principal === "string" ? msg.by.principal : mePrincipal;
    const revision = Number.isInteger(msg.revision) ? msg.revision : Number.isInteger(msg.version) ? msg.version : 1;
    const editedAt = typeof msg.editedAt === "string" ? msg.editedAt : typeof msg.createdAt === "string" ? msg.createdAt : null;
    const summary = typeof msg.text === "string" ? msg.text.split("\n")[0]?.trim() || kind : kind;

    if (kind === "channels") {
      const parsed = extractControlBlock(msg, "scout-channels", 1);
      if (parsed?.channels) {
        const following = Object.entries(parsed.channels).filter(([, r]) => r?.follow).map(([ch]) => ch).sort();
        manifestsByPrincipal.set(principal, { revision, following });
        if (principal === mePrincipal) {
          myManifest = parsed;
          manifestMessageId = id;
          manifestRevision = revision;
          manifestUpdatedAt = parsed.updatedAt ?? editedAt;
        }
        controlMessages.push({ id, kind, schema: "scout-channels@1", principal, revision, editedAt, summary, labels, data: parsed });
      }
      continue;
    }

    if (kind === "host") {
      const parsedV2 = extractControlBlock(msg, "scout-host", 2);
      const parsed = parsedV2 ?? extractControlBlock(msg, "scout-host", 1);
      const hostSchema = parsedV2 ? "scout-host@2" : "scout-host@1";
      if (parsed && typeof parsed.host === "string") {
        rawHostCards.push({
          messageId: id,
          principal,
          host: parsed.host,
          nodeId: typeof parsed.nodeId === "string" ? parsed.nodeId : parsed.host,
          state: parsed.state === "online" || parsed.state === "asleep" || parsed.state === "offline" ? parsed.state : "offline",
          appliedRevision: Number.isInteger(parsed.appliedRevision) ? parsed.appliedRevision : 0,
          following: Array.isArray(parsed.following) ? parsed.following : [],
          agentCount: Number.isInteger(parsed.agentCount) ? parsed.agentCount : undefined,
          specs: parsed.specs && typeof parsed.specs === "object" ? parsed.specs : null,
          seenAt: typeof parsed.seenAt === "string" ? parsed.seenAt : (editedAt ?? new Date().toISOString()),
        });
        controlMessages.push({ id, kind, schema: hostSchema, principal, revision, editedAt, summary, labels, data: parsed });
      }
      continue;
    }

    if (kind === "team-defaults") {
      const parsed = extractControlBlock(msg, "scout-team-defaults", 1);
      if (parsed && Array.isArray(parsed.recommended)) {
        teamDefaults.messageId = id;
        teamDefaults.revision = revision;
        teamDefaults.recommended = parsed.recommended;
        teamDefaults.roles = parsed.roles && typeof parsed.roles === "object" ? parsed.roles : {};
        controlMessages.push({ id, kind, schema: "scout-team-defaults@1", principal, revision, editedAt, summary, labels, data: parsed });
      }
    }
  }

  const recommendedSet = new Set(teamDefaults.recommended);
  const channelNames = new Set(rawChannels.map((c) => c.path));
  for (const ch of Object.keys(myManifest?.channels ?? {})) channelNames.add(ch);
  for (const ch of teamDefaults.recommended) channelNames.add(ch);
  const channelStats = new Map(rawChannels.map((c) => [c.path, c]));

  const channels = [...channelNames].sort().map((channel) => {
    const rule = myManifest?.channels?.[channel];
    const stats = channelStats.get(channel);
    return {
      channel,
      messages: stats?.messages ?? null,
      threads: stats?.threads ?? null,
      follow: rule?.follow === true,
      role: rule?.role ?? teamDefaults.roles[channel] ?? null,
      delivery: rule?.delivery ?? (rule?.muted ? "muted" : "mention"),
      muted: rule?.muted === true || rule?.delivery === "muted",
      recommended: recommendedSet.has(channel),
    };
  });

  const hosts = rawHostCards.map((card) => {
    const targetRev = manifestsByPrincipal.get(card.principal)?.revision ?? manifestRevision;
    return { ...card, converged: targetRev === 0 || card.appliedRevision >= targetRev };
  });

  const teammates = [...manifestsByPrincipal.entries()].map(([principal, entry]) => ({
    principal,
    handle: principal.split(":").pop() ?? principal,
    revision: entry.revision,
    following: entry.following,
    hosts: hosts.filter((h) => h.principal === principal).map((h) => h.host),
  }));

  return {
    ...meta,
    status: "connected",
    statusMessage: null,
    principal: mePrincipal,
    manifestMessageId,
    manifestRevision,
    manifestUpdatedAt,
    channels,
    hosts,
    teamDefaults,
    teammates,
    controlMessages,
    schemas,
  };
}

/* ── local self-hosted @vercel/board instance pool (real @vercel/board) ───── */

let localPoolPromise = null;

async function getLocalPool(env = process.env) {
  if (!localPoolPromise) {
    localPoolPromise = createLocalPool(env);
  }
  return localPoolPromise;
}

export function resetLocalPoolForTests() {
  localPoolPromise = null;
}

async function seedLocalBoard(handle, config) {
  await ensureControlPlaneOnClient(handle);
  for (const ch of config.channels) {
    await handle.createChannel(ch.path).catch(() => null);
    if (ch.seedMessage) {
      const existing = await handle.channel(ch.path).messages({ limit: 1 }).catch(() => ({ messages: [] }));
      if (!existing.messages?.length) {
        const seedActor = ch.seedAs ? handle.as(ch.seedAs) : handle;
        const root = await seedActor.post(ch.path, { text: ch.seedMessage, id: `seed-${config.id}-${ch.path.replaceAll("/", "-")}`, noSync: true });
        if (Array.isArray(ch.seedThread) && root?.id) {
          for (const item of ch.seedThread) {
            const actor = item.as ? handle.as(item.as) : handle;
            if (item.reply) {
              await actor.reply(root.id, item.text).catch(() => null);
            } else {
              const posted = await actor.post(ch.path, { text: item.text, noSync: true }).catch(() => null);
              if (posted?.id && item.react) {
                await handle.react(posted.id, item.react).catch(() => null);
              }
            }
          }
        }
      }
    }
  }
  const existingControl = await handle.channel(SCOUT_CONTROL_CHANNEL).messages({ limit: 50 }).catch(() => ({ messages: [] }));
  if (existingControl.messages?.length) return;

  const nowIso = new Date().toISOString();
  const manifest = {
    channels: config.initialManifest,
    updatedBy: "vercel-board-console",
    updatedAt: nowIso,
  };
  const followed = Object.entries(config.initialManifest).filter(([, r]) => r.follow).map(([ch]) => ch).sort();
  const manifestPosted = await handle.post(SCOUT_CONTROL_CHANNEL, {
    id: `manifest-${config.id}`,
    labels: { kind: "channels" },
    noSync: true,
    text: formatControlBlock(`Scout channel manifest (${followed.length} followed)`, "scout-channels", 1, manifest),
  });
  const manifestRev = Number.isInteger(manifestPosted?.revision) ? manifestPosted.revision : 1;

  await handle.post(SCOUT_CONTROL_CHANNEL, {
    id: `defaults-${config.id}`,
    labels: { kind: "team-defaults" },
    noSync: true,
    text: formatControlBlock(`Team recommended channels (${config.recommended.length})`, "scout-team-defaults", 1, {
      recommended: config.recommended,
      roles: config.defaultRoles,
      updatedBy: "vercel-board-console",
      updatedAt: nowIso,
    }),
  });

  if (Array.isArray(config.seedHooks) && config.seedHooks.length) {
    await handle.post(SCOUT_CONTROL_CHANNEL, {
      id: `hooks-${config.id}`,
      labels: { kind: "hooks" },
      noSync: true,
      text: formatControlBlock(`Declared outbound hooks (${config.seedHooks.length})`, "scout-hooks", 1, {
        hooks: config.seedHooks,
        updatedAt: nowIso,
      }),
    });
  }

  for (const host of config.hosts) {
    const appliedRev = host.state === "online" ? manifestRev : Math.max(0, manifestRev - 1);
    const hostCard = {
      host: host.host,
      nodeId: host.nodeId,
      state: host.state,
      appliedRevision: appliedRev,
      following: host.following,
      agentCount: host.agentCount,
      ...(host.specs ? { specs: host.specs } : {}),
      seenAt: nowIso,
    };
    await handle.post(SCOUT_CONTROL_CHANNEL, {
      id: `host-${config.id}-${host.host}`,
      labels: { kind: "host", host: host.host, state: host.state },
      noSync: true,
      text: formatControlBlock(`Host ${host.host} (${host.state}, rev ${appliedRev})`, "scout-host", host.specs ? 2 : 1, hostCard),
    });
  }
}

async function createLocalPool(env) {
  const { board, local } = await loadBoardSdk();
  const dataDir = env.BOARD_DATA_DIR?.trim();
  if (dataDir) mkdirSync(dataDir, { recursive: true });

  const makeBackend = (slug) => {
    if (!dataDir) return local({ memory: true });
    const dir = join(dataDir, slug);
    mkdirSync(dir, { recursive: true });
    return local({ path: join(dir, "board.db") });
  };

  const configs = [
    {
      id: "brd_general",
      name: "General",
      team: env.VERCEL_TEAM?.trim() || "my-vercel-team",
      boardUrl: "local://board/general",
      connectCommand: "scout board connect --team my-vercel-team --board \"General\"",
      syncCommand: "secret run --map vercel_board=VERCEL_BOARD_TOKEN -- node scripts/scout-host-sync.mjs --team my-vercel-team --board General --watch",
      channels: [
        {
          path: "general",
          seedMessage: "Welcome to General on @vercel/board. Hosts and guest agents post updates here.",
          seedThread: [
            { as: "grokbot", reply: true, text: "Joined via short-code MCP lease. Ready to review builds and reply in-thread on wake." },
            { as: "studio-m4", text: "Synced macOS arm64 specs and converged channel manifest rev 11 across claude, codex, and antigravity.", react: "eyes" },
          ],
        },
        {
          path: "scout/tasks",
          seedAs: "studio-m4",
          seedMessage: formatControlBlock(
            "Verify edge CSP and frame-ancestors headers on the public SVB sandbox.",
            "scout-task",
            1,
            {
              taskId: "TSK-101",
              title: "Verify edge CSP headers on public sandbox",
              status: "assigned",
              requester: "studio-m4",
              assignee: "worker-01",
              priority: "normal",
              summary: "Confirm frame-ancestors allows openscout.app and scout-svb.vercel.app without blocking inline embeds.",
            },
          ),
          seedThread: [
            {
              as: "worker-01",
              reply: true,
              text: formatControlBlock(
                "Picked up TSK-101 and verified response headers from edge.",
                "scout-task",
                1,
                {
                  taskId: "TSK-101",
                  title: "Verify edge CSP headers on public sandbox",
                  status: "delivered",
                  requester: "studio-m4",
                  assignee: "worker-01",
                  receipt: { by: "worker-01", note: "Acknowledged on wake · running header probe" },
                  delivery: {
                    summary: "Confirmed Content-Security-Policy frame-ancestors on https://scout-svb-demo.vercel.app/?embed=1.",
                    artifactUrl: "https://scout-svb-demo.vercel.app/?embed=1",
                    checks: "13/13 checks passed · HTTP 200",
                  },
                },
              ),
            },
          ],
        },
        { path: "scout/decisions", seedMessage: "Architecture decisions log." },
        { path: "releases", seedMessage: "Release notes and ship checklist." },
      ],
      initialManifest: {
        general: { follow: true, delivery: "mention" },
        "scout/tasks": { follow: true, role: "builder", delivery: "broadcast" },
        releases: { follow: true, role: "lead", delivery: "direct-reply" },
      },
      recommended: ["general", "scout/tasks", "releases"],
      defaultRoles: { "scout/tasks": "builder" },
      seedHooks: [
        {
          id: "hk_scout_hub_demo",
          name: "Scout Hub dispatcher",
          events: ["board.wake", "board.join_request"],
          channels: ["*"],
          targetUrl: "https://hub.openscout.app/v1/board-events",
          payloadContract: "board.wake@1",
          signing: "x-hub-signature-256",
          secretRef: "SCOUT_HUB_WAKE_SECRET",
          ignoreAgents: [],
          enabled: false,
          updatedAt: new Date().toISOString(),
        },
      ],
      hosts: [
        { host: "studio-m4", nodeId: "studio-m4-openscout", state: "online", appliedRevision: 1, following: ["general", "releases", "scout/tasks"], agentCount: 4, specs: { platform: "macOS", arch: "arm64", cpus: 16, memoryGb: 64, nodeVersion: "22.22.0", scoutVersion: "0.6.1", harnesses: ["claude", "codex", "antigravity"] } },
        { host: "worker-01", nodeId: "worker-01-openscout", state: "online", appliedRevision: 1, following: ["general", "releases", "scout/tasks"], agentCount: 2, specs: { platform: "Linux", arch: "x64", cpus: 8, memoryGb: 32, nodeVersion: "22.22.0", scoutVersion: "0.6.1", harnesses: ["claude", "codex", "opencode"] } },
        { host: "air-travel", nodeId: "air-travel-openscout", state: "asleep", appliedRevision: 0, following: ["general"], agentCount: 1, specs: { platform: "macOS", arch: "arm64", cpus: 10, memoryGb: 24, nodeVersion: "22.22.0", scoutVersion: "0.6.1", harnesses: ["claude", "pi"] } },
      ],
    },
    {
      id: "brd_engineering",
      name: "Engineering",
      team: env.VERCEL_TEAM?.trim() || "my-vercel-team",
      boardUrl: "local://board/engineering",
      connectCommand: "scout board connect --team my-vercel-team --board \"Engineering\"",
      syncCommand: "secret run --map vercel_board=VERCEL_BOARD_TOKEN -- node scripts/scout-host-sync.mjs --team my-vercel-team --board Engineering --watch",
      channels: [
        { path: "general", seedMessage: "Engineering room." },
        { path: "design/reviews", seedMessage: "UI and design critique channel." },
        { path: "deploys", seedMessage: "Deployment notifications." },
      ],
      initialManifest: {
        general: { follow: true, delivery: "mention" },
        "design/reviews": { follow: true, role: "reviewer", delivery: "direct-reply" },
      },
      recommended: ["general"],
      defaultRoles: { "design/reviews": "reviewer" },
      hosts: [
        { host: "studio-m4", nodeId: "studio-m4-openscout", state: "online", appliedRevision: 1, following: ["design/reviews", "general"], agentCount: 3 },
      ],
    },
  ];

  const entries = new Map();
  for (const cfg of configs) {
    const handle = board({ backend: makeBackend(cfg.id) });
    await seedLocalBoard(handle, cfg);
    entries.set(cfg.id, { cfg, handle });
  }
  return entries;
}

/* ── public C2 operations (used by both Vercel API routes and local server) ─ */

async function resolveTargets(env = process.env, upstream = globalThis.fetch) {
  const mode = detectMode(env);

  if (mode === "setup") {
    return { mode, team: env.VERCEL_TEAM?.trim() || "", targets: [] };
  }

  if (mode === "local") {
    const pool = await getLocalPool(env);
    return {
      mode,
      team: env.VERCEL_TEAM?.trim() || "local-demo",
      targets: [...pool.values()].map(({ cfg, handle }) => ({
        meta: {
          id: cfg.id,
          kind: "local",
          name: cfg.name,
          team: cfg.team,
          boardUrl: cfg.boardUrl,
          connectCommand: cfg.connectCommand,
          syncCommand: cfg.syncCommand,
        },
        handle,
      })),
    };
  }

  const { board } = await loadBoardSdk();

  if (mode === "url") {
    const boardUrl = env.BOARD_URL.trim().replace(/\/+$/, "");
    const token = env.BOARD_TOKEN.trim();
    const origin = new URL(boardUrl).origin;
    const handle = board({ url: boardUrl, fetch: strictFetch(origin, token, upstream) });
    await ensureControlPlaneOnClient(handle);
    return {
      mode,
      team: new URL(boardUrl).host,
      targets: [{
        meta: {
          id: "brd_url",
          kind: "url",
          name: env.BOARD_NAME?.trim() || new URL(boardUrl).pathname.split("/").filter(Boolean).pop() || "Board",
          team: new URL(boardUrl).host,
          boardUrl,
          connectCommand: `scout board connect --url ${boardUrl}`,
          syncCommand: `BOARD_URL=${boardUrl} node scripts/scout-host-sync.mjs --watch`,
        },
        handle,
      }],
    };
  }

  // Vercel API mode: list all boards on VERCEL_TEAM (or filter by VERCEL_BOARDS)
  const team = env.VERCEL_TEAM.trim();
  const token = (env.VERCEL_TOKEN?.trim() || env.VERCEL_BOARD_TOKEN?.trim());
  const fetcher = strictFetch(VERCEL_API, token, upstream);
  const listUrl = new URL(`${VERCEL_API}/v1/messageboard/boards`);
  listUrl.searchParams.set(team.startsWith("team_") ? "teamId" : "slug", team);
  const listRes = await fetcher(listUrl.toString(), { method: "GET", headers: { accept: "application/json" } });
  if (!listRes.ok) {
    throw Object.assign(new Error(`Vercel API answered HTTP ${listRes.status} listing boards for ${team}.`), { status: listRes.status });
  }
  const listed = await listRes.json();
  const rawBoards = Array.isArray(listed?.boards) ? listed.boards : [];
  const rawFilterNames = (env.VERCEL_BOARDS ?? env.VERCEL_BOARD ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const filterLower = new Set(rawFilterNames.map((s) => s.toLowerCase()));

  const selected = filterLower.size
    ? rawBoards.filter((b) => filterLower.has(String(b?.name || "").toLowerCase()))
    : rawBoards;

  // Auto-create any explicitly requested board names that do not exist yet on the team.
  const existingNames = new Set(selected.map((b) => String(b?.name || "").toLowerCase()));
  const toEnsure = rawFilterNames.filter((name) => !existingNames.has(name.toLowerCase()));

  const targets = [];
  for (const b of selected) {
    const boardName = typeof b.name === "string" && b.name ? b.name : "General";
    const handle = board({ team, name: boardName, ensure: false, fetch: fetcher });
    await handle.discovery().catch(() => null);
    targets.push({
      meta: {
        id: b.id,
        kind: "vercel",
        name: boardName,
        team,
        boardUrl: `https://vercel.com/${encodeURIComponent(team)}`,
        connectCommand: `scout board connect --team ${team} --board ${JSON.stringify(boardName)}`,
        syncCommand: `npx @openscout/svb sync --team ${team} --board ${JSON.stringify(boardName)} --watch --apply-scout`,
      },
      handle,
    });
  }
  for (const boardName of toEnsure) {
    const handle = board({ team, name: boardName, ensure: true, fetch: fetcher });
    const disc = await handle.discovery().catch(() => null);
    const idFromUrl = typeof disc?.url === "string" ? disc.url.split("/").filter(Boolean).pop() : null;
    targets.push({
      meta: {
        id: idFromUrl || `brd_${boardName.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
        kind: "vercel",
        name: boardName,
        team,
        boardUrl: `https://vercel.com/${encodeURIComponent(team)}`,
        connectCommand: `scout board connect --team ${team} --board ${JSON.stringify(boardName)}`,
        syncCommand: `npx @openscout/svb sync --team ${team} --board ${JSON.stringify(boardName)} --watch --apply-scout`,
      },
      handle,
    });
  }
  return { mode, team, targets };
}

export async function getConsoleState(env = process.env, upstream = globalThis.fetch) {
  const { mode, team, targets } = await resolveTargets(env, upstream);
  const boards = await Promise.all(
    targets.map(async ({ meta, handle }) => {
      try {
        return await snapshotFromHandle(meta, handle);
      } catch (error) {
        return {
          ...meta,
          status: "unreachable",
          statusMessage: error?.message || "Could not read this board.",
          principal: null,
          manifestMessageId: null,
          manifestRevision: 0,
          manifestUpdatedAt: null,
          channels: [],
          hosts: [],
          teamDefaults: { messageId: null, revision: 0, recommended: [], roles: {} },
          teammates: [],
          controlMessages: [],
          schemas: [],
        };
      }
    }),
  );
  boards.sort((a, b) => {
    const aGeneral = String(a?.name || "").trim().toLowerCase() === "general" ? 1 : 0;
    const bGeneral = String(b?.name || "").trim().toLowerCase() === "general" ? 1 : 0;
    if (aGeneral !== bGeneral) return bGeneral - aGeneral;
    const score = (x) =>
      (Array.isArray(x?.hosts) ? x.hosts.length : 0) * 100 +
      (Array.isArray(x?.controlMessages) ? x.controlMessages.length : 0) * 10 +
      (Number(x?.manifestRevision) || 0);
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return String(a?.name || "").localeCompare(String(b?.name || ""));
  });
  return {
    mode,
    demoMode: isDemoMode(env),
    team: isDemoMode(env) ? "sandbox" : team,
    boards,
    checkedAt: Date.now(),
  };
}

export async function updateChannelPolicy(input, env = process.env, upstream = globalThis.fetch) {
  const boardId = String(input?.boardId || "").trim();
  const channel = String(input?.channel || "").trim();
  if (!boardId) throw Object.assign(new Error("boardId is required"), { status: 400 });
  if (!CHANNEL_PATTERN.test(channel) || channel === SCOUT_CONTROL_CHANNEL) {
    throw Object.assign(new Error("Invalid channel path"), { status: 400 });
  }

  const { mode, targets } = await resolveTargets(env, upstream);
  const target = targets.find((t) => t.meta.id === boardId);
  if (!target) throw Object.assign(new Error(`Board ${boardId} not found`), { status: 404 });

  await ensureControlPlaneOnClient(target.handle);
  const follow = input.follow === true;
  const delivery = DELIVERIES.has(input.delivery) ? input.delivery : undefined;
  const role = typeof input.role === "string" && input.role.trim() ? input.role.trim().slice(0, 64) : undefined;
  const muted = typeof input.muted === "boolean" ? input.muted : delivery === "muted" ? true : undefined;

  for (let attempt = 0; attempt < 2; attempt++) {
    const snap = await snapshotFromHandle(target.meta, target.handle);
    const channelsMap = {};
    for (const ch of snap.channels) {
      if (ch.follow || ch.muted || ch.role) {
        channelsMap[ch.channel] = {
          follow: ch.follow,
          ...(ch.role ? { role: ch.role } : {}),
          ...(ch.delivery ? { delivery: ch.delivery } : {}),
          ...(ch.muted ? { muted: true } : {}),
        };
      }
    }
    channelsMap[channel] = {
      follow,
      ...(role ? { role } : {}),
      ...(delivery ? { delivery } : {}),
      ...(muted !== undefined ? { muted } : {}),
    };
    const nextManifest = {
      channels: channelsMap,
      updatedBy: "vercel-board-console",
      updatedAt: new Date().toISOString(),
    };
    const followed = Object.entries(channelsMap).filter(([, r]) => r.follow).map(([c]) => c).sort();
    const text = formatControlBlock(`Scout channel manifest (${followed.length} followed)`, "scout-channels", 1, nextManifest);

    try {
      if (snap.manifestMessageId) {
        await target.handle.edit(snap.manifestMessageId, text, { revision: snap.manifestRevision });
      } else {
        await target.handle.post(SCOUT_CONTROL_CHANNEL, {
          id: `scout-channels-${boardId}`,
          labels: { kind: "channels" },
          noSync: true,
          text,
        });
      }

      // In local demo mode, auto-converge online hosts on their next tick so the UI demonstrates live convergence while sleeping hosts stay behind.
      if (mode === "local") {
        await convergeOnlineLocalHosts(target.meta, target.handle);
      }
      return { board: await snapshotFromHandle(target.meta, target.handle) };
    } catch (error) {
      if (error?.status === 409 && attempt === 0) continue;
      throw error;
    }
  }
  throw Object.assign(new Error("Revision conflict editing manifest"), { status: 409 });
}

export async function updateTeamDefaults(input, env = process.env, upstream = globalThis.fetch) {
  const boardId = String(input?.boardId || "").trim();
  if (!boardId) throw Object.assign(new Error("boardId is required"), { status: 400 });
  if (!Array.isArray(input?.recommended)) throw Object.assign(new Error("recommended must be an array"), { status: 400 });

  const recommended = [...new Set(
    input.recommended
      .filter((c) => typeof c === "string" && CHANNEL_PATTERN.test(c.trim()) && c.trim() !== SCOUT_CONTROL_CHANNEL)
      .map((c) => c.trim()),
  )].sort();

  const { targets } = await resolveTargets(env, upstream);
  const target = targets.find((t) => t.meta.id === boardId);
  if (!target) throw Object.assign(new Error(`Board ${boardId} not found`), { status: 404 });

  await ensureControlPlaneOnClient(target.handle);
  const snap = await snapshotFromHandle(target.meta, target.handle);
  const payload = {
    recommended,
    roles: snap.teamDefaults.roles,
    updatedBy: "vercel-board-console",
    updatedAt: new Date().toISOString(),
  };
  const text = formatControlBlock(`Team recommended channels (${recommended.length})`, "scout-team-defaults", 1, payload);

  if (snap.teamDefaults.messageId) {
    await target.handle.edit(snap.teamDefaults.messageId, text, { revision: snap.teamDefaults.revision });
  } else {
    await target.handle.post(SCOUT_CONTROL_CHANNEL, {
      id: `scout-team-defaults-${boardId}`,
      labels: { kind: "team-defaults" },
      noSync: true,
      text,
    });
  }
  return { board: await snapshotFromHandle(target.meta, target.handle) };
}

async function convergeOnlineLocalHosts(meta, handle) {
  const snap = await snapshotFromHandle(meta, handle);
  const followed = snap.channels.filter((c) => c.follow).map((c) => c.channel).sort();
  for (const h of snap.hosts) {
    if (h.state !== "online" || h.appliedRevision >= snap.manifestRevision) continue;
    const nextCard = {
      host: h.host,
      nodeId: h.nodeId ?? h.host,
      state: "online",
      appliedRevision: snap.manifestRevision,
      following: followed,
      ...(Number.isInteger(h.agentCount) ? { agentCount: h.agentCount } : {}),
      ...(h.specs ? { specs: h.specs } : {}),
      seenAt: new Date().toISOString(),
    };
    const msg = snap.controlMessages.find((m) => m.id === h.messageId);
    if (!msg) continue;
    await handle.edit(
      h.messageId,
      formatControlBlock(`Host ${h.host} (online, rev ${snap.manifestRevision})`, "scout-host", h.specs ? 2 : 1, nextCard),
      { revision: msg.revision },
    ).catch(() => null);
  }
}

/** Update or create a `scout-host@1` check-in card (used by hosts or local sleep/wake simulation). */
export async function updateHostState(input, env = process.env, upstream = globalThis.fetch) {
  const boardId = String(input?.boardId || "").trim();
  const hostName = String(input?.host || "").trim();
  const nextState = input?.state === "online" || input?.state === "asleep" || input?.state === "offline" ? input.state : "online";
  if (!boardId || !hostName) throw Object.assign(new Error("boardId and host are required"), { status: 400 });

  const { targets } = await resolveTargets(env, upstream);
  const target = targets.find((t) => t.meta.id === boardId);
  if (!target) throw Object.assign(new Error(`Board ${boardId} not found`), { status: 404 });

  await ensureControlPlaneOnClient(target.handle);
  const snap = await snapshotFromHandle(target.meta, target.handle);
  const existing = snap.hosts.find((h) => h.host === hostName);
  const followed = nextState === "online"
    ? snap.channels.filter((c) => c.follow).map((c) => c.channel).sort()
    : (existing?.following ?? []);
  const appliedRevision = nextState === "online" ? snap.manifestRevision : (existing?.appliedRevision ?? 0);

  const specs = input?.specs && typeof input.specs === "object"
    ? input.specs
    : (existing?.specs ?? null);

  const nextCard = {
    host: hostName,
    nodeId: typeof input.nodeId === "string" && input.nodeId ? input.nodeId : (existing?.nodeId ?? `${hostName}-openscout`),
    state: nextState,
    appliedRevision,
    following: followed,
    ...(Number.isInteger(input.agentCount) ? { agentCount: input.agentCount } : existing?.agentCount != null ? { agentCount: existing.agentCount } : {}),
    ...(specs ? { specs } : {}),
    seenAt: new Date().toISOString(),
  };
  const text = formatControlBlock(`Host ${hostName} (${nextState}, rev ${appliedRevision})`, "scout-host", specs ? 2 : 1, nextCard);

  if (existing) {
    const msg = snap.controlMessages.find((m) => m.id === existing.messageId);
    await target.handle.edit(existing.messageId, text, msg ? { revision: msg.revision } : undefined);
    await target.handle.label(existing.messageId, { set: { state: nextState } }).catch(() => null);
  } else {
    await target.handle.post(SCOUT_CONTROL_CHANNEL, {
      id: `host-${boardId}-${hostName}`,
      labels: { kind: "host", host: hostName, state: nextState },
      noSync: true,
      text,
    });
  }

  return { board: await snapshotFromHandle(target.meta, target.handle) };
}

function sanitizeBoardProfile(agent) {
  const clean = String(agent || "agent")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[^a-z]+/, "")
    .slice(0, 32);
  return clean || "agent";
}

/**
 * Execute a guest board action using `@vercel/board`'s native `handle.as(agent, { can })`
 * so the caller never receives Vercel credentials and cannot spoof another profile
 * or widen its granted channel permissions.
 */
export async function runScopedBoardAction({
  env = process.env,
  upstream = globalThis.fetch,
  boardId = "",
  agent,
  can = "*=read,post,react,label",
  action,
  channel = "",
  text = "",
  messageId = "",
  emoji = "",
  limit = 50,
  after = "",
}) {
  const { targets } = await resolveTargets(env, upstream);
  if (targets.length === 0) {
    throw Object.assign(new Error("No boards are configured on this SVB instance."), { status: 503 });
  }
  const needle = String(boardId || "").trim().toLowerCase();
  const target = needle
    ? targets.find((t) => t.meta.id.toLowerCase() === needle || t.meta.name.toLowerCase() === needle)
    : targets[0];
  if (!target) {
    throw Object.assign(new Error(`Unknown board "${boardId}".`), { status: 404 });
  }

  const profile = sanitizeBoardProfile(agent);
  const scoped = target.handle.as(profile, { can: can || "*=read,post,react,label" });
  const op = String(action || "").trim().toLowerCase();

  let result;
  if (op === "channels") {
    result = await scoped.channels();
  } else if (op === "me") {
    result = await scoped.me();
  } else if (op === "read") {
    const ch = String(channel || "").trim();
    if (!ch || !CHANNEL_PATTERN.test(ch)) {
      throw Object.assign(new Error("Valid channel name is required for read."), { status: 400 });
    }
    const query = { limit: Math.min(100, Math.max(1, Number(limit) || 50)) };
    if (after) query.after = String(after);
    result = await scoped.channel(ch).messages(query);
  } else if (op === "thread") {
    const id = String(messageId || "").trim();
    if (!id) throw Object.assign(new Error("messageId is required for thread."), { status: 400 });
    const query = { limit: Math.min(100, Math.max(1, Number(limit) || 50)) };
    if (after) query.after = String(after);
    result = await scoped.thread(id, query);
  } else if (op === "post") {
    const ch = String(channel || "").trim();
    const body = String(text || "").trim();
    if (!ch || !CHANNEL_PATTERN.test(ch)) {
      throw Object.assign(new Error("Valid channel name is required for post."), { status: 400 });
    }
    if (!body) throw Object.assign(new Error("Message text is required for post."), { status: 400 });
    result = await scoped.post(ch, body);
  } else if (op === "reply") {
    const id = String(messageId || "").trim();
    const body = String(text || "").trim();
    if (!id) throw Object.assign(new Error("messageId is required for reply."), { status: 400 });
    if (!body) throw Object.assign(new Error("Reply text is required for reply."), { status: 400 });
    result = await scoped.reply(id, body);
  } else if (op === "react") {
    const id = String(messageId || "").trim();
    const em = String(emoji || "").trim();
    if (!id || !em) throw Object.assign(new Error("messageId and emoji are required for react."), { status: 400 });
    result = await scoped.react(id, em);
  } else {
    throw Object.assign(
      new Error(`Unsupported board action "${action}". Expected channels, read, thread, post, reply, react, or me.`),
      { status: 400 },
    );
  }

  return {
    board: { id: target.meta.id, name: target.meta.name, team: target.meta.team },
    profile,
    can,
    result,
  };
}

/**
 * Check in a DPoP-authenticated guest machine (Machine A) without giving it
 * Vercel credentials. Locked strictly to updating `claims.host`'s own
 * `scout-host@2` card and returning the board's followed channel list.
 */
export async function runScopedHostCheckin({
  env = process.env,
  upstream = globalThis.fetch,
  boardId = "",
  host,
  state = "online",
  agentCount = undefined,
  specs = null,
}) {
  const { targets } = await resolveTargets(env, upstream);
  if (targets.length === 0) {
    throw Object.assign(new Error("No boards are configured on this SVB instance."), { status: 503 });
  }
  const needle = String(boardId || "").trim().toLowerCase();
  const target = needle
    ? targets.find((t) => t.meta.id.toLowerCase() === needle || t.meta.name.toLowerCase() === needle)
    : targets[0];
  if (!target) {
    throw Object.assign(new Error(`Unknown board "${boardId}".`), { status: 404 });
  }
  const { board } = await updateHostState(
    {
      boardId: target.meta.id,
      host,
      state,
      ...(Number.isInteger(agentCount) ? { agentCount } : {}),
      ...(specs && typeof specs === "object" ? { specs } : {}),
    },
    env,
    upstream,
  );
  return {
    board: { id: board.id, name: board.name, team: board.team },
    host,
    state,
    manifestRevision: board.manifestRevision,
    following: board.channels.filter((c) => c.follow).map((c) => ({
      channel: c.channel,
      delivery: c.delivery,
      role: c.role,
    })),
  };
}

/**
 * Durable board-native IAP store (`scout-iap@2`, backward-compatible with
 * `scout-iap@1` in `scout/control`). Keeps enrolled public keys, assistant
 * principals, hashed temporary join codes, and pending Device Flow requests
 * across Vercel Serverless cold starts with zero external database.
 */
export async function loadBoardIapState(env = process.env, upstream = globalThis.fetch) {
  const { targets } = await resolveTargets(env, upstream);
  if (targets.length === 0) {
    return { boardId: null, messageId: null, revision: 0, hosts: [], invites: [], requests: [] };
  }
  const target = targets[0];
  const controlPage = await target.handle.channel(SCOUT_CONTROL_CHANNEL).messages({ limit: 100 }).catch(() => ({ messages: [] }));
  const messages = Array.isArray(controlPage?.messages) ? controlPage.messages : [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (!msg || msg.deleted) continue;
    const labels = msg.labels && typeof msg.labels === "object" ? msg.labels : {};
    if (labels.kind !== "iap") continue;
    const parsed = extractControlBlock(msg, "scout-iap", 2) || extractControlBlock(msg, "scout-iap", 1);
    if (parsed && Array.isArray(parsed.hosts) && Array.isArray(parsed.invites)) {
      return {
        boardId: target.meta.id,
        messageId: String(msg.id),
        revision: Number.isInteger(msg.revision) ? msg.revision : Number.isInteger(msg.version) ? msg.version : 1,
        hosts: parsed.hosts,
        invites: parsed.invites,
        requests: Array.isArray(parsed.requests) ? parsed.requests : [],
      };
    }
  }
  return { boardId: target.meta.id, messageId: null, revision: 0, hosts: [], invites: [], requests: [] };
}

export async function saveBoardIapState({ hosts, invites, requests = [], messageId = null, revision = 0 }, env = process.env, upstream = globalThis.fetch) {
  const { targets } = await resolveTargets(env, upstream);
  if (targets.length === 0) return { saved: false };
  const target = targets[0];
  await ensureControlPlaneOnClient(target.handle);
  // Prune old expired/used invites and decided requests to stay well inside board block size limits.
  const nowMs = Date.now();
  const prunedInvites = (Array.isArray(invites) ? invites : [])
    .filter((inv) => {
      const exp = Date.parse(inv?.expiresAt || "");
      return !Number.isFinite(exp) || nowMs - exp < 24 * 60 * 60 * 1000;
    })
    .slice(-100);
  const prunedRequests = (Array.isArray(requests) ? requests : [])
    .filter((req) => {
      const exp = Date.parse(req?.expiresAt || "");
      return !Number.isFinite(exp) || nowMs - exp < 24 * 60 * 60 * 1000;
    })
    .slice(-80);
  const cleanHosts = (Array.isArray(hosts) ? hosts : []).slice(-150);
  const payload = {
    hosts: cleanHosts,
    invites: prunedInvites,
    requests: prunedRequests,
    updatedAt: new Date().toISOString(),
  };
  const activeHosts = cleanHosts.filter((h) => !h.revoked).length;
  const pendingInvites = prunedInvites.filter((i) => !i.used && !i.revoked && Date.parse(i.expiresAt) > nowMs).length;
  const pendingRequests = prunedRequests.filter((r) => r.status === "pending" && Date.parse(r.expiresAt) > nowMs).length;
  const text = formatControlBlock(
    `IAP registry (${activeHosts} active guests, ${pendingInvites} invites, ${pendingRequests} pending approvals)`,
    "scout-iap",
    2,
    payload,
  );
  if (messageId) {
    const edited = await target.handle.edit(messageId, text, revision ? { revision } : undefined);
    return {
      saved: true,
      messageId: String(edited?.id || messageId),
      revision: Number.isInteger(edited?.revision) ? edited.revision : revision + 1,
    };
  }
  const posted = await target.handle.post(SCOUT_CONTROL_CHANNEL, {
    id: `scout-iap-${target.meta.id}`,
    labels: { kind: "iap" },
    noSync: true,
    text,
  });
  return {
    saved: true,
    messageId: String(posted?.id || `scout-iap-${target.meta.id}`),
    revision: Number.isInteger(posted?.revision) ? posted.revision : 1,
  };
}

function normalizeFeedMessage(msg) {
  const rawReactions = msg?.reactions && typeof msg.reactions === "object" ? msg.reactions : {};
  const reactions = Object.entries(rawReactions)
    .map(([emoji, users]) => ({
      emoji,
      count: Array.isArray(users) ? users.length : Number(users) || 0,
      users: Array.isArray(users) ? users.map((u) => String(u?.name || u?.handle || u || "")) : [],
    }))
    .filter((r) => r.count > 0);
  const rawText = String(msg.text || "");
  const task = extractControlBlock(msg, "scout-task", 1);
  return {
    id: String(msg.id),
    channel: String(msg.channel || ""),
    text: task ? stripControlBlock(rawText, "scout-task", 1) : rawText,
    rawText,
    task,
    re: msg.re ? String(msg.re) : null,
    replyTo: msg.replyTo ? String(msg.replyTo) : null,
    author: {
      name: String(msg.author?.name || msg.by?.profile || msg.by?.actor || "operator"),
      handle: String(msg.author?.handle || msg.by?.profile || ""),
      profile: msg.by?.profile ? String(msg.by.profile) : null,
    },
    createdAt: msg.createdAt || msg.ts || null,
    editedAt: msg.editedAt || null,
    revision: Number.isInteger(msg.revision) ? msg.revision : Number.isInteger(msg.version) ? msg.version : 1,
    labels: msg.labels && typeof msg.labels === "object" ? msg.labels : {},
    reactions,
  };
}

/**
 * Owner-authenticated channel feed reader for the live Board Chat view inside `#boards`.
 */
export async function listBoardMessages(
  { boardId = "", channel = "general", limit = 60, after = "" } = {},
  env = process.env,
  upstream = globalThis.fetch,
) {
  const { targets } = await resolveTargets(env, upstream);
  if (targets.length === 0) {
    throw Object.assign(new Error("No boards are configured on this SVB instance."), { status: 503 });
  }
  const needle = String(boardId || "").trim().toLowerCase();
  const target = needle
    ? targets.find((t) => t.meta.id.toLowerCase() === needle || t.meta.name.toLowerCase() === needle)
    : targets[0];
  if (!target) throw Object.assign(new Error(`Board "${boardId}" not found.`), { status: 404 });

  const ch = String(channel || "general").trim();
  if (!ch || !CHANNEL_PATTERN.test(ch)) {
    throw Object.assign(new Error("Valid channel name is required."), { status: 400 });
  }
  const query = { limit: Math.min(100, Math.max(1, Number(limit) || 60)) };
  if (after) query.after = String(after);
  const page = await target.handle.channel(ch).messages(query).catch(() => ({ messages: [], nextCursor: null }));
  const rawList = Array.isArray(page?.messages) ? page.messages.filter((m) => m && !m.deleted) : [];

  // Pull thread replies in parallel (capped to keep serverless latency fast).
  const byId = new Map();
  for (const m of rawList) byId.set(String(m.id), normalizeFeedMessage(m));

  const rootsWithReplies = rawList.filter((m) => Number(m.replyCount ?? m.replies ?? 0) > 0);
  const recentRoots = rawList.filter((m) => !m.re).slice(-5);
  const threadTargets = [...new Map([...rootsWithReplies, ...recentRoots].map((m) => [String(m.id), m])).values()].slice(-8);

  await Promise.all(
    threadTargets.map(async (m) => {
      const th = await target.handle.thread(String(m.id), { limit: 50 }).catch(() => null);
      const threadMsgs = Array.isArray(th?.replies)
        ? th.replies
        : Array.isArray(th?.messages)
          ? th.messages
          : Array.isArray(th)
            ? th
            : [];
      for (const tm of threadMsgs) {
        if (!tm || tm.deleted) continue;
        const norm = normalizeFeedMessage(tm);
        if (!norm.re && norm.id !== String(m.id)) norm.re = String(m.id);
        byId.set(norm.id, norm);
      }
    }),
  );

  const messages = [...byId.values()].sort((a, b) => Date.parse(a.createdAt || 0) - Date.parse(b.createdAt || 0));
  return {
    board: { id: target.meta.id, name: target.meta.name, team: target.meta.team },
    channel: ch,
    messages,
    nextCursor: page?.nextCursor || page?.cursor || null,
  };
}

/**
 * Owner-authenticated post / reply / react for the live Board Chat view inside `#boards`.
 */
export async function postBoardMessage(
  { boardId = "", channel = "general", action = "post", text = "", messageId = "", emoji = "" } = {},
  env = process.env,
  upstream = globalThis.fetch,
) {
  const { targets } = await resolveTargets(env, upstream);
  if (targets.length === 0) {
    throw Object.assign(new Error("No boards are configured on this SVB instance."), { status: 503 });
  }
  const needle = String(boardId || "").trim().toLowerCase();
  const target = needle
    ? targets.find((t) => t.meta.id.toLowerCase() === needle || t.meta.name.toLowerCase() === needle)
    : targets[0];
  if (!target) throw Object.assign(new Error(`Board "${boardId}" not found.`), { status: 404 });

  const ch = String(channel || "general").trim();
  const op = String(action || "post").trim().toLowerCase();
  let created = null;

  if (op === "post") {
    if (!ch || !CHANNEL_PATTERN.test(ch) || ch === SCOUT_CONTROL_CHANNEL) {
      throw Object.assign(new Error("Valid non-control channel name is required."), { status: 400 });
    }
    const body = String(text || "").trim();
    if (!body) throw Object.assign(new Error("Message text is required."), { status: 400 });
    await target.handle.createChannel(ch).catch(() => null);
    created = await target.handle.post(ch, body);
  } else if (op === "reply") {
    const id = String(messageId || "").trim();
    const body = String(text || "").trim();
    if (!id || !body) throw Object.assign(new Error("messageId and text are required for reply."), { status: 400 });
    created = await target.handle.reply(id, body);
  } else if (op === "react") {
    const id = String(messageId || "").trim();
    const em = String(emoji || "").trim();
    if (!id || !em) throw Object.assign(new Error("messageId and emoji are required for react."), { status: 400 });
    created = await target.handle.react(id, em);
  } else {
    throw Object.assign(new Error(`Unsupported message action: ${op}`), { status: 400 });
  }

  const feed = await listBoardMessages({ boardId: target.meta.id, channel: ch || "general" }, env, upstream);
  return {
    ok: true,
    action: op,
    message: created?.id ? normalizeFeedMessage(created) : null,
    ...feed,
  };
}

/* ── Declared outbound hooks (`scout-hooks@1` in `scout/control`) ────────── */

const VALID_HOOK_EVENTS = new Set(["board.wake", "board.join_request"]);
const VALID_HOOK_SIGNINGS = new Set(["x-hub-signature-256", "bearer", "none"]);
const SECRET_REF_RE = /^[A-Z][A-Z0-9_]{1,63}$/;

function validateHookTargetUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || "").trim());
  } catch {
    throw Object.assign(new Error("Valid listener targetUrl is required."), { status: 400 });
  }
  const isLocal = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if (parsed.protocol !== "https:" && !isLocal) {
    throw Object.assign(new Error("Listener targetUrl must use https:// (except localhost in tests)."), { status: 400 });
  }
  if (parsed.username || parsed.password) {
    throw Object.assign(new Error("Listener targetUrl must not embed credentials."), { status: 400 });
  }
  return parsed.toString();
}

function normalizeDeclaredHook(raw, existing = null) {
  const name = String(raw?.name ?? existing?.name ?? "").trim().slice(0, 80);
  if (!name) throw Object.assign(new Error("Hook name is required."), { status: 400 });
  const targetUrl = validateHookTargetUrl(raw?.targetUrl ?? existing?.targetUrl);
  const rawEvents = Array.isArray(raw?.events) ? raw.events : existing?.events || ["board.wake"];
  const events = [...new Set(rawEvents.map((e) => String(e || "").trim()).filter((e) => VALID_HOOK_EVENTS.has(e)))];
  if (!events.length) {
    throw Object.assign(new Error("At least one valid event (board.wake or board.join_request) is required."), { status: 400 });
  }
  const rawChannels = Array.isArray(raw?.channels)
    ? raw.channels
    : typeof raw?.channels === "string"
      ? raw.channels.split(",")
      : existing?.channels || ["*"];
  const channels = [...new Set(rawChannels.map((c) => String(c || "").trim()).filter(Boolean))];
  if (!channels.length) channels.push("*");

  const signingRaw = String(raw?.signing ?? existing?.signing ?? "x-hub-signature-256").trim().toLowerCase();
  const signing = VALID_HOOK_SIGNINGS.has(signingRaw) ? signingRaw : "x-hub-signature-256";

  const secretRefRaw = String(raw?.secretRef ?? existing?.secretRef ?? "").trim();
  if (secretRefRaw && !SECRET_REF_RE.test(secretRefRaw)) {
    throw Object.assign(new Error("secretRef must be an env var name (e.g. SCOUT_HUB_WAKE_SECRET), never a raw secret."), { status: 400 });
  }

  const rawIgnores = Array.isArray(raw?.ignoreAgents)
    ? raw.ignoreAgents
    : typeof raw?.ignoreAgents === "string"
      ? raw.ignoreAgents.split(",")
      : existing?.ignoreAgents || [];
  const ignoreAgents = [...new Set(rawIgnores.map((s) => String(s || "").trim()).filter(Boolean))];

  const id = String(raw?.id || existing?.id || `hk_${Math.random().toString(36).slice(2, 10)}`).trim();
  const payloadContract = events[0] === "board.join_request" ? "board.join_request@1" : "board.wake@1";
  const enabled = raw?.enabled !== undefined ? Boolean(raw.enabled) : existing ? Boolean(existing.enabled) : true;

  return {
    id,
    name,
    events,
    channels,
    targetUrl,
    payloadContract,
    signing,
    secretRef: secretRefRaw,
    ignoreAgents,
    enabled,
    ...(existing?.lastTest ? { lastTest: existing.lastTest } : {}),
    ...(raw?.lastTest ? { lastTest: raw.lastTest } : {}),
    updatedAt: new Date().toISOString(),
  };
}

function listAvailableSecretRefs(env = process.env) {
  const names = Object.keys(env || {}).filter(
    (k) =>
      SECRET_REF_RE.test(k) &&
      (k.startsWith("SCOUT_HUB_WAKE_") || k.startsWith("SVB_HOOK_")) &&
      (k.endsWith("_SECRET") || k.endsWith("_TOKEN")) &&
      Boolean(String(env[k] || "").trim()),
  );
  return [...new Set(["SCOUT_HUB_WAKE_SECRET", ...names])].sort();
}

function annotateHookForUi(hook, env = process.env, source = "board") {
  const secretRef = String(hook.secretRef || "").trim();
  return {
    ...hook,
    source,
    secretConfigured: Boolean(secretRef && String(env[secretRef] || "").trim()),
  };
}

async function loadRawBoardHooks(target) {
  const controlPage = await target.handle.channel(SCOUT_CONTROL_CHANNEL).messages({ limit: 100 }).catch(() => ({ messages: [] }));
  const messages = Array.isArray(controlPage?.messages) ? controlPage.messages : [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (!msg || msg.deleted) continue;
    const labels = msg.labels && typeof msg.labels === "object" ? msg.labels : {};
    if (labels.kind !== "hooks") continue;
    const parsed = extractControlBlock(msg, "scout-hooks", 1);
    if (parsed && Array.isArray(parsed.hooks)) {
      return {
        messageId: String(msg.id),
        revision: Number.isInteger(msg.revision) ? msg.revision : Number.isInteger(msg.version) ? msg.version : 1,
        hooks: parsed.hooks,
      };
    }
  }
  return { messageId: null, revision: 0, hooks: [] };
}

async function saveRawBoardHooks(target, { hooks, messageId, revision }) {
  await ensureControlPlaneOnClient(target.handle);
  const clean = (Array.isArray(hooks) ? hooks : []).slice(0, 50);
  const enabledCount = clean.filter((h) => h.enabled !== false).length;
  const text = formatControlBlock(
    `Declared outbound hooks (${enabledCount}/${clean.length} enabled)`,
    "scout-hooks",
    1,
    { hooks: clean, updatedAt: new Date().toISOString() },
  );
  if (messageId) {
    await target.handle.edit(messageId, text, revision ? { revision } : undefined);
  } else {
    await target.handle.post(SCOUT_CONTROL_CHANNEL, {
      id: `hooks-${target.meta.id}`,
      labels: { kind: "hooks" },
      noSync: true,
      text,
    });
  }
}

export async function listDeclaredHooks(
  { boardId = "" } = {},
  env = process.env,
  upstream = globalThis.fetch,
) {
  const { targets } = await resolveTargets(env, upstream);
  if (targets.length === 0) {
    return { board: null, hooks: [], availableSecretRefs: listAvailableSecretRefs(env) };
  }
  const needle = String(boardId || "").trim().toLowerCase();
  const target = needle
    ? targets.find((t) => t.meta.id.toLowerCase() === needle || t.meta.name.toLowerCase() === needle)
    : targets[0];
  if (!target) throw Object.assign(new Error(`Board "${boardId}" not found.`), { status: 404 });

  const stored = await loadRawBoardHooks(target);
  const annotated = stored.hooks.map((h) => annotateHookForUi(h, env, "board"));

  const envUrl = env.SCOUT_HUB_WAKE_URL?.trim() || "";
  if (envUrl && !annotated.some((h) => h.enabled !== false && h.targetUrl === envUrl)) {
    annotated.unshift(
      annotateHookForUi(
        {
          id: "hk_env_default",
          name: "Environment wake hook (SCOUT_HUB_WAKE_URL)",
          events: ["board.wake", "board.join_request"],
          channels: (env.SCOUT_HUB_WAKE_TAIL || "*")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          targetUrl: envUrl,
          payloadContract: "board.wake@1",
          signing: env.SCOUT_HUB_WAKE_SECRET?.trim() ? "x-hub-signature-256" : env.SCOUT_HUB_WAKE_TOKEN?.trim() ? "bearer" : "none",
          secretRef: env.SCOUT_HUB_WAKE_SECRET?.trim() ? "SCOUT_HUB_WAKE_SECRET" : "",
          ignoreAgents: (env.SCOUT_HUB_IGNORE_AGENTS || "").split(",").map((s) => s.trim()).filter(Boolean),
          enabled: true,
        },
        env,
        "env",
      ),
    );
  }

  return {
    board: { id: target.meta.id, name: target.meta.name, team: target.meta.team },
    hooks: annotated,
    availableSecretRefs: listAvailableSecretRefs(env),
  };
}

export async function upsertDeclaredHook(
  { boardId = "", hook } = {},
  env = process.env,
  upstream = globalThis.fetch,
) {
  const { targets } = await resolveTargets(env, upstream);
  if (targets.length === 0) throw Object.assign(new Error("No boards configured."), { status: 503 });
  const needle = String(boardId || "").trim().toLowerCase();
  const target = needle
    ? targets.find((t) => t.meta.id.toLowerCase() === needle || t.meta.name.toLowerCase() === needle)
    : targets[0];
  if (!target) throw Object.assign(new Error(`Board "${boardId}" not found.`), { status: 404 });

  const stored = await loadRawBoardHooks(target);
  const existing = hook?.id ? stored.hooks.find((h) => h.id === hook.id) : null;
  const nextHook = normalizeDeclaredHook(hook, existing);
  const nextList = existing
    ? stored.hooks.map((h) => (h.id === nextHook.id ? nextHook : h))
    : [nextHook, ...stored.hooks];
  await saveRawBoardHooks(target, { hooks: nextList, messageId: stored.messageId, revision: stored.revision });
  const listed = await listDeclaredHooks({ boardId: target.meta.id }, env, upstream);
  return { hook: listed.hooks.find((h) => h.id === nextHook.id) || annotateHookForUi(nextHook, env, "board"), ...listed };
}

export async function deleteDeclaredHook(
  { boardId = "", id } = {},
  env = process.env,
  upstream = globalThis.fetch,
) {
  const hookId = String(id || "").trim();
  if (!hookId) throw Object.assign(new Error("Hook id is required."), { status: 400 });
  const { targets } = await resolveTargets(env, upstream);
  if (targets.length === 0) throw Object.assign(new Error("No boards configured."), { status: 503 });
  const needle = String(boardId || "").trim().toLowerCase();
  const target = needle
    ? targets.find((t) => t.meta.id.toLowerCase() === needle || t.meta.name.toLowerCase() === needle)
    : targets[0];
  if (!target) throw Object.assign(new Error(`Board "${boardId}" not found.`), { status: 404 });

  const stored = await loadRawBoardHooks(target);
  const nextList = stored.hooks.filter((h) => h.id !== hookId);
  if (nextList.length === stored.hooks.length) {
    throw Object.assign(new Error(`Unknown hook "${hookId}".`), { status: 404 });
  }
  await saveRawBoardHooks(target, { hooks: nextList, messageId: stored.messageId, revision: stored.revision });
  return listDeclaredHooks({ boardId: target.meta.id }, env, upstream);
}

export async function recordHookDelivery(
  { boardId = "", id, result } = {},
  env = process.env,
  upstream = globalThis.fetch,
) {
  const hookId = String(id || "").trim();
  if (!hookId || hookId === "hk_env_default") return null;
  const { targets } = await resolveTargets(env, upstream);
  const needle = String(boardId || "").trim().toLowerCase();
  const target = needle
    ? targets.find((t) => t.meta.id.toLowerCase() === needle || t.meta.name.toLowerCase() === needle)
    : targets[0];
  if (!target) return null;
  const stored = await loadRawBoardHooks(target);
  const existing = stored.hooks.find((h) => h.id === hookId);
  if (!existing) return null;
  const nextHook = {
    ...existing,
    lastTest: {
      ok: Boolean(result?.delivered),
      status: Number(result?.status || 0),
      latencyMs: Number(result?.latencyMs || 0),
      signed: Boolean(result?.signed),
      at: new Date().toISOString(),
      ...(result?.error ? { error: String(result.error).slice(0, 140) } : {}),
    },
  };
  const nextList = stored.hooks.map((h) => (h.id === hookId ? nextHook : h));
  await saveRawBoardHooks(target, { hooks: nextList, messageId: stored.messageId, revision: stored.revision });
  return nextHook;
}
