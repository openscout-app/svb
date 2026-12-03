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

  /* ---------- Topology plate: hover / focus tracing ---------- */
  var plate = $("[data-plate]");
  if (plate) {
    var svgs = $$(".plate-svg", plate);
    var chips = $$("[data-flow]", plate);
    var clear = function () {
      plate.classList.remove("is-tracing");
      $$(".is-on", plate).forEach(function (el) { el.classList.remove("is-on"); });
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
      plate.classList.add("is-tracing");
      svgs.forEach(function (svg) {
        var nodes = [id];
        var edges = $$(".ed", svg).filter(function (e) {
          var f = e.getAttribute("data-from"), t = e.getAttribute("data-to");
          if (f === id || t === id) { nodes.push(f === id ? t : f); return true; }
          return false;
        });
        light(svg, edges, nodes);
      });
    };
    var traceFlow = function (flow) {
      clear();
      plate.classList.add("is-tracing");
      chips.forEach(function (c) { c.classList.toggle("is-on", c.getAttribute("data-flow") === flow); });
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
    $$(".nd", plate).forEach(function (n) {
      var id = n.getAttribute("data-node");
      n.addEventListener("mouseenter", function () { traceNode(id); });
      n.addEventListener("focus", function () { traceNode(id); });
      n.addEventListener("mouseleave", clear);
      n.addEventListener("blur", clear);
      n.addEventListener("click", function () { traceNode(id); });
      n.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape") { clear(); n.blur(); }
      });
    });
    chips.forEach(function (c) {
      var f = c.getAttribute("data-flow");
      c.addEventListener("mouseenter", function () { traceFlow(f); });
      c.addEventListener("focus", function () { traceFlow(f); });
      c.addEventListener("click", function () { traceFlow(f); });
      c.addEventListener("mouseleave", clear);
      c.addEventListener("blur", clear);
    });
    if (reduceMotion) svgs.forEach(function (s) { if (s.pauseAnimations) s.pauseAnimations(); });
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
