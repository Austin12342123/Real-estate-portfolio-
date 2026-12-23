  /* REFI1 (Austin, 2026-12-13): the Refinances page. "an overview of the refinances that they'll need to perform throughout the plan ... an explanation as to how the refinance would work, ... allow them to choose the refinance method ...
     closely linked to the upcoming finance feature."
     refiOverview(S, o) is PURE: it reads the plan and never changes S. o.planOf(S) = the plan function to use (the app passes its own, so figures are in the unit the app shows); default plan.
       events  every refinance the plan does, in month order.
               kind 'due'     = a loan that comes due with a balance left (an interest-only period, a balloon or a line's draw period ends). The plan must refinance it in that month.
                                method 'rateterm' (the default, what the plan has always done: the balance rolls into a new level-payment loan at the asset's refinance rate and term, no cash out)
                                or 'cashout' (h.cashOut is set for that same month: a new loan at ltv % of the value pays the old one off, costs are paid and the rest goes to the plan's cash).
                                options.rateterm / options.cashout = what each method does in that month, with ok false and a reason when it is not possible.
               kind 'cashout' = an optional cash-out refinance the user planned (here or on the Timeline) in a month the loan is not due.
       later   loans that come due after the plan ends (or after the asset is sold): listed, not refinanced in the plan.
       pulls   every purchase the plan pays for partly by borrowing against the properties it already holds (the trust's line). method 'line' (the default, what the plan has
               always done: a draw on the line at the Settings line rate) or 'cashout' (a cash-out refinance of one property it holds, h.cashOut with for = the purchase's id, in the
               purchase month: the cash goes to the plan's cash and the purchase uses it before it draws on the line). options.line / options.cashout, measured on the plan
               without any of these funding refinances (so the row stays put when one is chosen).
       ideas   assets that could cash out and have no refinance planned (rankRefi, best return on the cash left in first).
       line    the plan's borrowing against its properties for down payments (the credit line): rate, balance now, highest balance and when.
       moves   every money movement of every refinance as a planned transfer record { id, month, from, to, amount, kind, assetId, status: 'planned', account } in the
               shape the money accounts (finance) feature uses for a transfer; account null = the plan's cash. See prototype/agents/playbook/refi-finance-link.md.
       sum     counts and totals. */
  const REFI_LTV = 75, /* the default new loan for a cash-out refinance, % of the value (same as the Timeline what-if) */
    REFI_COST = 2, /* its closing costs, % of the new loan (same as the Timeline what-if) */
    REFI_SEASON = 6; /* months a property is held before a lender does a cash-out refinance on it (conventional: 6 months on title; the Timeline default) */
  const REFI_METHODS = {
    rateterm: { id: 'rateterm', name: 'Rate and term', short: 'Keep the same balance, get a new rate and term. No cash comes out.' },
    cashout: { id: 'cashout', name: 'Cash-out', short: 'Borrow more than you owe. The new loan pays off the old one and the rest comes to you as cash.' },
    line: { id: 'line', name: 'Line of credit', short: 'Draw what you need from a line secured by your properties. You pay interest on what you drew and pay it down when cash comes in.' },
  };
  /* INT3 (E-INT3-5): the default new loan of a cash-out: REFI_LTV, but never above a business's lender cap (Settings: Max loan vs value (business), default 50%) */
  const refiLtvOf = (S, h) => Math.min(REFI_LTV, coCapOf(S, h));
  /* INT5 (E-INT5-1): the stored cash-out records the plan skips because they ask for more than the business limit (the same test as the plan, 50-plan.js B1), so every page
     that shows the plan can name them: [{ id, name, ltv (asked), cap (the limit used) }]. Read only; the plan numbers do not change. */
  const coOverCap = (S) =>
    (S.houses || [])
      .filter((h) => h.cashOut && +h.cashOut.ltv > coCapOf(S, h) + 1e-9)
      .map((h) => ({ id: h.id, name: h.addr || 'Untitled asset', ltv: +h.cashOut.ltv, cap: coCapOf(S, h) }));
  /* months of payment savings that pay back the closing costs; null = never (the payment does not go down) */
  const refiBreakEven = (costs, saving) => (isFinite(saving) && saving > 0.005 && isFinite(costs) ? Math.max(0, Math.ceil(costs / saving - 1e-9)) : null);
  /* why a loan comes due: a line of credit's draw period ends, an interest-only period ends, or a balloon is due */
  const refiWhy = (h) => (h.loanId === 'heloc' ? 'draw' : h.io ? 'io' : 'balloon');
  const REFI_WHY = { draw: 'The draw period of the line ends', io: 'The interest-only period ends', balloon: 'The balloon payment comes due' };
  function refiOverview(S, o) {
    o = o || {};
    const planOf = typeof o.planOf === 'function' ? o.planOf : plan,
      pl = o._pl || planOf(S),
      at = (p, id, t) => (t >= 0 && t <= p.T ? p.assetsAt(t).find((x) => x.id === id) : null) || null,
      events = [],
      later = [],
      moves = [];
    /* the plan without one asset's cash-out record (so both methods are measured from the same starting point); memoised per asset */
    const without = {};
    const noCo = (id) => {
      if (!without[id]) {
        const C = cloneS(S);
        delete C.houses.find((x) => x.id === id).cashOut;
        without[id] = { S: C, pl: planOf(C) };
      }
      return without[id];
    };
    const startOf = (h) => (h.status === 'owned' ? 0 : pl.purchase[h.id]);
    S.houses.forEach((h) => {
      const p0 = startOf(h);
      if (!isFinite(p0)) return; /* not bought in the plan: nothing to refinance */
      const name = h.addr || 'Untitled asset',
        co = h.cashOut && isFinite(+h.cashOut.after) ? h.cashOut : null,
        coAge = co ? Math.round(+co.after) : null,
        B0 = balToday(h),
        m0 = matOf(h),
        dueAge = m0 > 0 && B0 > 0.005 ? Math.max(0, m0 - age0(h)) : null,
        coDue = co && dueAge !== null && coAge === dueAge;
      /* 1. the loan comes due (and was not already replaced by an earlier cash-out) */
      if (dueAge !== null && !(co && coAge < dueAge)) {
        const t = p0 + dueAge,
          ends = [pl.sellAt && pl.sellAt[h.id], pl.mergeAt && pl.mergeAt[h.id]].filter((x) => isFinite(x)),
          exit = ends.length ? Math.min(...ends) : null; /* sold or merged before the loan comes due: no refinance */
        if (t > pl.T || (exit !== null && exit <= t)) later.push({ id: h.id, name, month: t, why: refiWhy(h), sold: exit !== null && exit <= t });
        else {
          const B = co ? noCo(h.id) : { S, pl },
            a = at(B.pl, h.id, t),
            prev = at(B.pl, h.id, t - 1),
            balance = B.pl.balAt(h.id, t);
          if (a && balance > 0.005) {
            const rate = refiRateOf(S, h),
              term = refiTermOf(S, h),
              payBefore = prev ? prev.income - prev.cf : NaN,
              payRT = a.income - a.cf,
              /* INT3 (E-INT3-5): rate and term now shows its closing costs (REFI_COST % of the new loan, the same estimate as a cash-out) and the months to earn them back.
                 The plan still rolls the balance over with no costs (REFI1 default), so these costs are an estimate shown on the page (inPlan false), not charged in the plan. */
              rtCosts = (REFI_COST / 100) * balance,
              rt = { method: 'rateterm', ok: true, newLoan: balance, costs: rtCosts, costPct: REFI_COST, inPlan: false, cash: 0, rate, term, newPay: amort(balance, rate / 1200, term), payAfter: payRT, cfAfter: a.cf, saving: payBefore - payRT, breakEven: refiBreakEven(rtCosts, payBefore - payRT) },
              ltv = coDue ? +co.ltv : refiLtvOf(S, h),
              cr = cashOutRefi(B.S, h.id, { month: t, ltv, rate: coDue ? +co.rate : rate, term: coDue ? +co.term : term, costPct: coDue ? +co.costPct : REFI_COST, _pl: B.pl, light: true }),
              cx = { method: 'cashout', ok: !!cr.ok, ltv, newLoan: cr.newLoan, costs: cr.costs, cash: cr.ok ? cr.proceeds : 0, rate: cr.rate, term: cr.term, newPay: cr.newPay, payAfter: cr.ok ? payRT - cr.oldPay + cr.newPay : NaN, cfAfter: cr.ok ? cr.cfAfter : NaN, reason: cr.reason || '' };
            cx.saving = cx.ok ? payBefore - cx.payAfter : NaN;
            cx.breakEven = cx.ok ? refiBreakEven(cx.costs, cx.saving) : null;
            if (cx.ok && (h.mipAnn || 0) > 0) Object.assign(cx, { ok: false, reason: 'This loan carries mortgage insurance (FHA). The plan does not model a cash-out refinance of it.' });
            if (cx.ok && dueAge < 1) Object.assign(cx, { ok: false, reason: 'The loan comes due this month, too soon to plan a cash-out refinance here.' });
            const method = coDue ? 'cashout' : 'rateterm',
              ev = {
                kind: 'due',
                id: h.id,
                name,
                type: h.type || 'house',
                month: t,
                age: dueAge,
                why: refiWhy(h),
                whyText: REFI_WHY[refiWhy(h)],
                loanName: (loanById(h.loanId) || {}).name || (h.io ? 'Interest-only loan' : 'Loan with a balloon'),
                rateBefore: +h.rate || 0,
                balance,
                value: a.value,
                ltvNow: a.value > 0 ? (balance / a.value) * 100 : NaN,
                payBefore,
                cfBefore: prev ? prev.cf : NaN,
                method,
                options: { rateterm: rt, cashout: cx },
                laterCashOut: co && coAge > dueAge ? p0 + coAge : null /* a cash-out planned after this month stays planned */,
              };
            ev.chosen = ev.options[method];
            events.push(ev);
          }
        }
      }
      /* 2. an optional cash-out refinance in a month the loan is not due */
      if (co && !coDue) {
        const t = p0 + coAge,
          B = noCo(h.id),
          cr = cashOutRefi(B.S, h.id, { month: t, ltv: +co.ltv, rate: +co.rate, term: +co.term, costPct: +co.costPct, _pl: B.pl, light: true });
        events.push({
          kind: 'cashout',
          id: h.id,
          name,
          type: h.type || 'house',
          month: t,
          age: coAge,
          ltv: +co.ltv,
          rate: +co.rate,
          term: +co.term,
          costPct: +co.costPct,
          ok: !!cr.ok,
          value: cr.value,
          balance: cr.payoff,
          newLoan: cr.newLoan,
          costs: cr.costs,
          cash: cr.ok ? cr.proceeds : 0,
          payBefore: cr.oldPay,
          newPay: cr.newPay,
          cfBefore: cr.cfBefore,
          cfAfter: cr.cfAfter,
          reason: cr.reason || '',
          overCap: !!cr.overCap /* INT5: refused for the business limit (the page links to Settings) */,
          method: 'cashout',
          replacesDue: dueAge !== null && coAge < dueAge ? p0 + dueAge : null /* the loan would have come due later; the cash-out replaces it first */,
          for: typeof co.for === 'string' && co.for ? co.for : null /* a cash-out that pays for a purchase (chosen in pulls) */,
          forName: typeof co.for === 'string' && co.for ? ((S.houses.find((x) => x.id === co.for) || {}).addr || 'a planned asset') : null,
        });
      }
    });
    events.sort((x, y) => x.month - y.month || (x.name < y.name ? -1 : 1));
    later.sort((x, y) => x.month - y.month);
    /* money movements as planned transfer records (one place for the money accounts feature to read them) */
    events.forEach((e, i) => {
      const c = e.kind === 'due' ? e.chosen : e,
        base = 'refi-' + e.id + '-' + e.month,
        lender = 'Lender of ' + e.name;
      if (!(c.newLoan > 0)) return;
      moves.push({ id: base + '-payoff', month: e.month, kind: 'refi-payoff', assetId: e.id, from: { kind: 'lender', name: 'New lender' }, to: { kind: 'lender', name: lender }, amount: e.balance, status: 'planned', account: null });
      if (c.costs > 0.5 && c.inPlan !== false) moves.push({ id: base + '-costs', month: e.month, kind: 'refi-costs', assetId: e.id, from: { kind: 'lender', name: 'New lender' }, to: { kind: 'costs', name: 'Closing costs' }, amount: c.costs, status: 'planned', account: null });
      if (c.cash > 0.5) moves.push({ id: base + '-cash', month: e.month, kind: 'refi-cash', assetId: e.id, from: { kind: 'lender', name: 'New lender' }, to: { kind: 'account', name: "Your plan's cash" }, amount: c.cash, status: 'planned', account: null });
    });
    const pulls = refiPulls(S, pl, planOf);
    pulls.forEach((u) => {
      if (u.method === 'line' && u.options.line.amount > 0.5)
        moves.push({ id: 'line-' + u.id + '-' + u.month, month: u.month, kind: 'line-draw', assetId: u.id, from: { kind: 'lender', name: 'Your credit line' }, to: { kind: 'purchase', name: 'Down payment for ' + u.name }, amount: u.options.line.amount, status: 'planned', account: null });
    });
    moves.sort((x, y) => x.month - y.month);
    /* ideas: assets that could cash out, best return on the cash left in first; none with a refinance already planned, none with mortgage insurance */
    const ideas = o.ideas === false
      ? []
      : rankRefi(S, { _pl: pl }) /* INT3: each asset at REFI_LTV or its lender cap, whichever is lower */
          .filter((x) => x.ok && !(S.houses.find((h) => h.id === x.id) || {}).cashOut && !((S.houses.find((h) => h.id === x.id) || {}).mipAnn > 0))
          .slice(0, o.ideaN || 5);
    /* the credit line: the plan borrows against its properties for down payments (the part of each asset's debt that is not its own loan or liens) */
    const T = Math.min(pl.T, pl.planM),
      lineAt = (t) =>
        pl.assetsAt(t).reduce((s, a) => {
          if (/^__/.test(a.id)) return s;
          const h = S.houses.find((x) => x.id === a.id);
          return s + Math.max(0, (a.debt || 0) - pl.balAt(a.id, t) - ((h && h.liens) || 0));
        }, 0);
    let peak = 0,
      peakM = 0;
    const step = Math.max(1, Math.ceil(T / 240));
    for (let t = 0; t <= T; t += step) {
      const v = lineAt(t);
      if (v > peak + 0.5) {
        peak = v;
        peakM = t;
      }
    }
    const line = { rate: isFinite(+S.g.hrate) ? +S.g.hrate : GDEF.hrate, now: lineAt(0), peak, peakMonth: peakM, end: lineAt(T), cap: +S.g.cap, step };
    const due = events.filter((e) => e.kind === 'due'),
      sum = {
        count: events.length,
        due: due.length,
        cashOuts: events.filter((e) => e.method === 'cashout').length,
        pulls: pulls.length,
        pulled: pulls.reduce((a, u) => a + u.amount, 0),
        pullsCashOut: pulls.filter((u) => u.method === 'cashout').length,
        later: later.length,
        refinanced: events.reduce((s, e) => s + (e.balance || 0), 0),
        cash: events.reduce((s, e) => s + ((e.kind === 'due' ? e.chosen.cash : e.cash) || 0), 0),
        costs: events.reduce((s, e) => s + ((e.kind === 'due' ? (e.chosen.inPlan === false ? 0 : e.chosen.costs) : e.costs) || 0), 0) /* costs the plan pays (a rate and term estimate is not in it) */,
        next: events.find((e) => e.month >= 0) || null,
      };
    return { events, later, pulls, ideas, line, moves, sum, methods: REFI_METHODS, ltv: REFI_LTV, costPct: REFI_COST, seasoning: REFI_SEASON, T: pl.T, planM: pl.planM };
  }
  /* SEP1: the Refinances page over both portfolios, each measured on its own plan. The purchases that borrow, the credit line and its moves are the planned portfolio's only; the loans you already have (due, planned cash-outs, ideas) are listed beside them, each with own = true. What you own is never a source for a planned buy. With nothing owned this is refiOverview of the planned assets. */
  function refiAll(S, o) {
    o = o || {};
    const P = refiOverview(plannedOnly(S), o),
      Sr = realOnly(S);
    if (!Sr.houses.length) return P;
    const R = refiOverview(Sr, o),
      mine = (x) => Object.assign({}, x, { own: true }),
      byMonth = (a, b) => a.month - b.month,
      events = P.events.concat(R.events.map(mine)).sort(byMonth),
      due = events.filter((e) => e.kind === 'due'),
      sum = Object.assign({}, P.sum, { count: events.length, due: due.length, next: events.find((e) => e.month >= 0) || null });
    ['cashOuts', 'later', 'refinanced', 'cash', 'costs'].forEach((k) => (sum[k] = P.sum[k] + R.sum[k]));
    return Object.assign({}, P, {
      events,
      later: P.later.concat(R.later.map(mine)).sort(byMonth),
      ideas: P.ideas.concat(R.ideas.map(mine)).sort((x, y) => (x.coc === y.coc ? y.proceeds - x.proceeds : y.coc - x.coc)).slice(0, o.ideaN || 5),
      moves: P.moves.concat(R.moves.map(mine)).sort(byMonth),
      sum,
    });
  }
  /* REFI1: the record that sets a loan that comes due to a method. PURE: returns { ok, cashOut } (cashOut undefined = remove the record) or { ok: false, reason }; the caller writes it on the asset.
     'rateterm' removes a cash-out record that sits in the due month (the plan then rolls the balance over at the asset's refinance rate and term).
     'cashout' writes h.cashOut for the due month (ltv, rate, term, costPct; defaults 75%, the asset's refinance rate and term, 2%), checked with applyCashOut on a copy without the old record. */
  function refiSetMethod(S, id, method, o) {
    o = o || {};
    const h = S.houses.find((x) => x.id === id);
    if (!h) return { ok: false, reason: 'No such asset.' };
    const B0 = balToday(h),
      m0 = matOf(h),
      dueAge = m0 > 0 && B0 > 0.005 ? Math.max(0, m0 - age0(h)) : null;
    if (dueAge === null) return { ok: false, reason: 'This loan does not come due, so there is no refinance to choose a method for.' };
    const coDue = h.cashOut && Math.round(+h.cashOut.after) === dueAge;
    if (method === 'rateterm') return { ok: true, cashOut: coDue ? undefined : h.cashOut, changed: !!coDue };
    if (method !== 'cashout') return { ok: false, reason: 'Unknown refinance method.' };
    const C = cloneS(S);
    delete C.houses.find((x) => x.id === id).cashOut;
    const hc = C.houses.find((x) => x.id === id),
      pl = plan(C),
      p0 = h.status === 'owned' ? 0 : pl.purchase[id];
    if (!isFinite(p0)) return { ok: false, reason: 'This asset is not bought in the plan.' };
    const a = applyCashOut(C, id, {
      month: p0 + dueAge,
      ltv: o.ltv != null && isFinite(+o.ltv) ? +o.ltv : refiLtvOf(C, hc),
      rate: o.rate != null && isFinite(+o.rate) ? +o.rate : refiRateOf(C, hc),
      term: o.term != null && isFinite(+o.term) ? +o.term : refiTermOf(C, hc),
      costPct: o.costPct != null && isFinite(+o.costPct) ? +o.costPct : REFI_COST,
    });
    if (!a.ok) return { ok: false, reason: a.reason };
    return { ok: true, cashOut: a.cashOut, changed: true, replaced: h.cashOut && !coDue ? h.cashOut : null, what: a };
  }
  /* REFI1: the purchases the plan pays for partly by borrowing against what it holds, and the cash-out refinance that could pay for each instead.
     Measured on the plan WITHOUT funding refinances (cash-outs with a `for`), so a row keeps its numbers when its method is switched. The best source is the held property
     (held REFI_SEASON months or more, no refinance planned on it, no mortgage insurance) whose cash-out at REFI_LTV covers the draw with the smallest drop in its cash flow;
     when none covers it, the one that brings in the most cash (the line pays the rest). */
  function refiPulls(S, pl, planOf) {
    planOf = planOf || plan;
    const fundRec = (buyId) => S.houses.find((x) => x.cashOut && x.cashOut.for === buyId) || null,
      anyFor = S.houses.some((x) => x.cashOut && typeof x.cashOut.for === 'string' && x.cashOut.for);
    let Sb = S,
      pb = pl;
    if (anyFor) {
      Sb = cloneS(S);
      Sb.houses.forEach((x) => {
        if (x.cashOut && typeof x.cashOut.for === 'string' && x.cashOut.for) delete x.cashOut;
      });
      pb = planOf(Sb);
    }
    const startB = (h) => (h.status === 'owned' ? 0 : pb.purchase[h.id]),
      rate = isFinite(+S.g.hrate) ? +S.g.hrate : GDEF.hrate,
      out = [];
    Sb.houses.forEach((h) => {
      if (h.status === 'owned') return;
      const t = pb.purchase[h.id],
        tr = pb.trust && pb.trust[h.id];
      if (!isFinite(t) || !tr || !(tr.draw > 0.5)) return;
      const D = tr.draw,
        cands = [];
      Sb.houses.forEach((x) => {
        const s0 = startB(x);
        if (x.id === h.id || !isFinite(s0) || t - s0 < REFI_SEASON || x.cashOut || (x.mipAnn || 0) > 0) return;
        if (!pb.assetsAt(t).some((a) => a.id === x.id)) return; /* sold or merged by then */
        const r = cashOutRefi(Sb, x.id, { month: t, ltv: refiLtvOf(Sb, x), costPct: REFI_COST, _pl: pb, light: true });
        if (r.ok) cands.push({ id: x.id, name: x.addr || 'Untitled asset', r });
      });
      const cover = cands.filter((c) => c.r.proceeds >= D - 0.5).sort((a, b) => b.r.cfDelta - a.r.cfDelta),
        best = cover[0] || cands.sort((a, b) => b.r.proceeds - a.r.proceeds)[0] || null,
        rec = fundRec(h.id),
        src = rec ? Sb.houses.find((x) => x.id === rec.id) : null;
      /* the chosen source (when one is set) measured with its own record; else the best source */
      let pick = best;
      if (rec) {
        const r = cashOutRefi(Sb, rec.id, { month: startB(src) + Math.round(rec.cashOut.after), ltv: rec.cashOut.ltv, rate: rec.cashOut.rate, term: rec.cashOut.term, costPct: rec.cashOut.costPct, _pl: pb, light: true });
        pick = { id: rec.id, name: rec.addr || 'Untitled asset', r };
      }
      const co = pick
        ? {
            method: 'cashout',
            ok: !!pick.r.ok,
            srcId: pick.id,
            srcName: pick.name,
            month: pick.r.month,
            ltv: pick.r.ltv,
            rate: pick.r.rate,
            term: pick.r.term,
            value: pick.r.value,
            payoff: pick.r.payoff,
            newLoan: pick.r.newLoan,
            costs: pick.r.costs,
            cash: pick.r.ok ? pick.r.proceeds : 0,
            covers: pick.r.ok ? Math.min(D, pick.r.proceeds) : 0,
            full: pick.r.ok && pick.r.proceeds >= D - 0.5,
            payBefore: pick.r.oldPay,
            newPay: pick.r.newPay,
            cfBefore: pick.r.cfBefore,
            cfAfter: pick.r.cfAfter,
            cands: cands.length,
            reason: pick.r.reason || '',
          }
        : { method: 'cashout', ok: false, cands: 0, reason: 'No property the plan holds by then can cash out: each needs to be held ' + REFI_SEASON + ' months, have no other refinance planned and no mortgage insurance, and be worth enough more than it owes.' };
      out.push({
        kind: 'pull',
        id: h.id,
        name: h.addr || 'Untitled asset',
        month: t,
        need: tr.need,
        amount: D,
        cashUsed: Math.max(0, (tr.need || 0) - D),
        method: rec ? 'cashout' : 'line',
        options: { line: { method: 'line', ok: true, amount: D, rate, interest: (D * rate) / 1200 }, cashout: co },
      });
    });
    out.sort((a, b) => a.month - b.month);
    return out;
  }
  /* REFI1: choose how a purchase's borrowed money is raised. PURE: returns { ok, set: [{ id, cashOut }] } (cashOut undefined = remove that asset's record); the caller writes each.
     'line' removes the funding cash-out for this purchase. 'cashout' writes a cash-out on o.src (default: the best source refiPulls picks) in the purchase month, for = the purchase's id. */
  function refiSetPull(S, buyId, method, o) {
    o = o || {};
    const old = S.houses.find((x) => x.cashOut && x.cashOut.for === buyId) || null;
    if (method === 'line') return { ok: true, set: old ? [{ id: old.id, cashOut: undefined }] : [] };
    if (method !== 'cashout') return { ok: false, reason: 'Unknown method.' };
    const u = refiPulls(S, plan(S)).find((x) => x.id === buyId);
    if (!u) return { ok: false, reason: 'This purchase does not borrow against your properties in the plan.' };
    const C = cloneS(S);
    C.houses.forEach((x) => {
      if (x.cashOut && typeof x.cashOut.for === 'string' && x.cashOut.for) delete x.cashOut;
    });
    const srcId = o.src || (u.options.cashout.ok ? u.options.cashout.srcId : null),
      src = srcId && C.houses.find((x) => x.id === srcId);
    if (!src) return { ok: false, reason: u.options.cashout.reason || 'No property can cash out for this purchase.' };
    if (src.cashOut) return { ok: false, reason: (src.addr || 'That property') + ' already has a refinance planned. Undo it first.' };
    const a = applyCashOut(C, srcId, { month: u.month, ltv: o.ltv != null && isFinite(+o.ltv) ? +o.ltv : refiLtvOf(C, src), costPct: REFI_COST, rate: o.rate, term: o.term });
    if (!a.ok) return { ok: false, reason: a.reason };
    const rec = Object.assign({}, a.cashOut, { for: buyId }),
      set = [];
    if (old && old.id !== srcId) set.push({ id: old.id, cashOut: undefined });
    set.push({ id: srcId, cashOut: rec });
    return { ok: true, set, what: a };
  }
