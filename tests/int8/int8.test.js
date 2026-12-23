/* int8 (integration of PIN1 + VA1 + BA13 on v118): the interactions the merged features must keep.
   1 PIN1 x VA1: a user-pinned calendar month (h.buyYm, pinSync) with a deferred renovation: the buy stays on the pinned month as the clock moves, the renovation
     amounts follow that buy (never before it), and a passed month buys now with the work after it.
   2 VA1 x DATE2/FIN2: a pinned buy short of cash counts only the cash to close (down + closing), never the renovation budget.
   3 BA13 x VA1: the Best available finances name Cash to close = Can I buy this? (needClose) and Total cash needed = card / asset page (needFor).
   Run: npx vitest run tests/int8 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const E = require(V4 + 'engine.js');
const T0 = '2026-12-17';
const seed = () => {
  const S = E.seedPlan();
  if (!S.p) S.p = E.samplePersonal();
  return S;
};
const pin = (h, n, today) => {
  h.buyIn = n;
  h.buyFix = true;
  h.buyYm = E.ymAt(today, n);
};

describe('int8 PIN1 x VA1: pinned month + deferred renovation', () => {
  it('pin the last planned asset (with a cash renovation budget) to a month; as the clock moves the buy stays there and the work follows it', () => {
    const S = seed();
    const planned = S.houses.filter((x) => x.status !== 'owned');
    let h = planned[planned.length - 1];
    h.capex = 12000;
    h.capexMonths = 3;
    h.finCapex = false;
    pin(h, 9, T0);
    E.normalize(S);
    h = S.houses.find((x) => x.id === h.id);
    expect(E.vaLater(h)).toBe(true);
    const ym = h.buyYm;
    for (const [today, want] of [
      ['2026-12-17', 9],
      ['2027-03-17', 6],
      ['2027-08-17', 1],
    ]) {
      E.pinSync(S, today);
      expect(h.buyYm, today).toBe(ym);
      expect(h.buyIn, today).toBe(want);
      const pl = E.plan(S),
        va = pl.va[h.id];
      expect(pl.purchase[h.id], today).toBe(want);
      expect(va, today).toBeTruthy();
      expect(va.buy, today).toBe(want);
      va.paid.forEach((p) => expect(p.t, today).toBeGreaterThanOrEqual(want));
      for (let i = 1; i < va.paid.length; i++) expect(va.paid[i].t).toBeGreaterThan(va.paid[i - 1].t); /* at most one amount a month */
      expect(Math.abs(va.paid.reduce((a, p) => a + p.amt, 0) + va.left - 12000)).toBeLessThan(0.02);
      expect(Math.abs(pl.trust[h.id].need - E.needClose(S, h))).toBeLessThan(0.01); /* the pinned buy needs the cash to close only */
    }
    /* the month has passed: bought now, the month is kept, the work still comes after the buy */
    E.pinSync(S, '2028-02-01');
    expect(h.buyYm).toBe(ym);
    const pl = E.plan(S),
      d = E.buyDate(S, h.id, pl, '2028-02-01');
    expect(d.passed).toBe(true);
    expect(pl.purchase[h.id]).toBe(0);
    pl.va[h.id].paid.forEach((p) => expect(p.t).toBeGreaterThanOrEqual(0));
  });
  it('a set renovation start (vaStart = 2) on a pinned buy: amounts on the pinned month + 2, + 3, ...', () => {
    const S = seed();
    let h = S.houses.filter((x) => x.status !== 'owned').slice(-1)[0];
    Object.assign(h, { capex: 9000, capexMonths: 3, finCapex: false, vaStart: 2 });
    pin(h, 4, T0);
    E.normalize(S);
    h = S.houses.find((x) => x.id === h.id);
    E.pinSync(S, '2027-01-17'); /* one month later: buyIn 3 */
    const pl = E.plan(S),
      va = pl.va[h.id];
    expect(pl.purchase[h.id]).toBe(3);
    expect(va.fixed).toBe(true);
    expect(va.paid.map((p) => p.t)).toEqual([5, 6, 7]);
  });
});

describe('int8 VA1 x FIN2: a pinned buy short of cash counts the cash to close, not the work', () => {
  it('seed first planned asset ($25,000 work budget) x6 pinned today: need = down + closing; short beyond cash = need - cashAt', () => {
    const S = seed(),
      h = S.houses.find((x) => x.status !== 'owned');
    h.price *= 6;
    h.buyIn = 0;
    h.buyFix = true;
    const SN = E.normalize(S),
      hh = SN.houses.find((x) => x.id === h.id),
      tr = E.plan(SN).trust[h.id];
    expect(E.vaLater(hh)).toBe(true);
    expect(Math.abs(tr.need - E.needClose(SN, hh))).toBeLessThan(0.01);
    expect(E.needFor(SN, hh) - tr.need).toBeGreaterThan(0.5);
    const sp = E.shortSplit(tr);
    expect(Math.round(sp.beyond)).toBe(Math.round(Math.max(0, tr.need - tr.cashAt)));
  });
});

describe('int8 BA13 x VA1: Best available finances read cash to close the way Can I buy this? does', () => {
  it('the first home example with cash repairs: Cash to close line = pl.trust need = needClose; Total cash needed = needFor', () => {
    E.bestGenEnable(false);
    const S = seed();
    S.houses = S.houses.slice(0, 2);
    S.p.cash = 90000;
    const R = E.bestAvailable(S, { types: ['house'], limit: 8, maxScan: 30, includeInfeasible: true });
    const r = R.list.find((q) => +q.ex.f.capex > 0 && !q.ex.f.finCapex);
    expect(r, 'a home example with a cash renovation budget').toBeTruthy();
    const F = E.bestFinances(S, r),
      T = JSON.parse(JSON.stringify(S)),
      h = E.bestAsset(r.ex);
    E.register(T, h);
    T.houses.push(h);
    const pl = E.planR(T),
      line = (k) => F.groups[0].lines.find((l) => l.id === k);
    expect(F.nums.later).toBe(true);
    expect(Math.abs(line('close').v - pl.trust[h.id].need)).toBeLessThan(0.01);
    expect(Math.abs(line('close').v - E.needClose(T, h))).toBeLessThan(0.01);
    expect(Math.abs(line('cash').v - E.needFor(T, h))).toBeLessThan(0.01);
    expect(Math.abs(line('cash').v - r.cash)).toBeLessThan(0.01); /* the card's Cash needed */
    expect(line('cash').text).not.toMatch(/Cash to close on Can I buy/);
    expect(line('close').text).toMatch(/Cash to close on Can I buy this\?/);
  }, 300000);
});

/* E-INT8-8 (independent grade of a3832e2): job pay sent to cash for a renovation (VA1 toVA2) is in pl.jobs.cash also while a planned asset is still waiting;
   every month the job money used = what went to loans + to the credit line + to cash */
describe('int8 E-INT8-8 pl.jobs.cash includes job pay held for renovations', () => {
  it('seed plan: jobs.used = jobs.loans + jobs.line + jobs.cash every month', () => {
    const S = seed(),
      pl = E.plan(E.normalize(S)),
      j = pl.jobs,
      bad = [];
    for (let t = 0; t < j.used.length; t++) {
      const d = j.used[t] - (j.loans[t] + j.line[t] + j.cash[t]);
      if (Math.abs(d) > 0.01) bad.push(t + ': ' + Math.round(d));
    }
    expect(bad.slice(0, 5), bad.length + ' months off').toEqual([]);
  });
});

/* E-INT8-7 (independent grade of a3832e2): the Best available repairs line names the real order the plan pays the work in (the trust's cash, then the room on the credit line,
   then your savings), and when the line pays part of it the block shows the same warning as the asset page (E.timeLines().warn) and a Renovations event on its Timeline.
   multi-20va ($138,000 of repairs) on the seed plan is bought about month 282 and borrows about $15,333 on the line. */
describe('int8 E-INT8-7 Best available: renovation money order and the credit-line warning', () => {
  it('multi-20va on the seed plan: order in words, the warning ($15,333 on the line) and a Renovations event', () => {
    E.bestGenEnable(false);
    const S = seed(),
      ex = E.exampleById('multi-20va'),
      F = E.bestFinances(S, { ex }),
      T = JSON.parse(JSON.stringify(S)),
      h = E.bestAsset(ex, F.id);
    E.register(T, h);
    T.houses.push(h);
    const pl = E.planR(T),
      va = pl.va[F.id],
      tl = E.timeLines(T, pl, F.id),
      rp = F.groups[0].lines.find((l) => l.id === 'repairs');
    expect(Math.abs(F.month - 282)).toBeLessThanOrEqual(3);
    expect(Math.abs(va.line - 15333)).toBeLessThan(400);
    expect(rp.text).toMatch(/the trust's cash first, then any room left on the credit line, then your savings/);
    expect(rp.text).not.toMatch(/from your cash\./);
    expect(tl.warn).toMatch(/borrowed on the credit line/);
    expect(F.vaWarn).toBe(tl.warn);
    const ev = F.timeline.events.find((e) => e.k === 'reno');
    expect(ev && ev.m).toBe(va.first);
    /* the two cash figures still agree with Can I buy this? and the asset page */
    expect(Math.abs(F.nums.close - pl.trust[F.id].need)).toBeLessThan(0.01);
    expect(Math.abs(F.nums.cash - E.needFor(T, h))).toBeLessThan(0.01);
  }, 300000);
  it('an example without line money has no warning', () => {
    E.bestGenEnable(false);
    const S = seed(),
      R = E.bestAvailable(S, { types: ['house'], limit: 6, maxScan: 30, includeInfeasible: true }),
      r = R.list.find((q) => !(+q.ex.f.capex > 0));
    if (!r) return;
    expect(E.bestFinances(S, r).vaWarn || '').toBe('');
  }, 300000);
});
