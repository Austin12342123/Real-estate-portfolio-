  /* ---------- touch gestures: swipe right from the left edge = main page; swipe down = close the keyboard ---------- */
  /* SW-HOME (Austin, 12-14: "when I swipe left on any screen it should take me to the main page", "From the left edge"): a swipe from the left edge on any screen goes straight to the main page, not one step back. An open info sheet closes first. On the main page it does nothing. */
  const EDGE = 24;
  let homing = 0,
    edgeT = null;
  function goHome() {
    if (!routeOf()) return;
    homing = Date.now();
    if (navMd > 0 && navMd < history.length)
      history.go(-navMd); /* back to the main page's own history entry: it comes back as it was left */
    else goto('');
  }
  function swipeBack() {
    if (infoKey) {
      closeInfo();
      return;
    }
    goHome();
  }
  /* the browser's own left-edge swipe (Chrome and Safari on iPhone) goes one step back and takes the touch away from the page (touchcancel). When a Back lands on another screen right after a left-edge touch, carry on to the main page. An app swipe that missed the main page (unknown history) also ends there. */
  window.addEventListener('hashchange', () => {
    const now = Date.now(),
      h0 = homing,
      e0 = edgeT;
    homing = 0;
    if (!routeOf()) return;
    if (h0 && now - h0 < 1500) return goto('');
    if (e0 && navBackAt && now - e0.at < 6000) {
      edgeT = null;
      goHome();
    }
  });
  const sideScrolled = (el) => {
    for (; el && el !== document.body && el.nodeType === 1; el = el.parentElement) if (el.scrollLeft > 0) return true;
    return false;
  }; /* a box scrolled sideways keeps the swipe for its own scrolling */
  app.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' && e.clientX <= EDGE && routeOf()) afSx = null;
  }); /* a left-edge swipe in the Add steps goes to the main page instead of one step back (runs after the steps' own handler) */
  let sw = null,
    kb = null,
    pgSw = null;
  const FIELD =
    'input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=file]),textarea,select';
  document.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0];
      sw = null;
      kb = null;
      if (!t || e.touches.length !== 1) return;
      edgeT = t.clientX <= EDGE && routeOf() ? { at: Date.now() } : null;
      if (
        t.clientX <= EDGE &&
        !drag &&
        !(tlDrag && tlDrag.on) &&
        !(
          e.target.closest &&
          e.target.closest('input,select,textarea,[type=range],.infopop,.calcpanel,svg.nw')
        ) &&
        !sideScrolled(e.target)
      )
        sw = { x: t.clientX, y: t.clientY, nav: navCur };
      if (!(e.target.closest && e.target.closest(FIELD))) kb = { y: t.clientY };
      pgSw =
        !routeOf() &&
        t.clientX > 24 &&
        !drag &&
        !infoKey &&
        !(
          e.target.closest &&
          (e.target.closest('input,select,textarea,[type=range],.infopop,svg.nw,.panel') ||
            (e.target.closest('.row') && !e.target.closest('.totrow')))
        )
          ? { x: t.clientX, y: t.clientY }
          : null; /* the total row is not draggable, so a sideways swipe on it still changes the page */
    },
    { passive: true },
  );
  document.addEventListener(
    'touchmove',
    (e) => {
      const t = e.touches[0];
      if (!t) return;
      if (sw && (Math.abs(t.clientY - sw.y) > 45 || drag || (tlDrag && tlDrag.on))) sw = null;
      if (pgSw && (Math.abs(t.clientY - pgSw.y) > 45 || drag)) pgSw = null;
      const a = document.activeElement;
      if (kb && a && a.matches && a.matches(FIELD) && t.clientY - kb.y > 28 && !drag) {
        kb = null;
        a.blur();
      }
    },
    { passive: true },
  );
  document.addEventListener(
    'touchend',
    (e) => {
      const t = e.changedTouches[0];
      edgeT = null; /* the page kept the touch to its end, so the browser did not take it */
      if (
        sw &&
        t &&
        t.clientX - sw.x > 70 &&
        Math.abs(t.clientY - sw.y) < 45 &&
        !drag &&
        !(tlDrag && tlDrag.on) &&
        sw.nav === navCur /* the browser's own swipe already moved: the hashchange above finishes the trip */
      )
        swipeBack();
      else if (
        pgSw &&
        t &&
        !routeOf() &&
        Math.abs(t.clientX - pgSw.x) > 70 &&
        Math.abs(t.clientY - pgSw.y) < 45 &&
        !drag
      ) {
        const i = PAGES.indexOf(page) + (t.clientX < pgSw.x ? 1 : -1);
        if (i >= 0 && i < PAGES.length) showPage(PAGES[i]);
      }
      sw = null;
      kb = null;
      pgSw = null;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchcancel',
    () => {
      sw = null;
      kb = null;
      pgSw = null;
    },
    { passive: true },
  );
  app.addEventListener('keydown', (e) => {
    if (
      e.key === 'Enter' &&
      e.target.tagName === 'INPUT' &&
      !/^(checkbox|radio|file|range)$/.test(e.target.type)
    )
      e.target.blur();
  });

  window.addEventListener('storage', (e) => {
    if (!EXED || (e.key !== null && e.key !== lsKey(E.EXKEY))) return; /* INT3: the prefixed key under Account 2 / sign-in */
    try {
      E.exLoad(localStorage);
    } catch (x) {}
    const a = document.activeElement;
    if (routeOf() === 'add' && !(a && a.tagName === 'INPUT')) render();
  }); /* another tab changed the example edits: read them again (validated) */
  /* AS2: a listing shared to the installed app (manifest share_target opens ./index.html?title=&text=&url=), or a link like #share?text=<listing link>, starts the Add deck on the address card with the address read from the link. Nothing is added until Add. */
  try {
    const hq = /^#share\?/.test(location.hash) ? new URLSearchParams(location.hash.slice(7)) : null,
      q = hq || new URLSearchParams(location.search),
      txt = ['url', 'text', 'title'].map((k) => q.get(k) || '').join(' ').trim();
    if (txt) {
      afReset('house', false);
      UI.addDeck = true;
      UI.addClassic = false;
      AF.ans.type = 'Single-family home';
      AF.ans.status = 'Planning to buy';
      const lk = E.parseListingLink(txt);
      if (lk) { AF.url = lk.url; AF.urlAddr = lk.addr || ''; AF.inp['addr:0'] = lk.addr || ''; }
      else AF.inp['addr:0'] = txt.slice(0, 80);
      AF.pos = Math.max(0, afPath().findIndex((c) => c.id === 'addr'));
      history.replaceState(null, '', location.pathname + hashOf('add'));
      act('share-in ' + (lk ? lk.site : 'text'));
    }
  } catch (x) {}
  copyDue();
  render();
  STARTED = true;
  act('route ' + routeSafe());
  /* local-first plumbing: ask the browser to keep our data, and cache the app for offline use */
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch (e) {}
  /*SW*/ if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const had = !!navigator.serviceWorker.controller;
    let rl = false,
      wait = false;
    const typing = () => {
      const a = document.activeElement;
      return !!(
        a &&
        a.matches &&
        a.matches('input:not([type=file]):not([type=checkbox]):not([type=radio]),textarea,[contenteditable]')
      );
    };
    /* a new service worker taking over reloads the page, but never while you are typing (a reload would drop the keyboard and the half-typed number): it waits until you leave the box */ const go =
      () => {
        if (rl) return;
        rl = true;
        location.reload();
      };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (had && !rl) {
        logEv(
          'swupdate',
          'a new service worker took over: ' + (typing() ? 'reloading when you leave the box' : 'reloading'),
        );
        if (typing()) wait = true;
        else go();
      }
    });
    document.addEventListener('focusout', () => {
      if (wait)
        setTimeout(() => {
          if (wait && !typing()) go();
        }, 400);
    });
    navigator.serviceWorker
      .register('sw.js')
      .catch((e) => logEv('sw', 'register failed: ' + (e && e.message)));
  } /*ENDSW*/
  window.__app = {
    get idb() {
      return IDBMODE ? { mode: 'indexeddb', writer: IDBS.isWriter, note: IDBNOTE } : { mode: 'localStorage', note: IDBNOTE };
    },
    whenSaved: () => Promise.resolve(IDBP).then(() => (IDB_BUSY || IDB_DIRTY ? IDBP : null)).then(() => IDBP),
    get state() {
      return S;
    },
    get renders() {
      return RN;
    },
    get softRenders() {
      return SRN;
    },
    stamps: STAMPS,
    get bootMs() {
      return DIAG_MS;
    },
    get monMs() {
      return MON_MS;
    },
    get mixed() {
      return MIXED;
    },
    check: () => {
      runMonitor();
      return ANOM.slice();
    },
    report: (nums) => makeReport(!!nums).text,
    get diag() {
      return DG;
    },
  }; /* read-only handles for the graders */
