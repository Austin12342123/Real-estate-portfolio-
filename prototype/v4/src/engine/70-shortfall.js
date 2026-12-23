  /* The shortfall panel for one planned asset: the cash lines, the monthly lines and what would have to change, every number from the live plan. opts.sim = also try the plan with the asset moved to the end of the buy order (one extra plan run). */
  function shortfall(S, pl, fin, id, opts) {
    if (pl && pl.raw) pl = pl.raw;
    pl = pl || plan(S);
    fin = fin || finance(S, pl);
    const h = H(S, id);
    if (!h || h.status === 'owned') return null;
    const F = fin && fin.feas ? fin.feas : feasible(S, pl, fin),
      A = F.assets[id];
    if (!A) return null;
    const c = A.cash,
      mo = A.monthly,
      v = pl.V[id],
      tr = pl.trust[id],
      g = S.g,
      type = h.type || 'house',
      ch = [];
    const cfNow =
        tr && tr.ok && tr.pooled ? Math.max(0, tr.cf || 0) / dfac(S, tr.month) : mo.poolCf + mo.personal,
      perMo = cfNow > 0.5 ? cfNow : 0;
    const fund = A.criteria.find((x) => x.id === 'funding'),
      dsc = A.criteria.find((x) => x.id === 'dscr'),
      car = A.criteria.find((x) => x.id === 'carry');
    const needAt = (price) => needFor(S, Object.assign({}, h, { price }));
    if (c.short > 0.5) {
      ch.push({
        id: 'cash',
        text:
          'Raise ' +
          fm(c.short) +
          ' more cash' +
          (perMo > 0
            ? ' (about ' + Math.ceil(c.short / perMo) + ' months at ' + fm(perMo) + '/mo of cash flow)'
            : ' (the portfolio has no spare monthly cash flow to build it)'),
        amount: c.short,
        months: perMo > 0 ? Math.ceil(c.short / perMo) : null,
      });
      const n1 = needAt(1e6),
        n0 = needAt(0),
        slope = (n1 - n0) / 1e6;
      if (slope > 0 && c.have > n0) {
        const P = Math.floor((c.have - n0) / slope);
        if (P > 0 && P < h.price)
          ch.push({
            id: 'price',
            text: 'Lower the price to ' + fm(P) + ' or less (now ' + fm(h.price) + ')',
            price: P,
            apply: { key: 'price', value: P },
          });
      }
      const fits = loansFor(type, h)
        .filter(
          (l) =>
            l.id !== h.loanId &&
            !l.ownerOcc &&
            !l.finRehab &&
            !l.info &&
            (type !== 'house' || !h.kind || h.kind !== 'multi' || mfFit(l, unitsOf(h), !!h.pack).ok),
        )
        .filter((l) => !FEAS.loanMax[l.id] || (h.price * (100 - l.dp)) / 100 <= FEAS.loanMax[l.id])
        .map((l) => ({
          id: l.id,
          name: l.name,
          need: (h.price * (l.dp + l.closing)) / 100 + (h.finCapex || vaLater(h) ? 0 : Math.max(0, h.capex || 0)) /* VA1 */,
          dp: l.dp,
        }))
        .sort((a, b) => a.need - b.need);
      const ok2 = fits.filter((l) => l.need <= c.have + 0.5);
      if (ok2.length)
        ch.push({
          id: 'loan',
          text:
            'Pick a loan that needs less down: ' +
            ok2
              .slice(0, 3)
              .map((l) => l.name + ' (' + fm(l.need) + ' to close)')
              .join('; '),
          loans: ok2.slice(0, 3),
          options: ok2.slice(0, 3).map((l) => ({ label: l.name, apply: { loan: l.id } })),
        });
      else if (fits.length && fits[0].need < c.need - 0.5)
        ch.push({
          id: 'loan',
          text:
            'No loan in the app fits what you can pull out; the lowest is ' +
            fits[0].name +
            ', ' +
            fm(fits[0].need) +
            ' to close',
          loans: fits.slice(0, 1),
        });
    }
    if (!mo.covered) {
      const need2 = -mo.short;
      ch.push({
        id: 'cashflow',
        text: 'Add ' + fm(need2) + '/mo of cash flow to carry the payment',
        amount: need2,
      });
    }
    if (tr && tr.ok && fund.status !== 'ok' && fund.status !== 'fail')
      ch.push({ id: 'wait', text: 'Wait: the plan funds it ' + inM(tr.month), month: tr.month });
    if (dsc && dsc.status === 'fail') {
      const dd = dscrOf(S, h),
        min = dd.min,
        k = type === 'business' ? 1 : (1 - g.vac / 100) * (1 - mgmtOf(S, h) / 100),
        want = dd.basis === 'lender' ? min * dd.den - dd.num : (min * dd.den - dd.num) / k;
      if (want > 0)
        ch.push({
          id: 'rent',
          text:
            'Raise ' +
            (type === 'business' ? 'profit' : 'rent') +
            ' by ' +
            fm(want) +
            '/mo so the loan reaches DSCR ' +
            min,
          amount: want,
          apply: { key: 'rent', value: Math.ceil((+h.rent || 0) + want) },
        });
      /* A6 alternatives: a bigger down payment, or another loan that this asset passes */
      const loanL = loan(h);
      if (loanL > 0 && dd.pay > 0.5) {
        const target = dd.basis === 'lender' ? dd.num / min - ((+h.tax || 0) + (+h.ins || 0) + (+h.hoa || 0)) : dd.num / min;
        if (target > 0) {
          const dp2 = Math.min(100, Math.ceil((100 - (100 - h.dp) * (target / dd.pay)) * 10) / 10);
          if (dp2 > h.dp && dp2 < 100)
            ch.push({
              id: 'dp',
              text: 'Raise the down payment to ' + dp2 + '% (now ' + h.dp + '%) so the loan reaches DSCR ' + min,
              dp: dp2,
              apply: { key: 'dp', value: dp2 },
            });
        }
      }
      const alt = loansFor(type, h)
        .filter(
          (l) =>
            l.id !== h.loanId &&
            !l.finRehab &&
            !l.info &&
            (type !== 'house' || !h.kind || h.kind !== 'multi' || mfFit(l, unitsOf(h), !!h.pack).ok) &&
            (!FEAS.loanMax[l.id] || (h.price * (100 - l.dp)) / 100 <= FEAS.loanMax[l.id]),
        )
        .map((l) => {
          const h2 = applyLoan(Object.assign({}, h), l.id),
            d2 = dscrOf(S, h2);
          return { id: l.id, name: l.name, dscr: d2.value, min: d2.min, ok: d2.value === null || d2.value >= d2.min - 1e-9 };
        })
        .filter((x) => x.ok && x.dscr !== null);
      if (alt.length)
        ch.push({
          id: 'switchloan',
          text: 'Switch to a loan this asset passes: ' + alt.slice(0, 3).map((x) => x.name + ' (DSCR ' + x.dscr.toFixed(2) + ')').join('; '),
          loans: alt.slice(0, 3),
          options: alt.slice(0, 3).map((x) => ({ label: x.name, apply: { loan: x.id } })),
        });
    } else if (!mo.covered) {
      const k = type === 'business' ? 1 : (1 - g.vac / 100) * (1 - mgmtOf(S, h) / 100);
      ch.push({
        id: 'rent',
        text: 'Raise ' + (type === 'business' ? 'profit' : 'rent') + ' by ' + fm(-mo.short / k) + '/mo',
        amount: -mo.short / k,
        apply: { key: 'rent', value: Math.ceil((+h.rent || 0) + -mo.short / k) },
      });
    }
    const after = S.houses
        .slice(S.houses.indexOf(h) + 1)
        .filter((q) => q.status !== 'owned' && pl.trust[q.id] && pl.trust[q.id].ok && pl.V[q.id].cf > 0),
      z = after.reduce((a, q) => a + pl.V[q.id].cf, 0);
    if (c.short > 0.5 && after.length && z > 0.5) {
      const o = {
        id: 'earlier',
        text:
          'Buy the ' +
          after.length +
          ' assets after it first (they add ' +
          fm(z) +
          '/mo of cash flow) by moving it down the buy order',
        amount: z,
        n: after.length,
      };
      if (opts && opts.sim) {
        const S2 = cloneS(S),
          ids = S2.houses
            .filter((q) => q.status !== 'owned')
            .map((q) => q.id)
            .filter((q) => q !== id)
            .concat([id]);
        reorder(S2, ids);
        const p2 = plan(S2),
          m2 = p2.purchase[id];
        o.simMonth = isFinite(m2) ? m2 : null;
        o.text += isFinite(m2) ? ': then it is bought ' + inM(m2) : ': it still cannot be funded in the plan';
      }
      ch.push(o);
    }
    const res = {
      id,
      verdict: A.verdict,
      cash: c,
      monthly: mo,
      changes: ch,
      lines: {
        cashNeeded: {
          label: 'Cash needed to close',
          value: c.need,
          how:
            'down ' +
            fm(c.down) +
            ' + closing ' +
            fm(c.closing) +
            (c.rehab > 0 ? ' + cash rehab ' + fm(c.rehab) : '') +
            ' = ' +
            fm(c.need),
        },
        savings: {
          label: S.p && (S.p.emergencyMonths || 0) > 0 ? 'Your savings above the cushion' : 'Your savings',
          value: c.savings,
          how: c.pooled
            ? 'savings pay for the first purchase only; the trust pays for later ones'
            : S.p && (S.p.emergencyMonths || 0) > 0
              ? 'cash on hand above the ' + S.p.emergencyMonths + '-month cushion you set, plus job money saved by then'
              : 'cash on hand, plus job money saved by then',
        },
        afterClose: (() => {
          const rc = A.criteria.find((x) => x.id === 'reserve');
          return rc && rc.num !== undefined
            ? {
                label: 'Cash after closing',
                value: rc.num,
                /* SFT1: a short how-line for the buy card (the full sentence stays on the Can I buy this? check, rc.how) */
                how:
                  (rc.have !== null && rc.have !== undefined
                    ? 'savings by then ' + fm(rc.have) + ' - cash to close ' + fm(rc.need) + ' = ' + fm(rc.num)
                    : 'left after the trust pays to close') +
                  (rc.outf > 0.5 ? '. A month of your costs (living, other debts, vehicles) is ' + fm(rc.outf) : '') +
                  '. Assumes your job continues and this asset earns nothing yet',
                suf: rc.mo === null ? '' : (rc.num < 0 ? 'cash runs out at closing' : rc.mo + ' months of cushion') + (rc.cm > 0 ? ' (you want ' + rc.cm + (rc.num < 0 ? ' months left' : '') + ')' : ''),
              }
            : null;
        })(),
        trustCash: {
          label: 'Cash the trust holds',
          value: c.trustCash,
          how:
            'cash held by the assets above it' +
            (c.closest ? ' at the closest month' : ''),
        },
        room: {
          label: 'Borrowing room',
          value: c.room,
          how:
            g.cap +
            "% of the assets' value (a business " +
            g.capBiz +
            '%) less their loans and what is already drawn',
        },
        pull: {
          label: 'Cash you can pull out then',
          value: c.have,
          how: fm(c.savings) + ' + ' + fm(c.trustCash) + ' + ' + fm(c.room) + ' = ' + fm(c.have),
        },
        room: {
          label: 'Borrowing room',
          value: c.room,
          how:
            g.cap +
            "% of the assets' value (a business " +
            g.capBiz +
            '%) less their loans and what is already drawn',
        },
        pull: {
          label: 'Cash you can pull out then',
          value: c.have,
          how: fm(c.savings) + ' + ' + fm(c.trustCash) + ' + ' + fm(c.room) + ' = ' + fm(c.have),
        },
        downShort:
          c.short > 0.5
            ? {
                label: 'Down payment short',
                value: -c.short,
                how:
                  (() => {
                    const pt = [
                      ['savings', c.savings],
                      ['trust cash', c.trustCash],
                      ['borrowing room', c.room],
                    ]
                      .filter((x) => x[1] > 0.5)
                      .map((x) => x[0] + ' ' + fm(x[1]));
                    return pt.length ? pt.join(' + ') : fm(0);
                  })() +
                  ' - ' +
                  fm(c.need) +
                  ' needed = ' +
                  sgn(c.have - c.need) +
                  (() => {
                    const sp = shortSplit(tr); /* E-RV7-12: a pinned buy names the same split as every other page */
                    if (sp.cashAt === null || Math.abs(sp.short - c.short) > 1) return '';
                    return sp.beyond > 0.5 ? '; on your date ' + (sp.cushion > 0.5 ? fm(sp.cushion) + ' of it comes from your cushion and ' : '') + fm(sp.beyond) + ' is beyond all your cash' : '; on your date it comes from your cushion';
                  })(),
              }
            : {
                label: 'Down payment covered',
                value: c.have - c.need,
                how: fm(c.have) + ' can pull out - ' + fm(c.need) + ' needed = ' + fm(c.have - c.need) + ' to spare',
                suf: ' to spare',
              },
        uncovered: {
          label: 'Money still uncovered',
          value: c.uncovered > 0 ? -c.uncovered : 0,
          how: fm(c.have) + ' can pull out - ' + fm(c.need) + ' cash to close = ' + sgn(c.have - c.need),
        },
        uncovered: {
          label: 'Money still uncovered',
          value: c.uncovered > 0 ? -c.uncovered : 0,
          how: fm(c.have) + ' can pull out - ' + fm(c.need) + ' cash to close = ' + sgn(c.have - c.need),
        },
        payment: {
          label: 'New loan payment',
          value: mo.payment,
          how:
            'principal + interest' +
            (mipMonthly(h) > 0 ? ' + mortgage insurance ' + fm(mipMonthly(h)) : '') +
            ' on ' +
            fm(loan(h)) +
            ' at ' +
            h.rate +
            '%' +
            (type !== 'business' && (h.tax || h.ins || h.hoa) ? '; tax, insurance and HOA not included' : ''),
        },
        available: {
          label: 'Cash flow available to carry it',
          value: mo.available,
          how:
            'asset income ' +
            fm(mo.asset) +
            ' + pool ' +
            fm(mo.poolCf) +
            (mo.personal > 0 ? ' + your surplus ' + fm(mo.personal) : '') +
            " per month",
        },
        monthShort: {
          label: mo.covered ? 'Monthly cash flow covered' : 'Monthly cash flow short',
          value: mo.short,
          how: fm(mo.available) + ' available - ' + fm(mo.payment) + ' payment = ' + sgn(mo.short) + '/mo',
        },
      },
    };
    return res;
  }

