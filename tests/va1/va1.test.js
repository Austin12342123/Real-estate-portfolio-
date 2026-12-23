/* VA1 (Austin, relayed Dec 17): value-add (renovation) timing.
   - cash to close a planned home = down payment + closing costs; the value-add budget is paid AFTER the buy, from the trust's cash, then the room left on the credit line,
     then your savings above the cushion (rent and job pay fill cash and savings). EXPECTATION CHANGE (Austin DECIDED option A, Dec 23): was 'never the credit line'; the app
     shows a plain warning wherever the renovations are shown when the line pays part of the work (timeLines().warn)
   - NOLINE = Settings line cap 50%: a 20%-down home then has no line room, so the tests that pin 'paid later from rent and job pay' keep their meaning
   - a budget of $8,000 or more is split into equal monthly amounts (default: one per month of 'Months to finish', at least 2); under $8,000 = one amount; h.vaMonths overrides
   - h.vaStart null = as soon as affordable; a number k = the amounts are paid k, k+1, ... months after the buy, on those dates (a shortfall comes out of savings)
   - the value-add lift (new appraisal, rent increase) starts only the month the work is done
   - owned homes and financed 203(k) rehabs are unchanged
   Run: npx vitest run tests/va1 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const E = require(V4 + 'engine.js');
const A = E.newAsset;
const P0 = (o) => Object.assign({ rsvV: 1, cash: 0, cashApy: 0, living: 0, inflation: 0, emergencyMonths: 0, portfolioTaxPct: 0, salesTaxPct: 0, statePct: 0, landPct: 20, bizIntPct: 70, housing: 0, operating: 1, gmMonthly: 0, bizHours: 0, jobs: [], planned: [], capital: [] }, o || {});
const JOB = (gross) => ({ jobs: [{ id: 'j1', name: 'Job', kind: 'salary', gross, hours: 40, raise: 0, tax: 20, start: 0, end: null }] });
const mk = (houses, p, g) => E.normalize({ g: Object.assign({}, E.GDEF, { closing: 3, autoPay: false, gap: 0 }, g || {}), p: p === null ? null : P0(p), houses });
const home = (id, o) => A('house', 'conv30', Object.assign({ id, addr: id + ' Oak St', price: 200000, rent: 1900, tax: 200, ins: 100, dp: 20, cushion: 0 }, o || {}));
const NOLINE = { cap: 50 }; /* option A: no room on the line (an 80% loan is above a 50% cap, even as the value grows) */
const close = (S, h) => E.needFor(S, Object.assign({}, h, { capex: 0 })); /* down payment + closing costs */
const sum = (a) => a.reduce((x, y) => x + y, 0);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dtm = (m) => MON[(11 + m) % 12] + ' ' + (2026 + Math.floor((11 + m) / 12)); /* month 0 = Dec 2026 */

describe('VA1 split', () => {
  it('a budget of $8,000 or more is split into equal amounts that add up to the budget', () => {
    const s = E.vaSplit(home('a', { capex: 12000, capexMonths: 4 }));
    expect(s.n).toBe(4);
    expect(s.amts).toEqual([3000, 3000, 3000, 3000]);
    const s2 = E.vaSplit(home('b', { capex: 10001, capexMonths: 3 }));
    expect(s2.n).toBe(3);
    expect(Math.round(sum(s2.amts) * 100) / 100).toBe(10001);
    expect(Math.max(...s2.amts) - Math.min(...s2.amts)).toBeLessThan(0.02);
  });
  it('under $8,000 is one amount; $8,000 with 1 month to finish still splits into 2', () => {
    expect(E.vaSplit(home('a', { capex: 4000, capexMonths: 4 })).amts).toEqual([4000]);
    expect(E.vaSplit(home('a', { capex: 8000, capexMonths: 1 })).n).toBe(2);
  });
  it('the user count (vaMonths) wins, still at least 2 for $8,000 or more', () => {
    expect(E.vaSplit(home('a', { capex: 12000, capexMonths: 4, vaMonths: 6 })).amts).toEqual([2000, 2000, 2000, 2000, 2000, 2000]);
    expect(E.vaSplit(home('a', { capex: 12000, capexMonths: 4, vaMonths: 1 })).n).toBe(2);
    expect(E.vaSplit(home('a', { capex: 6000, vaMonths: 3 })).amts).toEqual([2000, 2000, 2000]);
  });
});

describe('VA1 the buy passes on cash to close; the work is funded after', () => {
  it('cash covers down + closing but not $4,000 of work: bought today, the work paid later from job pay', () => {
    const h = home('p1', { capex: 4000, capexMonths: 2, liftIncome: 10 }),
      S0 = mk([h], Object.assign({ cash: 0, living: 3000 }, JOB(60000)), NOLINE);
    const need = close(S0, h);
    const S = mk([home('p1', { capex: 4000, capexMonths: 2, liftIncome: 10 })], Object.assign({ cash: need + 500, living: 3000 }, JOB(60000)), NOLINE);
    const pl = E.plan(S);
    expect(pl.purchase.p1).toBe(0);
    expect(pl.trust.p1.need).toBeCloseTo(need, 2);
    expect(E.needClose(S, S.houses[0])).toBeCloseTo(need, 2);
    const va = pl.va.p1;
    expect(va.budget).toBe(4000);
    expect(va.paid.length).toBe(1);
    expect(va.paid[0].t).toBeGreaterThan(0); /* not enough left at closing: paid once rent + job pay cover it */
    expect(va.left).toBe(0);
    expect(va.done).toBeGreaterThanOrEqual(va.paid[0].t + 1);
  });
  /* EXPECTATION CHANGE (option A, Dec 23): was 'the work is never paid from the credit line' (p.cash + p.savings = p.amt); now the line pays what the trust's cash does not, up to its room */
  it('option A: the trust cash first, then the room left on the credit line, then savings; every amount adds up; the line part is reported (va.line)', () => {
    const S = mk([home('o1', { status: 'owned', paid: 60, bal: 0 }), home('p1', { capex: 20000, capexMonths: 4 })], Object.assign({ cash: 0, living: 3500 }, JOB(50000)));
    const pl = E.plan(S),
      va = pl.va.p1;
    expect(isFinite(pl.purchase.p1)).toBe(true);
    va.paid.forEach((p) => {
      expect(p.cash + p.line + p.savings).toBeCloseTo(p.amt, 6);
      if (p.savings > 0.005) expect(p.line).toBeGreaterThanOrEqual(0);
    });
    expect(Math.round(sum(va.paid.map((p) => p.amt)) * 100) / 100).toBe(20000);
    expect(va.line).toBeGreaterThan(0); /* the paid-off owned home leaves plenty of room */
    expect(va.line).toBeCloseTo(sum(va.paid.map((p) => p.line)), 1);
    expect(E.timeLines(S, pl, 'p1', dtm).warn).toBe('Warning: ' + '$' + Math.round(va.line).toLocaleString('en-US') + ' of the renovation money is borrowed on the credit line');
  });
  it('option A: no line room = never the line and no warning; the same plan with room pays sooner', () => {
    const P = () => Object.assign({ cash: 0, living: 3000 }, JOB(60000)),
      h0 = home('p1', { capex: 4000, capexMonths: 2 }),
      need = close(mk([h0], P(), NOLINE), h0) + 500;
    const a = mk([home('p1', { capex: 4000, capexMonths: 2 })], Object.assign(P(), { cash: need }), NOLINE),
      b = mk([home('p1', { capex: 4000, capexMonths: 2 })], Object.assign(P(), { cash: need }));
    const pa = E.plan(a),
      pb = E.plan(b);
    expect(pa.va.p1.line).toBe(0);
    expect(E.timeLines(a, pa, 'p1', dtm).warn).toBe('');
    expect(pb.va.p1.line).toBeGreaterThan(0);
    expect(pb.va.p1.first).toBeLessThan(pa.va.p1.first);
    expect(E.timeLines(b, pb, 'p1', dtm).warn).toMatch(/^Warning: \$[\d,]+ of the renovation money is borrowed on the credit line$/);
  });
  it('E-VA1-2 (L9.SB2 -$19,517): a home sold before its work is paid counts only the work paid in its cash put in and cost basis', () => {
    const S = mk([home('p1', { capex: 30000, capexMonths: 4, vaStart: 2, exit: 'sell', exitMonth: 3 })], Object.assign({ cash: 200000 }, JOB(60000)), NOLINE);
    const pl = E.plan(S),
      ex = pl.exits.p1,
      va = pl.va.p1,
      paidBy = sum(va.paid.filter((p) => p.t < ex.month).map((p) => p.amt));
    expect(ex.month).toBe(3);
    expect(paidBy).toBeLessThan(30000);
    expect(ex.vaUnpaid).toBeCloseTo(30000 - paidBy, 2);
    expect(ex.cashIn).toBeCloseTo(E.needFor(S, S.houses[0]) - (30000 - paidBy), 2);
    expect(ex.cost).toBeCloseTo(E.costBasis(S, S.houses[0]) - (30000 - paidBy), 2);
    expect(va.paid.every((p) => p.t < ex.month)).toBe(true); /* nothing is paid after the sale */
  });
  it('instalments: equal, one per month at most, in order, never before the buy; they add up to the budget', () => {
    const S = mk([home('p1', { capex: 16000, capexMonths: 4 })], Object.assign({ cash: 200000 }, JOB(80000)));
    const pl = E.plan(S),
      va = pl.va.p1;
    expect(va.n).toBe(4);
    expect(va.paid.map((p) => p.amt)).toEqual([4000, 4000, 4000, 4000]);
    const ts = va.paid.map((p) => p.t);
    expect(ts[0]).toBeGreaterThanOrEqual(pl.purchase.p1);
    for (let i = 1; i < ts.length; i++) expect(ts[i]).toBeGreaterThan(ts[i - 1]);
    expect(ts).toEqual([0, 1, 2, 3]); /* plenty of cash: as soon as affordable = from the buy month */
    expect(va.first).toBe(0);
    expect(va.last).toBe(3);
    expect(va.done).toBe(4);
  });
});

describe('VA1 the lift starts when the work is done', () => {
  it('rent lift and new appraisal only from the done month', () => {
    const S = mk([home('p1', { capex: 4000, capexMonths: 2, liftIncome: 10, arv: 230000 })], Object.assign({ cash: 0, living: 3000 }, JOB(60000)), NOLINE);
    S.p.cash = close(S, S.houses[0]) + 200;
    const pl = E.plan(S),
      va = pl.va.p1,
      d = va.done;
    expect(d).toBeGreaterThan(2); /* paid late, so later than buy + 2 months */
    const v0 = pl.at(d - 1).value,
      v1 = pl.at(d).value,
      r0 = pl.at(d - 1).rent,
      r1 = pl.at(d).rent;
    expect(v0).toBeLessThan(220000);
    expect(v1).toBeGreaterThanOrEqual(230000 - 1);
    expect(r1 / r0).toBeCloseTo(1.1, 2);
  });
  it('a budget never funded leaves the lift off and says so', () => {
    const S = mk([home('p1', { capex: 50000, capexMonths: 3, liftIncome: 20, rent: 1000 })], Object.assign({ cash: 0, living: 4600 }, JOB(60000)), { horizon: 600 });
    S.p.cash = close(S, S.houses[0]);
    const pl = E.plan(S),
      va = pl.va.p1;
    expect(pl.purchase.p1).toBe(0);
    if (va.left > 0) {
      expect(va.done).toBe(Infinity);
      expect(pl.at(60).rent).toBeCloseTo(pl.at(1).rent, 0);
    }
  });
});

describe('VA1 user timing', () => {
  it('vaStart = 3: paid 3, 4, 5 months after the buy even when short (shortfall from savings)', () => {
    const S = mk([home('p1', { capex: 9000, capexMonths: 3, vaStart: 3 })], Object.assign({ cash: 0 }, JOB(30000)));
    S.p.cash = close(S, S.houses[0]);
    const pl = E.plan(S),
      va = pl.va.p1;
    expect(va.fixed).toBe(true);
    expect(va.paid.map((p) => p.t)).toEqual([3, 4, 5]);
    expect(va.paid.map((p) => p.amt)).toEqual([3000, 3000, 3000]);
    expect(va.done).toBe(6);
  });
  it('a pinned buy date (buyFix) still buys on its date; the work follows', () => {
    const S = mk([home('p1', { capex: 12000, capexMonths: 3, buyIn: 5, buyFix: true })], Object.assign({ cash: 300000 }, JOB(60000)));
    const pl = E.plan(S),
      va = pl.va.p1;
    expect(pl.purchase.p1).toBe(5);
    expect(va.first).toBeGreaterThanOrEqual(5);
    expect(va.paid.map((p) => p.t)).toEqual([5, 6, 7]);
  });
});

describe('VA1 money in = money out', () => {
  it('savings fall by exactly what the work takes from them (same plan with and without the budget, no lift)', () => {
    const base = (capex) => mk([home('p1', { capex, capexMonths: 4, arv: 200000, arvAuto: false, liftIncome: 0 })], Object.assign({ cash: 120000, living: 2000 }, JOB(70000)), NOLINE);
    const a = E.plan(base(0)),
      S1 = base(16000),
      b = E.plan(S1);
    expect(a.purchase.p1).toBe(b.purchase.p1);
    const va = b.va.p1;
    const fromSav = sum(va.paid.map((p) => p.savings)),
      fromCash = sum(va.paid.map((p) => p.cash));
    expect(Math.round((fromSav + fromCash) * 100) / 100).toBe(16000);
    const t = va.last + 1;
    const dA = a.series.sav[t] + a.series.cash[t],
      dB = b.series.sav[t] + b.series.cash[t];
    expect(dA - dB).toBeCloseTo(16000, 0);
  });
});

describe('VA1 owned and financed rehabs are unchanged', () => {
  it('an owned home: the budget is paid today and the work is done capexMonths from today', () => {
    const S = mk([home('o1', { status: 'owned', paid: 24, capex: 10000, capexMonths: 3, liftIncome: 10 })], Object.assign({ cash: 50000 }, JOB(60000)));
    const pl = E.plan(S);
    expect(pl.va.o1).toBeUndefined();
    expect(pl.series.outside[0]).toBeCloseTo(10000, 0);
    expect(pl.at(3).rent / pl.at(2).rent).toBeCloseTo(1.1, 2);
  });
  it('a financed 203(k) rehab stays in the loan: no instalments', () => {
    const h = A('house', 'k203', { id: 'k1', addr: 'K St', price: 200000, rent: 2000, tax: 200, ins: 100 });
    const S = mk([h], Object.assign({ cash: 80000 }, JOB(70000)));
    const pl = E.plan(S);
    expect(S.houses[0].finCapex).toBe(true);
    expect(pl.va.k1).toBeUndefined();
  });
});

describe('VA1 timeline lines', () => {
  it('Can be bought: Mon YYYY and Renovations: Mon-Mon YYYY', () => {
    const S = mk([home('p1', { capex: 16000, capexMonths: 4, buyIn: 3, buyFix: true })], Object.assign({ cash: 300000 }, JOB(80000)));
    const pl = E.plan(S),
      L = E.timeLines(S, pl, 'p1', dtm);
    expect(L.buy).toBe('Can be bought: Mar 2027');
    expect(L.reno).toBe('Renovations: Mar-Jul 2027');
    expect(L.box).toBe('Reno Mar-Jul'); /* VA1: the Timeline box shows the renovation months too */
    const L2 = E.timeLines(S, pl, 'p1', (m) => dtm(m + 8));
    expect(L2.box).toBe('Reno Nov 27-Mar 28');
  });
  it('owned with a budget: Renovations: finish Mon YYYY; no budget: no renovation line', () => {
    const S = mk([home('o1', { status: 'owned', paid: 24, capex: 10000, capexMonths: 3 }), home('o2', { status: 'owned', paid: 24 })], Object.assign({ cash: 50000 }, JOB(60000)));
    const pl = E.plan(S);
    expect(E.timeLines(S, pl, 'o1', dtm).reno).toBe('Renovations: finish Mar 2027');
    expect(E.timeLines(S, pl, 'o2', dtm).reno).toBe('');
  });
  it('the work still to fund at the buy is said plainly', () => {
    const S = mk([home('p1', { capex: 4000, capexMonths: 2 })], Object.assign({ cash: 0, living: 3000 }, JOB(60000)), NOLINE);
    S.p.cash = close(S, S.houses[0]) + 500;
    const pl = E.plan(S),
      L = E.timeLines(S, pl, 'p1', dtm);
    expect(L.todo).toMatch(/^\$4,000 of work still to fund, planned for [A-Z][a-z]{2}( \d{4})?(-[A-Z][a-z]{2})? \d{4}$/);
  });
});
