  /* ---------- AFF1a: WHAT PRICE CAN I REACH? E.priceRange(S, { type, multi, units, pack, loanId, saved, monthly, months }) ----------
     Pure (no DOM, no storage). Cash at the buy month C = saved + monthly x months (no interest, no planned purchases). A trial asset is built with newAsset (so the down payment, closing %, MIP, a financed 203(k) rehab and the loan
     defaults all come from the engine) at price P with rent / tax / insurance as a share of the price (the median of YOUR planned assets of that type, else of the catalog examples). high = the lender's maximum (largest P where
     cash, DTI (loans qualified on your income), DSCR (loans qualified on the property) and the loan size limit all hold); low = the comfortable price (cash also pays 3 months of the new payment, DTI under FEAS.dtiCaution x the limit,
     investor loans carry positive cash flow). Only existing limits are used (g.dti, g.rentCount, FEAS, minDscrOf, the catalog); no new literal for a rate, a down payment or a DSCR. */
  const PR_INCOME_LOANS = ['conv30', 'conv15', 'mfConvInv', 'mfConvOO'];
  const prMedian = (a) => {
    const s = a.filter((x) => isFinite(x)).sort((x, y) => x - y);
    return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
  };
  const prIncomeLoan = (h) => !!h.ownerOcc || PR_INCOME_LOANS.indexOf(h.loanId) >= 0;
  const prBand = (h) => (isMulti(h) ? mfCat(unitsOf(h), !!h.pack) : '');
  function prRatios(S, o) {
    const mine = (S.houses || []).filter(
      (q) =>
        q.status !== 'owned' &&
        (q.type || 'house') === o.type &&
        isMulti(q) === !!o.multi &&
        (!o.multi || prBand(q) === mfCat(o.units, o.pack)) &&
        q.price > 0,
    );
    const src = mine.length
      ? mine
      : examplesFor(o.type, o.multi).map((x) => Object.assign({ type: o.type }, x.f));
    const r = (k) => prMedian(src.map((q) => (+q[k] || 0) / q.price));
    return {
      rho: r('rent') || 0,
      tau: r('tax') || 0,
      iota: r('ins') || 0,
      revenue: o.type === 'business' ? r('revenue') || 0 : 0,
      margin: o.type === 'business' ? prMedian(src.map((q) => +q.margin).filter((x) => x > 0)) : null,
      hoa: mine.length ? prMedian(mine.map((q) => +q.hoa || 0)) || 0 : 0,
      own: mine.length > 0,
    };
  }
  function prTrial(S, o, R, P) {
    const f = { fresh: true, price: P, rent: R.rho * P, tax: R.tau * P, ins: R.iota * P, hoa: R.hoa };
    if (o.type === 'business') {
      f.revenue = R.revenue * P;
      if (R.margin) f.margin = R.margin;
    }
    if (o.multi) Object.assign(f, { kind: 'multi', units: o.units, pack: !!o.pack }, mfDefaults(o.units, !!o.pack));
    return newAsset(o.type, o.loanId, Object.assign(f, o.multi ? { rent: R.rho * P, tax: R.tau * P, ins: R.iota * P, hoa: R.hoa } : {}));
  }
  /* the numbers for one trial asset */
  function prMeasure(S, h, inc0, debts0) {
    const pay = payment(h) + mipMonthly(h),
      noi = noiOf(S, h),
      esc = (h.type || 'house') === 'business' ? 0 : h.tax + h.ins + h.hoa,
      X = pay + esc - (S.g.rentCount / 100) * (h.rent + reimbOf(h)),
      den = inc0 + Math.max(0, -X),
      dti = den > 0 ? ((debts0 + Math.max(0, X)) / den) * 100 : 999;
    const d = dscrOf(S, h); /* the one DSCR (E.dscrOf): lender basis for homes, income after costs for commercial and business */
    return { pay, noi, esc, dti, need: needClose(S, h) /* VA1: cash to close */, L: loan(h), cf: noi - pay, dscr: d.value == null ? Infinity : d.value, dscrMin: d.min };
  }
  /* what stops this asset: '' = nothing; else cash | dti | dscr | cap. comfy = the stricter 'comfortable' tests */
  function prFail(S, h, m, C, comfy) {
    const g = S.g;
    if (m.need + (comfy ? FEAS.runCaution * (m.pay + m.esc) : 0) > C + 1e-6) return 'cash';
    if (prIncomeLoan(h) && m.dti > (comfy ? FEAS.dtiCaution * g.dti : g.dti)) return 'dti';
    if (!prIncomeLoan(h) && m.dscr < m.dscrMin) return 'dscr';
    if (FEAS.loanMax[h.loanId] && m.L > FEAS.loanMax[h.loanId]) return 'cap';
    if (comfy && !h.ownerOcc && m.cf < 0) return 'cashflow';
    return '';
  }
  function priceRange(S, o) {
    o = Object.assign({ type: 'house', multi: false, units: 2, pack: false, loanId: '', saved: 0, monthly: 0, months: 0 }, o || {});
    const months = Math.max(0, Math.round(+o.months || 0)),
      C = (+o.saved || 0) + (+o.monthly || 0) * months,
      when = months <= 0 ? 'Now' : root.RepDate && root.RepDate.dtm ? root.RepDate.dtm(months) : 'month ' + months;
    const out = { low: 0, high: 0, binds: 'cash', month: months, cash: { C, need: 0, down: 0, closing: 0, rehab: 0 }, how: '', best: null };
    if (!(C > 0)) {
      out.how = "Type what you've saved to see a range";
      return out;
    }
    const lo0 = loanById(o.loanId);
    if (!lo0) {
      o.loanId = loansFor(o.type, o.multi ? { kind: 'multi' } : null)[0].id;
    }
    const R = Object.assign(prRatios(S, o), o.ratios || {}),
      pl0 = plan(realOnly(S)),
      t0 = Math.min(pl0.T, months),
      inc0 = pl0.series.dtiInc[t0],
      debts0 = pl0.series.dtiDebt[t0];
    const at = (P, comfy) => {
      const h = prTrial(S, o, R, P),
        m = prMeasure(S, h, inc0, debts0);
      return { h, m, f: prFail(S, h, m, C, comfy) };
    };
    const solve = (comfy) => {
      let a = 0,
        b = 50 * C;
      if (!at(b, comfy).f) return { P: b, capped: true };
      for (let i = 0; i < 40; i++) {
        const mid = (a + b) / 2;
        if (at(mid, comfy).f) b = mid;
        else a = mid;
      }
      return { P: a, capped: false };
    };
    const e1 = at(1000, false);
    const hi = e1.f ? { P: 0 } : solve(false),
      lw = at(1000, true).f ? { P: 0 } : solve(true),
      fl = (P) => Math.floor(P / 1000) * 1000;
    out.high = fl(hi.P);
    out.low = Math.min(out.high, fl(lw.P));
    const lo = loanById(o.loanId);
    if (e1.f === 'dscr' || (e1.f && e1.f !== 'cash' && e1.f !== 'dti' && hi.P === 0)) out.binds = e1.f || 'cash';
    else if (hi.capped) out.binds = 'cap';
    else out.binds = at(hi.P * 1.01 + 1, false).f || 'cap';
    if (out.high > 0) {
      const hh = at(hi.P, false);
      Object.assign(out.cash, { need: hh.m.need, down: downAmt(hh.h), closing: (hh.h.price * clPct(S, hh.h)) / 100, rehab: hh.h.finCapex || vaLater(hh.h) ? 0 : Math.max(0, hh.h.capex || 0) });
    }
    const usd0 = (n) => '$' + Math.round(n).toLocaleString('en-US');
    const lim = { cash: 'cash', dti: 'debt-to-income ' + S.g.dti + '%', dscr: 'DSCR', cap: 'the loan size limit', cashflow: 'cash flow' }[out.binds];
    if (out.binds === 'dscr' && out.high === 0) {
      const alt = LOANS.concat(MFLOANS).filter((l) => l.id !== o.loanId && exLoanOk(o.multi ? 'multi' : o.type, o.type, l.id)).find(
        (l) => priceRange(S, Object.assign({}, o, { loanId: l.id })).high > 0 && !l.info,
      );
      out.how = "At typical rents this loan doesn't qualify" + (alt ? '; ' + alt.name + ' gives a range' : '');
      out.alt = alt ? alt.id : null;
    } else if (out.binds === 'cash')
      out.how =
        'Limit: cash. ' + usd0(C) + (months > 0 ? ' by ' + when : '') + (o.monthly > 0 && months > 0 ? ' (' + usd0(o.saved) + ' + ' + usd0(o.monthly) + '/mo x ' + months + ')' : '') +
        ' covers ' + (lo ? +lo.dp + '% down + ' + +lo.closing + '% closing' : 'the cash to close') + '.';
    else out.how = 'Limit: ' + lim + (out.binds === 'dti' ? '.' : '.');
    if (out.low === 0 && out.high > 0) out.comfort = 'none with positive cash flow';
    /* best fit among the catalog examples of this type, each rebuilt on the chosen loan */
    const cands = EXAMPLES.filter((x) => x.cat === exCat(o.type, o.multi))
      .map((x) => exEff(x, Object.assign({}, EXOV[x.id], { loanId: o.loanId })))
      .map((x) => {
        const m = exampleMetrics(S, x),
          mm = prMeasure(S, m.h, inc0, debts0);
        return { x, m, mm, f: prFail(S, m.h, mm, C, false) };
      })
      .filter((c) => !c.f && c.m.price <= out.high);
    const owner = lo && lo.ownerOcc;
    cands.forEach((c) => {
      c.score = owner ? -(c.mm.pay + c.mm.esc) : c.m.h.finCapex || c.m.h.capex > 0 ? c.m.cfAfter : c.m.cf;
    });
    cands.sort((a, b) => b.score - a.score);
    if (cands.length) {
      const c = cands[0];
      out.best = { id: c.x.id, name: c.x.name, price: c.m.price, monthly: owner ? c.mm.pay + c.mm.esc : c.score, why: owner ? 'Lowest monthly cost that fits' : 'Highest monthly cash flow that fits' };
    }
    return out;
  }
