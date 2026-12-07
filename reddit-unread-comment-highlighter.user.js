// ==UserScript==
// @name         Reddit Unread Comment Highlighter
// @namespace    https://example.com/reddit-unread-highlighter
// @version      4
// @description  Highlights comments posted since your last visit to a Reddit thread. Nothing highlighted on first visit; refresh or revisit later to see new ones. Also tracks Reddit's same-page (SPA) navigation between threads.
// @author       you
// @icon         https://www.reddit.com/favicon.ico
// @match        *://*.reddit.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// @downloadURL  https://raw.githubusercontent.com/rycpot/userscripts-public/main/reddit-unread-comment-highlighter.user.js
// @updateURL    https://raw.githubusercontent.com/rycpot/userscripts-public/main/reddit-unread-comment-highlighter.user.js
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = 'redditUnreadTracker_v2';
  const MAX_AGE_DAYS = 30; // forget threads you haven't visited in a while
  const HL = 'unread-comment-highlight';

  // Verified against Reddit's current markup (mid-2026):
  // <shreddit-comment thingid="t1_xxxxx"> ... <details><summary> ... <time datetime="...">
  const COMMENT_SELECTOR = 'shreddit-comment[thingid^="t1_"]';
  const TIMESTAMP_REL_SELECTOR = ':scope > details > summary time[datetime]';

  // Old-reddit fallback, in case you use old.reddit.com
  const OLD_COMMENT_SELECTOR = '.comment';
  const OLD_TIMESTAMP_REL_SELECTOR = ':scope > .entry .tagline time';

  function getThreadId() {
    const m = location.pathname.match(/\/comments\/([a-z0-9]+)/i);
    return m ? m[1] : null;
  }

  // A notification / permalink / "context" link only shows part of the
  // thread, e.g. /r/x/comments/<post>/<slug>/<comment>/ or ?context=3.
  // Such a visit must not count as "I've read the thread", or the next full
  // visit would skip everything this partial view never showed.
  function isPartialView() {
    if (/\/comments\/[a-z0-9]+\/[^/]+\/[a-z0-9]+/i.test(location.pathname)) return true;
    const q = new URLSearchParams(location.search);
    return q.has('context') || q.has('comment');
  }

  // ---------------------------------------------------------------------
  // Storage. Several Reddit tabs can be open at once, so never write back a
  // copy of the whole map that was read earlier: always re-read storage and
  // change only the one thread's entry. Entry shape:
  //   { lastVisit, lastSeen, seen: { [commentId]: commentTime } }
  // `seen` holds comments newer than lastVisit that you have already seen
  // anyway (your own comments, or ones shown in a partial view).
  // ---------------------------------------------------------------------
  function loadVisits() {
    try { return JSON.parse(GM_getValue(STORAGE_KEY, '{}')) || {}; }
    catch (e) { return {}; }
  }

  function pruneOldEntries(visits) {
    const cutoff = Date.now() - MAX_AGE_DAYS * 86400000;
    for (const id in visits) {
      if (!visits[id] || visits[id].lastSeen < cutoff) delete visits[id];
    }
  }

  function readRecord(id) {
    return loadVisits()[id] || null;
  }

  function updateRecord(id, fn) {
    const visits = loadVisits();
    pruneOldEntries(visits);
    visits[id] = fn(visits[id] || null);
    GM_setValue(STORAGE_KEY, JSON.stringify(visits));
  }

  function injectStyle() {
    const style = document.createElement('style');
    // No outline/border here on purpose - just a soft background tint on
    // whatever element gets the class (the comment body, not the whole
    // comment row), so the username and action buttons stay unstyled.
    style.textContent = `
      .${HL} {
        background-color: rgba(255, 200, 0, 0.18) !important;
        border-radius: 6px;
      }
    `;
    document.documentElement.appendChild(style);
  }

  // New-reddit comment body lookup. The body div's id is built from the
  // comment's own thingid, e.g. thingid="t1_p9y7zkj" ->
  // id="t1_p9y7zkj-comment-rtjson-content" slot="comment" - confirmed
  // against Reddit's live markup (mid-2026). This is deeper than a direct
  // child of <shreddit-comment> (it's inside <details> > a couple of grid
  // wrapper divs), so it can't be found with a ":scope >" selector.
  function getNewRedditCommentBody(c) {
    const thingid = c.getAttribute('thingid');
    if (thingid) {
      const byId = c.querySelector(`#${CSS.escape(thingid)}-comment-rtjson-content`);
      if (byId) return byId;
    }
    // Fallback: the first [slot="comment"] found is this comment's own body -
    // any nested replies live further down, inside #comment-children, which
    // comes after in document order.
    return c.querySelector('[slot="comment"]') || c;
  }

  // Collapsed new-reddit comment: its body is hidden inside a closed
  // <details>, so tint the header row too or the highlight can't be seen.
  function getNewRedditCollapsedHeader(c) {
    const details = c.querySelector(':scope > details');
    if (!details || details.open) return null;
    return details.querySelector(':scope > summary');
  }

  // Old-reddit comment body: the rendered markdown, not the tagline
  // (username/score/time) or the buttons row underneath it.
  function getOldRedditCommentBody(c) {
    return c.querySelector(':scope > .entry .usertext-body .md') || c;
  }

  function getOldRedditCollapsedHeader(c) {
    if (!c.classList.contains('collapsed')) return null;
    return c.querySelector(':scope > .entry .tagline');
  }

  const NEW_REDDIT = {
    commentSelector: COMMENT_SELECTOR,
    timeSelector: TIMESTAMP_REL_SELECTOR,
    getId: (c) => c.getAttribute('thingid'),
    getBody: getNewRedditCommentBody,
    getCollapsedHeader: getNewRedditCollapsedHeader,
    // Ignore comments that belong to a different post (e.g. the previous
    // thread's DOM still lingering during a same-page navigation).
    belongsToThread: (c, id) => {
      const postid = c.getAttribute('postid');
      return !postid || postid.toLowerCase() === `t3_${id}`.toLowerCase();
    },
  };

  const OLD_REDDIT = {
    commentSelector: OLD_COMMENT_SELECTOR,
    timeSelector: OLD_TIMESTAMP_REL_SELECTOR,
    getId: (c) => c.getAttribute('data-fullname'),
    getBody: getOldRedditCommentBody,
    getCollapsedHeader: getOldRedditCollapsedHeader,
    belongsToThread: () => true,
  };

  // ---------------------------------------------------------------------
  // Per-thread state. Reddit is a single-page app: navigating from one
  // thread to another (or back to a subreddit feed) often updates the URL
  // via the History API without a real page load, so this state has to be
  // re-derived on the fly rather than computed once at the top like a
  // normal page script would.
  // ---------------------------------------------------------------------
  let threadId = null;
  let sessionStart = null; // when we "arrived" at the current thread
  let lastVisitTime = null; // baseline read from storage for the current thread
  let partialView = false;
  let seenBefore = {}; // `seen` from storage at arrival: don't highlight these
  let pendingSeen = {}; // newly seen this visit, not yet written
  let seenSaveTimer = null;
  let retryTimer = null;

  function flushSeen() {
    clearTimeout(seenSaveTimer);
    seenSaveTimer = null;
    if (!threadId || sessionStart === null) return;
    const add = pendingSeen;
    pendingSeen = {};
    const now = Date.now();
    updateRecord(threadId, (rec) => ({
      lastVisit: rec ? rec.lastVisit : sessionStart,
      lastSeen: now,
      seen: Object.assign({}, rec && rec.seen, add),
    }));
  }

  function noteSeen(id, t) {
    if (!id || seenBefore[id] || pendingSeen[id]) return;
    pendingSeen[id] = t;
    clearTimeout(seenSaveTimer);
    seenSaveTimer = setTimeout(flushSeen, 1000);
  }

  // Save the visit the moment you arrive, not when you leave: closing,
  // discarding or crashing a tab often never runs the "leave" handlers, and
  // then the thread looked never-visited next time.
  function recordArrival() {
    const start = sessionStart;
    const partial = partialView;
    updateRecord(threadId, (rec) => {
      if (partial && rec) {
        // Partial view: keep the old baseline so the next full visit still
        // shows everything new; just remember what was shown here.
        return Object.assign({}, rec, { lastSeen: start });
      }
      // Full view: everything older than now counts as read. Seen-markers
      // only matter for comments newer than the new baseline.
      const seen = {};
      const old = (rec && rec.seen) || {};
      for (const id in old) if (old[id] > start) seen[id] = old[id];
      return { lastVisit: start, lastSeen: start, seen };
    });
  }

  function clearHighlights() {
    document.querySelectorAll(`.${HL}`).forEach((el) => el.classList.remove(HL));
  }

  function highlightWith(kind) {
    let count = 0;
    document.querySelectorAll(kind.commentSelector).forEach((c) => {
      if (!kind.belongsToThread(c, threadId)) return;
      const body = kind.getBody(c);
      const timeEl = c.querySelector(kind.timeSelector);
      if (!timeEl) return;
      const t = new Date(timeEl.getAttribute('datetime') || '').getTime();
      if (!t || isNaN(t)) return;
      const id = kind.getId(c);

      // Posted after you opened this page and already on screen: that's
      // your own comment (Reddit doesn't live-insert other people's). Don't
      // highlight it now or on your next visit.
      if (t > sessionStart) { noteSeen(id, t); return; }

      if (lastVisitTime === null || t <= lastVisitTime) return;
      if (id && seenBefore[id]) return;

      if (!body.classList.contains(HL)) { body.classList.add(HL); count++; }
      const header = kind.getCollapsedHeader(c);
      if (header) header.classList.add(HL);
      if (partialView) noteSeen(id, t);
    });
    return count;
  }

  function runHighlight() {
    if (!threadId) return 0; // not currently viewing a thread
    // The DOM can switch to another thread slightly before (or after) our
    // debounced URL check notices - catch up right away instead of judging
    // the new thread's comments against the old thread's last visit.
    const current = getThreadId();
    if (current !== threadId) { enterThread(current); return 0; }
    if (document.querySelector(COMMENT_SELECTOR)) return highlightWith(NEW_REDDIT);
    return highlightWith(OLD_REDDIT);
  }

  // Comments render in asynchronously, both on a real page load and after a
  // same-page navigation into a thread - poll briefly until they actually
  // exist instead of guessing a fixed delay.
  function waitForCommentsThenHighlight() {
    if (retryTimer) clearInterval(retryTimer);
    let retries = 0;
    const maxRetries = 20; // ~15s
    retryTimer = setInterval(() => {
      retries++;
      const hasComments =
        document.querySelector(COMMENT_SELECTOR) || document.querySelector(OLD_COMMENT_SELECTOR);
      if (hasComments) {
        clearInterval(retryTimer);
        retryTimer = null;
        runHighlight();
      } else if (retries >= maxRetries) {
        clearInterval(retryTimer);
        retryTimer = null;
      }
    }, 750);
  }

  // Called on real page load, and again whenever we detect the SPA router
  // took us to a different thread (or away from one) without a real
  // navigation - see scheduleUrlCheck() below.
  function enterThread(newThreadId) {
    if (threadId) flushSeen(); // save anything pending for the thread we're leaving

    // Highlights belong to the thread we're leaving (or were judged against
    // its baseline during the switch) - start clean.
    clearHighlights();
    threadId = newThreadId;
    lastCheckedUrl = location.href;

    if (!threadId) {
      lastVisitTime = null;
      sessionStart = null;
      seenBefore = {};
      if (retryTimer) { clearInterval(retryTimer); retryTimer = null; }
      return; // not on a comments page (e.g. a subreddit feed) - nothing to do
    }

    sessionStart = Date.now();
    partialView = isPartialView();
    const record = readRecord(threadId);
    // null => first time we've ever seen this thread: highlight nothing, just record.
    lastVisitTime = record ? record.lastVisit : null;
    seenBefore = (record && record.seen) || {};
    pendingSeen = {};
    recordArrival();

    waitForCommentsThenHighlight();
  }

  // Same thread, but the URL went from a partial view (notification /
  // permalink) to the full thread, e.g. via "View all comments".
  function onSameThreadUrlChange() {
    if (!threadId || !partialView || isPartialView()) return;
    partialView = false;
    const start = Date.now();
    updateRecord(threadId, (rec) => Object.assign({}, rec, { lastVisit: start, lastSeen: start }));
  }

  let lastCheckedUrl = location.href;
  let urlCheckTimer = null;

  injectStyle();
  enterThread(getThreadId());

  // Catch comments that load later on the current thread: "load more
  // comments", infinite scroll, sort-order changes, etc. Also doubles as
  // our signal to check for SPA navigation, since a thread switch causes
  // DOM mutations too.
  const bodyObserver = new MutationObserver(() => {
    runHighlight();
    scheduleUrlCheck();
  });
  bodyObserver.observe(document.body, { childList: true, subtree: true });

  // Reddit is a single-page app: clicking between threads often updates the
  // URL via the History API without a real page load, so beforeunload/
  // pagehide never fire and this script never gets a chance to re-run on
  // its own. Debounce a check of location.href (it can lag slightly behind
  // the DOM swap that triggered the mutation above) and re-run enterThread()
  // whenever it points at a different thread.
  function scheduleUrlCheck() {
    clearTimeout(urlCheckTimer);
    urlCheckTimer = setTimeout(() => {
      if (location.href === lastCheckedUrl) return;
      lastCheckedUrl = location.href;
      const newThreadId = getThreadId();
      if (newThreadId !== threadId) enterThread(newThreadId);
      else onSameThreadUrlChange();
    }, 150);
  }

  // The visit itself is already saved on arrival; these only flush any
  // pending "seen" markers and refresh lastSeen.
  window.addEventListener('pagehide', flushSeen);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSeen();
  });
})();
