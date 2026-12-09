// ==UserScript==
// @name         Discord Member Count
// @namespace    discord-member-count
// @version      5
// @description  Shows the total of all member list groups (e.g. Online + Offline) next to the member list icon in Discord's channel header, even while the member list is closed.
// @match        https://discord.com/*
// @match        https://*.discord.com/*
// @run-at       document-idle
// @noframes
// @grant        none
// @sandbox      raw
// @inject-into  page
// @icon         https://discord.com/favicon.ico
// @downloadURL  https://raw.githubusercontent.com/rycpot/userscripts-public/main/discord-member-count.user.js
// @updateURL    https://raw.githubusercontent.com/rycpot/userscripts-public/main/discord-member-count.user.js
// ==/UserScript==

// How it works
// - Discord's member list component receives every group of the list with its
//   full count (props.groups = [{ type, id, title, count, ... }]), even for
//   groups the virtualized list hasn't rendered. The script reads that from
//   React's data on the list element and adds the counts up.
// - Discord only builds the member list while the panel is open. When the
//   panel is closed and this channel has no count yet, the script opens the
//   panel off-screen for a moment, reads the count, and closes it again.
// - Counts are remembered per channel, so the number stays while the panel is
//   closed, updates live whenever the list is on screen, and is re-read
//   off-screen every 5 minutes while the panel is closed.
// (@sandbox raw / @inject-into page run the script in the page itself, where
// React's data on elements is visible.)

(() => {
  "use strict";

  const BADGE_ID = "dmc-member-total";
  const PRIMING_ATTR = "data-dmc-priming";
  const BUTTON_SEL =
    '[role="button"][aria-label="Show Member List"],' +
    '[role="button"][aria-label="Hide Member List"]';
  const LIST_SEL = '[role="list"][data-list-id^="members-"]';

  const totals = new Map();   // channelId -> { n, exact }
  const primeTries = new Map(); // channelId -> { tries, last } for off-screen opens
  const MAX_PRIME_TRIES = 3;
  const PRIME_RETRY_MS = 8000;
  let retryTimer = null;
  const REFRESH_MS = 5 * 60 * 1000; // re-read a closed panel's count this often
  let priming = false;

  function routeIds() {
    const m = location.pathname.match(/^\/channels\/(\d+)\/(\d+)/);
    return m ? { guildId: m[1], channelId: m[2] } : null;
  }

  // ---------------------------------------------------------------------
  // Reading the count from the rendered member list.
  // ---------------------------------------------------------------------

  // Exact: sum of props.groups[].count on the list's React component.
  function totalFromReact(list) {
    const key = Object.keys(list).find((k) => k.startsWith("__reactFiber"));
    if (!key) return null;
    let f = list[key];
    for (let i = 0; f && i < 25; i++, f = f.return) {
      const groups = f.memoizedProps && f.memoizedProps.groups;
      if (!Array.isArray(groups) || groups.length === 0) continue;
      let sum = 0;
      let ok = true;
      for (const g of groups) {
        const n = g && Number(g.count);
        if (!Number.isFinite(n)) { ok = false; break; }
        sum += n;
      }
      // Discord builds the list before the counts arrive, with every count
      // at 0. Nobody's channel list is really empty (you're in it), so 0
      // means "not loaded yet".
      if (ok) return sum > 0 ? sum : null;
    }
    return null;
  }

  // Fallback: the group headers that are rendered right now. Each header is an
  // <h3> with a hidden span such as "[✅] Verified, 15 members". The list is
  // virtualized, so on long lists this can miss groups scrolled out of view.
  function parseCount(text) {
    const m = String(text).match(/(\d[\d.,   ]*)\D*$/);
    if (!m) return null;
    const n = parseInt(m[1].replace(/\D/g, ""), 10);
    return Number.isFinite(n) ? n : null;
  }

  function totalFromHeaders(list) {
    let sum = 0;
    let found = false;
    for (const h3 of list.querySelectorAll("h3")) {
      const hidden = h3.querySelector('[class*="hiddenVisually"]');
      const n = parseCount((hidden || h3).textContent || "");
      if (n == null) continue;
      sum += n;
      found = true;
    }
    return found && sum > 0 ? sum : null;
  }

  function readList() {
    const list = document.querySelector(LIST_SEL);
    if (!list) return null;
    const exact = totalFromReact(list);
    if (exact != null) return { n: exact, exact: true };
    const partial = totalFromHeaders(list);
    return partial != null ? { n: partial, exact: false } : null;
  }

  // ---------------------------------------------------------------------
  // Opening the panel off-screen once per channel, when it's closed.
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
      html[${PRIMING_ATTR}] div:has(> aside[class*="membersWrap_"]),
      html[${PRIMING_ATTR}] aside[class*="membersWrap_"] {
        position: fixed !important;
        left: -10000px !important;
        top: 0 !important;
        height: 100vh !important;
        opacity: 0 !important;
        pointer-events: none !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // refresh = re-reading a channel that already has a count.
  async function prime(channelId, refresh) {
    if (priming) return;
    priming = true;
    if (!refresh) {
      const t = primeTries.get(channelId) || { tries: 0, last: 0 };
      t.tries++;
      t.last = Date.now();
      primeTries.set(channelId, t);
    }
    let opened = false;
    ensureStyle();
    const root = document.documentElement;
    root.setAttribute(PRIMING_ATTR, "");
    try {
      const open = document.querySelector('[role="button"][aria-label="Show Member List"]');
      if (!open) return;
      open.click();
      opened = true;
      // Wait for the list and for its counts to arrive (up to ~6 s).
      let got = null;
      for (let i = 0; i < 60; i++) {
        await sleep(100);
        if (routeIds()?.channelId !== channelId) break;
        got = readList();
        if (got && got.exact) break;
      }
      const prev = totals.get(channelId);
      if (got && routeIds()?.channelId === channelId && (got.exact || !prev || !prev.exact)) {
        totals.set(channelId, { ...got, at: Date.now() });
      } else if (prev) {
        prev.at = Date.now(); // keep the old number; try again next interval
      }
    } finally {
      const close = opened && document.querySelector('[role="button"][aria-label="Hide Member List"]');
      if (close) close.click();
      await sleep(50);
      root.removeAttribute(PRIMING_ATTR);
      priming = false;
      schedule();
    }
  }

  // ---------------------------------------------------------------------
  // Badge next to the member list icon.
  // ---------------------------------------------------------------------
  function render() {
    if (priming) return;
    const button = document.querySelector(BUTTON_SEL);
    let badge = document.getElementById(BADGE_ID);
    const ids = routeIds();

    if (!button || !ids) {
      if (badge) badge.remove();
      return;
    }

    const live = readList();
    if (live) {
      const prev = totals.get(ids.channelId);
      // Don't replace an exact count with a partial one.
      if (live.exact || !prev || !prev.exact) totals.set(ids.channelId, { ...live, at: Date.now() });
    }

    const total = totals.get(ids.channelId);
    const closed = button.getAttribute("aria-label") === "Show Member List";
    if (!total) {
      if (badge) badge.remove();
      const t = primeTries.get(ids.channelId);
      const canTry = !t || (t.tries < MAX_PRIME_TRIES && Date.now() - t.last > PRIME_RETRY_MS);
      if (closed && canTry) prime(ids.channelId);
      else if (closed && t && t.tries < MAX_PRIME_TRIES && !retryTimer) {
        retryTimer = setTimeout(() => { retryTimer = null; schedule(); }, PRIME_RETRY_MS);
      }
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
    const title = total.exact
      ? "Members in this channel's member list (all groups)"
      : "Members in the loaded part of the member list";
    if (badge.title !== title) badge.title = title;

    // Refresh a closed panel's count every few minutes while Discord is in view.
    if (closed && !live && Date.now() - total.at > REFRESH_MS && document.visibilityState === "visible") {
      prime(ids.channelId, true);
    }
  }

  // ---------------------------------------------------------------------
  // Updates: channel/server switches and list changes, one render per frame.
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
    for (const m of mutations) {
      const t = m.target;
      const own = t && (t.id === BADGE_ID || (t.parentNode && t.parentNode.id === BADGE_ID));
      if (!own) { schedule(); return; }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  // Nothing on the page changes when only the clock moves, so check for a due
  // refresh every half minute.
  setInterval(schedule, 30 * 1000);
  schedule();
})();
