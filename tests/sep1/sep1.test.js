/* SEP1 (Austin 2026-12-17): Real and Planned are two separate plans. What you own never funds or reorders a planned buy; its loans and rent count in every lender check.
   Run: npx vitest run tests/sep1        Against another engine (RED proof): ENGINE_PATH=<engine.js> npx vitest run tests/sep1 */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E, G, P, A } = fx;
const clone = (S) => JSON.parse(JSON.stringify(S));
const plan36 = () => { const S = E.seedPlan(); if (!S.p) S.p = E.samplePersonal(); return S; };
const home = (o) => E.newHouse(Object.assign({ id: 'mine', addr: '12 Real St', status: 'owned', type: 'house', price: 300000, dp: 25, rate: 6.5, term: 360, loanId: 'custom', rent: 2600, tax: 250, ins: 110, paid: 24 }, o));
const VARIANTS = {
  'a rental that pays': home(),
  'a rental that loses money': home({ rent: 700 }),
  'a debt-free home worth $2M': home({ price: 2000000, dp: 100, rent: 9000 }),
  'a home sold in year 2': home({ price: 900000, dp: 100, exit: 'sell', exitMonth: 20 }),
  'a home cashed out in month 8': home({ price: 900000, dp: 60, cashOut: { after: 8, ltv: 75, rate: 7, term: 360, costPct: 2 } }),
  'an owned business': home({ type: 'business', price: 400000, dp: 100, rent: 15000 }),
};
const withOwned = (S, h, at) => { const c = clone(S); c.houses.splice(at || 0, 0, clone(h)); return c; };
const planOfPlanned = (S) => E.plan(E.plannedOnly(S));
const money = (pl) => ({ buy: pl.purchase, trust: pl.trust, nw: pl.series.nw, cf: pl.series.cf, cash: pl.series.cash, sav: pl.series.sav, out: pl.series.outside, debt: pl.series.debt, end: pl.horizon.nw, un: pl.unfunded, T: pl.T });

describe('SEP-1 E.plannedOnly / E.realOnly: two copies of the one portfolio', () => {
  it('plannedOnly has every planned asset (the same objects, same order), none that is owned, and changes nothing', () => {
    const S = withOwned(plan36(), home(), 3), before = JSON.stringify(S), Q = E.plannedOnly(S);
    expect(Q.houses.map((h) => h.id)).toEqual(S.houses.filter((h) => h.status !== 'owned').map((h) => h.id));
    expect(Q.houses.every((h) => S.houses.includes(h))).toBe(true);
    expect(Q.p).toBe(S.p);
    expect(Q.g).toBe(S.g);
    expect(JSON.stringify(S)).toBe(before);
    expect(JSON.stringify(Q)).not.toContain('12 Real St'); /* what the copy carries for the checks is never saved */
  });
  it('applying either copy twice, or cloning it, gives the same plan; vehicles stay', () => {
    const S = E.withVeh(withOwned(plan36(), home()), E.vehList ? E.vehList([{ id: 'v', type: 'car', value: 20000, bal: 10000, pay: 300, rate: 6 }]) : undefined);
    const a = JSON.stringify(planOfPlanned(S).series);
    expect(JSON.stringify(E.plan(E.plannedOnly(E.plannedOnly(S))).series)).toBe(a);
    expect(JSON.stringify(E.plan(E.cloneS(E.plannedOnly(S))).series)).toBe(a);
    expect(JSON.stringify(E.plan(E.realOnly(E.realOnly(S))).series)).toBe(JSON.stringify(E.plan(E.realOnly(S)).series));
  });
  it('with nothing owned the planned plan is byte-identical to the plan of the whole list', () => {
    const S = plan36();
    expect(JSON.stringify(E.plan(E.plannedOnly(S)))).toBe(JSON.stringify(E.plan(S)));
  });
});
describe('SEP-2 what you own changes no planned buy, month, dollar or order', () => {
  const base = plan36(); let ref0 = null; const refOf = () => ref0 || (ref0 = money(planOfPlanned(base)));
  for (const k of Object.keys(VARIANTS)) it(k, () => {
    const S = withOwned(base, VARIANTS[k], 5);
    expect(money(planOfPlanned(S))).toEqual(refOf());
    const pl = E.planR(E.plannedOnly(S)), pl0 = E.planR(base);
    expect(E.plannedToday(S, pl).total).toBe(E.plannedToday(base, pl0).total);
    expect(E.nwAtMonth(S, pl, 120).nw).toBe(E.nwAtMonth(base, pl0, 120).nw);
    const d = E.Diag.plannedParts(S, pl);
    expect(Math.abs(d.top - d.rows)).toBeLessThan(1);
  });
  it('orderByBuy keeps the planned order the planned assets have on their own', () => {
    const a = clone(base), b = withOwned(base, VARIANTS['a debt-free home worth $2M']);
    a.orderV = b.orderV = 1;
    E.orderByBuy(a);
    E.orderByBuy(b);
    expect(b.houses.filter((h) => h.status !== 'owned').map((h) => h.id)).toEqual(a.houses.map((h) => h.id));
  });
  it('Best available: same buy month, cash and net worth gain for every candidate', () => {
    const S = withOwned(base, VARIANTS['a debt-free home worth $2M']), o = { types: ['house'], includeInfeasible: true, limit: 8 };
    const pick = (R) => R.list.map((r) => [r.id, r.month, r.cash, r.nwGain]).sort((x, y) => (x[0] < y[0] ? -1 : 1));
    const all = (Sx) => E.bestCandidates(Sx, { types: ['house'] }).list.slice(0, 6).map((c) => E.bestEvaluate(Sx, c, undefined, false)).map((r) => [r.id, r.month, r.cash, r.nwGain]);
    expect(all(S)).toEqual(all(base));
    expect(pick(E.bestAvailable(S, o)).length).toBeGreaterThan(0);
  });
});
describe('SEP-4 Real is its own plan: nothing planned changes it', () => {
  it('Real plan with planned assets on the list = the plan of the owned assets alone', () => {
    const S = withOwned(plan36(), home()), alone = Object.assign(clone(S), { houses: [clone(home())] });
    expect(JSON.stringify(E.plan(E.realOnly(S)).series)).toBe(JSON.stringify(E.plan(alone).series));
  });
});
describe('SEP-Q2 the loans and rent of what you own count in every lender check', () => {
  /* one planned home; job $10,000/mo gross. Rent counted 75%. */
  const job = { id: 'j', name: 'Job', kind: 'salary', gross: 120000, raise: 0, tax: 25, hours: 40, start: 0, end: null };
  const S0 = () => ({ g: Object.assign(G(), { rentCount: 75, otherDebt: 0, p1: 0, p2: 0, dti: 43 }), p: P({ cash: 200000, jobs: [job], living: 1000, emergencyMonths: 0 }), houses: [A({ id: 'w', status: 'planned', price: 200000, dp: 20, rate: 6, io: true, rent: 1600, tax: 0, ins: 0 })] });
  const own = (o) => A(Object.assign({ id: 'o', price: 300000, dp: 0, rate: 8, io: true, rent: 0, tax: 0, ins: 0 }, o));
  const dti0 = (S) => E.plan(E.plannedOnly(S)).series.dti[0];
  it('worked example: an owned $300,000 loan at 8% interest-only with no rent adds $2,000/mo of debt; at $4,000 rent it adds $1,000/mo of income', () => {
    const S = S0(), base = E.plan(E.plannedOnly(S)).series;
    const a = S0(); a.houses.unshift(own());
    const b = S0(); b.houses.unshift(own({ rent: 4000 }));
    const sa = E.plan(E.plannedOnly(a)).series, sb = E.plan(E.plannedOnly(b)).series;
    expect(sa.dtiDebt[0] - base.dtiDebt[0]).toBeCloseTo(2000, 6);
    expect(sa.dtiInc[0]).toBeCloseTo(base.dtiInc[0], 6);
    expect(sb.dtiInc[0] - base.dtiInc[0]).toBeCloseTo(1000, 6);
    expect(sb.dtiDebt[0]).toBeCloseTo(base.dtiDebt[0], 6);
    expect(dti0(a)).toBeGreaterThan(dti0(S));
  });
  it('the debt-to-income of the planned plan equals the one on the whole list when neither funds the other', () => {
    const a = S0(); a.houses[0].dp = 0; /* nothing to pay at closing, so the whole-list plan draws no credit line */ a.houses.unshift(own({ rent: 500 }));
    const m = E.plan(a).series, s = E.plan(E.plannedOnly(a)).series;
    expect(s.dti[0]).toBeCloseTo(m.dti[0], 9);
  });
  it('a big owned loan turns the planned home into a lender no (asset, plan, Can I buy this?)', () => {
    const S = S0(), a = S0(); a.houses.unshift(own({ price: 900000 }));
    const Q = E.plannedOnly(a), pl = E.plan(Q), f = E.feasible(Q, pl);
    expect(E.feasible(S, E.plan(S)).criteria.find((c) => c.id === 'p-dti').status).toBe('ok');
    expect(f.criteria.find((c) => c.id === 'p-dti').status).toBe('fail');
    expect(f.assets.w.verdict).toBe('no');
    expect(E.afford(Q, Q.houses[0], pl).cls).toBe('bad');
    expect(E.bestEvaluate(a, E.bestCandidates(a, { types: ['house'] }).list[0], undefined, false).verdict).not.toBe('ok');
  });
  it('Debt vs value counts the owned loan and the owned value, and leaves the plan totals alone', () => {
    const a = S0(); a.houses.unshift(own());
    const q = E.plan(E.plannedOnly(a)).at(0), q0 = E.plan(S0()).at(0);
    expect(q.debt).toBe(q0.debt);
    expect(q.cltvCap).toBeCloseTo((100 * (160000 + 300000)) / (200000 + 300000), 6);
  });
  it('one FHA loan at a time counts the FHA home you own', () => {
    const a = S0(); a.houses[0].loanId = 'fha'; a.houses.unshift(own({ loanId: 'fha' }));
    const Q = E.plannedOnly(a);
    expect(E.feasible(Q, E.plan(Q)).assets.w.criteria.some((c) => c.id === 'fha-one')).toBe(true);
  });
  it('If job income stops: the owned loan shortens the runway, the owned rent lengthens it; cash on hand is the same', () => {
    const run = (o) => { const a = S0(); if (o) a.houses.unshift(own(o)); const Q = E.plannedOnly(a), f = E.finance(Q, E.plan(Q)); return { r: f.series.burn[0], c: f.series.total[0], low: f.kpis.minLiquid }; };
    const n = run(null), loan = run({}), rent = run({ rent: 5000 });
    expect(loan.r - n.r).toBeCloseTo(2000 + (0.96 / 100) * 300000 / 12, 6); /* the interest + the fixture's 0.96% a year of repairs = 2,240 */
    expect(rent.r).toBeLessThan(n.r);
    expect([loan.c, loan.low, rent.c, rent.low]).toEqual([n.c, n.low, n.c, n.low]);
  });
  it('What price can I reach counts the owned loan', () => {
    const a = S0(); a.houses.unshift(own({ price: 900000 }));
    const o = { saved: 60000, loanId: 'fha' };
    expect(E.priceRange(a, o).high).toBeLessThan(E.priceRange(S0(), o).high);
    expect(E.priceRange(E.plannedOnly(a), o)).toEqual(E.priceRange(a, o));
  });
});
describe('SEP-7 Refinances: each portfolio on its own plan', () => {
  it('an owned asset is never a source for a planned buy; an owned loan that comes due is still listed', () => {
    const S = withOwned(E.seed(), home({ id: 'rich', price: 3000000, dp: 100, rent: 20000 }));
    S.houses.unshift(home({ id: 'due', price: 400000, dp: 30, mat: 60, paid: 12 }));
    const R = E.refiAll(S), ownIds = S.houses.filter((h) => h.status === 'owned').map((h) => h.id);
    R.pulls.forEach((u) => {
      expect(ownIds).not.toContain(u.id);
      expect(ownIds).not.toContain(u.options.cashout.srcId);
    });
    const e = R.events.find((x) => x.id === 'due');
    expect(e && e.own).toBe(true);
    expect(R.sum.due).toBe(R.events.filter((x) => x.kind === 'due').length);
  });
  it('with nothing owned it is the overview of the plan', () => {
    const S = plan36();
    expect(JSON.stringify(E.refiAll(S))).toBe(JSON.stringify(E.refiOverview(S)));
  });
});
describe('SEP-10 no stored data changes', () => {
  it('planning both portfolios leaves the saved text identical, cross-portfolio links included', () => {
    const S = withOwned(plan36(), home({ cashOut: { after: 8, ltv: 75, rate: 7, term: 360, costPct: 2, for: 'x' }, mergeInto: 'y' }));
    const t = JSON.stringify(S);
    E.finance(E.plannedOnly(S), E.plan(E.plannedOnly(S)));
    E.refiAll(S);
    E.priceRange(S, { saved: 50000 });
    expect(JSON.stringify(S)).toBe(t);
  });
});
