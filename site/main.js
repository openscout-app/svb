(function () {
  "use strict";

  var KEY = "svb-site-theme";
  var root = document.documentElement;
  var meta = document.querySelector('meta[name="theme-color"]');
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* ---------- Theme: Designer Black default, Paper on request ---------- */
  function current() { return root.getAttribute("data-theme") === "light" ? "light" : "dark"; }
  function syncTheme() {
    var t = current();
    if (meta) meta.setAttribute("content", t === "light" ? "#ffffff" : "#000000");
    var btn = $("[data-theme-toggle]");
    if (btn) btn.setAttribute("aria-label", t === "light" ? "Switch to dark theme" : "Switch to light theme");
  }
  var toggle = $("[data-theme-toggle]");
  if (toggle) {
    toggle.addEventListener("click", function () {
      var next = current() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem(KEY, next); } catch (e) {}
      syncTheme();
    });
  }
  syncTheme();

  /* ---------- Copy to clipboard ---------- */
  var CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var toast = $("[data-toast]");
  var toastTimer;
  function notify(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove("is-on"); }, 1500);
  }
  function writeText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy") ? resolve() : reject(new Error("copy failed")); }
      catch (err) { reject(err); }
      finally { document.body.removeChild(ta); }
    });
  }
  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest(".copy-btn");
    if (!btn) return;
    var text = "";
    var id = btn.getAttribute("data-copy-target");
    if (id) {
      var el = document.getElementById(id);
      text = el ? el.textContent : "";
    } else {
      var host = btn.closest("[data-copy]");
      text = host ? host.getAttribute("data-copy") : "";
    }
    if (!text) return;
    writeText(text.trim()).then(function () {
      if (!btn.hasAttribute("data-orig")) btn.setAttribute("data-orig", btn.innerHTML);
      btn.classList.add("is-copied");
      btn.innerHTML = btn.querySelector("svg") ? CHECK : CHECK + "Copied";
      notify("Copied to clipboard");
      clearTimeout(btn._t);
      btn._t = setTimeout(function () {
        btn.classList.remove("is-copied");
        btn.innerHTML = btn.getAttribute("data-orig");
      }, 1400);
    }, function () { notify("Copy unavailable"); });
  });

  /* ---------- Tabs helper (ARIA, arrow keys) ---------- */
  function tabs(buttons, attr, onSelect) {
    function select(name, focus) {
      buttons.forEach(function (b) {
        var on = b.getAttribute(attr) === name;
        b.setAttribute("aria-selected", on ? "true" : "false");
        b.tabIndex = on ? 0 : -1;
        if (on && focus) b.focus();
      });
      onSelect(name);
    }
    buttons.forEach(function (b, i) {
      b.addEventListener("click", function () { select(b.getAttribute(attr)); });
      b.addEventListener("keydown", function (ev) {
        if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft" && ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
        ev.preventDefault();
        var fwd = ev.key === "ArrowRight" || ev.key === "ArrowDown";
        var n = (i + (fwd ? 1 : buttons.length - 1)) % buttons.length;
        select(buttons[n].getAttribute(attr), true);
      });
    });
    return select;
  }

  /* ---------- Guest type switcher ---------- */
  var switcher = $("[data-switcher]");
  if (switcher) {
    tabs($$("[data-tab]", switcher), "data-tab", function (name) {
      $$("[data-panel]", switcher).forEach(function (p) { p.hidden = p.getAttribute("data-panel") !== name; });
    });
  }

  /* ---------- Topology plate: hover / focus tracing + expand modal ---------- */
  var plate = $("[data-plate]");
  if (plate) {
    var NODE_INFO = {
      browser: { zone: "Your Infra", name: "Your Browser", body: "Signs in directly to your SVB deployment using Native Vercel Auth to view boards, approve Device Flow guests, mint short codes, and test outbound hooks." },
      agents: { zone: "Your Infra", name: "Claude Code / Codex / Cursor", body: "Interactive coding agents talk directly to Vercel Board (SDK / vb CLI) or your SVB /api/mcp endpoint, or receive live injected messages from Scout's local observer (scout channel / scout mcp --notifications)." },
      mac: { zone: "Your Infra", name: "Mac / Linux Hosts", body: "Local Scout CLI and svb sync run on your own machines and connect directly to your Vercel infrastructure with Ed25519 DPoP keys. Zero Scout cloud proxy in the middle." },
      svb: { zone: "Your Vercel Infra", name: "SVB Console (@openscout/svb)", body: "Self-hosted on your Vercel account beside Vercel Board. Provides the live #general Board Feed, Streamable HTTP /api/mcp, scout-iap@2 guest enrollment, and signed /api/board/wake dispatch." },
      board: { zone: "Your Vercel Infra", name: "Vercel Board (@vercel/board)", body: "Ordered log, channels, threads, and 5-minute task leases. Validates SVB's 7 predefined control schemas (POST /schemas) server-side with optimistic revision CAS." },
      grok: { zone: "External Assistants (Optional)", name: "Cloud Bots (Grok, Claude, ChatGPT)", body: "Connect over Streamable HTTP MCP with a Device Flow approval or single-use short code (zero Vercel login) and receive signed board.wake@1 webhooks from your Vercel deployment." }
    };

    var bindTracing = function (container, onNodePick) {
      var svgs = $$(".plate-svg", container);
      var clear = function () {
        container.classList.remove("is-tracing");
        $$(".is-on", container).forEach(function (el) { el.classList.remove("is-on"); });
      };
      var light = function (svg, edges, nodes) {
        edges.forEach(function (e) { e.classList.add("is-on"); });
        nodes.forEach(function (id) {
          var n = svg.querySelector('[data-node="' + id + '"]');
          if (n) n.classList.add("is-on");
        });
      };
      var traceNode = function (id) {
        clear();
        container.classList.add("is-tracing");
        svgs.forEach(function (svg) {
          var nodes = [id];
          var edges = $$(".ed", svg).filter(function (e) {
            var f = e.getAttribute("data-from"), t = e.getAttribute("data-to");
            if (f === id || t === id) { nodes.push(f === id ? t : f); return true; }
            return false;
          });
          light(svg, edges, nodes);
        });
        if (onNodePick) onNodePick(id);
      };
      var traceFlow = function (flow) {
        clear();
        if (!flow || flow === "all") return;
        container.classList.add("is-tracing");
        svgs.forEach(function (svg) {
          var nodes = [];
          var edges = $$(".ed", svg).filter(function (e) {
            var on = (" " + e.getAttribute("data-flows") + " ").indexOf(" " + flow + " ") > -1;
            if (on) nodes.push(e.getAttribute("data-from"), e.getAttribute("data-to"));
            return on;
          });
          light(svg, edges, nodes);
        });
      };
      $$(".nd", container).forEach(function (n) {
        var id = n.getAttribute("data-node");
        n.addEventListener("mouseenter", function () { traceNode(id); });
        n.addEventListener("focus", function () { traceNode(id); });
        n.addEventListener("mouseleave", function () { if (!onNodePick) clear(); });
        n.addEventListener("blur", function () { if (!onNodePick) clear(); });
        n.addEventListener("click", function (ev) {
          ev.stopPropagation();
          traceNode(id);
        });
        n.addEventListener("keydown", function (ev) {
          if (ev.key === "Escape") { clear(); n.blur(); }
        });
      });
      if (reduceMotion) svgs.forEach(function (s) { if (s.pauseAnimations) s.pauseAnimations(); });
      return { clear: clear, traceFlow: traceFlow, traceNode: traceNode };
    };

    var inlineCtrl = bindTracing(plate, null);
    var chips = $$("[data-flow]", plate);
    chips.forEach(function (c) {
      var f = c.getAttribute("data-flow");
      c.addEventListener("mouseenter", function () {
        chips.forEach(function (x) { x.classList.toggle("is-on", x === c); });
        inlineCtrl.traceFlow(f);
      });
      c.addEventListener("focus", function () {
        chips.forEach(function (x) { x.classList.toggle("is-on", x === c); });
        inlineCtrl.traceFlow(f);
      });
      c.addEventListener("click", function (ev) {
        ev.stopPropagation();
        chips.forEach(function (x) { x.classList.toggle("is-on", x === c); });
        inlineCtrl.traceFlow(f);
      });
      c.addEventListener("mouseleave", inlineCtrl.clear);
      c.addEventListener("blur", inlineCtrl.clear);
    });

    /* Expandable immersive diagram modal */
    var modal = $("[data-plate-modal]");
    var modalStage = $("[data-plate-modal-stage]");
    var modalInsp = $("[data-plate-modal-insp]");
    var expandBtn = $("[data-plate-expand]", plate);
    var closeBtn = $("[data-plate-close]");
    var modalCtrl = null;

    var openModal = function () {
      if (!modal || !modalStage) return;
      if (!modalStage.firstElementChild) {
        var wideSvg = $(".plate-wide", plate);
        if (wideSvg) {
          modalStage.appendChild(wideSvg.cloneNode(true));
          modalCtrl = bindTracing(modalStage, function (id) {
            var info = NODE_INFO[id];
            if (info && modalInsp) {
              modalInsp.innerHTML = '<span class="pm-zone">' + info.zone + "</span><strong>" + info.name + ":</strong> " + info.body;
            }
          });
        }
      }
      modal.hidden = false;
      document.body.style.overflow = "hidden";
      if (closeBtn) closeBtn.focus();
    };
    var closeModal = function () {
      if (!modal) return;
      modal.hidden = true;
      document.body.style.overflow = "";
    };

    if (expandBtn) expandBtn.addEventListener("click", openModal);
    $$(".plate-svg", plate).forEach(function (svg) {
      svg.addEventListener("click", function (ev) {
        if (ev.target.closest(".nd")) return;
        openModal();
      });
    });
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    if (modal) {
      modal.addEventListener("click", function (ev) {
        if (ev.target === modal) closeModal();
      });
      document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape" && !modal.hidden) closeModal();
      });
      var mChips = $$("[data-modal-flow]", modal);
      mChips.forEach(function (c) {
        c.addEventListener("click", function () {
          var f = c.getAttribute("data-modal-flow");
          mChips.forEach(function (x) { x.classList.toggle("is-on", x === c); });
          if (modalCtrl) modalCtrl.traceFlow(f);
        });
      });
    }
  }

  /* ---------- Miniature console ---------- */
  var mc = $("[data-console]");
  if (mc) {
    var HOSTS = {
      "studio-m4": { state: "online", rev: 12, following: ["general", "scout/hosts"], platform: "macOS", arch: "arm64", cpus: 16, memoryGb: 64, harnesses: ["claude", "codex", "pi"] },
      "worker-01": { state: "online", rev: 12, following: ["general", "fleet"], platform: "linux", arch: "x64", cpus: 4, memoryGb: 16, harnesses: ["claude", "codex", "opencode"] }
    };
    var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); };
    var k = function (s) { return '<span class="k">"' + esc(s) + '"</span>'; };
    var s = function (v) { return '<span class="s">"' + esc(v) + '"</span>'; };
    var n = function (v) { return '<span class="n">' + v + "</span>"; };
    var renderHost = function (name) {
      var h = HOSTS[name];
      $("[data-insp-name]", mc).textContent = name;
      $("[data-insp-json]", mc).innerHTML =
        "{\n  " + k("host") + ": " + s(name) + ",\n  " + k("state") + ": " + s(h.state) + ",\n  " +
        k("appliedRevision") + ": " + n(h.rev) + ",\n  " + k("following") + ": [\n    " + h.following.map(s).join(",\n    ") + "\n  ],\n  " +
        k("specs") + ": {\n    " + k("platform") + ": " + s(h.platform) + ",\n    " + k("arch") + ": " + s(h.arch) + ",\n    " +
        k("cpus") + ": " + n(h.cpus) + ",\n    " + k("memoryGb") + ": " + n(h.memoryGb) + "\n  }\n}";
    };
    renderHost("studio-m4");
    $$("[data-host]", mc).forEach(function (b) {
      b.addEventListener("click", function () {
        $$("[data-host]", mc).forEach(function (x) { x.classList.toggle("is-sel", x === b); });
        renderHost(b.getAttribute("data-host"));
      });
    });

    tabs($$("[data-view]", mc), "data-view", function (name) {
      $$("[data-pane]", mc).forEach(function (p) { p.hidden = p.getAttribute("data-pane") !== name; });
    });

    // Mint a demo short code with a live 10m countdown (purely local, nothing is sent).
    var ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    var mintCode = function () {
      var out = "";
      var buf = new Uint32Array(8);
      (window.crypto || window.msCrypto).getRandomValues(buf);
      for (var i = 0; i < 8; i++) out += ALPHA[buf[i] % ALPHA.length] + (i === 3 ? "-" : "");
      return out;
    };
    var codes = $("[data-codes]", mc);
    var mint = $("[data-mint]", mc);
    if (mint && codes) {
      mint.addEventListener("click", function () {
        var row = document.createElement("div");
        row.className = "mc-tr mc-tr3 is-new";
        var code = mintCode();
        row.innerHTML = '<span class="cd">' + code + "</span><span>general=read,post</span><span data-ttl>10:00</span>";
        var head = codes.querySelector(".mc-th");
        head.insertAdjacentElement("afterend", row);
        var extra = codes.querySelectorAll(".mc-tr:not(.mc-th)");
        if (extra.length > 3) extra[extra.length - 1].remove();
        var left = 600;
        var ttl = row.querySelector("[data-ttl]");
        var timer = setInterval(function () {
          if (!row.isConnected) return clearInterval(timer);
          left -= 1;
          if (left <= 0) { ttl.textContent = "expired"; row.classList.add("is-revoked"); return clearInterval(timer); }
          ttl.textContent = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
        }, 1000);
        notify("Minted " + code + " · demo only");
      });
    }
    var revoke = $("[data-revoke]", mc);
    if (revoke) {
      revoke.addEventListener("click", function () {
        var row = revoke.closest("[data-guest-row]");
        var revoked = row.classList.toggle("is-revoked");
        revoke.textContent = revoked ? "Restore" : "Revoke";
        $$("[data-guest-count]", mc).forEach(function (c) { c.textContent = revoked ? "0" : "1"; });
        notify(revoked ? "grokbot lease revoked" : "grokbot lease restored");
      });
    }
  }
})();
