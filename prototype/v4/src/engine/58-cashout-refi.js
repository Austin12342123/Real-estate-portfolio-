  /* B1: cash-out refinance what-if (the Timeline page). PURE: it reads the plan the engine built and never changes the portfolio or the plan.
     cashOutRefi(S, id, o): month (months from today; default = purchase month + 6 'seasoning', or 6 for an owned asset), ltv % of the value at that month (75), rate % (Assumptions refinance rate), term months (Assumptions refinance term), costPct % of the new loan (2), reinvest (true = the cash goes into the next planned purchase's down payment).
     proceeds = new loan - payoff - costs. The monthly payment after is the level payment on the new loan. The cash flow change is the asset's own cash flow (income - loan payment - interest-only HELOC interest - mortgage insurance), before and after.
     next = the next planned purchase after the refinance month: its month in the plan (monthBefore) and an ESTIMATE of its month with the cash (monthAfter): the plan's own pool cash flow keeps accruing, the refinance adds its proceeds (if reinvested) and changes the monthly flow by cfDelta,
     and the month moves earlier once the down payment (cash needed, the plan's own number for that asset) is covered. It is an estimate until the person applies it: the real plan is only re-run on a copy (Timeline what-ifs). Months are never earlier than the refinance month. */
  function cashOutRefi(S, id, o) {
    o = o || {};
    const h = S.houses.find((x) => x.id === id),
      pl = o._pl || plan(S);
    if (!h) return { ok: false, reason: 'No such asset.' };
    const owned = h.status === 'owned',
      p0 = owned ? 0 : pl.purchase[id];
    if (!isFinite(p0)) return { ok: false, reason: 'This asset is not bought in the plan, so there is nothing to refinance yet.' };
    const month = Math.max(0, Math.round(o.month != null && isFinite(+o.month) ? +o.month : p0 + 6)),
      num = (v, d) => (v != null && v !== '' && isFinite(+v) ? +v : d),
      ltv = num(o.ltv, 75),
      rate = num(o.rate, refiRateOf(S, h)),
      term = Math.max(1, Math.round(num(o.term, refiTermOf(S, h)))),
      costPct = num(o.costPct, 2),
      reinvest = o.reinvest !== false;
    if (month < p0 || month > pl.T) return { ok: false, reason: 'The refinance month is outside the time this asset is owned in the plan.', month };
    const a = pl.assetsAt(month).find((x) => x.id === id);
    if (!a) return { ok: false, reason: 'This asset is not owned in that month (sold or merged).', month };
    const value = a.value,
      payoff = pl.balAt(id, month),
      newLoan = (ltv / 100) * value,
      costs = (costPct / 100) * newLoan,
      proceeds = newLoan - payoff - costs,
      i = rate / 1200,
      newPay = amort(newLoan, i, term),
      cfBefore = a.cf,
      oldPay = a.income - a.cf, /* the loan payment and interest-only line interest the plan charges this asset this month */
      cfAfter = cfBefore + oldPay - newPay,
      r = { ok: proceeds > 0, id, month, ltv, rate, term, costPct, reinvest, value, payoff, newLoan, costs, proceeds, oldPay, newPay, cfBefore, cfAfter, cfDelta: cfAfter - cfBefore, next: null };
    if (!(proceeds > 0)) {
      r.reason = 'At ' + ltv + '% of the value the new loan (' + Math.round(newLoan) + ') does not repay the old loan (' + Math.round(payoff) + ') and the costs, so no cash comes out.';
    }
    /* The plan funds each purchase from the pool: borrowing room (cap% x (1 - appraisal cut) x value - debt, per asset, never below 0) plus cash. A cash-out refinance turns room into cash (the debt goes up by the same amount) and costs money,
       so it only adds money for the next purchase when the new loan is above what the line already allowed: unlocked = cash kept for the next purchase + (room after - room before). Room after is floored at 0 like the plan's. */
    const capLine = (capOf(S, h) / 100) * (1 - S.g.haircut / 100) * value - (h.liens || 0),
      roomBefore = Math.max(0, capLine - payoff),
      roomAfter = Math.max(0, capLine - newLoan);
    r.roomBefore = roomBefore;
    r.roomAfter = roomAfter;
    r.unlocked = (r.ok && reinvest ? proceeds : 0) + roomAfter - roomBefore;
    /* the next planned purchase after the refinance month, in the plan's buy order */
    let nx = null;
    S.houses.forEach((x) => {
      const p = x.status === 'owned' ? -1 : pl.purchase[x.id];
      if (x.id !== id && isFinite(p) && p > month && (!nx || p < pl.purchase[nx.id])) nx = x;
    });
    if (nx) {
      const before = pl.purchase[nx.id],
        tr = pl.trust && pl.trust[nx.id],
        D = tr && isFinite(tr.need) ? tr.need : need(S, nx),
        c0 = Math.max(0, pl.at(month).cf),
        c1 = Math.max(0, c0 + r.cfDelta),
        floor = Math.max(month, Math.round(+nx.buyIn || 0)),
        delta = r.ok ? r.unlocked : 0;
      let after = null;
      /* money available just before month t in the plan: the pool's room left + cash at the end of t (at the plan's own purchase month, the trust's `have`); the refinance adds `delta` and the cash flow change adds up month by month */
      for (let t = floor; t <= before && after === null; t++) {
        const q = t < before ? pl.poolAt(t) : null,
          avail = q ? q.head + q.cash : tr && isFinite(tr.have) ? tr.have : D;
        if (avail + delta + (c1 - c0) * (t - month) >= D) after = t;
      }
      const later = after === null; /* the money no longer covers the plan's date: the date is never moved earlier, and 'later' says the purchase would slip (how far is not estimated) */
      if (later) after = before;
      r.next = { id: nx.id, name: nx.addr || 'Next asset', monthBefore: before, monthAfter: after, monthsEarlier: before - after, later, cashNeeded: D };
    }
    return r;
  }
  /* BRRRR ranking: for every asset the plan buys, a cash-out refinance at its own refinance month (purchase + seasoning, default 6) and the return on the cash that stays in the deal.
     invested = cash put in (down payment + closing costs + rehab not in the loan); cashLeft = max(0, invested - proceeds); coc = annual cash flow after the refinance / cashLeft (Infinity when no cash is left in: all of it came back).
     Sorted best first: all-cash-back deals first (more cash out first), then by return; assets that cannot cash out come last. */
  function rankRefi(S, o) {
    o = o || {};
    const pl = o._pl || plan(S),
      season = o.seasoning != null && isFinite(+o.seasoning) ? Math.max(0, Math.round(+o.seasoning)) : 6,
      rows = [];
    S.houses.forEach((h) => {
      const owned = h.status === 'owned',
        p0 = owned ? 0 : pl.purchase[h.id];
      if (!isFinite(p0)) return;
      const month = owned ? Math.max(0, o.month != null && isFinite(+o.month) ? +o.month : 0) : p0 + season,
        r = cashOutRefi(S, h.id, Object.assign({}, o, { month, _pl: pl })),
        v = view(S, h),
        invested = v.invested + (h.finCapex ? 0 : +h.capex || 0),
        row = { id: h.id, name: h.addr || 'Untitled asset', month, ok: !!r.ok, invested, proceeds: r.proceeds, cashLeft: null, coc: -Infinity, cfAfter: r.cfAfter, reason: r.reason || '' };
      if (r.ok) {
        row.cashLeft = Math.max(0, invested - r.proceeds);
        row.coc = row.cashLeft > 0.005 ? ((r.cfAfter * 12) / row.cashLeft) * 100 : Infinity;
        row.next = r.next;
      }
      rows.push(row);
    });
    rows.sort((x, y) => (x.ok !== y.ok ? (x.ok ? -1 : 1) : x.coc === y.coc ? y.proceeds - x.proceeds : y.coc - x.coc));
    rows.forEach((x, i) => (x.rank = i + 1));
    return rows;
  }
