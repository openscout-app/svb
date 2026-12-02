import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { detectMode, getConsoleState } from "../lib/control-plane.mjs";
import { readVercelCliSession } from "../lib/vercel-cli.mjs";

test("detectMode enters setup mode on Vercel when credentials are deferred", async () => {
  const env = { VERCEL: "1" };
  assert.equal(detectMode(env), "setup");
  const state = await getConsoleState(env);
  assert.equal(state.mode, "setup");
  assert.deepEqual(state.boards, []);
});

test("readVercelCliSession reads auth.json, config.json, and .vercel/project.json", () => {
  const root = mkdtempSync(join(tmpdir(), "svb-cli-test-"));
  try {
    const home = join(root, "home");
    const cwd = join(root, "proj");
    const cliDir = process.platform === "darwin"
      ? join(home, "Library", "Application Support", "com.vercel.cli")
      : join(home, ".local", "share", "com.vercel.cli");
    mkdirSync(cliDir, { recursive: true });
    mkdirSync(join(cwd, ".vercel"), { recursive: true });

    writeFileSync(join(cliDir, "auth.json"), JSON.stringify({ token: "test_token_placeholder" }), "utf8");
    writeFileSync(join(cliDir, "config.json"), JSON.stringify({ currentTeam: "team_demo" }), "utf8");
    writeFileSync(join(cwd, ".vercel", "project.json"), JSON.stringify({ projectName: "svb-demo", orgId: "team_linked" }), "utf8");

    const session = readVercelCliSession({ cwd, env: {}, home });
    assert.equal(session.token, "test_token_placeholder");
    assert.equal(session.tokenSource, "vercel-cli");
    assert.equal(session.team, "team_linked");
    assert.equal(session.teamSource, ".vercel/project.json");
    assert.equal(session.projectName, "svb-demo");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
