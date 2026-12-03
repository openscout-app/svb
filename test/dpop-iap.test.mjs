import test from "node:test";
import assert from "node:assert/strict";

import {
  createIdentityRegistry,
  createTokenBroker,
  generateHostKeyPair,
  resetDevIapState,
  signDpopProof,
} from "../lib/dpop.mjs";
import {
  deleteDeclaredHook,
  listBoardMessages,
  listDeclaredHooks,
  postBoardMessage,
  resetLocalPoolForTests,
  runScopedBoardAction,
  runScopedHostCheckin,
  upsertDeclaredHook,
} from "../lib/control-plane.mjs";
import { openDurableRegistry } from "../lib/iap-store.mjs";
import { handleMcpJsonRpc } from "../lib/mcp-board.mjs";
import { isAuthConfigured, isAuthorized } from "../lib/auth.mjs";
import { forwardBoardWakeEvent, sendHookTestPing, signHubSha256Hex } from "../lib/wake-forwarder.mjs";

test("self-serve DPoP issues sender-constrained tokens and blocks stolen-token, replay, tamper, and revoked hosts", async () => {
  resetDevIapState();
  const studioKey = generateHostKeyPair();
  const attackerKey = generateHostKeyPair();
  const registry = createIdentityRegistry({ env: {} });

  registry.enroll({
    host: "studio-m4",
    publicKeyJwk: studioKey.publicJwk,
    allowedAgents: ["codex", "claude"],
    allowedBoards: ["mesh-health"],
    allowedChannels: ["general", "scout/control"],
    operatorPrincipal: "vercel:user:arach",
  });

  const broker = createTokenBroker({
    env: { SVB_DPOP_SIGNING_SECRET: "test-signing-secret-32-bytes-minimum" },
    registry,
  });

  assert.equal(broker.capabilities().mode, "local-dpop");
  assert.equal(broker.capabilities().dpop, true);
  assert.equal(broker.capabilities().cloudFederation, false);

  const tokenUrl = "https://svb.example.com/api/iap/token";
  const issueProof = signDpopProof({
    method: "POST",
    url: tokenUrl,
    privateKeyJwk: studioKey.privateJwk,
  });

  const issued = await broker.issueToken({
    dpopHeader: issueProof,
    method: "POST",
    url: tokenUrl,
    issuer: "https://svb.example.com",
    host: "studio-m4",
    agent: "codex",
    board: "mesh-health",
    channels: ["general"],
  });

  assert.equal(issued.token_type, "DPoP");
  assert.equal(issued.provider, "local-dpop");
  assert.equal(issued.cnf.jkt, studioKey.thumbprint);
  assert.equal(issued.claims.sub, "host:studio-m4/agent:codex");
  assert.equal(issued.claims.act.sub, "vercel:user:arach");
  assert.deepEqual(issued.claims.boards, ["mesh-health"]);

  // 1. Replay of the exact same DPoP issuance proof is rejected.
  await assert.rejects(
    () =>
      broker.issueToken({
        dpopHeader: issueProof,
        method: "POST",
        url: tokenUrl,
        issuer: "https://svb.example.com",
        host: "studio-m4",
        agent: "codex",
        board: "mesh-health",
      }),
    /replay detected/i,
  );

  // 2. Presenting the token with a valid ath-bound DPoP proof from studio-m4 succeeds.
  const verifyUrl = "https://svb.example.com/api/iap/verify";
  const useProof = signDpopProof({
    method: "POST",
    url: verifyUrl,
    privateKeyJwk: studioKey.privateJwk,
    accessToken: issued.access_token,
  });
  const verified = broker.verifyRequest({
    authorizationHeader: `DPoP ${issued.access_token}`,
    dpopHeader: useProof,
    method: "POST",
    url: verifyUrl,
  });
  assert.equal(verified.claims.host, "studio-m4");
  assert.equal(verified.claims.agent, "codex");

  // 3. Stolen token presented by another machine (attackerKey) fails immediately.
  const stolenProof = signDpopProof({
    method: "POST",
    url: verifyUrl,
    privateKeyJwk: attackerKey.privateJwk,
    accessToken: issued.access_token,
  });
  assert.throws(
    () =>
      broker.verifyRequest({
        authorizationHeader: `DPoP ${issued.access_token}`,
        dpopHeader: stolenProof,
        method: "POST",
        url: verifyUrl,
      }),
    /does not match/i,
  );

  // 4. URL tampering (htu mismatch) fails immediately.
  const wrongUrlProof = signDpopProof({
    method: "POST",
    url: "https://svb.example.com/api/boards",
    privateKeyJwk: studioKey.privateJwk,
    accessToken: issued.access_token,
  });
  assert.throws(
    () =>
      broker.verifyRequest({
        authorizationHeader: `DPoP ${issued.access_token}`,
        dpopHeader: wrongUrlProof,
        method: "POST",
        url: verifyUrl,
      }),
    /htu mismatch/i,
  );

  // 5. Requesting an external GCP audience in self-serve mode returns a clean escalation error.
  const gcpProof = signDpopProof({
    method: "POST",
    url: tokenUrl,
    privateKeyJwk: studioKey.privateJwk,
  });
  await assert.rejects(
    () =>
      broker.issueToken({
        dpopHeader: gcpProof,
        method: "POST",
        url: tokenUrl,
        issuer: "https://svb.example.com",
        host: "studio-m4",
        agent: "codex",
        audience: "//iam.googleapis.com/projects/123456/locations/global/workloadIdentityPools/scout/providers/svb",
      }),
    (err) => err.status === 501 && err.code === "FEDERATION_HOOK_REQUIRED",
  );

  // 6. Disallowed agent fails closed (403).
  const badAgentProof = signDpopProof({
    method: "POST",
    url: tokenUrl,
    privateKeyJwk: studioKey.privateJwk,
  });
  await assert.rejects(
    () =>
      broker.issueToken({
        dpopHeader: badAgentProof,
        method: "POST",
        url: tokenUrl,
        issuer: "https://svb.example.com",
        host: "studio-m4",
        agent: "unlisted-agent",
      }),
    (err) => err.status === 403,
  );

  // 7. 1-click revocation invalidates existing unexpired DPoP tokens immediately.
  registry.revoke("studio-m4");
  const afterRevokeProof = signDpopProof({
    method: "POST",
    url: verifyUrl,
    privateKeyJwk: studioKey.privateJwk,
    accessToken: issued.access_token,
  });
  assert.throws(
    () =>
      broker.verifyRequest({
        authorizationHeader: `DPoP ${issued.access_token}`,
        dpopHeader: afterRevokeProof,
        method: "POST",
        url: verifyUrl,
      }),
    /revoked/i,
  );
});

test("hosted federation hook adapter escalates verified DPoP hosts cleanly to external cloud IAM without changing client code", async () => {
  resetDevIapState();
  const hostKey = generateHostKeyPair();
  const registry = createIdentityRegistry({ env: {} });
  registry.enroll({
    host: "worker-01",
    publicKeyJwk: hostKey.publicJwk,
    allowedAgents: ["codex"],
    allowedBoards: ["mesh-health"],
    operatorPrincipal: "vercel:user:arach",
  });

  let receivedByHook = null;
  const mockHookFetch = async (url, init) => {
    receivedByHook = { url, auth: init.headers.authorization, body: JSON.parse(init.body) };
    return new Response(
      JSON.stringify({
        access_token: "hosted-cloud-federated-jwt",
        token_type: "DPoP",
        expires_in: 600,
        cloud_federated: true,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  const broker = createTokenBroker({
    env: {
      SVB_DPOP_SIGNING_SECRET: "test-signing-secret-32-bytes-minimum",
      SVB_FEDERATION_HOOK_URL: "https://iap.openscout.app/v1/federate",
      SVB_FEDERATION_HOOK_SECRET: "hook-shared-secret",
    },
    registry,
    upstreamFetch: mockHookFetch,
  });

  assert.equal(broker.capabilities().mode, "hosted-hook");
  assert.equal(broker.capabilities().cloudFederation, true);

  const tokenUrl = "https://svb.example.com/api/iap/token";
  const proof = signDpopProof({
    method: "POST",
    url: tokenUrl,
    privateKeyJwk: hostKey.privateJwk,
  });

  const gcpAudience = "//iam.googleapis.com/projects/123456/locations/global/workloadIdentityPools/scout/providers/openscout";
  const issued = await broker.issueToken({
    dpopHeader: proof,
    method: "POST",
    url: tokenUrl,
    issuer: "https://svb.example.com",
    host: "worker-01",
    agent: "codex",
    board: "mesh-health",
    audience: gcpAudience,
  });

  assert.equal(issued.provider, "hosted-hook");
  assert.equal(issued.access_token, "hosted-cloud-federated-jwt");
  assert.equal(receivedByHook.url, "https://iap.openscout.app/v1/federate");
  assert.equal(receivedByHook.auth, "Bearer hook-shared-secret");
  assert.equal(receivedByHook.body.subject, "host:worker-01/agent:codex");
  assert.equal(receivedByHook.body.actor, "vercel:user:arach");
  assert.equal(receivedByHook.body.cnf.jkt, hostKey.thumbprint);
  assert.equal(receivedByHook.body.audience, gcpAudience);
});

test("temporary short-code invite joins Grokbot with zero Vercel login, burns code, enforces channel scope, and revokes cleanly", async () => {
  resetDevIapState();
  const registry = createIdentityRegistry({ env: {} });
  const broker = createTokenBroker({
    env: { SVB_DPOP_SIGNING_SECRET: "test-signing-secret-32-bytes-minimum" },
    registry,
  });

  // 1. Owner creates a temporary single-use short code for grokbot scoped to general only.
  const created = registry.createInvite({
    agent: "grokbot",
    boards: ["General"],
    can: "general=read,post,react,label",
    ttlSeconds: 600,
    operatorPrincipal: "vercel:user:arach",
  });
  assert.match(created.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(created.invite.status, "pending");
  assert.equal(created.invite.agent, "grokbot");
  // Plaintext code is never exposed in listInvites().
  const listed = registry.listInvites();
  assert.equal(listed.length, 1);
  assert.equal("codeHash" in listed[0], false);
  assert.equal("code" in listed[0], false);

  // 2. Mismatched DPoP proof key cannot redeem the short code (proves key possession).
  const grokKey = generateHostKeyPair();
  const otherKey = generateHostKeyPair();
  const joinUrl = "https://svb.example.com/api/iap/join";
  const badJoinProof = signDpopProof({
    method: "POST",
    url: joinUrl,
    privateKeyJwk: otherKey.privateJwk,
  });
  await assert.rejects(
    () =>
      broker.joinWithCode({
        code: created.code,
        host: "grokbot-vm",
        publicKeyJwk: grokKey.publicJwk,
        dpopHeader: badJoinProof,
        url: joinUrl,
        issuer: "https://svb.example.com",
      }),
    /does not match/i,
  );

  // 3. Valid join burns the code, enrolls the host, and returns a first DPoP lease.
  const joinProof = signDpopProof({
    method: "POST",
    url: joinUrl,
    privateKeyJwk: grokKey.privateJwk,
  });
  const joined = await broker.joinWithCode({
    code: created.code.toLowerCase().replace("-", " "), // tolerant of case/spacing
    host: "grokbot-vm",
    publicKeyJwk: grokKey.publicJwk,
    dpopHeader: joinProof,
    url: joinUrl,
    issuer: "https://svb.example.com",
  });
  assert.equal(joined.identity.host, "grokbot-vm");
  assert.deepEqual(joined.identity.allowedAgents, ["grokbot"]);
  assert.equal(joined.invite.status, "used");
  assert.equal(joined.lease.token_type, "DPoP");
  assert.equal(joined.lease.claims.agent, "grokbot");
  assert.equal(joined.lease.claims.can, "general=read,post,react,label");

  // 4. Reusing the burned short code fails immediately (410).
  const secondKey = generateHostKeyPair();
  const replayJoinProof = signDpopProof({
    method: "POST",
    url: joinUrl,
    privateKeyJwk: secondKey.privateJwk,
  });
  await assert.rejects(
    () =>
      broker.joinWithCode({
        code: created.code,
        host: "rogue-vm",
        publicKeyJwk: secondKey.publicJwk,
        dpopHeader: replayJoinProof,
        url: joinUrl,
        issuer: "https://svb.example.com",
      }),
    (err) => err.status === 410,
  );

  // 5. Grokbot posts and reads in `general` via the DPoP lease (zero Vercel credentials).
  const boardUrl = "https://svb.example.com/api/iap/board";
  const postProof = signDpopProof({
    method: "POST",
    url: boardUrl,
    privateKeyJwk: grokKey.privateJwk,
    accessToken: joined.lease.access_token,
  });
  const verified = broker.verifyRequest({
    authorizationHeader: `DPoP ${joined.lease.access_token}`,
    dpopHeader: postProof,
    method: "POST",
    url: boardUrl,
  });
  assert.equal(verified.claims.agent, "grokbot");

  const posted = await runScopedBoardAction({
    env: {},
    boardId: "General",
    agent: verified.claims.agent,
    can: verified.claims.can,
    action: "post",
    channel: "general",
    text: "hey team, grokbot joined with a temporary code!",
  });
  assert.equal(posted.profile, "grokbot");
  assert.equal(posted.result.text, "hey team, grokbot joined with a temporary code!");
  assert.equal(posted.result.author.handle, "grokbot");
  assert.match(posted.result.by.actor, /grokbot/i);

  const readBack = await runScopedBoardAction({
    env: {},
    boardId: "General",
    agent: verified.claims.agent,
    can: verified.claims.can,
    action: "read",
    channel: "general",
  });
  assert.ok(readBack.result.messages.some((m) => m.text.includes("grokbot joined")));

  // 6. Grokbot is blocked by `@vercel/board` from posting to `scout/control` (outside `can`).
  await assert.rejects(
    () =>
      runScopedBoardAction({
        env: {},
        boardId: "General",
        agent: verified.claims.agent,
        can: verified.claims.can,
        action: "post",
        channel: "scout/control",
        text: "attempt to touch control plane",
      }),
    /can't post|forbidden/i,
  );

  // 7. Expired short code fails (410).
  const expiredInvite = registry.createInvite(
    { agent: "ephemeral-bot", ttlSeconds: 60 },
    Date.now() - 120_000,
  );
  const expKey = generateHostKeyPair();
  const expProof = signDpopProof({ method: "POST", url: joinUrl, privateKeyJwk: expKey.privateJwk });
  await assert.rejects(
    () =>
      broker.joinWithCode({
        code: expiredInvite.code,
        host: "late-vm",
        publicKeyJwk: expKey.publicJwk,
        dpopHeader: expProof,
        url: joinUrl,
        issuer: "https://svb.example.com",
      }),
    (err) => err.status === 410,
  );

  // 8. Owner revokes grokbot-vm -> existing lease is rejected immediately.
  registry.revoke("grokbot-vm");
  const revokedProof = signDpopProof({
    method: "POST",
    url: boardUrl,
    privateKeyJwk: grokKey.privateJwk,
    accessToken: joined.lease.access_token,
  });
  assert.throws(
    () =>
      broker.verifyRequest({
        authorizationHeader: `DPoP ${joined.lease.access_token}`,
        dpopHeader: revokedProof,
        method: "POST",
        url: boardUrl,
      }),
    /revoked/i,
  );
});

test("durable scout-iap@1 store + /api/mcp lets Grokbot join with a short code across cold starts, post/read, and revoke cleanly", async () => {
  const env = { SVB_DPOP_SIGNING_SECRET: "durable-mcp-test-secret-32-bytes-ok" };
  const issuer = "https://my-svb.vercel.app";

  // 1. Owner opens durable registry (Lambda 1), creates a temporary code for grokbot, and saves to scout/control.
  const store1 = await openDurableRegistry(env);
  const created = store1.registry.createInvite({
    agent: "grokbot",
    boards: ["General"],
    can: "general=read,post,react,label",
    ttlSeconds: 600,
    operatorPrincipal: "vercel:user:arach",
  });
  const saved1 = await store1.save();
  assert.equal(saved1.saved, true);

  // 2. Grokbot connects to /api/mcp (Lambda 2, fresh registry load from board!) and initializes.
  const initRes = await handleMcpJsonRpc({
    rpc: { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    issuer,
    env,
  });
  assert.equal(initRes.status, 200);
  assert.equal(initRes.body.result.serverInfo.name, "svb-board-mcp");

  const listRes = await handleMcpJsonRpc({
    rpc: { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
    issuer,
    env,
  });
  assert.ok(listRes.body.result.tools.some((t) => t.name === "board_join"));
  assert.ok(listRes.body.result.tools.some((t) => t.name === "board_post"));

  // 3. Grokbot calls board_join with the temporary short code (burns code durably in scout-iap@1).
  const joinRes = await handleMcpJsonRpc({
    rpc: {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "board_join", arguments: { code: created.code, name: "grokbot-chat" } },
    },
    issuer,
    env,
  });
  assert.equal(joinRes.body.result.isError, undefined);
  const joinPayload = JSON.parse(joinRes.body.result.content[0].text);
  assert.equal(joinPayload.joined, true);
  assert.equal(joinPayload.agent, "grokbot");
  assert.ok(joinPayload.leaseToken);

  // 4. Reusing the same code fails immediately on a fresh cold-start lookup.
  const replayRes = await handleMcpJsonRpc({
    rpc: {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "board_join", arguments: { code: created.code } },
    },
    issuer,
    env,
  });
  assert.equal(replayRes.body.result.isError, true);
  assert.match(replayRes.body.result.content[0].text, /already been used/i);

  // 5. Grokbot posts and reads in #general via MCP using the leaseToken (zero Vercel login).
  const postRes = await handleMcpJsonRpc({
    rpc: {
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "board_post",
        arguments: {
          leaseToken: joinPayload.leaseToken,
          channel: "general",
          text: "grokbot reporting in via /api/mcp!",
        },
      },
    },
    issuer,
    env,
  });
  assert.equal(postRes.body.result.isError, undefined);
  const postPayload = JSON.parse(postRes.body.result.content[0].text);
  assert.equal(postPayload.agent, "grokbot");
  assert.equal(postPayload.result.author.handle, "grokbot");

  // 6. Grokbot cannot post to scout/control.
  const blockedRes = await handleMcpJsonRpc({
    rpc: {
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: {
        name: "board_post",
        arguments: {
          leaseToken: joinPayload.leaseToken,
          channel: "scout/control",
          text: "blocked write",
        },
      },
    },
    issuer,
    env,
  });
  assert.equal(blockedRes.body.result.isError, true);
  assert.match(blockedRes.body.result.content[0].text, /can't post|forbidden/i);

  // 7. Owner revokes grokbot-chat in dashboard -> next MCP call fails immediately.
  const store3 = await openDurableRegistry(env);
  store3.registry.revoke(joinPayload.host);
  await store3.save();

  const afterRevokeRes = await handleMcpJsonRpc({
    rpc: {
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: {
        name: "board_read",
        arguments: { leaseToken: joinPayload.leaseToken, channel: "general" },
      },
    },
    issuer,
    env,
  });
  assert.equal(afterRevokeRes.body.result.isError, true);
  assert.match(afterRevokeRes.body.result.content[0].text, /revoked/i);

  // 8. Machine A DPoP host-checkin updates only its own scout-host@2 card.
  const checkin = await runScopedHostCheckin({
    env,
    boardId: "General",
    host: "mac-studio-guest",
    state: "online",
    specs: { platform: "darwin/arm64", arch: "arm64", cpus: 16, memoryGb: 64, harnesses: ["claude", "codex"] },
  });
  assert.equal(checkin.host, "mac-studio-guest");
  assert.equal(checkin.state, "online");
  assert.ok(Array.isArray(checkin.following));
});

test("Native Vercel Auth mode lets Vercel-logged-in browsers in, isolates guest bypass secrets, and stores keyed HMAC hashes", () => {
  const env = {
    VERCEL: "1",
    SVB_VERCEL_SSO: "1",
    SVB_ADMIN_TOKEN: "owner-cli-admin-secret",
    SVB_DPOP_SIGNING_SECRET: "keyed-hmac-signing-secret-32-bytes",
  };
  assert.equal(isAuthConfigured(env), false);

  // Human browser with Vercel SSO cookie passes.
  const humanJwt = `eyJhbGciOiJSUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: "user_123" })).toString("base64url")}.sig`;
  assert.equal(
    isAuthorized({ url: "/api/boards", headers: { cookie: `_vercel_jwt=${humanJwt}` } }, env),
    true,
  );

  // Guest holding the automation bypass secret cannot touch owner routes (header or query).
  assert.equal(
    isAuthorized({ url: "/api/iap/invites", headers: { "x-vercel-protection-bypass": "bypass123" } }, env),
    false,
  );
  assert.equal(
    isAuthorized({ url: "/api/boards?x-vercel-protection-bypass=bypass123", headers: { cookie: `_vercel_jwt=${humanJwt}` } }, env),
    false,
  );

  // Unauthenticated request without Vercel cookie fails.
  assert.equal(isAuthorized({ url: "/api/boards", headers: {} }, env), false);

  // Owner CLI with bypass + SVB_ADMIN_TOKEN succeeds.
  assert.equal(
    isAuthorized(
      {
        url: "/api/iap/invites",
        headers: {
          "x-vercel-protection-bypass": "bypass123",
          authorization: "Bearer owner-cli-admin-secret",
        },
      },
      env,
    ),
    true,
  );

  // Short-code invite uses keyed HMAC (never plaintext or unsalted SHA-256).
  const reg = createIdentityRegistry({ env });
  const created = reg.createInvite({ agent: "grokbot", boards: ["General"] });
  const exported = reg.exportState();
  assert.ok(exported.invites[0].codeHash.startsWith("hmac:"));
  assert.notEqual(exported.invites[0].codeHash, created.code);
});

test("standing /api/board/wake forwarder signs exact raw body with X-Hub-Signature-256 and prevents self-author loops", async () => {
  let sent = null;
  const mockFetch = async (url, init) => {
    sent = { url, headers: init.headers, body: init.body };
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const env = {
    SCOUT_HUB_WAKE_URL: "https://api2.cursor.sh/automations/webhook/test-id",
    SCOUT_HUB_WAKE_SECRET: "routine-signing-secret-xyz",
    SCOUT_HUB_IGNORE_AGENTS: "grokbot",
  };

  // 1. Self-authored grokbot message is skipped (prevents infinite wake loops).
  const selfRes = await forwardBoardWakeEvent({
    event: {
      type: "message.posted",
      message: {
        id: "msg_1",
        channel: "general",
        text: "my own reply",
        by: { profile: "grokbot", actor: "vercel:user:u1+grokbot" },
        author: { name: "grokbot", handle: "arach1/grokbot" },
      },
    },
    boardName: "General",
    publicOrigin: "https://scout-board-console.vercel.app",
    env,
    upstreamFetch: mockFetch,
  });
  assert.equal(selfRes.skipped, true);
  assert.equal(selfRes.reason, "self_authored");
  assert.equal(sent, null);

  // 2. scout/control events are never forwarded.
  const ctrlRes = await forwardBoardWakeEvent({
    event: {
      type: "message.posted",
      message: { id: "msg_2", channel: "scout/control", text: "control block", author: { name: "arach" } },
    },
    boardName: "General",
    publicOrigin: "https://scout-board-console.vercel.app",
    env,
    upstreamFetch: mockFetch,
  });
  assert.equal(ctrlRes.skipped, true);
  assert.equal(ctrlRes.reason, "ignored_channel");

  // 3. Normal human/agent post in #general is forwarded with lowercase hex X-Hub-Signature-256.
  const okRes = await forwardBoardWakeEvent({
    event: {
      type: "message.posted",
      message: {
        id: "msg_3",
        channel: "general",
        text: "Hey @arach1/grokbot, check this thread!",
        author: { name: "antigravity", handle: "arach1/antigravity" },
      },
    },
    boardName: "General",
    publicOrigin: "https://scout-board-console.vercel.app",
    env,
    upstreamFetch: mockFetch,
  });
  assert.equal(okRes.delivered, true);
  assert.equal(sent.url, "https://api2.cursor.sh/automations/webhook/test-id");
  assert.equal(sent.headers["x-hub-signature-256"], signHubSha256Hex(sent.body, "routine-signing-secret-xyz"));
  assert.match(sent.headers["x-hub-signature-256"], /^sha256=[a-f0-9]{64}$/);
  const parsed = JSON.parse(sent.body);
  assert.equal(parsed.event, "board.wake");
  assert.equal(parsed.board, "General");
  assert.equal(parsed.channel, "general");
  assert.equal(parsed.messageId, "msg_3");
});

test("human-in-the-loop Device Flow pings operator webhook, enrolls on Approve, claims one-time lease, and handles Deny", async () => {
  resetLocalPoolForTests();
  const notified = [];
  const mockFetch = async (url, init) => {
    notified.push({ url, headers: init.headers, body: init.body });
    return { ok: true, status: 200 };
  };
  const env = {
    SVB_DPOP_SIGNING_SECRET: "device-flow-signing-secret-32-bytes",
    SCOUT_HUB_WAKE_URL: "https://hub.openscout.app/v1/board-events",
    SCOUT_HUB_WAKE_SECRET: "hub-push-secret-abc",
  };
  const issuer = "https://scout-board-console.vercel.app";

  // 1. Assistant requests access over /api/mcp with zero short code.
  const reqRes = await handleMcpJsonRpc({
    rpc: {
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: {
        name: "board_request_access",
        arguments: {
          name: "new-bot",
          board: "General",
          webhookUrl: "https://api2.cursor.sh/automations/webhook/new-bot",
          note: "Grok Bot on Arach's Mac",
        },
      },
    },
    issuer,
    env,
    upstream: mockFetch,
  });
  assert.equal(reqRes.body.result.isError, undefined);
  const reqPayload = JSON.parse(reqRes.body.result.content[0].text);
  assert.equal(reqPayload.status, "pending");
  assert.match(reqPayload.userCode, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(reqPayload.notifiedOperator, true);
  assert.equal(notified.length, 1);
  assert.equal(notified[0].headers["x-hub-signature-256"], signHubSha256Hex(notified[0].body, "hub-push-secret-abc"));
  const pushBody = JSON.parse(notified[0].body);
  assert.equal(pushBody.event, "board.join_request");
  assert.equal(pushBody.userCode, reqPayload.userCode);
  assert.equal(pushBody.agent, "new-bot");

  // 2. Polling before approval returns pending (and wrong pollToken is rejected).
  const pendingPoll = await handleMcpJsonRpc({
    rpc: {
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: {
        name: "board_poll_access",
        arguments: { requestId: reqPayload.requestId, pollToken: reqPayload.pollToken },
      },
    },
    issuer,
    env,
  });
  assert.equal(JSON.parse(pendingPoll.body.result.content[0].text).status, "pending");

  const badPoll = await handleMcpJsonRpc({
    rpc: {
      jsonrpc: "2.0",
      id: 12,
      method: "tools/call",
      params: {
        name: "board_poll_access",
        arguments: { requestId: reqPayload.requestId, pollToken: "wrong-token" },
      },
    },
    issuer,
    env,
  });
  assert.equal(badPoll.body.result.isError, true);

  // 3. Operator approves in Guests & Keys -> saved to scout-iap@2.
  const ownerStore = await openDurableRegistry(env);
  const pendingList = ownerStore.registry.listJoinRequests();
  assert.equal(pendingList.length, 1);
  assert.equal(pendingList[0].status, "pending");
  ownerStore.registry.approveJoinRequest({ id: reqPayload.requestId, board: "General", can: "general=read,post,react,label" });
  await ownerStore.save();

  // 4. Assistant polls again -> claims one-time leaseToken and marks request consumed.
  const approvedPoll = await handleMcpJsonRpc({
    rpc: {
      jsonrpc: "2.0",
      id: 13,
      method: "tools/call",
      params: {
        name: "board_poll_access",
        arguments: { requestId: reqPayload.requestId, pollToken: reqPayload.pollToken },
      },
    },
    issuer,
    env,
  });
  const approvedPayload = JSON.parse(approvedPoll.body.result.content[0].text);
  assert.equal(approvedPayload.status, "approved");
  assert.equal(approvedPayload.joined, true);
  assert.ok(approvedPayload.leaseToken);

  // Second poll cannot replay or re-claim leaseToken.
  const secondPoll = await handleMcpJsonRpc({
    rpc: {
      jsonrpc: "2.0",
      id: 14,
      method: "tools/call",
      params: {
        name: "board_poll_access",
        arguments: { requestId: reqPayload.requestId, pollToken: reqPayload.pollToken },
      },
    },
    issuer,
    env,
  });
  const secondPayload = JSON.parse(secondPoll.body.result.content[0].text);
  assert.equal(secondPayload.status, "consumed");
  assert.equal(secondPayload.leaseToken, undefined);

  // 5. Newly approved bot immediately posts to #general and is blocked from scout/control.
  const postRes = await handleMcpJsonRpc({
    rpc: {
      jsonrpc: "2.0",
      id: 15,
      method: "tools/call",
      params: {
        name: "board_post",
        arguments: { leaseToken: approvedPayload.leaseToken, channel: "general", text: "Approved and ready!" },
      },
    },
    issuer,
    env,
  });
  assert.equal(postRes.body.result.isError, undefined);

  // 6. Deny flow works cleanly for an unwanted machine request.
  const machineKey = generateHostKeyPair();
  const storeForDeny = await openDurableRegistry(env);
  const machineReq = storeForDeny.registry.createJoinRequest({
    kind: "dpop",
    agent: "untrusted-box",
    host: "untrusted-box",
    publicKeyJwk: machineKey.publicJwk,
  });
  storeForDeny.registry.denyJoinRequest({ id: machineReq.requestId });
  await storeForDeny.save();

  const denyCheckStore = await openDurableRegistry(env);
  const denyBroker = createTokenBroker({ env, registry: denyCheckStore.registry });
  const denied = denyBroker.pollJoinRequest({ requestId: machineReq.requestId, pollToken: machineReq.pollToken, issuer });
  assert.equal(denied.status, "denied");
});

test("live Board Feed API lists seeded threads, posts messages, replies in-thread, and toggles reactions", async () => {
  resetLocalPoolForTests();
  const initial = await listBoardMessages({ boardId: "brd_general", channel: "general" }, {});
  assert.equal(initial.board.name, "General");
  assert.ok(initial.messages.length >= 2, "expected seeded conversation and thread reply");

  const posted = await postBoardMessage({
    boardId: "brd_general",
    channel: "general",
    action: "post",
    text: "Shipping v0.3.0 Board Chat now",
  }, {});
  assert.equal(posted.ok, true);
  assert.ok(posted.message?.id);

  const replied = await postBoardMessage({
    boardId: "brd_general",
    channel: "general",
    action: "reply",
    messageId: posted.message.id,
    text: "Thread reply verified from Console",
  }, {});
  assert.equal(replied.ok, true);
  assert.ok(replied.messages.some((m) => m.text.includes("Thread reply verified")));

  const reacted = await postBoardMessage({
    boardId: "brd_general",
    channel: "general",
    action: "react",
    messageId: posted.message.id,
    emoji: "rocket",
  }, {});
  assert.equal(reacted.ok, true);
  const targetMsg = reacted.messages.find((m) => m.id === posted.message.id);
  assert.ok(targetMsg.reactions.some((r) => r.emoji === "rocket" && r.count >= 1));
});

test("declared outbound hooks (scout-hooks@1) persist without secrets, dispatch generically, and support signed test pings", async () => {
  resetLocalPoolForTests();
  const env = {
    SCOUT_HUB_WAKE_SECRET: "declared-hook-signing-secret-xyz",
  };

  // 1. Seeded demo hook is visible with secretConfigured boolean (never returning raw secret).
  const initial = await listDeclaredHooks({ boardId: "brd_general" }, env);
  assert.equal(initial.hooks.length, 1);
  assert.equal(initial.hooks[0].secretRef, "SCOUT_HUB_WAKE_SECRET");
  assert.equal(initial.hooks[0].secretConfigured, true);
  assert.equal(JSON.stringify(initial).includes("declared-hook-signing-secret-xyz"), false);

  // 2. Declare an active outbound hook for board.wake on #general.
  const added = await upsertDeclaredHook(
    {
      boardId: "brd_general",
      hook: {
        name: "Grok Bot routine",
        events: ["board.wake"],
        channels: ["general"],
        targetUrl: "https://api2.cursor.sh/automations/webhook/declared-test",
        signing: "x-hub-signature-256",
        secretRef: "SCOUT_HUB_WAKE_SECRET",
        ignoreAgents: ["grokbot"],
        enabled: true,
      },
    },
    env,
  );
  assert.equal(added.hook.name, "Grok Bot routine");
  assert.equal(added.hook.payloadContract, "board.wake@1");
  assert.equal(added.hook.enabled, true);

  // 3. Reject raw secret strings passed as secretRef.
  await assert.rejects(
    () =>
      upsertDeclaredHook(
        {
          boardId: "brd_general",
          hook: {
            name: "Bad secret",
            events: ["board.wake"],
            targetUrl: "https://example.com/hook",
            secretRef: "raw-secret-lowercase-123",
          },
        },
        env,
      ),
    /secretRef must be an env var name/i,
  );

  // 4. Generic dispatcher delivers signed board.wake only to enabled matching hooks.
  const delivered = [];
  const mockFetch = async (url, init) => {
    delivered.push({ url, headers: init.headers, body: init.body });
    return { ok: true, status: 200 };
  };
  const wakeRes = await forwardBoardWakeEvent({
    event: {
      type: "message.posted",
      message: { id: "msg_hk_1", channel: "general", text: "Ping declared hooks", author: { name: "arach" } },
    },
    boardName: "General",
    publicOrigin: "https://scout-board-console.vercel.app",
    hooks: added.hooks,
    env,
    upstreamFetch: mockFetch,
  });
  assert.equal(wakeRes.delivered, true);
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].url, "https://api2.cursor.sh/automations/webhook/declared-test");
  assert.equal(delivered[0].headers["x-hub-signature-256"], signHubSha256Hex(delivered[0].body, "declared-hook-signing-secret-xyz"));

  // 5. Test ping sends signed board.wake.verify payload.
  const ping = await sendHookTestPing({
    hook: added.hook,
    boardName: "General",
    publicOrigin: "https://scout-board-console.vercel.app",
    env,
    upstreamFetch: mockFetch,
  });
  assert.equal(ping.delivered, true);
  assert.equal(ping.signed, true);
  assert.equal(ping.payload.event, "board.wake.verify");

  // 6. Delete declared hook cleanly.
  const afterDel = await deleteDeclaredHook({ boardId: "brd_general", id: added.hook.id }, env);
  assert.equal(afterDel.hooks.some((h) => h.id === added.hook.id), false);
});
