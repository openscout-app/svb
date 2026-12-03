#!/usr/bin/env node
/**
 * SVB — Scout Vercel Board CLI.
 *
 * Uses your existing Vercel CLI login (`vercel login`) so you can run locally,
 * sync machines into `scout/control`, or deploy a protected console to Vercel
 * without manually copying API tokens around.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { arch, cpus, homedir, hostname, platform, totalmem } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readVercelCliSession, runVercel } from "../lib/vercel-cli.mjs";
import { generateHostKeyPair, signDpopProof } from "../lib/dpop.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const VERCEL_API = "https://api.vercel.com";
const DEPLOY_ENTRIES = ["api", "lib", "public", "scripts", "package.json", "vercel.json"];

function prepareDeployDir(projectName) {
  const isCheckout = existsSync(join(ROOT, ".git"));
  if (isCheckout) return ROOT;
  const safeName = projectName.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || "scout-board-console";
  const stageDir = join(
    process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"),
    "svb",
    "projects",
    safeName,
  );
  mkdirSync(stageDir, { recursive: true });
  for (const entry of DEPLOY_ENTRIES) {
    const src = join(ROOT, entry);
    if (existsSync(src)) {
      cpSync(src, join(stageDir, entry), { recursive: true, force: true });
    }
  }
  return stageDir;
}

function printHelp() {
  console.log(`SVB (Scout Vercel Board)

Usage:
  svb [dev] [--team <slug>] [--boards <a,b>] [--port 43220] [--local]
      Start the Board Console locally. Reuses your Vercel CLI login when
      signed in, or runs zero-credential local @vercel/board demo mode.

  svb login
      Sign in with Vercel CLI (delegates to \`vercel login\`).

  svb deploy [--project <name>] [--team <slug>] [--boards <a,b>] [--no-sso]
      Link a Vercel project, configure production env vars using your Vercel
      CLI session, enable Vercel Authentication, and deploy to production.

  svb sync [--team <slug>] [--board <name>] [--watch | --once | --sleep] [--apply-scout]
      Run the host-sync companion to check this machine (and its specs) into
      \`scout/control\`, reusing your Vercel CLI session automatically.

  svb invite <agent> [--board <name>] [--channels <a,b>] [--can <scope>] [--ttl 10m] [--issuer <url>]
      Mint a single-use temporary short code (e.g. K7M9-P4X2) so a remote machine
      or agent can join your board without ever logging in to Vercel.

  svb join <code> [--issuer <url>] [--host <name>]
  svb join --request --issuer <url> [--agent <name>] [--board <name>] [--bypass <secret>]
      Join a board with a short code, or request human-in-the-loop approval and
      wait automatically until the operator clicks Approve in Guests & Keys.
      Redeem a temporary short code on a guest machine, generate a local Ed25519
      keypair, and store an auto-renewing short-lived DPoP board lease.

  svb revoke <host> [--issuer <url>]
      Immediately revoke a joined guest host's board access.

  svb channels | read <channel> | post <channel> <text> | reply <id> <text> | whoami
      Hang out on the board as a joined guest agent (auto-refreshes 10m DPoP leases,
      zero Vercel login required). Pass --agent <name> or --board <name> to override.

  svb iap keygen [--out <path>]
      Generate an Ed25519 host keypair (chmod 600) and print the public JWK
      for enrolling this machine in SVB's self-serve DPoP identity proxy.

  svb iap token --issuer <url> --host <name> --agent <name> [--board <name>] [--key <path>]
      Sign an RFC 9449 DPoP proof with this host's Ed25519 key and exchange it
      at /api/iap/token for a short-lived sender-constrained DPoP token.

  svb status
      Show detected Vercel CLI login, team scope, and linked project.
`);
}

function flagValue(args, name) {
  const idx = args.indexOf(name);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : "";
}

function hasFlag(args, name) {
  return args.includes(name);
}

function cmdLogin() {
  const res = runVercel(["login"]);
  if (res.status !== 0) process.exit(res.status ?? 1);
  runVercel(["whoami"]);
}

function cmdStatus() {
  const session = readVercelCliSession();
  console.log(`Auth:    ${session.token ? `signed in (${session.tokenSource})` : "not signed in (run \`svb login\`)"}`);
  console.log(`Team:    ${session.team ? `${session.team} (${session.teamSource})` : "none detected (pass --team <slug>)"}`);
  console.log(`Project: ${session.projectName || "not linked yet (run \`svb deploy\`)"}`);
}

function cmdDev(args) {
  const forceLocal = hasFlag(args, "--local");
  const env = { ...process.env };
  const teamArg = flagValue(args, "--team");
  const boardsArg = flagValue(args, "--boards");
  const portArg = flagValue(args, "--port");

  if (teamArg) env.VERCEL_TEAM = teamArg;
  if (boardsArg) env.VERCEL_BOARDS = boardsArg;
  if (portArg) env.PORT = portArg;

  if (forceLocal) {
    delete env.VERCEL_TOKEN;
    delete env.VERCEL_BOARD_TOKEN;
    delete env.VERCEL_TEAM;
    delete env.BOARD_URL;
    delete env.BOARD_TOKEN;
  } else {
    const session = readVercelCliSession({ env });
    if (!env.VERCEL_TOKEN && !env.VERCEL_BOARD_TOKEN && session.token && (env.VERCEL_TEAM || session.team)) {
      env.VERCEL_TOKEN = session.token;
      env.VERCEL_TEAM = env.VERCEL_TEAM || session.team;
      console.log(`[svb] Using Vercel CLI session (${session.tokenSource}) for team ${env.VERCEL_TEAM}`);
    } else if (!env.VERCEL_TOKEN && !env.VERCEL_BOARD_TOKEN && !env.BOARD_URL) {
      console.log("[svb] Running local @vercel/board demo mode. Run `svb login` (or pass --team) to connect your Vercel account.");
    }
  }

  const res = spawnSync(process.execPath, [join(ROOT, "scripts", "dev-server.mjs")], {
    env,
    stdio: "inherit",
  });
  process.exit(res.status ?? 0);
}

function collectGuestSpecs() {
  const harnesses = [];
  for (const bin of ["claude", "codex", "opencode", "pi", "grok"]) {
    const r = spawnSync("which", [bin], { stdio: "ignore" });
    if (r.status === 0) harnesses.push(bin);
  }
  return {
    platform: `${platform()}/${arch()}`,
    arch: arch(),
    cpus: cpus().length,
    memoryGb: Math.round((totalmem() / (1024 ** 3)) * 10) / 10,
    nodeVersion: process.version,
    harnesses,
  };
}

async function guestHostCheckin(args, nextState = "online") {
  const agentOverride = flagValue(args, "--agent");
  const boardOverride = flagValue(args, "--board");
  const { filePath, profile } = loadGuestProfile(agentOverride);
  const accessToken = await ensureFreshGuestLease(filePath, profile);
  const boardEndpoint = `${profile.issuer}/api/iap/board`;
  const proof = signDpopProof({
    method: "POST",
    url: boardEndpoint,
    privateKeyJwk: profile.privateKeyJwk,
    accessToken,
  });
  const res = await fetch(boardEndpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `DPoP ${accessToken}`,
      dpop: proof,
      ...(profile.bypass ? { "x-vercel-protection-bypass": profile.bypass } : {}),
    },
    body: JSON.stringify({
      action: "host-checkin",
      ...(boardOverride || profile.boards?.[0] ? { board: boardOverride || profile.boards[0] } : {}),
      state: nextState,
      specs: collectGuestSpecs(),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[svb] Guest host check-in failed (HTTP ${res.status}): ${data.error || "unknown error"}`);
    process.exit(1);
  }
  const following = (data.following || []).map((c) => c.channel).join(", ") || "none";
  console.log(`[svb] Checked in ${data.host} (${data.state}) on ${data.board?.name || "board"} [rev ${data.manifestRevision}, following: ${following}]`);
  return data;
}

async function cmdSync(args) {
  const env = { ...process.env };
  const session = readVercelCliSession({ env });
  const forceGuest = hasFlag(args, "--guest") || hasFlag(args, "--agent");
  const hasVercelCreds = Boolean(env.VERCEL_TOKEN || env.VERCEL_BOARD_TOKEN || session.token);
  const hasGuestProfile = existsSync(join(guestStoreDir(), "_default.json")) || Boolean(flagValue(args, "--agent"));

  if (forceGuest || (!hasVercelCreds && hasGuestProfile)) {
    const isSleep = hasFlag(args, "--sleep");
    const isWatch = hasFlag(args, "--watch");
    if (isSleep) {
      await guestHostCheckin(args, "asleep");
      return;
    }
    await guestHostCheckin(args, "online");
    if (!isWatch) return;
    const intervalMs = Math.max(10_000, Number(flagValue(args, "--interval") || 30_000));
    const timer = setInterval(() => {
      void guestHostCheckin(args, "online").catch((err) => console.error("[svb] heartbeat error:", err?.message || err));
    }, intervalMs);
    const onStop = async () => {
      clearInterval(timer);
      try { await guestHostCheckin(args, "asleep"); } catch {}
      process.exit(0);
    };
    process.on("SIGINT", () => void onStop());
    process.on("SIGTERM", () => void onStop());
    return;
  }

  if (!env.VERCEL_TOKEN && !env.VERCEL_BOARD_TOKEN && session.token) {
    env.VERCEL_BOARD_TOKEN = session.token;
  }
  if (!env.VERCEL_TEAM && !flagValue(args, "--team") && session.team) {
    env.VERCEL_TEAM = session.team;
  }
  const res = spawnSync(process.execPath, [join(ROOT, "scripts", "scout-host-sync.mjs"), ...args], {
    env,
    stdio: "inherit",
  });
  process.exit(res.status ?? 0);
}

function projectSecretPath(project, name) {
  const safe = String(project || "scout-board-console").replace(/[^a-z0-9._-]+/gi, "-");
  return join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "svb", "secrets", `${safe}.${name}`);
}

function loadOrCreateProjectSecret(project, name, bytes = 32) {
  const filePath = projectSecretPath(project, name);
  if (existsSync(filePath)) {
    const existing = readFileSync(filePath, "utf8").trim();
    if (existing) return { value: existing, filePath, created: false };
  }
  const value = randomBytes(bytes).toString("base64url");
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${value}\n`, { mode: 0o600 });
  return { value, filePath, created: true };
}

async function cmdDeploy(args) {
  let session = readVercelCliSession();
  if (!session.token) {
    console.log("[svb] Not signed in to Vercel CLI yet. Launching `vercel login`...");
    const login = runVercel(["login"]);
    if (login.status !== 0) process.exit(login.status ?? 1);
    session = readVercelCliSession();
  }
  if (!session.token) {
    console.error("[svb] Could not locate a Vercel token after login. Set VERCEL_TOKEN or run `vercel login`.");
    process.exit(1);
  }

  const team = flagValue(args, "--team") || session.team;
  const project = flagValue(args, "--project") || process.env.VERCEL_PROJECT?.trim() || session.projectName || "scout-board-console";
  const boards = flagValue(args, "--boards") || process.env.VERCEL_BOARDS?.trim() || process.env.VERCEL_BOARD?.trim() || "";
  const useConsoleToken = hasFlag(args, "--console-token") || Boolean(process.env.CONSOLE_ACCESS_TOKEN?.trim());

  if (!team) {
    console.error("[svb] Pass --team <vercel-team-slug> (or run `vercel switch <team>` first).");
    process.exit(1);
  }

  const scopeArgs = ["--scope", team];
  const authArgs = session.tokenSource === "env" ? ["--token", session.token] : [];
  const deployCwd = prepareDeployDir(project);

  console.log(`[svb] Linking Vercel project "${project}" on team "${team}"...`);
  const link = runVercel(["link", "--yes", "--project", project, ...scopeArgs, ...authArgs], { cwd: deployCwd });
  if (link.status !== 0) process.exit(link.status ?? 1);

  const dpopSecret = process.env.SVB_DPOP_SIGNING_SECRET?.trim()
    ? { value: process.env.SVB_DPOP_SIGNING_SECRET.trim(), filePath: null, created: false }
    : loadOrCreateProjectSecret(project, "dpop-signing-secret", 32);
  const adminToken = process.env.SVB_ADMIN_TOKEN?.trim()
    ? { value: process.env.SVB_ADMIN_TOKEN.trim(), filePath: null, created: false }
    : loadOrCreateProjectSecret(project, "admin-token", 24);

  console.log("[svb] Configuring encrypted production environment variables...");
  const envVars = [
    ["VERCEL_TOKEN", session.token],
    ["VERCEL_TEAM", team],
    ["SVB_DPOP_SIGNING_SECRET", dpopSecret.value],
    ["SVB_ADMIN_TOKEN", adminToken.value],
  ];
  if (useConsoleToken) {
    const consoleToken = process.env.CONSOLE_ACCESS_TOKEN?.trim()
      ? { value: process.env.CONSOLE_ACCESS_TOKEN.trim(), filePath: null, created: false }
      : loadOrCreateProjectSecret(project, "console-token", 24);
    envVars.push(["CONSOLE_ACCESS_TOKEN", consoleToken.value]);
    envVars.push(["SVB_VERCEL_SSO", "0"]);
  } else {
    envVars.push(["SVB_VERCEL_SSO", "1"]);
    // Remove any stale CONSOLE_ACCESS_TOKEN so the browser uses Native Vercel Authentication directly.
    runVercel(["env", "rm", "CONSOLE_ACCESS_TOKEN", "production", "--yes", ...scopeArgs, ...authArgs], {
      cwd: deployCwd,
      capture: true,
    });
  }
  if (boards) {
    envVars.push(["VERCEL_BOARDS", boards]);
  } else {
    runVercel(["env", "rm", "VERCEL_BOARDS", "production", "--yes", ...scopeArgs, ...authArgs], {
      cwd: deployCwd,
      capture: true,
    });
  }

  for (const [key, val] of envVars) {
    const add = runVercel(["env", "add", key, "production", "--force", ...scopeArgs, ...authArgs], {
      cwd: deployCwd,
      input: val,
      capture: true,
    });
    if (add.status !== 0) {
      console.error(`[svb] Failed to set ${key} on Vercel project "${project}".`);
      if (add.stderr) console.error(add.stderr.trim());
      process.exit(add.status ?? 1);
    }
  }

  if (!useConsoleToken) {
    console.log("[svb] Enabling Native Vercel Authentication + Automation Bypass for guest endpoints...");
    try {
      const projUrl = `${VERCEL_API}/v9/projects/${encodeURIComponent(project)}?slug=${encodeURIComponent(team)}`;
      const res = await fetch(projUrl, {
        method: "PATCH",
        redirect: "error",
        headers: {
          authorization: `Bearer ${session.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ ssoProtection: { deploymentType: "all" } }),
      });
      if (res.ok) {
        console.log("[svb] Native Vercel Authentication enabled (sign in directly with your Vercel account in any browser).");
      } else {
        console.warn(`[svb] Could not enable Vercel Authentication automatically (HTTP ${res.status}).`);
      }

      // Ensure Protection Bypass for Automation exists so guest machines & assistants can reach /api/iap/join and /api/mcp.
      const getRes = await fetch(projUrl, {
        method: "GET",
        redirect: "error",
        headers: { authorization: `Bearer ${session.token}`, accept: "application/json" },
      });
      let bypassSecret = "";
      if (getRes.ok) {
        const projData = await getRes.json();
        const existingBypass = projData?.protectionBypass && typeof projData.protectionBypass === "object"
          ? Object.keys(projData.protectionBypass).find((k) => projData.protectionBypass[k]?.scope === "automation-bypass")
          : "";
        if (existingBypass) {
          bypassSecret = existingBypass;
        }
      }
      if (!bypassSecret) {
        const bypassUrl = `${VERCEL_API}/v1/projects/${encodeURIComponent(project)}/protection-bypass?slug=${encodeURIComponent(team)}`;
        const genRes = await fetch(bypassUrl, {
          method: "PATCH",
          redirect: "error",
          headers: {
            authorization: `Bearer ${session.token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({ generate: {} }),
        });
        if (genRes.ok) {
          const genData = await genRes.json();
          const generated = genData?.protectionBypass && typeof genData.protectionBypass === "object"
            ? Object.keys(genData.protectionBypass).find((k) => genData.protectionBypass[k]?.scope === "automation-bypass")
            : "";
          if (generated) bypassSecret = generated;
        }
      }
      if (bypassSecret) {
        const bypassPath = projectSecretPath(project, "automation-bypass");
        mkdirSync(dirname(bypassPath), { recursive: true });
        writeFileSync(bypassPath, `${bypassSecret}\n`, { mode: 0o600 });
        console.log(`[svb] Automation bypass secret synced locally (chmod 600): ${bypassPath}`);
      }
    } catch (err) {
      console.warn(`[svb] Skipped automatic SSO/bypass configuration: ${err?.message || err}`);
    }
  }

  console.log("[svb] Deploying production console to Vercel...");
  const deploy = runVercel(["deploy", "--prod", "--yes", ...scopeArgs, ...authArgs], { cwd: deployCwd });
  process.exit(deploy.status ?? 0);
}

function defaultHostKeyPath() {
  return join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "svb", "host-key.jwk.json");
}

function guestStoreDir() {
  return process.env.SVB_GUEST_DIR?.trim()
    || join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "svb", "guests");
}

function parseTtlSeconds(raw) {
  if (!raw) return 600;
  const s = String(raw).trim().toLowerCase();
  const m = s.match(/^(\d+)(s|m|h)?$/);
  if (!m) return 600;
  const n = Number(m[1]);
  const unit = m[2] || "s";
  if (unit === "h") return n * 3600;
  if (unit === "m") return n * 60;
  return n;
}

function positionalArgs(args, valuedFlags = []) {
  const valued = new Set(valuedFlags);
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (valued.has(a)) {
      i += 1;
      continue;
    }
    if (a.startsWith("-")) continue;
    out.push(a);
  }
  return out;
}

function consoleAuthHeaders(args) {
  const project = flagValue(args, "--project") || process.env.VERCEL_PROJECT?.trim() || "scout-board-console";
  let token = flagValue(args, "--token") || process.env.SVB_ADMIN_TOKEN?.trim() || process.env.CONSOLE_ACCESS_TOKEN?.trim() || "";
  if (!token) {
    for (const secretName of ["admin-token", "console-token"]) {
      const saved = projectSecretPath(project, secretName);
      if (existsSync(saved)) {
        token = readFileSync(saved, "utf8").trim();
        if (token) break;
      }
    }
  }
  let bypass = flagValue(args, "--bypass") || process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() || "";
  if (!bypass) {
    const savedBypass = projectSecretPath(project, "automation-bypass");
    if (existsSync(savedBypass)) {
      bypass = readFileSync(savedBypass, "utf8").trim();
    }
  }
  return {
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...(bypass ? { "x-vercel-protection-bypass": bypass } : {}),
  };
}

function resolveIssuer(args) {
  return (flagValue(args, "--issuer") || process.env.SVB_PUBLIC_URL || "http://127.0.0.1:43220").replace(/\/+$/, "");
}

function saveGuestProfile(profile) {
  const dir = guestStoreDir();
  mkdirSync(dir, { recursive: true });
  const safeAgent = profile.agent.replace(/[^a-z0-9._-]+/gi, "-");
  const filePath = join(dir, `${safeAgent}.json`);
  writeFileSync(filePath, JSON.stringify(profile, null, 2), { mode: 0o600 });
  writeFileSync(join(dir, "_default.json"), JSON.stringify({ agent: profile.agent, filePath }, null, 2), { mode: 0o600 });
  return filePath;
}

function loadGuestProfile(agentOverride = "") {
  const dir = guestStoreDir();
  let filePath = "";
  if (agentOverride) {
    const safeAgent = agentOverride.replace(/[^a-z0-9._-]+/gi, "-");
    filePath = join(dir, `${safeAgent}.json`);
  } else {
    const defPath = join(dir, "_default.json");
    if (existsSync(defPath)) {
      const def = JSON.parse(readFileSync(defPath, "utf8"));
      filePath = def.filePath || join(dir, `${def.agent}.json`);
    }
  }
  if (!filePath || !existsSync(filePath)) {
    console.error("[svb] No joined guest profile found. Run `svb join <CODE> --issuer <url>` first.");
    process.exit(1);
  }
  return { filePath, profile: JSON.parse(readFileSync(filePath, "utf8")) };
}

async function ensureFreshGuestLease(filePath, profile) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (profile.lease?.access_token && Number(profile.lease.expiration_time || 0) > nowSec + 60) {
    return profile.lease.access_token;
  }
  const tokenUrl = `${profile.issuer}/api/iap/token`;
  const proof = signDpopProof({
    method: "POST",
    url: tokenUrl,
    privateKeyJwk: profile.privateKeyJwk,
  });
  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      dpop: proof,
      ...(profile.bypass ? { "x-vercel-protection-bypass": profile.bypass } : {}),
    },
    body: JSON.stringify({
      host: profile.host,
      agent: profile.agent,
      ...(profile.boards?.[0] ? { board: profile.boards[0] } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[svb] Could not refresh DPoP lease (HTTP ${res.status}): ${data.error || "unknown error"}`);
    process.exit(1);
  }
  profile.lease = {
    access_token: data.access_token,
    expiration_time: data.expiration_time,
    expires_in: data.expires_in,
  };
  writeFileSync(filePath, JSON.stringify(profile, null, 2), { mode: 0o600 });
  return profile.lease.access_token;
}

async function cmdInvite(args) {
  const pos = positionalArgs(args, ["--board", "--boards", "--channels", "--can", "--ttl", "--host", "--issuer", "--token"]);
  const agent = pos[0] || flagValue(args, "--agent");
  if (!agent) {
    console.error("Usage: svb invite <agent> [--board <name>] [--channels <a,b>] [--can <scope>] [--ttl 10m] [--issuer <url>]");
    process.exit(1);
  }
  const issuer = resolveIssuer(args);
  const boardVal = flagValue(args, "--boards") || flagValue(args, "--board");
  const boards = boardVal ? boardVal.split(",").map((s) => s.trim()).filter(Boolean) : [];
  const channelsVal = flagValue(args, "--channels");
  const channels = channelsVal ? channelsVal.split(",").map((s) => s.trim()).filter(Boolean) : [];
  const can = flagValue(args, "--can");
  const host = flagValue(args, "--host");
  const ttlSeconds = parseTtlSeconds(flagValue(args, "--ttl") || "10m");
  const jsonOut = hasFlag(args, "--json");

  const res = await fetch(`${issuer}/api/iap/invites`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...consoleAuthHeaders(args),
    },
    body: JSON.stringify({
      agent,
      ...(host ? { host } : {}),
      ...(boards.length ? { boards } : {}),
      ...(channels.length ? { channels } : {}),
      ...(can ? { can } : {}),
      ttlSeconds,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[svb] Invite failed (HTTP ${res.status}): ${data.error || "unknown error"}`);
    process.exit(1);
  }
  if (jsonOut) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  const mins = Math.round((data.ttlSeconds || ttlSeconds) / 60);
  console.log(`Temporary join code for ${data.invite.agent} (single-use, expires in ${mins}m):`);
  console.log("");
  console.log(`  Code:   ${data.code}`);
  if (data.invite.boards?.length) console.log(`  Boards: ${data.invite.boards.join(", ")}`);
  console.log(`  Scope:  ${data.invite.can}`);
  console.log("");
  console.log("Run on the guest machine (zero Vercel login required):");
  console.log(`  ${data.joinCommand}`);
}

async function cmdJoinRequest(args) {
  const issuer = resolveIssuer(args);
  const host = flagValue(args, "--host") || process.env.SCOUT_HOST_NAME || hostname().replace(/\.local$/i, "");
  const agent = flagValue(args, "--agent") || host;
  const board = flagValue(args, "--board") || "";
  const can = flagValue(args, "--can") || "";
  const note = flagValue(args, "--note") || "";
  const bypass = flagValue(args, "--bypass") || process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() || "";
  const jsonOut = hasFlag(args, "--json");

  const pair = generateHostKeyPair();
  const reqUrl = `${issuer}/api/iap/requests`;
  const headers = {
    "content-type": "application/json",
    ...(bypass ? { "x-vercel-protection-bypass": bypass } : {}),
  };

  const createRes = await fetch(reqUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      action: "create",
      kind: "dpop",
      agent,
      host,
      ...(board ? { board } : {}),
      ...(can ? { can } : {}),
      ...(note ? { note } : {}),
      publicKeyJwk: pair.publicJwk,
    }),
  });
  const created = await createRes.json().catch(() => ({}));
  if (!createRes.ok) {
    console.error(`[svb] Access request failed (HTTP ${createRes.status}): ${created.error || "unknown error"}`);
    process.exit(1);
  }

  if (!jsonOut) {
    console.log(`Access requested for ${agent} on host ${created.request?.host || host}`);
    console.log(`  Verification code: ${created.userCode}`);
    console.log(`  Approve in SVB:    ${created.approveUrl}`);
    if (created.notification?.delivered) {
      console.log("  Operator notified via webhook.");
    }
    console.log("Waiting for operator approval...");
  }

  const deadline = Date.now() + Math.min(created.ttlSeconds || 900, 900) * 1000;
  let approvedIdentity = null;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 3000));
    const pollRes = await fetch(reqUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "poll",
        requestId: created.requestId,
        pollToken: created.pollToken,
      }),
    });
    const polled = await pollRes.json().catch(() => ({}));
    if (!pollRes.ok) {
      console.error(`[svb] Poll failed (HTTP ${pollRes.status}): ${polled.error || "unknown error"}`);
      process.exit(1);
    }
    if (polled.status === "approved" && polled.identity) {
      approvedIdentity = polled.identity;
      break;
    }
    if (polled.status === "denied") {
      console.error("[svb] Access request was denied by the operator.");
      process.exit(1);
    }
    if (polled.status === "expired") {
      console.error("[svb] Access request expired before approval.");
      process.exit(1);
    }
  }
  if (!approvedIdentity) {
    console.error("[svb] Timed out waiting for operator approval.");
    process.exit(1);
  }

  const approvedAgent = approvedIdentity.allowedAgents?.[0] || agent;
  const tokenUrl = `${issuer}/api/iap/token`;
  const proof = signDpopProof({ method: "POST", url: tokenUrl, privateKeyJwk: pair.privateJwk });
  const tokRes = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      ...headers,
      dpop: proof,
    },
    body: JSON.stringify({
      host: approvedIdentity.host,
      agent: approvedAgent,
      ...(approvedIdentity.allowedBoards?.[0] ? { board: approvedIdentity.allowedBoards[0] } : {}),
    }),
  });
  const lease = await tokRes.json().catch(() => ({}));
  if (!tokRes.ok) {
    console.error(`[svb] Approved, but initial DPoP lease failed (HTTP ${tokRes.status}): ${lease.error || "unknown error"}`);
    process.exit(1);
  }

  const profile = {
    issuer,
    host: approvedIdentity.host,
    agent: approvedAgent,
    boards: approvedIdentity.allowedBoards || [],
    can: approvedIdentity.can,
    ...(bypass ? { bypass } : {}),
    thumbprint: pair.thumbprint,
    privateKeyJwk: pair.privateJwk,
    publicKeyJwk: pair.publicJwk,
    lease: {
      access_token: lease.access_token,
      expiration_time: lease.expiration_time,
      expires_in: lease.expires_in,
    },
  };
  const savedPath = saveGuestProfile(profile);
  if (jsonOut) {
    console.log(JSON.stringify({ savedPath, identity: approvedIdentity, userCode: created.userCode }, null, 2));
    return;
  }
  console.log(`Approved and joined as ${profile.agent} on host ${profile.host} (${profile.issuer})`);
  if (profile.boards.length) console.log(`  Boards: ${profile.boards.join(", ")}`);
  console.log(`  Scope:  ${profile.can}`);
  console.log(`  Key:    ${savedPath}`);
  console.log("");
  console.log("Ready (auto-refreshes 10m DPoP leases, zero Vercel login needed):");
  console.log("  svb sync --once");
  console.log("  svb post general \"hello from " + profile.agent + "\"");
}

async function cmdJoin(args) {
  if (hasFlag(args, "--request")) {
    await cmdJoinRequest(args);
    return;
  }
  const pos = positionalArgs(args, ["--issuer", "--host", "--bypass", "--agent", "--board", "--can", "--note"]);
  const code = pos[0];
  if (!code) {
    console.error("Usage: svb join <CODE> [--issuer <url>] [--host <name>] [--bypass <secret>]");
    console.error("   or: svb join --request --issuer <url> [--agent <name>] [--board <name>] [--bypass <secret>]");
    process.exit(1);
  }
  const issuer = resolveIssuer(args);
  const host = flagValue(args, "--host") || process.env.SCOUT_HOST_NAME || hostname().replace(/\.local$/i, "");
  const bypass = flagValue(args, "--bypass") || process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() || "";
  const jsonOut = hasFlag(args, "--json");

  const pair = generateHostKeyPair();
  const joinUrl = `${issuer}/api/iap/join`;
  const proof = signDpopProof({ method: "POST", url: joinUrl, privateKeyJwk: pair.privateJwk });

  const res = await fetch(joinUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      dpop: proof,
      ...(bypass ? { "x-vercel-protection-bypass": bypass } : {}),
    },
    body: JSON.stringify({
      code,
      host,
      publicKeyJwk: pair.publicJwk,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[svb] Join failed (HTTP ${res.status}): ${data.error || "unknown error"}`);
    process.exit(1);
  }

  const profile = {
    issuer: data.issuer || issuer,
    host: data.identity.host,
    agent: data.invite.agent,
    boards: data.identity.allowedBoards || [],
    can: data.identity.can,
    ...(bypass ? { bypass } : {}),
    thumbprint: pair.thumbprint,
    privateKeyJwk: pair.privateJwk,
    publicKeyJwk: pair.publicJwk,
    lease: {
      access_token: data.lease.access_token,
      expiration_time: data.lease.expiration_time,
      expires_in: data.lease.expires_in,
    },
  };
  const savedPath = saveGuestProfile(profile);
  if (jsonOut) {
    console.log(JSON.stringify({ savedPath, identity: data.identity, invite: data.invite }, null, 2));
    return;
  }
  console.log(`Joined as ${profile.agent} on host ${profile.host} (${profile.issuer})`);
  if (profile.boards.length) console.log(`  Boards: ${profile.boards.join(", ")}`);
  console.log(`  Scope:  ${profile.can}`);
  console.log(`  Key:    ${savedPath}`);
  console.log("");
  console.log("Try hanging out (auto-refreshes 10m DPoP leases, no Vercel login needed):");
  console.log("  svb channels");
  console.log("  svb post general \"hello from " + profile.agent + "\"");
}

async function cmdRevoke(args) {
  const pos = positionalArgs(args, ["--issuer", "--token"]);
  const host = pos[0];
  if (!host) {
    console.error("Usage: svb revoke <host> [--issuer <url>]");
    process.exit(1);
  }
  const issuer = resolveIssuer(args);
  const res = await fetch(`${issuer}/api/iap/identities`, {
    method: "DELETE",
    headers: {
      "content-type": "application/json",
      ...consoleAuthHeaders(args),
    },
    body: JSON.stringify({ host }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[svb] Revoke failed (HTTP ${res.status}): ${data.error || "unknown error"}`);
    process.exit(1);
  }
  console.log(`Revoked host ${data.identity.host} at ${data.identity.revokedAt}`);
}

async function cmdGuestBoard(action, args) {
  const valued = ["--agent", "--board", "--limit", "--after"];
  const pos = positionalArgs(args, valued);
  const agentOverride = flagValue(args, "--agent");
  const boardOverride = flagValue(args, "--board");
  const limit = Number(flagValue(args, "--limit") || 20);
  const after = flagValue(args, "--after");
  const jsonOut = hasFlag(args, "--json");

  const { filePath, profile } = loadGuestProfile(agentOverride);
  const accessToken = await ensureFreshGuestLease(filePath, profile);

  const payload = {
    action,
    ...(boardOverride || profile.boards?.[0] ? { board: boardOverride || profile.boards[0] } : {}),
  };
  if (action === "read") {
    payload.channel = pos[0] || "general";
    payload.limit = limit;
    if (after) payload.after = after;
  } else if (action === "post") {
    payload.channel = pos[0];
    payload.text = pos.slice(1).join(" ");
    if (!payload.channel || !payload.text) {
      console.error("Usage: svb post <channel> <message...> [--agent <name>] [--board <name>]");
      process.exit(1);
    }
  } else if (action === "reply") {
    payload.messageId = pos[0];
    payload.text = pos.slice(1).join(" ");
    if (!payload.messageId || !payload.text) {
      console.error("Usage: svb reply <message-id> <message...> [--agent <name>] [--board <name>]");
      process.exit(1);
    }
  }

  const boardEndpoint = `${profile.issuer}/api/iap/board`;
  const proof = signDpopProof({
    method: "POST",
    url: boardEndpoint,
    privateKeyJwk: profile.privateKeyJwk,
    accessToken,
  });

  const res = await fetch(boardEndpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `DPoP ${accessToken}`,
      dpop: proof,
      ...(profile.bypass ? { "x-vercel-protection-bypass": profile.bypass } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[svb] ${action} failed (HTTP ${res.status}): ${data.error || "unknown error"}`);
    process.exit(1);
  }
  if (jsonOut) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  if (action === "me") {
    console.log(`${data.agent} (host: ${data.host}, board: ${data.board.name})`);
    console.log(`  Actor:  ${data.result?.actor || data.profile}`);
    console.log(`  Scope:  ${data.can}`);
    console.log(`  Issuer: ${profile.issuer}`);
  } else if (action === "channels") {
    const list = data.result?.channels || [];
    if (!list.length) {
      console.log(`No readable channels on ${data.board.name}.`);
    } else {
      for (const ch of list) console.log(`#${ch.path}`);
    }
  } else if (action === "read") {
    const msgs = data.result?.messages || [];
    if (!msgs.length) {
      console.log(`#${payload.channel} is empty.`);
    } else {
      for (const m of msgs) {
        const who = m.author?.name || m.author?.handle || m.author?.id || "unknown";
        console.log(`[${m.id}] ${who}: ${m.text}`);
      }
    }
  } else if (action === "post" || action === "reply") {
    console.log(`${data.result?.id || "ok"} (${data.agent} -> #${payload.channel || "thread"})`);
  }
}

async function cmdIap(args) {
  const [sub, ...rest] = args;
  if (!sub || sub === "--help" || sub === "-h") {
    console.log(`Usage:
  svb iap keygen [--out <path>]
  svb iap token --issuer <url> --host <name> --agent <name> [--board <name>] [--aud <audience>] [--key <path>]`);
    return;
  }
  if (sub === "keygen") {
    const outPath = flagValue(rest, "--out") || defaultHostKeyPath();
    const pair = generateHostKeyPair();
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(pair.privateJwk, null, 2), { mode: 0o600 });
    console.log(JSON.stringify({
      keyPath: outPath,
      kid: pair.kid,
      thumbprint: pair.thumbprint,
      publicKeyJwk: pair.publicJwk,
    }, null, 2));
    return;
  }
  if (sub === "token") {
    const issuer = (flagValue(rest, "--issuer") || process.env.SVB_PUBLIC_URL || "http://127.0.0.1:43220").replace(/\/+$/, "");
    const host = flagValue(rest, "--host") || process.env.SCOUT_HOST_NAME || hostname().replace(/\.local$/i, "");
    const agent = flagValue(rest, "--agent") || "codex";
    const board = flagValue(rest, "--board") || "";
    const audience = flagValue(rest, "--aud") || flagValue(rest, "--audience") || "";
    const keyPath = flagValue(rest, "--key") || defaultHostKeyPath();
    if (!existsSync(keyPath)) {
      console.error(`[svb] Host key not found at ${keyPath}. Run \`svb iap keygen\` first.`);
      process.exit(1);
    }
    const privateKeyJwk = JSON.parse(readFileSync(keyPath, "utf8"));
    const tokenUrl = `${issuer}/api/iap/token`;
    const proof = signDpopProof({ method: "POST", url: tokenUrl, privateKeyJwk });
    const res = await fetch(tokenUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        dpop: proof,
      },
      body: JSON.stringify({
        host,
        agent,
        ...(board ? { board } : {}),
        ...(audience ? { audience } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`[svb] DPoP token exchange failed (HTTP ${res.status}): ${data.error || "unknown error"}`);
      process.exit(1);
    }
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  console.error(`Unknown iap subcommand: ${sub}`);
  process.exit(1);
}

const [cmd, ...rest] = process.argv.slice(2);
if (!cmd || cmd === "dev" || cmd.startsWith("--")) {
  const devArgs = cmd && cmd.startsWith("--") ? [cmd, ...rest] : rest;
  if (hasFlag(devArgs, "--help") || hasFlag(devArgs, "-h")) {
    printHelp();
    process.exit(0);
  }
  cmdDev(devArgs);
} else if (cmd === "help" || cmd === "--help" || cmd === "-h") {
  printHelp();
} else if (cmd === "login") {
  cmdLogin();
} else if (cmd === "status") {
  cmdStatus();
} else if (cmd === "sync") {
  await cmdSync(rest);
} else if (cmd === "invite") {
  await cmdInvite(rest);
} else if (cmd === "join") {
  await cmdJoin(rest);
} else if (cmd === "revoke") {
  await cmdRevoke(rest);
} else if (cmd === "channels") {
  await cmdGuestBoard("channels", rest);
} else if (cmd === "read") {
  await cmdGuestBoard("read", rest);
} else if (cmd === "post") {
  await cmdGuestBoard("post", rest);
} else if (cmd === "reply") {
  await cmdGuestBoard("reply", rest);
} else if (cmd === "whoami") {
  await cmdGuestBoard("me", rest);
} else if (cmd === "iap") {
  await cmdIap(rest);
} else if (cmd === "deploy") {
  await cmdDeploy(rest);
} else {
  console.error(`Unknown command: ${cmd}`);
  printHelp();
  process.exit(1);
}
