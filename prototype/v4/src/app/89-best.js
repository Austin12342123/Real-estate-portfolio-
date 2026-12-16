  /* ---------- BA0: BEST AVAILABLE (route #best). Ranks the example catalog for the user's plan with E.bestAvailable (pure engine, see src/engine/93-best.js) and lists the top picks as cards.
     Every number on a card comes from the engine result; 'Add to plan' appends the example as the LAST planned asset through the same call the Add screen makes for an example (E.bestAsset = E.exampleAsset + its name,
     then E.register + S.houses.push). It never replaces or reorders anything. The scan runs in small steps so the page stays responsive; results are memoised by the engine. ---------- */
  const BEST = { sort: 'networth', type: 'all', price: 'any', region: 'all', loan: 'all', scanning: false, done: false, tok: 0, key: '', scan: null, live: '', liveAt: 0, seen: {}, press: false, par: null, parOff: false, mode: 'thread' };
  const BEST_SORT_LBL = [
    ['networth', 'Net worth at plan end'],
    ['cashflow', 'Cash flow'],
    ['coc', 'Cash on cash'],
    ['dscr', 'DSCR'],
    ['cash', 'Least cash needed'],
    ['soonest', 'Soonest bought'] /* BA12: the earliest month the plan can buy it (the planner's purchase month, as in Can I buy this?) */,
  ];
  const BEST_TYPE_LBL = [
    ['all', 'Let the app pick'] /* BA10: value 'all' = the filter is unset and the app chooses (saved as 'auto') */,
    ['house', 'Homes'],
    ['multi', 'Multi-family'],
    ['commercial', 'Commercial'],
    ['business', 'Business'],
  ];
  const BEST_PRICE = [
    ['any', 'Let the app pick', 0, 0],
    ['lo', 'Under $250K', 0, 250000],
    ['mid', '$250K to $1M', 250000, 1000000],
    ['hi', 'Over $1M', 1000000, 0],
  ];
  /* BA7: the user's filter choices are saved under 'rep-v4-best-filters' (the storage shim prefixes every rep-v4 key with the signed-in account, so each account keeps its own); every read and write is guarded */
  const BEST_FKEY = 'rep-v4-best-filters';
  (function bestLoadFilters() {
    try {
      const o = JSON.parse(localStorage.getItem(BEST_FKEY) || 'null');
      if (!o || typeof o !== 'object') return;
      if (BEST_SORT_LBL.some((x) => x[0] === o.sort)) BEST.sort = o.sort;
      /* BA10: 'auto' (Let the app pick) is stored for an unset filter; the older saved 'all' / 'any' mean the same and keep working */
      if (o.type === 'auto') BEST.type = 'all';
      else if (BEST_TYPE_LBL.some((x) => x[0] === o.type)) BEST.type = o.type;
      if (o.price === 'auto') BEST.price = 'any';
      else if (BEST_PRICE.some((x) => x[0] === o.price)) BEST.price = o.price;
      if (o.region === 'auto') BEST.region = 'all';
      else if (typeof o.region === 'string' && o.region.length < 60) BEST.region = o.region;
      if (o.loan === 'auto') BEST.loan = 'all';
      else if (typeof o.loan === 'string' && o.loan.length < 60) BEST.loan = o.loan;
    } catch (e) {}
  })();
  const bestSaveFilters = () => {
    try {
      localStorage.setItem(BEST_FKEY, JSON.stringify({ sort: BEST.sort, type: BEST.type === 'all' ? 'auto' : BEST.type, price: BEST.price === 'any' ? 'auto' : BEST.price, region: BEST.region === 'all' ? 'auto' : BEST.region, loan: BEST.loan === 'all' ? 'auto' : BEST.loan }));
    } catch (e) {}
  };
  /* a saved region or loan that the catalog no longer has counts as 'all' */
  const bestFacetMemo = {};
  const bestFacets = () => {
    const p = BEST_PRICE.find((x) => x[0] === BEST.price) || BEST_PRICE[0],
      fk = BEST.type + '|' + BEST.price,
      F = bestFacetMemo[fk] || (bestFacetMemo[fk] = E.bestFacets({ types: BEST.type === 'all' ? null : [BEST.type], minPrice: p[2], maxPrice: p[3] })); /* BA10: the pool never changes while the page is open, so each Type x Price answer is computed once. BA5: only the regions and loans valid for the chosen Type and Price, each with 10 or more examples */
    if (BEST.region !== 'all' && !F.regions.some((r) => r.id === BEST.region)) BEST.region = 'all';
    if (BEST.loan !== 'all' && !F.loans.some((r) => r.id === BEST.loan)) BEST.loan = 'all';
    return F;
  };
  const bestOpts = () => {
    bestFacets();
    const p = BEST_PRICE.find((x) => x[0] === BEST.price) || BEST_PRICE[0];
    return { sort: BEST.sort, types: BEST.type === 'all' ? null : [BEST.type], minPrice: p[2], maxPrice: p[3], region: BEST.region === 'all' ? null : BEST.region, loanId: BEST.loan === 'all' ? null : BEST.loan, limit: 10, autoPick: true, cfFirst: true, floors: { homesPos: 5, over: 3, overAt: 400 } /* BA10: Let the app pick; money-making first; at least 5 cash-flowing homes and 3 assets over $400 a month in the list when the plan can buy them */ };
  };
  /* BA6: the scan restarts when the filters OR the user's state change: assets, Finances (S.p), Settings (S.g), vehicles (E.bestFp covers all of them) */
  const bestKeyNow = () => (VEH_SYNC(), JSON.stringify([BEST.type, BEST.price, BEST.region, BEST.loan, E.bestFp(S)]));
  const bestTypeName = (c) => (BEST_TYPE_LBL.find((x) => x[0] === c) || [0, c])[1];
  /* BA8: while the scan runs the page shows the best-so-far list (E.bestScan partial()), refreshed in place at most every 450 ms (first one after about 0.6 s), under a progress line; the finished scan renders as before */
  const bestProgText = (p) => 'Scanned ' + p.checked + ' of ' + p.scanned + (p.prefiltered ? ' (' + p.prefiltered + ' ruled out quickly)' : '') + '. Best so far shown below; it can still change.';
  const bestCountText = (R, p) => `Best ${R.list.length} so far, of ${R.feasibleCount} that fit among ${p.checked} checked`;
  /* BA9: the best-so-far list is patched in place: only when the ranked ids or their order change, and by cards (keyed by result id), so a button that is focused or pressed is never replaced, a card the finger is on does not move, and hover stays.
     While a button in the list has focus or is pressed the patch waits for the next tick. The scan region is aria-live off (nothing is announced while it changes); the finished scan announces once (bestAnnounce). */
  const bestLiveHtml = (R, p) =>
    R.list.length
      ? `<p class="note bcount" data-testid="best-count">${esc(bestCountText(R, p))}</p><div data-testid="best-list">${R.list.map((r, i) => bestCard(r, i, S.houses.filter((h) => h.status !== 'owned').length)).join('')}</div>`
      : '';
  function bestLive(sc, p) {
    const R = sc.partial({ sort: BEST.sort, limit: 10 });
    R.list.forEach((r) => (BEST.seen[r.id] = r)); /* a card on screen can always be added, even if a deferred patch has not removed it yet */
    const box = app.querySelector('[data-testid=best-live]');
    const held = box && box.contains(document.activeElement) && /^(BUTTON|A|SELECT|INPUT)$/.test(document.activeElement.tagName);
    if (held || BEST.press) return; /* keep BEST.res as the cards on screen; the next tick patches */
    BEST.res = R;
    BEST.live = bestLiveHtml(R, p);
    if (!box) return;
    const cnt = box.querySelector('[data-testid=best-count]'),
      list = box.querySelector('[data-testid=best-list]');
    if (!R.list.length) {
      if (cnt || list) box.innerHTML = '';
      return;
    }
    if (!cnt || !list) {
      box.innerHTML = BEST.live;
      return;
    }
    cnt.textContent = bestCountText(R, p);
    const have = {};
    [].forEach.call(list.children, (el) => (have[el.dataset.bestid] = el));
    const nPlan = S.houses.filter((h) => h.status !== 'owned').length;
    R.list.forEach((r, i) => {
      let el = have[r.id];
      if (!el) {
        const t = document.createElement('div');
        t.innerHTML = bestCard(r, i, nPlan);
        el = t.firstElementChild;
      }
      if (list.children[i] !== el) list.insertBefore(el, list.children[i] || null);
      const pk = el.querySelector('[data-pick]');
      if (pk && pk.textContent !== String(i + 1)) pk.textContent = String(i + 1);
    });
    const keep = {};
    R.list.forEach((r) => (keep[r.id] = 1));
    [].slice.call(list.children).forEach((el) => {
      if (!keep[el.dataset.bestid]) el.remove();
    });
  }
  /* BA9: the worker pool (see E.bestParallel). Workers are built from the engine source that is already in the page (the inline script of artifact.html, or engine.js from the cache for index.html) as a Blob URL; if anything about that fails (no Worker, sandbox/CSP,
     file://, a state that cannot be cloned, no answer in 4 s, an error) the pool is dropped for the rest of the session and the in-thread scan finishes the work: same results, only slower. */
  let bestEngSrc = null;
  const bestEngineSource = () =>
    bestEngSrc ||
    (bestEngSrc = new Promise((res) => {
      const inl = [].find.call(document.scripts, (x) => !x.src && x.textContent.indexOf('Portfolio finance engine v4') >= 0);
      if (inl) return res(inl.textContent);
      fetch('engine.js')
        .then((r) => (r.ok ? r.text() : null))
        .then(res, () => res(null));
    }));
  const bestWorkerCount = () => {
    const hc = +navigator.hardwareConcurrency || 2;
    return hc <= 1 ? 0 : Math.max(2, Math.min(4, hc - 1));
  };
  let bestPoolWs = null,
    bestPoolTimer = 0;
  const bestPoolEnd = () => {
    (bestPoolWs || []).forEach((w) => {
      try {
        w.terminate();
      } catch (e) {}
    });
    bestPoolWs = null;
  };
  async function bestPoolGet() {
    clearTimeout(bestPoolTimer);
    if (bestPoolWs) return bestPoolWs;
    if (BEST.parOff || typeof Worker === 'undefined' || typeof Blob === 'undefined' || !window.URL || !URL.createObjectURL || bestWorkerCount() < 2) return null;
    const src = await bestEngineSource();
    if (!src) return null;
    if (bestPoolWs) return bestPoolWs;
    try {
      const url = URL.createObjectURL(new Blob([src + '\n;(' + E.bestWorkerInit.toString() + ')(self);'], { type: 'text/javascript' }));
      bestPoolWs = Array.from({ length: bestWorkerCount() }, () => new Worker(url));
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      bestPoolWs = null;
      return null;
    }
    return bestPoolWs;
  }
  async function bestPoolAttach(sc, tok, own) {
    let ws = null;
    try {
      ws = await bestPoolGet();
    } catch (e) {}
    if (!ws || tok !== BEST.tok || sc.progress().finished) return;
    const off = (why) => {
      BEST.parOff = true;
      BEST.mode = 'thread';
      bestPoolEnd();
    };
    BEST.mode = 'workers';
    const par = (own.par = BEST.par = E.bestParallel(sc, ws, S, { chunk: 3, onFail: off }));
    setTimeout(() => {
      if (tok === BEST.tok && !par.failed() && !par.ready()) par.abort('no worker answered in 4 s');
    }, 4000);
  }
  /* the one message a screen reader gets for a finished scan (a polite status node that exists on the page, filled after the page is drawn) */
  function bestAnnounce(R) {
    const n = R.feasibleCount,
      msg = 'Scan finished: ' + (n ? n + (n === 1 ? ' asset fits' : ' assets fit') : 'no assets fit') + ' your plan.';
    setTimeout(() => {
      const el = app.querySelector('[data-testid=best-announce]');
      if (el) {
        el.dataset.mode = BEST.mode;
        el.textContent = msg;
      }
    }, 150);
  }
  function bestStart() {
    const k = bestKeyNow();
    if (BEST.key === k && (BEST.scanning || BEST.done)) return;
    BEST.key = k;
    BEST.done = false;
    BEST.scanning = true;
    BEST.res = null;
    BEST.live = '';
    BEST.prog = null;
    BEST.seen = {};
    BEST.par = null;
    BEST.mode = 'thread';
    BEST.liveAt = Date.now() + 150; /* the first list appears after about 0.6 s */
    if (BEST.scan) BEST.scan.cancel();
    const tok = ++BEST.tok,
      sc = (BEST.scan = E.bestScan(S, Object.assign(bestOpts(), { limit: 10 })));
    const own = { par: null }; /* this scan's own pool driver: a stale step loop must cancel only its own, never the newer scan's (BEST.par) */
    bestPoolAttach(sc, tok, own);
    const step = () => {
      if (tok !== BEST.tok || routeOf() !== 'best') {
        sc.cancel();
        if (own.par) own.par.cancel();
        clearTimeout(bestPoolTimer);
        bestPoolTimer = setTimeout(bestPoolEnd, 20000);
        if (tok === BEST.tok) {
          BEST.key = ''; /* left the page mid-scan: start again next time */
          BEST.scanning = false;
        }
        return;
      }
      /* with workers answering, this thread only reads progress (it stays free for taps); until then, or after a failure, it runs the planner itself */
      const pooled = BEST.par && !BEST.par.failed() && BEST.par.ready() > 0,
        p = pooled ? sc.progress() : sc.step(40);
      if (!p.finished) {
        const n = app.querySelector('[data-testid=best-progress]');
        if (n) {
          n.textContent = bestProgText(p);
          n.dataset.mode = BEST.mode; /* 'workers' or 'thread' (tests and bug reports) */
        }
        BEST.prog = p;
        if (Date.now() - BEST.liveAt >= 450) {
          BEST.liveAt = Date.now();
          bestLive(sc, p);
        }
        setTimeout(step, pooled ? 50 : 0);
        return;
      }
      BEST.scanning = false;
      BEST.done = true;
      BEST.live = '';
      clearTimeout(bestPoolTimer);
      bestPoolTimer = setTimeout(bestPoolEnd, 20000);
      render();
      bestAnnounce(BEST.res || { feasibleCount: 0 });
    };
    setTimeout(step, 0);
  }
  const bestChips = (list, cur, attr, tid) =>
    list.map((x) => `<button type="button" class="chip${x[0] === cur ? ' on' : ''}" ${attr}="${x[0]}" aria-pressed="${x[0] === cur}" data-testid="${tid}-${x[0]}">${esc(x[1])}</button>`).join('');
  /* optional catalog fields (region, beds, baths, sqft): shown only when the entry has them */
  function bestFacts(ex) {
    const n = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0),
      o = [];
    if (ex.region) o.push(esc(ex.region));
    if (n(ex.beds)) o.push(r2(n(ex.beds), 1) + ' bd');
    if (n(ex.baths)) o.push(r2(n(ex.baths), 1) + ' ba');
    if (n(ex.sqft)) o.push(Math.round(n(ex.sqft)).toLocaleString('en-US') + ' sqft');
    return o.length ? `<p class="note bcfacts" data-testid="best-facts">${o.join(' · ')}</p>` : '';
  }
  function bestCard(r, i, nPlan) {
    const kv = (l, v, tid) => `<div><dt>${l}</dt><dd data-testid="${tid}">${v}</dd></div>`;
    return `<article class="card bestcard" data-testid="best-card" data-bestid="${esc(r.id)}">
      <div class="bchead"><b data-testid="best-name">${esc(r.name)}</b><span class="vchip ${r.feasible ? (r.verdict === 'tight' ? 'tight' : 'yes') : 'no'}" data-testid="best-verdict">${r.feasible ? (r.verdict === 'tight' ? 'Tight' : 'Fits') : 'Not yet'}</span></div>
      <p class="note bcsub">${r.feasible ? 'Pick' : 'Example'} <span data-pick>${i + 1}</span> · ${esc(bestTypeName(r.cat))}${r.tierName && r.tierName !== 'Catalog' ? ' · ' + esc(r.tierName) : ''} · <span data-testid="best-price">${$k(r.price)}</span></p>
      ${bestFacts(r.ex)}<dl class="bkv">${kv('Cash needed', $k(r.cash), 'best-cash')}${kv('Cash flow', $s(r.cf) + '/mo', 'best-cf')}${kv('DSCR', r.dscr == null ? 'No loan' : r.dscr.toFixed(2), 'best-dscr')}${kv('Net worth added', $s(r.nwGain), 'best-nw')}${kv('Cash on cash', r.coc == null ? 'n/a' : r2(r.coc, 1) + '%/yr', 'best-coc')}<div><dt>Bought</dt><dd data-testid="best-when" data-month="${isFinite(r.month) ? Math.max(0, Math.round(r.month)) : ''}">${esc(E.bestWhenText(r.month, E.bestBase(S).simYears, window.RepDate && RepDate.dtm))}</dd></div></dl>
      <p class="bwhy" data-testid="best-why">${esc(r.why)}</p>${r.dscr != null && r.dscr >= 1 && r.cf < 0 ? '<p class="note bdscr" data-testid="best-dscr-note">DSCR counts only the rent against the loan payment, tax, insurance and HOA. Cash flow also pays for empty months, repairs and management, so it can be negative while DSCR looks fine.</p>' : ''}
      <button type="button" class="btn" data-bestadd="${esc(r.id)}" data-testid="best-add" aria-label="Add ${esc(r.name)} to your plan as asset ${nPlan + 1}">Add to plan</button>
    </article>`;
  }
  const r2 = (n, d) => String(+(+n).toFixed(d));
  function bestSelects() {
    const F = bestFacets(),
      sel = (lbl, attr, tid, cur, opts) =>
        `<label class="bsel"><span class="lb">${lbl}</span><select class="loansel" ${attr} aria-label="${lbl}" data-testid="${tid}">${opts.map((o) => `<option value="${esc(o[0])}"${o[0] === cur ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
    return (
      '<div class="bselrow">' +
      (F.regions.length ? sel('Region', 'data-bestregion', 'best-region', BEST.region, [['all', 'Let the app pick']].concat(F.regions.map((r) => [r.id, r.id + ' (' + r.n + ')']))) : '') +
      sel('Loan', 'data-bestloan', 'best-loan', BEST.loan, [['all', 'Let the app pick']].concat(F.loans.map((l) => [l.id, l.name + ' (' + l.n + ')']))) +
      '</div>'
    );
  }
  /* the filters in force, in words, with one tap to clear them all (sort is not a filter) */
  function bestActive() {
    const a = [];
    if (BEST.type !== 'all') a.push(bestTypeName(BEST.type));
    if (BEST.price !== 'any') a.push((BEST_PRICE.find((x) => x[0] === BEST.price) || [0, ''])[1]);
    if (BEST.region !== 'all') a.push(BEST.region);
    if (BEST.loan !== 'all') a.push(((bestFacetMemo.all || (bestFacetMemo.all = E.bestFacets())).loans.find((l) => l.id === BEST.loan) || { name: BEST.loan }).name);
    return a.length
      ? `<div class="bactive" data-testid="best-active"><span class="note" data-testid="best-active-list">Showing only: ${a.map(esc).join(' · ')}</span><button type="button" class="btn ghost" data-bestclear data-testid="best-clear">Clear all filters</button></div>`
      : '';
  }
  /* BA10: what the app chose, in plain words (the filters left on 'Let the app pick' are the app's to choose; the list below says which regions, types and loans it picked) */
  function bestPickedHtml(R) {
    const o = bestOpts(),
      words = E.bestPickedWords(o),
      nm = (id) => ((bestFacetMemo.all || (bestFacetMemo.all = E.bestFacets())).loans.find((l) => l.id === id) || { name: id }).name,
      parts = R && R.list && R.list.length ? E.bestCoverParts(R.list, bestTypeName, nm) : []; /* E-BA12-1: each list without repeats (three loans are all called 'Cash purchase') */
    const how =
      BEST.sort === 'soonest'
        ? 'Soonest bought: examples your plan can buy come first, in the order your plan could buy them (the same buy month as Can I buy this?). Ties go to the one that adds more net worth.'
        : 'Examples your plan can buy come first, and ones that make money each month come before the rest.';
    return `<p class="note bpicked" data-testid="best-picked" style="margin:var(--gs) 0 0">${esc(words)}${parts.length ? ' ' + esc('They cover ' + parts.join(' · ') + '.') : ''} ${esc(how + ' When your plan can buy them, the list keeps at least 5 homes with positive cash flow and 3 assets over $400 a month, even if they rank lower.')}</p>`;
  }
  function bestPage() {
    bestStart();
    const nPlan = S.houses.filter((h) => h.status !== 'owned').length;
    let body;
    if (!BEST.done) body = `<section class="card" data-testid="best-scan" aria-live="off"><p class="note" data-testid="best-progress" style="margin:0">${BEST.prog ? esc(bestProgText(BEST.prog)) : 'Trying the examples as your next purchase...'}</p></section><div data-testid="best-live" aria-live="off">${BEST.live}</div>`;
    else {
      const R = E.bestAvailable(S, bestOpts());
      BEST.res = R;
      /* BA5: when fewer than 10 matching examples are affordable, the ones the plan cannot afford yet fill the list up to 10 in their own section (each card says why) */
      const X = R.list.length < 10 && R.scanned ? E.bestAvailable(S, Object.assign(bestOpts(), { includeInfeasible: true, limit: 10 })).list.filter((r) => !r.feasible) : [];
      R.extra = X;
      const cap = R.capped ? ` · Showing the best ${R.scanned} of ${R.pool} matching examples (the filters narrow it down)` : '';
      body = R.none && !X.length
        ? `<section class="card" data-testid="best-none"><b>Nothing fits right now</b><p class="note" data-testid="best-none-why" style="margin:4px 0 0">${esc(R.none)}</p></section>`
        : (R.list.length ? `<p class="note bcount" data-testid="best-count">${R.list.length} of ${R.feasibleCount} that fit${R.rejected.length ? ' · ' + R.rejected.length + ' left out because your plan cannot buy them next' : ''}${cap}</p><div data-testid="best-list">${R.list.map((r, i) => bestCard(r, i, nPlan)).join('')}</div>` : `<p class="note bcount" data-testid="best-count">None of the ${R.scanned} matching examples fit your plan right now${cap}</p><div data-testid="best-list"></div>`) +
          (X.length ? `<section data-testid="best-unaff"><h3 class="bsec">Not affordable with your plan yet</h3><p class="note bcount" data-testid="best-unaff-note">${R.none ? esc(R.none) : 'Your plan cannot buy these next as it is. Each card says why.'}</p><div data-testid="best-unaff-list">${X.map((r, i) => bestCard(r, R.list.length + i, nPlan)).join('')}</div></section>` : '');
    }
    return `<div class="top"><button class="ic" data-go="" aria-label="Back" data-testid="best-back">‹</button><h2>Best available</h2></div>
    <section class="card" data-testid="best-intro"><p class="note" style="margin:0 0 var(--gs)">Each example is tried as your next planned purchase (number ${nPlan + 1}) and ranked for your plan. Net worth is at your plan end, in today's dollars. These are typical examples, not live listings or quotes.</p>
    <div class="f head"><span class="lb">Rank by</span></div><div class="chips bestflt" role="group" aria-label="Rank by" data-testid="best-sorts">${bestChips(BEST_SORT_LBL, BEST.sort, 'data-bestsort', 'best-sort')}</div>
    <div class="f head"><span class="lb">Type</span></div><div class="chips bestflt" role="group" aria-label="Type" data-testid="best-types">${bestChips(BEST_TYPE_LBL, BEST.type, 'data-besttype', 'best-type')}</div>
    <div class="f head"><span class="lb">Price</span></div><div class="chips bestflt" role="group" aria-label="Price" data-testid="best-prices">${bestChips(BEST_PRICE, BEST.price, 'data-bestprice', 'best-price')}</div>${bestSelects()}${bestActive()}${bestPickedHtml(BEST.done ? BEST.res : null)}</section>${body}<p class="bsr" role="status" aria-live="polite" data-testid="best-announce"></p>`;
  }
  app.addEventListener('click', (e) => {
    const t = e.target;
    let n;
    if ((n = t.closest('[data-bestclear]'))) {
      BEST.type = 'all';
      BEST.price = 'any';
      BEST.region = 'all';
      BEST.loan = 'all';
      bestSaveFilters();
      render();
      return;
    }
    if ((n = t.closest('[data-bestsort]'))) {
      BEST.sort = n.dataset.bestsort;
      bestSaveFilters();
      render();
      return;
    }
    if ((n = t.closest('[data-besttype]'))) {
      BEST.type = n.dataset.besttype;
      bestSaveFilters();
      render();
      return;
    }
    if ((n = t.closest('[data-bestprice]'))) {
      BEST.price = n.dataset.bestprice;
      bestSaveFilters();
      render();
      return;
    }
    if ((n = t.closest('[data-bestadd]'))) {
      const r = (BEST.res && BEST.res.list.concat(BEST.res.extra || []).find((x) => x.id === n.dataset.bestadd)) || BEST.seen[n.dataset.bestadd];
      if (!r) return;
      const h = E.bestAsset(r.ex);
      E.register(S, h);
      S.houses.push(h);
      selId = null;
      page = 'planned';
      BEST.key = '';
      BEST.done = false;
      save();
      goto('h/' + h.id);
    }
  });
  /* BA9: a finger or mouse button held on a card pauses list patches until it is released */
  app.addEventListener('pointerdown', (e) => {
    if (e.target.closest && e.target.closest('[data-testid=best-live]')) BEST.press = true;
  });
  ['pointerup', 'pointercancel', 'click'].forEach((ev) => document.addEventListener(ev, () => setTimeout(() => (BEST.press = false), 0), true));
  app.addEventListener('change', (e) => {
    const t = e.target;
    if (t && t.matches && t.matches('[data-bestregion]')) BEST.region = t.value || 'all';
    else if (t && t.matches && t.matches('[data-bestloan]')) BEST.loan = t.value || 'all';
    else return;
    bestSaveFilters();
    render();
  });
