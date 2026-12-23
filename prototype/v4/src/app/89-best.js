  /* ---------- BA0: BEST AVAILABLE (route #best). Ranks the example catalog for the user's plan with E.bestAvailable (pure engine, see src/engine/93-best.js) and lists the top picks as cards.
     Every number on a card comes from the engine result; 'Add to plan' appends the example as the LAST planned asset through the same call the Add screen makes for an example (E.bestAsset = E.exampleAsset + its name,
     then E.register + S.houses.push). It never replaces or reorders anything. The scan runs in small steps so the page stays responsive; results are memoised by the engine. ---------- */
  const BEST = { sort: 'networth', type: 'all', price: 'any', region: 'all', loan: 'all', scanning: false, done: false, tok: 0, key: '', scan: null, live: '', liveAt: 0, seen: {}, press: false, par: null, parOff: false, mode: 'thread', view: null, leftN: 0, leftFor: '', mver: 0, mtok: 0, monthing: false, leftBusy: false, progMsg: '' };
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
    if (BEST.key === k && (BEST.scanning || BEST.done || BEST.monthing)) return;
    BEST.key = k;
    BEST.done = false;
    BEST.scanning = true;
    BEST.monthing = false;
    BEST.leftBusy = false;
    BEST.view = null;
    BEST.progMsg = '';
    BEST.mtok++;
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
      clearTimeout(bestPoolTimer);
      bestPoolTimer = setTimeout(bestPoolEnd, 20000);
      /* BA12b (E-BA12B-4): the finished list is assembled once without planner runs (lazyMonths); the buy months it still needs (cards the prefilter ruled out) are worked out in small steps before it is drawn */
      const need = bestNeed(bestView());
      if (need.length) bestLive(sc, p);
      bestMonthPhase(need, true);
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
      ${bestFacts(r.ex)}<dl class="bkv">${kv('Cash needed', $k(r.cash), 'best-cash')}${kv('Cash flow', $s(r.cf) + '/mo', 'best-cf')}${kv('DSCR', r.dscr == null ? 'No loan' : r.dscr.toFixed(2), 'best-dscr')}${kv('Net worth added', $s(r.nwGain), 'best-nw')}${kv('Cash on cash', r.coc == null ? 'n/a' : r2(r.coc, 1) + '%/yr', 'best-coc')}${bestWhenKv(r)}</dl>
      <p class="bwhy" data-testid="best-why">${esc(r.why)}</p>${r.dscr != null && r.dscr >= 1 && r.cf < 0 ? '<p class="note bdscr" data-testid="best-dscr-note">DSCR counts only the rent against the loan payment, tax, insurance and HOA. Cash flow also pays for empty months, repairs and management, so it can be negative while DSCR looks fine.</p>' : ''}
      ${bestFinBox(r, nPlan)}<button type="button" class="btn" data-bestadd="${esc(r.id)}" data-testid="best-add" aria-label="Add ${esc(r.name)} to your plan as asset ${nPlan + 1}">Add to plan</button>
    </article>`;
  }
  const r2 = (n, d) => String(+(+n).toFixed(d));
  /* ---------- BA13 + BA11: 'Finances behind this' on every card. Closed by default (a phone shows only the card); opened, it lists the finances of the asset (E.bestFinances: the plan with this example added LAST, as Add to plan does)
     one line per figure with its meaning, then the Timeline sub-section (buy month, refinance what-if, loan paid off, plan end, buying 3 months earlier or later). Worked out only when opened; the engine memoises it per state.
     Every point in time is written 'N months from today (Mon YYYY)' on the app's own calendar (RepDate). ---------- */
  BEST.finOpen = BEST.finOpen || {};
  const bfMoney = (l) => (l.f === '$' ? $f(l.v) : l.f === '$mo' ? $s(l.v) + '/mo' : l.f === '%' ? r2(l.v, 2) + '%' : l.f === 'x' ? (+l.v).toFixed(2) : l.f === 'mo' ? l.v + ' months (' + r2(l.v / 12, 1) + ' yr)' : l.f === 'n' ? String(l.v) : l.id === 'loanName' ? esc(l.text) : 'Yes');
  const bfWhen = (m) => (m <= 0 ? 'now (' + dtm(0) + ')' : mond(m));
  const bfRow = (k, label, val, meaning, v, wide) => `<div class="bfr${wide ? ' bfw' : ''}" data-testid="bf-line" data-k="${k}"><dt>${label}</dt><dd data-testid="bf-${k}"${v == null || !isFinite(v) ? '' : ` data-v="${Math.round(v * 100) / 100}"`}>${val}</dd>${meaning ? `<p class="bfm">${meaning}</p>` : ''}</div>`;
  function bestFinHtml(r, nPlan) {
    const F = E.bestFinances(S, r);
    if (!F) return '<p class="note">No figures for this example.</p>';
    const T = F.timeline;
    let o = `<p class="note bfnote" data-testid="bf-basis">Your plan with this example added as asset ${nPlan + 1}. Money in today's dollars. Dates are months from today on your calendar.</p>`;
    F.groups.forEach((g) => {
      o += `<h4 class="bfh">${esc(g.title)}</h4><dl class="bfl" data-testid="bf-${g.id}">${g.lines.map((l) => bfRow(l.id, esc(l.label), bfMoney(l), l.id === 'loanName' ? '' : esc(l.text), l.f === 't' ? null : l.v)).join('')}</dl>${g.id === 'buy' && F.vaWarn ? `<p class="note bfnote" data-testid="bf-va-warn">⚠ ${esc(F.vaWarn)}.</p>` : ''}`; /* E-INT8-7 */
    });
    o += `<h4 class="bfh" data-testid="bf-timeline-h">Timeline</h4>`;
    if (T.month === null) return o + `<p class="note" data-testid="bf-never">${esc(E.bestWhenText(null, E.bestBase(S).simYears))}, so there is no buy date, refinance or timing to show.</p>`;
    const pct = (m) => Math.max(0, Math.min(100, (m / T.span) * 100));
    o += `<div class="bftl" data-testid="bf-strip" aria-hidden="true">${T.events.map((e) => `<span class="bfdot bf-${e.k}" style="left:${r2(pct(e.m), 2)}%"></span>`).join('')}</div>`;
    o += `<ol class="bfev" data-testid="bf-events">${T.events.map((e) => `<li data-testid="bf-ev" data-k="${e.k}" data-m="${e.m}"><span class="bfdot bf-${e.k}" aria-hidden="true"></span><b>${esc(e.label)}</b><span>${esc(bfWhen(e.m))}</span></li>`).join('')}</ol>`;
    let tl = '';
    if (T.refi) {
      const R = T.refi;
      tl += bfRow('refi-when', 'Refinance (what-if)', esc(bfWhen(R.month)), '6 months after buying, the usual wait before a lender will refinance.', null, 1);
      tl += bfRow('refi-loan', 'New loan (' + r2(R.ltv, 1) + '% of the value)', $f(R.newLoan), 'The value then is about ' + $f(R.value) + '.', R.newLoan);
      tl += bfRow('refi-costs', 'Closing costs (' + r2(R.costPct, 1) + '% of the new loan)', $f(R.costs), 'Fees to make the new loan.', R.costs);
      tl += bfRow('refi-payoff', 'Old loan paid off', $f(R.payoff), 'What is still owed on the first loan then.', R.payoff);
      tl += bfRow('refi-cash', 'Expected cash back', R.ok ? $f(R.proceeds) : '$0', R.ok ? 'New loan, less the old loan and the costs. The cash can go toward your next purchase.' : 'The new loan does not cover the old loan and the costs, so no cash comes out.', R.ok ? R.proceeds : 0);
      tl += bfRow('refi-cf', 'Cash flow after it', $s(R.cfAfter) + '/mo', 'It was ' + $s(R.cfBefore) + '/mo before, in today\'s dollars. Not in your plan unless you apply it on the Timeline after adding this asset.', R.cfAfter);
    }
    if (T.due !== null) tl += bfRow('due', 'Loan comes due', esc(bfWhen(T.due)), 'The plan refinances what is left at the Settings refinance rate.', null, 1);
    if (T.mi > 0.005) tl += bfRow('mi-t', 'Mortgage insurance', $f(T.mi) + '/mo', T.miFrom === 'loan' ? 'Charged from the buy month as part of the loan payment.' : 'Typed on the asset. The plan payment does not include it.', T.mi);
    o += `<dl class="bfl" data-testid="bf-tl">${tl}</dl>`;
    const need = T.sens.find((x) => x.d === 0);
    o += `<h5 class="bfh2">Buying ${T.shift} months earlier or later</h5><p class="note bfm" data-testid="bf-sens-note">Cash to close stays ${$f(need && isFinite(need.need) ? need.need : F.nums.close)}${F.nums.later ? ' (the repairs are paid after you buy)' : ''}: the price and the loan do not change with the date. The money you have on that date does.</p><dl class="bfl" data-testid="bf-sens">`;
    T.sens.forEach((x) => {
      const k = x.d < 0 ? 'early' : x.d > 0 ? 'late' : 'base',
        name = x.d < 0 ? T.shift + ' months earlier' : x.d > 0 ? T.shift + ' months later' : 'When the app buys it';
      if (x.before) return void (o += bfRow('sens-' + k, name, 'not possible', 'That is before today.', null));
      const m = x.month === null ? x.want : x.month;
      o += `<div class="bfr bfw" data-testid="bf-line" data-k="sens-${k}" data-m="${m}" data-short="${Math.round(x.short)}" data-cf="${x.cf == null ? '' : Math.round(x.cf)}"><dt>${esc(name)}</dt><dd data-testid="bf-sens-${k}">${esc(bfWhen(m))}</dd><p class="bfm">${x.short > 0.5 ? 'Cash missing on that date: ' + $f(x.short) + '.' : 'The cash is there on that date.'} Cash flow in its first month: ${x.cf == null ? 'n/a' : $s(x.cf) + '/mo'}.${x.d ? ' Net worth at plan end: ' + $s(x.nwDelta) + ' against the month the app picks.' : ''}</p></div>`;
    });
    return o + '</dl>';
  }
  function bestFinBox(r, nPlan) {
    const open = !!BEST.finOpen[r.id];
    /* E-INT8-5: the (i) sits on the always-visible closed line (outside the summary, so a tap opens the definition, not the block) */
    return `<div class="bfinw"><details class="bfin" data-testid="best-fin" data-bestfin="${esc(r.id)}"${open ? ' open' : ''}><summary data-testid="best-fin-toggle">Finances behind this</summary><div class="bfinb" data-testid="best-fin-body">${open ? bestFinHtml(r, nPlan) : ''}</div></details>${infoBtn('bafin')}</div>`;
  }
  const bestRecOf = (id) => (BEST.res && BEST.res.list.concat(BEST.res.extra || []).find((x) => x.id === id)) || BEST.seen[id];
  /* 'toggle' does not bubble: listened to in the capture phase. Opening fills the body once (the engine memoises the figures); the open state survives a redraw of the list. */
  app.addEventListener(
    'toggle',
    (e) => {
      const d = e.target;
      if (!d || !d.matches || !d.matches('details[data-bestfin]')) return;
      const id = d.dataset.bestfin;
      BEST.finOpen[id] = d.open;
      const body = d.querySelector('[data-testid=best-fin-body]'),
        r = bestRecOf(id);
      if (d.open && body && !body.children.length && r) body.innerHTML = bestFinHtml(r, S.houses.filter((h) => h.status !== 'owned').length);
    },
    true,
  );
  /* BA12 / BA12b: the card's buy-time line (E.bestWhenLine): 'Bought' only for the ones the plan can buy; the others say in words why not yet (E-BA12B-2). A long sentence takes the card's full width. */
  function bestWhenKv(r) {
    const L = r.monthPending ? { label: 'When', text: 'Working out when your plan could buy this' } : E.bestWhenLine(r, E.bestBase(S).simYears, window.RepDate && RepDate.dtm);
    return `<div${L.label === 'Bought' ? '' : ' class="bwide"'}><dt>${L.label}</dt><dd data-testid="best-when"${r.monthPending ? '' : ` data-month="${isFinite(r.month) ? Math.max(0, Math.round(r.month)) : ''}"`}>${esc(L.text)}</dd></div>`;
  }
  /* BA12b (E-BA12B-4): the finished answer, assembled once per filters + sort + months worked out (BEST.mver): one E.bestAvailable call with the not-affordable ones (includeInfeasible) and lazyMonths, so drawing it never runs the planner.
     Its list is the affordable cards (the top 10) followed by the best not-affordable ones that fill it to 10; leftOut is every example left out, ranked. */
  function bestView() {
    const lk = BEST.key + '|' + BEST.sort,
      ck = lk + '|' + BEST.mver;
    if (BEST.view && BEST.view.ck === ck) return BEST.view;
    const R = E.bestAvailable(S, Object.assign(bestOpts(), { includeInfeasible: true, limit: 10, lazyMonths: true })),
      aff = R.list.filter((r) => r.feasible);
    if (BEST.leftFor !== lk) {
      BEST.leftFor = lk;
      BEST.leftN = aff.length < 10 && R.scanned ? Math.min(10 - aff.length, R.leftOut.length) : 0; /* BA5: fewer than 10 fit: the best not-affordable ones fill the page up to 10 */
    }
    BEST.view = { ck, R, aff };
    return BEST.view;
  }
  /* the left-out cards whose buy month is still unknown and is needed now: the ones on the page, and under Soonest bought all of them (their order is by buy month) */
  function bestNeed(V) {
    const L = V.R.leftOut || [];
    return (BEST.sort === 'soonest' ? L : L.slice(0, BEST.leftN)).filter((r) => r.monthPending);
  }
  /* the list is drawn once the buy months it needs are known; until then the progress line says what is being worked out (after a scan, or after a change of rank to Soonest bought) */
  function bestMonthPhase(need, announce) {
    const finish = () => {
      BEST.monthing = false;
      BEST.progMsg = '';
      BEST.done = true;
      BEST.live = '';
      render();
      if (announce) bestAnnounce(BEST.res || { feasibleCount: 0 });
    };
    if (!need.length) return finish();
    BEST.done = false;
    BEST.monthing = true;
    bestMonths(
      need,
      (i, n) => {
        BEST.progMsg = 'Working out when your plan could buy the ones it cannot buy next: ' + i + ' of ' + n + '.';
        const el = app.querySelector('[data-testid=best-progress]');
        if (el) el.textContent = BEST.progMsg;
      },
      finish,
    );
  }
  /* works the buy months out in small steps (about one planner run per tick, so taps and scrolling stay smooth); memoised by the engine. Stops if the page, the filters or the plan change. */
  function bestMonths(list, onTick, done) {
    const tok = ++BEST.mtok;
    let i = 0;
    const tick = () => {
      if (tok !== BEST.mtok) return;
      if (routeOf() !== 'best') {
        BEST.monthing = false;
        BEST.leftBusy = false;
        BEST.key = ''; /* left the page: start again next time */
        return;
      }
      const t0 = Date.now();
      do E.bestMonthOf(S, list[i++]);
      while (i < list.length && Date.now() - t0 < 12);
      if (onTick) onTick(i, list.length);
      if (i < list.length) return void setTimeout(tick, 0);
      BEST.mver++;
      BEST.view = null;
      done();
    };
    if (onTick) onTick(0, list.length);
    setTimeout(tick, 0);
  }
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
    if (BEST.done && !BEST.leftBusy) {
      const need = bestNeed(bestView()); /* e.g. the rank changed to Soonest bought: the left-out ones are ordered by buy month, so their months are worked out first */
      if (need.length) bestMonthPhase(need, false);
    }
    const nPlan = S.houses.filter((h) => h.status !== 'owned').length;
    let body;
    if (!BEST.done) body = `<section class="card" data-testid="best-scan" aria-live="off"><p class="note" data-testid="best-progress" style="margin:0">${BEST.progMsg ? esc(BEST.progMsg) : BEST.prog ? esc(bestProgText(BEST.prog)) : 'Trying the examples as your next purchase...'}</p></section><div data-testid="best-live" aria-live="off">${BEST.live}</div>`;
    else {
      const V = bestView(),
        R = V.R,
        L = R.leftOut || [],
        X = L.slice(0, BEST.leftN);
      BEST.res = { list: V.aff, extra: X, feasibleCount: R.feasibleCount };
      const cap = R.capped ? ` · Showing the best ${R.scanned} of ${R.pool} matching examples (the filters narrow it down)` : '';
      /* BA12b (E-BA12B-1): every example left out can be listed, 10 at a time, each card with when the plan could buy it */
      const rest = L.length - X.length,
        more = rest > 0 ? `<button type="button" class="btn ghost bmore" data-bestleftmore data-testid="best-left-more"${BEST.leftBusy ? ' aria-disabled="true" aria-busy="true"' : ''}>${BEST.leftBusy ? 'Working out when your plan could buy them...' : X.length ? 'Show ' + Math.min(10, rest) + ' more · ' + rest + ' left' : 'Show the ' + L.length + ' left out'}</button>` : '';
      const how = BEST.sort === 'soonest' ? ' They are in the order your plan could buy them; the ones it can never buy are last.' : '';
      body = R.none && !X.length && !more
        ? `<section class="card" data-testid="best-none"><b>Nothing fits right now</b><p class="note" data-testid="best-none-why" style="margin:4px 0 0">${esc(R.none)}</p></section>`
        : (V.aff.length ? `<p class="note bcount" data-testid="best-count">${V.aff.length} of ${R.feasibleCount} that fit${L.length ? ' · ' + L.length + ' left out because your plan cannot buy them next' : ''}${cap}</p><div data-testid="best-list">${V.aff.map((r, i) => bestCard(r, i, nPlan)).join('')}</div>` : `<p class="note bcount" data-testid="best-count">None of the ${R.scanned} matching examples fit your plan right now${L.length ? ' · ' + L.length + ' left out because your plan cannot buy them next' : ''}${cap}</p><div data-testid="best-list"></div>`) +
          (X.length ? `<section data-testid="best-unaff"><h3 class="bsec">Not affordable with your plan yet</h3><p class="note bcount" data-testid="best-unaff-note">${esc((R.none ? R.none : 'Your plan cannot buy these next as it is. Each card says why and when it could.') + how)}</p><div data-testid="best-unaff-list">${X.map((r, i) => bestCard(r, V.aff.length + i, nPlan)).join('')}</div></section>` : '') +
          (BEST.leftBusy ? '<p class="note bcount" data-testid="best-left-pending" role="status">Working out when your plan could buy the next ones...</p>' : '') +
          more;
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
    if ((n = t.closest('[data-bestleftmore]'))) {
      if (BEST.leftBusy || !BEST.view) return;
      const from = BEST.leftN;
      BEST.leftN = Math.min(from + 10, (BEST.view.R.leftOut || []).length);
      const show = () => {
        render();
        const c = app.querySelectorAll('[data-testid=best-unaff] [data-testid=best-add]')[from]; /* the first new card */
        if (c) c.focus();
      };
      const need = bestNeed(BEST.view);
      if (!need.length) return show();
      BEST.leftBusy = true;
      render();
      /* INT5 (E-INT5-4): the button stays focusable while busy (aria-disabled, not disabled), so the keyboard focus stays on it instead of falling to the page body */
      const bb = app.querySelector('[data-testid=best-left-more]');
      if (bb) bb.focus();
      bestMonths(need, null, () => {
        BEST.leftBusy = false;
        show();
      });
      return;
    }
    if ((n = t.closest('[data-bestadd]'))) {
      const r = bestRecOf(n.dataset.bestadd);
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
