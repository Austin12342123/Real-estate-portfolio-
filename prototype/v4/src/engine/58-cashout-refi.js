  /* B1: cash-out refinance what-if (the Timeline page). PURE: it reads the plan the engine built and never changes the portfolio or the plan.
     cashOutRefi(S, id, o): month (months from today; default = purchase month + 6 'seasoning', or 6 for an owned asset), ltv % of the value at that month (75), rate % (Settings refinance rate), term months (Settings refinance term), costPct % of the new loan (2), reinvest (true = the cash goes into the next planned purchase's down payment).
     proceeds = new loan - payoff - costs. The monthly payment after is the level payment on the new loan. The cash flow change is the asset's own cash flow (income - loan payment - interest-only HELOC interest - mortgage insurance), before and after.
     next = the next planned purchase after the refinance month: its month in the plan (monthBefore) and its month after (monthAfter), from a REAL re-run of plan() on a copy with the refinance applied (the same record Apply writes); 'later' = it would slip. Without reinvesting, or for a loan with mortgage insurance, the next purchase is shown unchanged (estimated true).
     unlocked = the extra money for the next purchase: the plan funds purchases from borrowing room (cap% x (1 - appraisal cut) x value - debt, per asset) plus cash, and a refinance turns room into cash and costs money, so it only adds money above what the line already allowed. */
  function cashOutRefi(S, id, o) {
    o = o || {};
    const h = S.houses.find((x) => x.id === id),
      pl = o._pl || plan(S);
    if (!h) return { ok: false, reason: 'No such asset.' };
    if (h.cashOut) return { ok: false, applied: true, reason: 'A cash-out refinance is already applied to this asset. Undo it first to try another.' };
    const owned = h.status === 'owned',
      p0 = owned ? 0 : pl.purchase[id];
    if (!isFinite(p0)) return { ok: false, reason: 'This asset is not bought in the plan, so there is nothing to refinance yet.' };
    const month = Math.max(0, Math.round(o.month != null && isFinite(+o.month) ? +o.month : p0 + 6)),
      num = (v, d) => (v != null && v !== '' && isFinite(+v) ? +v : d),
      cap = coCapOf(S, h) /* INT3 (E-INT3-5): a business may not cash out above Settings > Max loan vs value (business); Infinity for real estate */,
      ltv = num(o.ltv, Math.min(75, cap)),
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
      overCap = ltv > cap + 1e-9,
      r = { ok: proceeds > 0 && !overCap, id, month, ltv, cap: isFinite(cap) ? cap : null, overCap, rate, term, costPct, reinvest, value, payoff, newLoan, costs, proceeds, oldPay, newPay, cfBefore, cfAfter, cfDelta: cfAfter - cfBefore, next: null };
    if (overCap) {
      r.reason = 'A new loan of ' + ltv + '% of the value is more than your limit of ' + cap + '% for a business (Settings: Max loan vs value (business)).';
    } else if (!(proceeds > 0)) {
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
    if (nx && !o.light) {
      const before = pl.purchase[nx.id],
        tr = pl.trust && pl.trust[nx.id],
        D = tr && isFinite(tr.need) ? tr.need : need(S, nx);
      let after = before;
      /* the REAL effect: the plan is re-run on a COPY with the refinance applied (the same record Apply writes). Only when the cash is reinvested and the refinance can be applied; otherwise the next purchase is unchanged. */
      r.estimated = false;
      if (r.ok && reinvest && !((h.mipAnn || 0) > 0) && month - p0 >= 1) {
        const C = cloneS(S);
        C.houses.find((x) => x.id === id).cashOut = { after: month - p0, ltv, rate, term, costPct };
        const q = plan(C);
        if (isFinite(q.purchase[nx.id])) after = q.purchase[nx.id];
        else r.next = { id: nx.id, name: nx.addr || 'Next asset', monthBefore: before, monthAfter: before, monthsEarlier: 0, later: true, notBought: true, cashNeeded: D };
      } else r.estimated = true;
      if (!r.next) r.next = { id: nx.id, name: nx.addr || 'Next asset', monthBefore: before, monthAfter: after, monthsEarlier: before - after, later: after > before, cashNeeded: D };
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
        r = cashOutRefi(S, h.id, Object.assign({}, o, { month, _pl: pl, light: true })),
        v = view(S, h),
        invested = v.invested + (h.finCapex ? 0 : +h.capex || 0),
        row = { id: h.id, name: h.addr || 'Untitled asset', month, ltv: r.ltv, ok: !!r.ok, invested, proceeds: r.proceeds, cashLeft: null, coc: -Infinity, cfAfter: r.cfAfter, reason: r.reason || '' };
      if (r.ok) {
        row.cashLeft = Math.max(0, invested - r.proceeds);
        row.coc = row.cashLeft > 0.005 ? ((r.cfAfter * 12) / row.cashLeft) * 100 : Infinity;
      }
      rows.push(row);
    });
    rows.sort((x, y) => (x.ok !== y.ok ? (x.ok ? -1 : 1) : x.coc === y.coc ? y.proceeds - x.proceeds : y.coc - x.coc));
    rows.forEach((x, i) => (x.rank = i + 1));
    return rows;
  }
  /* APPLY: the record that goes on the asset (h.cashOut), checked, plus what the plan really does with it. PURE: it runs plan() on a COPY with the record set and compares the two plans; the caller writes `cashOut` onto the asset (and removes it again to undo).
     before / after = the real plan's next purchase month, the asset's loan payment and cash flow in the refinance month, planned net worth at the plan's end and the number of bought assets. Not allowed (ok false, reason): no cash comes out; the loan has mortgage insurance (FHA / VA fees are not modelled after a refinance); the cash is not reinvested (the plan has no place to keep it); already applied. */
  function applyCashOut(S, id, o) {
    o = o || {};
    const h = S.houses.find((x) => x.id === id),
      r = cashOutRefi(S, id, o);
    if (!h) return { ok: false, reason: 'No such asset.' };
    if (r.applied) return r;
    if (!r.ok) return { ok: false, reason: r.reason || 'No cash comes out.', what: r };
    if (r.reinvest === false) return { ok: false, reason: 'Switch on "Cash goes to the next down payment": the plan has no other place to keep the cash.', what: r };
    if ((h.mipAnn || 0) > 0) return { ok: false, reason: 'This loan carries mortgage insurance (FHA). The plan does not model a cash-out refinance of it.', what: r };
    const pl = plan(S),
      start = h.status === 'owned' ? 0 : pl.purchase[id],
      cashOut = { after: r.month - start, ltv: r.ltv, rate: r.rate, term: r.term, costPct: r.costPct };
    if (!(cashOut.after >= 1)) return { ok: false, reason: 'Refinance at least 1 month after the purchase.', what: r };
    const C = cloneS(S);
    C.houses.find((x) => x.id === id).cashOut = cashOut;
    const q = plan(C),
      at = (p, m) => p.assetsAt(m).find((x) => x.id === id) || { cf: NaN, payment: NaN },
      nxt = r.next ? r.next.id : null,
      sum = (p) => ({ nextMonth: nxt ? p.purchase[nxt] : null, cf: at(p, r.month).cf, nw: p.series.nw[p.planM], bought: S.houses.filter((x) => isFinite(p.purchase[x.id]) || x.status === 'owned').length });
    return { ok: true, cashOut, what: r, before: sum(pl), after: sum(q) };
  }
