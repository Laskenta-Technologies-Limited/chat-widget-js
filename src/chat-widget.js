/*!
 * chat-widget-js v1.0.0
 * Embeddable website chat widget. No dependencies. MIT License.
 * (c) 2026 Laskenta Technologies Limited, https://laskentatech.pro
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.ChatWidget = api;
    var script = typeof document !== "undefined" && document.currentScript;
    if (script && script.dataset && script.dataset.autoInit !== "false" && (script.dataset.endpoint || script.dataset.faq)) {
      var ready = function () { api.init(api.configFromDataset(script.dataset)); };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
      else ready();
    }
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DEFAULTS = {
    endpoint: "",                 // POST {message, history, session_id} -> {reply} or a text/event-stream
    title: "Chat with us",
    subtitle: "We usually reply in a few minutes",
    greeting: "Hello! How can we help you today?",
    placeholder: "Type your message...",
    accent: "#2563eb",
    position: "right",            // right or left
    theme: "auto",                // auto, light or dark
    whatsapp: "",                 // international number without +, shows a WhatsApp handoff button
    faq: null,                    // [{q: "keywords", a: "answer"}] used offline or when the endpoint fails
    headers: {},
    persist: true,
    maxHistory: 20,
    offlineMessage: "Sorry, I could not reach our assistant. Please try again or contact us on WhatsApp.",
  };

  // ---------------------------------------------------------------- pure helpers (unit tested)
  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /** Very small, safe markdown: **bold**, *italic*, `code`, links and line breaks. Input is escaped first. */
  function renderMarkdown(text) {
    var html = escapeHtml(text);
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    html = html.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
    return html.replace(/\n/g, "<br>");
  }

  function tokenize(text) {
    return String(text).toLowerCase().match(/[a-z0-9]+/g) || [];
  }

  /** Returns the best FAQ answer for a message, or null if no keyword matches.
   *  threshold is the minimum number of matched keywords (default 1). */
  function matchFaq(message, faq, threshold) {
    if (!faq || !faq.length) return null;
    var words = tokenize(message);
    if (!words.length) return null;
    var best = null, bestScore = 0;
    faq.forEach(function (item) {
      var keys = tokenize(item.q);
      if (!keys.length) return;
      var hits = keys.filter(function (k) {
        return words.some(function (w) { return w === k || (k.length > 3 && w.indexOf(k.slice(0, -1)) === 0); });
      }).length;
      // more matched keywords wins; the matched share breaks ties
      var score = hits + hits / keys.length / 10;
      if (score > bestScore) { bestScore = score; best = item; }
    });
    return bestScore >= (threshold || 1) ? best.a : null;
  }

  function parseSSE(buffer) {
    // Splits an event-stream buffer into complete data payloads plus the unfinished remainder.
    var events = [], parts = buffer.split(/\r?\n\r?\n/), rest = parts.pop();
    parts.forEach(function (block) {
      var data = block.split(/\r?\n/).filter(function (l) { return l.indexOf("data:") === 0; })
        .map(function (l) { return l.slice(5).replace(/^ /, ""); }).join("\n");
      if (data) events.push(data);
    });
    return { events: events, rest: rest };
  }

  function configFromDataset(ds) {
    var cfg = {};
    ["endpoint", "title", "subtitle", "greeting", "placeholder", "accent", "position", "theme", "whatsapp"]
      .forEach(function (k) { if (ds[k]) cfg[k] = ds[k]; });
    if (ds.faq) {
      try { cfg.faq = JSON.parse(ds.faq); } catch (e) { /* ignore bad JSON */ }
    }
    return cfg;
  }

  function uid() {
    return "s_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function storageGet(key) {
    try { return JSON.parse(window.localStorage.getItem(key)); } catch (e) { return null; }
  }

  function storageSet(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }

  // ---------------------------------------------------------------- styles
  function css(c) {
    var side = c.position === "left" ? "left" : "right";
    return "" +
      ".cw-root{--cw-accent:" + c.accent + ";--cw-bg:#fff;--cw-text:#0f172a;--cw-muted:#64748b;--cw-bot:#f1f5f9;--cw-line:#e2e8f0;" +
      "position:fixed;bottom:20px;" + side + ":20px;z-index:2147483000;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px}" +
      ".cw-root.cw-dark{--cw-bg:#0f172a;--cw-text:#e2e8f0;--cw-muted:#94a3b8;--cw-bot:#1e293b;--cw-line:#1e293b}" +
      ".cw-bubble{width:58px;height:58px;border-radius:50%;border:none;background:var(--cw-accent);color:#fff;cursor:pointer;" +
      "box-shadow:0 8px 24px rgba(0,0,0,.2);display:flex;align-items:center;justify-content:center;transition:transform .15s}" +
      ".cw-bubble:hover{transform:scale(1.06)}.cw-bubble svg{width:26px;height:26px}" +
      ".cw-panel{position:absolute;bottom:72px;" + side + ":0;width:360px;max-width:calc(100vw - 40px);height:520px;max-height:calc(100vh - 120px);" +
      "background:var(--cw-bg);color:var(--cw-text);border-radius:16px;box-shadow:0 16px 48px rgba(0,0,0,.25);display:none;flex-direction:column;overflow:hidden}" +
      ".cw-open .cw-panel{display:flex}" +
      ".cw-head{background:var(--cw-accent);color:#fff;padding:16px 18px;display:flex;justify-content:space-between;align-items:flex-start}" +
      ".cw-head h2{margin:0;font-size:16px}.cw-head p{margin:4px 0 0;font-size:13px;opacity:.85}" +
      ".cw-close{background:none;border:none;color:#fff;font-size:22px;cursor:pointer;line-height:1}" +
      ".cw-msgs{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px}" +
      ".cw-msg{max-width:82%;padding:10px 13px;border-radius:14px;line-height:1.45;word-wrap:break-word}" +
      ".cw-msg a{color:inherit;text-decoration:underline}.cw-msg code{background:rgba(0,0,0,.08);padding:1px 4px;border-radius:4px}" +
      ".cw-user{align-self:flex-end;background:var(--cw-accent);color:#fff;border-bottom-right-radius:4px}" +
      ".cw-bot{align-self:flex-start;background:var(--cw-bot);border-bottom-left-radius:4px}" +
      ".cw-typing span{display:inline-block;width:7px;height:7px;margin:0 2px;border-radius:50%;background:var(--cw-muted);animation:cw-blink 1.2s infinite}" +
      ".cw-typing span:nth-child(2){animation-delay:.2s}.cw-typing span:nth-child(3){animation-delay:.4s}" +
      "@keyframes cw-blink{0%,80%,100%{opacity:.25}40%{opacity:1}}" +
      ".cw-form{display:flex;gap:8px;padding:12px;border-top:1px solid var(--cw-line)}" +
      ".cw-input{flex:1;border:1px solid var(--cw-line);border-radius:10px;padding:10px 12px;font:inherit;background:var(--cw-bg);color:var(--cw-text);resize:none;max-height:100px}" +
      ".cw-send{border:none;background:var(--cw-accent);color:#fff;border-radius:10px;padding:0 14px;cursor:pointer;font-weight:600}" +
      ".cw-send:disabled{opacity:.5;cursor:default}" +
      ".cw-foot{display:flex;justify-content:space-between;align-items:center;padding:0 14px 10px;font-size:12px;color:var(--cw-muted)}" +
      ".cw-foot a{color:var(--cw-muted)}.cw-wa{color:#16a34a!important;font-weight:600;text-decoration:none}" +
      "@media (max-width:480px){.cw-panel{position:fixed;inset:0;width:100%;max-width:100%;height:100%;max-height:100%;border-radius:0;bottom:0}}";
  }

  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

  // ---------------------------------------------------------------- widget
  function init(options) {
    var c = {};
    Object.keys(DEFAULTS).forEach(function (k) { c[k] = DEFAULTS[k]; });
    Object.keys(options || {}).forEach(function (k) { c[k] = options[k]; });

    var storeKey = "cw:" + (c.endpoint || location.host);
    var saved = c.persist ? storageGet(storeKey) : null;
    var state = { session: (saved && saved.session) || uid(), history: (saved && saved.history) || [], busy: false };

    var style = document.createElement("style");
    style.textContent = css(c);
    document.head.appendChild(style);

    var root = document.createElement("div");
    root.className = "cw-root";
    if (c.theme === "dark" || (c.theme === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
      root.classList.add("cw-dark");
    }
    root.innerHTML =
      '<div class="cw-panel" role="dialog" aria-label="' + escapeHtml(c.title) + '">' +
      '<div class="cw-head"><div><h2>' + escapeHtml(c.title) + "</h2><p>" + escapeHtml(c.subtitle) + "</p></div>" +
      '<button class="cw-close" aria-label="Close chat">&times;</button></div>' +
      '<div class="cw-msgs" aria-live="polite"></div>' +
      '<form class="cw-form"><textarea class="cw-input" rows="1" placeholder="' + escapeHtml(c.placeholder) + '" aria-label="Message"></textarea>' +
      '<button class="cw-send" type="submit">Send</button></form>' +
      '<div class="cw-foot"><a href="#" class="cw-clear">Clear chat</a>' +
      (c.whatsapp ? '<a class="cw-wa" target="_blank" rel="noopener" href="https://wa.me/' + encodeURIComponent(c.whatsapp) + '">Chat on WhatsApp</a>' : "") +
      "</div></div>" +
      '<button class="cw-bubble" aria-label="Open chat">' + ICON + "</button>";
    document.body.appendChild(root);

    var msgs = root.querySelector(".cw-msgs");
    var form = root.querySelector(".cw-form");
    var input = root.querySelector(".cw-input");
    var send = root.querySelector(".cw-send");

    function save() {
      if (c.persist) storageSet(storeKey, { session: state.session, history: state.history.slice(-c.maxHistory) });
    }

    function addBubble(role, text) {
      var el = document.createElement("div");
      el.className = "cw-msg " + (role === "user" ? "cw-user" : "cw-bot");
      el.innerHTML = renderMarkdown(text);
      msgs.appendChild(el);
      msgs.scrollTop = msgs.scrollHeight;
      return el;
    }

    function renderAll() {
      msgs.innerHTML = "";
      addBubble("assistant", c.greeting);
      state.history.forEach(function (m) { addBubble(m.role, m.content); });
    }

    function setOpen(open) {
      root.classList.toggle("cw-open", open);
      if (open) setTimeout(function () { input.focus(); }, 50);
    }

    async function ask(message) {
      if (!c.endpoint) {
        return matchFaq(message, c.faq) || c.offlineMessage;
      }
      var headers = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
      Object.keys(c.headers).forEach(function (k) { headers[k] = c.headers[k]; });
      var res = await fetch(c.endpoint, {
        method: "POST",
        headers: headers,
        body: JSON.stringify({ message: message, history: state.history.slice(-c.maxHistory), session_id: state.session, page: location.href }),
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      var type = res.headers.get("content-type") || "";
      if (type.indexOf("text/event-stream") !== -1 && res.body && res.body.getReader) {
        return { stream: res.body.getReader() };
      }
      var data = await res.json();
      return data.reply || data.message || data.answer || "";
    }

    async function onSubmit(e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text || state.busy) return;
      input.value = "";
      state.busy = true;
      send.disabled = true;
      addBubble("user", text);
      var bubble = addBubble("assistant", "");
      bubble.innerHTML = '<span class="cw-typing"><span></span><span></span><span></span></span>';
      var reply = "";
      try {
        var result = await ask(text);
        if (result && result.stream) {
          var decoder = new TextDecoder(), buffer = "";
          for (;;) {
            var chunk = await result.stream.read();
            if (chunk.done) break;
            var parsed = parseSSE(buffer + decoder.decode(chunk.value, { stream: true }));
            buffer = parsed.rest;
            parsed.events.forEach(function (ev) {
              if (ev === "[DONE]") return;
              try { var j = JSON.parse(ev); reply += j.delta || j.text || j.reply || ""; } catch (err) { reply += ev; }
            });
            bubble.innerHTML = renderMarkdown(reply);
            msgs.scrollTop = msgs.scrollHeight;
          }
        } else {
          reply = result;
        }
      } catch (err) {
        reply = matchFaq(text, c.faq) || c.offlineMessage;
      }
      bubble.innerHTML = renderMarkdown(reply);
      state.history.push({ role: "user", content: text }, { role: "assistant", content: reply });
      save();
      state.busy = false;
      send.disabled = false;
      input.focus();
    }

    root.querySelector(".cw-bubble").addEventListener("click", function () { setOpen(!root.classList.contains("cw-open")); });
    root.querySelector(".cw-close").addEventListener("click", function () { setOpen(false); });
    root.querySelector(".cw-clear").addEventListener("click", function (e) {
      e.preventDefault();
      state.history = [];
      state.session = uid();
      save();
      renderAll();
    });
    form.addEventListener("submit", onSubmit);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : onSubmit(e); }
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") setOpen(false); });

    renderAll();
    return {
      open: function () { setOpen(true); },
      close: function () { setOpen(false); },
      send: function (text) { input.value = text; form.requestSubmit(); },
      destroy: function () { root.remove(); style.remove(); },
    };
  }

  return {
    init: init,
    configFromDataset: configFromDataset,
    escapeHtml: escapeHtml,
    renderMarkdown: renderMarkdown,
    matchFaq: matchFaq,
    parseSSE: parseSSE,
    version: "1.0.0",
  };
});
