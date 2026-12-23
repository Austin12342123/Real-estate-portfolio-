  /* ---------- TODAY'S TERMS for the main page: the assets' own numbers at month 0 (2026*: today's dollars, no inflation, nothing grown). One function feeds the Planned and Real pages; ids = the assets to add up. ---------- */
  function todayTotals(S, pl, ids) {
    if (pl && pl.raw) pl = pl.raw;
    pl = pl || plan(S);
    const o = { n: 0, cf: 0, payment: 0, noi: 0, ds: 0, price: 0, rent: 0, dscr: null };
    let dn = 0,
      dm = 0;
    (ids || S.houses.map((h) => h.id)).forEach((id) => {
      const v = pl.V[id],
        h = H(S, id);
      if (!v || !h) return;
      o.n++;
      o.cf += v.cf;
      o.payment += v.payment;
      o.noi += v.noi;
      o.ds += v.P + v.mip;
      const dd = dscrOf(S, h); /* A3: the same DSCR basis as the asset page: totals of the numerators and denominators, so the portfolio figure matches its assets */
      const lend = dd.basis === 'lender';
      dn += lend ? rentIn(h) + reimbOf(h) : v.noi;
      dm += lend ? v.P + v.mip + (+h.tax || 0) + (+h.ins || 0) + (+h.hoa || 0) : v.P + v.mip;
      o.price += +h.price || 0;
      o.rent += +h.rent || 0;
    });
    /* net worth NOW (this month, today's dollars): for the BOUGHT assets among ids, value - loan - liens - credit line drawn (engine month 0, the same terms as series.nw), plus the savings you hold today, plus the cash the trust holds today (o.trust). Planned assets are not owned yet, so they add nothing. */
    const ask = {};
    (ids || S.houses.map((h) => h.id)).forEach((id) => {
      const h = H(S, id);
      if (h && h.status === 'owned') ask[id] = 1;
    });
    o.eq = 0;
    if (pl.assetsAt)
      pl.assetsAt(0).forEach((x) => {
        if (ask[x.id]) o.eq += x.equity;
      });
    o.cash = S.p ? Math.max(0, +S.p.cash || 0) : 0;
    o.trust = Math.max(0, (pl.series && pl.series.cash && pl.series.cash[0]) || 0);
    o.nw = netWorth(o.eq, o.cash, o.trust); /* NET WORTH TODAY = bought assets (value - loan - liens - credit line) + your savings + the cash the trust holds today (the engine's month-0 trust cash, separate from your savings, so nothing is counted twice) */
    o.dscr = o.ds > 0.5 ? dn / dm : null; /* DSCR on the one basis the app uses everywhere (E.dscrOf): rent / full payment for homes, income / loan payment for commercial and business */
    o.dscrBasis = dscrBasisOf(S);
    return o;
  }

  /* ---------- THE CHECKS CARD: every check the app runs, in one list. The card on the main page is generated from this list, so it cannot drift: the portfolio tests of E.feasible, plus the two roll-ups (assets you can buy, cash beyond savings).
     Each item: { id (the row's test id), key, label, status: 'ok' | 'caution' | 'fail', value, limit, how, info (glossary key) }. fin = the finance result the page already has (or null without a personal profile). ---------- */
  const CHK_ORDER = ['p-cash', 'p-runway', 'p-dti', 'p-cltv'];
  const CHK_ID = { 'p-cash': 'check-cushion', 'p-runway': 'check-runway', 'p-dti': 'check-dti', 'p-cltv': 'check-cltv' };
  const CHK_INFO = { 'p-cash': 'cushion', 'p-runway': 'runway', 'p-dti': 'dti', 'p-cltv': 'cltv' };
  const CHK_LABEL = {
    'p-cash': 'Cash on hand',
    'p-runway': 'If job income stops',
    'p-dti': 'Debt-to-income peak',
    'p-cltv': 'Debt vs value',
  }; /* short labels: a row label never wraps at 320px */
  function checkList(S, pl, fin) {
    const real = !!(pl && pl.raw),
      plIn =
        pl; /* plIn = the plan as the page shows it (today's dollars or future): money totals come from it */
    if (pl && pl.raw) pl = pl.raw;
    pl = pl || plan(S);
    if (fin === undefined) fin = S.p ? finance(S, pl) : null;
    const fe = feasible(S, pl, fin),
      out = [],
      planned = fe.planned.map((id) => fe.assets[id]),
      nPl = planned.length,
      noStart = nPl > 0 && pl.unfunded.length === nPl,
      anyOwned = !!pl.realLoad || S.houses.some((h) => h.status === 'owned'),
      ownTxt = pl.realLoad ? ' The loans and rent of what you own (Real) count here too.' : '' /* SEP1 */,
      kp = fin ? fin.kpis : null,
      g = S.g;
    CHK_ORDER.forEach((k) => {
      const c = fe.criteria.find((x) => x.id === k);
      if (!c) return;
      if (!nPl && k === 'p-cltv') return; /* plan-only test: nothing is planned */
      if (k === 'p-dti' && noStart && !anyOwned)
        return; /* nothing can be funded: there is no debt peak to measure */
      let value = c.measured,
        how = c.how,
        limit = c.limit;
      if (k === 'p-cltv') {
        const q = plIn.at(c.cltvMonth),
          when = root.RepDate && root.RepDate.dtm ? root.RepDate.dtm(c.cltvMonth) : inM(c.cltvMonth); /* the dollars in the money view the page shows (today's or future) */
        how = c.badInput ? 'An asset with a financed rehab has a new appraised value below its price: check that number. ' : '';
        const qx = q.debtX || 0,
          qD = q.debt + (q.xDebt || 0),
          qV = q.valueC + (q.xValueC || 0);
        how +=
          qx > 0.5
            ? fm(qD) + ' debt, less ' + fm(qx) + ' of a first loan that FHA, VA or a similar program lends above the cap, so ' + fm(Math.max(0, qD - qx)) + ' / ' + fm(qV) + ' value = ' + c.measured + ' when the last asset is bought (' + when + '), cap ' + g.cap + '%. The cap still counts other liens, credit-line draws and refinances in full.' + ((q.debtXn || 0) > 0 ? ' These programs are for one home you live in at a time, so only one first loan gets this; the other ' + q.debtXn + ' count in full.' : '')
            : fm(qD) + ' debt / ' + fm(qV) + ' value = ' + c.measured + ' when the last asset is bought (' + when + '), cap ' + g.cap + '%.';
        how += ownTxt;
      }
      if (k === 'p-cash' && kp) {
        const cash0 = +S.p.cash || 0,
          low = Math.min(kp.minLiquid, cash0),
          lowM = kp.minLiquid > cash0 ? 0 : kp.minLiquidMonth,
          rsvLow = fin.series.reserve[Math.min(fin.T, kp.minLiquidMonth)] || kp.reserveTarget0,
          short = Math.max(0, -kp.minLiquid); /* the lowest cash is never above the cash you have today */
        value = kp.minLiquid < 0 ? 'short ' + fm(short) : 'lowest ' + fm(low);
        const mine = (S.p.emergencyMonths || 0) > 0; /* HC1: no required cushion; this part only shows when the user typed their own cash reserve */
        how =
          kp.minLiquid < 0
            ? 'Your cash runs out ' +
              inM(kp.firstShortMonth) +
              (kp.minLiquidMonth >= fin.T
                ? ' and keeps falling every month after: about ' + fm(short) + ' short at the end of the plan, ' + mAt(kp.minLiquidMonth) + '.'
                : ' and would be about ' + fm(short) + ' short at the lowest point, ' + mAt(kp.minLiquidMonth) + '.')
            : 'Lowest cash is ' +
              fm(low) +
              (lowM <= 0
                ? ' today' + (root.RepDate && root.RepDate.dt ? ' (' + root.RepDate.dt(0) + ')' : '')
                : ', ' + mAt(lowM)) +
              (mine
                ? '; the ' + (S.p.emergencyMonths || 0) + '-month reserve you chose at that point is ' + fm(rsvLow) + (real ? " (both in today's dollars)" : ' (it grows with inflation)')
                : '; it never runs out' + (real ? " (in today's dollars)" : ' (dollars of that month)')) +
              '.';
        limit = mine ? 'above your ' + (S.p.emergencyMonths || 0) + '-month reserve' : 'never below $0';
      }
      if (k === 'p-dti')
        how =
          c.status === 'fail'
            ? 'Peaks at ' +
              pl.worst.dti.toFixed(0) +
              '% of qualifying income ' +
              inM(pl.worst.month) +
              ', over the ' +
              g.dti +
              '% limit: a lender may decline a loan then.' + ownTxt
            : 'Highest debt payments are ' +
              pl.worst.dti.toFixed(0) +
              '% of qualifying income, ' +
              inM(pl.worst.month) +
              ' (limit ' +
              g.dti +
              '%), so the monthly payments fit your income. This checks payments vs income only, not total debt vs value.' + ownTxt;
      out.push({
        id: CHK_ID[k],
        key: k,
        label: CHK_LABEL[k],
        status: c.status,
        value,
        limit,
        how,
        info: CHK_INFO[k],
      });
    });
    return out;
  }

