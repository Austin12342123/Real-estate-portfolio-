/* RV7 (independent review of v117, E-RV7-n in prototype/agents/playbook/escaped-defects.md): engine rules behind the fixes.
   E-RV7-3: the FIN-NOW1 first-loan allowance is bounded by the program's own maximum loan (100% - its minimum down payment) and by the loan taken,
            and only ONE live-in first loan (FHA / 203(k) / VA: you live in one home at a time) gets it in any month.
   E-RV7-7: with no Finances profile there are no savings, so a pinned asset's shortfall never 'comes out of your savings'.
   E-RV7-1: the planned row's cash figure for a pinned (buyFix) first purchase includes the shortfall (engine side: savings + short).
   Run: npx vitest run tests/rv7 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const V4 = new URL('../../prototype/v4/', import.meta.url).pathname;
const E = require(V4 + 'engine.js');
const A = E.newAsset;
const P0 = (o) => Object.assign({ rsvV: 1, cash: 0, cashApy: 0, living: 0, inflation: 0, emergencyMonths: 0, portfolioTaxPct: 0, salesTaxPct: 0, statePct: 0, landPct: 20, bizIntPct: 70, housing: 0, operating: 1, gmMonthly: 0, bizHours: 0, jobs: [], planned: [], capital: [] }, o || {});
const JOB = { jobs: [{ id: 'j1', name: 'Job', kind: 'salary', gross: 90000, hours: 40, raise: 0, tax: 20, start: 0, end: null }] };
const mkF = (houses, p, g) => E.normalize({ g: Object.assign({}, E.GDEF, { closing: 0, autoPay: false }, g || {}), p: p === null ? null : P0(Object.assign({}, JOB, p)), houses });
const home = (id, o) => A('house', 'fha', Object.assign({ id, addr: id + ' Oak St', price: 200000, rent: 2200, tax: 200, ins: 100 }, o || {}));
const cltv = (S) => {
  const pl = E.plan(S),
    f = E.finance(S, pl);
  return { pl, f, c: f.feas.criteria.find((x) => x.id === 'p-cltv'), q: pl.at(Math.min(pl.T, pl.lastBuy)) };
};

describe('E-RV7-3 the first-loan allowance is bounded and does not stack', () => {
  it('one FHA home at the program 3.5% down still passes (FIN-NOW1 kept)', () => {
    const r = cltv(mkF([home('p1')], { cash: 80000 }));
    expect(r.c.status).toBe('ok');
    expect(r.q.debtX).toBeGreaterThan(0);
  });
  it('FHA with 0% down typed is not fully exempt: only the program maximum (96.5%) is allowed above the cap', () => {
    const h = home('p1', { dp: 0 }),
      r = cltv(mkF([h], { cash: 80000 }));
    expect(h.loanId).toBe('fha');
    const allowed = (0.965 * (1 + (E.loanById('fha').upfrontMip || 0) / 100) - 0.85) * r.q.valueC; /* the program maximum includes its financed upfront mortgage insurance */
    expect(r.q.debtX).toBeLessThanOrEqual(allowed + 1);
    expect(r.q.cltvCap).toBeGreaterThan(85.5); /* a 100% loan (plus insurance) less at most the program allowance stays over the cap */
    expect(r.c.status).toBe('fail');
  });
  it('the allowance never exceeds the loan above the cap (a 10% down FHA loan gets 5%, not 11.5%)', () => {
    const r = cltv(mkF([home('p1', { dp: 10 })], { cash: 80000 }));
    expect(r.q.debtX).toBeLessThanOrEqual(r.q.debt - 0.85 * r.q.valueC + 1);
    expect(r.c.status).toBe('ok');
  });
  it('five FHA homes bought within 9 months do not all pass at exactly the cap; the Debt vs value text says why', () => {
    const five = [0, 2, 4, 6, 8].map((m, i) => home('h' + i, { buyIn: m, buyFix: true })),
      S = mkF(five, { cash: 2000000 }),
      r = cltv(S);
    expect(five.map((x) => r.pl.purchase[x.id])).toEqual([0, 2, 4, 6, 8]);
    expect(r.q.cltvCap).toBeGreaterThan(86);
    expect(r.c.status).toBe('fail');
    expect(r.q.debtXn).toBe(4); /* four other live-in first loans counted in full */
    expect(r.c.how).toMatch(/one home you live in at a time/);
    const fe = E.feasible(S, r.pl);
    expect(Object.values(fe.assets).some((a) => a.criteria.some((c) => c.id === 'fha-one'))).toBe(true); /* the tight 'more than one FHA loan at once' rule stays */
    const ck = E.checkList(S, r.pl, r.f).find((x) => x.id === 'check-cltv');
    expect(ck.how).toMatch(/one home you live in at a time/);
  });
});

describe('E-RV7-7 no Finances profile: no savings to take the shortfall from', () => {
  it('a pinned asset short of cash with S.p null does not say it comes out of your savings', () => {
    const S = E.seedPlan();
    S.p = null;
    const hs = S.houses.filter((h) => h.status !== 'owned'),
      last = hs[hs.length - 1];
    last.buyIn = 3;
    last.buyFix = true;
    const pl = E.plan(S);
    expect(pl.trust[last.id].short).toBeGreaterThan(0.5);
    const a = E.feasible(S, pl).assets[last.id],
      c = a.criteria.find((x) => x.id === 'funding');
    expect(c.how).not.toMatch(/out of your savings/);
    expect(c.how).toMatch(/not covered/);
  });
  it('with a profile the shortfall still comes out of your savings', () => {
    const S = E.seedPlan();
    if (!S.p) S.p = E.samplePersonal();
    const hs = S.houses.filter((h) => h.status !== 'owned'),
      last = hs[hs.length - 1];
    last.buyIn = 3;
    last.buyFix = true;
    const pl = E.plan(S),
      c = E.feasible(S, pl).assets[last.id].criteria.find((x) => x.id === 'funding');
    expect(c.how).toMatch(/comes out of your savings/);
  });
});
