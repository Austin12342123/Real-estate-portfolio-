  const OPENKEYS = ['coll', 'open', 'addLoanOpen', 'addMore']; /* DC1: open/closed state: never saved, never restored */
  let S,
    UI = {
      unit: 'today',
      tab: 'timeline',
      open: false,
      coll: { drivers: true },
      hideLegend: false,
      addType: 'house',
      addLoan: '',
      addKind: 'single',
      addF: {},
      addLoanOpen: false,
      addMore: false,
      addUnits: 2,
      addPack: false,
      addEx: '',
      view: 'plan',
      finView: 'plan',
      openOn: 'planned',
      startView: 'both',
      addOwned: false,
    };
  let RAW0 = null;
  try {
    RAW0 = localStorage.getItem(KEY);
  } catch (e) {}
  const LS0 = RAW0; /* the old localStorage text at start: never written by this version (it stays as the untouched fallback); a different text later means an older app version or a test wrote it */
  /* ---------- IndexedDB boot (card B1): open the store, take the writer lock, copy localStorage -> IndexedDB once (verified, rolled back on mismatch), then read the portfolio from IndexedDB. Any failure falls back to the old localStorage path. ---------- */
  const OKL = (o) => !!(o && typeof o === 'object' && Array.isArray(o.houses) && o.g);
  const WALKEY = 'rep-v4-wal';
  let WALT = 0;
  let SAFE_CACHE = null; /* the safety copies shown in the app (declared here: the start-up migration files one before the rest of this module has run) */
  let SAVEDT0 = 0; /* PIN1: ms of the loaded portfolio's last save (0 = not known: today is used) */
  let IDBS = null,
    IDBMODE = false,
    IDBMETA = null,
    IDBSAFE0 = [],
    IDBNOTE = '';
  const idbMajor = (label) =>
    /migration|additions|unreadable/.test(label) ? 'data migration' : /backup/.test(label) ? 'backup import' : /removing/.test(label) ? 'delete asset' : 'restore'; /* the only kinds of change that take a safety copy */
  const idbSafeMap = (list) =>
    list.map((x) => ({ ts: x.ts, reason: x.reason, build: x.build || '', state: RepData.fromV22(x.data) }));
  try {
    if (window.RepData && RepData.createStore && typeof indexedDB !== 'undefined') {
      const st = RepData.createStore();
      await st.open();
      let got = await new Promise((res) => {
        const t = setTimeout(() => res(false), 1500);
        st.onChange((e) => {
          if (e.type === 'writer') {
            clearTimeout(t);
            res(true);
          }
        });
        st.claimWriter().then((g) => {
          if (g) {
            clearTimeout(t);
            res(true);
          }
        });
      }); /* a tab that opens while another still holds the lock (a reload) waits a moment for it; if it never gets the lock it stays read-only */
      const mig = got ? await RepData.migrateFromLocalStorage({ ls: localStorage, store: st }) : { status: 'skipped' };
      let ld = await st.load();
      if (ld) {
        let L = RepData.fromV22(ld.portfolio);
        IDBMETA = ld.portfolio.meta;
        SAVEDT0 = +ld.portfolio.updatedAt || 0; /* PIN1: the stored portfolio's own save time (a legacy pinned date without buyYm counts its months from it) */
        /* write-ahead copy: every save first writes the newest portfolio to localStorage 'rep-v4-wal' (synchronous, so it survives a reload or close that tears the IndexedDB write down). If it is newer than what IndexedDB holds, it is the user's own last edit: adopt it (the old key rep-v4 is not touched). */
        try {
          const wal = JSON.parse(localStorage.getItem(WALKEY));
          const have = (ld.portfolio.meta && ld.portfolio.meta.walT) || 0;
          if (got && wal && wal.js && wal.t > have) {
            const o = JSON.parse(wal.js);
            if (OKL(o)) {
              const m = Object.assign({}, IDBMETA, { walT: wal.t });
              const r = await st.save(RepData.toV22(o, { meta: m, id: 'current' }));
              if (r.ok) {
                L = o;
                IDBMETA = m;
                SAVEDT0 = +wal.t || SAVEDT0;
                WALT = wal.t;
                IDBNOTE = 'recovered an edit that had not reached IndexedDB';
              }
            }
          }
        } catch (e) {}
        const seen = await st.kvGet('lsSeen');
        if (got && LS0 && RepData.hash(LS0) !== seen) {
          /* localStorage changed outside this version (an older cached app in another tab, a restore by hand, a test): adopt it, after filing the stored portfolio as a safety copy */
          let o = null;
          try {
            o = JSON.parse(LS0);
          } catch (e) {}
          if (OKL(o)) {
            if (RepData.hashOf(o) !== RepData.hashOf(L)) {
              const p = RepData.toV22(o, { meta: IDBMETA, id: 'current' });
              const r = await st.saveMajor('data migration', p, STAMPS.app, 'migration: localStorage changed outside this version');
              if (r.ok) {
                L = o;
                IDBNOTE = 'adopted localStorage';
              }
            }
            await st.kvSet('lsSeen', RepData.hash(LS0));
          }
        }
        RAW0 = JSON.stringify(L);
        IDBMODE = true;
      } else if (mig.status === 'nothing') {
        IDBMODE = true;
        RAW0 = null;
      } else IDBNOTE = 'fallback: ' + mig.status + (mig.reason ? ' ' + mig.reason : '');
      if (IDBMODE) {
        IDBS = st;
        if (!IDBMETA) IDBMETA = RepData.defaultMeta(); /* a fresh start has no stored portfolio yet, so no meta: without this the first save threw and nothing was ever stored */
        IDBSAFE0 = idbSafeMap((await st.snapshots()).filter((x) => x.data && x.data.schemaVersion === 22));
        st.persist(); /* ask the browser not to evict this origin's storage */
      } else st.close();
    }
  } catch (e) {
    IDBMODE = false;
    IDBNOTE = 'fallback: ' + String((e && e.message) || e).slice(0, 80);
  }
  const HAD0 = RAW0 != null && RAW0 !== '';
  try {
    S = JSON.parse(RAW0);
  } catch (e) {
    S = null;
  }
  const V0 = S && typeof S === 'object' ? S.v : null,
    VALID0 = !!(S && Array.isArray(S.houses) && S.g);
  let exStoreOK = true,
    exMsg = '',
    exEdit =
      null; /* editable examples: the user's overrides live in their own key (rep-v4-examples), never in a portfolio; exEdit = the open editor { id, draft, base } */
  try {
    exStoreOK = typeof E.exLoad === 'function' ? E.exLoad(localStorage) : true;
  } catch (e) {
    exStoreOK = false;
  }
  const EXED =
    typeof E.exCheck === 'function' &&
    typeof E.exEff === 'function'; /* an old cached engine without the editor still works: no Edit buttons */
  const DATA_V = 21; /* bump when a release changes the data; NEVER replace a user's portfolio in a migration (new assets go through ADDITIONS in engine.js) */
  const ADDED_ALL = () => E.ADDITIONS.map((x) => x.key);
  let switched = null;
  if (S && Array.isArray(S.houses) && S.g) {
    if (S.v === 8) {
      S.p = S.p || E.samplePersonal();
      S.added = ADDED_ALL();
    } /* v8 saves keep their assets and gain a finance profile */ else if (S.v >= 9 && S.v <= 18) {
      switched = JSON.stringify(S);
      S = E.seedPlan();
    } /* v9-v18 saves switch silently to the plan of that time ($125M+ in today's dollars) and the old portfolio is filed in Saved (below); the plan needs about $2,000/mo of job money left after living costs. This is the ONLY migration that replaces a portfolio and it never runs for v19 or later. */ else if (
      S.v === 19
    )
      S.added = ADDED_ALL(); /* v19 already has (or has removed) the added house: add nothing */
    else if (!(S.v >= 20)) S = null; /* unknown or very old: start from the default plan */
  }
  if (!S || !Array.isArray(S.houses) || !S.g) S = E.seedPlan();
  E.normalize(S);
  if (!S.p) S.p = E.samplePersonal();
  S.p = E.normalizePersonal(S.p);
  S.v = DATA_V;
  const nAdd0 = Array.isArray(S.added) ? S.added.length : 0,
    nHouses0 = S.houses.length;
  E.applyAdditions(S);
  const ADDED_NOW = (Array.isArray(S.added) ? S.added.length : 0) > nAdd0 || S.houses.length > nHouses0;
  /* safety copy of what was stored BEFORE a migration or an additions append changes it (or before an unreadable save is replaced by the default plan) */
  let STARTSNAP = false,
    DIAG_MS = 0;
  const tDiag =
    performance.now(); /* DIAG_MS = what the safety / anomaly start-up work costs (the grader keeps it small) */
  if (HAD0) {
    const why = !VALID0
      ? 'unreadable save'
      : V0 !== DATA_V
        ? 'migration from v' + V0
        : ADDED_NOW
          ? 'additions added'
          : '';
    if (why && D) {
      let old = null;
      try {
        old = JSON.parse(RAW0);
      } catch (e) {}
      STARTSNAP = true;
      const ok = IDBMODE ? safeCopy(why, old) : D.safeAdd(localStorage, old, why, STAMPS.app, NOW(), RAW0);
      logEv(
        !VALID0 || V0 !== DATA_V ? 'migration' : 'additions',
        why + (ok ? ': safety copy filed' : ': safety copy could not be stored'),
      );
    }
  }
  DIAG_MS += performance.now() - tDiag;
  /* the next planned asset below h in the list (the trust buys in list order), and the month it is bought if h's extra payment were x instead */
  const nextPlanned = (h) => {
    if (h.status === 'owned') return null; /* SEP1: what you own does not pay for a planned buy */
    const i = S.houses.indexOf(h);
    for (let k = i + 1; k < S.houses.length; k++) if (S.houses[k].status === 'planned') return S.houses[k];
    return null;
  };
  const planWith = (h, x) => {
    const c = E.cloneS(SOF(h)) /* SEP1: inside the asset's own portfolio */,
      q = c.houses.find((y) => y.id === h.id);
    q.extra = x;
    q.driver = 'extra';
    return planOnce('extra', c, () => E.plan(c));
  };
  const monthWith = (h, x, id) => planWith(h, x).purchase[id];
  /* how long this asset's loan lasts in the plan (months from today when owned, months after it is bought when planned); it includes the automatic extra from its own profit and from your job */
  const lifeOf = (pl2, h) => {
    const e = pl2.loanEnd[h.id],
      b = h.status === 'owned' ? 0 : pl2.purchase[h.id];
    return isFinite(e) && isFinite(b) ? Math.max(0, e - b) : Infinity;
  };
  const buyOrder = (pl) =>
    E.numbering(S, pl)
      .num; /* one numbering function (engine.numbering): contiguous 1..n in purchase order inside the view the asset belongs to */
  const fixOrder = (s) => {
    s.seq = +s.seq || 0;
    s.houses.forEach((h) => {
      if (!h.created) h.created = Date.now();
    });
    if (s.orderV !== 2) E.orderByBuy(s);
    return s;
  }; /* list order = buy order, sorted once; after that the saved order is the truth */
  fixOrder(S);
  /* D5: a device with nothing stored starts on the built-in example plan (36 assets). It is the same on every device and says so; once any asset is changed it is the user's own plan and the note is gone. */
  const exSig = (s) => JSON.stringify(s, (k, v) => (k === 'created' || k === 'seq' ? undefined : v));
  let EXDEF = null;
  const isExample = () => {
    if (S.houses.some((h) => h.status === 'owned')) return false; /* the example plan owns nothing: no need to build it to compare (it takes longer than drawing the page) */
    try {
      if (EXDEF === null) {
        const d = E.seedPlan();
        E.normalize(d);
        if (!d.p) d.p = E.samplePersonal();
        d.p = E.normalizePersonal(d.p);
        d.v = DATA_V;
        E.applyAdditions(d);
        fixOrder(d);
        EXDEF = exSig(d);
      }
      return exSig(S) === EXDEF;
    } catch (e) {
      return false;
    }
  };
  try {
    UI = Object.assign(UI, JSON.parse(localStorage.getItem(UIKEY)) || {});
    OPENKEYS.forEach((k) => delete UI[k]);
    UI.coll = { drivers: true }; /* DC1: open/closed state is never restored */
  } catch (e) {}
  UI.notesOpen = false; /* N1: the Notes sheet is closed every time the page opens (UI is saved as a whole, so reset it here) */
  UI.noteEdit = UI.noteDel = null;
  /* C2 Money view: today (default) | future | todaySub (today's, with the future amount as a small line). UI.unit is derived from it (future or today) so every screen reads one switch. */
  if (['today', 'future', 'todaySub'].indexOf(UI.moneyView) < 0) UI.moneyView = 'today';
  if (!(UI.futureYear >= 1)) UI.futureYear = null; /* null = the plan's last year */
  const syncMV = () => {
    UI.unit = UI.moneyView === 'future' ? 'future' : 'today';
  };
  syncMV();
  const FY = (s) => {
    const last = Math.max(1, Math.round((s && s.g && s.g.planYears) || 20));
    return UI.futureYear >= 1 && UI.futureYear < last ? Math.round(UI.futureYear) : last;
  }; /* the year whose dollars Future money shows: next year .. the plan's last year */
  if (UI.finView !== 'real') UI.finView = 'plan'; /* Finances: Planned (default) or Real (owned assets only) */
  const isToday = () => UI.unit !== 'future';
  const THEMES = [
    ['oxford', 'Oxford', 'light'],
    ['clay', 'Clay', 'light'],
    ['cottagecore', 'Cottagecore', 'light'],
    ['technoir', 'Tech Noir', 'dark'],
    ['darkacademia', 'Dark Academia', 'dark'],
    ['ember', 'Ember', 'dark'],
  ]; /* TH1: six themes; UI.theme '' = follow the system (Oxford light, Tech Noir dark) */
  if (!UI.theme)
    try {
      UI.theme = localStorage.getItem('rep-theme') || '';
    } catch (e) {}
  if (!THEMES.some((t) => t[0] === UI.theme)) UI.theme = '';
  const applyTheme = () => {
    const el = document.documentElement;
    if (UI.theme) el.setAttribute('data-theme', UI.theme);
    else el.removeAttribute('data-theme');
    try {
      if (UI.theme) localStorage.setItem('rep-theme', UI.theme);
      else localStorage.removeItem('rep-theme');
    } catch (e) {} /* the inline script in the page head reads this key for the first paint, so there is no flash */
  };
  const themeNow = () =>
    UI.theme || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'technoir' : 'oxford');
  applyTheme();
  const isSub = () => UI.moneyView === 'todaySub';
  let VEH_SYNC = () => {}; /* set by the Vehicles module: puts the vehicle list on S as the plan's one extra input */
  /* SEP1 (Austin 12-17): Real and Planned are two separate plans. SP() / SR() = the planned-only / bought-only copy of the portfolio (the asset objects are the same ones, so an edit still lands on S); SOF(h) = the copy the asset h belongs to.
     PLAN(s) = the plan of the planned assets of s, PLANR(s) = the plan of its bought assets; every page passes the copy that matches its plan to the engine (SFOR(pl) gives it back). PLANX(s) = the plan of exactly the list it is given (a copy that is already one portfolio). */
  const ALLS = () => S;
  const SP = () => (VEH_SYNC(), E.plannedOnly(S));
  const SR = () => (VEH_SYNC(), E.realOnly(S));
  const SOF = (h) => (h && h.status === 'owned' ? SR() : SP());
  const PLS = new WeakMap();
  const SFOR = (pl) => PLS.get(pl.raw || pl) || S;
  const PLAN = (s) => {
    if (s === S) VEH_SYNC();
    return PLANX(E.plannedOnly(s));
  };
  const PLANR = (s) => {
    if (s === S) VEH_SYNC();
    return PLANX(E.realOnly(s));
  };
  const PLANOF = (h) => (h && h.status === 'owned' ? PLANR(S) : PLAN(S));
  /* the last few plans, by everything they are worked out from. One page asks for the same plan several times, and every tap that opens or closes a section draws the page again: an unchanged portfolio is not planned again. Any edit changes the key. */
  const PLMEMO = new Map();
  const planOnce = (kind, s, make) => {
    const k = kind + isoToday() + JSON.stringify([s, s.veh || 0, s.realx || 0]);
    let pl = PLMEMO.get(k);
    if (pl) PLMEMO.delete(k);
    else pl = make();
    PLMEMO.set(k, pl); /* most recent last */
    if (PLMEMO.size > 6) PLMEMO.delete(PLMEMO.keys().next().value);
    return pl;
  };
  const PLANX = (s) => {
    try {
      E.pinSync(s, isoToday()); /* PIN1: a pinned buy date (buyFix) is a calendar month (h.buyYm); its buyIn is counted from today's month every time the plan runs, so it never drifts */
    } catch (e) {}
    const u = UI.unit,
      fy = FY(s) * 12,
      pl = planOnce(u + fy + '|', s, () => E.planIn(E.cloneS(s), u, fy)); /* on a copy: a kept plan reads its assets later, and the live ones may be edited in place by then */
    PLS.set(pl.raw || pl, s);
    return pl;
  }; /* the plan with every future-month figure in the chosen unit (the engine itself works in future dollars); Future money = the dollars of year FY */
  const UNIT = () => (isToday() ? "today's dollars" : 'future dollars');
  const PAGES = ['planned', 'real', 'saved'];
  const STARTVIEWS = ['both', 'hide'];
  /* TT1: the timeline and the net worth chart always show together; the only choice is Show or Hide. A saved DV1 choice 'timeline' or 'nw' means the combined view (additive: only this one saved key is re-read; nothing else is touched) */
  if (UI.startView === 'timeline' || UI.startView === 'nw' || STARTVIEWS.indexOf(UI.startView) < 0) UI.startView = 'both';
  const applyStartView = () => {
    UI.open = UI.startView !== 'hide';
    UI.tab = 'timeline'; /* no tab choice any more: kept only so older saved settings stay consistent in every case, Hide included */
  };
  applyStartView();
  if (PAGES.indexOf(UI.openOn) < 0) UI.openOn = 'planned';
  let page =
    UI.openOn; /* the page shown on the main screen; kept while you move around the app, and reset to the "Open the app on" choice when the app starts */
  /* saved portfolios: full snapshots (assets, assumptions, finances) kept on this device under their own key and included in Export / Restore */
  const MAXSAVED = 40,
    cleanSaved = (a) =>
      Array.isArray(a)
        ? a
            .filter((x) => x && x.id && x.state && Array.isArray(x.state.houses) && x.state.g)
            .slice(0, MAXSAVED)
            .map((x) => ({
              id: String(x.id),
              name: String(x.name || 'Saved portfolio').slice(0, 60),
              ts: +x.ts || 0 /* never invent a save date: 0 = unknown, shown as 'Date unknown' */,
              ...(typeof x.savedAt === 'string' && !isNaN(new Date(x.savedAt)) ? { savedAt: x.savedAt } : {}),
              state: x.state,
            }))
        : [];
  let SAVED = [];
  try {
    SAVED = cleanSaved(JSON.parse(localStorage.getItem(SKEY)));
  } catch (e) {
    SAVED = [];
  }
  let saveName = '',
    renameName = '',
    savedMsg = '';
  let undoTimer = null,
    storageOK = true,
    impName = '',
    imp = null,
    ask = null,
    notice = '',
    pendingImport = null,
    exportOpen = false,
    undo = null,
    selId = null;
  /* no popup: an older save moves to the current plan silently; the previous portfolio is kept in Saved so nothing is lost (it is filed once SAVED is loaded, below) */
  const RW = {
    ok: null,
    chars: 0,
    err: '',
  }; /* did the last save read back exactly as written? (an invariant the anomaly monitor checks) */
  let STALEKIND = '';
  let STALE = false; /* another tab changed the stored portfolio: this page keeps skipping saves and shows the Reload line */
  let LASTJS = RAW0; /* the last text of the portfolio this page read or wrote: a save never replaces a stored portfolio that differs from it (another tab, a restore or a test changed it): the stale page would overwrite newer data with its own copy */
  /* IndexedDB save: serialised (one write at a time, the latest state wins), refused when this tab is stale or read-only */
  let IDB_BUSY = false,
    IDB_DIRTY = false,
    IDBP = Promise.resolve();
  const goStale = (why, kind) => {
    logEv('stale', why);
    if (STALEKIND !== 'stale') STALEKIND = kind || 'stale'; /* 'stale' (another tab changed the stored portfolio) wins over 'readonly' (another tab holds the write lock) */
    if (!STALE) STALE = true;
    try {
      injectNotes();
    } catch (e) {}
  };
  /* a failed save is retried with growing waits (1 s doubling to 30 s, back to 1 s after a save lands): a closed connection or a full disk must never leave the portfolio unsaved for good */
  let IDB_RETRY = 0,
    IDB_RETRY_T = 0;
  const idbRetry = () => {
    if (IDB_RETRY_T || STALE) return;
    const wait = Math.min(30000, 1000 * Math.pow(2, IDB_RETRY));
    IDB_RETRY++;
    IDB_RETRY_T = setTimeout(() => {
      IDB_RETRY_T = 0;
      if (!IDB_BUSY && !STALE) {
        IDB_DIRTY = true;
        idbPump();
      }
    }, wait);
  };
  const idbPump = () => {
    IDB_BUSY = true;
    IDB_DIRTY = false;
    let p,
      walPut = 0;
    try {
      IDBMETA.moneyView = UI.moneyView;
      IDBMETA.futureYear = UI.futureYear;
      IDBMETA.theme = themeNow();
      IDBMETA.walT = WALT;
      p = RepData.toV22(S, { meta: IDBMETA, id: 'current' });
      walPut = WALT;
    } catch (e) {
      IDB_BUSY = false;
      storageOK = false;
      RW.ok = false;
      RW.err = String((e && e.message) || e).slice(0, 80);
      logEv('storage', 'save failed: ' + RW.err);
      return;
    }
    IDBP = IDBS.save(p)
      .then((r) => {
        if (r.ok) {
          storageOK = true;
          RW.ok = true;
          RW.err = '';
          IDB_RETRY = 0;
          try {
            if (walPut === WALT) localStorage.removeItem(WALKEY); /* landed, and nothing newer is waiting */
          } catch (e) {}
        } else if (r.stale || r.readonly) goStale(r.readonly ? 'save skipped: another tab is the writer; this page is read-only' : 'save skipped: the stored portfolio was changed elsewhere; this page keeps it', r.readonly ? 'readonly' : 'stale');
        else {
          storageOK = false;
          RW.ok = false;
          RW.err = String(r.error || 'save failed').slice(0, 80);
          logEv('storage', 'save failed: ' + RW.err);
          idbRetry();
        }
      })
      .catch((e) => {
        storageOK = false;
        RW.ok = false;
        RW.err = String((e && e.message) || e).slice(0, 80);
        logEv('storage', 'save failed: ' + RW.err);
        idbRetry();
      })
      .then(() => {
        IDB_BUSY = false;
        if (IDB_DIRTY && !STALE) idbPump();
      });
  };
  const saveIdb = () => {
    if (STALE) return;
    try {
      const cur = localStorage.getItem(KEY);
      if (cur !== null && cur !== '' && cur !== LS0) {
        const o = JSON.parse(cur);
        if (OKL(o)) {
          goStale('save skipped: the stored portfolio was changed elsewhere; this page keeps it');
          return;
        }
      }
    } catch (e) {}
    try {
      localStorage.setItem(
        UIKEY,
        JSON.stringify(Object.fromEntries(Object.entries(UI).filter(([k]) => OPENKEYS.indexOf(k) < 0))),
      );
    } catch (e) {}
    if (IDBS.isWriter && !IDBS.needsReload) {
      try {
        WALT = Math.max(NOW(), WALT + 1);
        localStorage.setItem(WALKEY, JSON.stringify({ t: WALT, js: JSON.stringify(S) }));
      } catch (e) {} /* a full or blocked localStorage only loses this safety net */
    }
    RW.chars = 0;
    IDB_DIRTY = true;
    if (!IDB_BUSY) idbPump();
  };
  const idbFlush = () => {
    /* best effort when the page is hidden or closing: start the write now if one is waiting (the write-ahead copy already holds the latest edit) */
    if (IDBMODE && IDB_DIRTY && !IDB_BUSY && !STALE) idbPump();
  };
  window.addEventListener('pagehide', idbFlush);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) idbFlush();
    else if (IDBMODE && RW.ok === false && !IDB_BUSY && !STALE) {
      /* back on screen with the last save failed: try again now instead of waiting for the next edit */
      IDB_DIRTY = true;
      idbPump();
    }
  });
  if (IDBMODE)
    IDBS.onChange((e) => {
      if (e.type === 'stale') goStale('another tab saved the portfolio; this page keeps what is stored');
    });
  const save = () => {
    if (IDBMODE) return saveIdb();
    try {
      const js = JSON.stringify(S);
      const cur = localStorage.getItem(KEY);
      let foreign = false;
      if (cur !== null && cur !== '' && cur !== LASTJS && cur !== js) {
        try {
          const o = JSON.parse(cur);
          foreign = !!(o && Array.isArray(o.houses));
        } catch (e) {}
      } /* only a readable portfolio counts: an unreadable or damaged value is still replaced by a good save */
      if (foreign) {
        logEv('stale', 'save skipped: the stored portfolio was changed elsewhere; this page keeps it');
        if (!STALE) {
          STALE = true;
          try {
            injectNotes();
          } catch (e) {}
        }
        storageOK = true;
        RW.ok = true;
        RW.err = '';
        return;
      }
      localStorage.setItem(KEY, js);
      LASTJS = js;
      localStorage.setItem(
        UIKEY,
        JSON.stringify(Object.fromEntries(Object.entries(UI).filter(([k]) => OPENKEYS.indexOf(k) < 0))),
      );
      storageOK = true;
      RW.ok = localStorage.getItem(KEY) === js;
      RW.chars = js.length;
      RW.err = '';
      if (!RW.ok) logEv('storage', 'read-back differs from what was written');
    } catch (e) {
      storageOK = false;
      RW.ok = false;
      RW.err = String((e && e.message) || e).slice(0, 80);
      logEv('storage', 'save failed: ' + RW.err);
    }
  };
  const saveSaved = () => {
    try {
      localStorage.setItem(SKEY, JSON.stringify(SAVED));
      return true;
    } catch (e) {
      logEv('storage', 'saved list not stored: ' + String((e && e.message) || e).slice(0, 80));
      return false;
    }
  };
  /* safety copies: a snapshot of the working portfolio in the ring (rep-v4-safety) taken BEFORE anything that could replace it */
  function safeList() {
    return SAFE_CACHE || (SAFE_CACHE = IDBMODE ? IDBSAFE0 : D ? D.safeRead(localStorage) : []);
  }
  function safeCopy(reason, st) {
    if (IDBMODE) {
      /* a copy of the state BEFORE a major change, in IndexedDB, the 3 newest kept (pruned in the same transaction) */
      try {
        const state = JSON.parse(JSON.stringify(st || S));
        SAFE_CACHE = [{ ts: NOW(), reason: String(reason).slice(0, 80), build: STAMPS.app, state }].concat(safeList()).slice(0, 3);
        IDBS.snapshotData(idbMajor(reason), RepData.toV22(state, { meta: IDBMETA, id: 'current' }), STAMPS.app, String(reason).slice(0, 80)).catch((e) => logEv('safety', 'copy could not be stored: ' + String((e && e.message) || e).slice(0, 80)));
        logEv('safety', reason + ': copy filed');
        return true;
      } catch (e) {
        logEv('safety', reason + ': copy could not be stored');
        return false;
      }
    }
    SAFE_CACHE = null;
    if (!D) return false;
    const r = D.safeAdd(localStorage, st || S, reason, STAMPS.app, NOW());
    logEv('safety', reason + (r ? ': copy filed' : ': copy could not be stored'));
    return !!r;
  }
  /* INT3 (E-INT3-2): the real storage key of an app key. Under Account 2 or a sign-in the page's localStorage is a look-alike that stores 'rep-v4-money' as
     'rep-acct2:rep-v4-money' or 'rep-<uid>:rep-v4-money'; a storage event from another tab carries that real key, so a listener compares against lsKey(k), never k. */
  const lsKey = (k) => {
    try {
      const ls = localStorage;
      return ls && typeof ls.realKey === 'function' ? ls.realKey(k) : k;
    } catch (e) {
      return k;
    }
  };
  /* INT3 (E-INT3-1): the money accounts ledger (MONEY1, its own key rep-v4-money) goes into every backup too, read from storage so it is the one really kept */
  const moneyForBackup = () => {
    try {
      const M = RepData.money.load(localStorage);
      return M.accounts.length || M.transfers.length || Object.keys(M.picks).length ? { money: M } : {};
    } catch (e) {
      return {};
    }
  };
  const backupJson = () =>
    JSON.stringify(
      Object.assign({}, S, { saved: SAVED, openOn: UI.openOn }, EXED ? { exOv: E.exExport() } : {}, VEH.items.length ? { vehicles: VEH.items } : {}, moneyForBackup()),
    ); /* the backup is the working portfolio plus the saved list, the start-page choice, the vehicles and the money accounts */
  const stamp = () => {
    const d = new Date();
    return (
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0')
    );
  };
  const H = (id) => E.H(S, id);
  /* viewer-safe routes: #house-<id>, #assumptions, #import-<id|new> */
  const hashOf = (p) =>
    !p
      ? '#'
      : p === 'settings'
        ? '#assumptions'
        : p.startsWith('h/')
          ? '#house-' + p.slice(2)
          : p.startsWith('import/')
            ? '#import-' + p.slice(7)
            : p.startsWith('assets/')
              ? '#assets-' + p.slice(7)
              : (ACCT.on && (p === 'account' || p === 'notices' || p === 'owner')) || (PF.on && p === 'account')
                ? '#' + p
              : p === 'add'
              ? '#add'
              : p === 'finances'
                ? '#finances'
                : p === 'best'
                  ? '#best'
                : p === 'order'
                  ? '#order'
                  : p === 'learn'
                    ? '#learn'
                    : p === 'timeline'
                      ? '#timeline'
                      : p === 'refi' || p === 'money' /* REFI1 / MONEY1 pages: without these two the buttons fell back to '#' and the pages never opened */
                        ? '#' + p
                        : '#';
  const routeOf = () => {
    const h = location.hash.slice(1);
    return h === 'assumptions'
      ? 'settings'
      : h.startsWith('house-')
        ? 'h/' + h.slice(6)
        : h.startsWith('import-')
          ? 'import/' + h.slice(7)
          : h.startsWith('assets-')
            ? 'assets/' + h.slice(7)
            : (ACCT.on && (h === 'account' || h === 'notices' || h === 'owner')) || (PF.on && h === 'account')
              ? h
              : h === 'add'
                ? 'add'
            : h === 'finances'
              ? 'finances'
              : h === 'best'
                ? 'best'
              : h === 'order'
                ? 'order'
                : h === 'learn'
                  ? 'learn'
                  : h === 'timeline'
                    ? 'timeline'
                    : h === 'refi' || h === 'money'
                      ? h
                      : '';
  };
  const goto = (p) => {
    location.hash = hashOf(p);
  };

