/**
 * Thin Vercel CLI integration for SVB.
 *
 * Lets `svb` reuse an existing `vercel login` session on macOS, Linux, and
 * Windows instead of asking the user to manually copy/paste API tokens.
 * Never logs, prints, or returns raw tokens in user-facing output.
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

function readJsonSafe(filePath) {
  try {
    if (!existsSync(filePath)) return null;
    const parsed = JSON.parse(readFileSync(filePath, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function vercelCliDataDirs(env = process.env, home = homedir()) {
  const dirs = [];
  if (process.platform === "darwin") {
    dirs.push(join(home, "Library", "Application Support", "com.vercel.cli"));
  }
  if (env.XDG_DATA_HOME) dirs.push(join(env.XDG_DATA_HOME, "com.vercel.cli"));
  if (env.XDG_CONFIG_HOME) dirs.push(join(env.XDG_CONFIG_HOME, "com.vercel.cli"));
  dirs.push(join(home, ".local", "share", "com.vercel.cli"));
  dirs.push(join(home, ".config", "com.vercel.cli"));
  if (env.APPDATA) dirs.push(join(env.APPDATA, "com.vercel.cli"));
  return [...new Set(dirs)];
}

export function readVercelCliSession({ cwd = process.cwd(), env = process.env, home = homedir() } = {}) {
  let token = env.VERCEL_TOKEN?.trim() || env.VERCEL_BOARD_TOKEN?.trim() || "";
  let tokenSource = token ? "env" : null;
  let team = env.VERCEL_TEAM?.trim() || env.VERCEL_ORG_ID?.trim() || "";
  let teamSource = team ? "env" : null;

  const linkedProject = readJsonSafe(join(cwd, ".vercel", "project.json"));
  const projectName = typeof linkedProject?.projectName === "string" ? linkedProject.projectName : "";
  const linkedOrgId = typeof linkedProject?.orgId === "string" ? linkedProject.orgId : "";

  if (!team && linkedOrgId) {
    team = linkedOrgId;
    teamSource = ".vercel/project.json";
  }

  for (const dir of vercelCliDataDirs(env, home)) {
    if (!token) {
      const auth = readJsonSafe(join(dir, "auth.json"));
      if (typeof auth?.token === "string" && auth.token.trim()) {
        token = auth.token.trim();
        tokenSource = "vercel-cli";
      }
    }
    if (!team) {
      const config = readJsonSafe(join(dir, "config.json"));
      if (typeof config?.currentTeam === "string" && config.currentTeam.trim()) {
        team = config.currentTeam.trim();
        teamSource = "vercel-cli";
      }
    }
  }

  return {
    token,
    tokenSource,
    team,
    teamSource,
    projectName,
    linkedOrgId,
  };
}

export function resolveVercelBin() {
  const probe = spawnSync("vercel", ["--version"], { encoding: "utf8" });
  if (probe.status === 0) return { cmd: "vercel", prefixArgs: [] };
  return { cmd: "npx", prefixArgs: ["--yes", "vercel"] };
}

export function runVercel(args, { cwd = process.cwd(), input, capture = false } = {}) {
  const { cmd, prefixArgs } = resolveVercelBin();
  return spawnSync(cmd, [...prefixArgs, ...args], {
    cwd,
    input,
    encoding: "utf8",
    stdio: capture ? ["pipe", "pipe", "pipe"] : [input !== undefined ? "pipe" : "inherit", "inherit", "inherit"],
  });
}
