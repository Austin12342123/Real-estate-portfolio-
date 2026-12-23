  /* ---------- BA0: BEST AVAILABLE. E.bestAvailable(S, opts) picks the best asset to buy next from the example catalog (the 16 purchase examples, with the user's own edits, plus BEST_CATALOG).
     Pure: never changes S, no DOM, no storage, no clock, no random. For every candidate the existing planner runs on the user's state with the candidate appended as the LAST planned asset (exactly what the Add button does),
     so every number comes from existing engine math: plan-end net worth = planR(S').horizon.nw (today's dollars, the app default), cash flow / cash needed / DSCR = exampleMetrics, feasibility = E.feasible's verdict for that asset.
     opts: { sort: 'networth' (default) | 'cashflow' | 'coc' | 'dscr' | 'cash', types: ['house','multi','commercial','business'] (default all), minPrice, maxPrice, limit (default 10), maxScan (default 60), includeInfeasible (default false) }.
     Ranking: an asset the plan can buy (verdict ok or tight) always ranks above one it cannot (verdict no / never funded / bought after the plan ends); among the buyable ones by the chosen sort; ties by plan-end net worth, then id.
     Spec and growth plan: agents/playbook/best-available.md. */
  const BEST_TYPES = ['house', 'multi', 'commercial', 'business'],
    BEST_SORTS = ['networth', 'cashflow', 'coc', 'dscr', 'cash', 'soonest'] /* BA12: 'soonest' = the earliest month the plan can buy it (the planner's purchase month, the same as Can I buy this? and auto-place) */,
    BEST_MAX_SCAN = 120 /* BA5: the most candidates one scan evaluates. With the generated catalog (15,000+ examples) a filter can match thousands; the best 120 by the cheap proxy are evaluated and the page says so (was 400 before BA5, 60 before the prefilter) */,
    BEST_MAX_SCAN_NOPRE = 60 /* the cap when the prefilter is switched off (opts.prefilter === false): the full scan costs 25-60 ms per candidate */,
    BEST_CEIL_SLACK = 1.25; /* the cash ceiling of the prefilter is the most money the base plan ever has (cash + savings + borrowing room) times this slack */
  /* the cheap proxy of a sort (exampleMetrics only, no planner): it chooses which candidates the planner runs first / at all when a filter matches more than the cap. BA12: 'soonest' uses the least cash to close (less cash = the plan has it sooner). */
  const bestProxy = (sortId, m) => {
    const y = m.cash > 0 ? (m.cf * 12) / m.cash : m.cf > 0 ? 1e9 : -1e9;
    return sortId === 'cash' || sortId === 'soonest' ? -m.cash : sortId === 'dscr' ? (m.pay > 0.5 && isFinite(m.dscr) ? m.dscr : 1e9) : sortId === 'cashflow' ? m.cf : sortId === 'coc' ? y : y + m.cf / 1e4;
  };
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
    if (BEST_GEN_ON) bestGenAll().forEach((ex) => out.push({ ex, src: 'catalog', key: ex.id })); /* BA5: the generated examples (91g-best-gen.js) */
    return out;
  }
  /* the asset the candidate would become: the Add path (exampleAsset), named after the example. id = null gives the normal fresh id (what the app adds); evaluation uses a fixed id so results are repeatable. */
  function bestAsset(ex, id) {
    const h = exampleAsset(ex);
    if (id) h.id = id;
    h.addr = ex.name;
    return h;
  }
  /* BA10: the cap selection of 'Let the app pick' (opts.autoPick). Same cheap numbers as the plain cap (exampleMetrics only, no planner) but built for 'the best assets they can afford':
     (1) a candidate the user's money can plausibly reach ranks first (cash to close within what the base plan holds in its first 3 years = tier 2, within what it ever holds = tier 1, beyond or ruled out by the cheap lender rules = tier 0);
     (2) inside a tier the ones that cash flow (above $0 a month) come before the ones that lose money (the plan blocks a home that loses money anyway);
     (3) then the chosen sort's proxy. The scan is spread over the types in view (homes get the biggest share) and over regions and loans (a cell of type x region x loan gives at most a few), so 120 slots are not all one kind.
     Pure, deterministic (ties by catalog order). */
  const BEST_TYPE_SHARE = { house: 0.4, multi: 0.25, commercial: 0.2, business: 0.15 };
  function bestAutoSelect(S, all, sortId, cap) {
    const base = bestBase(S);
    const sc = all.map((c, j) => {
      const m = exampleMetrics(S, c.ex),
        prox = bestProxy(sortId, m),
        tier = m.cash > base.ceil ? 0 : m.cash <= base.soon * 1.05 ? 2 : 1; /* the lender-rule rejects are checked lazily below, only on the ones about to be picked (the cheap cash tiers sort the whole pool) */
      return { c, m, j, tier, pos: m.cf > 0 ? 1 : 0, prox, cell: c.ex.cat + '|' + (c.ex.region || '') + '|' + c.ex.loanId };
    });
    sc.sort((a, b) => b.tier - a.tier || b.pos - a.pos || b.prox - a.prox || a.j - b.j);
    const cats = [...new Set(sc.map((x) => x.c.ex.cat))],
      wsum = cats.reduce((a, k) => a + (BEST_TYPE_SHARE[k] || 0.1), 0),
      quota = {};
    cats.forEach((k) => (quota[k] = Math.max(8, Math.round((cap * (BEST_TYPE_SHARE[k] || 0.1)) / wsum))));
    const cellN = {},
      catN = {},
      out = [],
      rest = [];
    sc.forEach((x) => {
      const k = x.c.ex.cat;
      if (out.length >= cap) {
        rest.push(x);
        return;
      }
      if ((catN[k] || 0) < quota[k] && (cellN[x.cell] || 0) < 3 && !(x.tier && bestPrefilter(S, x.c.ex, x.m, base))) {
        out.push(x);
        catN[k] = (catN[k] || 0) + 1;
        cellN[x.cell] = (cellN[x.cell] || 0) + 1;
      } else rest.push(x);
    });
    for (let i = 0; out.length < cap && i < rest.length; i++) if (rest[i].tier === 0 || !bestPrefilter(S, rest[i].c.ex, rest[i].m, base)) out.push(rest[i]);
    for (let i = 0; out.length < cap && i < rest.length; i++) if (out.indexOf(rest[i]) < 0) out.push(rest[i]); /* too few survivors: fill with the rest so the page has something to show */
    return out.slice(0, cap).map((x) => x.c);
  }
  /* the candidates a call will scan: filtered by type and price, in catalog order, capped at maxScan */
  function bestCandidates(S, opts) {
    opts = opts || {};
    const types = Array.isArray(opts.types) && opts.types.length ? opts.types : BEST_TYPES,
      lo = +opts.minPrice > 0 ? +opts.minPrice : 0,
      hi = +opts.maxPrice > 0 ? +opts.maxPrice : Infinity,
      pre = opts.prefilter !== false,
      cap = Math.max(1, Math.min(2000, Math.round(+opts.maxScan) || (pre ? BEST_MAX_SCAN : BEST_MAX_SCAN_NOPRE))),
      want = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean),
      rg = want(opts.regions || opts.region),
      ln = want(opts.loanIds || opts.loanId);
    /* BA7: region and loan filters; an entry without a region never matches a region filter (absent = unknown), every entry has a loan */
    const all = bestPool().filter(
      (c) =>
        types.indexOf(c.ex.cat) >= 0 &&
        c.ex.f.price >= lo &&
        c.ex.f.price <= hi &&
        (!rg.length || (c.ex.region && rg.indexOf(c.ex.region) >= 0)) &&
        (!ln.length || ln.indexOf(c.ex.loanId) >= 0),
    );
    if (all.length <= cap) return { list: all, pool: all.length, capped: false };
    /* BA5: more matches than the cap = evaluate the best 'cap' by the cheap proxy of the chosen sort (exampleMetrics only, no planner), ties by catalog order; the result is memoised per state and filter */
    const memo = bestMemoFor(S),
      ck = 'cap|' + JSON.stringify([opts.sort || 'networth', types, lo, hi, rg, ln, cap, BEST_GEN_ON, !!opts.autoPick]);
    memo.caps = memo.caps || new Map();
    let top = memo.caps.get(ck);
    if (!top) {
      const sortId = BEST_SORTS.indexOf(opts.sort) >= 0 ? opts.sort : 'networth',
        kk = opts.autoPick
          ? null /* BA10: the auto pick has its own scoring (bestAutoSelect) */
          : new Map(
          all.map((c, j) => {
            return [c, [bestProxy(sortId, exampleMetrics(S, c.ex)), j]];
          }),
        );
      top = opts.autoPick ? bestAutoSelect(S, all, sortId, cap) : all.slice().sort((a, b) => kk.get(b)[0] - kk.get(a)[0] || kk.get(a)[1] - kk.get(b)[1]).slice(0, cap);
      memo.caps.set(ck, top);
    }
    return { list: top, pool: all.length, capped: true };
  }
  const BEST_MEMO = new Map(); /* fingerprint of the state -> { candidate fingerprint -> result }; at most 4 states are kept */
  const bestClearMemo = () => BEST_MEMO.clear(); /* BA9: tests (and the page, if it ever needs a cold scan) */
  const bestFp = (S) => JSON.stringify([S.g, S.p, (S.houses || []).filter((h) => h.status !== 'owned'), S.veh || null, S.orderV || 0].concat(ownedOf(S).length ? [ownedOf(S)] : [])); /* SEP1: the planned list is the plan; what you own is in the key only because its loans and rent count in the lender checks */ /* BA6: the whole user state the scan depends on (Finances = S.p, Settings = S.g, the assets, vehicles) */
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
  /* SEP1: Best available always runs on the planned portfolio alone; what you own never pays for a candidate */
  const bestStateWith = (S, h) => {
    const P = plannedOnly(S);
    P.houses.push(h);
    return P;
  };
  /* the plan without any candidate: plan-end net worth to compare with, and the cash ceiling for the prefilter (memoised per state) */
  function bestBase(S) {
    const memo = bestMemoFor(S);
    if (memo.base) return memo.base;
    const pl = planR(plannedOnly(S)),
      raw = pl.raw || pl;
    /* BA6 cash ceiling: the candidate is the LAST planned asset, so before its own purchase the plan is the base plan; the most cash it can ever find = the most (cash + savings + borrowing room) the base plan holds in any month of the horizon. Slack 1.25 on top. */
    let top = 0,
      soon = 0;
    try {
      for (let t = 0; t <= raw.T; t++) {
        const a = raw.at(t),
          p = raw.poolAt(t),
          have = (+a.cash || 0) + (+a.sav || 0) + (+p.room || 0) + (+p.cash || 0);
        top = Math.max(top, have);
        if (t <= 36) soon = Math.max(soon, have); /* BA10: the most money in the first 3 years: the 'can afford soon' proxy of the auto pick */
      }
    } catch (e) {
      top = Infinity; /* never reject on a cash ceiling we could not compute */
      soon = Infinity;
    }
    /* the planner may buy later than the base plan's own horizon T (up to the simulation length TS, at least 600 months; the property test found a purchase at month 476 with T = 336), so the ceiling is scaled by TS / T: money builds up about in proportion to time */
    const TS = Math.max(600, Math.min(2400, Math.round(isFinite(+S.g.horizon) ? +S.g.horizon : GDEF.horizon)));
    return (memo.base = { nw: pl.horizon.nw, planM: pl.planM, cf: pl.horizon.cf, soon, simYears: Math.round(TS / 12) /* BA12: the planner looks this many years ahead; a candidate it never buys is 'cannot buy within N years' */, ceil: top * BEST_CEIL_SLACK * Math.max(1, TS / Math.max(1, raw.T)) });
  }
  /* BA6: the cheap rejects. Each rule below is a test the full run (E.feasible) ALSO applies and that depends only on the candidate (or on a ceiling the plan can never exceed), so a candidate rejected here would have been
     not buyable anyway (verdict 'no', 'never' or 'late'): (1) the lender's DSCR rule, same condition as feasAsset (tested loan, DSCR under the minimum less FEAS.dscrNear); (2) the loan-to-value rule; (3) cash to close above the ceiling.
     Returns '' (survives) or the plain reason. No new money semantics: m = exampleMetrics, dscrOf, FEAS, loanById are the existing ones. */
  function bestPrefilter(S, ex, m, base) {
    const h = m.h,
      hasLoan = loan(h) > 0.5 && m.pay > 0.5;
    if (hasLoan) {
      const ds = dscrOf(S, h);
      if (ds.tested && ds.value !== null && ds.value < ds.min - FEAS.dscrNear) return 'Lender rule - DSCR ' + ds.value.toFixed(2) + ' vs ' + ds.min;
      const pre = loanById(h.loanId),
        ltvMax = pre && pre.dp < 100 ? 100 - pre.dp : null;
      if (ltvMax !== null && baseAmt(h) > 0 && (loan(h) / (1 + (h.mipUp || 0) / 100) / baseAmt(h)) * 100 > ltvMax + 0.01) return 'Lender rule - loan over ' + ltvMax + '% of the price';
    }
    if (base && isFinite(base.ceil) && m.cash > base.ceil) return 'Not possible - needs ' + bestMoney(m.cash) + ', more than your plan ever holds';
    return '';
  }
  /* the base result record of a candidate (no plan run yet) */
  function bestRec(S, cand, m) {
    const ex = cand.ex;
    return {
      id: ex.id,
      src: cand.src,
      ex,
      name: ex.name,
      cat: ex.cat,
      tierName: ex.tierName || '',
      price: m.price,
      verdict: 'never',
      feasible: false,
      month: Infinity,
      nwEnd: 0,
      nwGain: 0,
      cf: m.cf,
      cash: m.cash,
      dscr: m.pay > 0.5 && isFinite(m.dscr) ? m.dscr : null,
      coc: m.cash > 0 ? ((m.cf * 12) / m.cash) * 100 : null,
      short: '',
      pre: false,
    };
  }
  /* BA6 step 1 (cheap, no planner): the record when the prefilter rejects the candidate, else null. Memoised like a full result. */
  function bestPre(S, cand, base) {
    const memo = bestMemoFor(S),
      ck = bestCandFp(cand),
      hit = memo.get(ck);
    if (hit) return hit.pre ? hit : null;
    base = base || bestBase(S);
    const m = exampleMetrics(S, cand.ex),
      why = bestPrefilter(S, cand.ex, m, base);
    if (!why) return null;
    const r = bestRec(S, cand, m);
    r.verdict = 'no';
    r.short = why;
    r.pre = true;
    memo.set(ck, r);
    return r;
  }
  /* one candidate through the planner: { id, key, ex, src, name, cat, price, verdict: 'ok'|'tight'|'no'|'never'|'late', feasible, month, nwEnd, nwGain, cf, cash, dscr, coc, short, pre } ; pre = true when the prefilter rejected it without running the planner.
     usePre = false runs the planner on everything (the full scan the property test compares with). */
  function bestEvaluate(S, cand, base, usePre) {
    usePre = usePre !== false;
    const memo = bestMemoFor(S),
      ck = (usePre ? '' : 'F|') + bestCandFp(cand),
      hit = memo.get(ck);
    if (hit) return hit;
    base = base || bestBase(S);
    if (usePre) {
      const p = bestPre(S, cand, base);
      if (p) return p;
    }
    const ex = cand.ex,
      h = bestAsset(ex, 'ba-' + ex.id),
      r = bestRec(S, cand, exampleMetrics(S, ex));
    const S2 = bestStateWith(S, h),
      pl = planR(S2),
      month = pl.purchase[h.id];
    r.month = month;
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
  /* BA6: the scan in slices. s = bestScan(S, opts); s.step(ms) evaluates survivors until ms (wall clock, opts.now or Date.now) are used and returns progress; s.cancel() stops it; s.progress() is { done, total, prefiltered, scanned, finished, cancelled }.
     The cheap prefilter runs on every candidate first (it is cheap); the planner runs only on the survivors. The result of a finished scan is exactly E.bestAvailable(S, opts) (served from the memo). */
  function bestScan(S, opts) {
    opts = opts || {};
    const sc = bestCandidates(S, opts),
      usePre = opts.prefilter !== false,
      base = bestBase(S),
      now = opts.now || Date.now,
      todo = [];
    let pf = 0,
      i = 0,
      cancelled = false;
    sc.list.forEach((c) => {
      if (usePre && bestPre(S, c, base)) pf++;
      else if (!bestMemoFor(S).has((usePre ? '' : 'F|') + bestCandFp(c))) todo.push(c);
    });
    /* BA8: the planner runs the most promising candidates first (a cheap proxy of the chosen sort, from exampleMetrics only), so the best-so-far list the page shows while scanning fills with likely winners early.
       Order only: every candidate is still run, results are memoised per candidate, so the finished scan is exactly E.bestAvailable(S, opts). Stable on the catalog order. */
    const sortId = BEST_SORTS.indexOf(opts.sort) >= 0 ? opts.sort : 'networth',
      prox = (c) => bestProxy(sortId, exampleMetrics(S, c.ex));
    if (opts.order !== false && todo.length > 1) {
      /* BA10: with 'Let the app pick' the likeliest-to-fit run first (money reachable soon, cash flowing, then the sort's proxy), so the first card the page shows is an affordable one */
      const lead = (c) => {
        if (!opts.autoPick) return 0;
        const m = exampleMetrics(S, c.ex);
        return (m.cash <= base.soon * 1.05 ? 2 : 1) * 2 + (m.cf > 0 ? 1 : 0);
      };
      const kk = new Map(todo.map((c, j) => [c, [lead(c), prox(c), j]]));
      todo.sort((a, b) => kk.get(b)[0] - kk.get(a)[0] || kk.get(b)[1] - kk.get(a)[1] || kk.get(a)[2] - kk.get(b)[2]);
    }
    /* BA9: every survivor has a state: 0 waiting, 1 handed to a worker, 2 done. The in-thread step() runs the waiting ones; a worker pool (bestParallel) takes chunks with next(k) and returns them with accept(j, rec). Same evaluation, same memo, so the finished list is identical either way. */
    const st = new Array(todo.length).fill(0),
      keyOf = (c) => (usePre ? '' : 'F|') + bestCandFp(c);
    let done = 0,
      hand = 0;
    const progress = () => ({ done, total: todo.length, prefiltered: pf, scanned: sc.list.length, checked: sc.list.length - todo.length + done, pool: sc.pool, finished: done >= todo.length && !cancelled, cancelled });
    return {
      step(ms) {
        const t0 = now();
        let ran = 0;
        while (!cancelled && done < todo.length && i < todo.length && (ran === 0 || now() - t0 < (ms == null ? 40 : ms))) {
          const j = i++;
          if (st[j] !== 0) continue;
          bestEvaluate(S, todo[j], base, usePre);
          st[j] = 2;
          done++;
          ran++;
        }
        return progress();
      },
      /* BA9: the next k waiting candidates, marked as handed out: [{ j, cand }] */
      next(k) {
        const out = [];
        while (!cancelled && out.length < k && hand < todo.length) {
          const j = hand++;
          if (st[j] === 0) {
            st[j] = 1;
            out.push({ j, cand: todo[j] });
          }
        }
        return out;
      },
      /* BA9: a worker's record for todo[j] (without ex: the page's own example object is attached) goes into the memo like an in-thread result */
      accept(j, rec) {
        if (st[j] === 2 || !rec) return;
        const r = Object.assign({}, rec, { ex: todo[j].ex });
        bestMemoFor(S).set(keyOf(todo[j]), r);
        st[j] = 2;
        done++;
      },
      /* BA9: take back what was handed out and not returned (a worker died): the in-thread step runs it */
      release() {
        for (let j = 0; j < st.length; j++) if (st[j] === 1) st[j] = 0;
        hand = 0;
        i = 0;
      },
      cancel() {
        cancelled = true;
      },
      progress,
      /* BA8: the ranked list of everything checked so far (same fields as E.bestAvailable, same ranking code, but only over the candidates already evaluated; the memo is read, nothing is run) */
      partial(o) {
        const memo = bestMemoFor(S),
          got = [];
        sc.list.forEach((c) => {
          const r = memo.get((usePre ? '' : 'F|') + bestCandFp(c));
          if (r) got.push(r);
        });
        return bestAssemble(Object.assign({}, opts, o || {}), sc, base, got, S);
      },
    };
  }
  /* ---------- BA9: the worker pool. The scan's planner runs (about 35 ms each) are independent of each other, so they can run in Web Workers. Nothing here changes any number: a worker runs the same E.bestEvaluate on a copy of the state
     and sends the record back; the page puts it into the same memo (scan.accept), so the finished list equals the in-thread one. bestWorkerInit(scope) is the worker's whole program (the page builds the worker from the engine source plus this function's text).
     Protocol: page -> { t:'init', sid, S } -> worker answers { t:'ready', sid }; page -> { t:'run', id, sid, usePre, cands } -> worker answers { t:'res', id, sid, recs } (records without ex) or { t:'err', id, sid, msg }. */
  function bestWorkerInit(scope) {
    const En = scope.Engine;
    let St = null,
      sid = 0;
    scope.onmessage = (e) => {
      const m = e.data || {};
      try {
        if (m.t === 'init') {
          St = m.S;
          sid = m.sid;
          scope.postMessage({ t: 'ready', sid });
        } else if (m.t === 'run') {
          const recs = m.cands.map((c) => {
            const r = Object.assign({}, En.bestEvaluate(St, c, undefined, m.usePre));
            delete r.ex;
            return r;
          });
          scope.postMessage({ t: 'res', id: m.id, sid: m.sid, recs });
        }
      } catch (err) {
        scope.postMessage({ t: 'err', id: m.id, sid: m.sid, msg: String((err && err.message) || err) });
      }
    };
  }
  let BEST_JOB = 0;
  /* a candidate as plain data for postMessage: the purchase examples carry display functions (note, shipped.why, at any depth) that the planner never calls; they are left out (the page keeps its own ex object for the card) */
  const bestStrip = (v) => (Array.isArray(v) ? v.map(bestStrip) : v && typeof v === 'object' ? Object.keys(v).reduce((o, k) => (typeof v[k] === 'function' ? o : ((o[k] = bestStrip(v[k])), o)), {}) : v);
  const bestPlain = (c) => ({ src: c.src, key: c.key, ex: bestStrip(c.ex) });
  /* drives a scan with workers (objects with postMessage, terminate and settable onmessage / onerror, like Web Workers). o: { chunk (default 3), usePre, onTick(), onFail(why) }. Returns { cancel(), failed(), ready() }.
     Any worker error, or a message the page cannot clone, takes the handed-out candidates back (scan.release) and calls onFail once: the caller then finishes the scan in-thread. */
  function bestParallel(sc, workers, S, o) {
    o = o || {};
    const sid = ++BEST_JOB,
      chunk = Math.max(1, Math.round(+o.chunk) || 3),
      inflight = new Map();
    let dead = false,
      nReady = 0;
    const fail = (why) => {
      if (dead) return;
      dead = true;
      sc.release();
      if (o.onFail) o.onFail(String(why || 'worker failed'));
    };
    const feed = (w) => {
      if (dead) return;
      const items = sc.next(chunk);
      if (!items.length) return;
      const id = ++BEST_JOB;
      inflight.set(id, items);
      try {
        w.postMessage({ t: 'run', id, sid, usePre: o.usePre !== false, cands: items.map((x) => bestPlain(x.cand)) });
      } catch (e) {
        fail(e);
      }
    };
    workers.forEach((w) => {
      w.onmessage = (e) => {
        const m = e.data || {};
        if (dead || m.sid !== sid) return;
        if (m.t === 'ready') {
          nReady++;
          feed(w);
        } else if (m.t === 'res') {
          const items = inflight.get(m.id);
          if (!items) return;
          inflight.delete(m.id);
          items.forEach((it, k) => sc.accept(it.j, m.recs[k]));
          if (o.onTick) o.onTick();
          feed(w);
        } else if (m.t === 'err') fail(m.msg);
      };
      w.onerror = (e) => fail((e && e.message) || 'worker error');
      try {
        w.postMessage({ t: 'init', sid, S });
      } catch (e) {
        fail(e);
      }
    });
    return {
      cancel() {
        dead = true;
        sc.cancel();
      },
      abort: fail /* the page gives up on the pool (no worker answered in time): the in-thread step finishes the scan */,
      failed: () => dead,
      ready: () => nReady,
    };
  }
  const BEST_KEY = {
    networth: (r) => r.nwEnd,
    cashflow: (r) => r.cf,
    coc: (r) => (r.coc == null ? -Infinity : r.coc),
    dscr: (r) => (r.dscr == null ? Infinity : r.dscr) /* no loan = nothing to cover = best */,
    cash: (r) => -r.cash,
    soonest: (r) => (isFinite(r.month) ? -r.month : -Infinity) /* BA12: earlier month = better */,
  };
  /* the one plain-language line for a ranked result */
  function bestWhy(r, sort) {
    if (!r.feasible) return r.short.replace(/\.$/, '') + ' (price ' + bestMoney(r.price) + ', ' + bestMoney(r.cash) + ' cash needed).';
    const nw = (r.nwGain >= 0 ? 'Adds ' : 'Costs ') + bestMoney(Math.abs(r.nwGain)) + ' of net worth by plan end',
      cf = 'cash flow ' + bestMoney(r.cf) + '/mo',
      cash = bestMoney(r.cash) + ' cash needed',
      when = 'bought ' + bestWhenText(r.month);
    const line =
      sort === 'cashflow'
        ? 'Highest cash flow: ' + bestMoney(r.cf) + '/mo; ' + cash + '; ' + when
        : sort === 'coc'
          ? 'Best return on your cash: ' + (r.coc == null ? 'n/a' : Math.round(r.coc * 10) / 10 + '% a year') + ' (' + cf + ' on ' + cash + '); ' + when
          : sort === 'dscr'
            ? 'Safest to pay: ' + (r.dscr == null ? 'no loan to pay' : 'DSCR ' + r.dscr.toFixed(2)) + '; ' + cf + '; ' + when
            : sort === 'cash'
              ? 'Least cash to start: ' + cash + '; ' + cf + '; ' + when
              : sort === 'soonest'
                ? 'Bought soonest: ' + bestWhenText(r.month) + '; ' + cf + '; ' + cash
              : nw + ' (' + cf + '); ' + cash + '; ' + when;
    return line + (r.verdict === 'tight' && r.short ? '. Tight: ' + r.short : '') + '.';
  }
  function bestRank(results, opts) {
    opts = opts || {};
    const sort = BEST_SORTS.indexOf(opts.sort) >= 0 ? opts.sort : 'networth',
      key = BEST_KEY[sort];
    const cff = !!opts.cfFirst && sort !== 'soonest'; /* BA12: 'Soonest bought' ranks the buyable ones by buy month only (ties: net worth, then id), so the money-making step is skipped for it. */
    const cfx = !!opts.cfFirst; /* BA10: money-making examples lead among the ones the plan can buy; the ones it cannot buy yet go below, the cheapest to start first (closest to affordable) */
    const sm = (r) => (isFinite(r.month) ? r.month : Infinity),
      soonX = sort === 'soonest'; /* BA12b (E-BA12B-3): under Soonest bought the ones the plan cannot buy go by buy month too (never last) */
    const sorted = results.slice().sort((a, b) => {
      const ka = key(a),
        kb = key(b);
      return (
        (b.feasible ? 1 : 0) - (a.feasible ? 1 : 0) ||
        (cff && a.feasible && b.feasible ? (b.cf > 0 ? 1 : 0) - (a.cf > 0 ? 1 : 0) : 0) ||
        (soonX && !a.feasible && !b.feasible && sm(a) !== sm(b) ? (sm(a) < sm(b) ? -1 : 1) : 0) ||
        (cfx && !a.feasible && !b.feasible && a.cash !== b.cash ? a.cash - b.cash : 0) ||
        (a.feasible && ka !== kb ? (kb > ka ? 1 : -1) : 0) ||
        b.nwEnd - a.nwEnd ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      );
    });
    return sorted.map((r, i) => Object.assign({}, r, { rank: i + 1, why: bestWhy(r, sort) }));
  }
  /* BA7: the filter choices that exist in the catalog: regions (from entries that carry one) and loans, each with a count over the whole pool (unfiltered, so the choices stay stable) */
  /* BA5: opts { types, minPrice, maxPrice } = the Type and Price the user has chosen: the Region and Loan choices are then only the ones valid for that type and price band (a loan is a real option only for some types and bands: BEST_GEN_GRID),
     with counts over the matching examples, and only those with at least BEST_MIN_SHOW (10) matches are offered, so every choice the page lists shows 10 or more examples. No opts = the whole pool (the older call). */
  const BEST_MIN_SHOW = 10;
  function bestFacets(o) {
    o = o || {};
    const types = Array.isArray(o.types) && o.types.length ? o.types : null,
      lo = +o.minPrice > 0 ? +o.minPrice : 0,
      hi = +o.maxPrice > 0 ? +o.maxPrice : Infinity,
      narrow = !!(types || lo || hi < Infinity),
      rg = {},
      ln = {};
    bestPool().forEach((c) => {
      const ex = c.ex;
      if (types && types.indexOf(ex.cat) < 0) return;
      if (ex.f.price < lo || ex.f.price > hi) return;
      if (ex.region) rg[ex.region] = (rg[ex.region] || 0) + 1;
      if (ex.loanId) ln[ex.loanId] = (ln[ex.loanId] || 0) + 1;
    });
    const keep = (n) => !narrow || n >= BEST_MIN_SHOW;
    return {
      regions: Object.keys(rg).filter((id) => keep(rg[id])).sort().map((id) => ({ id, n: rg[id] })),
      loans: Object.keys(ln).filter((id) => keep(ln[id])).sort().map((id) => ({ id, n: ln[id], name: (loanById(id) || {}).name || id })),
    };
  }
  /* BA10: the page's floor on a shown list (Austin: at least 5 homes cash flowing, at least 3 assets over $400 a month). Among the ones the plan can buy, the first f.homesPos single-family homes with cash flow above $0 and the first f.over assets
     above f.overAt ($400 a month) in rank order are kept in the list when they exist and fit the plan; the rest of the list is the top of the ranking. The list stays in rank order. No example is changed, nothing is invented: a floor that cannot be met
     (not enough such examples can be bought) is simply not met, and the page says so. */
  function bestFloors(ranked, limit, f) {
    const need = { homesPos: Math.max(0, +f.homesPos || 0), over: Math.max(0, +f.over || 0), overAt: f.overAt == null ? 400 : +f.overAt },
      must = new Set();
    const pick = (pred, n) => {
      let c = 0;
      for (let i = 0; i < ranked.length && c < n; i++) if (ranked[i].feasible && pred(ranked[i])) (must.add(ranked[i]), c++);
    };
    pick((r) => r.cat === 'house' && r.cf > 0, need.homesPos);
    pick((r) => r.cf > need.overAt, need.over);
    const out = new Set(must);
    for (let i = 0; i < ranked.length && out.size < limit; i++) out.add(ranked[i]);
    return ranked.filter((r) => out.has(r)).slice(0, limit).map((r, i) => Object.assign({}, r, { rank: i + 1 }));
  }
  function bestAvailable(S, opts) {
    opts = opts || {};
    const sc = bestCandidates(S, opts),
      base = bestBase(S);
    return bestAssemble(
      opts,
      sc,
      base,
      sc.list.map((c) => bestEvaluate(S, c, base, opts.prefilter !== false)),
      S,
    );
  }
  /* BA10: 'Let the app pick'. E.bestAutoPick(S, pinned, sort, o): pinned = the filters the user set ({ types, minPrice, maxPrice, region(s), loanId(s) }); every filter left out is unpinned and the app chooses it.
     The search covers the unpinned filter space over the whole pool (all regions, types, loans and prices that match the pinned ones): the cheap proxy (see bestAutoSelect: affordable first, cash flowing first, then the chosen sort, spread over types, regions and loans) chooses
     which BEST_MAX_SCAN candidates go through the real planner scan (the same E.bestScan / workers machinery the page uses), and the answer is ranked best-first across them: what the plan can buy first, the ones that make money first, then the sort.
     Pinned filters are strictly respected (they are ordinary filters of the scan). Returns the bestAvailable answer plus { pinned, auto, words, picked: { types, regions, loans } } (counts over the shown list). Pure, deterministic. */
  const BEST_DIM_NAME = { types: 'type', price: 'price range', region: 'region', loan: 'loan type' };
  function bestAutoOpts(pinned, sort, o) {
    return Object.assign({}, pinned || {}, o || {}, { sort: sort || (pinned && pinned.sort) || 'networth', autoPick: true, cfFirst: true, floors: { homesPos: 5, over: 3, overAt: 400 } });
  }
  function bestPinnedDims(pinned) {
    pinned = pinned || {};
    const want = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean),
      d = [];
    if (want(pinned.types).length) d.push('types');
    if (+pinned.minPrice > 0 || +pinned.maxPrice > 0) d.push('price');
    if (want(pinned.regions || pinned.region).length) d.push('region');
    if (want(pinned.loanIds || pinned.loanId).length) d.push('loan');
    return d;
  }
  const bestJoin = (a) => (a.length < 2 ? a.join('') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  function bestPickedWords(pinned) {
    const pd = bestPinnedDims(pinned),
      auto = ['region', 'types', 'loan', 'price'].filter((k) => pd.indexOf(k) < 0),
      plural = { region: 'regions', types: 'types', loan: 'loan types', price: 'price ranges' };
    if (!auto.length) return 'You chose every filter, so these are the best examples that match them.';
    return (
      (pd.length ? 'You chose the ' + bestJoin(pd.map((k) => BEST_DIM_NAME[k])) + '. ' : '') +
      'The app looked at all ' + bestJoin(auto.map((k) => plural[k])) + ' and picked these' + (pd.length ? ' for you.' : '.')
    );
  }
  function bestPickedOf(list) {
    const tally = (f) => {
      const m = {};
      list.forEach((r) => {
        const k = f(r);
        if (k) m[k] = (m[k] || 0) + 1;
      });
      return Object.keys(m).sort((a, b) => m[b] - m[a] || (a < b ? -1 : 1)).map((id) => ({ id, n: m[id] }));
    };
    return { types: tally((r) => r.cat), regions: tally((r) => r.ex.region), loans: tally((r) => r.ex.loanId) };
  }
  function bestAutoPick(S, pinned, sort, o) {
    const opts = bestAutoOpts(pinned, sort, o),
      R = bestAvailable(S, opts),
      pd = bestPinnedDims(pinned);
    return Object.assign(R, { pinned: pd, auto: ['types', 'price', 'region', 'loan'].filter((k) => pd.indexOf(k) < 0), words: bestPickedWords(pinned), picked: bestPickedOf(R.list) });
  }
  /* the ranked answer over the evaluated results in 'all' (the whole scan list for bestAvailable, the part done so far for a scan's partial()) */
  /* BA12: the buy month of a candidate the prefilter ruled out (it skipped the planner): the same planner run bestEvaluate makes (candidate appended as the LAST planned asset), memoised. Run only for the cards on screen. */
  function bestMonthOf(S, r) {
    if (!r.pre) return r.month;
    const memo = bestMemoFor(S),
      ck = 'M|' + bestCandFp({ ex: r.ex });
    if (memo.has(ck)) return memo.get(ck);
    const h = bestAsset(r.ex, 'ba-' + r.ex.id),
      m = planR(bestStateWith(S, h)).purchase[h.id];
    const v = isFinite(m) ? m : Infinity;
    memo.set(ck, v);
    return v;
  }
  /* BA12: the buy-time words of a card: 'now · Dec 2026', 'in 7 mo · Jul 2027', 'in 7.3 yr · Mar 2034', or 'Your plan cannot buy this within 50 years'. dtm(m) = the app's month-year of month m (window.RepDate.dtm); without it the words stop at the time.
     BA12b (E-BA12B-5): the one buy-time formatter (the 'why' line uses it too). */
  function bestWhenText(month, years, dtm) {
    if (month == null || !isFinite(month)) return 'Your plan cannot buy this within ' + (Math.round(+years) || 50) + ' years';
    const m = Math.max(0, Math.round(month)),
      t = m <= 0 ? 'now' : m < 12 ? 'in ' + m + ' mo' : 'in ' + Math.round((m / 12) * 10) / 10 + ' yr';
    return typeof dtm === 'function' ? t + ' · ' + dtm(m) : t;
  }
  /* BA12b (E-BA12B-2): the buy-time line of a card as { label, text }. 'Bought' only for a card the plan can buy; a card it cannot buy says what happens in words, so 'Not yet' never sits next to 'Bought: in 2 yr':
     a rule blocks it ('Your plan has the money in 2 yr · Dec 2028, but a lender rule blocks it.'), after the plan ends, or never ('Your plan cannot buy this within 50 years'). */
  function bestWhenLine(r, years, dtm) {
    const t = bestWhenText(r.month, years, dtm);
    if (r.feasible) return { label: 'Bought', text: t };
    if (r.month == null || !isFinite(r.month)) return { label: 'When', text: t };
    if (r.verdict === 'late') return { label: 'When', text: 'Your plan could buy it ' + t + ', after your plan ends.' };
    const why = /^Lender rule/.test(r.short || '') ? 'a lender rule blocks it' : /^Plan rule/.test(r.short || '') ? 'one of your plan rules blocks it' : 'the reason below blocks it';
    return { label: 'When', text: 'Your plan has the money ' + t + ', but ' + why + '.' };
  }
  /* BA12b: a ruled-out card's buy month if it is already known (memo), else undefined; never runs the planner */
  function bestMonthPeek(S, r) {
    if (!r.pre) return r.month;
    return bestMemoFor(S).get('M|' + bestCandFp({ ex: r.ex }));
  }
  /* BA12 (E-BA12-1): the 'They cover ...' parts of the summary, each list de-duplicated by the words shown (three loans are all named 'Cash purchase': cashh, mfCash, cashb). typeName / loanName turn ids into words. */
  function bestCoverParts(list, typeName, loanName) {
    const pk = bestPickedOf(list || []),
      uniq = (a) => a.filter((x, i) => x && a.indexOf(x) === i),
      tn = typeName || ((x) => x),
      ln = loanName || ((x) => x),
      types = uniq(pk.types.map((t) => tn(t.id))),
      loans = uniq(pk.loans.map((l) => ln(l.id))).slice(0, 3),
      nr = uniq(pk.regions.map((r) => r.id)).length;
    return [nr ? nr + (nr === 1 ? ' region' : ' regions') : '', types.join(', '), loans.join(', ')].filter(Boolean);
  }
  function bestAssemble(opts, sc, base, all, S) {
    const sort = BEST_SORTS.indexOf(opts.sort) >= 0 ? opts.sort : 'networth';
    const ok = all.filter((r) => r.feasible),
      bad = all.filter((r) => !r.feasible);
    /* BA12b: the buy month of a prefilter-ruled-out card needs a planner run. opts.lazyMonths (the page): never run it here; a month not known yet is left as Infinity with monthPending = true, the page works the
       missing ones out in small steps (E.bestMonthOf) and assembles again. Otherwise the months of the cards shown are worked out here, and under Soonest bought with includeInfeasible all of the left-out ones (their order needs them). */
    const lazy = !!opts.lazyMonths,
      monthOf = (r, eager) => (!S || !r.pre ? r.month : eager && !lazy ? bestMonthOf(S, r) : bestMonthPeek(S, r)),
      withMonth = (r, eager) => {
        if (!S || !r.pre) return r;
        const m = monthOf(r, eager);
        return Object.assign({}, r, m === undefined ? { month: Infinity, monthPending: true } : { month: m, monthPending: false });
      },
      bad2 = bad.map((r) => withMonth(r, sort === 'soonest' && !!opts.includeInfeasible));
    const ranked = bestRank(opts.includeInfeasible ? ok.concat(bad2) : ok, Object.assign({}, opts, { sort })),
      limit = Math.max(1, Math.round(+opts.limit) || 10);
    let none = '';
    if (!sc.list.length) none = 'No example matches these filters. Clear a filter, try another type, or a wider price range.';
    else if (!ok.length && bad.length) {
      /* BA10: the reasons are grouped without their dollar figures, so the header never quotes one example's number as if it were every example's ('-$113/mo' above cards that say -$85) */
      const grp = (t) =>
          /^Plan rule - loses/.test(t)
            ? 'a home must never lose money each month after the loan, tax, insurance and upkeep'
            : /^Not possible - (short \$|funded only|cash runs out)|never has enough/.test(t)
              ? 'your plan does not have the cash in time'
              : t.charAt(0).toLowerCase() + t.slice(1),
        why = {};
      bad.forEach((r) => (why[grp(r.short)] = (why[grp(r.short)] || 0) + 1));
      const top = Object.keys(why).sort((a, b) => why[b] - why[a] || (a < b ? -1 : 1))[0];
      none = 'None of the ' + bad.length + ' examples can be bought next with your plan as it is. Most common reason: ' + top + '. More savings, more income or a later plan end can change that.';
    }
    const shown = opts.floors ? bestFloors(ranked, limit, opts.floors) : ranked.slice(0, limit);
    if (S)
      shown.forEach((r) => {
        if (!r.pre) return;
        const m = monthOf(r, true); /* BA12: every card shows when the plan can buy it, including the ones the prefilter ruled out */
        if (m === undefined) Object.assign(r, { month: Infinity, monthPending: true });
        else Object.assign(r, { month: m, monthPending: false });
      });
    /* BA12b (E-BA12B-1): every example the plan cannot buy next, ranked like the list (the page lists them 10 at a time); months the memo does not have yet are pending */
    const leftOut = bestRank(bad2, Object.assign({}, opts, { sort })).map((r) => (r.pre && r.monthPending ? withMonth(r, false) : r));
    return {
      sort,
      list: shown,
      total: ranked.length,
      feasibleCount: ok.length,
      rejected: bad.map((r) => ({ id: r.id, name: r.name, verdict: r.verdict, short: r.short })),
      leftOut,
      scanned: sc.list.length,
      pool: sc.pool,
      capped: sc.capped,
      base,
      none,
    };
  }
  /* ---------- BA13 + BA11: THE FINANCES BEHIND A BEST AVAILABLE CARD. E.bestFinances(S, r) -> { kind, month, groups[{ id, title, lines[{ id, label, v, f, text }] }], nums, timeline }.
     Austin (BA13): "Every best available example should instead show the finances behind each asset. For a home it would show the total cash needed, value add, rent, etc". BA11: the card's buy timeline (loan terms, the refinance:
     when, cash back, 2% closing costs; what buying 3 months earlier or later does; a small timeline in months from today).
     No new money math: the candidate is appended as the LAST planned asset exactly as Add to plan does (bestAsset + bestStateWith, the fixed id 'ba-<example id>'), the plan runs once (planR, today's dollars), and every figure is read
     from what the asset page and Can I buy this? read: pl.V[id] (income after costs, loan payment, mortgage insurance, cash flow, value added), needFor (cash to close), pl.trust[id] (cash needed / short), pl.loanEnd, pl.purchase,
     E.cashOutRefi (the Timeline's refinance what-if, default 6 months after buying, 75% of the value capped by Settings, closing costs REFI_COST = 2% of the new loan). Timing: the same plan re-run with the candidate's date pinned
     (buyIn = month -/+ 3, buyFix = true: a user-pinned date is the real buy date). f = how the page writes v: '$' money, '$mo' money a month (signed), '%' percent, 'mo' months, 'n' a count, 't' words in text only.
     Pure (no DOM, storage, clock or random), never changes S, memoised per state like the scan. */
  const BEST_FIN_SHIFT = 3; /* BA11: the timing what-if moves the buy date this many months earlier and later */
  function bestFinances(S, r) {
    const ex = r && r.ex ? r.ex : r;
    if (!ex || !ex.f) return null;
    const memo = bestMemoFor(S),
      ck = 'FIN|' + bestCandFp({ ex });
    if (memo.has(ck)) return memo.get(ck);
    const id = 'ba-' + ex.id,
      h = bestAsset(ex, id),
      S2 = bestStateWith(S, h),
      pl = planR(S2),
      v = pl.V[id],
      tr = pl.trust[id] || {},
      month = pl.purchase[id],
      type = h.type || 'house',
      multi = isMulti(h),
      kind = type === 'business' ? 'business' : type === 'commercial' ? 'commercial' : multi ? 'multi' : 'home',
      lo = loanById(h.loanId),
      L = loan(h),
      hasLoan = L > 0.5,
      down = downAmt(h),
      closing = (h.price * clPct(S2, h)) / 100,
      capex = Math.max(0, +h.capex || 0),
      cash = needFor(S2, h) /* the card's and the asset page's Cash needed: down + closing + repairs paid in cash */,
      later = vaLater(h) /* VA1 (int8): a planned asset's cash repairs are paid after the buy, in equal amounts, so they are not in the cash to close */,
      close = needClose(S2, h) /* VA1: Can I buy this? 'Cash to close' and pl.trust[id].need: down + closing only when the repairs come later */,
      pmiIn = isFinite(+h.pmi) && +h.pmi > 0 ? +h.pmi : 0 /* BA11: an h.pmi on the asset (none of the catalog has one today) is read when the loan itself has no mortgage insurance */,
      mi = v.mip > 0 ? v.mip : pmiIn,
      gross = type === 'business' ? h.rent : rentIn(h) + v.reimb,
      lift = +h.liftIncome || 0,
      ds = hasLoan ? dscrOf(S2, h) : null,
      s8 = /section 8/i.test((ex.name || '') + ' ' + (ex.tierName || '') + ' ' + (ex.type || '')),
      rent8 = isFinite(+ex.s8rent) && +ex.s8rent > 0 ? +ex.s8rent : isFinite(+(ex.f || {}).s8rent) && +ex.f.s8rent > 0 ? +ex.f.s8rent : 0;
    const ln = (gid, lid, label, val, f, text) => ({ id: lid, label, v: val, f, text, g: gid });
    const buy = [ln('buy', 'price', 'Price', h.price, '$', type === 'business' ? 'What you pay the seller for the business.' : 'What you pay the seller.')];
    if (hasLoan) buy.push(ln('buy', 'down', 'Down payment (' + +(+h.dp).toFixed(2) + '% of the price)', down, '$', 'Your own cash toward the price. The loan pays the rest.'));
    else buy.push(ln('buy', 'down', 'Paid in cash', down, '$', 'No loan: you pay the whole price yourself.'));
    buy.push(ln('buy', 'closing', 'Closing costs (' + +(+clPct(S2, h)).toFixed(2) + '% of the price)', closing, '$', 'Lender, title and other fees paid on the day you buy.'));
    if (later) buy.push(ln('buy', 'close', 'Cash to close', close, '$', 'Down payment and closing costs: the cash you need on the day you buy. The same figure as Cash to close on Can I buy this?'));
    if (capex > 0.5) {
      const nA = later ? vaSplit(h).n : 0;
      buy.push(h.finCapex ? ln('buy', 'repairs', 'Repairs paid by the loan', capex, '$', 'The repair work is part of the loan, so it is not in the cash below.') : later ? ln('buy', 'repairs', 'Repairs paid in cash', capex, '$', 'Paid after you buy, ' + (nA > 1 ? 'in ' + nA + ' equal amounts' : 'in one amount') + ": the trust's cash first, then any room left on the credit line, then your savings. Not part of the cash to close." /* E-INT8-7: the order payVA pays in */) : ln('buy', 'repairs', 'Repairs paid in cash', capex, '$', 'Work done after you buy, paid from your own cash.'));
    }
    buy.push(ln('buy', 'cash', 'Total cash needed', cash, '$', later ? 'Cash to close plus the repairs paid after you buy. The same figure as Cash needed on the card and the asset page.' : 'Down payment, closing costs and cash repairs together. The same figure as Cash to close on Can I buy this?'));
    const val = [];
    if (+h.arv > 0) {
      val.push(ln('value', 'arv', type === 'business' ? 'Value after the changes' : 'Value after repairs', +h.arv, '$', 'What it should be worth once the planned work is done.'));
      val.push(ln('value', 'valueAdd', 'Value added', v.valueGain, '$', 'Value after repairs, less the price and the repairs. Equity you create, not cash in hand.'));
    } else val.push(ln('value', 'valueAdd', 'Value added', 0, '$', 'No repair or upgrade plan in this example, so the value starts at the price.'));
    if (lift > 0) val.push(ln('value', 'lift', 'Income after the upgrade (+' + +lift.toFixed(2) + '%)', h.rent * (1 + lift / 100), '$mo', 'What the asset should bring in each month once the upgrade is done.'));
    const mon = [];
    if (kind === 'business') {
      mon.push(ln('month', 'revenue', 'Revenue', revOf(h), '$mo', 'All the money the business takes in each month.'));
      mon.push(ln('month', 'margin', 'Profit margin', marginOf(h), '%', 'The share of revenue left after the business pays its own costs.'));
      mon.push(ln('month', 'rent', 'Owner profit', h.rent, '$mo', 'Revenue times the margin: what the business pays you before the loan.'));
    } else {
      if (kind === 'multi') mon.push(ln('month', 'units', 'Units', unitsOf(h), 'n', 'Homes or apartments that pay rent.'));
      mon.push(ln('month', 'rent', kind === 'multi' ? 'Total rent, all units' : kind === 'commercial' ? 'Rent, all tenants' : 'Rent', h.rent, '$mo', kind === 'multi' ? 'About ' + bestMoney(h.rent / unitsOf(h)) + ' a unit each month.' : 'What the tenant pays each month.'));
      if (rent8 > 0) mon.push(ln('month', 's8', 'Section 8 rent', rent8, '$mo', 'The rent a housing voucher would pay.'));
      else if (s8) mon.push(ln('month', 's8', 'Section 8', null, 't', 'The rent above is a Section 8 voucher rent. It sits under the government cap for the area.'));
      if (v.reimb > 0.5) mon.push(ln('month', 'reimb', 'Tenants repay costs (' + +(+h.nnn || 0).toFixed(0) + '% NNN)', v.reimb, '$mo', 'Tenants pay back this share of tax, insurance and upkeep, on top of rent.'));
      mon.push(ln('month', 'costs', 'Running costs', -(gross - v.noi), '$mo', 'Empty months, tax, insurance, ' + (kind === 'commercial' ? 'CAM' : 'HOA') + ', repairs and management.'));
    }
    mon.push(ln('month', 'noi', type === 'business' ? 'Income before the loan' : 'Income after running costs', v.noi, '$mo', 'What is left before the loan payment.'));
    mon.push(ln('month', 'pay', 'Loan payment', -(v.P + v.mip), '$mo', hasLoan ? (h.io ? 'Interest only' : 'Principal and interest') + (v.mip > 0 ? ', plus mortgage insurance.' : '.') : 'No loan, so no payment.'));
    if (mi > 0.005) mon.push(ln('month', 'mi', v.mip > 0 ? 'Mortgage insurance (in the payment)' : 'Mortgage insurance (PMI) on the asset', -mi, '$mo', v.mip > 0 ? 'Part of the loan payment above, charged by the lender.' : 'Typed on the asset; the plan payment above does not include it.'));
    mon.push(ln('month', 'cf', 'Cash flow', v.cf, '$mo', 'What you keep each month after running costs and the loan. The same as Cash flow on the card and the asset page.'));
    const lt = [];
    if (hasLoan) {
      lt.push(ln('loan', 'loanName', 'Loan', null, 't', lo ? lo.name : 'Custom loan'));
      lt.push(ln('loan', 'loanAmt', 'Loan amount', L, '$', 'What you borrow' + ((h.mipUp || 0) > 0 ? ', with the upfront insurance added in.' : h.finCapex && capex > 0 ? ', with the repairs included.' : '.')));
      lt.push(ln('loan', 'rate', 'Interest rate', +h.rate, '%', 'Yearly rate on the loan.'));
      lt.push(ln('loan', 'term', 'Term', Math.round(h.term), 'mo', h.io ? 'Interest only: the balance is not paid down.' : 'Months to pay it off with the regular payment.'));
      if (ds && ds.value !== null) lt.push(ln('loan', 'dscr', 'DSCR', ds.value, 'x', ds.tested ? 'Income divided by the payment. This lender wants ' + ds.min + ' or more.' : 'Income divided by the payment. This loan is approved on your income, not on this ratio.'));
    } else lt.push(ln('loan', 'loanName', 'Loan', null, 't', 'No loan: bought with cash.'));
    /* BA11: the timeline. Every month is months from today (month 0 = today); the page writes it with the app's calendar. */
    const planEnd = pl.planM,
      paid = pl.loanEnd ? pl.loanEnd[id] : Infinity,
      due = v.refi && isFinite(month) ? month + v.refi.month : null;
    let refi = null;
    if (isFinite(month)) {
      const c = cashOutRefi(S2, id, { _pl: pl, light: true });
      refi = { ok: !!c.ok, month: c.month, value: c.value, newLoan: c.newLoan, ltv: c.ltv, costs: c.costs, costPct: c.costPct, payoff: c.payoff, proceeds: c.proceeds, cfBefore: c.cfBefore, cfAfter: c.cfAfter, newPay: c.newPay, reason: c.reason || '' };
    }
    const firstCf = (P, m) => {
      if (!isFinite(m)) return null;
      const a = P.assetsAt(Math.max(0, Math.round(m))).find((x) => x.id === id);
      return a ? a.cf : null;
    };
    const sens = [];
    if (isFinite(month)) {
      const m0 = Math.max(0, Math.round(month));
      [-BEST_FIN_SHIFT, 0, BEST_FIN_SHIFT].forEach((d) => {
        if (!d) return void sens.push({ d: 0, want: m0, month: m0, short: Math.max(0, +tr.short || 0), need: tr.need, cf: firstCf(pl, m0), nwEnd: pl.horizon.nw, nwDelta: 0 });
        const want = m0 + d;
        if (want < 0) return void sens.push({ d, want, before: true });
        const h3 = Object.assign({}, h, { buyIn: want, buyFix: true }),
          P3 = planR(bestStateWith(S, h3)),
          m3 = P3.purchase[id],
          t3 = P3.trust[id] || {};
        sens.push({ d, want, month: isFinite(m3) ? m3 : null, short: Math.max(0, +t3.short || 0), need: t3.need, cf: firstCf(P3, m3), nwEnd: P3.horizon.nw, nwDelta: P3.horizon.nw - pl.horizon.nw });
      });
    }
    const vaR = later && pl.va ? pl.va[id] : null,
      vaWarn = vaR && isFinite(month) ? timeLines(S2, pl, id).warn || '' : '' /* E-INT8-7: the asset page's warning when the credit line pays part of the work */;
    const events = [{ k: 'today', m: 0, label: 'Today' }];
    if (isFinite(month)) events.push({ k: 'buy', m: Math.max(0, Math.round(month)), label: 'Bought' });
    if (vaR && isFinite(vaR.first)) events.push({ k: 'reno', m: vaR.first, label: 'Renovations start' });
    if (refi && refi.ok) events.push({ k: 'refi', m: refi.month, label: 'Refinance (what-if)' });
    if (due !== null) events.push({ k: 'due', m: due, label: 'Loan comes due, refinanced' });
    if (isFinite(month) && hasLoan && isFinite(paid) && paid > 0) events.push({ k: 'paid', m: paid, label: 'Loan paid off' });
    events.push({ k: 'end', m: planEnd, label: 'Plan end' });
    events.sort((a, b) => a.m - b.m);
    const span = Math.max(12, ...events.map((e) => e.m));
    const out = {
      id,
      kind,
      vaWarn,
      month: isFinite(month) ? month : Infinity,
      groups: [
        { id: 'buy', title: 'To buy it', lines: buy },
        { id: 'value', title: 'Value add', lines: val },
        { id: 'month', title: 'Every month', lines: mon },
        { id: 'loan', title: 'Loan terms', lines: lt },
      ],
      nums: { price: h.price, down, closing, capex, cash, close, later, arv: +h.arv || 0, valueAdd: v.valueGain, rent: h.rent, noi: v.noi, pay: v.P + v.mip, mi, cf: v.cf, loan: L, rate: +h.rate, term: h.term, io: !!h.io, dscr: ds ? ds.value : null, need: tr.need },
      timeline: { month: isFinite(month) ? month : null, planEnd, paid: isFinite(paid) ? paid : null, due, refi, sens, shift: BEST_FIN_SHIFT, events, span, mi, miFrom: v.mip > 0 ? 'loan' : pmiIn > 0 ? 'pmi' : '' },
    };
    memo.set(ck, out);
    return out;
  }
