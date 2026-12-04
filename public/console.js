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
  bell: `<path d="M8 2a3.8 3.8 0 0 0-3.8 3.8v2.5c0 .7-.3 1.4-.8 1.9l-.6.6h10.4l-.6-.6a2.6 2.6 0 0 1-.8-1.9V5.8A3.8 3.8 0 0 0 8 2Z"/><path d="M6.4 12.8a1.7 1.7 0 0 0 3.2 0"/>`,
  close: `<path d="m4 4 8 8M12 4l-8 8"/>`,
  reply: `<path d="M6.5 4 3 7.5 6.5 11"/><path d="M3.5 7.5h5.8a3.7 3.7 0 0 1 3.7 3.7v.8"/>`,
  braces: `<path d="M5.5 2.8c-1.3 0-1.8.6-1.8 1.8v1.6c0 .9-.5 1.5-1.4 1.8.9.3 1.4.9 1.4 1.8v1.6c0 1.2.5 1.8 1.8 1.8M10.5 2.8c1.3 0 1.8.6 1.8 1.8v1.6c0 .9.5 1.5 1.4 1.8-.9.3-1.4.9-1.4 1.8v1.6c0 1.2-.5 1.8-1.8 1.8"/>`,
  lock: `<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7"/>`,
  link: `<path d="M9.5 3H13v3.5M13 3 7.5 8.5M11.5 9.5v2.3c0 .7-.5 1.2-1.2 1.2H4.2c-.7 0-1.2-.5-1.2-1.2V5.7c0-.7.5-1.2 1.2-1.2h2.3"/>`,
  schema: `<path d="M8 1.8 13.4 5v6L8 14.2 2.6 11V5Z"/><path d="M2.6 5 8 8.2 13.4 5M8 8.2v6"/>`,
};

/** Render a verification code as discrete monospace cells (XXXX-XXXX → 4 · 4). */
function codeCells(code) {
  const raw = String(code || "");
  return `<span class="sf-code-cells" aria-label="${esc(raw)}">${[...raw].map((ch) => ch === "-"
    ? `<span class="sf-code-sep" aria-hidden="true"></span>`
    : `<span class="sf-code-cell" aria-hidden="true">${esc(ch)}</span>`).join("")}</span>`;
}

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

const colorSchemeMedia = typeof window !== "undefined" && window.matchMedia
  ? window.matchMedia("(prefers-color-scheme: dark)")
  : null;

function applyTheme(pref) {
  const root = document.documentElement;
  if (pref === "dark" || pref === "light") root.dataset.theme = pref;
  else delete root.dataset.theme;
  const resolved = pref === "dark" || pref === "light"
    ? pref
    : (colorSchemeMedia?.matches ? "dark" : "light");
  root.setAttribute("data-scout-frame", "");
  root.setAttribute("data-scout-palette", "scout");
  root.setAttribute("data-scout-theme-mode", resolved);
}

const initialTheme = (() => { try { return localStorage.getItem("scout-vc:theme") || "auto"; } catch { return "auto"; } })();
applyTheme(initialTheme);
colorSchemeMedia?.addEventListener?.("change", () => {
  if (state.theme === "auto") applyTheme("auto");
});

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

const IS_EMBED = (() => {
  try { return new URLSearchParams(location.search).get("embed") === "1"; } catch { return false; }
})();

const state = {
  loading: true,
  authRequired: false,
  authError: null,
  error: null,
  mode: "local",
  demoMode: false,
  demoIntroOpen: false,
  demoIntroChecked: false,
  team: "",
  boards: [],
  selectedBoardId: null,
  page: readHashPage(),
  tab: "feed",
  sheetMessage: null, // { boardId, messageId }
  sheetHook: null, // { boardId, hookId, contract }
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
  taskJsonOpen: {},
  hooksByBoard: {},
  hooksLoading: {},
  hooksErrors: {},
  hookForm: null,
  hookFormFocus: false,
  hookBusy: null,
  hookTesting: {},
  hookTestResult: {},
  hookConfirmDelete: null,
  hookFlash: null,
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
  if (feedBoard && state.page === "boards" && (hookData(feedBoard.id) || state.hooksErrors[feedBoard.id])) {
    state.hooksErrors[feedBoard.id] = null;
    void loadHooks(feedBoard.id, { silent: true });
  }
  if (feedBoard && state.page === "boards" && state.tab === "feed") {
    void loadFeed(feedBoard.id, feedChannelFor(feedBoard), { silent: true });
  }
  try {
    const data = await apiGet("/api/boards");
    state.authRequired = false;
    state.authError = null;
    state.mode = data.mode;
    state.demoMode = Boolean(data.demoMode);
    if (state.demoMode && !state.demoIntroChecked) {
      state.demoIntroChecked = true;
      if (IS_EMBED) {
        state.demoIntroOpen = false;
      } else {
        try {
          state.demoIntroOpen = sessionStorage.getItem("scout-vc:demo-intro-seen") !== "1";
        } catch {
          state.demoIntroOpen = true;
        }
      }
    }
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

function formatTaskBlockClient(summary, payload) {
  return `${summary}\n\n\`\`\`json#scout-task@1\n${JSON.stringify(payload, null, 2)}\n\`\`\``;
}

function resolveTaskThread(root, replies) {
  const base = root.task || {};
  const requester = String(base.requester || root.author?.name || root.author?.handle || "agent");
  const assignee = String(base.assignee || "operator");
  let status = String(base.status || "assigned");
  let receipt = base.receipt ? { ...base.receipt } : null;
  let delivery = base.delivery ? { ...base.delivery } : null;
  let replied = null;
  let latestTask = { ...base };

  for (const r of replies) {
    const rAuthor = r.author?.name || r.author?.handle || "operator";
    if (r.task) {
      latestTask = { ...latestTask, ...r.task };
      if (r.task.status) status = String(r.task.status);
      if (r.task.receipt) {
        receipt = { ...r.task.receipt, by: r.task.receipt.by || rAuthor, at: r.task.receipt.at || r.createdAt };
      }
      if (r.task.delivery) {
        delivery = { ...r.task.delivery, deliveredAt: r.task.delivery.deliveredAt || r.createdAt };
      }
      if (r.task.status === "received" && !receipt) {
        receipt = { by: rAuthor, at: r.createdAt, note: r.text || "Receipt confirmed" };
      }
      if (r.task.status === "replied") {
        replied = { by: rAuthor, at: r.createdAt, text: r.text || "" };
      }
    } else {
      const isHumanOrAssignee = rAuthor.toLowerCase() !== requester.toLowerCase();
      if (isHumanOrAssignee) {
        if (!receipt) receipt = { by: rAuthor, at: r.createdAt, note: "Acknowledged in thread" };
        replied = { by: rAuthor, at: r.createdAt, text: r.text || "" };
        if (status === "assigned" || status === "received" || status === "in_progress") {
          status = "replied";
        }
      }
    }
  }

  if (delivery && status !== "delivered") status = "delivered";
  if (status === "delivered" && !receipt) {
    receipt = { by: assignee, at: delivery?.deliveredAt || root.createdAt, note: "Picked up" };
  }
  if (status === "delivered" && !replied && replies.length > 0) {
    const nonDeliveryReply = replies.find((r) => !r.task?.delivery);
    if (nonDeliveryReply) {
      replied = {
        by: nonDeliveryReply.author?.name || nonDeliveryReply.author?.handle || assignee,
        at: nonDeliveryReply.createdAt,
        text: nonDeliveryReply.text || "",
      };
    }
  }

  const assignedDone = true;
  const receivedDone = Boolean(receipt) || ["received", "in_progress", "replied", "delivered"].includes(status);
  const repliedDone = Boolean(replied) || ["replied", "delivered"].includes(status);
  const deliveredDone = status === "delivered" || Boolean(delivery);

  const stages = [
    {
      num: "01",
      label: "Assigned",
      state: "done",
      meta: `${requester} · ${clockTime(root.createdAt)}`,
    },
    {
      num: "02",
      label: "Received",
      state: receivedDone ? "done" : "current",
      meta: receivedDone ? `${receipt?.by || assignee} · ack` : `awaiting ${assignee}`,
    },
    {
      num: "03",
      label: "Replied",
      state: repliedDone ? "done" : receivedDone ? "current" : "pending",
      meta: repliedDone ? `${replied?.by || assignee} · ${clockTime(replied?.at || delivery?.deliveredAt || root.createdAt)}` : "pending reply",
    },
    {
      num: "04",
      label: "Delivered",
      state: deliveredDone ? "done" : repliedDone ? "current" : "pending",
      meta: deliveredDone ? (delivery?.checks ? delivery.checks.split("·").pop().trim() : "verified") : "awaiting delivery",
    },
  ];

  return {
    taskId: String(base.taskId || `TSK-${root.id}`),
    title: String(base.title || root.text || "Untitled task"),
    summary: String(root.text || base.summary || ""),
    requester,
    assignee,
    priority: String(base.priority || "normal"),
    status,
    receipt,
    replied,
    delivery,
    stages,
    latestTask,
  };
}

function taskStatusLabel(status) {
  if (status === "delivered") return "Delivered";
  if (status === "replied") return "Replied";
  if (status === "in_progress") return "In progress";
  if (status === "received") return "Received";
  if (status === "blocked") return "Blocked";
  return "Assigned";
}

function renderTaskThread(thread) {
  const { root, replies } = thread;
  const info = resolveTaskThread(root, replies);
  const reqBadge = authorBadge(root.author);
  const jsonOpen = Boolean(state.taskJsonOpen[root.id]);
  const isReplying = state.feedReplyTo?.id === root.id;
  const statusKind = info.status === "delivered" ? "delivered" : info.status === "replied" ? "replied" : info.status === "received" || info.status === "in_progress" ? "received" : "assigned";
  const canAck = info.status === "assigned";

  const reqName = String(info.requester || "agent");
  const reqInitial = (reqName.replace(/^[^a-z0-9]+/i, "")[0] || "?").toUpperCase();
  const checkParts = info.delivery?.checks ? String(info.delivery.checks).split("·").map((c) => c.trim()).filter(Boolean) : [];
  const stepIndex = info.stages.findIndex((st) => st.state !== "done");
  const progress = stepIndex === -1 ? info.stages.length : stepIndex;

  return `
    <article class="sf-task" data-task-id="${esc(info.taskId)}" data-msg-id="${esc(root.id)}" data-status="${esc(statusKind)}" data-replying="${isReplying}">
      <header class="sf-task-msg">
        <span class="sf-msg-av" aria-hidden="true">${esc(reqInitial)}</span>
        <div class="sf-task-msg-main">
          <div class="sf-msg-head sf-task-route">
            <b class="sf-msg-author">${esc(reqName)}</b>
            <span class="sf-msg-badge" data-kind="${esc(reqBadge)}">${esc(reqBadge)}</span>
            <span class="sf-task-arrow" aria-hidden="true">→</span>
            <span class="sf-task-actor sf-mono">${esc(info.assignee)}</span>
            <time class="sf-msg-time">${esc(clockTime(root.createdAt))}<span class="sf-msg-ago"> · ${esc(ago(root.createdAt))}</span></time>
          </div>
          ${info.summary ? `<p class="sf-msg-body sf-task-brief">${esc(info.summary)}</p>` : ""}
        </div>
      </header>

      <section class="sf-task-card" aria-label="${esc(info.taskId)} · ${esc(info.title)}">
        <div class="sf-task-head">
          <div class="sf-task-eyebrow">
            <span class="sf-task-gen">${iconSvg("schema")}<span>scout-task@1</span></span>
            <span class="sf-task-id sf-mono">${esc(info.taskId)}</span>
            ${info.priority === "high" || info.priority === "urgent" ? `<span class="sf-task-prio" data-prio="${esc(info.priority)}">${esc(info.priority)}</span>` : ""}
            <span class="sf-spacer"></span>
            <span class="sf-task-status" data-status="${esc(statusKind)}">${info.status === "delivered" ? CHECK_SVG : `<span class="sf-task-status-dot" aria-hidden="true"></span>`}${esc(taskStatusLabel(info.status))}</span>
          </div>
          <h3 class="sf-task-title">${esc(info.title)}</h3>
        </div>

        <ol class="sf-task-track" aria-label="Task lifecycle · ${progress} of ${info.stages.length} complete" style="--sf-task-progress:${progress}">
          ${info.stages.map((st) => `
            <li class="sf-task-step" data-state="${esc(st.state)}">
              <span class="sf-task-dot" aria-hidden="true">${st.state === "done" ? CHECK_SVG : ""}</span>
              <div class="sf-task-step-text">
                <span class="sf-task-step-label"><span class="sf-task-step-num sf-mono">${esc(st.num)}</span>${esc(st.label)}</span>
                <span class="sf-task-step-meta sf-mono">${esc(st.meta)}</span>
              </div>
            </li>
          `).join("")}
        </ol>

        ${replies.length ? `
          <div class="sf-task-replies">
            <div class="sf-task-sublabel">Thread · ${replies.length}</div>
            ${replies.map((r) => renderFeedMessage(r, { reply: true })).join("")}
          </div>
        ` : ""}

        ${info.delivery ? `
          <div class="sf-task-delivery">
            <span class="sf-task-seal" aria-hidden="true">${CHECK_SVG}</span>
            <div class="sf-task-delivery-main">
              <div class="sf-task-delivery-head">
                <b>Delivery verified</b>
                <span class="sf-task-receipt-id sf-mono">${esc(info.taskId)} · receipt</span>
              </div>
              ${info.delivery.summary ? `<p class="sf-task-delivery-summary">${esc(info.delivery.summary)}</p>` : ""}
              <div class="sf-task-delivery-facts">
                ${checkParts.map((c) => `<span class="sf-task-check sf-mono">${esc(c)}</span>`).join("")}
                ${info.delivery.artifactUrl && /^https?:\/\//i.test(info.delivery.artifactUrl) ? `
                  <a class="sf-task-artifact sf-mono" href="${esc(info.delivery.artifactUrl)}" target="_blank" rel="noopener">${esc(info.delivery.artifactUrl.replace(/^https?:\/\//i, ""))}${iconSvg("link")}</a>
                ` : ""}
              </div>
            </div>
          </div>
        ` : ""}

        ${jsonOpen ? `
          <pre class="sf-task-json sf-mono">${esc(JSON.stringify(info.latestTask, null, 2))}</pre>
        ` : ""}

        <footer class="sf-task-foot">
          <button type="button" class="btn ${info.status === "delivered" ? "" : "btn-primary"}" data-reply-msg="${esc(root.id)}">${iconSvg("reply")}Reply to task</button>
          ${canAck ? `<button type="button" class="btn" data-task-ack="${esc(root.id)}">Acknowledge receipt</button>` : ""}
          <span class="sf-spacer"></span>
          <button type="button" class="btn btn--ghost sf-task-json-btn" data-task-json="${esc(root.id)}" aria-pressed="${jsonOpen}">${iconSvg("braces")}${jsonOpen ? "Hide JSON" : "View JSON"}</button>
        </footer>
      </section>
    </article>
  `;
}

function renderFeed(board) {
  const channels = feedChannels(board);
  const ch = feedChannelFor(board);
  const key = feedKey(board.id, ch);
  const messages = state.feedCache[key];
  const err = state.feedErrors[key];
  const threads = messages ? threadMessages(messages) : [];
  const taskThreads = threads.filter((t) => Boolean(t.root.task));
  const isTasksChannel = ch === "scout/tasks" || taskThreads.length > 0;
  const openTasks = taskThreads.filter((t) => resolveTaskThread(t.root, t.replies).status !== "delivered").length;
  const deliveredTasks = taskThreads.length - openTasks;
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
          ${isTasksChannel ? `<span class="sf-task-view-pill sf-mono">Task View · scout-task@1</span>` : ""}
          <span class="sf-spacer"></span>
          <span class="sf-mono sf-dim sf-small sf-feed-count">
            ${isTasksChannel && taskThreads.length
              ? `${openTasks} active · ${deliveredTasks} delivered`
              : messages ? `${messages.length} msg` : ""}
          </span>
          <button type="button" class="btn btn--ghost sf-feed-refresh" data-feed-refresh="1" ${state.feedLoading[key] ? "disabled" : ""}>Refresh</button>
        </header>
        <div class="sf-feed-list${isTasksChannel ? " sf-feed-list--tasks" : ""}" id="sf-feed-list">
          ${err ? `<div class="sf-feed-empty sf-err">${esc(err)}</div>`
            : !messages ? `<div class="sf-feed-empty sf-dim">Loading # ${esc(ch)}…</div>`
            : threads.length === 0 ? `<div class="sf-feed-empty"><b>No messages in # ${esc(ch)} yet.</b><span class="sf-dim">Say hello below. Guests and hosts on ${esc(board.name)} see it on their next wake.</span></div>`
            : threads.map((t) => t.root.task ? renderTaskThread(t) : `
              <div class="sf-thread">
                ${renderFeedMessage(t.root)}
                ${t.replies.length ? `<div class="sf-thread-replies">${t.replies.map((r) => renderFeedMessage(r, { reply: true })).join("")}</div>` : ""}
              </div>
            `).join("")}
        </div>
        <form class="sf-composer" id="feed-form" autocomplete="off">
          ${reply ? `
            <div class="sf-replybar">
              <span class="sf-replybar-ico" aria-hidden="true">${iconSvg("reply")}</span>
              <span class="sf-replybar-text">Replying to <b>${esc(reply.author)}</b> <span class="sf-dim">· ${esc(snippet)}</span></span>
              <button type="button" class="sf-replybar-x" data-reply-cancel="1" title="Cancel reply" aria-label="Cancel reply">${iconSvg("close")}</button>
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

function parseScopeChips(req) {
  const rawCan = String(req?.can || "").trim();
  if (rawCan) {
    const parts = rawCan.split(";").map((s) => s.trim()).filter(Boolean);
    const chips = parts.map((part) => {
      const eq = part.indexOf("=");
      if (eq === -1) return { channel: part, perms: "" };
      const ch = part.slice(0, eq).trim().replace(/^#/, "");
      const perms = part.slice(eq + 1).trim().split(",").map((p) => p.trim()).filter(Boolean).join(" · ");
      return { channel: ch ? `#${ch}` : "*", perms };
    });
    if (chips.length) return chips;
  }
  const channels = Array.isArray(req?.channels) ? req.channels.filter(Boolean) : [];
  if (channels.length) return channels.map((c) => ({ channel: `#${String(c).replace(/^#/, "")}`, perms: "read · post" }));
  return [{ channel: "#general", perms: "read · post" }];
}

function renderPendingAlertBanner() {
  const pending = pendingRequests();
  if (!pending.length || state.page === "access") return "";
  const first = pending[0];
  const busy = state.busyKey === `req:${first.id}`;
  const boardLabel = (first.boards || []).join(", ") || "General";
  const more = pending.length > 1 ? ` +${pending.length - 1} more` : "";
  return `
    <div class="sf-alert-banner" role="region" aria-label="Incoming access request">
      <div class="sf-alert-left">
        <span class="sf-alert-icon" aria-hidden="true">${iconSvg("bell")}<span class="sf-beacon"></span></span>
        <span class="sf-alert-text">
          <span class="sf-alert-eyebrow">Incoming access request${esc(more)}</span>
          <span class="sf-alert-copy"><b class="sf-mono">${esc(first.agent)}</b> wants to join <b>${esc(boardLabel)}</b></span>
        </span>
      </div>
      <div class="sf-alert-code" title="Match this code with the bot">
        <span class="sf-alert-code-lbl">Match code</span>
        ${codeCells(first.userCode)}
      </div>
      <span class="sf-alert-ttl sf-mono sf-nowrap" data-expires="${esc(first.expiresAt)}">${esc(timeLeft(first.expiresAt))}</span>
      <div class="sf-alert-actions">
        <button type="button" class="btn" data-nav="access">Review &rarr;</button>
        <button type="button" class="btn btn-approve" data-approve-request="${esc(first.id)}" ${busy ? "disabled" : ""}>${CHECK_SVG}${busy ? "Approving…" : "Approve"}</button>
      </div>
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
          ${pending.length ? `<span class="sf-pend-count"><span class="sf-beacon" aria-hidden="true"></span>${pending.length} new ${pending.length === 1 ? "request" : "requests"}</span>` : ""}
        </h2>
        <span class="sf-dim sf-small">${activeGuests.length} active${awaitingClaim.length ? ` · ${awaitingClaim.length} waiting for poll` : ""}</span>
      </div>
      ${pending.length ? `
        <div class="sf-incoming-list">
          ${pending.map((r) => {
            const busy = state.busyKey === `req:${r.id}`;
            const boardLabel = (r.boards || []).join(", ") || "General";
            const kindLabel = r.kind === "dpop" ? "machine · DPoP" : "assistant · MCP";
            const flowLabel = r.kind === "dpop" ? "DPoP Device Flow" : "MCP Device Flow";
            const initial = String(r.agent || "B").trim().slice(0, 1).toUpperCase();
            const scopeChips = parseScopeChips(r);
            return `
              <div class="sf-req sf-req--incoming" data-request-id="${esc(r.id)}">
                <div class="sf-req-eyebrow-row">
                  <span class="sf-req-new-badge"><span class="sf-beacon" aria-hidden="true"></span>New access request</span>
                  <span class="sf-tag">${esc(kindLabel)}</span>
                  <span class="sf-spacer"></span>
                  <span class="sf-mono sf-dim sf-small sf-nowrap" data-expires="${esc(r.expiresAt)}">${esc(timeLeft(r.expiresAt))}</span>
                </div>
                <div class="sf-req-head sf-req-hero">
                  <div class="sf-req-who">
                    <span class="sf-req-avatar" aria-hidden="true">${esc(initial)}</span>
                    <div class="sf-req-who-text">
                      <div class="sf-req-title-row">
                        <b class="sf-guest-name sf-mono">${esc(r.agent)}</b>
                        <span class="sf-dim sf-small">wants to join <b>${esc(boardLabel)}</b> via ${esc(flowLabel)}</span>
                      </div>
                      <div class="sf-req-sub sf-dim sf-small">
                        <span class="sf-mono">${esc(r.host)}</span>${r.note ? ` · ${esc(r.note)}` : ""}
                      </div>
                    </div>
                  </div>
                  <div class="sf-req-codebox" title="Verify this code matches the bot before approving">
                    <span class="sf-req-code-lbl">Match code</span>
                    <span class="sf-req-code-val sf-mono">${codeCells(r.userCode)}</span>
                  </div>
                </div>
                <div class="sf-req-body">
                  <div class="sf-req-body-in">
                    <div class="sf-req-scopes">
                      <span class="sf-req-scopes-lbl">Requested scope</span>
                      <div class="sf-req-chips">
                        ${scopeChips.map((c) => `
                          <span class="sf-scope-chip">
                            <b class="sf-mono">${esc(c.channel)}</b>${c.perms ? `<span class="sf-scope-perms">${esc(c.perms)}</span>` : ""}
                          </span>
                        `).join("")}
                        ${r.webhookUrl ? `<span class="sf-scope-chip sf-scope-chip--hook" title="${esc(r.webhookUrl)}"><b class="sf-mono">webhook</b><span class="sf-scope-perms">wake hook</span></span>` : ""}
                      </div>
                    </div>
                    <div class="sf-req-foot">
                      <span class="sf-req-hint">Verify the code matches your bot · Scoped lease with zero Vercel login</span>
                      <div class="sf-req-actions">
                        <button type="button" class="btn" data-deny-request="${esc(r.id)}" ${busy ? "disabled" : ""}>Deny</button>
                        <button type="button" class="btn btn-approve" data-approve-request="${esc(r.id)}" ${busy ? "disabled" : ""}>${CHECK_SVG}${busy ? "Approving…" : "Approve access"}</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      ` : ""}
      ${(awaitingClaim.length || activeGuests.length || !pending.length) ? `
      <div class="sf-stack">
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
      ` : ""}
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

/* ── Declared outbound hooks (scout-hooks@1 in scout/control) ───────────── */
const HOOK_EVENTS = [
  ["board.wake", "A message is posted to a watched channel"],
  ["board.join_request", "A bot or machine requests Device Flow access"],
];
const HOOK_SIGNINGS = [
  ["x-hub-signature-256", "X-Hub-Signature-256"],
  ["bearer", "Bearer token"],
  ["none", "None"],
];
const DEFAULT_SECRET_REF = "SCOUT_HUB_WAKE_SECRET";
const SECRET_REF_RE = /^[A-Z][A-Z0-9_]{1,63}$/;

function hookData(boardId) {
  return state.hooksByBoard[boardId] || null;
}

function hookContract(data, id) {
  const all = data?.contracts || {};
  if (!id) return null;
  if (all[id]) return all[id];
  return Object.values(all).find((c) => c?.contract === id) || all[String(id).replace(/@\d+$/, "")] || null;
}

function hookContractIds(data, hook) {
  const ids = (hook?.events || []).map((ev) => hookContract(data, ev)?.contract || `${ev}@1`);
  if (hook?.payloadContract && !ids.includes(hook.payloadContract)) ids.unshift(hook.payloadContract);
  ids.push(hookContract(data, "board.wake.verify")?.contract || "board.wake.verify@1");
  return [...new Set(ids)];
}

function splitHeader(h) {
  if (typeof h === "string") {
    const i = h.indexOf(":");
    return i > 0 ? [h.slice(0, i).trim(), h.slice(i + 1).trim()] : [h, ""];
  }
  return [h?.name || h?.key || h?.header || "", h?.value ?? h?.example ?? h?.description ?? ""];
}

function contractHeaders(contract, hook) {
  if (Array.isArray(contract?.headers) && contract.headers.length) return contract.headers.map(splitHeader);
  const signing = hook?.signing || "x-hub-signature-256";
  const rows = [["Content-Type", contract?.contentType || "application/json"], ["User-Agent", "svb-board-hook/0.3"]];
  if (signing === "x-hub-signature-256") {
    rows.push(["X-Hub-Signature-256", splitHeader(contract?.signatureHeader || "X: sha256=<hex hmac-sha256(rawBody, secret)>")[1]]);
  } else if (signing === "bearer") {
    rows.push(["Authorization", "Bearer <secret>"]);
  }
  return rows;
}

function hookSigningLabel(signing) {
  return (HOOK_SIGNINGS.find(([v]) => v === signing) || [null, signing || "none"])[1];
}

function hookHost(url) {
  try { return new URL(url).host; } catch { return url; }
}

function normUrl(url) {
  try { return new URL(String(url).trim()).toString(); } catch { return String(url || "").trim(); }
}

function applyHooksData(boardId, data) {
  const prev = hookData(boardId);
  state.hooksByBoard[boardId] = {
    board: data.board || prev?.board || null,
    hooks: Array.isArray(data.hooks) ? data.hooks : [],
    availableSecretRefs: Array.isArray(data.availableSecretRefs) ? data.availableSecretRefs : prev?.availableSecretRefs || [],
    contracts: data.contracts || prev?.contracts || {},
  };
  state.hooksErrors[boardId] = null;
}

async function loadHooks(boardId, { silent = false } = {}) {
  if (!boardId) return;
  state.hooksLoading[boardId] = true;
  if (!silent) render();
  try {
    const before = JSON.stringify(hookData(boardId)?.hooks ?? null);
    const data = await apiGet(`/api/hooks?board=${encodeURIComponent(boardId)}`);
    applyHooksData(boardId, data);
    state.hooksLoading[boardId] = false;
    if (!silent || before !== JSON.stringify(data.hooks || [])) render();
  } catch (err) {
    state.hooksLoading[boardId] = false;
    if (err?.status === 401) state.authRequired = true;
    state.hooksErrors[boardId] = err?.message || "Could not load hooks.";
    render();
  }
}

function ensureHooksLoaded(board) {
  if (!board || state.page !== "boards") return;
  if (hookData(board.id) || state.hooksLoading[board.id] || state.hooksErrors[board.id]) return;
  void loadHooks(board.id, { silent: true });
}

function blankHookForm(board, data) {
  const refs = data?.availableSecretRefs || [];
  return {
    boardId: board.id,
    editId: null,
    name: "",
    events: ["board.wake"],
    channels: "*",
    targetUrl: "",
    signing: "x-hub-signature-256",
    secretRef: refs.includes(DEFAULT_SECRET_REF) ? DEFAULT_SECRET_REF : refs[0] || DEFAULT_SECRET_REF,
    ignoreAgents: "",
  };
}

function formFromHook(board, hook) {
  return {
    boardId: board.id,
    editId: hook.id,
    name: hook.name || "",
    events: [...(hook.events || [])],
    channels: (hook.channels || ["*"]).join(", "),
    targetUrl: hook.targetUrl || "",
    signing: hook.signing || "x-hub-signature-256",
    secretRef: hook.secretRef || "",
    ignoreAgents: (hook.ignoreAgents || []).join(", "),
  };
}

function hookSuggestions(board, data) {
  if (!data) return [];
  const declared = new Set((data.hooks || []).map((h) => normUrl(h.targetUrl)));
  const names = [board.name, board.id].map((s) => String(s || "").toLowerCase());
  const seen = new Set();
  return (state.guestIdentities || []).filter((g) => {
    if (g.revoked || !g.webhookUrl) return false;
    const url = normUrl(g.webhookUrl);
    if (declared.has(url) || seen.has(url)) return false;
    if (state.hookForm && normUrl(state.hookForm.targetUrl) === url) return false;
    const allowed = (g.allowedBoards || []).map((s) => String(s).toLowerCase());
    if (allowed.length && !allowed.includes("*") && !allowed.some((b) => names.includes(b))) return false;
    seen.add(url);
    return true;
  }).slice(0, 3);
}

function guestLabel(g) {
  return (g.allowedAgents || [])[0] || g.host || "guest";
}

function hookSecretLine(hook) {
  if (hook.signing === "none") {
    return `<div class="sf-hook-secret" data-state="warn">Unsigned · listeners cannot verify the sender</div>`;
  }
  if (!hook.secretRef) {
    return `<div class="sf-hook-secret" data-state="warn">No secret env var · deliveries go out unsigned</div>`;
  }
  return hook.secretConfigured
    ? `<div class="sf-hook-secret" data-state="ok">${CHECK_SVG}<span class="sf-inline-code">${esc(hook.secretRef)}</span><span>configured in env</span></div>`
    : `<div class="sf-hook-secret" data-state="warn"><span class="sf-inline-code">${esc(hook.secretRef)}</span><span>missing in env</span></div>`;
}

function hookDeliveryLine(hook) {
  if (state.hookTesting[hook.id]) {
    return `<div class="sf-hook-deliv" data-state="sending"><span class="sf-spin" aria-hidden="true"></span>Sending test ping…</div>`;
  }
  const t = state.hookTestResult[hook.id] || hook.lastTest;
  if (!t) return `<div class="sf-hook-deliv sf-dim">No deliveries yet · send a test ping</div>`;
  const delivered = t.delivered ?? t.ok;
  const when = t.at ? `<span class="sf-dim">${esc(ago(t.at))}</span>` : "";
  if (delivered) {
    return `<div class="sf-hook-deliv" data-state="ok">${CHECK_SVG}<span class="sf-mono">${esc(t.status)} OK · ${esc(t.latencyMs)}ms · ${t.signed ? "signed" : "unsigned"}</span>${when}</div>`;
  }
  const head = t.status ? `${t.status} · ` : "";
  return `<div class="sf-hook-deliv" data-state="fail"><span class="sf-mono sf-wrap">${esc(head + (t.error || "Not delivered"))}</span>${when}</div>`;
}

function renderHookCard(board, data, hook) {
  const readOnly = hook.source !== "board";
  const on = hook.enabled !== false;
  const sel = state.sheetHook?.boardId === board.id && state.sheetHook?.hookId === hook.id;
  const testing = Boolean(state.hookTesting[hook.id]);
  const busy = state.hookBusy === `hook:${hook.id}`;
  const confirmDel = state.hookConfirmDelete === hook.id;
  const channels = hook.channels?.length ? hook.channels : ["*"];
  const ignore = hook.ignoreAgents || [];
  const openContract = sel ? state.sheetHook.contract || hook.payloadContract : null;
  return `
    <article class="sf-hook" data-hook-id="${esc(hook.id)}" data-enabled="${on}" data-sel="${sel}">
      <header class="sf-hook-head">
        <button type="button" class="sf-hook-name" data-inspect-hook="${esc(hook.id)}" title="Inspect declaration">${esc(hook.name)}</button>
        <span class="sf-hook-status" data-on="${on}">${on ? `<span class="sf-lamp" data-state="online"></span>Active` : "Disabled"}</span>
        <span class="sf-tag" title="${readOnly ? "Declared by SCOUT_HUB_WAKE_URL in Vercel env. Edit it there." : "Declared in scout-hooks@1 on this board"}">${readOnly ? "env · read-only" : "board"}</span>
        <span class="sf-spacer"></span>
        <div class="sf-hook-actions">
          <button type="button" class="btn" data-hook-test="${esc(hook.id)}" ${testing ? "disabled" : ""}>${testing ? `<span class="sf-spin" aria-hidden="true"></span>Pinging…` : "Test ping"}</button>
          ${readOnly ? "" : `
            <button type="button" class="btn" data-hook-toggle="${esc(hook.id)}" data-next-enabled="${!on}" ${busy ? "disabled" : ""}>${busy ? "Saving…" : on ? "Disable" : "Enable"}</button>
            <button type="button" class="btn" data-hook-edit="${esc(hook.id)}" aria-pressed="${state.hookForm?.editId === hook.id}">Edit</button>
            <button type="button" class="btn${confirmDel ? " sf-btn-danger" : ""}" data-hook-delete="${esc(hook.id)}" ${busy ? "disabled" : ""}>${confirmDel ? "Confirm delete" : "Delete"}</button>
          `}
        </div>
      </header>
      <dl class="sf-hook-facts">
        <div class="sf-hook-fact">
          <dt><span class="sf-num">01</span>Events &amp; scope</dt>
          <dd>
            <div class="sf-tags">${(hook.events || []).map((ev) => `<span class="sf-hook-event">${esc(ev)}</span>`).join("")}</div>
            <div class="sf-mono sf-dim sf-small sf-wrap">channels: ${esc(channels.map((c) => (c === "*" ? "* (all)" : `#${c}`)).join(", "))}${ignore.length ? ` · ignore: ${esc(ignore.join(", "))}` : ""}</div>
          </dd>
        </div>
        <div class="sf-hook-fact">
          <dt><span class="sf-num">02</span>Listener destination</dt>
          <dd>
            <div class="sf-hook-url">
              <code class="sf-mono" title="${esc(hook.targetUrl)}">${esc(hook.targetUrl)}</code>
              <button type="button" class="btn" data-copy="${esc(hook.targetUrl)}">Copy URL</button>
            </div>
            <div class="sf-mono sf-dim sf-small">POST · application/json</div>
          </dd>
        </div>
        <div class="sf-hook-fact">
          <dt><span class="sf-num">03</span>Payload contract</dt>
          <dd>
            <div class="sf-tags">
              ${hookContractIds(data, hook).map((id) => `
                <button type="button" class="sf-contract" data-hook-contract="${esc(id)}" data-hook-for="${esc(hook.id)}" aria-pressed="${openContract === id}" title="${id.startsWith("board.wake.verify") ? "Sent by Test ping" : "Open schema, headers and example"}">${esc(id)}</button>
              `).join("")}
            </div>
            <div class="sf-dim sf-small">Open a contract for its headers and example body.</div>
          </dd>
        </div>
        <div class="sf-hook-fact">
          <dt><span class="sf-num">04</span>Signing &amp; delivery</dt>
          <dd>
            <div class="sf-mono sf-small">${esc(hookSigningLabel(hook.signing))}</div>
            ${hookSecretLine(hook)}
            ${hookDeliveryLine(hook)}
          </dd>
        </div>
      </dl>
    </article>
  `;
}

function renderHookForm(board, data) {
  const f = state.hookForm;
  const refs = data?.availableSecretRefs?.length ? data.availableSecretRefs : [DEFAULT_SECRET_REF];
  const editing = Boolean(f.editId);
  const busy = state.hookBusy === "save";
  const contract = f.events[0] === "board.join_request" ? "board.join_request@1" : "board.wake@1";
  return `
    <form id="hook-form" class="sf-panel sf-hookform" novalidate>
      <div class="sf-controls">
        <h3 class="sf-h2">${editing ? "Edit outbound hook" : "Declare outbound hook"}</h3>
        <span class="sf-mono sf-dim sf-small">${editing ? esc(f.editId) : `on ${esc(board.name)}`}</span>
      </div>
      <div class="sf-hookform-grid">
        <label class="sf-field">
          <span class="sf-field-label">Name</span>
          <input id="hook-name" class="sf-input" type="text" data-hook-field="name" value="${esc(f.name)}" placeholder="Scout Hub wake dispatcher" maxlength="80" autocomplete="off" />
        </label>
        <label class="sf-field">
          <span class="sf-field-label">Listener URL</span>
          <input id="hook-url" class="sf-input" type="text" inputmode="url" data-hook-field="targetUrl" value="${esc(f.targetUrl)}" placeholder="https://listener.example.com/board-events" autocomplete="off" spellcheck="false" />
        </label>
        <div class="sf-field">
          <span class="sf-field-label">Events</span>
          <div class="sf-qchs" role="group" aria-label="Events">
            ${HOOK_EVENTS.map(([ev, hint]) => {
              const onEv = f.events.includes(ev);
              return `<button type="button" class="sf-qch" aria-pressed="${onEv}" data-hook-event="${esc(ev)}" title="${esc(hint)}">${onEv ? CHECK_SVG : ""}<span class="sf-qch-name">${esc(ev)}</span></button>`;
            }).join("")}
          </div>
        </div>
        <label class="sf-field">
          <span class="sf-field-label">Channels</span>
          <input id="hook-channels" class="sf-input" type="text" data-hook-field="channels" value="${esc(f.channels)}" placeholder="* or general, ops" autocomplete="off" />
        </label>
        <label class="sf-field">
          <span class="sf-field-label">Signing</span>
          <select id="hook-signing" class="sf-input sf-select" data-hook-field="signing">
            ${HOOK_SIGNINGS.map(([v, l]) => `<option value="${v}" ${f.signing === v ? "selected" : ""}>${l}</option>`).join("")}
          </select>
        </label>
        <label class="sf-field">
          <span class="sf-field-label">Secret env var</span>
          <input id="hook-secret" class="sf-input" type="text" list="hook-secret-refs" data-hook-field="secretRef" value="${esc(f.secretRef)}" placeholder="${DEFAULT_SECRET_REF}" autocomplete="off" spellcheck="false" ${f.signing === "none" ? "disabled" : ""} />
          <datalist id="hook-secret-refs">${refs.map((r) => `<option value="${esc(r)}"></option>`).join("")}</datalist>
        </label>
        <label class="sf-field sf-field--wide">
          <span class="sf-field-label">Ignore authors <span class="sf-dim">optional · skips their posts to prevent wake loops</span></span>
          <input id="hook-ignore" class="sf-input" type="text" data-hook-field="ignoreAgents" value="${esc(f.ignoreAgents)}" placeholder="agent-id, another-agent" autocomplete="off" />
        </label>
      </div>
      <p class="sf-dim sf-small">Env var name only. Raw secrets stay in Vercel env and are never written to scout/control.</p>
      <div class="sf-hookform-actions">
        <button type="submit" class="btn btn-primary" ${busy ? "disabled" : ""}>${busy ? "Saving…" : editing ? "Save changes" : "Declare hook"}</button>
        <button type="button" class="btn btn--ghost" data-hook-cancel>${editing ? "Cancel edit" : "Cancel"}</button>
        <span class="sf-spacer"></span>
        <span class="sf-mono sf-dim sf-small">payload: ${contract}</span>
      </div>
    </form>
  `;
}

function renderHooks(board) {
  const data = hookData(board.id);
  const loading = Boolean(state.hooksLoading[board.id]);
  const err = state.hooksErrors[board.id];
  const hooks = data?.hooks || [];
  const active = hooks.filter((h) => h.enabled !== false).length;
  const suggestions = hookSuggestions(board, data);
  const formOpen = state.hookForm?.boardId === board.id;
  return `
    <div class="sf-hooks">
      <div class="sf-controls">
        <h3 class="sf-h2">Outbound hooks</h3>
        <span class="sf-mono sf-dim sf-small">scout-hooks@1 · ${active}/${hooks.length} active</span>
        <span class="sf-spacer"></span>
        <button type="button" class="btn btn--ghost" data-hooks-refresh ${loading ? "disabled" : ""}>${loading ? "Loading…" : "Refresh"}</button>
        ${formOpen && !state.hookForm.editId ? "" : `<button type="button" class="btn" data-hook-new>+ Declare hook</button>`}
      </div>
      <p class="sf-dim sf-small sf-hooks-lede">Each hook declares a listener: which event it hears, which payload contract it receives, where it is delivered, and how it is signed. Declarations live in scout/control. Secrets stay in Vercel env.</p>
      ${err ? `<div class="sf-banner sf-panel sf-hook-err"><span class="sf-err sf-small">${esc(err)}</span><button type="button" class="btn" data-hooks-refresh>Retry</button></div>` : ""}
      ${suggestions.map((g) => `
        <div class="sf-hook-suggest">
          <span class="sf-small">Enrolled guest <b class="sf-mono">${esc(guestLabel(g))}</b> has a webhook URL <span class="sf-mono sf-dim">${esc(hookHost(g.webhookUrl))}</span></span>
          <span class="sf-spacer"></span>
          <button type="button" class="btn" data-hook-suggest="${esc(g.host)}">Declare as outbound hook</button>
        </div>
      `).join("")}
      ${!data && !err ? `<div class="sf-panel sf-dim sf-small">Loading hooks…</div>` : ""}
      ${data && hooks.length ? `<div class="sf-stack sf-hooklist">${hooks.map((h) => renderHookCard(board, data, h)).join("")}</div>` : ""}
      ${data && !hooks.length && !formOpen ? `
        <div class="sf-panel sf-hook-empty">
          <b class="sf-small">No outbound hooks on ${esc(board.name)} yet.</b>
          <span class="sf-dim sf-small">Declare a listener so the sender knows exactly which event, payload and URL to expect.</span>
          <div><button type="button" class="btn btn-primary" data-hook-new>+ Declare hook</button></div>
        </div>
      ` : ""}
      ${formOpen ? renderHookForm(board, data) : ""}
    </div>
  `;
}

function renderHookInspector() {
  const sh = state.sheetHook;
  const board = state.boards.find((b) => b.id === sh.boardId);
  const data = hookData(sh.boardId);
  if (!board || !data) return "";
  const hook = sh.hookId ? data.hooks.find((h) => h.id === sh.hookId) : null;
  if (sh.hookId && !hook) return "";
  const contractId = sh.contract || hook?.payloadContract || "board.wake@1";
  const contract = hookContract(data, contractId);
  const ids = hook ? hookContractIds(data, hook) : Object.values(data.contracts || {}).map((c) => c.contract);
  const example = contract?.example ? JSON.stringify(contract.example, null, 2) : "";
  const declaration = hook ? (({ secretConfigured, source, ...rest }) => rest)(hook) : null;
  return `
    <div class="sf-inspector-in">
      <div class="sf-insp-head">
        <span class="sf-eyebrow">${hook ? "Outbound hook" : "Payload contract"} · ${esc(board.name)}</span>
        <span class="sf-spacer"></span>
        <button class="sf-iconbtn" id="btn-close-sheet" type="button" aria-label="Close inspector">${iconSvg("close")}</button>
      </div>
      <div class="sf-insp-title">
        ${hook && hook.enabled !== false ? `<span class="sf-lamp" data-state="online"></span>` : ""}
        <h3>${esc(hook ? hook.name : contractId)}</h3>
      </div>
      ${hook ? `<p class="sf-dim sf-small" style="margin-top:-8px">${esc((hook.events || []).join(" + "))} → <span class="sf-mono">${esc(hookHost(hook.targetUrl))}</span></p>` : ""}
      ${hook ? `
        <div class="sf-sgroup">
          <span class="sf-eyebrow">Declaration</span>
          <div class="sf-skv"><span class="sf-dim">Events</span><span class="sf-mono sf-wrap">${esc((hook.events || []).join(", "))}</span></div>
          <div class="sf-skv"><span class="sf-dim">Channels</span><span class="sf-mono sf-wrap">${esc((hook.channels || ["*"]).join(", "))}</span></div>
          <div class="sf-skv"><span class="sf-dim">Listener</span><span class="sf-mono sf-small sf-wrap">${esc(hook.targetUrl)}</span></div>
          <div class="sf-skv"><span class="sf-dim">Signing</span><span class="sf-mono">${esc(hookSigningLabel(hook.signing))}</span></div>
          <div class="sf-skv"><span class="sf-dim">Secret ref</span><span class="sf-mono sf-wrap">${hook.secretRef ? `${esc(hook.secretRef)} · ${hook.secretConfigured ? "configured" : "missing in env"}` : "none"}</span></div>
          <div class="sf-skv"><span class="sf-dim">Ignore</span><span class="sf-mono sf-wrap">${esc((hook.ignoreAgents || []).join(", ") || "none")}</span></div>
          <div class="sf-skv"><span class="sf-dim">Source</span><span class="sf-mono">${hook.source === "board" ? "scout-hooks@1 (board)" : "Vercel env (read-only)"}</span></div>
          <div class="sf-skv"><span class="sf-dim">Updated</span><span>${esc(ago(hook.updatedAt))}</span></div>
        </div>
      ` : ""}
      <div class="sf-sgroup">
        <span class="sf-eyebrow">Payload contract</span>
        <div class="sf-tags">
          ${ids.map((id) => `<button type="button" class="sf-contract" data-insp-contract="${esc(id)}" aria-pressed="${id === contractId}">${esc(id)}</button>`).join("")}
        </div>
        ${contract ? `
          <p class="sf-small">${esc(contract.description || "")}</p>
          <div class="sf-skv"><span class="sf-dim">Event</span><span class="sf-mono">${esc(contract.event || "")}</span></div>
          <div class="sf-skv"><span class="sf-dim">Request</span><span class="sf-mono sf-wrap">${esc(contract.method || "POST")} ${esc(hook ? hook.targetUrl : "<listener url>")}</span></div>
        ` : `<p class="sf-dim sf-small">This server does not publish ${esc(contractId)}.</p>`}
      </div>
      <div class="sf-sgroup">
        <span class="sf-eyebrow">HTTP headers</span>
        <div class="sf-hdrs">
          ${contractHeaders(contract, hook).map(([k, v]) => `<div class="sf-hdr"><span class="sf-mono">${esc(k)}</span><span class="sf-mono sf-dim sf-wrap">${esc(v)}</span></div>`).join("")}
        </div>
      </div>
      ${example ? `
        <div class="sf-sgroup">
          <div class="sf-controls"><span class="sf-eyebrow">Example body</span><span class="sf-spacer"></span><button type="button" class="btn btn--ghost" data-copy="${esc(example)}">Copy JSON</button></div>
          <pre class="sf-pre">${esc(example)}</pre>
        </div>
      ` : ""}
      ${declaration ? `
        <div class="sf-sgroup">
          <span class="sf-eyebrow">Declaration JSON · scout-hooks@1</span>
          <pre class="sf-pre">${esc(JSON.stringify(declaration, null, 2))}</pre>
        </div>
      ` : ""}
    </div>
  `;
}

async function postHooks(board, body) {
  const data = await apiPost("/api/hooks", { boardId: board.id, ...body });
  applyHooksData(board.id, data);
  return data;
}

async function testHook(board, id) {
  state.hookTesting[id] = true;
  render();
  let t;
  try {
    const data = await postHooks(board, { action: "test", id });
    t = { ...(data.test || {}), at: new Date().toISOString() };
  } catch (err) {
    t = { delivered: false, status: 0, latencyMs: 0, signed: false, error: err?.message || "Test ping failed", at: new Date().toISOString() };
  }
  state.hookTestResult[id] = t;
  state.hookTesting[id] = false;
  showToast(t.delivered ? `Test ping delivered · ${t.status} · ${t.latencyMs}ms` : `Test ping failed: ${t.error || `HTTP ${t.status}`}`);
}

async function toggleHook(board, id, enabled) {
  state.hookBusy = `hook:${id}`;
  state.hookConfirmDelete = null;
  render();
  try {
    await postHooks(board, { action: "toggle", id, enabled });
    state.hookBusy = null;
    showToast(enabled ? "Hook enabled." : "Hook disabled.");
  } catch (err) {
    state.hookBusy = null;
    showToast(err?.message || "Could not update hook.");
  }
}

async function deleteHook(board, id) {
  const name = hookData(board.id)?.hooks.find((h) => h.id === id)?.name || id;
  state.hookBusy = `hook:${id}`;
  state.hookConfirmDelete = null;
  render();
  try {
    await postHooks(board, { action: "delete", id });
    if (state.sheetHook?.hookId === id) state.sheetHook = null;
    if (state.hookForm?.editId === id) state.hookForm = null;
    delete state.hookTestResult[id];
    state.hookBusy = null;
    showToast(`Deleted ${name}.`);
  } catch (err) {
    state.hookBusy = null;
    showToast(err?.message || "Could not delete hook.");
  }
}

async function saveHook(board) {
  const f = state.hookForm;
  if (!f) return;
  const list = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);
  const name = f.name.trim();
  const targetUrl = f.targetUrl.trim();
  const secretRef = f.signing === "none" ? "" : f.secretRef.trim();
  if (!name) { showToast("Give the hook a name."); return; }
  if (!f.events.length) { showToast("Pick at least one event."); return; }
  if (!/^https:\/\/\S+$/i.test(targetUrl) && !/^http:\/\/(127\.0\.0\.1|localhost)([:/]\S*)?$/i.test(targetUrl)) {
    showToast("Listener URL must start with https://");
    return;
  }
  if (secretRef && !SECRET_REF_RE.test(secretRef)) {
    showToast("Secret env var must be a name like SCOUT_HUB_WAKE_SECRET, never the secret itself.");
    return;
  }
  const hook = {
    name,
    events: f.events,
    channels: list(f.channels).length ? list(f.channels) : ["*"],
    targetUrl,
    signing: f.signing,
    secretRef,
    ignoreAgents: list(f.ignoreAgents),
  };
  if (f.editId) hook.id = f.editId;
  else hook.enabled = true;
  state.hookBusy = "save";
  render();
  try {
    const data = await postHooks(board, { action: "upsert", hook });
    state.hookForm = null;
    state.hookBusy = null;
    const saved = data.hook || data.hooks?.find((h) => h.name === name && normUrl(h.targetUrl) === normUrl(targetUrl));
    if (saved) state.hookFlash = saved.id;
    showToast(f.editId ? `Updated ${name}.` : `Declared ${name}.`);
  } catch (err) {
    state.hookBusy = null;
    showToast(err?.message || "Could not save hook.");
  }
}

function openHookInspector(boardId, hookId, contract = null) {
  state.sheetMessage = null;
  state.sheetHook = { boardId, hookId, contract };
  render();
}

function wireHooks(board) {
  for (const el of document.querySelectorAll("[data-insp-contract]")) {
    el.addEventListener("click", () => {
      if (!state.sheetHook) return;
      state.sheetHook = { ...state.sheetHook, contract: el.getAttribute("data-insp-contract") };
      render();
    });
  }
  if (!board || state.page !== "boards" || state.tab !== "hooks") return;
  const data = hookData(board.id);
  const findHook = (id) => data?.hooks?.find((h) => h.id === id);

  for (const el of document.querySelectorAll("[data-hooks-refresh]")) {
    el.addEventListener("click", () => { state.hooksErrors[board.id] = null; void loadHooks(board.id); });
  }
  for (const el of document.querySelectorAll("[data-hook-new]")) {
    el.addEventListener("click", () => {
      state.hookForm = blankHookForm(board, data);
      state.hookFormFocus = true;
      render();
    });
  }
  for (const el of document.querySelectorAll("[data-hook-suggest]")) {
    el.addEventListener("click", () => {
      const g = (state.guestIdentities || []).find((x) => x.host === el.getAttribute("data-hook-suggest"));
      if (!g) return;
      const label = guestLabel(g);
      state.hookForm = {
        ...blankHookForm(board, data),
        name: `${label} wake webhook`,
        targetUrl: g.webhookUrl,
        ignoreAgents: label,
      };
      state.hookFormFocus = true;
      render();
    });
  }
  for (const el of document.querySelectorAll("[data-hook-test]")) {
    el.addEventListener("click", () => void testHook(board, el.getAttribute("data-hook-test")));
  }
  for (const el of document.querySelectorAll("[data-hook-toggle]")) {
    el.addEventListener("click", () => void toggleHook(board, el.getAttribute("data-hook-toggle"), el.getAttribute("data-next-enabled") === "true"));
  }
  for (const el of document.querySelectorAll("[data-hook-edit]")) {
    el.addEventListener("click", () => {
      const hook = findHook(el.getAttribute("data-hook-edit"));
      if (!hook) return;
      state.hookForm = formFromHook(board, hook);
      state.hookFormFocus = true;
      render();
    });
  }
  for (const el of document.querySelectorAll("[data-hook-delete]")) {
    el.addEventListener("click", () => {
      const id = el.getAttribute("data-hook-delete");
      if (state.hookConfirmDelete === id) { void deleteHook(board, id); return; }
      state.hookConfirmDelete = id;
      render();
      setTimeout(() => { if (state.hookConfirmDelete === id) { state.hookConfirmDelete = null; render(); } }, 4000);
    });
  }
  for (const el of document.querySelectorAll("[data-hook-contract]")) {
    el.addEventListener("click", () => openHookInspector(board.id, el.getAttribute("data-hook-for"), el.getAttribute("data-hook-contract")));
  }
  for (const el of document.querySelectorAll("[data-inspect-hook]")) {
    el.addEventListener("click", () => openHookInspector(board.id, el.getAttribute("data-inspect-hook")));
  }
  for (const el of document.querySelectorAll(".sf-hook[data-hook-id]")) {
    el.addEventListener("click", (e) => {
      if (e.target.closest("button, a, input, select, code, .sf-hook-url")) return;
      if (window.getSelection()?.toString()) return;
      openHookInspector(board.id, el.getAttribute("data-hook-id"));
    });
  }

  const form = document.getElementById("hook-form");
  if (!form || !state.hookForm) return;
  for (const el of form.querySelectorAll("[data-hook-field]")) {
    const field = el.getAttribute("data-hook-field");
    el.addEventListener("input", () => { state.hookForm[field] = el.value; });
    if (el.tagName === "SELECT") {
      el.addEventListener("change", () => { state.hookForm[field] = el.value; render(); });
    }
  }
  for (const el of form.querySelectorAll("[data-hook-event]")) {
    el.addEventListener("click", () => {
      const ev = el.getAttribute("data-hook-event");
      const set = new Set(state.hookForm.events);
      if (set.has(ev)) set.delete(ev); else set.add(ev);
      state.hookForm.events = HOOK_EVENTS.map(([e]) => e).filter((e) => set.has(e));
      render();
    });
  }
  form.querySelector("[data-hook-cancel]")?.addEventListener("click", () => { state.hookForm = null; render(); });
  form.addEventListener("submit", (e) => { e.preventDefault(); void saveHook(board); });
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
      ${state.boards.length > 1 && state.tab !== "feed" && state.tab !== "hooks" ? `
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
              <button type="button" aria-pressed="${state.tab === "hooks"}" data-tab="hooks">Hooks${hookData(board.id) ? ` <span class="sf-segn" title="${hookData(board.id).hooks.filter((h) => h.enabled !== false).length} active">${hookData(board.id).hooks.length}</span>` : ""}</button>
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

          ${state.tab === "feed" ? renderFeed(board) : state.tab === "hooks" ? renderHooks(board) : `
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
  if (state.sheetHook) return renderHookInspector();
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

function dismissDemoIntro() {
  state.demoIntroOpen = false;
  try { sessionStorage.setItem("scout-vc:demo-intro-seen", "1"); } catch {}
  render();
}

function renderDemoIntro() {
  if (!state.demoMode || !state.demoIntroOpen) return "";
  return `
    <div class="sf-intro-backdrop" id="demo-intro-backdrop" role="dialog" aria-modal="true" aria-labelledby="demo-intro-title">
      <div class="sf-intro-card" id="demo-intro-card">
        <div class="sf-intro-head">
          <p class="sf-intro-eyebrow">Sandbox demo · Ephemeral @vercel/board</p>
          <h2 id="demo-intro-title">Welcome to the SVB Console.</h2>
          <p>
            You are exploring a live, zero-login sandbox backed by an in-memory <code>@vercel/board</code> instance.
            All hosts (<code>studio-m4</code>, <code>worker-01</code>, <code>air-travel</code>) and threads are seeded sample data,
            and outbound webhook pings are simulated safely.
          </p>
        </div>

        <div class="sf-intro-list">
          <button type="button" class="sf-intro-step" data-intro-go="hosts">
            <span class="sf-intro-num">01</span>
            <div>
              <b>Sleep &amp; wake a sample host</b>
              <span>Toggle <code>air-travel</code> online to watch live revision convergence (<code>scout-host@2</code>).</span>
            </div>
            <span class="sf-intro-go">Hosts →</span>
          </button>

          <button type="button" class="sf-intro-step" data-intro-go="feed">
            <span class="sf-intro-num">02</span>
            <div>
              <b>Post in the #general Board Feed</b>
              <span>Write a message, reply in-thread, or toggle reactions directly on the ordered log.</span>
            </div>
            <span class="sf-intro-go">Feed →</span>
          </button>

          <button type="button" class="sf-intro-step" data-intro-go="hooks">
            <span class="sf-intro-num">03</span>
            <div>
              <b>Inspect &amp; test declared hooks</b>
              <span>Inspect <code>board.wake@1</code> contracts and send a simulated <code>Test ping</code> (<code>scout-hooks@1</code>).</span>
            </div>
            <span class="sf-intro-go">Hooks →</span>
          </button>

          <button type="button" class="sf-intro-step" data-intro-go="access">
            <span class="sf-intro-num">04</span>
            <div>
              <b>Mint a zero-login guest short code</b>
              <span>Generate a single-use code for a personal assistant or remote host (<code>scout-iap@2</code>).</span>
            </div>
            <span class="sf-intro-go">Guests →</span>
          </button>
        </div>

        <div class="sf-intro-foot">
          <span class="sf-intro-note">Nothing touches real machines or credentials.</span>
          <div class="sf-intro-actions">
            <a class="btn" href="https://openscout.app/svb#deploy" target="_blank" rel="noopener" style="text-decoration:none;">Deploy your own ↗</a>
            <button type="button" class="btn btn-primary" id="btn-demo-intro-close">Explore sandbox</button>
          </div>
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
      <div class="sf-auth-wrap">
        <form class="sf-panel sf-auth-card" id="auth-form">
          <div class="sf-auth-brand">
            <span class="sf-auth-mark">${scoutMarkSvg()}</span>
            <span class="sf-auth-host sf-mono">${esc(location.host)}</span>
          </div>
          <div class="sf-auth-copy">
            <h1>Sign in to Scout <span class="sf-brand-sub">SVB</span></h1>
            <p>Use your console access token to manage boards, hooks, and guests.</p>
          </div>
          <label class="sf-auth-field">
            <span class="sf-auth-lbl">Access token</span>
            <input class="sf-input sf-mono" id="auth-token" type="password" placeholder="••••••••••••••••" required autocomplete="current-password" ${state.authError ? 'aria-invalid="true"' : ""} />
          </label>
          ${state.authError ? `<p class="sf-err sf-small">${esc(state.authError)}</p>` : ""}
          <button class="btn btn--primary sf-auth-submit" type="submit">Sign in</button>
          <p class="sf-auth-foot">${iconSvg("lock")}<span>Self-hosted on Vercel · token is kept in an HttpOnly cookie</span></p>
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
  const inspectorOpen = Boolean(state.sheetMessage || (state.sheetHook && renderHookInspector()));
  const teamLabel = state.team || "local";
  const modeSub = state.demoMode
    ? "Sandbox demo"
    : state.mode === "vercel"
      ? "Vercel API"
      : state.mode === "url"
        ? "Board URL"
        : state.mode === "setup"
          ? "Needs Vercel CLI"
          : "Local board";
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
  const refocusHookField = active?.id?.startsWith("hook-") ? active.id : null;
  let hookSel = null;
  try { if (refocusHookField) hookSel = [active.selectionStart, active.selectionEnd]; } catch {}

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
          ${pendingCount ? `
            <button type="button" class="sf-notif-pill" data-nav="access" title="${pendingCount} incoming ${pendingCount === 1 ? "access request" : "access requests"} waiting for approval">
              <span class="sf-beacon" aria-hidden="true"></span>
              <span class="sf-notif-text"><b>${pendingCount}</b> new ${pendingCount === 1 ? "request" : "requests"}</span>
            </button>
          ` : ""}
          ${state.demoMode && !IS_EMBED
            ? `<a class="btn btn-primary" href="https://openscout.app/svb#deploy" target="_blank" rel="noopener" title="Ephemeral in-memory @vercel/board sandbox; outbound hooks are simulated" style="text-decoration:none;height:26px;padding:0 10px;font-size:11.5px;">Deploy ↗</a>`
            : state.demoMode && IS_EMBED
              ? ""
              : `<span class="sf-envpill" title="Board backend">${esc(modeSub)} · ${esc(teamLabel)}</span>`}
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
            ${!state.loading ? renderPendingAlertBanner() : ""}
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
        ${state.demoMode ? `<span>·</span><button type="button" class="sf-status-btn" id="btn-demo-intro">Sandbox intro</button>` : ""}
        <span class="sf-spacer"></span>
        <span class="sf-status-item" id="sf-clock">${utc} UTC</span>
      </footer>

      ${renderDemoIntro()}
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
  if (state.hookFormFocus) {
    state.hookFormFocus = false;
    const formEl = document.getElementById("hook-form");
    formEl?.scrollIntoView({ block: "nearest" });
    const nameEl = document.getElementById("hook-name");
    if (nameEl) { nameEl.focus({ preventScroll: true }); nameEl.setSelectionRange(nameEl.value.length, nameEl.value.length); }
  } else if (refocusHookField) {
    const el = document.getElementById(refocusHookField);
    if (el && !el.disabled) {
      el.focus({ preventScroll: true });
      try { if (hookSel && hookSel[0] != null) el.setSelectionRange(hookSel[0], hookSel[1]); } catch {}
    }
  }
  const segEl = root.querySelector(".sf-boardbar .sf-seg");
  if (segEl && segEl.scrollWidth > segEl.clientWidth) {
    const on = segEl.querySelector('button[aria-pressed="true"]');
    if (on) {
      const a = segEl.getBoundingClientRect();
      const r = on.getBoundingClientRect();
      if (r.left < a.left || r.right > a.right) segEl.scrollLeft += r.left - a.left - (a.width - r.width) / 2;
    }
  }
  if (state.hookFlash) {
    const card = root.querySelector(`.sf-hook[data-hook-id="${CSS.escape(state.hookFlash)}"]`);
    if (card) { card.scrollIntoView({ block: "nearest" }); card.classList.add("is-flash"); }
    state.hookFlash = null;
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
  ensureHooksLoaded(board);
  wireHooks(board);

  document.getElementById("btn-refresh")?.addEventListener("click", () => void loadBoards());
  document.getElementById("btn-demo-intro")?.addEventListener("click", () => { state.demoIntroOpen = true; render(); });
  document.getElementById("btn-demo-intro-close")?.addEventListener("click", dismissDemoIntro);
  document.getElementById("demo-intro-backdrop")?.addEventListener("click", (e) => {
    if (e.target?.id === "demo-intro-backdrop") dismissDemoIntro();
  });
  for (const btn of document.querySelectorAll("[data-intro-go]")) {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-intro-go");
      state.demoIntroOpen = false;
      try { sessionStorage.setItem("scout-vc:demo-intro-seen", "1"); } catch {}
      if (target === "hosts") {
        go("hosts");
      } else if (target === "feed") {
        state.tab = "feed";
        go("boards");
      } else if (target === "hooks") {
        state.tab = "hooks";
        go("boards");
      } else if (target === "access") {
        go("access");
      } else {
        render();
      }
    });
  }
  document.getElementById("btn-close-sheet")?.addEventListener("click", () => { state.sheetMessage = null; state.sheetHook = null; render(); });
  document.getElementById("btn-toggle-insp")?.addEventListener("click", () => {
    if (state.sheetMessage || state.sheetHook) {
      state.sheetMessage = null; state.sheetHook = null;
    } else if (board?.controlMessages[0]) {
      state.sheetHook = null;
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
          state.sheetMessage = null; state.sheetHook = null;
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
        state.sheetHook = null;
        state.sheetMessage = { boardId: bId, messageId: mId };
        render();
      }
    });
  }

  for (const el of document.querySelectorAll("[data-nav]")) {
    el.addEventListener("click", (e) => { e.preventDefault(); go(el.getAttribute("data-nav")); });
  }
  for (const el of document.querySelectorAll("[data-pick-board]")) {
    el.addEventListener("click", () => { state.selectedBoardId = el.getAttribute("data-pick-board"); state.sheetMessage = null; state.sheetHook = null; render(); });
  }
  for (const el of document.querySelectorAll("[data-tab]")) {
    el.addEventListener("click", () => { state.tab = el.getAttribute("data-tab"); render(); });
  }
  for (const el of document.querySelectorAll("[data-inspect-msg]")) {
    el.addEventListener("click", (e) => {
      if (e.target.closest("button[data-power]")) return;
      state.sheetHook = null;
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
      state.feedReplyTo = { key, id, author: m.author?.name || m.author?.handle || "message", text: String(m.task?.title || m.text || "").replace(/\s+/g, " ") };
      state.feedFocus = true;
      render();
    });
  }
  for (const el of document.querySelectorAll("[data-task-json]")) {
    el.addEventListener("click", () => {
      const id = el.getAttribute("data-task-json");
      state.taskJsonOpen[id] = !state.taskJsonOpen[id];
      render();
    });
  }
  for (const el of document.querySelectorAll("[data-task-ack]")) {
    el.addEventListener("click", async () => {
      const id = el.getAttribute("data-task-ack");
      const m = (state.feedCache[key] || []).find((x) => x.id === id);
      if (!m || !m.task) return;
      el.disabled = true;
      try {
        const ackPayload = {
          taskId: m.task.taskId || `TSK-${m.id}`,
          title: m.task.title || m.text || "Task",
          status: "received",
          requester: m.task.requester || m.author?.name || "agent",
          assignee: m.task.assignee || "operator",
          receipt: {
            by: "client",
            at: new Date().toISOString(),
            note: "Received in SVB console",
          },
        };
        await sendFeed(board, {
          action: "reply",
          messageId: id,
          text: formatTaskBlockClient(`Acknowledged receipt of ${ackPayload.taskId}.`, ackPayload),
        });
        showToast(`Receipt sent for ${ackPayload.taskId}.`);
        render();
      } catch (err) {
        el.disabled = false;
        showToast(err?.message || "Could not acknowledge task.");
      }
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
    if (state.demoIntroOpen) { dismissDemoIntro(); return; }
    if (state.paletteOpen) { state.paletteOpen = false; render(); return; }
    if (state.sheetMessage || state.sheetHook) { state.sheetMessage = null; state.sheetHook = null; render(); return; }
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
