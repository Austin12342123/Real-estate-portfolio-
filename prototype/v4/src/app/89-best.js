  /* ---------- BA0: BEST AVAILABLE (route #best). Ranks the example catalog for the user's plan with E.bestAvailable (pure engine, see src/engine/93-best.js) and lists the top picks as cards.
     Every number on a card comes from the engine result; 'Add to plan' appends the example as the LAST planned asset through the same call the Add screen makes for an example (E.bestAsset = E.exampleAsset + its name,
     then E.register + S.houses.push). It never replaces or reorders anything. The scan runs in small steps so the page stays responsive; results are memoised by the engine. ---------- */
  const BEST = { sort: 'networth', type: 'all', price: 'any', scanning: false, done: false, tok: 0, key: '' };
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
  const bestOpts = () => {
    const p = BEST_PRICE.find((x) => x[0] === BEST.price) || BEST_PRICE[0];
    return { sort: BEST.sort, types: BEST.type === 'all' ? null : [BEST.type], minPrice: p[2], maxPrice: p[3], limit: 10 };
  };
  const bestKeyNow = () => JSON.stringify([BEST.type, BEST.price, S.houses.length, S.houses.map((h) => h.id + ':' + h.price).join()]);
  const bestTypeName = (c) => (BEST_TYPE_LBL.find((x) => x[0] === c) || [0, c])[1];
  function bestStart() {
    const k = bestKeyNow();
    if (BEST.key === k && (BEST.scanning || BEST.done)) return;
    BEST.key = k;
    BEST.done = false;
    BEST.scanning = true;
    BEST.res = null;
    const tok = ++BEST.tok;
    VEH_SYNC();
    const sc = E.bestCandidates(S, bestOpts()).list,
      base = E.bestBase(S);
    let i = 0;
    const step = () => {
      if (tok !== BEST.tok || routeOf() !== 'best') return;
      const t0 = Date.now();
      while (i < sc.length && Date.now() - t0 < 40) E.bestEvaluate(S, sc[i++], base);
      if (i < sc.length) {
        const n = app.querySelector('[data-testid=best-progress]');
        if (n) n.textContent = 'Trying example ' + i + ' of ' + sc.length + ' as your next purchase...';
        setTimeout(step, 0);
        return;
      }
      BEST.scanning = false;
      BEST.done = true;
      render();
    };
    setTimeout(step, 0);
  }
  const bestChips = (list, cur, attr, tid) =>
    list.map((x) => `<button type="button" class="chip${x[0] === cur ? ' on' : ''}" ${attr}="${x[0]}" aria-pressed="${x[0] === cur}" data-testid="${tid}-${x[0]}">${esc(x[1])}</button>`).join('');
  function bestCard(r, i, nPlan) {
    const kv = (l, v, tid) => `<div><dt>${l}</dt><dd data-testid="${tid}">${v}</dd></div>`;
    return `<article class="card bestcard" data-testid="best-card" data-bestid="${esc(r.id)}">
      <div class="bchead"><b data-testid="best-name">${esc(r.name)}</b><span class="vchip ${r.verdict === 'tight' ? 'tight' : 'yes'}" data-testid="best-verdict">${r.verdict === 'tight' ? 'Tight' : 'Fits'}</span></div>
      <p class="note bcsub">Pick ${i + 1} · ${esc(bestTypeName(r.cat))}${r.tierName && r.tierName !== 'Catalog' ? ' · ' + esc(r.tierName) : ''} · <span data-testid="best-price">${$k(r.price)}</span></p>
      <dl class="bkv">${kv('Cash needed', $k(r.cash), 'best-cash')}${kv('Cash flow', $s(r.cf) + '/mo', 'best-cf')}${kv('DSCR', r.dscr == null ? 'No loan' : r.dscr.toFixed(2), 'best-dscr')}${kv('Net worth at plan end', $s(r.nwGain), 'best-nw')}${kv('Cash on cash', r.coc == null ? 'n/a' : r2(r.coc, 1) + '%/yr', 'best-coc')}${kv('Bought', r.month <= 0 ? 'now' : r.month < 12 ? 'in ' + r.month + ' mo' : 'in ' + r2(r.month / 12, 1) + ' yr', 'best-when')}</dl>
      <p class="bwhy" data-testid="best-why">${esc(r.why)}</p>
      <button type="button" class="btn" data-bestadd="${esc(r.id)}" data-testid="best-add" aria-label="Add ${esc(r.name)} to your plan as asset ${nPlan + 1}">Add to plan</button>
    </article>`;
  }
  const r2 = (n, d) => String(+(+n).toFixed(d));
  function bestPage() {
    bestStart();
    const nPlan = S.houses.filter((h) => h.status !== 'owned').length;
    let body;
    if (!BEST.done) body = `<section class="card" data-testid="best-scan"><p class="note" role="status" data-testid="best-progress" style="margin:0">Trying the examples as your next purchase...</p></section>`;
    else {
      const R = E.bestAvailable(S, bestOpts());
      BEST.res = R;
      body = R.none
        ? `<section class="card" data-testid="best-none"><b>Nothing fits right now</b><p class="note" data-testid="best-none-why" style="margin:4px 0 0">${esc(R.none)}</p></section>`
        : `<p class="note bcount" data-testid="best-count" role="status">${R.list.length} of ${R.feasibleCount} that fit${R.rejected.length ? ' · ' + R.rejected.length + ' left out because your plan cannot buy them next' : ''}${R.capped ? ' · scanned the first ' + R.scanned + ' of ' + R.pool : ''}</p><div data-testid="best-list">${R.list.map((r, i) => bestCard(r, i, nPlan)).join('')}</div>`;
    }
    return `<div class="top"><button class="ic" data-go="" aria-label="Back" data-testid="best-back">‹</button><h2>Best available</h2></div>
    <section class="card" data-testid="best-intro"><p class="note" style="margin:0 0 var(--gs)">Each example is tried as your next planned purchase (number ${nPlan + 1}) and ranked for your plan. Net worth is at your plan end, in today's dollars. These are typical examples, not live listings or quotes.</p>
    <div class="f head"><span class="lb">Rank by</span></div><div class="chips bestflt" role="group" aria-label="Rank by" data-testid="best-sorts">${bestChips(BEST_SORT_LBL, BEST.sort, 'data-bestsort', 'best-sort')}</div>
    <div class="f head"><span class="lb">Type</span></div><div class="chips bestflt" role="group" aria-label="Type" data-testid="best-types">${bestChips(BEST_TYPE_LBL, BEST.type, 'data-besttype', 'best-type')}</div>
    <div class="f head"><span class="lb">Price</span></div><div class="chips bestflt" role="group" aria-label="Price" data-testid="best-prices">${bestChips(BEST_PRICE, BEST.price, 'data-bestprice', 'best-price')}</div></section>${body}`;
  }
  app.addEventListener('click', (e) => {
    const t = e.target;
    let n;
    if ((n = t.closest('[data-bestsort]'))) {
      BEST.sort = n.dataset.bestsort;
      render();
      return;
    }
    if ((n = t.closest('[data-besttype]'))) {
      BEST.type = n.dataset.besttype;
      render();
      return;
    }
    if ((n = t.closest('[data-bestprice]'))) {
      BEST.price = n.dataset.bestprice;
      render();
      return;
    }
    if ((n = t.closest('[data-bestadd]'))) {
      const r = BEST.res && BEST.res.list.find((x) => x.id === n.dataset.bestadd);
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
