#!/usr/bin/env node
/**
 * Sync Scout's real core design tokens, appearance palettes, and App Frame CSS
 * directly from the sibling `scout-platform` repo into `public/scout-core/`.
 *
 * No npm package needed: SVB loads these exact core stylesheets directly in
 * `public/index.html` and binds its surfaces to Scout's OKLCH tokens and
 * `html[data-scout-frame]` contract.
 *
 * Usage:
 *   node scripts/sync-scout-frame.mjs           # sync from ../scout-platform
 *   node scripts/sync-scout-frame.mjs --check   # fail if local copy drifted
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultPlatformDir = resolve(rootDir, "..", "scout-platform");
const platformDir = resolve(process.env.SCOUT_PLATFORM_DIR || defaultPlatformDir);
const clientRoot = join(platformDir, "packages", "web", "client");
const outDir = join(rootDir, "public", "scout-core");
const checkOnly = process.argv.includes("--check");

const FILES = [
  { src: "styles/tokens.css", dest: "tokens.css" },
  { src: "styles/appearance.css", dest: "appearance.css" },
  { src: "scout/sidebar/frame.css", dest: "frame.css" },
];

if (!existsSync(clientRoot)) {
  if (checkOnly) {
    console.log(`Skipping scout-core sync check (sibling scout-platform not found at ${platformDir}).`);
    process.exit(0);
  }
  console.error(`Could not locate scout-platform web client at: ${clientRoot}`);
  console.error("Set SCOUT_PLATFORM_DIR=/path/to/scout-platform and retry.");
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
let drifted = 0;

for (const entry of FILES) {
  const srcPath = join(clientRoot, entry.src);
  const destPath = join(outDir, entry.dest);
  const sourceBody = readFileSync(srcPath, "utf8");
  const header = `/* Synced verbatim from scout-platform/packages/web/client/${entry.src} via scripts/sync-scout-frame.mjs */\n`;
  const expected = header + sourceBody;
  const current = existsSync(destPath) ? readFileSync(destPath, "utf8") : "";

  if (checkOnly) {
    if (current !== expected) {
      console.error(`DRIFT: public/scout-core/${entry.dest} differs from scout-platform/packages/web/client/${entry.src}`);
      drifted += 1;
    }
  } else {
    writeFileSync(destPath, expected, "utf8");
    console.log(`Synced public/scout-core/${entry.dest} (${expected.length} bytes)`);
  }
}

if (checkOnly) {
  if (drifted > 0) {
    console.error("Run `npm run sync:frame` to update public/scout-core/ from scout-platform.");
    process.exit(1);
  }
  console.log("scout-core CSS matches scout-platform verbatim.");
}
