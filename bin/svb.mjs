#!/usr/bin/env node
/**
 * SVB — Scout Vercel Board CLI.
 *
 * Uses your existing Vercel CLI login (`vercel login`) so you can run locally,
 * sync machines into `scout/control`, or deploy a protected console to Vercel
 * without manually copying API tokens around.
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { readVercelCliSession, runVercel } from "../lib/vercel-cli.mjs";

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

function cmdSync(args) {
  const env = { ...process.env };
  const session = readVercelCliSession({ env });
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
  const noSso = hasFlag(args, "--no-sso");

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

  console.log("[svb] Configuring encrypted production environment variables...");
  const envVars = [
    ["VERCEL_TOKEN", session.token],
    ["VERCEL_TEAM", team],
  ];
  if (boards) envVars.push(["VERCEL_BOARDS", boards]);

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

  if (!noSso) {
    console.log("[svb] Enabling Vercel Authentication login door on production...");
    try {
      const ssoUrl = `${VERCEL_API}/v9/projects/${encodeURIComponent(project)}?slug=${encodeURIComponent(team)}`;
      const res = await fetch(ssoUrl, {
        method: "PATCH",
        redirect: "error",
        headers: {
          authorization: `Bearer ${session.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ ssoProtection: { deploymentType: "all" } }),
      });
      if (res.ok) {
        console.log("[svb] Vercel Authentication enabled for all deployments.");
      } else {
        console.warn(`[svb] Could not enable Vercel Authentication automatically (HTTP ${res.status}). You can enable it in Project Settings -> Deployment Protection or set CONSOLE_ACCESS_TOKEN.`);
      }
    } catch (err) {
      console.warn(`[svb] Skipped automatic SSO protection: ${err?.message || err}`);
    }
  }

  console.log("[svb] Deploying production console to Vercel...");
  const deploy = runVercel(["deploy", "--prod", "--yes", ...scopeArgs, ...authArgs], { cwd: deployCwd });
  process.exit(deploy.status ?? 0);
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
  cmdSync(rest);
} else if (cmd === "deploy") {
  await cmdDeploy(rest);
} else {
  console.error(`Unknown command: ${cmd}`);
  printHelp();
  process.exit(1);
}
