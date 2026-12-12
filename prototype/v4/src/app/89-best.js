  /* ---------- BA0: BEST AVAILABLE (route #best). Ranks the example catalog for the user's plan with E.bestAvailable (pure engine, see src/engine/93-best.js) and lists the top picks as cards.
     Every number on a card comes from the engine result; 'Add to plan' appends the example as the LAST planned asset through the same call the Add screen makes for an example (E.bestAsset = E.exampleAsset + its name,
     then E.register + S.houses.push). It never replaces or reorders anything. The scan runs in small steps so the page stays responsive; results are memoised by the engine. ---------- */
  const BEST = { sort: 'networth', type: 'all', price: 'any', region: 'all', loan: 'all', scanning: false, done: false, tok: 0, key: '', scan: null, live: '', liveAt: 0 };
  const BEST_SORT_LBL = [
    ['networth', 'Net worth at plan end'],
    ['cashflow', 'Cash flow'],
    ['coc', 'Cash on cash'],
    ['dscr', 'DSCR'],
    ['cash', 'Least cash needed'],
  ];
  const BEST_TYPE_LBL = [
    ['all', 'All'],
    ['house', 'Homes'],
    ['multi', 'Multi-family'],
    ['commercial', 'Commercial'],
    ['business', 'Business'],
  ];
  const BEST_PRICE = [
    ['any', 'Any price', 0, 0],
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
      if (BEST_TYPE_LBL.some((x) => x[0] === o.type)) BEST.type = o.type;
      if (BEST_PRICE.some((x) => x[0] === o.price)) BEST.price = o.price;
      if (typeof o.region === 'string' && o.region.length < 60) BEST.region = o.region;
      if (typeof o.loan === 'string' && o.loan.length < 60) BEST.loan = o.loan;
    } catch (e) {}
  })();
  const bestSaveFilters = () => {
    try {
      localStorage.setItem(BEST_FKEY, JSON.stringify({ sort: BEST.sort, type: BEST.type, price: BEST.price, region: BEST.region, loan: BEST.loan }));
    } catch (e) {}
  };
  /* a saved region or loan that the catalog no longer has counts as 'all' */
  const bestFacets = () => {
    const p = BEST_PRICE.find((x) => x[0] === BEST.price) || BEST_PRICE[0],
      F = E.bestFacets({ types: BEST.type === 'all' ? null : [BEST.type], minPrice: p[2], maxPrice: p[3] }); /* BA5: only the regions and loans valid for the chosen Type and Price, each with 10 or more examples */
    if (BEST.region !== 'all' && !F.regions.some((r) => r.id === BEST.region)) BEST.region = 'all';
    if (BEST.loan !== 'all' && !F.loans.some((r) => r.id === BEST.loan)) BEST.loan = 'all';
    return F;
  };
  const bestOpts = () => {
    bestFacets();
    const p = BEST_PRICE.find((x) => x[0] === BEST.price) || BEST_PRICE[0];
    return { sort: BEST.sort, types: BEST.type === 'all' ? null : [BEST.type], minPrice: p[2], maxPrice: p[3], region: BEST.region === 'all' ? null : BEST.region, loanId: BEST.loan === 'all' ? null : BEST.loan, limit: 10 };
  };
  /* BA6: the scan restarts when the filters OR the user's state change: assets, Finances (S.p), Settings (S.g), vehicles (E.bestFp covers all of them) */
  const bestKeyNow = () => (VEH_SYNC(), JSON.stringify([BEST.type, BEST.price, BEST.region, BEST.loan, E.bestFp(S)]));
  const bestTypeName = (c) => (BEST_TYPE_LBL.find((x) => x[0] === c) || [0, c])[1];
  /* BA8: while the scan runs the page shows the best-so-far list (E.bestScan partial()), refreshed in place at most every 450 ms (first one after about 0.6 s), under a progress line; the finished scan renders as before */
  const bestProgText = (p) => 'Scanned ' + p.checked + ' of ' + p.scanned + (p.prefiltered ? ' (' + p.prefiltered + ' ruled out quickly)' : '') + '. Best so far shown below; it can still change.';
  function bestLive(sc, p) {
    const R = sc.partial({ sort: BEST.sort, limit: 10 });
    BEST.res = R;
    BEST.live = R.list.length
      ? `<p class="note bcount" data-testid="best-count" role="status">Best ${R.list.length} so far, of ${R.feasibleCount} that fit among ${p.checked} checked</p><div data-testid="best-list">${R.list.map((r, i) => bestCard(r, i, S.houses.filter((h) => h.status !== 'owned').length)).join('')}</div>`
      : '';
    const n = app.querySelector('[data-testid=best-live]');
    if (n) n.innerHTML = BEST.live;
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
    BEST.liveAt = Date.now() + 150; /* the first list appears after about 0.6 s */
    if (BEST.scan) BEST.scan.cancel();
    const tok = ++BEST.tok,
      sc = (BEST.scan = E.bestScan(S, Object.assign(bestOpts(), { limit: 10 })));
    const step = () => {
      if (tok !== BEST.tok || routeOf() !== 'best') {
        sc.cancel();
        if (tok === BEST.tok) {
          BEST.key = ''; /* left the page mid-scan: start again next time */
          BEST.scanning = false;
        }
        return;
      }
      const p = sc.step(40);
      if (!p.finished) {
        const n = app.querySelector('[data-testid=best-progress]');
        if (n) n.textContent = bestProgText(p);
        BEST.prog = p;
        if (Date.now() - BEST.liveAt >= 450) {
          BEST.liveAt = Date.now();
          bestLive(sc, p);
        }
        setTimeout(step, 0);
        return;
      }
      BEST.scanning = false;
      BEST.done = true;
      BEST.live = '';
      render();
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
      <p class="note bcsub">${r.feasible ? 'Pick' : 'Example'} ${i + 1} · ${esc(bestTypeName(r.cat))}${r.tierName && r.tierName !== 'Catalog' ? ' · ' + esc(r.tierName) : ''} · <span data-testid="best-price">${$k(r.price)}</span></p>
      ${bestFacts(r.ex)}<dl class="bkv">${kv('Cash needed', $k(r.cash), 'best-cash')}${kv('Cash flow', $s(r.cf) + '/mo', 'best-cf')}${kv('DSCR', r.dscr == null ? 'No loan' : r.dscr.toFixed(2), 'best-dscr')}${kv('Net worth added', $s(r.nwGain), 'best-nw')}${kv('Cash on cash', r.coc == null ? 'n/a' : r2(r.coc, 1) + '%/yr', 'best-coc')}${kv('Bought', r.month <= 0 ? 'now' : r.month < 12 ? 'in ' + r.month + ' mo' : 'in ' + r2(r.month / 12, 1) + ' yr', 'best-when')}</dl>
      <p class="bwhy" data-testid="best-why">${esc(r.why)}</p>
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
      (F.regions.length ? sel('Region', 'data-bestregion', 'best-region', BEST.region, [['all', 'Any region']].concat(F.regions.map((r) => [r.id, r.id + ' (' + r.n + ')']))) : '') +
      sel('Loan', 'data-bestloan', 'best-loan', BEST.loan, [['all', 'Any loan']].concat(F.loans.map((l) => [l.id, l.name + ' (' + l.n + ')']))) +
      '</div>'
    );
  }
  /* the filters in force, in words, with one tap to clear them all (sort is not a filter) */
  function bestActive() {
    const a = [];
    if (BEST.type !== 'all') a.push(bestTypeName(BEST.type));
    if (BEST.price !== 'any') a.push((BEST_PRICE.find((x) => x[0] === BEST.price) || [0, ''])[1]);
    if (BEST.region !== 'all') a.push(BEST.region);
    if (BEST.loan !== 'all') a.push((E.bestFacets().loans.find((l) => l.id === BEST.loan) || { name: BEST.loan }).name);
    return a.length
      ? `<div class="bactive" data-testid="best-active"><span class="note" data-testid="best-active-list">Showing only: ${a.map(esc).join(' · ')}</span><button type="button" class="btn ghost" data-bestclear data-testid="best-clear">Clear all filters</button></div>`
      : '';
  }
  function bestPage() {
    bestStart();
    const nPlan = S.houses.filter((h) => h.status !== 'owned').length;
    let body;
    if (!BEST.done) body = `<section class="card" data-testid="best-scan"><p class="note" role="status" data-testid="best-progress" style="margin:0">${BEST.prog ? esc(bestProgText(BEST.prog)) : 'Trying the examples as your next purchase...'}</p></section><div data-testid="best-live">${BEST.live}</div>`;
    else {
      const R = E.bestAvailable(S, bestOpts());
      BEST.res = R;
      /* BA5: when fewer than 10 matching examples are affordable, the ones the plan cannot afford yet fill the list up to 10 in their own section (each card says why) */
      const X = R.list.length < 10 && R.scanned ? E.bestAvailable(S, Object.assign(bestOpts(), { includeInfeasible: true, limit: 10 })).list.filter((r) => !r.feasible) : [];
      R.extra = X;
      const cap = R.capped ? ` · Showing the best ${R.scanned} of ${R.pool} matching examples (the filters narrow it down)` : '';
      body = R.none && !X.length
        ? `<section class="card" data-testid="best-none"><b>Nothing fits right now</b><p class="note" data-testid="best-none-why" style="margin:4px 0 0">${esc(R.none)}</p></section>`
        : (R.list.length ? `<p class="note bcount" data-testid="best-count" role="status">${R.list.length} of ${R.feasibleCount} that fit${R.rejected.length ? ' · ' + R.rejected.length + ' left out because your plan cannot buy them next' : ''}${cap}</p><div data-testid="best-list">${R.list.map((r, i) => bestCard(r, i, nPlan)).join('')}</div>` : `<p class="note bcount" data-testid="best-count" role="status">None of the ${R.scanned} matching examples fit your plan right now${cap}</p><div data-testid="best-list"></div>`) +
          (X.length ? `<section data-testid="best-unaff"><h3 class="bsec">Not affordable with your plan yet</h3><p class="note bcount" data-testid="best-unaff-note">${R.none ? esc(R.none) : 'Your plan cannot buy these next as it is. Each card says why.'}</p><div data-testid="best-unaff-list">${X.map((r, i) => bestCard(r, R.list.length + i, nPlan)).join('')}</div></section>` : '');
    }
    return `<div class="top"><button class="ic" data-go="" aria-label="Back" data-testid="best-back">‹</button><h2>Best available</h2></div>
    <section class="card" data-testid="best-intro"><p class="note" style="margin:0 0 var(--gs)">Each example is tried as your next planned purchase (number ${nPlan + 1}) and ranked for your plan. Net worth is at your plan end, in today's dollars. These are typical examples, not live listings or quotes.</p>
    <div class="f head"><span class="lb">Rank by</span></div><div class="chips bestflt" role="group" aria-label="Rank by" data-testid="best-sorts">${bestChips(BEST_SORT_LBL, BEST.sort, 'data-bestsort', 'best-sort')}</div>
    <div class="f head"><span class="lb">Type</span></div><div class="chips bestflt" role="group" aria-label="Type" data-testid="best-types">${bestChips(BEST_TYPE_LBL, BEST.type, 'data-besttype', 'best-type')}</div>
    <div class="f head"><span class="lb">Price</span></div><div class="chips bestflt" role="group" aria-label="Price" data-testid="best-prices">${bestChips(BEST_PRICE, BEST.price, 'data-bestprice', 'best-price')}</div>${bestSelects()}${bestActive()}</section>${body}`;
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
      const r = BEST.res && BEST.res.list.concat(BEST.res.extra || []).find((x) => x.id === n.dataset.bestadd);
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
  app.addEventListener('change', (e) => {
    const t = e.target;
    if (t && t.matches && t.matches('[data-bestregion]')) BEST.region = t.value || 'all';
    else if (t && t.matches && t.matches('[data-bestloan]')) BEST.loan = t.value || 'all';
    else return;
    bestSaveFilters();
    render();
  });
