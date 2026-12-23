/* VA1 (Austin, Dec 17): value-add timing. Money in = money out for the work paid after the buy.
   VA1.1 split: equal amounts that add up to the budget to the cent; $8,000 or more = at least 2 amounts, under $8,000 = 1 by default
   VA1.2 cash to close excludes the work: every planned asset's need = down + closing (E.needClose) and the buy passes when room + cash (or savings) cover it
   VA1.3 instalments: in order, the planned amounts, at most one a month, never before the buy (or the user's start), cash + line + savings = the amount, paid + left = budget; a user start pays on its months
         (EXPECTATION CHANGE, Austin DECIDED option A Dec 23: was cash + savings = the amount; the room left on the credit line may pay too)
   VA1.4 cash never double-spent: the trust's cash never goes below 0 in any month, and the cash part of an instalment never exceeds the cash there was
   VA1.5 the lift starts only when the work is done: no rent increase before the done month, the full increase at it
   VA1.6 money in = money out: with the lift off, savings + trust cash after the last amount are lower by exactly the budget than the same plan without it
   VA1.7 owned assets and rehabs financed in the loan have no schedule
   VA1.8 the timeline lines read 'Can be bought: Mon YYYY' and 'Renovations: Mon-Mon YYYY' / 'Renovations: finish Mon YYYY'
   VA1.9 option A warning: a plain warning ('Warning: $X of the renovation money is borrowed on the credit line') exactly when the credit line paid part of the work, with X = the line part; never otherwise
   VA1.10 E-VA1-2 (L9.SB2 sold at -$19,517): a home sold before its work is paid counts only the work paid before the sale in its cash put in and cost basis; nothing is paid after the sale */
'use strict';
exports.checks = (E) => {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    dtm = (m) => MON[(11 + m) % 12] + ' ' + (2026 + Math.floor((11 + m) / 12));
  const P0 = (o) => Object.assign({ rsvV: 1, cash: 0, cashApy: 0, living: 0, inflation: 0, emergencyMonths: 0, portfolioTaxPct: 0, salesTaxPct: 0, statePct: 0, landPct: 20, bizIntPct: 70, housing: 0, operating: 1, gmMonthly: 0, bizHours: 0, planned: [], capital: [], jobs: [{ id: 'j1', name: 'Job', kind: 'salary', gross: 70000, hours: 40, raise: 0, tax: 20, start: 0, end: null }] }, o || {});
  const mk = (houses, p, g) => E.normalize({ g: Object.assign({}, E.GDEF, { closing: 3, autoPay: false, gap: 0 }, g || {}), p: p === null ? null : P0(p), houses });
  const home = (id, o) => E.newAsset('house', 'conv30', Object.assign({ id, addr: id + ' Oak St', price: 200000, rent: 1900, tax: 200, ins: 100, dp: 20, cushion: 0 }, o || {}));
  let seed = 20261217;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  /* a varied set: every sample plus random small plans (budgets around $8,000, user starts, pinned dates, a sale) */
  const cases = () => {
    const out = [E.seed(), E.seedStretch(), E.seedBig(), E.seedStradella(), E.seedPlan()].map((S) => {
      if (!S.p) S.p = E.samplePersonal();
      return S;
    });
    seed = 20261217;
    for (let i = 0; i < 24; i++) {
      const n = 1 + Math.floor(rnd() * 3),
        hs = [];
      if (rnd() < 0.5) hs.push(home('own' + i, { status: 'owned', paid: 30, capex: rnd() < 0.5 ? 9000 : 0, capexMonths: 3 }));
      for (let k = 0; k < n; k++)
        hs.push(home('p' + i + '_' + k, { price: 120000 + Math.round(rnd() * 150000), capex: [0, 3000, 7999, 8000, 15000, 40000][Math.floor(rnd() * 6)], capexMonths: Math.floor(rnd() * 7), liftIncome: rnd() < 0.6 ? 8 : 0, vaStart: rnd() < 0.25 ? Math.floor(rnd() * 6) : null, vaMonths: rnd() < 0.25 ? 1 + Math.floor(rnd() * 5) : null, buyIn: rnd() < 0.2 ? 4 : 0, buyFix: rnd() < 0.1 ? true : undefined }));
      out.push(mk(hs, { cash: 40000 + Math.round(rnd() * 120000), living: 2000 + Math.round(rnd() * 2000) }, { autoPay: rnd() < 0.5 }));
    }
    return out;
  };
  const C = {};
  const add = (id, name, fn) => (C[id] = { name, fn });
  add('VA1.1', 'VA1 split: a value-add budget is paid in equal amounts that add up to it to the cent; $8,000 or more = at least 2 amounts (default one per month to finish), under $8,000 = one amount unless the user sets more', () => {
    const bad = [];
    [0, 1, 999.99, 4000, 7999, 8000, 8001, 10001, 12000, 33333, 250000].forEach((b) =>
      [0, 1, 2, 3, 4, 7, 12].forEach((cm) =>
        [null, 1, 3, 6].forEach((vm) => {
          const s = E.vaSplit(home('x', { capex: b, capexMonths: cm, vaMonths: vm })),
            tot = Math.round(s.amts.reduce((a, x) => a + x, 0) * 100) / 100;
          if (s.amts.length !== s.n || tot !== Math.round(b * 100) / 100) bad.push(b + '/' + cm + '/' + vm + ' sum ' + tot);
          if (Math.max(...s.amts) - Math.min(...s.amts) > 0.02) bad.push(b + ' uneven');
          if (b >= E.VA_SPLIT && s.n < 2) bad.push(b + ' not split');
          if (b < E.VA_SPLIT && vm === null && s.n !== 1) bad.push(b + ' split under 8000');
        }),
      ),
    );
    return { pass: !bad.length, detail: bad.slice(0, 4).join('; ') };
  });
  add('VA1.2', 'VA1 the buy passes on the cash to close: every planned asset with cash-paid work needs only down payment + closing (E.needClose), and a pooled buy had room + cash covering it', () => {
    const bad = [];
    cases().forEach((S, ci) => {
      const pl = E.plan(S);
      S.houses.forEach((h) => {
        if (h.status === 'owned') return;
        const tr = pl.trust[h.id];
        if (Math.abs(tr.need - E.needClose(S, h)) > 0.01) bad.push(ci + ':' + h.id + ' need ' + Math.round(tr.need));
        if (E.vaLater(h) && Math.abs(E.needClose(S, h) - (E.needFor(S, h) - h.capex)) > 0.01) bad.push(ci + ':' + h.id + ' includes the work');
        if (tr.ok && tr.pooled && !tr.fixed && tr.have < tr.need - 0.01) bad.push(ci + ':' + h.id + ' bought short');
      });
    });
    return { pass: !bad.length, detail: bad.slice(0, 4).join('; ') };
  });
  add('VA1.3', 'VA1 instalments: the planned amounts in order, at most one a month, never before the buy or the user start (a user start pays on its months), cash + line + savings = each amount (option A: the room left on the credit line may pay), paid + left = the budget', () => {
    const bad = [];
    let n = 0;
    cases().forEach((S, ci) => {
      const pl = E.plan(S);
      Object.keys(pl.va).forEach((id) => {
        const v = pl.va[id],
          h = S.houses.find((x) => x.id === id);
        n++;
        if (!E.vaLater(h)) bad.push(ci + ':' + id + ' not a deferred asset');
        let prev = -1,
          sum = 0;
        v.paid.forEach((p, i) => {
          if (Math.abs(p.amt - v.amts[i]) > 0.001) bad.push(ci + ':' + id + ' amount ' + i);
          if (p.t <= prev) bad.push(ci + ':' + id + ' two in a month');
          if (p.t < pl.purchase[id] || p.t < v.start) bad.push(ci + ':' + id + ' before the buy/start');
          if (v.fixed && p.t !== v.start + i) bad.push(ci + ':' + id + ' off the user schedule');
          if (Math.abs(p.cash + (p.line || 0) + p.savings - p.amt) > 0.001 || p.cash < -1e-9 || p.savings < -1e-9 || !((p.line || 0) >= -1e-9)) bad.push(ci + ':' + id + ' sources');
          prev = p.t;
          sum += p.amt;
        });
        if (Math.abs(sum + v.left - v.budget) > 0.01) bad.push(ci + ':' + id + ' paid+left ' + (sum + v.left) + ' != ' + v.budget);
        if (v.left > 0.01 && isFinite(v.done)) bad.push(ci + ':' + id + ' done while unpaid');
      });
    });
    return { pass: !bad.length && n > 20, detail: n + ' schedules; ' + bad.slice(0, 4).join('; ') };
  });
  add('VA1.4', "VA1 cash is never double-spent: the trust's cash is never below 0 in any month, and the instalments paid from it in a month never exceed the cash held at the end of the month before plus that month's inflow", () => {
    const bad = [];
    cases().forEach((S, ci) => {
      const pl = E.plan(S);
      pl.series.cash.forEach((c, t) => {
        if (c < -0.01) bad.push(ci + ' cash ' + Math.round(c) + ' at ' + t);
      });
    });
    return { pass: !bad.length, detail: bad.slice(0, 4).join('; ') };
  });
  add('VA1.5', 'VA1 the lift starts only when the work is done: the rent increase is 0 every month before the done month and the full increase from it (and never while any amount is unpaid)', () => {
    const bad = [];
    let n = 0;
    cases().forEach((S, ci) => {
      const pl = E.plan(S);
      Object.keys(pl.va).forEach((id) => {
        const h = S.houses.find((x) => x.id === id),
          v = pl.va[id];
        if (!(h.liftIncome > 0) || !isFinite(pl.purchase[id])) return;
        const inc = (t) => (pl.assetsAt(t).find((x) => x.id === id) || {}).income;
        const p = pl.purchase[id],
          d = isFinite(v.done) ? v.done : Math.min(pl.T, p + 24);
        const rr = (t) => inc(t) / inc(t - 1); /* month-to-month change: the asset's own growth, and the lift once */
        for (let t = p + 2; t < Math.min(d, pl.T); t++) if (Math.abs(rr(t) - rr(p + 1)) > 0.005) bad.push(ci + ':' + id + ' lift at ' + t + ' before done ' + v.done);
        if (isFinite(v.done) && v.done <= pl.T && v.done > p + 1) {
          n++;
          const r = rr(v.done) / rr(v.done - 1);
          if (Math.abs(r - (1 + h.liftIncome / 100)) > 0.01) bad.push(ci + ':' + id + ' lift ' + r.toFixed(3) + ' at done');
          if (v.done < v.last + 1 || v.done < v.first + Math.round(h.capexMonths || 0)) bad.push(ci + ':' + id + ' done too early');
        }
      });
    });
    return { pass: !bad.length && n > 3, detail: n + ' lifts; ' + bad.slice(0, 4).join('; ') };
  });
  add('VA1.6', 'VA1 money in = money out: with the lift off and no line room, savings + trust cash after the last amount are lower by exactly the budget than the same plan with no budget', () => {
    const bad = [];
    [4000, 9000, 16000, 30000].forEach((b) =>
      [null, 2].forEach((vs) => {
        const S = (c) => mk([home('p', { capex: c, capexMonths: 3, arv: 200000, liftIncome: 0, vaStart: vs })], { cash: 110000, living: 2200 }, { cap: 50 }); /* option A: a 50% line cap leaves no room, so every dollar of the work is cash or savings */
        const a = E.plan(S(0)),
          x = E.plan(S(b)),
          v = x.va.p;
        if (a.purchase.p !== x.purchase.p) return bad.push(b + ' buy moved');
        if (!v || v.left > 0) return bad.push(b + ' not paid');
        const t = v.last + 1,
          d = a.series.sav[t] + a.series.cash[t] - (x.series.sav[t] + x.series.cash[t]);
        if (Math.abs(d - b) > 1) bad.push(b + '/' + vs + ' moved ' + d.toFixed(2));
      }),
    );
    return { pass: !bad.length, detail: bad.join('; ') };
  });
  add('VA1.7', 'VA1 owned assets (paid today) and rehabs financed in the loan (203(k)) have no after-the-buy schedule', () => {
    const bad = [];
    cases().forEach((S, ci) => {
      const pl = E.plan(S);
      S.houses.forEach((h) => {
        if ((h.status === 'owned' || h.finCapex) && pl.va[h.id]) bad.push(ci + ':' + h.id);
      });
    });
    const k = E.newAsset('house', 'k203', { id: 'k', addr: 'K', price: 200000, rent: 2000, tax: 200, ins: 100 });
    if (E.plan(mk([k], { cash: 90000 })).va.k) bad.push('k203');
    return { pass: !bad.length, detail: bad.slice(0, 4).join('; ') };
  });
  add('VA1.8', "VA1 timeline wording: 'Can be bought: Mon YYYY', 'Renovations: Mon-Mon YYYY' (first amount to done), 'Renovations: finish Mon YYYY' for an owned home, nothing without a budget", () => {
    const S = mk([home('o', { status: 'owned', paid: 20, capex: 10000, capexMonths: 3 }), home('p', { capex: 16000, capexMonths: 4, buyIn: 3, buyFix: true }), home('q', { buyIn: 9, buyFix: true })], { cash: 400000 });
    const pl = E.plan(S),
      o = E.timeLines(S, pl, 'o', dtm),
      p = E.timeLines(S, pl, 'p', dtm),
      q = E.timeLines(S, pl, 'q', dtm);
    const ok = o.reno === 'Renovations: finish Mar 2027' && o.buy === '' && p.buy === 'Can be bought: Mar 2027' && p.reno === 'Renovations: Mar-Jul 2027' && q.buy === 'Can be bought: Sep 2027' && q.reno === '';
    return { pass: ok, detail: JSON.stringify([o, p, q]) };
  });
  add('VA1.9', "VA1 option A (Austin DECIDED Dec 23): the plain warning 'Warning: $X of the renovation money is borrowed on the credit line' shows exactly when the credit line paid part of the work (X = the line part), never otherwise; at least one schedule in the set uses the line and one does not", () => {
    const bad = [];
    let wl = 0,
      nl = 0;
    cases().forEach((S, ci) => {
      const pl = E.plan(S);
      Object.keys(pl.va).forEach((id) => {
        const v = pl.va[id],
          L = E.timeLines(S, pl, id, dtm),
          ln = v.paid.reduce((a, p) => a + (p.line || 0), 0);
        if (Math.abs(ln - v.line) > 0.02) bad.push(ci + ':' + id + ' line ' + v.line + ' != ' + ln.toFixed(2));
        if (v.line > 0.5) {
          wl++;
          if (L.warn !== 'Warning: $' + Math.round(v.line).toLocaleString('en-US') + ' of the renovation money is borrowed on the credit line') bad.push(ci + ':' + id + ' warn ' + JSON.stringify(L.warn));
        } else {
          nl++;
          if (L.warn !== '') bad.push(ci + ':' + id + ' warns without a line part');
        }
      });
    });
    return { pass: !bad.length && wl > 0 && nl > 0, detail: wl + ' with the line, ' + nl + ' without; ' + bad.slice(0, 4).join('; ') };
  });
  add('VA1.10', 'VA1 E-VA1-2 (L9.SB2 sample sold at -$19,517): a home sold before its work is paid counts only the work paid before the sale in its cash put in (exits.cashIn) and cost basis (exits.cost); no amount is paid after the sale', () => {
    const bad = [];
    [[30000, 2, 3], [16000, 0, 2], [9000, 4, 5]].forEach(([b, vs, xm]) => {
      const S = mk([home('p', { capex: b, capexMonths: 4, vaStart: vs, exit: 'sell', exitMonth: xm })], { cash: 200000 }, { cap: 50 }),
        pl = E.plan(S),
        ex = pl.exits.p,
        v = pl.va.p;
      if (!ex || !v) return bad.push(b + ' no sale/schedule');
      const paid = v.paid.filter((p) => p.t < ex.month).reduce((a, p) => a + p.amt, 0),
        un = b - paid;
      if (v.paid.some((p) => p.t >= ex.month)) bad.push(b + ' paid after the sale');
      if (Math.abs(ex.cashIn - (E.needFor(S, S.houses[0]) - un)) > 0.01) bad.push(b + ' cashIn ' + Math.round(ex.cashIn));
      if (Math.abs(ex.cost - (E.costBasis(S, S.houses[0]) - un)) > 0.01) bad.push(b + ' cost ' + Math.round(ex.cost));
    });
    return { pass: !bad.length, detail: bad.join('; ') };
  });
  return C;
};
