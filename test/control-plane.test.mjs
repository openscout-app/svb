import assert from "node:assert/strict";
import { test } from "node:test";
import { isAuthorized } from "../lib/auth.mjs";
import {
  getConsoleState,
  listBoardMessages,
  resetLocalPoolForTests,
  updateChannelPolicy,
  updateHostState,
  updateTeamDefaults,
} from "../lib/control-plane.mjs";

const LOCAL_ENV = { VERCEL_TOKEN: "", VERCEL_TEAM: "", BOARD_URL: "", BOARD_TOKEN: "", BOARD_DATA_DIR: "" };

test("local @vercel/board mode boots two boards with validated schemas and converges online vs asleep hosts", async () => {
  resetLocalPoolForTests();
  const initial = await getConsoleState(LOCAL_ENV);
  assert.equal(initial.mode, "local");
  assert.equal(initial.boards.length, 2);

  const general = initial.boards.find((b) => b.name === "General");
  assert.ok(general);
  const schemaNames = new Set(general.schemas.map((s) => s.name));
  assert.ok(schemaNames.has("scout-channels"));
  assert.ok(schemaNames.has("scout-host"));
  assert.ok(schemaNames.has("scout-team-defaults"));
  assert.ok(schemaNames.has("scout-task"));
  const initialRev = general.manifestRevision;
  assert.ok(initialRev >= 1);
  assert.equal(general.hosts.find((h) => h.host === "studio-m4")?.converged, true);

  const asleepBefore = general.hosts.find((h) => h.host === "air-travel");
  assert.equal(asleepBefore.state, "asleep");
  assert.equal(asleepBefore.converged, false);

  const initialControlCount = general.controlMessages.length;

  // Follow scout/decisions: edits manifest in place (no message bloat), converges online hosts, keeps asleep host behind.
  const afterFollow = await updateChannelPolicy(
    { boardId: general.id, channel: "scout/decisions", follow: true, role: "reviewer", delivery: "mention" },
    LOCAL_ENV,
  );
  const nextRev = afterFollow.board.manifestRevision;
  assert.ok(nextRev > initialRev);
  assert.equal(afterFollow.board.controlMessages.length, initialControlCount);
  assert.equal(afterFollow.board.channels.find((c) => c.channel === "scout/decisions")?.follow, true);
  assert.equal(afterFollow.board.hosts.find((h) => h.host === "studio-m4")?.appliedRevision, nextRev);
  assert.equal(afterFollow.board.hosts.find((h) => h.host === "studio-m4")?.converged, true);
  assert.equal(afterFollow.board.hosts.find((h) => h.host === "air-travel")?.converged, false);

  // Wake air-travel: converges cleanly to nextRev.
  const afterWake = await updateHostState(
    { boardId: general.id, host: "air-travel", state: "online" },
    LOCAL_ENV,
  );
  const awakeAfter = afterWake.board.hosts.find((h) => h.host === "air-travel");
  assert.equal(awakeAfter.state, "online");
  assert.equal(awakeAfter.appliedRevision, nextRev);
  assert.equal(awakeAfter.converged, true);
  assert.ok(awakeAfter.following.includes("scout/decisions"));

  // Update team defaults in place.
  const prevDefaultsRev = general.teamDefaults.revision;
  const afterDefaults = await updateTeamDefaults(
    { boardId: general.id, recommended: ["general", "scout/decisions", "scout/tasks"] },
    LOCAL_ENV,
  );
  assert.ok(afterDefaults.board.teamDefaults.revision > prevDefaultsRev);
  assert.deepEqual(afterDefaults.board.teamDefaults.recommended, ["general", "scout/decisions", "scout/tasks"]);
  assert.equal(afterDefaults.board.controlMessages.length, initialControlCount);
});

test("scout/tasks exposes structured scout-task@1 task blocks and delivery replies", async () => {
  resetLocalPoolForTests();
  const initial = await getConsoleState(LOCAL_ENV);
  const general = initial.boards.find((b) => b.name === "General");
  const feed = await listBoardMessages({ boardId: general.id, channel: "scout/tasks" }, LOCAL_ENV);
  assert.ok(feed.messages.length >= 2);
  const root = feed.messages.find((m) => !m.re && m.task);
  assert.ok(root);
  assert.equal(root.task.taskId, "TSK-101");
  assert.equal(root.task.status, "assigned");
  assert.ok(!root.text.includes("```json#scout-task@1"));
  const deliveryReply = feed.messages.find((m) => m.re === root.id && m.task?.status === "delivered");
  assert.ok(deliveryReply);
  assert.ok(deliveryReply.task.delivery?.checks?.includes("HTTP 200"));
});

test("optional CONSOLE_ACCESS_TOKEN protects API routes when configured", () => {
  assert.equal(isAuthorized({ headers: {} }, {}), true);
  assert.equal(isAuthorized({ headers: {} }, { CONSOLE_ACCESS_TOKEN: "top-secret-123" }), false);
  assert.equal(isAuthorized({ headers: { authorization: "Bearer wrong" } }, { CONSOLE_ACCESS_TOKEN: "top-secret-123" }), false);
  assert.equal(isAuthorized({ headers: { authorization: "Bearer top-secret-123" } }, { CONSOLE_ACCESS_TOKEN: "top-secret-123" }), true);
  assert.equal(isAuthorized({ headers: { cookie: "scout_console_token=top-secret-123" } }, { CONSOLE_ACCESS_TOKEN: "top-secret-123" }), true);
});
