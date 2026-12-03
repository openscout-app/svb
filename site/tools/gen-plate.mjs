// Generates the SVB topology "postage stamp" plates (wide + tall) as inline SVG.
const CW = 4.5; // Geist Mono 7.5px advance
const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;');

const ICONS = {
  browser: '<rect x="0.6" y="1.6" width="12.8" height="10.8" rx="1.8"/><path d="M0.6 4.6h12.8"/><circle cx="2.6" cy="3.1" r=".45" class="ic-fill"/><circle cx="4.1" cy="3.1" r=".45" class="ic-fill"/>',
  svb: '<path d="M7 .8 12.6 4v6L7 13.2 1.4 10V4Z"/><path d="M7 4.3 9.6 5.8v2.4L7 9.7 4.4 8.2V5.8Z" class="ic-fill"/>',
  board: '<rect x=".6" y="1" width="12.8" height="3" rx=".8"/><rect x=".6" y="5.5" width="12.8" height="3" rx=".8"/><rect x=".6" y="10" width="8.6" height="3" rx=".8"/>',
  mac: '<rect x="1.6" y="1.6" width="10.8" height="7.6" rx="1"/><path d="M.4 12h13.2"/><path d="M4 4.4 5.6 5.6 4 6.8M6.8 6.8h2.4"/>',
  key: '<circle cx="4.4" cy="7" r="3"/><path d="M7.4 7h6M11.2 7v2.6M13.2 7v1.8"/>',
  hub: '<circle cx="7" cy="7" r="1.8"/><circle cx="7" cy="1.6" r="1.1"/><circle cx="1.9" cy="10.4" r="1.1"/><circle cx="12.1" cy="10.4" r="1.1"/><path d="M7 2.7v2.5M2.8 9.8l2.6-1.8M11.2 9.8 8.6 8"/>',
  bot: '<rect x="1.4" y="4" width="11.2" height="8.6" rx="2.6"/><path d="M7 4V1.8"/><circle cx="7" cy="1.4" r=".7" class="ic-fill"/><circle cx="4.8" cy="8.2" r=".9" class="ic-fill"/><circle cx="9.2" cy="8.2" r=".9" class="ic-fill"/>',
};

const NODES = {
  browser: { title: 'Your Browser', sub: 'Vercel Auth', icon: 'browser', desc: 'Your Browser, Vercel Auth' },
  svb: { title: 'SVB', sub: 'console · /wake', icon: 'svb', tag: 'L2', desc: 'SVB console and /api/board/wake receiver, layer 2' },
  board: { title: 'Vercel Board', sub: 'scout/control', icon: 'board', tag: 'L1', led: 'blue', desc: 'Vercel Board, scout/control with revision CAS, layer 1' },
  guests: { title: 'Guests & Keys', sub: 'scout-iap@1', icon: 'key', led: 'violet', desc: 'Guests and Keys, short code K7M9-P4X2 stored in scout-iap@1' },
  mac: { title: 'Mac / Linux', sub: 'Scout CLI · sync', icon: 'mac', tag: 'L3', led: 'green', desc: 'Mac or Linux host running Scout CLI, Ed25519 DPoP, online' },
  hub: { title: 'Scout Hub', sub: 'IAM · push wake', icon: 'hub', tag: 'L4', desc: 'Scout Hub, identity federation and push wake, layer 4' },
  grok: { title: 'Grok Bot', sub: 'MCP + Wake', icon: 'bot', desc: 'Grok Bot personal assistant, MCP and wake routine' },
};

function node(id, x, y, w, h, subOverride) {
  const n = NODES[id];
  const sub = subOverride || n.sub;
  let s = `<g class="nd" data-node="${id}" tabindex="0" role="button" aria-label="${esc(n.desc)}">`;
  s += `<rect class="nd-box" x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/>`;
  s += `<path class="nd-spec" d="M${x+7} ${y+.5}H${x+w-7}"/>`;
  s += `<g class="ic" transform="translate(${x+10} ${y+10})">${ICONS[n.icon]}</g>`;
  s += `<text class="nd-t" x="${x+30}" y="${y+20.5}">${esc(n.title)}</text>`;
  s += `<text class="nd-s" x="${x+10}" y="${y+h-11}">${esc(sub)}</text>`;
  if (n.led) s += n.tag ? `<circle class="led led-${n.led}" cx="${x+w-11}" cy="${y+16.5}" r="2.5"/>` : `<circle class="led led-${n.led}" cx="${x+w-11}" cy="${y+h-14}" r="2.5"/>`;
  if (n.tag) s += `<text class="nd-tag" x="${x+w-9}" y="${y+h-11}" text-anchor="end">${n.tag}</text>`;
  s += `</g>`;
  return s;
}

function edge(id, from, to, d, pill, p1, p2, flows, opts = {}) {
  const pw = pill.text.length * CW + 10;
  let s = `<g class="ed${opts.dash ? ' ed-dash' : ''}" data-edge="${id}" data-from="${from}" data-to="${to}" data-flows="${flows}">`;
  s += `<path class="ed-w" d="${d}"/>`;
  s += `<path class="ed-flow" d="${d}"/>`;
  s += `<circle class="port port-out" cx="${p1[0]}" cy="${p1[1]}" r="2.5"/>`;
  s += `<circle class="port port-in" cx="${p2[0]}" cy="${p2[1]}" r="2.5"/>`;
  s += `<g class="pill"><rect x="${(pill.x - pw/2).toFixed(1)}" y="${pill.y - 6.5}" width="${pw.toFixed(1)}" height="13" rx="6.5"/>`;
  s += `<text x="${pill.x}" y="${pill.y + 2.6}" text-anchor="middle">${esc(pill.text)}</text></g>`;
  s += `</g>`;
  return s;
}

function frame(W, H, header, extra) {
  const ix = 14, iy = 14, iw = W - 28, ih = H - 28;
  let s = '';
  // clean architectural plate
  s += `<rect class="field" x="${ix}" y="${iy}" width="${iw}" height="${ih}" rx="4"/>`;
  s += `<rect class="inner" x="${ix+.5}" y="${iy+.5}" width="${iw-1}" height="${ih-1}" rx="4"/>`;
  // header strip
  s += `<path class="rule" d="M${ix} 36H${ix+iw}"/>`;
  s += `<text class="hd" x="${ix+12}" y="28.5">${header[0]}</text>`;
  s += `<text class="hd" x="${ix+iw-12}" y="28.5" text-anchor="end">${header[1]}</text>`;
  s += extra || '';
  return s;
}

function titleBlock(x, y, w, h) {
  const r1 = 18;
  const mid = x + Math.round(w * 0.36);
  let s = `<g class="tb"><rect class="tb-box" x="${x+.5}" y="${y+.5}" width="${w-1}" height="${h-1}"/>`;
  s += `<path class="tb-rule" d="M${x} ${y+r1}H${x+w}M${mid} ${y+r1}V${y+h}"/>`;
  s += `<text class="tb-k" x="${x+8}" y="${y+12.5}">SVB v0.3.0</text>`;
  s += `<text class="tb-m" x="${x+w-8}" y="${y+12.5}" text-anchor="end">SHEET 1/1</text>`;
  s += `<text class="tb-v" x="${x+8}" y="${y+r1+16}">STACK MAP</text>`;
  s += `<text class="tb-v" x="${mid+8}" y="${y+r1+16}">DPoP · HMAC · WAKE</text>`;
  s += `</g>`;
  return s;
}

// ---------- WIDE (560 x 470) ----------
function wide() {
  const W = 560, H = 470, w = 120, h = 54;
  const c = [24, 220, 416], R = [60, 190, 320];
  let s = `<svg class="plate-svg plate-wide" viewBox="0 0 ${W} ${H}" role="group" aria-label="Figure 01, SVB topology. Your Browser signs in to SVB over HTTPS with Vercel SSO. SVB writes Vercel Board with revision CAS. Vercel Board posts wakes to SVB, which signs them with X-Hub-Signature-256 for Scout Hub, which wakes Grok Bot. Grok Bot replies to the board over MCP. The browser mints a short code in Guests and Keys, a Mac or Linux host redeems it, and syncs to the board with Ed25519 DPoP.">`;
  s += frame(W, H, ['FIG 01 · SVB TOPOLOGY', 'ZERO DB · DPoP']);
  // edges first (under nodes)
  s += edge('e9', 'browser', 'guests', `M84 114V190`, { x: 84, y: 152, text: 'mint code' }, [84,114], [84,190], 'guest');
  s += edge('e1', 'browser', 'svb', `M144 87H220`, { x: 182, y: 87, text: 'HTTPS · SSO' }, [144,87], [220,87], 'auth');
  s += edge('e2', 'svb', 'board', `M246 114V190`, { x: 246, y: 152, text: 'rev CAS' }, [246,114], [246,190], 'auth');
  s += edge('e3', 'board', 'svb', `M314 190V114`, { x: 314, y: 152, text: 'POST /wake' }, [314,190], [314,114], 'wake');
  s += edge('e4', 'svb', 'hub', `M340 87H416`, { x: 378, y: 87, text: 'X-Hub-Sig-256' }, [340,87], [416,87], 'wake');
  s += edge('e5', 'hub', 'grok', `M476 114V190`, { x: 476, y: 152, text: 'webhook' }, [476,114], [476,190], 'wake');
  s += edge('e6', 'grok', 'board', `M416 217H340`, { x: 378, y: 217, text: 'MCP' }, [416,217], [340,217], 'wake', { dash: true });
  s += edge('e7', 'guests', 'mac', `M84 244A136 103 0 0 0 220 347`, { x: 124, y: 317, text: 'K7M9-P4X2' }, [84,244], [220,347], 'guest');
  s += edge('e8', 'mac', 'board', `M280 320V244`, { x: 280, y: 282, text: 'Ed25519 DPoP' }, [280,320], [280,244], 'guest');
  s += node('browser', c[0], R[0], w, h);
  s += node('svb', c[1], R[0], w, h);
  s += node('hub', c[2], R[0], w, h);
  s += node('guests', c[0], R[1], w, h);
  s += node('board', c[1], R[1], w, h);
  s += node('grok', c[2], R[1], w, h);
  s += node('mac', c[1], R[2], w, h);
  // legend
  s += `<g class="lg" transform="translate(424 330)">`;
  s += `<text class="lg-h" x="0" y="0">SIGNALS</text>`;
  s += `<circle class="led led-green" cx="3" cy="13" r="2.5"/><text class="lg-t" x="12" y="15.6">online host</text>`;
  s += `<circle class="led led-blue" cx="3" cy="27" r="2.5"/><text class="lg-t" x="12" y="29.6">board rev</text>`;
  s += `<circle class="led led-violet" cx="3" cy="41" r="2.5"/><text class="lg-t" x="12" y="43.6">short code</text>`;
  s += `</g>`;
  s += titleBlock(318, 412, 228, 44);
  s += `</svg>`;
  return s;
}

// ---------- TALL (340 x 600) ----------
function tall() {
  const W = 340, H = 600, w = 124, h = 50;
  const A = 24, B = 192;
  let s = `<svg class="plate-svg plate-tall" viewBox="0 0 ${W} ${H}" role="group" aria-label="Figure 01, SVB topology, compact. Browser to SVB over HTTPS and SSO, SVB and Vercel Board linked by revision CAS and POST /wake, SVB to Scout Hub to Grok Bot, Grok Bot to the board over MCP, Guests and Keys short code to a Mac or Linux host, which syncs to the board with Ed25519 DPoP.">`;
  s += frame(W, H, ['FIG 01 · TOPOLOGY', 'ZERO DB']);
  s += edge('e1', 'browser', 'svb', `M86 106V176`, { x: 86, y: 141, text: 'HTTPS · SSO' }, [86,106], [86,176], 'auth');
  s += edge('e4', 'svb', 'hub', `M148 190H158a12 12 0 0 0 12-12V93a12 12 0 0 1 12-12H192`, { x: 170, y: 141, text: 'X-Hub-Sig-256' }, [148,190], [192,81], 'wake');
  s += edge('e5', 'hub', 'grok', `M254 106V176`, { x: 254, y: 141, text: 'webhook' }, [254,106], [254,176], 'wake');
  s += edge('e2', 'svb', 'board', `M62 226V296`, { x: 62, y: 248, text: 'rev CAS' }, [62,226], [62,296], 'auth');
  s += edge('e3', 'board', 'svb', `M110 296V226`, { x: 110, y: 276, text: 'POST /wake' }, [110,296], [110,226], 'wake');
  s += edge('e6', 'grok', 'board', `M254 226V296`, { x: 254, y: 261, text: 'MCP' }, [254,226], [254,296], 'wake', { dash: true });
  s += edge('e8', 'mac', 'board', `M254 416V346`, { x: 254, y: 381, text: 'Ed25519 DPoP' }, [254,416], [254,346], 'guest');
  s += edge('e7', 'guests', 'mac', `M86 466A84 44 0 0 0 254 466`, { x: 170, y: 510, text: 'K7M9-P4X2' }, [86,466], [254,466], 'guest');
  s += node('browser', A, 56, w, h);
  s += node('hub', B, 56, w, h);
  s += node('svb', A, 176, w, h);
  s += node('grok', B, 176, w, h);
  s += node('board', A, 296, 292, h, 'scout/control · rev CAS');
  s += node('guests', A, 416, w, h);
  s += node('mac', B, 416, w, h);
  s += titleBlock(14, 542, 312, 44);
  s += `</svg>`;
  return s;
}

import fs from 'node:fs';
const file = process.argv[2];
let html = fs.readFileSync(file, 'utf8');
const block = `<!-- PLATE:START -->\n${wide()}\n${tall()}\n<!-- PLATE:END -->`;
html = html.replace(/<!-- PLATE:START -->[\s\S]*?<!-- PLATE:END -->/, block);
fs.writeFileSync(file, html);
console.log('plate injected', block.length);
