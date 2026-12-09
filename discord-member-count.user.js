// ==UserScript==
// @name         Discord Member Count
// @namespace    discord-member-count
// @version      2
// @description  Shows the total of all member list groups (e.g. Online + Offline) next to the member list icon in Discord's channel header, even while the member list is hidden or not fully loaded.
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

  // The page's own window. With @grant none this is usually `window` already,
  // but some userscript managers wrap it.
  const pageWindow = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;

  // ---------------------------------------------------------------------
  // Source 1: Discord's own data stores.
  // ChannelMemberStore holds every member list group with its full count,
  // whether or not the (virtualized) list has rendered it, and whether or not
  // the member panel is open. Discord loads it lazily, so keep looking until
  // it shows up instead of giving up after the first try.
  // ---------------------------------------------------------------------
  let memberStore = null;      // ChannelMemberStore
  let countStore = null;       // GuildMemberCountStore
  let lastSearch = 0;
  let searches = 0;
  const SEARCH_EVERY_MS = 2000;
  const MAX_SEARCHES = 90; // about 3 minutes, then stop scanning

  function storeNamed(o, name) {
    if (!o || (typeof o !== "object" && typeof o !== "function")) return false;
    try {
      return typeof o.getName === "function" && o.getName() === name;
    } catch (_) { return false; }
  }

  function findStores() {
    if ((memberStore && countStore) || searches >= MAX_SEARCHES) return;
    const now = Date.now();
    if (now - lastSearch < SEARCH_EVERY_MS) return;
    lastSearch = now;
    searches++;

    const chunk = pageWindow.webpackChunkdiscord_app;
    if (!chunk || typeof chunk.push !== "function") return;
    let req = null;
    try {
      chunk.push([[Symbol("dmc")], {}, (r) => { req = r; }]);
      chunk.pop();
    } catch (_) { /* ignore */ }
    if (!req || !req.c) return;

    const check = (v) => {
      if (!memberStore && storeNamed(v, "ChannelMemberStore") && typeof v.getProps === "function") {
        memberStore = v;
        if (typeof v.addChangeListener === "function") v.addChangeListener(schedule);
      } else if (!countStore && storeNamed(v, "GuildMemberCountStore") && typeof v.getMemberCount === "function") {
        countStore = v;
        if (typeof v.addChangeListener === "function") v.addChangeListener(schedule);
      }
    };

    for (const id in req.c) {
      if (memberStore && countStore) break;
      let exp;
      try { exp = req.c[id] && req.c[id].exports; } catch (_) { continue; }
      if (!exp || (typeof exp !== "object" && typeof exp !== "function")) continue;
      check(exp);
      let keys;
      try { keys = Object.keys(exp); } catch (_) { continue; }
      for (const k of keys) {
        let v;
        try { v = exp[k]; } catch (_) { continue; }
        check(v);
      }
    }
  }

  function routeIds() {
    const m = location.pathname.match(/^\/channels\/(\d+)\/(\d+)/);
    return m ? { guildId: m[1], channelId: m[2] } : null;
  }

  // Sum of every member list group for this channel, from Discord's data.
  function totalFromMemberStore(ids) {
    if (!memberStore) return null;
    try {
      const props = memberStore.getProps(ids.guildId, ids.channelId);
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

  // The server's member count, used before the channel's list data arrives.
  function totalFromCountStore(ids) {
    if (!countStore) return null;
    try {
      const n = Number(countStore.getMemberCount(ids.guildId));
      return Number.isFinite(n) && n > 0 ? n : null;
    } catch (_) {
      return null;
    }
  }

  // ---------------------------------------------------------------------
  // Source 2 (last resort): the group headers in the member list DOM.
  // Each header is an <h3> holding a visually hidden span such as
  // "Online, 1 member" or "[✅] Verified, 15 members". Only used when
  // Discord's stores can't be reached. The list is virtualized, so this only
  // sees the groups currently rendered; it is exact for small lists.
  // ---------------------------------------------------------------------
  function parseCount(text) {
    // Last number in the text, allowing thousands separators: "1,234 members".
    const m = String(text).match(/(\d[\d.,\u00a0\u202f ]*)\D*$/);
    if (!m) return null;
    const n = parseInt(m[1].replace(/\D/g, ""), 10);
    return Number.isFinite(n) ? n : null;
  }

  function totalFromDom() {
    const list = document.querySelector(LIST_SEL);
    if (!list) return null;
    let sum = 0;
    let found = false;
    for (const h3 of list.querySelectorAll("h3")) {
      const hidden = h3.querySelector('[class*="hiddenVisually"]');
      const n = parseCount((hidden || h3).textContent || "");
      if (n == null) continue;
      sum += n;
      found = true;
    }
    return found ? sum : null;
  }

  function currentTotal(ids) {
    findStores();
    const fromList = totalFromMemberStore(ids);
    if (fromList != null) return { n: fromList, title: "Members in this channel's member list (all groups)" };
    if (memberStore) {
      // The store works but has no list for this channel yet.
      const fromServer = totalFromCountStore(ids);
      if (fromServer != null) return { n: fromServer, title: "Members in this server" };
    }
    const fromDom = totalFromDom();
    if (fromDom != null) return { n: fromDom, title: "Members in the loaded part of the member list" };
    const fromServer = totalFromCountStore(ids);
    if (fromServer != null) return { n: fromServer, title: "Members in this server" };
    return null;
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

    const ids = routeIds();
    if (!button || !ids) {
      if (badge) badge.remove();
      return;
    }

    const total = currentTotal(ids);
    if (total == null) {
      if (badge) badge.remove();
      return;
    }

    ensureStyle();
    if (!badge) {
      badge = document.createElement("span");
      badge.id = BADGE_ID;
      badge.addEventListener("click", () => {
        const b = document.querySelector(BUTTON_SEL);
        if (b) b.click();
      });
    }
    if (badge.previousElementSibling !== button || badge.parentNode !== button.parentNode) {
      button.insertAdjacentElement("afterend", badge);
    }
    const text = total.n.toLocaleString();
    if (badge.textContent !== text) badge.textContent = text;
    if (badge.title !== total.title) badge.title = total.title;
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

  const observer = new MutationObserver((mutations) => {
    // Ignore changes we cause ourselves.
    for (const m of mutations) {
      const t = m.target;
      const own = t && (t.id === BADGE_ID || (t.parentNode && t.parentNode.id === BADGE_ID));
      if (!own) {
        schedule();
        return;
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  // Discord's stores can load after the page settles; retry until found.
  const retry = setInterval(() => {
    if ((memberStore && countStore) || searches >= MAX_SEARCHES) { clearInterval(retry); return; }
    schedule();
  }, SEARCH_EVERY_MS);
  schedule();
})();
