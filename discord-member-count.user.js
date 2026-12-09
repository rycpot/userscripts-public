// ==UserScript==
// @name         Discord Member Count
// @namespace    discord-member-count
// @version      1
// @description  Shows the total of all member list groups (e.g. Online + Offline) next to the member list icon in Discord's channel header, even while the member list is hidden.
// @match        https://discord.com/*
// @match        https://*.discord.com/*
// @run-at       document-idle
// @noframes
// @grant        none
// @icon         https://discord.com/favicon.ico
// @downloadURL  https://raw.githubusercontent.com/rycpot/userscripts-public/main/discord-member-count.user.js
// @updateURL    https://raw.githubusercontent.com/rycpot/userscripts-public/main/discord-member-count.user.js
// ==/UserScript==

(() => {
  "use strict";

  const BADGE_ID = "dmc-member-total";
  const BUTTON_SEL =
    '[role="button"][aria-label="Show Member List"],' +
    '[role="button"][aria-label="Hide Member List"]';
  const LIST_SEL = '[role="list"][data-list-id^="members-"]';

  // ---------------------------------------------------------------------
  // Source 1: Discord's own ChannelMemberStore.
  // The member list is virtualized, so on big servers group headers that are
  // scrolled far out of view aren't in the DOM. The store keeps every group
  // with its count, so it is the complete source when we can reach it.
  // ---------------------------------------------------------------------
  let memberStore = null;
  let storeSearched = false;
  let storeListening = false;

  function findMemberStore() {
    if (memberStore || storeSearched) return memberStore;
    const chunk = window.webpackChunkdiscord_app;
    if (!chunk || typeof chunk.push !== "function") return null;
    storeSearched = true;
    let req = null;
    try {
      chunk.push([[Symbol("dmc")], {}, (r) => { req = r; }]);
      chunk.pop();
    } catch (_) { /* ignore */ }
    if (!req || !req.c) return null;

    const isStore = (o) => {
      if (!o || (typeof o !== "object" && typeof o !== "function")) return false;
      try {
        return typeof o.getProps === "function" &&
          typeof o.getName === "function" &&
          o.getName() === "ChannelMemberStore";
      } catch (_) { return false; }
    };

    for (const id in req.c) {
      const exp = req.c[id] && req.c[id].exports;
      if (!exp) continue;
      if (isStore(exp)) { memberStore = exp; break; }
      let keys;
      try { keys = Object.keys(exp); } catch (_) { continue; }
      for (const k of keys) {
        let v;
        try { v = exp[k]; } catch (_) { continue; }
        if (isStore(v)) { memberStore = v; break; }
      }
      if (memberStore) break;
    }
    if (memberStore && !storeListening && typeof memberStore.addChangeListener === "function") {
      memberStore.addChangeListener(schedule);
      storeListening = true;
    }
    return memberStore;
  }

  function routeIds() {
    const m = location.pathname.match(/^\/channels\/(\d+)\/(\d+)/);
    return m ? { guildId: m[1], channelId: m[2] } : null;
  }

  function totalFromStore() {
    const ids = routeIds();
    const store = findMemberStore();
    if (!ids || !store) return null;
    try {
      const props = store.getProps(ids.guildId, ids.channelId);
      const groups = props && props.groups;
      if (!Array.isArray(groups) || groups.length === 0) return null;
      let sum = 0;
      for (const g of groups) {
        const n = Number(g && g.count);
        if (Number.isFinite(n)) sum += n;
      }
      return sum;
    } catch (_) {
      return null;
    }
  }

  // ---------------------------------------------------------------------
  // Source 2 (fallback): the group headers in the member list DOM.
  // Each header is an <h3> holding a visually hidden span such as
  // "Online, 1 member" or "[✅] Verified, 15 members". Counts seen for the
  // current list are remembered, so headers scrolled out of view still count.
  // ---------------------------------------------------------------------
  let domCacheListId = null;
  let domCache = new Map();

  function parseCount(text) {
    // Last number in the text, allowing thousands separators: "1,234 members".
    const m = String(text).match(/(\d[\d.,   ]*)\D*$/);
    if (!m) return null;
    const n = parseInt(m[1].replace(/\D/g, ""), 10);
    return Number.isFinite(n) ? n : null;
  }

  function groupLabel(text) {
    return String(text).replace(/(\d[\d.,   ]*)\D*$/, "").trim();
  }

  function totalFromDom() {
    const list = document.querySelector(LIST_SEL);
    if (!list) return null;
    const listId = list.getAttribute("data-list-id");
    if (listId !== domCacheListId) {
      domCacheListId = listId;
      domCache = new Map();
    }
    const seen = new Map();
    for (const h3 of list.querySelectorAll("h3")) {
      const hidden = h3.querySelector('[class*="hiddenVisually"]');
      const text = (hidden || h3).textContent || "";
      const n = parseCount(text);
      if (n == null) continue;
      seen.set(groupLabel(text) || text, n);
    }
    // If every member row is rendered, the visible headers are the whole
    // list: drop remembered groups that no longer exist (e.g. Online -> 0).
    let seenSum = 0;
    for (const n of seen.values()) seenSum += n;
    const rows = list.querySelectorAll('[role="listitem"]').length;
    if (rows === seenSum) domCache = new Map();
    for (const [k, n] of seen) domCache.set(k, n);
    if (domCache.size === 0) return null;
    let sum = 0;
    for (const n of domCache.values()) sum += n;
    return sum;
  }

  // ---------------------------------------------------------------------
  // Badge next to the member list icon.
  // ---------------------------------------------------------------------
  function ensureStyle() {
    if (document.getElementById(BADGE_ID + "-style")) return;
    const style = document.createElement("style");
    style.id = BADGE_ID + "-style";
    style.textContent = `
      #${BADGE_ID} {
        display: inline-flex;
        align-items: center;
        align-self: center;
        flex: 0 0 auto;
        margin: 0 8px 0 -4px;
        font-size: 14px;
        font-weight: 600;
        line-height: 1;
        white-space: nowrap;
        color: var(--interactive-normal, var(--interactive-icon-default, #b5bac1));
        cursor: pointer;
        user-select: none;
        font-variant-numeric: tabular-nums;
      }
      #${BADGE_ID}:hover { color: var(--interactive-hover, #dbdee1); }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function render() {
    const button = document.querySelector(BUTTON_SEL);
    let badge = document.getElementById(BADGE_ID);

    if (!button || !routeIds()) {
      if (badge) badge.remove();
      return;
    }

    const total = totalFromStore() ?? totalFromDom();
    if (total == null) {
      if (badge) badge.remove();
      return;
    }

    ensureStyle();
    if (!badge) {
      badge = document.createElement("span");
      badge.id = BADGE_ID;
      badge.title = "Total members in this channel's member list";
      badge.addEventListener("click", () => {
        const b = document.querySelector(BUTTON_SEL);
        if (b) b.click();
      });
    }
    if (badge.previousElementSibling !== button || badge.parentNode !== button.parentNode) {
      button.insertAdjacentElement("afterend", badge);
    }
    const text = total.toLocaleString();
    if (badge.textContent !== text) badge.textContent = text;
  }

  // ---------------------------------------------------------------------
  // Updates: DOM changes (channel/server switches, list updates) and store
  // changes, batched to one render per frame.
  // ---------------------------------------------------------------------
  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      render();
    });
  }

  let lastPath = location.pathname;
  const observer = new MutationObserver((mutations) => {
    // Ignore changes we cause ourselves.
    for (const m of mutations) {
      const t = m.target;
      const own = t && (t.id === BADGE_ID || (t.parentNode && t.parentNode.id === BADGE_ID));
      if (!own) {
        if (location.pathname !== lastPath) {
          lastPath = location.pathname;
          domCacheListId = null;
        }
        schedule();
        return;
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  schedule();
})();
