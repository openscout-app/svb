// Renders the SVB OpenGraph card (1200x630) to site/assets/og.png.
//
// Usage (from the svb repo root):
//   PUPPETEER_DIR=/path/to/node_modules/puppeteer-core node site/tools/gen-og.mjs
// PUPPETEER_DIR is optional when puppeteer-core is resolvable from cwd.
// CHROME_PATH overrides the Chrome binary (defaults to macOS Google Chrome).
//
// Renders at deviceScaleFactor 2, verifies Geist fonts loaded and that no SVG
// labels overlap, then downsamples to an exact 1200x630 PNG with macOS `sips`.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, "../assets/og.png");
const W = 1200, H = 630;

/* ---------- diagram (simplified Fig 01) ---------- */
const CW = 4.8; // Geist Mono advance at 8px
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const ICONS = {
  browser: '<rect x="0.6" y="1.6" width="12.8" height="10.8" rx="1.8"/><path d="M0.6 4.6h12.8"/><circle cx="2.6" cy="3.1" r=".45" class="f"/><circle cx="4.1" cy="3.1" r=".45" class="f"/>',
  svb: '<path d="M7 .8 12.6 4v6L7 13.2 1.4 10V4Z"/><path d="M7 4.3 9.6 5.8v2.4L7 9.7 4.4 8.2V5.8Z" class="f"/>',
  board: '<rect x=".6" y="1" width="12.8" height="3" rx=".8"/><rect x=".6" y="5.5" width="12.8" height="3" rx=".8"/><rect x=".6" y="10" width="8.6" height="3" rx=".8"/>',
  mac: '<rect x="1.6" y="1.6" width="10.8" height="7.6" rx="1"/><path d="M.4 12h13.2"/><path d="M4 4.4 5.6 5.6 4 6.8M6.8 6.8h2.4"/>',
  key: '<circle cx="4.4" cy="7" r="3"/><path d="M7.4 7h6M11.2 7v2.6M13.2 7v1.8"/>',
  hub: '<circle cx="7" cy="7" r="1.8"/><circle cx="7" cy="1.6" r="1.1"/><circle cx="1.9" cy="10.4" r="1.1"/><circle cx="12.1" cy="10.4" r="1.1"/><path d="M7 2.7v2.5M2.8 9.8l2.6-1.8M11.2 9.8 8.6 8"/>',
  bot: '<rect x="1.4" y="4" width="11.2" height="8.6" rx="2.6"/><path d="M7 4V1.8"/><circle cx="7" cy="1.4" r=".7" class="f"/><circle cx="4.8" cy="8.2" r=".9" class="f"/><circle cx="9.2" cy="8.2" r=".9" class="f"/>',
};
const NODES = {
  browser: ["Your Browser", "Vercel Auth", "browser"],
  svb: ["SVB", "console · /wake", "svb", "L2"],
  hub: ["Scout Hub", "IAM · push wake", "hub", "L4"],
  guests: ["Guests & Keys", "scout-iap@1", "key", null, "violet"],
  board: ["Vercel Board", "scout/control", "board", "L1", "blue"],
  grok: ["Grok Bot", "MCP + Wake", "bot"],
  mac: ["Mac / Linux", "Scout CLI · sync", "mac", "L3", "green"],
};
const nw = 130, nh = 58;
function node(id, x, y) {
  const [title, sub, icon, tag, led] = NODES[id];
  let s = `<g class="nd" data-node="${id}"><rect class="box" x="${x}" y="${y}" width="${nw}" height="${nh}" rx="8"/>`;
  s += `<path class="spec" d="M${x + 8} ${y + .5}H${x + nw - 8}"/>`;
  s += `<g class="ic" transform="translate(${x + 12} ${y + 13}) scale(1.05)">${ICONS[icon]}</g>`;
  s += `<text class="t" x="${x + 33}" y="${y + 24.5}">${esc(title)}</text>`;
  s += `<text class="s" x="${x + 12}" y="${y + nh - 13}">${esc(sub)}</text>`;
  if (tag) s += `<text class="tag" x="${x + nw - 10}" y="${y + nh - 13}" text-anchor="end">${tag}</text>`;
  if (led) s += tag
    ? `<circle class="led ${led}" cx="${x + nw - 12}" cy="${y + 20}" r="3"/>`
    : `<circle class="led ${led}" cx="${x + nw - 12}" cy="${y + nh - 16}" r="3"/>`;
  return s + `</g>`;
}
function edge(d, p1, p2, pill, dash) {
  const pw = pill[2].length * CW + 12;
  let s = `<g class="ed${dash ? " dash" : ""}"><path d="${d}"/>`;
  s += `<circle class="po" cx="${p1[0]}" cy="${p1[1]}" r="2.5"/><circle class="pi" cx="${p2[0]}" cy="${p2[1]}" r="2.5"/>`;
  s += `<g class="pill"><rect x="${(pill[0] - pw / 2).toFixed(1)}" y="${pill[1] - 7.5}" width="${pw.toFixed(1)}" height="15" rx="7.5"/>`;
  s += `<text x="${pill[0]}" y="${pill[1] + 2.9}" text-anchor="middle">${esc(pill[2])}</text></g></g>`;
  return s;
}
function diagram() {
  const c = [20, 235, 450], r = [34, 164, 294];
  const cx = c.map((x) => x + nw / 2), cy = r.map((y) => y + nh / 2);
  let s = `<svg class="dia" viewBox="0 0 600 400" xmlns="http://www.w3.org/2000/svg">`;
  s += `<rect class="frame" x=".5" y=".5" width="599" height="399" rx="14"/>`;
  s += edge(`M150 ${cy[0]}H235`, [150, cy[0]], [235, cy[0]], [192.5, cy[0], "HTTPS · SSO"]);
  s += edge(`M365 ${cy[0]}H450`, [365, cy[0]], [450, cy[0]], [407.5, cy[0], "X-Hub-Sig-256"]);
  s += edge(`M${cx[0]} ${r[0] + nh}V${r[1]}`, [cx[0], r[0] + nh], [cx[0], r[1]], [cx[0], 128, "mint code"]);
  s += edge(`M270 ${r[0] + nh}V${r[1]}`, [270, r[0] + nh], [270, r[1]], [270, 128, "rev CAS"]);
  s += edge(`M330 ${r[1]}V${r[0] + nh}`, [330, r[1]], [330, r[0] + nh], [330, 128, "POST /wake"]);
  s += edge(`M${cx[2]} ${r[0] + nh}V${r[1]}`, [cx[2], r[0] + nh], [cx[2], r[1]], [cx[2], 128, "webhook"]);
  s += edge(`M450 ${cy[1]}H365`, [450, cy[1]], [365, cy[1]], [407.5, cy[1], "MCP"], true);
  s += edge(`M${cx[1]} ${r[2]}V${r[1] + nh}`, [cx[1], r[2]], [cx[1], r[1] + nh], [cx[1], 258, "Ed25519 DPoP"]);
  // classic quarter-ellipse arc: Guests & Keys -> Mac / Linux
  const ax = 235, ay = r[1] + nh, rx = ax - cx[0], ry = cy[2] - ay;
  const px = +(ax - rx * Math.SQRT1_2).toFixed(1), py = +(ay + ry * Math.SQRT1_2).toFixed(1);
  s += edge(`M${cx[0]} ${ay}A${rx} ${ry} 0 0 0 ${ax} ${cy[2]}`, [cx[0], ay], [ax, cy[2]], [px, py, "K7M9-P4X2"]);
  s += node("browser", c[0], r[0]) + node("svb", c[1], r[0]) + node("hub", c[2], r[0]);
  s += node("guests", c[0], r[1]) + node("board", c[1], r[1]) + node("grok", c[2], r[1]);
  s += node("mac", c[1], r[2]);
  s += `<text class="cap" x="580" y="378" text-anchor="end">FIG 01 · SVB TOPOLOGY</text>`;
  return s + `</svg>`;
}

/* ---------- card ---------- */
const html = `<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=block">
<style>
*{box-sizing:border-box;margin:0}
html,body{width:${W}px;height:${H}px;background:#000;overflow:hidden}
body{font-family:Geist,Inter,-apple-system,sans-serif;color:#ededed;-webkit-font-smoothing:antialiased;position:relative}
.rail{position:absolute;background:rgba(255,255,255,.08)}
.rv{top:0;bottom:0;width:1px}.rh{left:0;right:0;height:1px}
.card{position:absolute;inset:40px 40px 40px 40px;display:grid;grid-template-columns:500px 540px;gap:40px;align-items:center;padding:0 0 0 40px}
.left{height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:36px 0 32px}
.brand{display:flex;align-items:center;gap:12px;font-size:20px;font-weight:600;letter-spacing:-.01em}
.brand svg{width:26px;height:26px}
.brand .sub{color:#666;font-weight:500}
.ver{font:500 13px/1 "Geist Mono",ui-monospace,monospace;color:#52a8ff;background:rgba(0,112,243,.12);border:1px solid rgba(0,112,243,.3);border-radius:999px;padding:6px 10px;margin-left:4px}
h1{font-size:64px;font-weight:600;line-height:1.02;letter-spacing:-.045em;background:linear-gradient(180deg,#fff 0%,#a1a1a1 100%);-webkit-background-clip:text;background-clip:text;color:transparent;padding-bottom:4px}
.lede{margin-top:20px;font-size:20px;line-height:1.45;color:#8f8f8f;max-width:470px;letter-spacing:-.005em}
.cmd{margin-top:30px;display:inline-flex;align-items:center;gap:12px;height:52px;padding:0 20px;background:#0a0a0a;border:1px solid rgba(255,255,255,.12);border-radius:12px;font:400 18px/1 "Geist Mono",ui-monospace,monospace;color:#ededed;align-self:flex-start}
.cmd b{color:#555;font-weight:400}
.meta{display:flex;gap:10px;align-items:center;font:400 13px/1 "Geist Mono",ui-monospace,monospace;color:#555}
.meta i{width:7px;height:7px;border-radius:50%;background:#10b981;display:inline-block}
.dia{width:540px;height:auto;display:block}
.frame{fill:#0a0a0a;stroke:rgba(255,255,255,.14)}
.box{fill:#111;stroke:rgba(255,255,255,.15)}
.spec{stroke:rgba(255,255,255,.22);stroke-linecap:round}
.ic{fill:none;stroke:#ededed;stroke-width:1.1;stroke-linecap:round;stroke-linejoin:round}.ic .f{fill:#ededed;stroke:none}
.t{fill:#ededed;font:500 12.5px Geist,sans-serif;letter-spacing:-.01em}
.s{fill:#8f8f8f;font:400 9px "Geist Mono",monospace}
.tag{fill:#5c5c5c;font:500 8px "Geist Mono",monospace;letter-spacing:.06em}
.led.green{fill:#10b981}.led.blue{fill:#52a8ff}.led.violet{fill:#a87ee8}
.ed path{fill:none;stroke:#4a4a4a;stroke-width:1.1}.ed.dash path{stroke-dasharray:3 3}
.po{fill:#0a0a0a;stroke:#8f8f8f}.pi{fill:#8f8f8f}
.pill rect{fill:#0a0a0a;stroke:rgba(255,255,255,.16)}
.pill text{fill:#a1a1a1;font:500 8px "Geist Mono",monospace}
.cap{fill:#555;font:500 8px "Geist Mono",monospace;letter-spacing:.14em}
</style></head><body>
<div class="rail rv" style="left:40px"></div><div class="rail rv" style="right:40px"></div>
<div class="rail rh" style="top:40px"></div><div class="rail rh" style="bottom:40px"></div>
<div class="card">
  <div class="left">
    <div class="brand">
      <svg viewBox="0 0 18 18" fill="none"><path d="M9 1 16 5v8l-7 4-7-4V5Z" stroke="#ededed" stroke-width="1.4" stroke-linejoin="round"/><path d="M9 4.43 13 6.71v4.58L9 13.57 5 11.29V6.71Z" fill="#ededed"/></svg>
      <span>Scout <span class="sub">SVB</span></span><span class="ver">v0.2.1</span>
    </div>
    <div>
      <h1>Fleet control for Vercel Boards.</h1>
      <p class="lede">Vercel-authenticated fleet console, short-code guests, and signed wakes.</p>
      <div class="cmd"><b>$</b>npx @openscout/svb deploy</div>
    </div>
    <div class="meta"><i></i>@openscout/svb · Apache-2.0 · Powered by @vercel/board</div>
  </div>
  <div class="right">${diagram()}</div>
</div>
</body></html>`;

/* ---------- render ---------- */
function loadPuppeteer() {
  const base = process.env.PUPPETEER_DIR ? path.dirname(path.dirname(process.env.PUPPETEER_DIR)) : process.cwd();
  const req = createRequire(path.join(base, "noop.js"));
  return import(pathToFileURL(req.resolve("puppeteer-core")).href);
}
const { default: puppeteer } = await loadPuppeteer();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "svb-og-"));
const page2x = path.join(tmp, "og@2x.png");
fs.writeFileSync(path.join(tmp, "og.html"), html);

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: "new",
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(path.join(tmp, "og.html")).href, { waitUntil: "networkidle0" });
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      geist: document.fonts.check('600 64px "Geist"'),
      mono: document.fonts.check('400 18px "Geist Mono"'),
    };
  });
  if (!fonts.geist || !fonts.mono) throw new Error("Geist fonts did not load: " + JSON.stringify(fonts));

  const issues = await page.evaluate(() => {
    const svg = document.querySelector(".dia");
    const bb = (e) => e.getBBox();
    const hit = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    const inside = (a, b) => a.x >= b.x - .5 && a.y >= b.y - .5 && a.x + a.width <= b.x + b.width + .5 && a.y + a.height <= b.y + b.height + .5;
    const out = [];
    const nodes = [...svg.querySelectorAll(".nd")].map((n) => ({ id: n.dataset.node, box: bb(n.querySelector(".box")), parts: [...n.querySelectorAll("text,.led")].map(bb) }));
    for (const n of nodes) {
      n.parts.forEach((p, i) => {
        if (!inside(p, n.box)) out.push("outside " + n.id);
        n.parts.slice(i + 1).forEach((q) => { if (hit(p, q)) out.push("overlap in " + n.id); });
      });
    }
    const pills = [...svg.querySelectorAll(".pill")].map((p) => ({ box: bb(p.querySelector("rect")), t: bb(p.querySelector("text")), label: p.textContent }));
    for (const p of pills) {
      if (!inside(p.t, p.box)) out.push("pill text overflow " + p.label);
      nodes.forEach((n) => { if (hit(p.box, n.box)) out.push(p.label + " hits " + n.id); });
      pills.forEach((q) => { if (q !== p && hit(p.box, q.box)) out.push(p.label + " hits " + q.label); });
    }
    const cap = bb(svg.querySelector(".cap"));
    nodes.forEach((n) => { if (hit(cap, n.box)) out.push("caption hits " + n.id); });
    const card = document.body.getBoundingClientRect();
    document.querySelectorAll(".left > *, h1, .lede, .cmd, .dia").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.right > card.right - 40 || r.bottom > card.bottom - 40 || r.left < 40 || r.top < 40) out.push("clipped " + el.className);
    });
    if (document.querySelector("h1").getBoundingClientRect().height > 140) out.push("headline wraps past 2 lines");
    return out;
  });
  if (errors.length) throw new Error("page errors: " + errors.join("; "));
  if (issues.length) throw new Error("layout issues: " + issues.join("; "));

  await page.screenshot({ path: page2x, clip: { x: 0, y: 0, width: W, height: H } });
} finally {
  await browser.close();
}

fs.copyFileSync(page2x, OUT);
execFileSync("sips", ["-z", String(H), String(W), OUT], { stdio: "ignore" });
const dims = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", OUT]).toString();
console.log(OUT, dims.match(/\d+/g).slice(-2).join("x"));
