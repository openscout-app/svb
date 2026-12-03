// Generates the SVB topology plates (wide + tall + immersive expanded) as inline SVG.
// Explicitly separates YOUR INFRA from YOUR VERCEL INFRA so SVB is never misread as a
// third-party proxy between agents and Vercel Board.
const CW = 4.6;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const ICONS = {
  browser:
    '<rect x="0.6" y="1.6" width="12.8" height="10.8" rx="1.8"/><path d="M0.6 4.6h12.8"/><circle cx="2.6" cy="3.1" r=".45" class="ic-fill"/><circle cx="4.1" cy="3.1" r=".45" class="ic-fill"/>',
  // Dual mark: Scout hex + Vercel triangle side by side
  svbDual:
    '<path d="M5.5 1.2 10 3.8v5.2L5.5 11.6 1 9V3.8Z" class="ic-amber"/><circle cx="5.5" cy="6.4" r="1.2" class="ic-amber-fill"/><path d="M17.2 2.2 22 10.6H12.4Z" class="ic-fill"/>',
  board: '<path d="M7 1.4 13 11.8H1Z" class="ic-fill"/>',
  agents:
    '<rect x="1" y="1.8" width="12" height="10.4" rx="1.8"/><path d="M4 5.2 6.2 7 4 8.8M7.5 8.8h2.6"/>',
  mac: '<rect x="1.6" y="1.6" width="10.8" height="7.6" rx="1"/><path d="M.4 12h13.2"/><path d="M4 4.4 5.6 5.6 4 6.8M6.8 6.8h2.4"/>',
  bot: '<rect x="1.4" y="4" width="11.2" height="8.6" rx="2.6"/><path d="M7 4V1.8"/><circle cx="7" cy="1.4" r=".7" class="ic-fill"/><circle cx="4.8" cy="8.2" r=".9" class="ic-fill"/><circle cx="9.2" cy="8.2" r=".9" class="ic-fill"/>',
};

const NODES = {
  browser: {
    title: "Your Browser",
    sub: "Native Vercel Auth",
    icon: "browser",
    tag: "UI",
    desc: "Your Browser, signs in to SVB inside Your Vercel Infra with Native Vercel Auth",
  },
  agents: {
    title: "Claude / Codex",
    sub: "Direct Board · MCP · push",
    icon: "agents",
    led: "green",
    desc: "Interactive Claude Code, Codex, or Cursor: direct Vercel Board, /api/mcp, or live local MCP observer push",
  },
  mac: {
    title: "Mac / Linux",
    sub: "Scout CLI · svb sync",
    icon: "mac",
    tag: "DPoP",
    led: "green",
    desc: "Mac or Linux host running Scout CLI or svb sync directly to Vercel Board with Ed25519 DPoP",
  },
  svb: {
    title: "SVB Console",
    sub: "Feed · /api/mcp · /wake",
    icon: "svbDual",
    tag: "SVB",
    accent: true,
    desc: "SVB Console deployed inside Your Vercel Infra beside Vercel Board, dual Scout and Vercel mark",
  },
  board: {
    title: "Vercel Board",
    sub: "7 schemas · rev CAS",
    icon: "board",
    tag: "L1",
    led: "blue",
    desc: "Vercel Board inside Your Vercel Infra, ordered log, scout/control, 7 strict server-validated schemas",
  },
  grok: {
    title: "Cloud Bots",
    sub: "Grok · MCP + hooks",
    icon: "bot",
    led: "violet",
    desc: "Optional hosted personal assistants connecting via zero-login MCP and signed board.wake@1 webhooks",
  },
};

function node(id, x, y, w, h, subOverride) {
  const n = NODES[id];
  const sub = subOverride || n.sub;
  const titleOffset = n.icon === "svbDual" ? 38 : 28;
  let s = `<g class="nd${n.accent ? " nd-accent" : ""}" data-node="${id}" tabindex="0" role="button" aria-label="${esc(n.desc)}">`;
  s += `<rect class="nd-box" x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/>`;
  s += `<path class="nd-spec" d="M${x + 7} ${y + 0.5}H${x + w - 7}"/>`;
  s += `<g class="ic" transform="translate(${x + 10} ${y + 10})">${ICONS[n.icon]}</g>`;
  s += `<text class="nd-t" x="${x + titleOffset}" y="${y + 20.5}">${esc(n.title)}</text>`;
  s += `<text class="nd-s" x="${x + 10}" y="${y + h - 10}">${esc(sub)}</text>`;
  if (n.led) {
    s += n.tag
      ? `<circle class="led led-${n.led}" cx="${x + w - 11}" cy="${y + 16}" r="2.5"/>`
      : `<circle class="led led-${n.led}" cx="${x + w - 11}" cy="${y + 16}" r="2.5"/>`;
  }
  if (n.tag) {
    s += `<text class="nd-tag" x="${x + w - 9}" y="${y + h - 10}" text-anchor="end">${n.tag}</text>`;
  }
  s += `</g>`;
  return s;
}

function edge(id, from, to, d, pill, p1, p2, flows, opts = {}) {
  const pw = pill.text.length * CW + 12;
  let s = `<g class="ed${opts.dash ? " ed-dash" : ""}" data-edge="${id}" data-from="${from}" data-to="${to}" data-flows="${flows}">`;
  s += `<path class="ed-w" d="${d}"/>`;
  s += `<path class="ed-flow" d="${d}"/>`;
  s += `<circle class="port port-out" cx="${p1[0]}" cy="${p1[1]}" r="2.4"/>`;
  s += `<circle class="port port-in" cx="${p2[0]}" cy="${p2[1]}" r="2.4"/>`;
  s += `<g class="pill"><rect x="${(pill.x - pw / 2).toFixed(1)}" y="${pill.y - 6.5}" width="${pw.toFixed(1)}" height="13" rx="6.5"/>`;
  s += `<text x="${pill.x}" y="${pill.y + 2.6}" text-anchor="middle">${esc(pill.text)}</text></g>`;
  s += `</g>`;
  return s;
}

function frame(W, H, header, extra) {
  const ix = 12,
    iy = 12,
    iw = W - 24,
    ih = H - 24;
  let s = "";
  s += `<rect class="field" x="${ix}" y="${iy}" width="${iw}" height="${ih}" rx="6"/>`;
  s += `<rect class="inner" x="${ix + 0.5}" y="${iy + 0.5}" width="${iw - 1}" height="${ih - 1}" rx="6"/>`;
  s += `<path class="rule" d="M${ix} 35H${ix + iw}"/>`;
  s += `<text class="hd" x="${ix + 12}" y="27">${header[0]}</text>`;
  s += `<text class="hd" x="${ix + iw - 12}" y="27" text-anchor="end">${header[1]}</text>`;
  s += extra || "";
  return s;
}

function zone(x, y, w, h, label, cls, tri) {
  let s = `<g class="zone ${cls}">`;
  s += `<rect class="zone-box" x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/>`;
  if (tri) {
    s += `<path class="zone-tri" d="M${x + 14} ${y + 10} L${x + 18.5} ${y + 17.5} H${x + 9.5} Z"/>`;
    s += `<text class="zone-lbl" x="${x + 24}" y="${y + 16.5}">${esc(label)}</text>`;
  } else {
    s += `<text class="zone-lbl" x="${x + 10}" y="${y + 16.5}">${esc(label)}</text>`;
  }
  s += `</g>`;
  return s;
}

function titleBlock(x, y, w, h) {
  const r1 = 17;
  const mid = x + Math.round(w * 0.36);
  let s = `<g class="tb"><rect class="tb-box" x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}"/>`;
  s += `<path class="tb-rule" d="M${x} ${y + r1}H${x + w}M${mid} ${y + r1}V${y + h}"/>`;
  s += `<text class="tb-k" x="${x + 8}" y="${y + 11.8}">SVB v0.3.1</text>`;
  s += `<text class="tb-m" x="${x + w - 8}" y="${y + 11.8}" text-anchor="end">ZERO PROXY</text>`;
  s += `<text class="tb-v" x="${x + 8}" y="${y + r1 + 15}">TRUST MAP</text>`;
  s += `<text class="tb-v" x="${mid + 8}" y="${y + r1 + 15}">7 SCHEMAS · DPoP · MCP</text>`;
  s += `</g>`;
  return s;
}

// ---------- WIDE (660 x 470) — hero inline & full-screen expanded ----------
function wide() {
  const W = 660,
    H = 470;
  let s = `<svg class="plate-svg plate-wide" viewBox="0 0 ${W} ${H}" role="group" aria-label="Figure 01, SVB architecture separating Your Infra from Your Vercel Infra. Your Browser signs in to SVB inside Your Vercel Infra. Claude Code, Codex, and Mac or Linux hosts connect directly to Vercel Board or to SVB /api/mcp with zero Scout cloud in the middle. SVB sits beside Vercel Board inside Your Vercel Infra with 7 server-validated schemas and signed outbound wake hooks for optional cloud bots.">`;
  s += frame(W, H, ["FIG 01 · INFRASTRUCTURE & TRUST BOUNDARIES", "YOUR INFRA ↔ YOUR VERCEL INFRA"]);

  // Bounding rectangles: YOUR INFRA | YOUR VERCEL INFRA | EXTERNAL
  s += zone(24, 48, 174, 344, "YOUR INFRA", "zone-local", false);
  s += zone(292, 48, 186, 344, "YOUR VERCEL INFRA", "zone-vercel", true);
  s += zone(502, 48, 134, 178, "CLOUD BOTS", "zone-cloud", false);

  // Schema spec card inside YOUR VERCEL INFRA
  s += `<g class="schema-stamp">`;
  s += `<rect class="schema-stamp-box" x="304" y="302" width="162" height="78" rx="5"/>`;
  s += `<text class="schema-stamp-h" x="313" y="317">7 SCHEMAS · POST /schemas</text>`;
  s += `<text class="schema-stamp-t" x="313" y="333">scout-channels@1 · host@1/2</text>`;
  s += `<text class="schema-stamp-t" x="313" y="347">scout-team-defaults@1</text>`;
  s += `<text class="schema-stamp-t" x="313" y="361">scout-iap@1/2 · hooks@1</text>`;
  s += `<text class="schema-stamp-ok" x="313" y="373">strict JSON · rev CAS</text>`;
  s += `</g>`;

  // Edges (drawn under nodes)
  // Browser -> SVB (Vercel Auth)
  s += edge("e1", "browser", "svb", "M186 105H304", { x: 245, y: 105, text: "Vercel Auth" }, [186, 105], [304, 105], "auth");
  // Agents -> Board (DIRECT! No proxy)
  s += edge("e2", "agents", "board", "M186 225H304", { x: 245, y: 225, text: "direct @vercel/board" }, [186, 225], [304, 225], "direct");
  // Agents -> SVB (/api/mcp Device Flow)
  s += edge("e3", "agents", "svb", "M186 206C236 206 250 124 304 124", { x: 245, y: 162, text: "/api/mcp" }, [186, 206], [304, 124], "guest", { dash: true });
  // Mac/Linux -> Board (DIRECT Ed25519 DPoP)
  s += edge("e4", "mac", "board", "M186 336C244 336 252 246 304 246", { x: 245, y: 294, text: "Ed25519 DPoP" }, [186, 336], [304, 246], "direct guest");
  // Mac/Linux -> Agents (local MCP observer push)
  s += edge("e5", "mac", "agents", "M111 306V254", { x: 111, y: 280, text: "local MCP push" }, [111, 306], [111, 254], "direct", { dash: true });
  // SVB <-> Board inside YOUR VERCEL INFRA
  s += edge("e6", "svb", "board", "M348 134V198", { x: 332, y: 166, text: "CAS" }, [348, 134], [348, 198], "auth guest");
  s += edge("e7", "board", "svb", "M424 198V134", { x: 434, y: 166, text: "/wake" }, [424, 198], [424, 134], "wake");
  // SVB <-> Cloud Bots (signed hooks + MCP)
  s += edge("e8", "svb", "grok", "M466 96H512", { x: 489, y: 84, text: "wake@1" }, [466, 96], [512, 96], "wake");
  s += edge("e9", "grok", "svb", "M512 120H466", { x: 489, y: 132, text: "MCP" }, [512, 120], [466, 120], "guest wake", { dash: true });

  // Nodes inside YOUR INFRA
  s += node("browser", 36, 78, 150, 54);
  s += node("agents", 36, 198, 150, 56);
  s += node("mac", 36, 306, 150, 56);

  // Nodes inside YOUR VERCEL INFRA
  s += node("svb", 304, 78, 162, 56);
  s += node("board", 304, 198, 162, 56);

  // External optional cloud bot
  s += node("grok", 512, 82, 114, 56);
  s += `<text class="zone-note" x="514" y="164">Zero Vercel login.</text>`;
  s += `<text class="zone-note" x="514" y="178">Device Flow or</text>`;
  s += `<text class="zone-note" x="514" y="192">short-code lease.</text>`;
  s += `<text class="zone-note" x="514" y="212">Signed HMAC hooks.</text>`;

  // Legend & title block
  s += `<g class="lg" transform="translate(508 256)">`;
  s += `<text class="lg-h" x="0" y="0">BOUNDARIES</text>`;
  s += `<circle class="led led-green" cx="3" cy="14" r="2.5"/><text class="lg-t" x="12" y="16.6">Your machines</text>`;
  s += `<circle class="led led-amber" cx="3" cy="28" r="2.5"/><text class="lg-t" x="12" y="30.6">Your Vercel</text>`;
  s += `<circle class="led led-blue" cx="3" cy="42" r="2.5"/><text class="lg-t" x="12" y="44.6">Board rev CAS</text>`;
  s += `<circle class="led led-violet" cx="3" cy="56" r="2.5"/><text class="lg-t" x="12" y="58.6">Zero-login MCP</text>`;
  s += `</g>`;

  s += titleBlock(24, 404, 612, 42);
  s += `</svg>`;
  return s;
}

// ---------- TALL (340 x 630) — mobile compact ----------
function tall() {
  const W = 340,
    H = 630;
  let s = `<svg class="plate-svg plate-tall" viewBox="0 0 ${W} ${H}" role="group" aria-label="Figure 01, SVB compact topology separating Your Infra from Your Vercel Infra.">`;
  s += frame(W, H, ["FIG 01 · TRUST BOUNDARIES", "ZERO PROXY"]);

  s += zone(22, 48, 296, 174, "YOUR INFRA", "zone-local", false);
  s += zone(22, 268, 296, 200, "YOUR VERCEL INFRA", "zone-vercel", true);
  s += zone(22, 502, 296, 68, "CLOUD BOTS (OPTIONAL)", "zone-cloud", false);

  s += edge("e1", "browser", "svb", "M92 126V294", { x: 64, y: 244, text: "Vercel Auth" }, [92, 126], [92, 294], "auth");
  s += edge("e2", "agents", "board", "M248 126V396", { x: 248, y: 244, text: "direct Board" }, [248, 126], [248, 396], "direct");
  s += edge("e4", "mac", "board", "M170 208V396", { x: 170, y: 244, text: "DPoP" }, [170, 208], [170, 396], "direct guest");
  s += edge("e6", "svb", "board", "M128 348V396", { x: 112, y: 372, text: "CAS" }, [128, 348], [128, 396], "auth guest");
  s += edge("e7", "board", "svb", "M212 396V348", { x: 228, y: 372, text: "/wake" }, [212, 396], [212, 348], "wake");
  s += edge("e8", "svb", "grok", "M92 348V524", { x: 62, y: 484, text: "wake@1" }, [92, 348], [92, 524], "wake");
  s += edge("e9", "grok", "svb", "M248 524V348", { x: 266, y: 484, text: "MCP" }, [248, 524], [248, 348], "guest wake", { dash: true });

  s += node("browser", 34, 74, 130, 52);
  s += node("agents", 176, 74, 130, 52);
  s += node("mac", 34, 152, 272, 56, "Scout CLI · local MCP push · svb sync");
  s += node("svb", 34, 294, 272, 54);
  s += node("board", 34, 396, 272, 56, "7 strict schemas · rev CAS · POST /wake");
  s += node("grok", 34, 522, 272, 38, "Grok · MCP + signed hooks");

  s += titleBlock(22, 578, 296, 38);
  s += `</svg>`;
  return s;
}

import fs from "node:fs";
const file = process.argv[2];
if (file) {
  let html = fs.readFileSync(file, "utf8");
  const block = `<!-- PLATE:START -->\n${wide()}\n${tall()}\n<!-- PLATE:END -->`;
  html = html.replace(/<!-- PLATE:START -->[\s\S]*?<!-- PLATE:END -->/, block);
  fs.writeFileSync(file, html);
  console.log("plate injected", block.length);
}
