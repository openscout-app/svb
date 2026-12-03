import test from "node:test";
import assert from "node:assert/strict";

import {
  createIdentityRegistry,
  createTokenBroker,
  generateHostKeyPair,
  resetDevIapState,
  signDpopProof,
} from "../lib/dpop.mjs";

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
