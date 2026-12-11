  /* ---------- BA0: BEST AVAILABLE. E.bestAvailable(S, opts) picks the best asset to buy next from the example catalog (the 16 purchase examples, with the user's own edits, plus BEST_CATALOG).
     Pure: never changes S, no DOM, no storage, no clock, no random. For every candidate the existing planner runs on the user's state with the candidate appended as the LAST planned asset (exactly what the Add button does),
     so every number comes from existing engine math: plan-end net worth = planR(S').horizon.nw (today's dollars, the app default), cash flow / cash needed / DSCR = exampleMetrics, feasibility = E.feasible's verdict for that asset.
     opts: { sort: 'networth' (default) | 'cashflow' | 'coc' | 'dscr' | 'cash', types: ['house','multi','commercial','business'] (default all), minPrice, maxPrice, limit (default 10), maxScan (default 60), includeInfeasible (default false) }.
     Ranking: an asset the plan can buy (verdict ok or tight) always ranks above one it cannot (verdict no / never funded / bought after the plan ends); among the buyable ones by the chosen sort; ties by plan-end net worth, then id.
     Spec and growth plan: agents/playbook/best-available.md. */
  const BEST_TYPES = ['house', 'multi', 'commercial', 'business'],
    BEST_SORTS = ['networth', 'cashflow', 'coc', 'dscr', 'cash'],
    BEST_MAX_SCAN = 60;
  const bestMoney = (n) => {
    const a = Math.abs(+n || 0),
      s = n < -0.5 ? '-' : '';
    return s + '$' + (a >= 1e6 ? String(+(a / 1e6).toFixed(2)) + 'M' : a >= 1e4 ? Math.round(a / 1e3) + 'K' : Math.round(a).toLocaleString('en-US'));
  };
  /* every candidate: the four tiers of each category as the user sees them (their edits applied) then the catalog; { ex, src, key } */
  function bestPool() {
    const out = [];
    BEST_TYPES.forEach((c) =>
      examplesFor(c === 'multi' ? 'house' : c, c === 'multi').forEach((ex) => out.push({ ex, src: 'example', key: ex.id })),
    );
    BEST_CATALOG.forEach((ex) => out.push({ ex, src: 'catalog', key: ex.id }));
    return out;
  }
  /* the asset the candidate would become: the Add path (exampleAsset), named after the example. id = null gives the normal fresh id (what the app adds); evaluation uses a fixed id so results are repeatable. */
  function bestAsset(ex, id) {
    const h = exampleAsset(ex);
    if (id) h.id = id;
    h.addr = ex.name;
    return h;
  }
  /* the candidates a call will scan: filtered by type and price, in catalog order, capped at maxScan */
  function bestCandidates(S, opts) {
    opts = opts || {};
    const types = Array.isArray(opts.types) && opts.types.length ? opts.types : BEST_TYPES,
      lo = +opts.minPrice > 0 ? +opts.minPrice : 0,
      hi = +opts.maxPrice > 0 ? +opts.maxPrice : Infinity,
      cap = Math.max(1, Math.min(500, Math.round(+opts.maxScan) || BEST_MAX_SCAN));
    const all = bestPool().filter((c) => types.indexOf(c.ex.cat) >= 0 && c.ex.f.price >= lo && c.ex.f.price <= hi);
    return { list: all.slice(0, cap), pool: all.length, capped: all.length > cap };
  }
  const BEST_MEMO = new Map(); /* fingerprint of the state -> { candidate fingerprint -> result }; at most 4 states are kept */
  const bestFp = (S) => JSON.stringify([S.g, S.p, S.houses, S.veh || null, S.orderV || 0]);
  const bestCandFp = (c) => JSON.stringify([c.ex.id, c.ex.f, c.ex.loanId, c.ex.units || 0, !!c.ex.pack, c.ex.type]);
  function bestMemoFor(S) {
    const fp = bestFp(S);
    let m = BEST_MEMO.get(fp);
    if (!m) {
      if (BEST_MEMO.size >= 4) BEST_MEMO.delete(BEST_MEMO.keys().next().value);
      m = new Map();
      BEST_MEMO.set(fp, m);
    }
    return m;
  }
  const bestStateWith = (S, h) => withVeh(Object.assign({}, S, { houses: (S.houses || []).concat([h]) }), S.veh);
  /* the plan without any candidate: plan-end net worth to compare with */
  function bestBase(S) {
    const pl = planR(withVeh(Object.assign({}, S), S.veh));
    return { nw: pl.horizon.nw, planM: pl.planM, cf: pl.horizon.cf };
  }
  /* one candidate through the planner: { id, key, ex, src, name, cat, price, verdict: 'ok'|'tight'|'no'|'never'|'late', feasible, month, nwEnd, nwGain, cf, cash, dscr, coc, short } */
  function bestEvaluate(S, cand, base) {
    const memo = bestMemoFor(S),
      ck = bestCandFp(cand),
      hit = memo.get(ck);
    if (hit) return hit;
    base = base || bestBase(S);
    const ex = cand.ex,
      h = bestAsset(ex, 'ba-' + ex.id),
      m = exampleMetrics(S, ex),
      S2 = bestStateWith(S, h),
      pl = planR(S2),
      month = pl.purchase[h.id];
    const r = {
      id: ex.id,
      src: cand.src,
      ex,
      name: ex.name,
      cat: ex.cat,
      tierName: ex.tierName || '',
      price: m.price,
      verdict: 'never',
      feasible: false,
      month,
      nwEnd: 0,
      nwGain: 0,
      cf: m.cf,
      cash: m.cash,
      dscr: m.pay > 0.5 && isFinite(m.dscr) ? m.dscr : null,
      coc: m.cash > 0 ? ((m.cf * 12) / m.cash) * 100 : null,
      short: '',
    };
    if (!isFinite(month)) {
      r.short = 'Your plan never has enough cash and borrowing room to buy it';
    } else if (month > pl.planM) {
      r.verdict = 'late';
      r.short = 'It could only be bought after your plan ends';
    } else {
      const A = feasible(S2, pl.raw || pl).assets[h.id];
      r.verdict = A ? (A.verdict === 'yes' ? 'ok' : A.verdict) : 'ok'; /* E.feasible says yes / tight / no */
      r.short = A ? (A.top && A.top.text) || (A.short || '').replace(/^(Not possible|Lender rule|Plan rule|Tight|Late) - /, '') : '';
      r.feasible = r.verdict !== 'no';
      r.nwEnd = pl.horizon.nw;
      r.nwGain = pl.horizon.nw - base.nw;
    }
    memo.set(ck, r);
    return r;
  }
  const bestWhen = (m) => (m <= 0 ? 'now' : m < 12 ? 'in ' + m + ' mo' : 'in ' + Math.round((m / 12) * 10) / 10 + ' yr');
  const BEST_KEY = {
    networth: (r) => r.nwEnd,
    cashflow: (r) => r.cf,
    coc: (r) => (r.coc == null ? -Infinity : r.coc),
    dscr: (r) => (r.dscr == null ? Infinity : r.dscr) /* no loan = nothing to cover = best */,
    cash: (r) => -r.cash,
  };
  /* the one plain-language line for a ranked result */
  function bestWhy(r, sort) {
    if (!r.feasible) return r.short + '.';
    const nw = (r.nwGain >= 0 ? 'Adds ' : 'Costs ') + bestMoney(Math.abs(r.nwGain)) + ' of net worth by plan end',
      cf = 'cash flow ' + bestMoney(r.cf) + '/mo',
      cash = bestMoney(r.cash) + ' cash needed',
      when = 'bought ' + bestWhen(r.month);
    const line =
      sort === 'cashflow'
        ? 'Highest cash flow: ' + bestMoney(r.cf) + '/mo; ' + cash + '; ' + when
        : sort === 'coc'
          ? 'Best return on your cash: ' + (r.coc == null ? 'n/a' : Math.round(r.coc * 10) / 10 + '% a year') + ' (' + cf + ' on ' + cash + '); ' + when
          : sort === 'dscr'
            ? 'Safest to pay: ' + (r.dscr == null ? 'no loan to pay' : 'DSCR ' + r.dscr.toFixed(2)) + '; ' + cf + '; ' + when
            : sort === 'cash'
              ? 'Least cash to start: ' + cash + '; ' + cf + '; ' + when
              : nw + ' (' + cf + '); ' + cash + '; ' + when;
    return line + (r.verdict === 'tight' && r.short ? '. Tight: ' + r.short : '') + '.';
  }
  function bestRank(results, opts) {
    opts = opts || {};
    const sort = BEST_SORTS.indexOf(opts.sort) >= 0 ? opts.sort : 'networth',
      key = BEST_KEY[sort];
    const sorted = results.slice().sort((a, b) => {
      const ka = key(a),
        kb = key(b);
      return (
        (b.feasible ? 1 : 0) - (a.feasible ? 1 : 0) ||
        (a.feasible && ka !== kb ? (kb > ka ? 1 : -1) : 0) ||
        b.nwEnd - a.nwEnd ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      );
    });
    return sorted.map((r, i) => Object.assign({}, r, { rank: i + 1, why: bestWhy(r, sort) }));
  }
  function bestAvailable(S, opts) {
    opts = opts || {};
    const sort = BEST_SORTS.indexOf(opts.sort) >= 0 ? opts.sort : 'networth',
      sc = bestCandidates(S, opts),
      base = bestBase(S),
      all = sc.list.map((c) => bestEvaluate(S, c, base));
    const ok = all.filter((r) => r.feasible),
      bad = all.filter((r) => !r.feasible);
    const ranked = bestRank(opts.includeInfeasible ? all : ok, Object.assign({}, opts, { sort })),
      limit = Math.max(1, Math.round(+opts.limit) || 10);
    let none = '';
    if (!sc.list.length) none = 'No example matches this type and price range. Try another type or a wider price range.';
    else if (!ok.length) {
      const why = {};
      bad.forEach((r) => (why[r.short] = (why[r.short] || 0) + 1));
      const top = Object.keys(why).sort((a, b) => why[b] - why[a] || (a < b ? -1 : 1))[0];
      none = 'None of the ' + bad.length + ' examples can be bought next with your plan as it is. Most common reason: ' + top.charAt(0).toLowerCase() + top.slice(1) + '. More savings, more income or a later plan end can change that.';
    }
    return {
      sort,
      list: ranked.slice(0, limit),
      total: ranked.length,
      feasibleCount: ok.length,
      rejected: bad.map((r) => ({ id: r.id, name: r.name, verdict: r.verdict, short: r.short })),
      scanned: sc.list.length,
      pool: sc.pool,
      capped: sc.capped,
      base,
      none,
    };
  }
