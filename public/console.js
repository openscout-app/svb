const DELIVERIES = [
  ["mention", "Mention"],
  ["direct-reply", "Direct reply"],
  ["broadcast", "Broadcast"],
  ["muted", "Muted"],
];
const ROLES = ["", "builder", "reviewer", "lead", "observer"];

const NAV_GROUPS = [
  {
    label: "",
    items: [
      { id: "overview", label: "Overview", key: "o" },
      { id: "hosts", label: "Hosts", key: "h" },
      { id: "boards", label: "Boards", key: "b" },
    ],
  },
  {
    label: "Workspace",
    items: [
      { id: "access", label: "Guests & Keys", key: "a" },
      { id: "commands", label: "Commands", key: "c" },
    ],
  },
];

const PAGE_META = {
  overview: { title: "Overview", sub: "connected hosts, active boards and machine specs" },
  hosts: { title: "Hosts", sub: "connected computers, hardware specs and coding harnesses" },
  boards: { title: "Boards", sub: "live channel feed, channel policy, team defaults and scout/control" },
  access: { title: "Guests & Keys", sub: "mint temporary short codes, distribute personal-agent recipes, and revoke access" },
  commands: { title: "Commands", sub: "Scout CLI and host-sync commands for this workspace" },
};

const ICONS = {
  overview: `<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="9" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="2.5" y="9" width="4.5" height="4.5" rx="1"/><rect x="9" y="9" width="4.5" height="4.5" rx="1"/>`,
  hosts: `<rect x="2.5" y="3" width="11" height="4" rx="1"/><rect x="2.5" y="9" width="11" height="4" rx="1"/><path d="M5 5h.01M5 11h.01"/>`,
  boards: `<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M6.2 2.5v11M9.8 2.5v11M2.5 6.5h11"/>`,
  access: `<circle cx="5.8" cy="8" r="3.1"/><path d="M8.9 8h4.8M11.6 8v2.2M13.7 8v1.5"/>`,
  commands: `<path d="m4.5 5.5 2.8 2.5-2.8 2.5M8.5 10.5h3"/><rect x="2" y="2.5" width="12" height="11" rx="1.5"/>`,
  search: `<circle cx="7" cy="7" r="4"/><path d="m10 10 3.5 3.5"/>`,
  sidebar: `<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M6.2 2.5v11"/>`,
  inspector: `<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M9.8 2.5v11"/>`,
  theme: `<circle cx="8" cy="8" r="3.5"/><path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1"/>`,
  close: `<path d="m4 4 8 8M12 4l-8 8"/>`,
};

const CHECK_SVG = `<svg class="sf-check" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.6l4.5-5"/></svg>`;

function iconSvg(name) {
  return `<svg class="sf-ico" viewBox="0 0 16 16" aria-hidden="true">${ICONS[name] || ""}</svg>`;
}

function scoutMarkSvg() {
  return `<svg class="sf-mark" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M9 1 16 5v8l-7 4-7-4V5Z" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/><path d="M9 4.43 13 6.71v4.58L9 13.57 5 11.29V6.71Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/></svg>`;
}

function readHashPage() {
  const raw = location.hash.slice(1);
  return raw in PAGE_META ? raw : "overview";
}

function applyTheme(pref) {
  if (pref === "dark" || pref === "light") document.documentElement.dataset.theme = pref;
  else delete document.documentElement.dataset.theme;
}

const initialTheme = (() => { try { return localStorage.getItem("scout-vc:theme") || "auto"; } catch { return "auto"; } })();
applyTheme(initialTheme);

const NAV_DEFAULT = 224;
const NAV_MIN = 176;
const NAV_MAX = 360;
const NAV_COLLAPSE = 124;
const INSP_DEFAULT = 340;
const INSP_MIN = 260;
const INSP_MAX = 600;
const INSP_COLLAPSE = 180;

function readWidth(key, fallback, min, max) {
  try {
    const n = Number(localStorage.getItem(key));
    if (Number.isFinite(n) && n >= min && n <= max) return Math.round(n);
  } catch {}
  return fallback;
}

const state = {
  loading: true,
  authRequired: false,
  authError: null,
  error: null,
  mode: "local",
  team: "",
  boards: [],
  selectedBoardId: null,
  page: readHashPage(),
  tab: "feed",
  sheetMessage: null, // { boardId, messageId }
  navFolded: (() => { try { return localStorage.getItem("scout-vc:folded") === "1"; } catch { return false; } })(),
  navWidth: readWidth("scout-vc:nav-w", NAV_DEFAULT, NAV_MIN, NAV_MAX),
  inspWidth: readWidth("scout-vc:insp-w", INSP_DEFAULT, INSP_MIN, INSP_MAX),
  theme: initialTheme,
  paletteOpen: false,
  paletteQuery: "",
  busyKey: null,
  toast: null,
  toastTimer: null,
  inviteAgent: "grokbot",
  inviteBoard: "",
  inviteCan: "general=read,post,react,label",
  inviteTtl: 600,
  inviteBusy: false,
  latestInvite: null,
  guestIdentities: [],
  joinRequests: [],
  recentDecisions: [], // { id, userCode, agent, host, boards, can, kind, action, claimed, at }
  claimWatchTimer: null,
  feedChannelByBoard: {},
  feedCache: {},
  feedLoading: {},
  feedErrors: {},
  feedDraft: "",
  feedReplyTo: null, // { key, id, author, text }
  feedSending: false,
  feedScrollBottom: false,
};

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function ago(iso) {
  if (!iso) return "never";
  const diff = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function go(page) {
  if (!(page in PAGE_META)) return;
  state.page = page;
  const nextHash = page === "overview" ? location.pathname : `#${page}`;
  if (location.hash !== `#${page}`) history.replaceState(null, "", nextHash);
  document.title = page === "overview" ? "Overview · Scout" : `${PAGE_META[page].title} · Scout`;
  render();
}

function showToast(msg) {
  state.toast = msg;
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => { state.toast = null; render(); }, 3400);
  render();
}

async function apiGet(path) {
  const res = await fetch(path, { credentials: "same-origin" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function apiPost(path, body) {
  const res = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || data.error || `HTTP ${res.status}`);
  return data;
}

async function apiDelete(path, body) {
  const res = await fetch(path, {
    method: "DELETE",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.authRequired) {
    state.authRequired = true;
    render();
    throw new Error("Sign in required.");
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

async function loadGuestIdentities() {
  try {
    const data = await apiGet("/api/iap/invites");
    state.guestIdentities = Array.isArray(data.identities) ? data.identities : [];
    state.joinRequests = Array.isArray(data.requests) ? data.requests : [];
  } catch {
    // Non-fatal if IAP is unavailable.
  }
}

async function loadBoards() {
  const feedBoard = activeBoard();
  if (feedBoard && state.page === "boards" && state.tab === "feed") {
    void loadFeed(feedBoard.id, feedChannelFor(feedBoard), { silent: true });
  }
  try {
    const data = await apiGet("/api/boards");
    state.authRequired = false;
    state.authError = null;
    state.mode = data.mode;
    state.team = data.team;
    state.boards = data.boards || [];
    state.error = null;
    if (!state.selectedBoardId || !state.boards.some((b) => b.id === state.selectedBoardId)) {
      state.selectedBoardId = state.boards[0]?.id ?? null;
    }
    await loadGuestIdentities();
  } catch (err) {
    if (err?.status === 401) { state.authRequired = true; state.error = null; }
    else { state.error = err.message || "Could not load boards."; }
  } finally {
    state.loading = false;
    render();
  }
}

function replaceBoard(board) {
  state.boards = state.boards.map((b) => (b.id === board.id ? board : b));
}

// ── v0.3.0: live board feed + device-flow approvals ─────────────────────────
const EMOJI = {
  eyes: "👀", thumbs_up: "👍", "+1": "👍", thumbsup: "👍", rocket: "🚀", heart: "❤️", tada: "🎉",
  white_check_mark: "✅", check: "✅", fire: "🔥", raised_hands: "🙌", wave: "👋", thinking: "🤔", "100": "💯",
};
const QUICK_REACTS = ["eyes", "thumbs_up", "rocket"];

function emojiGlyph(name) {
  const key = String(name || "").replace(/^:|:$/g, "");
  return EMOJI[key] || EMOJI[key.toLowerCase()] || (/^[a-z0-9_+-]+$/i.test(key) ? `:${key}:` : key);
}

function clockTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function timeLeft(iso) {
  const ms = Date.parse(iso || "") - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "expired";
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m left`;
  return `${m}m ${String(s % 60).padStart(2, "0")}s left`;
}

function pendingRequests() {
  return (state.joinRequests || []).filter((r) => r.status === "pending" && Date.parse(r.expiresAt || "") > Date.now());
}

function feedChannels(board) {
  return (board?.channels || []).filter((c) => c.channel !== "scout/control");
}

function feedChannelFor(board) {
  const list = feedChannels(board);
  const picked = state.feedChannelByBoard[board?.id];
  if (picked && list.some((c) => c.channel === picked)) return picked;
  return list.find((c) => c.channel === "general")?.channel || list[0]?.channel || "general";
}

function feedKey(boardId, channel) {
  return `${boardId}::${channel}`;
}

function feedSignature(messages) {
  return (messages || []).map((m) => `${m.id}:${m.revision}:${(m.reactions || []).map((r) => `${r.emoji}${r.count}`).join(",")}`).join("|");
}

async function loadFeed(boardId, channel, { silent = false, toBottom = false } = {}) {
  const key = feedKey(boardId, channel);
  if (state.feedLoading[key]) return;
  state.feedLoading[key] = true;
  if (!silent) state.feedErrors[key] = null;
  try {
    const data = await apiGet(`/api/messages?board=${encodeURIComponent(boardId)}&channel=${encodeURIComponent(channel)}&limit=60`);
    const next = Array.isArray(data.messages) ? data.messages : [];
    const prev = state.feedCache[key];
    const changed = !prev || feedSignature(prev) !== feedSignature(next);
    state.feedCache[key] = next;
    state.feedErrors[key] = null;
    state.feedLoading[key] = false;
    if (changed || !silent) {
      if (!prev || toBottom) state.feedScrollBottom = true;
      if (state.page === "boards" && state.tab === "feed") render();
    }
  } catch (err) {
    if (err?.status === 401) { state.authRequired = true; render(); return; }
    state.feedErrors[key] = err?.message || "Could not load messages.";
    state.feedLoading[key] = false;
    if (!silent) render();
  } finally {
    state.feedLoading[key] = false;
  }
}

function ensureFeedLoaded(board) {
  if (!board || state.page !== "boards" || state.tab !== "feed") return;
  const ch = feedChannelFor(board);
  const key = feedKey(board.id, ch);
  if (!state.feedCache[key] && !state.feedLoading[key] && !state.feedErrors[key]) {
    queueMicrotask(() => void loadFeed(board.id, ch));
  }
}

async function sendFeed(board, body, { toBottom = false } = {}) {
  const ch = feedChannelFor(board);
  const key = feedKey(board.id, ch);
  const data = await apiPost("/api/messages", { boardId: board.id, channel: ch, ...body });
  if (Array.isArray(data.messages)) state.feedCache[key] = data.messages;
  if (toBottom) state.feedScrollBottom = true;
  return data;
}

function authorBadge(author) {
  const handle = String(author?.handle || author?.name || "");
  if (!handle || handle === "client" || handle === "operator") return "owner";
  if (allComputers().some((c) => c.host === handle)) return "host";
  if ((state.guestIdentities || []).some((g) => (g.allowedAgents || []).includes(handle) || g.host === handle)) return "guest";
  return "agent";
}

function renderFeedMessage(m, { reply = false } = {}) {
  const name = m.author?.name || m.author?.handle || "unknown";
  const handle = m.author?.handle && m.author.handle !== name ? m.author.handle : "";
  const badge = authorBadge(m.author);
  const initial = (name.replace(/^[^a-z0-9]+/i, "")[0] || "?").toUpperCase();
  const absTime = m.createdAt ? new Date(m.createdAt).toISOString().replace("T", " ").slice(0, 19) + " UTC" : "";
  const isReplying = state.feedReplyTo?.id === m.id;
  return `
    <article class="sf-msg${reply ? " sf-msg--reply" : ""}" data-msg-id="${esc(m.id)}" data-replying="${isReplying}">
      <span class="sf-msg-av" aria-hidden="true">${esc(initial)}</span>
      <div class="sf-msg-main">
        <header class="sf-msg-head">
          <b class="sf-msg-author">${esc(name)}</b>
          ${handle ? `<span class="sf-msg-handle">@${esc(handle)}</span>` : ""}
          <span class="sf-msg-badge" data-kind="${badge}">${badge}</span>
          <time class="sf-msg-time" datetime="${esc(m.createdAt || "")}" title="${esc(absTime)}">${esc(clockTime(m.createdAt))}<span class="sf-msg-ago"> · ${esc(ago(m.createdAt))}</span></time>
        </header>
        <div class="sf-msg-body">${esc(m.text)}</div>
        ${(m.reactions || []).length ? `
          <div class="sf-msg-reacts">
            ${m.reactions.map((r) => `
              <button type="button" class="sf-react" data-react-msg="${esc(m.id)}" data-react-emoji="${esc(r.emoji)}" aria-pressed="${(r.users || []).some((u) => /(^|:)client$/.test(u))}" title="${esc(`${r.emoji} · ${(r.users || []).join(", ")}`)}">
                <span class="sf-react-glyph">${esc(emojiGlyph(r.emoji))}</span><span class="sf-react-n">${r.count}</span>
              </button>
            `).join("")}
          </div>
        ` : ""}
      </div>
      <div class="sf-msg-actions" role="group" aria-label="Message actions">
        ${QUICK_REACTS.map((e) => `<button type="button" class="sf-msg-act" data-react-msg="${esc(m.id)}" data-react-emoji="${e}" title="React ${e}" aria-label="React ${e}">${emojiGlyph(e)}</button>`).join("")}
        <button type="button" class="sf-msg-act sf-msg-act--text" data-reply-msg="${esc(m.id)}">Reply</button>
      </div>
    </article>
  `;
}

function threadMessages(messages) {
  const byId = new Map(messages.map((m) => [m.id, m]));
  const rootOf = (m) => {
    let cur = m;
    const seen = new Set();
    while (cur?.re && byId.has(cur.re) && !seen.has(cur.id)) { seen.add(cur.id); cur = byId.get(cur.re); }
    return cur;
  };
  const roots = [];
  const replies = new Map();
  for (const m of messages) {
    const root = m.re ? rootOf(m) : m;
    if (!root || root.id === m.id) { roots.push(m); continue; }
    if (!replies.has(root.id)) replies.set(root.id, []);
    replies.get(root.id).push(m);
  }
  return roots.map((r) => ({ root: r, replies: replies.get(r.id) || [] }));
}

function renderFeed(board) {
  const channels = feedChannels(board);
  const ch = feedChannelFor(board);
  const key = feedKey(board.id, ch);
  const messages = state.feedCache[key];
  const err = state.feedErrors[key];
  const threads = messages ? threadMessages(messages) : [];
  const reply = state.feedReplyTo && state.feedReplyTo.key === key ? state.feedReplyTo : null;
  const snippet = reply ? (reply.text.length > 64 ? `${reply.text.slice(0, 64).trim()}…` : reply.text) : "";
  const countFor = (c) => {
    const cached = state.feedCache[feedKey(board.id, c.channel)];
    return cached ? cached.length : c.messages;
  };
  return `
    <div class="sf-feed" data-feed-key="${esc(key)}">
      <nav class="sf-feed-chans" aria-label="Channels on ${esc(board.name)}">
        <div class="sf-feed-chans-head sf-eyebrow">Channels</div>
        ${channels.map((c) => `
          <button type="button" class="sf-feed-chan" data-feed-channel="${esc(c.channel)}" aria-current="${c.channel === ch ? "true" : "false"}">
            <span class="sf-feed-chan-name"># ${esc(c.channel)}</span>
            ${countFor(c) != null ? `<span class="sf-feed-chan-n">${countFor(c)}</span>` : ""}
          </button>
        `).join("")}
      </nav>
      <section class="sf-feed-main" aria-label="# ${esc(ch)}">
        <header class="sf-feed-head">
          <span class="sf-feed-title"><b># ${esc(ch)}</b><span class="sf-sep">·</span><span class="sf-dim">${esc(board.name)}</span></span>
          <span class="sf-spacer"></span>
          <span class="sf-mono sf-dim sf-small sf-feed-count">${messages ? `${messages.length} msg` : ""}</span>
          <button type="button" class="btn btn--ghost sf-feed-refresh" data-feed-refresh="1" ${state.feedLoading[key] ? "disabled" : ""}>Refresh</button>
        </header>
        <div class="sf-feed-list" id="sf-feed-list">
          ${err ? `<div class="sf-feed-empty sf-err">${esc(err)}</div>`
            : !messages ? `<div class="sf-feed-empty sf-dim">Loading # ${esc(ch)}…</div>`
            : threads.length === 0 ? `<div class="sf-feed-empty"><b>No messages in # ${esc(ch)} yet.</b><span class="sf-dim">Say hello below. Guests and hosts on ${esc(board.name)} see it on their next wake.</span></div>`
            : threads.map((t) => `
              <div class="sf-thread">
                ${renderFeedMessage(t.root)}
                ${t.replies.length ? `<div class="sf-thread-replies">${t.replies.map((r) => renderFeedMessage(r, { reply: true })).join("")}</div>` : ""}
              </div>
            `).join("")}
        </div>
        <form class="sf-composer" id="feed-form" autocomplete="off">
          ${reply ? `
            <div class="sf-replybar">
              <span class="sf-replybar-text">Replying to <b>${esc(reply.author)}</b> <span class="sf-dim">· "${esc(snippet)}"</span></span>
              <button type="button" class="sf-link" data-reply-cancel="1">Cancel</button>
            </div>
          ` : ""}
          <div class="sf-composer-row">
            <textarea id="feed-input" class="sf-composer-input" rows="1" placeholder="${reply ? `Reply in thread…` : `Message # ${esc(ch)}…`}" aria-label="Message # ${esc(ch)}" ${state.feedSending ? "disabled" : ""}>${esc(state.feedDraft)}</textarea>
            <button type="submit" class="btn btn-primary sf-composer-send" ${state.feedSending ? "disabled" : ""}>${state.feedSending ? "Sending…" : reply ? "Reply" : "Send"}</button>
          </div>
          <div class="sf-composer-hint sf-mono">Enter to send · Shift+Enter for a new line</div>
        </form>
      </section>
    </div>
  `;
}

function renderGuestsRosterSection() {
  const pending = pendingRequests();
  const activeGuests = (state.guestIdentities || [])
    .filter((g) => !g.revoked)
    .slice()
    .sort((a, b) => Date.parse(b.enrolledAt || 0) - Date.parse(a.enrolledAt || 0));
  const activeHosts = new Set(activeGuests.map((g) => g.host));
  const awaitingClaim = (state.joinRequests || [])
    .filter((r) => r.status === "approved" && !activeHosts.has(r.enrolledHost || r.host))
    .slice()
    .sort((a, b) => Date.parse(b.decidedAt || b.createdAt || 0) - Date.parse(a.decidedAt || a.createdAt || 0));
  const recentSet = new Set((state.recentDecisions || []).filter((d) => d.action === "approve").map((d) => d.host));
  const totalCount = pending.length + awaitingClaim.length + activeGuests.length;

  return `
    <section class="sf-sec">
      <div class="sf-controls">
        <h2 class="sf-h2">
          <span class="sf-num">01</span>Guests &amp; machines
          ${pending.length ? `<span class="sf-pend-count">${pending.length} pending</span>` : ""}
        </h2>
        <span class="sf-dim sf-small">${activeGuests.length} active${awaitingClaim.length ? ` · ${awaitingClaim.length} waiting for poll` : ""}</span>
      </div>
      <div class="sf-stack">
        ${pending.map((r) => {
          const busy = state.busyKey === `req:${r.id}`;
          return `
            <div class="sf-req" data-request-id="${esc(r.id)}">
              <div class="sf-req-head">
                <b class="sf-guest-name sf-mono">${esc(r.agent)}</b>
                <span class="sf-pend-tag">pending</span>
                <span class="sf-invite-code sf-req-code">${esc(r.userCode)}</span>
                <span class="sf-mono sf-dim sf-small sf-nowrap" data-expires="${esc(r.expiresAt)}">${esc(timeLeft(r.expiresAt))}</span>
                <span class="sf-spacer"></span>
                <div class="sf-req-actions">
                  <button type="button" class="btn" data-deny-request="${esc(r.id)}" ${busy ? "disabled" : ""}>Deny</button>
                  <button type="button" class="btn btn-primary" data-approve-request="${esc(r.id)}" ${busy ? "disabled" : ""}>${busy ? "Approving…" : "Approve"}</button>
                </div>
              </div>
              <div class="sf-req-body">
                <div class="sf-req-body-in">
                  <dl class="sf-req-grid">
                    <dt>Host</dt><dd class="sf-mono">${esc(r.host)}</dd>
                    <dt>Kind</dt><dd>${esc(r.kind === "dpop" ? "machine · DPoP" : "assistant · MCP")}</dd>
                    <dt>Boards</dt><dd>${esc((r.boards || []).join(", ") || "default board")}</dd>
                    <dt>Scope</dt><dd class="sf-mono sf-wrap">${esc(r.can || (r.channels || []).join(", ") || "general")}</dd>
                    ${r.note ? `<dt>Note</dt><dd class="sf-wrap">${esc(r.note)}</dd>` : ""}
                    ${r.webhookUrl ? `<dt>Webhook</dt><dd class="sf-mono sf-trunc" title="${esc(r.webhookUrl)}">${esc(r.webhookUrl)}</dd>` : ""}
                  </dl>
                </div>
              </div>
            </div>
          `;
        }).join("")}
        ${awaitingClaim.map((r) => {
          const host = r.enrolledHost || r.host;
          const boardLabel = (r.boards || []).join(", ") || "General";
          const metaParts = [
            r.kind === "dpop" ? "machine · DPoP" : "assistant · MCP",
            host && host !== r.agent ? host : null,
            boardLabel,
            r.can || "*",
          ].filter(Boolean);
          return `
            <div class="sf-req sf-guest-row sf-guest-row--approved" data-guest-host="${esc(host)}" data-awaiting-claim="true">
              <div class="sf-guest-layout">
                <div class="sf-guest-info">
                  <div class="sf-guest-top">
                    <b class="sf-guest-name sf-mono">${esc(r.agent)}</b>
                    <span class="sf-ok-tag">${CHECK_SVG}approved</span>
                    <span class="sf-dim sf-small sf-req-status"><span class="sf-pulse-dot" aria-hidden="true"></span>waiting for poll</span>
                    ${r.webhookUrl ? `<span class="sf-tag" title="${esc(`Wake webhook: ${r.webhookUrl}`)}">webhook</span>` : ""}
                  </div>
                  <div class="sf-dim sf-small sf-mono sf-guest-meta">${esc(metaParts.join(" · "))}</div>
                </div>
                <div class="sf-req-actions">
                  <button type="button" class="btn" data-open-feed-board="${esc((r.boards || [])[0] || "")}">Open Board Feed</button>
                </div>
              </div>
            </div>
          `;
        }).join("")}
        ${activeGuests.map((g) => {
          const agentLabel = (g.allowedAgents || []).join(", ") || g.host;
          const boardLabel = (g.allowedBoards || ["*"]).join(", ");
          const justConnected = recentSet.has(g.host);
          const metaParts = [
            g.kind === "assistant" ? "assistant · MCP" : "machine · DPoP",
            g.host && g.host !== agentLabel ? g.host : null,
            boardLabel,
            g.can || "*",
          ].filter(Boolean);
          return `
            <div class="sf-req sf-guest-row${justConnected ? " sf-guest-row--connected" : ""}" data-guest-host="${esc(g.host)}">
              <div class="sf-guest-layout">
                <div class="sf-guest-info">
                  <div class="sf-guest-top">
                    <b class="sf-guest-name sf-mono">${esc(agentLabel)}</b>
                    <span class="sf-ok-tag">${CHECK_SVG}active</span>
                    ${g.webhookUrl ? `<span class="sf-tag" title="${esc(`Wake webhook: ${g.webhookUrl}`)}">webhook</span>` : ""}
                  </div>
                  <div class="sf-dim sf-small sf-mono sf-guest-meta">${esc(metaParts.join(" · "))}</div>
                </div>
                <div class="sf-req-actions">
                  <button type="button" class="btn" data-open-feed-board="${esc((g.allowedBoards || [])[0] || "")}">Open Board Feed</button>
                  <button type="button" class="btn" data-revoke-guest="${esc(g.host)}">Revoke</button>
                </div>
              </div>
            </div>
          `;
        }).join("")}
        ${totalCount === 0 ? `
          <div class="sf-req">
            <p class="sf-dim sf-small">No pending or enrolled guests yet. Mint a short code or share the Device Flow command below to invite a machine or personal assistant.</p>
          </div>
        ` : ""}
      </div>
    </section>
  `;
}

function renderSelfEnroll(origin, num) {
  const cmd = `npx @openscout/svb join --request --issuer ${origin}`;
  return `
    <section class="sf-sec">
      <div class="sf-controls"><h2 class="sf-h2"><span class="sf-num">${num}</span>Self-enrollment (Device Flow)</h2></div>
      <div class="sf-cmdcard">
        <div class="sf-cmdhead">
          <b>Let new machines and bots ask to join</b>
          <span class="sf-dim sf-small">New machines or bots request access themselves, ping you via webhook, and join as soon as you click Approve.</span>
        </div>
        <div class="sf-cmdline"><code>${esc(cmd)}</code><button type="button" class="btn" data-copy="${esc(cmd)}">Copy</button></div>
        <p class="sf-dim sf-small">Assistants over MCP call <code class="sf-inline-code">board_request_access</code> on <code class="sf-inline-code">${esc(`${origin}/api/mcp`)}</code>, then show you their verification code.</p>
      </div>
    </section>
  `;
}

function startClaimWatcher() {
  if (state.claimWatchTimer) clearInterval(state.claimWatchTimer);
  let ticks = 0;
  state.claimWatchTimer = setInterval(async () => {
    ticks += 1;
    const activeHosts = new Set((state.guestIdentities || []).filter((g) => !g.revoked).map((g) => g.host));
    const hasUnclaimed = (state.recentDecisions || []).some((d) => d.action === "approve" && !d.claimed && !activeHosts.has(d.host));
    if (!hasUnclaimed || ticks > 12) {
      clearInterval(state.claimWatchTimer);
      state.claimWatchTimer = null;
      return;
    }
    await loadGuestIdentities({ silent: true });
    render();
  }, 2500);
}

async function decideRequest(id, action) {
  const req = (state.joinRequests || []).find((r) => r.id === id);
  state.busyKey = `req:${id}`;
  // Morph the clicked card in-place so CSS transitions run smoothly without a full-shell flash.
  const cardEl = document.querySelector(`.sf-req[data-request-id="${id.replace(/"/g, '\\"')}"]`);
  if (cardEl) {
    for (const b of cardEl.querySelectorAll("button")) b.disabled = true;
    const primaryBtn = cardEl.querySelector(action === "approve" ? "[data-approve-request]" : "[data-deny-request]");
    if (primaryBtn) primaryBtn.textContent = action === "approve" ? "Approving…" : "Denying…";
  } else {
    render();
  }
  try {
    const data = await apiPost("/api/iap/requests", { action, id });
    if (Array.isArray(data.requests)) state.joinRequests = data.requests;
    if (Array.isArray(data.identities)) state.guestIdentities = data.identities;
    const resolvedReq = data.request || req;
    const entry = resolvedReq
      ? {
          id: resolvedReq.id,
          userCode: resolvedReq.userCode,
          agent: resolvedReq.agent,
          host: resolvedReq.enrolledHost || resolvedReq.host,
          boards: resolvedReq.boards || [],
          can: resolvedReq.can || "",
          kind: resolvedReq.kind,
          action,
          claimed: Boolean(data.identity),
          at: Date.now(),
        }
      : null;
    if (entry) {
      state.recentDecisions = [entry, ...(state.recentDecisions || []).filter((d) => d.id !== entry.id)].slice(0, 4);
      if (action === "approve" && !entry.claimed) {
        startClaimWatcher();
      }
    }

    if (cardEl && entry) {
      const head = cardEl.querySelector(".sf-req-head");
      const boardLabel = (entry.boards || []).join(", ") || "General";
      const isApproved = action === "approve";
      if (head) {
        if (isApproved) {
          const metaParts = [
            entry.kind === "dpop" ? "machine · DPoP" : "assistant · MCP",
            entry.host && entry.host !== entry.agent ? entry.host : null,
            boardLabel,
            entry.can || "*",
          ].filter(Boolean);
          head.className = "sf-guest-layout";
          head.innerHTML = `
            <div class="sf-guest-info">
              <div class="sf-guest-top">
                <b class="sf-guest-name sf-mono">${esc(entry.agent)}</b>
                <span class="sf-ok-tag sf-ok-pop">${CHECK_SVG}${entry.claimed ? "active" : "approved"}</span>
                ${!entry.claimed ? `<span class="sf-dim sf-small sf-req-status"><span class="sf-pulse-dot" aria-hidden="true"></span>waiting for poll</span>` : ""}
              </div>
              <div class="sf-dim sf-small sf-mono sf-guest-meta">${esc(metaParts.join(" · "))}</div>
            </div>
            <div class="sf-req-actions">
              <button type="button" class="btn" disabled>Open Board Feed</button>
              ${entry.claimed ? `<button type="button" class="btn" disabled>Revoke</button>` : ""}
            </div>
          `;
        } else {
          head.innerHTML = `
            <b class="sf-guest-name sf-mono">${esc(entry.agent)}</b>
            <span class="sf-tag">denied</span>
            <span class="sf-dim sf-small">Request denied.</span>
          `;
        }
      }
      cardEl.classList.add("is-collapsing", isApproved ? "is-approved" : "is-denied");
      await new Promise((r) => setTimeout(r, 320));
    }

    state.busyKey = null;
    showToast(action === "approve"
      ? (data.identity ? `Approved and enrolled ${req?.agent || "machine"}.` : `Approved ${req?.agent || "request"}. Watching for check-in…`)
      : `Denied ${req?.agent || "request"}.`);
  } catch (err) {
    state.busyKey = null;
    showToast(err?.message || `Could not ${action} request.`);
    await loadGuestIdentities();
    render();
  }
}

function activeBoard() {
  return state.boards.find((b) => b.id === state.selectedBoardId) ?? state.boards[0] ?? null;
}

function allComputers() {
  const map = new Map();
  for (const board of state.boards) {
    for (const h of board.hosts) {
      const existing = map.get(h.host);
      if (!existing) {
        map.set(h.host, {
          host: h.host,
          nodeId: h.nodeId || h.host,
          state: h.state,
          specs: h.specs || null,
          seenAt: h.seenAt,
          boards: [{ boardId: board.id, boardName: board.name, card: h, manifestRevision: board.manifestRevision }],
        });
      } else {
        if (h.state === "online") existing.state = "online";
        if (!existing.specs && h.specs) existing.specs = h.specs;
        if (h.seenAt && (!existing.seenAt || Date.parse(h.seenAt) > Date.parse(existing.seenAt))) {
          existing.seenAt = h.seenAt;
        }
        existing.boards.push({ boardId: board.id, boardName: board.name, card: h, manifestRevision: board.manifestRevision });
      }
    }
  }
  return [...map.values()].sort((a, b) => a.host.localeCompare(b.host));
}

function formatSpecsLine(specs) {
  if (!specs) return null;
  const parts = [];
  if (specs.platform) parts.push(specs.arch ? `${specs.platform} ${specs.arch}` : specs.platform);
  if (specs.cpus) parts.push(`${specs.cpus} vCPU`);
  if (specs.memoryGb) parts.push(`${specs.memoryGb} GB`);
  if (specs.nodeVersion) parts.push(`Node ${specs.nodeVersion}`);
  if (specs.scoutVersion) parts.push(`Scout ${specs.scoutVersion}`);
  return parts.length ? parts.join(" · ") : null;
}

async function toggleChannel(board, ch, patch) {
  state.busyKey = `${board.id}:${ch.channel}`;
  render();
  try {
    const nextFollow = patch.follow ?? ch.follow;
    const nextDelivery = patch.delivery ?? ch.delivery;
    const nextRole = patch.role === undefined ? ch.role : patch.role;
    const res = await apiPost("/api/channels", {
      boardId: board.id,
      channel: ch.channel,
      follow: nextFollow,
      delivery: nextDelivery,
      ...(nextRole ? { role: nextRole } : {}),
      muted: nextDelivery === "muted",
    });
    replaceBoard(res.board);
    showToast(`${nextFollow ? "Following" : "Unfollowed"} #${ch.channel} (rev ${res.board.manifestRevision}).`);
  } catch (err) {
    showToast(err.message);
  } finally {
    state.busyKey = null;
    render();
  }
}

async function toggleDefault(board, channel) {
  state.busyKey = `def:${board.id}:${channel}`;
  render();
  try {
    const set = new Set(board.teamDefaults.recommended);
    if (set.has(channel)) set.delete(channel);
    else set.add(channel);
    const res = await apiPost("/api/defaults", { boardId: board.id, recommended: [...set].sort() });
    replaceBoard(res.board);
    showToast(`Updated team defaults (rev ${res.board.teamDefaults.revision}).`);
  } catch (err) {
    showToast(err.message);
  } finally {
    state.busyKey = null;
    render();
  }
}

async function setHostPower(boardId, hostName, nextState) {
  state.busyKey = `host:${boardId}:${hostName}`;
  render();
  try {
    const res = await apiPost("/api/hosts", { boardId, host: hostName, state: nextState });
    replaceBoard(res.board);
    showToast(nextState === "online" ? `${hostName} woke and converged to rev ${res.board.manifestRevision}.` : `${hostName} is now ${nextState}.`);
  } catch (err) {
    showToast(err.message);
  } finally {
    state.busyKey = null;
    render();
  }
}

function renderHostCards(computers) {
  if (!computers.length) {
    return `
      <div class="sf-panel">
        <b>No computers checked in yet</b>
        <p class="sf-dim sf-small">Run the Host Sync command on any Mac or Linux VM to check it into <code class="sf-mono">scout/control</code>.</p>
      </div>
    `;
  }
  return `
    <div class="sf-hostgrid">
      ${computers.map((c) => {
        const firstBoard = c.boards[0];
        const allConv = c.boards.every((b) => b.card.converged);
        const specsLine = formatSpecsLine(c.specs);
        const harnesses = c.specs?.harnesses ?? [];
        const followedCount = firstBoard?.card.following?.length ?? 0;
        const isSel = state.sheetMessage?.messageId === firstBoard.card.messageId;
        return `
          <div class="sf-hostcard" data-sel="${isSel}" data-inspect-board="${esc(firstBoard.boardId)}" data-inspect-msg="${esc(firstBoard.card.messageId)}">
            <div class="sf-hostcard-head">
              <span class="sf-hostcard-name">
                <span class="sf-lamp" data-state="${esc(c.state)}"></span>
                <span>${esc(c.host)}</span>
              </span>
              <span class="sf-mono sf-small ${allConv ? "sf-ok" : "sf-warm"}">
                ${allConv ? `Converged · rev ${firstBoard.card.appliedRevision}` : `Catching up · rev ${firstBoard.card.appliedRevision} → ${firstBoard.manifestRevision}`}
              </span>
            </div>
            <div class="sf-specs">${specsLine ? esc(specsLine) : "Waiting for host specs check-in (scout-host@2)"}</div>
            ${harnesses.length ? `<div class="sf-tags">${harnesses.map((h) => `<span class="sf-tag">${esc(h)}</span>`).join("")}</div>` : ""}
            <div class="sf-hostcard-foot">
              <span>${esc(c.boards.map((b) => b.boardName).join(", "))} · ${followedCount} ch · ${esc(ago(c.seenAt))}</span>
              ${state.mode === "local" ? `
                <button type="button" class="btn" data-power="${esc(c.host)}" data-power-board="${esc(firstBoard.boardId)}" data-next-state="${c.state === "online" ? "asleep" : "online"}">
                  ${c.state === "online" ? "Sleep" : "Wake"}
                </button>
              ` : `<span class="sf-mono">${esc(c.state)}</span>`}
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function renderSetupCard() {
  const step1 = "npx @openscout/svb login";
  const step2 = "npx @openscout/svb deploy --team <your-vercel-team>";
  const step3 = "vercel env add VERCEL_TOKEN production && vercel env add VERCEL_TEAM production && vercel deploy --prod";
  return `
    <div class="sf-container">
      <section class="sf-sec">
        <div class="sf-controls"><h2 class="sf-h2"><span class="sf-num">01</span>Connect your Vercel account</h2></div>
        <div class="sf-panel">
          <p>This SVB deployment is live and ready. Finish connecting your Vercel Boards from your terminal using Vercel CLI so your credentials stay encrypted in Vercel project env vars.</p>
          <div class="sf-copyline">
            <span class="sf-eyebrow">Step 1 · Login</span>
            <code>${esc(step1)}</code>
            <button type="button" class="btn" data-copy="${esc(step1)}">Copy</button>
          </div>
          <div class="sf-copyline">
            <span class="sf-eyebrow">Step 2 · Link &amp; Deploy</span>
            <code>${esc(step2)}</code>
            <button type="button" class="btn" data-copy="${esc(step2)}">Copy</button>
          </div>
          <div class="sf-copyline">
            <span class="sf-eyebrow">Or raw Vercel CLI</span>
            <code>${esc(step3)}</code>
            <button type="button" class="btn" data-copy="${esc(step3)}">Copy</button>
          </div>
        </div>
      </section>
    </div>
  `;
}

function renderOverviewPage(board, computers) {
  if (state.mode === "setup") return renderSetupCard();
  const onlineCount = computers.filter((c) => c.state === "online").length;
  const totalLinks = state.boards.reduce((n, b) => n + b.hosts.length, 0);
  const convergedLinks = state.boards.reduce((n, b) => n + b.hosts.filter((h) => h.converged).length, 0);
  const followedTotal = state.boards.reduce((n, b) => n + b.channels.filter((c) => c.follow).length, 0);
  const allChannelsTotal = state.boards.reduce((n, b) => n + b.channels.length, 0);
  const harnesses = [...new Set(computers.flatMap((c) => c.specs?.harnesses ?? []))].sort();

  return `
    <div class="sf-container">
      <section class="sf-kpis" aria-label="Fleet summary">
        <div class="sf-kpi">
          <span class="sf-kpi-label"><span class="sf-num">01</span>Connected hosts</span>
          <span class="sf-kpi-val">${computers.length}</span>
          <span class="sf-kpi-sub">${onlineCount} online · ${convergedLinks}/${totalLinks} converged</span>
        </div>
        <div class="sf-kpi">
          <span class="sf-kpi-label"><span class="sf-num">02</span>Boards</span>
          <span class="sf-kpi-val">${state.boards.length}</span>
          <span class="sf-kpi-sub">${esc(state.boards.map((b) => b.name).slice(0, 3).join(", ") || "None")}</span>
        </div>
        <div class="sf-kpi">
          <span class="sf-kpi-label"><span class="sf-num">03</span>Channels followed</span>
          <span class="sf-kpi-val">${followedTotal}</span>
          <span class="sf-kpi-sub">of ${allChannelsTotal} channels</span>
        </div>
        <div class="sf-kpi">
          <span class="sf-kpi-label"><span class="sf-num">04</span>Coding harnesses</span>
          <span class="sf-kpi-val">${harnesses.length}</span>
          <span class="sf-kpi-sub">${harnesses.length ? esc(harnesses.join(" · ")) : "Synced via scout-host@2"}</span>
        </div>
      </section>

      <section class="sf-sec">
        <div class="sf-controls">
          <h2 class="sf-h2"><span class="sf-num">05</span>Connected computers</h2>
          <span class="sf-dim sf-small">click a host to inspect specs and validated scout/control JSON</span>
          <span class="sf-spacer"></span>
          <button type="button" class="sf-link" data-nav="hosts">All hosts</button>
        </div>
        ${renderHostCards(computers)}
      </section>

      ${board ? `
        <section class="sf-sec">
          <div class="sf-controls">
            <h2 class="sf-h2"><span class="sf-num">06</span>Channels on ${esc(board.name)}</h2>
            <span class="sf-mono sf-dim sf-small">manifest <span class="sf-rev">rev ${board.manifestRevision}</span></span>
            <span class="sf-spacer"></span>
            <button type="button" class="sf-link" data-nav="boards">Delivery &amp; roles</button>
          </div>
          <div class="sf-panel">
            <div class="sf-qchs">
              ${board.channels.map((ch) => {
                const busy = state.busyKey === `${board.id}:${ch.channel}`;
                return `
                  <button type="button" class="sf-qch" aria-pressed="${ch.follow}" data-follow="${esc(ch.channel)}" ${busy ? "disabled" : ""}>
                    ${ch.follow ? CHECK_SVG : ""}<span class="sf-qch-name"># ${esc(ch.channel)}</span>
                    <span class="sf-qch-state">${busy ? "…" : ch.follow ? "Following" : "Follow"}</span>
                  </button>
                `;
              }).join("")}
            </div>
          </div>
        </section>

        <section class="sf-sec">
          <div class="sf-controls">
            <h2 class="sf-h2"><span class="sf-num">07</span>Connect another machine</h2>
            <span class="sf-spacer"></span>
            <button type="button" class="sf-link" data-nav="commands">All commands</button>
          </div>
          <div class="sf-copyline">
            <span class="sf-eyebrow">Scout CLI</span>
            <code>${esc(board.connectCommand)}</code>
            <button type="button" class="btn" data-copy="${esc(board.connectCommand)}">Copy</button>
          </div>
          <div class="sf-copyline">
            <span class="sf-eyebrow">Host Sync</span>
            <code>${esc(board.syncCommand)}</code>
            <button type="button" class="btn" data-copy="${esc(board.syncCommand)}">Copy</button>
          </div>
        </section>
      ` : ""}
    </div>
  `;
}

function renderHostsPage(board, computers) {
  return `
    <div class="sf-container">
      <div class="sf-controls">
        <p><strong>${computers.length} ${computers.length === 1 ? "host" : "hosts"}</strong> <span class="sf-dim">· ${computers.filter((c) => c.state === "online").length} online</span></p>
        <span class="sf-spacer"></span>
        <button type="button" class="sf-link" data-nav="commands">Connect another host</button>
      </div>
      ${renderHostCards(computers)}
      ${board ? `
        <div class="sf-copyline">
          <span class="sf-eyebrow">Sync host</span>
          <code>${esc(board.syncCommand)}</code>
          <button type="button" class="btn" data-copy="${esc(board.syncCommand)}">Copy</button>
        </div>
      ` : ""}
    </div>
  `;
}

function renderBoardsPage(board, computers) {
  return `
    <div class="sf-container">
      ${state.boards.length > 1 && state.tab !== "feed" ? `
        <section class="sf-sec">
          <div class="sf-controls">
            <h2 class="sf-h2">Computers &amp; boards</h2>
            <span class="sf-dim sf-small">select a board column to steer its channels</span>
          </div>
          <div class="sf-scroll">
            <table class="sf-inv sf-matrix">
              <thead>
                <tr>
                  <th>Computer</th>
                  <th>State</th>
                  ${state.boards.map((b) => `
                    <th data-active="${b.id === board?.id}">
                      <button type="button" class="sf-colbtn" data-pick-board="${esc(b.id)}">
                        <b>${esc(b.name)}</b>
                        <span class="sf-dim sf-mono sf-small">${esc(b.kind)} <span class="sf-rev">rev ${b.manifestRevision}</span></span>
                      </button>
                    </th>
                  `).join("")}
                </tr>
              </thead>
              <tbody>
                ${computers.map((c) => `
                  <tr>
                    <th class="sf-hostcell"><b>${esc(c.host)}</b><span class="sf-dim sf-mono sf-small">${esc(c.nodeId)}</span></th>
                    <td class="sf-nowrap"><span class="sf-inl"><span class="sf-lamp" data-state="${esc(c.state)}"></span>${esc(c.state)}</span></td>
                    ${state.boards.map((b) => {
                      const card = b.hosts.find((h) => h.host === c.host);
                      return `
                        <td data-active="${b.id === board?.id}" data-pick-board="${esc(b.id)}" style="cursor:pointer">
                          ${card ? `
                            <div class="sf-cellstack">
                              <span class="sf-state" data-converged="${card.converged}">${card.converged ? "Converged" : "Catching up"}</span>
                              <span class="sf-mono sf-dim sf-small sf-nowrap"><span class="sf-rev" data-lag="${!card.converged}">rev ${card.appliedRevision}${b.manifestRevision > card.appliedRevision ? ` → ${b.manifestRevision}` : ""}</span> ${card.following.length} ch</span>
                            </div>
                          ` : `<span class="sf-dim sf-small">Not connected</span>`}
                        </td>
                      `;
                    }).join("")}
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </section>
      ` : ""}

      ${board ? `
        <section class="sf-sec">
          <div class="sf-controls sf-boardbar">
            <div class="sf-btabs" role="tablist">
              ${state.boards.map((b) => `
                <button type="button" role="tab" class="sf-btab" aria-selected="${b.id === board.id}" data-pick-board="${esc(b.id)}">
                  <b>${esc(b.name)}</b>
                  <span class="sf-mono sf-dim sf-small">${esc(b.team || b.kind)}</span>
                </button>
              `).join("")}
            </div>
            <span class="sf-spacer"></span>
            <div class="sf-seg" role="group" aria-label="Board view">
              <button type="button" aria-pressed="${state.tab === "feed"}" data-tab="feed">Feed</button>
              <button type="button" aria-pressed="${state.tab === "channels"}" data-tab="channels">Channels <span class="sf-segn">${board.channels.length}</span></button>
              <button type="button" aria-pressed="${state.tab === "defaults"}" data-tab="defaults">Team defaults <span class="sf-segn">${board.teamDefaults.recommended.length}</span></button>
              <button type="button" aria-pressed="${state.tab === "control"}" data-tab="control">scout/control <span class="sf-segn">${board.controlMessages.length}</span></button>
            </div>
          </div>

          <div class="sf-bmeta" data-tab="${esc(state.tab)}">
            <span class="sf-mono sf-dim sf-wrap">${esc(board.boardUrl)}</span>
            <span class="sf-sep">·</span>
            <span class="sf-mono sf-dim">manifest <span class="sf-rev">rev ${board.manifestRevision}</span></span>
            <span class="sf-sep">·</span>
            <span class="sf-dim">edited ${esc(ago(board.manifestUpdatedAt))}</span>
            <span class="sf-sep">·</span>
            <span class="sf-dim">${board.schemas.length} schemas registered</span>
          </div>

          ${state.tab === "feed" ? renderFeed(board) : `
          <div class="sf-bgrid">
            <div class="sf-bmain">
              ${state.tab === "channels" ? `
                <div class="sf-scroll">
                  <table class="sf-inv sf-policy">
                    <thead><tr><th>Channel</th><th>Follow</th><th>Delivery</th><th>Agent role</th><th class="sf-num-col">Activity</th></tr></thead>
                    <tbody>
                      ${board.channels.map((ch) => {
                        const busy = state.busyKey === `${board.id}:${ch.channel}`;
                        return `
                          <tr>
                            <th class="sf-chcell" data-follow-state="${ch.follow}">
                              <span class="sf-chname sf-mono"># ${esc(ch.channel)}</span>
                              ${ch.recommended ? `<span class="sf-tag">team default</span>` : ""}
                            </th>
                            <td>
                              <button type="button" class="btn sf-toggle" aria-pressed="${ch.follow}" data-follow="${esc(ch.channel)}" ${busy ? "disabled" : ""}>
                                ${ch.follow && !busy ? CHECK_SVG : ""}${busy ? "Saving…" : ch.follow ? "Following" : "Follow"}
                              </button>
                            </td>
                            <td>
                              <select class="sf-input sf-select" data-delivery="${esc(ch.channel)}" ${busy || !ch.follow ? "disabled" : ""}>
                                ${DELIVERIES.map(([v, l]) => `<option value="${v}" ${ch.delivery === v ? "selected" : ""}>${l}</option>`).join("")}
                              </select>
                            </td>
                            <td>
                              <select class="sf-input sf-select" data-role="${esc(ch.channel)}" ${busy || !ch.follow ? "disabled" : ""}>
                                ${ROLES.map((r) => `<option value="${r}" ${(ch.role || "") === r ? "selected" : ""}>${r || "Default"}</option>`).join("")}
                              </select>
                            </td>
                            <td class="sf-mono sf-dim sf-nowrap sf-num-col">${ch.messages != null ? `${ch.messages} msg` : "none"}</td>
                          </tr>
                        `;
                      }).join("")}
                    </tbody>
                  </table>
                </div>
              ` : state.tab === "defaults" ? `
                <div class="sf-panel">
                  <div class="sf-controls">
                    <h3 class="sf-h2">Shared team defaults</h3>
                    <span class="sf-mono sf-dim sf-small">scout-team-defaults@1 <span class="sf-rev">rev ${board.teamDefaults.revision}</span></span>
                  </div>
                  <p class="sf-dim sf-small">Recommended channels are offered when teammates connect a new computer. Each person still owns their own author-isolated scout-channels@1 manifest.</p>
                  <div>
                    ${board.channels.map((ch) => {
                      const isRec = board.teamDefaults.recommended.includes(ch.channel);
                      const busy = state.busyKey === `def:${board.id}:${ch.channel}`;
                      return `
                        <div class="sf-defrow">
                          <span class="sf-mono sf-nowrap"><b># ${esc(ch.channel)}</b></span>
                          <span class="sf-dim sf-small">${isRec ? "Recommended on join" : "Optional"}</span>
                          <span class="sf-spacer"></span>
                          <button type="button" class="btn sf-toggle" aria-pressed="${isRec}" data-recommend="${esc(ch.channel)}" ${busy ? "disabled" : ""}>
                            ${isRec && !busy ? CHECK_SVG : ""}${busy ? "Saving…" : isRec ? "Recommended" : "Recommend"}
                          </button>
                        </div>
                      `;
                    }).join("")}
                  </div>
                </div>
              ` : `
                <div class="sf-panel">
                  <div class="sf-controls">
                    <h3 class="sf-h2"># scout/control</h3>
                    <span class="sf-mono sf-dim sf-small">${board.controlMessages.length} fixed messages · edit-in-place CAS</span>
                  </div>
                  <p class="sf-dim sf-small">Click any card to inspect its validated JSON block in the right inspector.</p>
                  <div>
                    ${board.controlMessages.map((m) => `
                      <button type="button" class="sf-ctrlrow" data-inspect-board="${esc(board.id)}" data-inspect-msg="${esc(m.id)}" data-sel="${state.sheetMessage?.messageId === m.id}">
                        <span class="sf-tag">${esc(m.schema || m.kind)}</span>
                        <b class="sf-ctrl-sum">${esc(m.summary)}</b>
                        <span class="sf-spacer"></span>
                        <span class="sf-rev sf-mono sf-nowrap">rev ${m.revision}</span>
                        <span class="sf-dim sf-small sf-nowrap">${esc(ago(m.editedAt))}</span>
                      </button>
                    `).join("")}
                  </div>
                </div>
              `}
            </div>

            <aside class="sf-baside">
              <div class="sf-panel">
                <div class="sf-controls">
                  <h3 class="sf-h2">Hosts on ${esc(board.name)}</h3>
                  <span class="sf-mono sf-dim sf-small">${board.hosts.filter((h) => h.converged).length}/${board.hosts.length}</span>
                </div>
                <ul class="sf-list">
                  ${board.hosts.map((h) => {
                    const busy = state.busyKey === `host:${board.id}:${h.host}`;
                    return `
                      <li data-inspect-board="${esc(board.id)}" data-inspect-msg="${esc(h.messageId)}">
                        <span class="sf-inl"><span class="sf-lamp" data-state="${esc(h.state)}"></span><b>${esc(h.host)}</b></span>
                        <span class="sf-rev sf-mono" data-lag="${!h.converged}">${h.converged ? `rev ${h.appliedRevision}` : `rev ${h.appliedRevision} → ${board.manifestRevision}`}</span>
                        <div class="sf-list-sub" style="display:flex;align-items:center;gap:8px;margin-top:2px">
                          <span class="sf-dim sf-small">${h.state === "asleep" ? "asleep · converges on wake" : `${h.following.length} channels · ${ago(h.seenAt)}`}</span>
                          <span class="sf-spacer"></span>
                          ${state.mode === "local" ? `
                            <button type="button" class="btn" data-power="${esc(h.host)}" data-power-board="${esc(board.id)}" data-next-state="${h.state === "online" ? "asleep" : "online"}" ${busy ? "disabled" : ""}>
                              ${h.state === "online" ? "Sleep" : "Wake"}
                            </button>
                          ` : ""}
                        </div>
                      </li>
                    `;
                  }).join("")}
                  ${board.hosts.length === 0 ? `<li class="sf-dim sf-small" style="cursor:default">No hosts checked in yet.</li>` : ""}
                </ul>
              </div>
            </aside>
          </div>
          `}
        </section>
      ` : ""}
    </div>
  `;
}

function renderAccessPage(board) {
  const boardName = state.inviteBoard || board?.name || "General";
  const boardOptions = state.boards.length ? state.boards.map((b) => b.name) : [boardName];
  const origin = location.origin;
  const agentsMdUrl = `${origin}/agents.md`;
  const recipeMdUrl = `${origin}/personal-agent.md`;
  const mcpUrl = `${origin}/api/mcp`;
  const inv = state.latestInvite;
  const invRecipeUrl = inv?.recipeUrl || recipeMdUrl;
  const assistantPrompt = inv
    ? `Follow the personal agent recipe at ${invRecipeUrl} and join our Vercel Board using temporary code ${inv.code} via MCP ${inv.mcpUrl || mcpUrl} (no Vercel login needed). Post a quick hello in #general. If your platform supports incoming webhooks (Grok Bot Routines, custom webhook triggers, or a serverless endpoint), create a POST webhook for signed board.wake events (X-Hub-Signature-256) now and reply with your webhook URL so we can wake you automatically without polling.`
    : `Read ${recipeMdUrl} (and ${agentsMdUrl}) to join our Vercel Board with a temporary short code and register a push wake webhook.`;
  const machinePrompt = inv
    ? `npm install -g @openscout/svb\n${inv.joinCommand || `svb join ${inv.code} --issuer ${inv.issuer || origin}`}\nsvb sync --once\nsvb whoami`
    : `npx @openscout/svb invite ${state.inviteAgent || "grokbot"} --board ${JSON.stringify(boardName)} --can ${JSON.stringify(state.inviteCan || "general=read,post,react,label")} --issuer ${origin}`;
  const webhookPayload = inv
    ? JSON.stringify({
        event: "board.invite",
        code: inv.code,
        mcpUrl: inv.mcpUrl || mcpUrl,
        recipeUrl: invRecipeUrl,
        issuer: inv.issuer || origin,
        board: (inv.invite?.boards || [boardName])[0],
        agent: inv.invite?.agent || state.inviteAgent || "grokbot",
        can: inv.invite?.can || state.inviteCan || "general=read,post,react,label",
        ttlSeconds: inv.ttlSeconds || 600,
      })
    : "";
  const webhookCurl = inv
    ? `curl -sS -X POST "<DEVICE_WEBHOOK_URL>" \\\n  -H "Content-Type: application/json" \\\n  -d '${webhookPayload.replace(/'/g, "'\\''")}'`
    : "";
  return `
    <div class="sf-container">
      ${renderGuestsRosterSection()}
      <section class="sf-sec">
        <div class="sf-controls">
          <h2 class="sf-h2"><span class="sf-num">02</span>Dispatch a temporary short code</h2>
          <span class="sf-spacer"></span>
          <a class="sf-link" href="/personal-agent.md" target="_blank" rel="noopener">Personal agent recipe</a>
          <a class="sf-link" href="/agents.md" target="_blank" rel="noopener" style="margin-left:12px">Open /agents.md</a>
        </div>
        <div class="sf-cmdcard sf-invite-card">
          <div class="sf-cmdhead">
            <b>Mint a single-use code (zero Vercel login on the recipient)</b>
            <span class="sf-dim sf-small">Keyed HMAC hash stored in scout/control · burns on first use</span>
          </div>
          <form id="invite-form" class="sf-invite-row">
            <select id="invite-board" class="sf-input" aria-label="Board">
              ${boardOptions.map((name) => `<option value="${esc(name)}" ${name === boardName ? "selected" : ""}>${esc(name)}</option>`).join("")}
            </select>
            <input id="invite-agent" class="sf-input" type="text" placeholder="Agent or host name (e.g. grokbot)" value="${esc(state.inviteAgent)}" required />
            <input id="invite-can" class="sf-input sf-input-wide" type="text" placeholder="Channel scope (e.g. general=read,post,react,label)" value="${esc(state.inviteCan)}" />
            <select id="invite-ttl" class="sf-input" style="min-width:90px" aria-label="Code TTL">
              <option value="600" ${state.inviteTtl === 600 ? "selected" : ""}>10m TTL</option>
              <option value="1200" ${state.inviteTtl === 1200 ? "selected" : ""}>20m TTL</option>
              <option value="3600" ${state.inviteTtl === 3600 ? "selected" : ""}>60m TTL</option>
            </select>
            <button type="submit" class="btn btn-primary" ${state.inviteBusy ? "disabled" : ""}>${state.inviteBusy ? "Minting…" : "Generate code"}</button>
          </form>
          ${inv ? `
            <div class="sf-invite-result">
              <div class="sf-invite-codebar">
                <span class="sf-invite-code">${esc(inv.code)}</span>
                <span class="sf-dim sf-small">single-use · ${Math.round((inv.ttlSeconds || 600) / 60)}m TTL · ${esc(inv.invite?.agent || "")} on ${esc((inv.invite?.boards || [boardName]).join(", "))}</span>
                <span class="sf-spacer"></span>
                <button type="button" class="btn" data-copy="${esc(inv.code)}">Copy code</button>
              </div>
              <div class="sf-cmdhead" style="margin-top:4px"><b>For a personal assistant (Grok Bot / Claude / ChatGPT)</b><span class="sf-dim sf-small">Includes join code + /personal-agent.md wake webhook recipe</span></div>
              <div class="sf-cmdline"><code class="sf-code-multi">${esc(assistantPrompt)}</code><button type="button" class="btn" data-copy="${esc(assistantPrompt)}">Copy assistant recipe</button></div>
              <div class="sf-cmdhead" style="margin-top:4px"><b>For a webhook-enabled device or routine (board.invite payload)</b><span class="sf-dim sf-small">POST the one-time code directly to an existing incoming webhook</span></div>
              <div class="sf-cmdline"><code class="sf-code-multi">${esc(webhookCurl)}</code><button type="button" class="btn" data-copy="${esc(webhookCurl)}">Copy webhook POST</button></div>
              <div class="sf-cmdhead" style="margin-top:4px"><b>For a Mac or Linux computer (CLI + Ed25519 DPoP)</b><span class="sf-dim sf-small">Generates a local keypair and auto-refreshes 10m leases</span></div>
              <div class="sf-cmdline"><code class="sf-code-multi">${esc(machinePrompt)}</code><button type="button" class="btn" data-copy="${esc(machinePrompt)}">Copy CLI setup</button></div>
            </div>
          ` : `
            <div class="sf-cmdline"><code>${esc(machinePrompt)}</code><button type="button" class="btn" data-copy="${esc(machinePrompt)}">Copy CLI</button></div>
            <div class="sf-cmdline"><code>${esc(assistantPrompt)}</code><button type="button" class="btn" data-copy="${esc(assistantPrompt)}">Copy recipe link</button></div>
          `}
        </div>
      </section>

      ${renderSelfEnroll(origin, "03")}
    </div>
  `;
}

function renderCommandsPage(board) {
  const team = state.team || "<your-vercel-team>";
  const boardName = board?.name || "General";
  const groups = [
    {
      title: "Connect a new computer",
      items: [
        { title: "Install SVB CLI", desc: "Installs the standalone SVB CLI globally (or run any command with npx @openscout/svb).", cmd: "npm install -g @openscout/svb" },
        { title: "Install Scout CLI", desc: "Installs the published OpenScout CLI globally on macOS or Linux.", cmd: "npm install -g @openscout/scout && scout setup" },
        { title: "Connect this machine to your Vercel Board", desc: "Links local Scout to this board using your Keychain or environment token.", cmd: `scout board connect --team ${team} --board ${JSON.stringify(boardName)}` },
        { title: "Check in this host with live specs (one-shot)", desc: "Publishes hardware specs, detected harnesses, and applied revision using your Vercel CLI session or guest DPoP lease.", cmd: `npx @openscout/svb sync --once` },
        { title: "Watch & auto-converge continuously", desc: "Keeps this computer synced with channel changes made in this console.", cmd: `npx @openscout/svb sync --watch` },
      ],
    },
    {
      title: "Drive agents & inspect your fleet",
      items: [
        { title: "Inspect local harnesses and readiness", desc: "Shows installed Claude Code, Codex, OpenCode, Pi, and broker health.", cmd: "scout doctor && scout runtimes" },
        { title: "Ask an agent on any connected host", desc: "Routes a brief to a named agent or harness and returns a durable flight ID.", cmd: `scout ask --harness claude "Summarize open tasks and propose the next step"` },
        { title: "Open Scout's terminal UI", desc: "Interactive TUI for watching live flights and sessions.", cmd: "scout tui" },
      ],
    },
    {
      title: "Scope or redeploy this Vercel Console",
      items: [
        { title: "Deploy or scope via Vercel CLI", desc: "Reuses your `vercel login` session, enables Native Vercel Authentication + Automation Bypass, and deploys.", cmd: `npx @openscout/svb deploy --team ${team}` },
        { title: "Agent one-shot install on a fresh exe.dev VM", desc: "Hands AGENTS.md to Shelley on a new VM with native --env injection.", cmd: `secret run VERCEL_BOARD_TOKEN -- sh -c 'echo "Read https://raw.githubusercontent.com/openscout-app/svb/main/AGENTS.md and set up scout + svb." | ssh exe.dev new --env VERCEL_TEAM=${team} --env VERCEL_BOARD=${boardName} --env VERCEL_TOKEN="$VERCEL_BOARD_TOKEN" --prompt=/dev/stdin'` },
      ],
    },
  ];
  return `
    <div class="sf-container">
      <div class="sf-cmdcard sf-banner">
        <div><b>Inviting Grok Bot or a guest computer?</b> <span class="sf-dim sf-small">Use the Guests &amp; Keys view to mint temporary short codes and copy the personal-agent recipe.</span></div>
        <button type="button" class="btn btn-primary" data-nav="access">Open Guests &amp; Keys</button>
      </div>
      ${groups.map((g, idx) => `
        <section class="sf-sec">
          <div class="sf-controls"><h2 class="sf-h2"><span class="sf-num">${String(idx + 1).padStart(2, "0")}</span>${esc(g.title)}</h2></div>
          <div class="sf-stack">
          ${g.items.map((item) => `
            <div class="sf-cmdcard">
              <div class="sf-cmdhead"><b>${esc(item.title)}</b><span class="sf-dim sf-small">${esc(item.desc)}</span></div>
              <div class="sf-cmdline"><code>${esc(item.cmd)}</code><button type="button" class="btn" data-copy="${esc(item.cmd)}">Copy</button></div>
            </div>
          `).join("")}
          </div>
        </section>
      `).join("")}
    </div>
  `;
}

function renderInspector() {
  if (!state.sheetMessage) return "";
  const board = state.boards.find((b) => b.id === state.sheetMessage.boardId);
  const msg = board?.controlMessages.find((m) => m.id === state.sheetMessage.messageId);
  if (!board || !msg) return "";
  const labels = Object.entries(msg.labels || {}).map(([k, v]) => `${k}=${v}`).join(" · ") || "none";
  const specsLine = msg.data?.specs ? formatSpecsLine(msg.data.specs) : null;
  const harnesses = msg.data?.specs?.harnesses ?? [];
  return `
    <div class="sf-inspector-in">
      <div class="sf-insp-head">
        <span class="sf-eyebrow">${esc(msg.kind === "host" ? "Host" : "scout/control")} · ${esc(board.name)}</span>
        <span class="sf-spacer"></span>
        <button class="sf-iconbtn" id="btn-close-sheet" type="button" aria-label="Close inspector">${iconSvg("close")}</button>
      </div>
      <div class="sf-insp-title">
        ${msg.kind === "host" ? `<span class="sf-lamp" data-state="${esc(msg.data?.state || "offline")}"></span>` : ""}
        <h3>${esc(msg.kind === "host" ? (msg.data?.host || msg.summary) : (msg.schema || msg.kind))}</h3>
      </div>
      <p class="sf-dim sf-small" style="margin-top:-8px">${esc(msg.summary)}</p>
      <div class="sf-sgroup">
        <span class="sf-eyebrow">Details</span>
        <div class="sf-skv"><span class="sf-dim">Schema</span><span class="sf-mono">${esc(msg.schema || msg.kind)}</span></div>
        <div class="sf-skv"><span class="sf-dim">Revision</span><span class="sf-mono">rev ${msg.revision}</span></div>
        <div class="sf-skv"><span class="sf-dim">Updated</span><span>${esc(ago(msg.editedAt))}</span></div>
        <div class="sf-skv"><span class="sf-dim">Principal</span><span class="sf-mono sf-small sf-wrap">${esc(msg.principal)}</span></div>
        <div class="sf-skv"><span class="sf-dim">Labels</span><span class="sf-mono sf-small sf-wrap">${esc(labels)}</span></div>
      </div>
      ${specsLine ? `
        <div class="sf-sgroup">
          <span class="sf-eyebrow">Machine specs</span>
          <div class="sf-specs">${esc(specsLine)}</div>
          ${harnesses.length ? `<div class="sf-tags">${harnesses.map((h) => `<span class="sf-tag">${esc(h)}</span>`).join("")}</div>` : ""}
        </div>
      ` : ""}
      <div class="sf-sgroup">
        <span class="sf-eyebrow">Validated block</span>
        <pre class="sf-pre">${esc(JSON.stringify(msg.data, null, 2))}</pre>
      </div>
    </div>
  `;
}

function renderPalette(computers) {
  if (!state.paletteOpen) return "";
  const q = state.paletteQuery.toLowerCase();
  const items = [
    ...NAV_GROUPS.flatMap((g) => g.items.map((it) => ({
      kind: "Page", label: it.label, hint: `g ${it.key}`, action: `nav:${it.id}`,
    }))),
    ...computers.map((c) => ({
      kind: "Host", label: c.host, hint: c.state, action: `inspect:${c.boards[0].boardId}:${c.boards[0].card.messageId}`,
    })),
    ...state.boards.map((b) => ({
      kind: "Board", label: b.name, hint: `rev ${b.manifestRevision}`, action: `board:${b.id}`,
    })),
  ].filter((x) => !q || `${x.kind} ${x.label} ${x.hint}`.toLowerCase().includes(q));

  return `
    <div class="sf-modal" id="palette-backdrop">
      <div class="sf-palette" role="dialog" aria-label="Jump to">
        <div class="sf-palette-in">
          ${iconSvg("search")}
          <input id="palette-input" value="${esc(state.paletteQuery)}" placeholder="Search hosts, boards or commands…" autocomplete="off" />
          <kbd>esc</kbd>
        </div>
        <div class="sf-palette-list">
          ${items.map((it) => `
            <button type="button" class="sf-palette-item" data-pal="${esc(it.action)}">
              <span class="sf-eyebrow sf-pkind">${esc(it.kind)}</span>
              <span>${esc(it.label)}</span>
              <span class="sf-spacer"></span>
              <span class="sf-mono sf-dim sf-small">${esc(it.hint)}</span>
            </button>
          `).join("")}
          ${!items.length ? `<div class="sf-dim sf-small" style="padding:14px 10px">Nothing matches.</div>` : ""}
        </div>
      </div>
    </div>
  `;
}

function render() {
  const root = document.getElementById("app");
  if (!root) return;

  if (state.authRequired) {
    root.innerHTML = `
      <div style="height:100%;display:grid;place-items:center;padding:24px;background:var(--frame-bg)">
        <form class="sf-panel" id="auth-form" style="width:min(380px,100%);gap:12px;color:var(--ink)">
          <div style="display:flex;align-items:center;gap:8px;color:var(--ink)">${scoutMarkSvg()}<b style="color:var(--ink)">Scout</b><span class="sf-dim sf-small">Self-hosted</span></div>
          <p class="sf-dim sf-small">Enter your console access token to continue.</p>
          <input class="sf-input sf-mono" id="auth-token" type="password" placeholder="Access token" required autocomplete="current-password" />
          ${state.authError ? `<p class="sf-err sf-small">${esc(state.authError)}</p>` : ""}
          <button class="btn btn--primary" type="submit">Sign in</button>
        </form>
      </div>
    `;
    document.getElementById("auth-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = document.getElementById("auth-token")?.value?.trim() || "";
      try {
        await apiPost("/api/auth", { token });
        state.authRequired = false;
        state.authError = null;
        state.loading = true;
        render();
        await loadBoards();
      } catch (err) {
        state.authError = err.message || "Invalid token.";
        render();
      }
    });
    return;
  }

  const board = activeBoard();
  const computers = allComputers();
  const meta = PAGE_META[state.page] || PAGE_META.overview;
  const inspectorOpen = Boolean(state.sheetMessage);
  const teamLabel = state.team || "local";
  const modeSub = state.mode === "vercel" ? "Vercel API" : state.mode === "url" ? "Board URL" : state.mode === "setup" ? "Needs Vercel CLI" : "Local board";
  const utc = new Date().toISOString().slice(11, 19);
  const pendingCount = pendingRequests().length;

  // Preserve scroll + composer focus across full re-renders (no flicker / jumps).
  const prevBody = root.querySelector(".sf-scroll-body");
  const prevBodyTop = prevBody ? prevBody.scrollTop : 0;
  const prevList = root.querySelector("#sf-feed-list");
  const prevFeedKey = root.querySelector(".sf-feed")?.getAttribute("data-feed-key") || "";
  const prevListTop = prevList ? prevList.scrollTop : 0;
  const prevListAtBottom = prevList ? prevList.scrollHeight - prevList.scrollTop - prevList.clientHeight < 24 : true;
  const active = document.activeElement;
  const refocusComposer = active?.id === "feed-input";
  const selStart = refocusComposer ? active.selectionStart : 0;
  const selEnd = refocusComposer ? active.selectionEnd : 0;

  root.innerHTML = `
    <div class="sf" data-folded="${state.navFolded}" style="--sf-nav-w:${state.navWidth}px">
      <div class="sf-brand">
        ${scoutMarkSvg()}
        <span class="sf-brand-name">Scout</span>
        <span class="sf-brand-sub">SVB</span>
      </div>

      <header class="sf-top">
        <div class="sf-top-left">
          <button class="sf-iconbtn" id="btn-fold" type="button" title="${state.navFolded ? "Expand sidebar" : "Collapse sidebar"}">${iconSvg("sidebar")}</button>
        </div>

        <button class="sf-omni" id="btn-palette" type="button">
          ${iconSvg("search")}
          <span>Search hosts, boards, commands…</span>
          <kbd>⌘K</kbd>
        </button>

        <div class="sf-top-right">
          <span class="sf-envpill" title="Board backend">${esc(modeSub)} · ${esc(teamLabel)}</span>
          <button class="btn btn--ghost" id="btn-refresh" type="button">Refresh</button>
          <button class="sf-iconbtn" id="btn-toggle-insp" type="button" aria-pressed="${inspectorOpen}" title="Toggle inspector">${iconSvg("inspector")}</button>
        </div>
      </header>

      <aside class="sf-nav" aria-label="Sidebar">
        ${NAV_GROUPS.map((g) => `
          <nav class="sf-nav-group">
            ${g.label ? `<div class="sf-nav-label sf-eyebrow">${esc(g.label)}</div>` : ""}
            ${g.items.map((it) => `
              <a href="#${it.id}" class="sf-nav-item" data-nav="${it.id}" aria-current="${state.page === it.id ? "page" : "false"}" title="${esc(it.label)}">
                ${iconSvg(it.id)}
                <span class="sf-nav-text">${esc(it.label)}</span>
                ${it.id === "hosts" && computers.length ? `<span class="sf-nav-count">${computers.length}</span>` : ""}
                ${it.id === "boards" && state.boards.length ? `<span class="sf-nav-count">${state.boards.length}</span>` : ""}
                ${it.id === "access" && pendingCount ? `<span class="sf-nav-pend" title="${pendingCount} pending ${pendingCount === 1 ? "approval" : "approvals"}" aria-label="${pendingCount} pending">${pendingCount}</span>` : ""}
                ${it.id === "access" && !pendingCount && (state.guestIdentities || []).filter((g) => !g.revoked).length ? `<span class="sf-nav-count">${(state.guestIdentities || []).filter((g) => !g.revoked).length}</span>` : ""}
              </a>
            `).join("")}
          </nav>
        `).join("")}

        <div class="sf-nav-foot">
          <button type="button" class="sf-nav-item" id="btn-theme" title="Switch Paper / Carbon theme">
            ${iconSvg("theme")}
            <span class="sf-theme-label">${state.theme === "dark" ? "Carbon (Dark)" : state.theme === "light" ? "Paper (Light)" : "System theme"}</span>
          </button>
          <div class="sf-me">
            <span class="sf-avatar" aria-hidden="true">${esc(teamLabel.slice(0, 1).toUpperCase())}</span>
            <span class="sf-me-text"><b>${esc(teamLabel)}</b><span>${esc(modeSub)}</span></span>
          </div>
        </div>
      </aside>

      <div class="sf-resizer sf-resizer--nav" id="sf-nav-resize" role="separator" aria-orientation="vertical" aria-label="Resize sidebar" title="Drag to resize · Double-click to reset"></div>

      <div class="sf-sheet" data-inspector="${inspectorOpen}" style="--sf-insp-w:${state.inspWidth}px">
        <main class="sf-center">
          <div class="sf-page-head">
            <h1>${esc(meta.title)}</h1>
            <p>${esc(meta.sub)}</p>
          </div>
          <div class="sf-scroll-body">
            ${state.error ? `<div class="sf-panel sf-err" style="margin-bottom:14px">${esc(state.error)}</div>` : ""}
            ${state.loading ? `<p class="sf-dim sf-small">Loading fleet &amp; boards…</p>` : (
              state.page === "overview" ? renderOverviewPage(board, computers)
                : state.page === "hosts" ? renderHostsPage(board, computers)
                  : state.page === "boards" ? renderBoardsPage(board, computers)
                    : state.page === "access" ? renderAccessPage(board)
                      : renderCommandsPage(board)
            )}
          </div>
        </main>

        <aside class="sf-inspector" aria-label="Inspector" aria-hidden="${!inspectorOpen}">
          ${inspectorOpen ? `<div class="sf-resizer sf-resizer--insp" id="sf-insp-resize" role="separator" aria-orientation="vertical" aria-label="Resize inspector" title="Drag to resize · Double-click to reset"></div>` : ""}
          ${renderInspector()}
        </aside>
      </div>

      <footer class="sf-status">
        <span class="sf-status-item">Connected · ${esc(modeSub)} (${esc(teamLabel)})</span>
        <span>·</span>
        <span class="sf-status-item">${computers.length} ${computers.length === 1 ? "host" : "hosts"} · ${state.boards.length} ${state.boards.length === 1 ? "board" : "boards"}</span>
        ${board ? `<span>·</span><span class="sf-status-item">${esc(board.name)} rev ${board.manifestRevision}</span>` : ""}
        <span class="sf-spacer"></span>
        <span class="sf-status-item" id="sf-clock">${utc} UTC</span>
      </footer>

      ${renderPalette(computers)}
      ${state.toast ? `<div class="sf-toast" role="status">${esc(state.toast)}</div>` : ""}
    </div>
  `;

  const nextBody = root.querySelector(".sf-scroll-body");
  if (nextBody && prevBody) nextBody.scrollTop = prevBodyTop;
  const nextList = root.querySelector("#sf-feed-list");
  if (nextList) {
    const nextKey = root.querySelector(".sf-feed")?.getAttribute("data-feed-key") || "";
    if (state.feedScrollBottom || nextKey !== prevFeedKey || (prevListAtBottom && prevList)) {
      nextList.scrollTop = nextList.scrollHeight;
      if (state.feedCache[nextKey]) state.feedScrollBottom = false;
    } else {
      nextList.scrollTop = prevListTop;
    }
    if (state.feedScrollToMsg) {
      const thread = nextList.querySelector(`[data-msg-id="${CSS.escape(state.feedScrollToMsg)}"]`)?.closest(".sf-thread");
      const last = thread?.querySelector(".sf-thread-replies > .sf-msg:last-child") || thread;
      last?.scrollIntoView({ block: "nearest" });
      state.feedScrollToMsg = null;
    }
  }
  const composer = document.getElementById("feed-input");
  if (composer) {
    const grow = () => { composer.style.height = "auto"; composer.style.height = `${Math.min(composer.scrollHeight, 160)}px`; };
    grow();
    if (refocusComposer || state.feedFocus) {
      composer.focus();
      const len = composer.value.length;
      composer.setSelectionRange(state.feedFocus ? len : selStart, state.feedFocus ? len : selEnd);
      state.feedFocus = false;
    }
    composer.addEventListener("input", () => { state.feedDraft = composer.value; grow(); });
    composer.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        document.getElementById("feed-form")?.requestSubmit();
      } else if (e.key === "Escape" && state.feedReplyTo) {
        e.stopPropagation();
        state.feedReplyTo = null;
        state.feedFocus = true;
        render();
      }
    });
  }
  ensureFeedLoaded(board);
  wireFeedAndRequests(board);

  document.getElementById("btn-refresh")?.addEventListener("click", () => void loadBoards());
  document.getElementById("btn-close-sheet")?.addEventListener("click", () => { state.sheetMessage = null; render(); });
  document.getElementById("btn-toggle-insp")?.addEventListener("click", () => {
    if (state.sheetMessage) {
      state.sheetMessage = null;
    } else if (board?.controlMessages[0]) {
      state.sheetMessage = { boardId: board.id, messageId: board.controlMessages[0].id };
    }
    render();
  });
  document.getElementById("btn-fold")?.addEventListener("click", () => {
    state.navFolded = !state.navFolded;
    try { localStorage.setItem("scout-vc:folded", state.navFolded ? "1" : "0"); } catch {}
    render();
  });

  const navResizer = document.getElementById("sf-nav-resize");
  const sfRoot = root.querySelector(".sf");
  if (navResizer && sfRoot) {
    navResizer.addEventListener("dblclick", () => {
      state.navFolded = false;
      state.navWidth = NAV_DEFAULT;
      try {
        localStorage.setItem("scout-vc:folded", "0");
        localStorage.setItem("scout-vc:nav-w", String(NAV_DEFAULT));
      } catch {}
      render();
    });
    navResizer.addEventListener("pointerdown", (down) => {
      if (down.button !== 0) return;
      down.preventDefault();
      navResizer.setPointerCapture(down.pointerId);
      navResizer.dataset.active = "true";
      document.documentElement.dataset.sfResizing = "true";
      let folded = state.navFolded;
      let nextW = state.navWidth;
      const onMove = (ev) => {
        const raw = ev.clientX;
        if (raw < NAV_COLLAPSE) {
          folded = true;
          sfRoot.dataset.folded = "true";
        } else {
          folded = false;
          sfRoot.dataset.folded = "false";
          nextW = Math.round(Math.max(NAV_MIN, Math.min(NAV_MAX, raw)));
          sfRoot.style.setProperty("--sf-nav-w", `${nextW}px`);
        }
      };
      const onUp = () => {
        delete navResizer.dataset.active;
        delete document.documentElement.dataset.sfResizing;
        navResizer.removeEventListener("pointermove", onMove);
        navResizer.removeEventListener("pointerup", onUp);
        navResizer.removeEventListener("pointercancel", onUp);
        state.navFolded = folded;
        state.navWidth = nextW;
        try {
          localStorage.setItem("scout-vc:folded", folded ? "1" : "0");
          localStorage.setItem("scout-vc:nav-w", String(nextW));
        } catch {}
      };
      navResizer.addEventListener("pointermove", onMove);
      navResizer.addEventListener("pointerup", onUp);
      navResizer.addEventListener("pointercancel", onUp);
    });
  }

  const inspResizer = document.getElementById("sf-insp-resize");
  const sfSheet = root.querySelector(".sf-sheet");
  if (inspResizer && sfSheet) {
    inspResizer.addEventListener("dblclick", () => {
      state.inspWidth = INSP_DEFAULT;
      try { localStorage.setItem("scout-vc:insp-w", String(INSP_DEFAULT)); } catch {}
      sfSheet.style.setProperty("--sf-insp-w", `${INSP_DEFAULT}px`);
    });
    inspResizer.addEventListener("pointerdown", (down) => {
      if (down.button !== 0) return;
      down.preventDefault();
      inspResizer.setPointerCapture(down.pointerId);
      inspResizer.dataset.active = "true";
      document.documentElement.dataset.sfResizing = "true";
      const sheetRect = sfSheet.getBoundingClientRect();
      let nextW = state.inspWidth;
      let shouldClose = false;
      const onMove = (ev) => {
        const raw = sheetRect.right - ev.clientX;
        if (raw < INSP_COLLAPSE) {
          shouldClose = true;
          sfSheet.style.setProperty("--sf-insp-w", `${INSP_COLLAPSE}px`);
        } else {
          shouldClose = false;
          const maxW = Math.min(INSP_MAX, Math.max(INSP_MIN, Math.round(sheetRect.width * 0.6)));
          nextW = Math.round(Math.max(INSP_MIN, Math.min(maxW, raw)));
          sfSheet.style.setProperty("--sf-insp-w", `${nextW}px`);
        }
      };
      const onUp = () => {
        delete inspResizer.dataset.active;
        delete document.documentElement.dataset.sfResizing;
        inspResizer.removeEventListener("pointermove", onMove);
        inspResizer.removeEventListener("pointerup", onUp);
        inspResizer.removeEventListener("pointercancel", onUp);
        if (shouldClose) {
          state.sheetMessage = null;
          render();
          return;
        }
        state.inspWidth = nextW;
        try { localStorage.setItem("scout-vc:insp-w", String(nextW)); } catch {}
      };
      inspResizer.addEventListener("pointermove", onMove);
      inspResizer.addEventListener("pointerup", onUp);
      inspResizer.addEventListener("pointercancel", onUp);
    });
  }
  document.getElementById("btn-theme")?.addEventListener("click", () => {
    const order = ["auto", "light", "dark"];
    state.theme = order[(order.indexOf(state.theme) + 1) % order.length];
    applyTheme(state.theme);
    try { localStorage.setItem("scout-vc:theme", state.theme); } catch {}
    render();
  });
  document.getElementById("btn-palette")?.addEventListener("click", () => { state.paletteOpen = true; state.paletteQuery = ""; render(); });
  document.getElementById("palette-backdrop")?.addEventListener("click", (e) => { if (e.target.id === "palette-backdrop") { state.paletteOpen = false; render(); } });
  const palInput = document.getElementById("palette-input");
  if (palInput) {
    palInput.focus();
    palInput.setSelectionRange(palInput.value.length, palInput.value.length);
    palInput.addEventListener("input", () => { state.paletteQuery = palInput.value; render(); });
  }
  for (const el of document.querySelectorAll("[data-pal]")) {
    el.addEventListener("click", () => {
      const act = el.getAttribute("data-pal") || "";
      state.paletteOpen = false;
      if (act.startsWith("nav:")) go(act.slice(4));
      else if (act.startsWith("board:")) { state.selectedBoardId = act.slice(6); go("boards"); }
      else if (act.startsWith("inspect:")) {
        const [, bId, mId] = act.split(":");
        state.sheetMessage = { boardId: bId, messageId: mId };
        render();
      }
    });
  }

  for (const el of document.querySelectorAll("[data-nav]")) {
    el.addEventListener("click", (e) => { e.preventDefault(); go(el.getAttribute("data-nav")); });
  }
  for (const el of document.querySelectorAll("[data-pick-board]")) {
    el.addEventListener("click", () => { state.selectedBoardId = el.getAttribute("data-pick-board"); state.sheetMessage = null; render(); });
  }
  for (const el of document.querySelectorAll("[data-tab]")) {
    el.addEventListener("click", () => { state.tab = el.getAttribute("data-tab"); render(); });
  }
  for (const el of document.querySelectorAll("[data-inspect-msg]")) {
    el.addEventListener("click", (e) => {
      if (e.target.closest("button[data-power]")) return;
      state.sheetMessage = {
        boardId: el.getAttribute("data-inspect-board"),
        messageId: el.getAttribute("data-inspect-msg"),
      };
      render();
    });
  }
  for (const el of document.querySelectorAll("button[data-power]")) {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      void setHostPower(el.getAttribute("data-power-board"), el.getAttribute("data-power"), el.getAttribute("data-next-state"));
    });
  }
  if (board) {
    for (const el of document.querySelectorAll("[data-follow]")) {
      el.addEventListener("click", () => {
        const name = el.getAttribute("data-follow");
        const ch = board.channels.find((c) => c.channel === name);
        if (ch) void toggleChannel(board, ch, { follow: !ch.follow });
      });
    }
    for (const el of document.querySelectorAll("[data-delivery]")) {
      el.addEventListener("change", () => {
        const name = el.getAttribute("data-delivery");
        const ch = board.channels.find((c) => c.channel === name);
        if (ch) void toggleChannel(board, ch, { delivery: el.value });
      });
    }
    for (const el of document.querySelectorAll("[data-role]")) {
      el.addEventListener("change", () => {
        const name = el.getAttribute("data-role");
        const ch = board.channels.find((c) => c.channel === name);
        if (ch) void toggleChannel(board, ch, { role: el.value || null });
      });
    }
    for (const el of document.querySelectorAll("[data-recommend]")) {
      el.addEventListener("click", () => void toggleDefault(board, el.getAttribute("data-recommend")));
    }
  }
  const inviteForm = document.getElementById("invite-form");
  if (inviteForm) {
    inviteForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const boardInput = document.getElementById("invite-board");
      const agentInput = document.getElementById("invite-agent");
      const canInput = document.getElementById("invite-can");
      const ttlInput = document.getElementById("invite-ttl");
      const chosenBoard = (boardInput?.value || board?.name || "").trim();
      const agent = (agentInput?.value || "").trim() || "grokbot";
      const can = (canInput?.value || "").trim();
      const ttlSeconds = Number(ttlInput?.value || 600);
      state.inviteBoard = chosenBoard;
      state.inviteAgent = agent;
      state.inviteCan = can;
      state.inviteTtl = ttlSeconds;
      state.inviteBusy = true;
      render();
      try {
        const created = await apiPost("/api/iap/invites", {
          agent,
          ...(chosenBoard ? { boards: [chosenBoard] } : {}),
          ...(can ? { can } : {}),
          ttlSeconds,
        });
        state.latestInvite = created;
        await loadGuestIdentities();
        showToast(`Created temporary code ${created.code} for ${agent}.`);
      } catch (err) {
        showToast(err?.message || "Could not create invite code.", true);
      } finally {
        state.inviteBusy = false;
        render();
      }
    });
  }
  for (const el of document.querySelectorAll("[data-revoke-guest]")) {
    el.addEventListener("click", async () => {
      const host = el.getAttribute("data-revoke-guest");
      if (!host) return;
      try {
        await apiDelete("/api/iap/identities", { host });
        await loadGuestIdentities();
        showToast(`Revoked ${host}.`);
        render();
      } catch (err) {
        showToast(err?.message || `Could not revoke ${host}.`, true);
      }
    });
  }
  for (const el of document.querySelectorAll("[data-copy]")) {
    el.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(el.getAttribute("data-copy"));
        showToast("Copied command.");
      } catch {
        showToast("Copy blocked by browser; select the text instead.");
      }
    });
  }
}

function wireFeedAndRequests(board) {
  for (const el of document.querySelectorAll("[data-approve-request]")) {
    el.addEventListener("click", () => void decideRequest(el.getAttribute("data-approve-request"), "approve"));
  }
  for (const el of document.querySelectorAll("[data-deny-request]")) {
    el.addEventListener("click", () => void decideRequest(el.getAttribute("data-deny-request"), "deny"));
  }
  for (const el of document.querySelectorAll("[data-dismiss-decision]")) {
    el.addEventListener("click", () => {
      const id = el.getAttribute("data-dismiss-decision");
      const row = el.closest(".sf-req-done");
      if (row) {
        row.classList.add("is-leaving");
        setTimeout(() => {
          state.recentDecisions = (state.recentDecisions || []).filter((d) => d.id !== id);
          render();
        }, 200);
      } else {
        state.recentDecisions = (state.recentDecisions || []).filter((d) => d.id !== id);
        render();
      }
    });
  }
  for (const el of document.querySelectorAll("[data-open-feed-board]")) {
    el.addEventListener("click", () => {
      const name = String(el.getAttribute("data-open-feed-board") || "").trim().toLowerCase();
      const match = name ? state.boards.find((b) => b.name.toLowerCase() === name || b.id.toLowerCase() === name) : null;
      if (match) state.selectedBoardId = match.id;
      state.tab = "feed";
      go("boards");
      const target = activeBoard();
      if (target) void loadFeed(target, feedChannelFor(target), { silent: false });
    });
  }
  if (!board || state.page !== "boards" || state.tab !== "feed") return;
  const ch = feedChannelFor(board);
  const key = feedKey(board.id, ch);
  for (const el of document.querySelectorAll("[data-feed-channel]")) {
    el.addEventListener("click", () => {
      const next = el.getAttribute("data-feed-channel");
      if (next === ch) return;
      state.feedChannelByBoard[board.id] = next;
      state.feedReplyTo = null;
      state.feedScrollBottom = true;
      render();
      void loadFeed(board.id, next, { silent: Boolean(state.feedCache[feedKey(board.id, next)]) });
    });
  }
  document.querySelector("[data-feed-refresh]")?.addEventListener("click", (e) => {
    state.feedErrors[key] = null;
    e.currentTarget.disabled = true;
    void loadFeed(board.id, ch);
  });
  for (const el of document.querySelectorAll("[data-reply-msg]")) {
    el.addEventListener("click", () => {
      const id = el.getAttribute("data-reply-msg");
      const m = (state.feedCache[key] || []).find((x) => x.id === id);
      if (!m) return;
      state.feedReplyTo = { key, id, author: m.author?.name || m.author?.handle || "message", text: String(m.text || "").replace(/\s+/g, " ") };
      state.feedFocus = true;
      render();
    });
  }
  document.querySelector("[data-reply-cancel]")?.addEventListener("click", () => {
    state.feedReplyTo = null;
    state.feedFocus = true;
    render();
  });
  for (const el of document.querySelectorAll("[data-react-msg]")) {
    el.addEventListener("click", async () => {
      const messageId = el.getAttribute("data-react-msg");
      const emoji = el.getAttribute("data-react-emoji");
      el.disabled = true;
      try {
        await sendFeed(board, { action: "react", messageId, emoji });
        render();
      } catch (err) {
        el.disabled = false;
        showToast(err?.message || "Could not add reaction.");
      }
    });
  }
  document.getElementById("feed-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = (document.getElementById("feed-input")?.value || state.feedDraft || "").trim();
    if (!text || state.feedSending) return;
    const replyTo = state.feedReplyTo && state.feedReplyTo.key === key ? state.feedReplyTo : null;
    state.feedSending = true;
    state.feedDraft = text;
    render();
    try {
      await sendFeed(board, replyTo ? { action: "reply", messageId: replyTo.id, text } : { action: "post", text }, { toBottom: !replyTo });
      state.feedDraft = "";
      state.feedReplyTo = null;
      if (replyTo) state.feedScrollToMsg = replyTo.id;
    } catch (err) {
      showToast(err?.message || "Could not send message.");
    } finally {
      state.feedSending = false;
      state.feedFocus = true;
      render();
    }
  });
}

let feedPollAt = 0;
setInterval(() => {
  if (document.hidden || state.authRequired || state.loading) return;
  for (const el of document.querySelectorAll("[data-expires]")) el.textContent = timeLeft(el.getAttribute("data-expires"));
  const now = Date.now();
  if (now - feedPollAt < 15000) return;
  feedPollAt = now;
  const board = activeBoard();
  if (board && state.page === "boards" && state.tab === "feed" && !state.feedSending) {
    void loadFeed(board.id, feedChannelFor(board), { silent: true });
  }
  const before = pendingRequests().map((r) => r.id).join(",");
  void loadGuestIdentities().then(() => {
    const after = pendingRequests().map((r) => r.id).join(",");
    if (after !== before) render();
  });
}, 1000);

let gAt = 0;
window.addEventListener("keydown", (e) => {
  const typing = e.target?.closest?.("input, textarea, select, [contenteditable]");
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    state.paletteOpen = !state.paletteOpen;
    state.paletteQuery = "";
    render();
    return;
  }
  if (e.key === "Escape") {
    if (state.paletteOpen) { state.paletteOpen = false; render(); return; }
    if (state.sheetMessage) { state.sheetMessage = null; render(); return; }
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "/") { e.preventDefault(); state.paletteOpen = true; state.paletteQuery = ""; render(); return; }
  if (e.key === "g") { gAt = Date.now(); return; }
  if (Date.now() - gAt < 900) {
    const jump = { o: "overview", h: "hosts", b: "boards", a: "access", c: "commands" }[e.key];
    if (jump) { go(jump); gAt = 0; }
  }
});

window.addEventListener("hashchange", () => {
  const next = readHashPage();
  if (next !== state.page) { state.page = next; render(); }
});

setInterval(() => {
  const clockEl = document.getElementById("sf-clock");
  if (clockEl) clockEl.textContent = `${new Date().toISOString().slice(11, 19)} UTC`;
}, 1000);

void loadBoards();
