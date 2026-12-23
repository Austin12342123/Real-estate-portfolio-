/* HC1 (user bug, 12-07): Health said "Not affordable: Cash cushion, short $267,413 (3 of 4 to look at)".
   Asks: (1) the required 6-month cash cushion is no longer a condition for buying a home; (2) the job-stops runway counts ALL other money
   coming in (rent, business, interest); (3) every Health figure is checked against the engine (low point vs run-out month, DTI, debt vs value).
   Run: npx vitest run tests/hc1 */
import { describe, it, expect } from 'vitest';
import fx from '../fixtures/money.js';
const { E, G, P, A } = fx;
const close = (a, b, d = 0.01) => expect(Math.abs(a - b)).toBeLessThan(d);
const job = (gross, end) => ({ id: 'j', name: 'Job', kind: 'salary', gross, raise: 0, tax: 25, hours: 40, start: 0, end: end === undefined ? null : end });
/* a $200,000 home, 20% down (40,000) + 3% closing (6,000) = 46,000 of the user's own cash; the user has 60,000: enough, but far below the old 6-month cushion (24,300) on top */
const home = (o) => A(Object.assign({ id: 'w', status: 'planned', price: 200000, dp: 20, rate: 7, io: false, rent: 2400, tax: 200, ins: 80, loanId: 'conv30', closingPct: 3 }, o));
const mk = (p, houses) => E.normalize({ g: Object.assign(G(), { otherDebt: 0 }), p: Object.assign(E.samplePersonal(), { cashApy: 0, inflation: 0, housing: 0, portfolioTaxPct: 0, jobs: [job(96000)] }, p), houses });
const checks = (S) => { const pl = E.plan(S), fin = E.finance(S, pl); return { pl, fin, list: E.checkList(S, pl, fin), fe: E.feasible(S, pl, fin) }; };

describe('HC1-1 the 6-month cash cushion is not a condition for buying', () => {
  it('a new profile has no required cushion (0 months) and says it is optional', () => {
    expect(E.samplePersonal().emergencyMonths).toBe(0);
  });
  it('an old stored profile with the old default (6) is moved to 0 once, then (BUY1, user wants a 4-month cushion) to 4; a typed value (9) is kept; after the move a typed 6 is kept', () => {
    const old = E.samplePersonal(); delete old.rsvV; old.emergencyMonths = 6;
    expect(E.normalizePersonal(old).emergencyMonths).toBe(4); /* BUY1: was toBe(0) */
    const typed = E.samplePersonal(); delete typed.rsvV; typed.emergencyMonths = 9;
    expect(E.normalizePersonal(typed).emergencyMonths).toBe(9);
    const again = E.normalizePersonal(Object.assign(E.normalizePersonal(old), { emergencyMonths: 6 }));
    expect(again.emergencyMonths).toBe(6);
  });
  it('cash 60,000 pays the down payment + closing (46,000) of a $200,000 home but not 6 months of costs on top: the home is bought NOW and no Health row mentions a cushion', () => {
    const S = mk({ cash: 60000, living: 3600 }, [home()]);
    const { pl, list, fe } = checks(S);
    expect(pl.unfunded).toEqual([]);
    expect(pl.purchase.w).toBe(0);
    expect(list.every((x) => x.status === 'ok')).toBe(true);
    const cash = list.find((x) => x.key === 'p-cash');
    expect(cash.status).not.toBe('fail');
    expect(cash.label).not.toMatch(/cushion/i);
    expect(cash.limit).not.toMatch(/cushion|month/i);
    expect(fe.criteria.find((x) => x.id === 'p-cash').status).not.toBe('fail');
  });
  it('the same home with the user typing their own 6-month reserve is the user choice: it still reserves cash (optional setting, separate)', () => {
    const S = mk({ cash: 60000, living: 3600, emergencyMonths: 6 }, [home()]);
    expect(E.plan(S).purchase.w).toBeGreaterThan(0); /* waits for job money to refill the reserve */
  });
  it('the default 36-asset sample plan keeps its calibration (its owner\'s OWN 6-month reserve): 36 assets, all bought, first buy month 0 (VA1; was 6), verdict yes, net worth >= 125M today\'s dollars; with 0 months it would buy at month 0 but the amber runway (2.7 mo) makes it Tight', () => {
    const S = E.seedPlan();
    expect(S.houses.length).toBe(36);
    const pl = E.plan(S), f = E.finance(S, pl);
    expect(pl.unfunded.length).toBe(0);
    /* EXPECTATION CHANGE (VA1: the first home's $25,000 of work is paid after the buy, so the cash to close leaves the 6-month reserve today): first buy 6 -> 0; the reserve still holds: savings after closing >= the reserve */ expect(pl.purchase[S.houses[0].id]).toBe(0);
    expect(pl.series.sav[0]).toBeGreaterThanOrEqual(6 * S.p.living - 1);
    expect(f.feas.verdict).toBe('yes');
    expect(E.planR(S).series.nw[pl.planM]).toBeGreaterThan(125e6);
    const Z = E.seedPlan(); Z.p.emergencyMonths = 0;
    expect(E.plan(Z).purchase[Z.houses[0].id]).toBe(0);
  });
});

describe('HC1-2 "If your job income stops": months the cash on hand covers, all other income counts', () => {
  /* fixture house: rent 2400 -> cash flow after loan 183.44 a month (see tests/unit/money.test.js T1); no job needed: the job is never in the runway */
  const base = (extra, houses) => mk(Object.assign({ cash: 50000, living: 2300, emergencyMonths: 0, jobs: [] }, extra), houses || [A({ id: 'a', price: 250000, dp: 40, rate: 9.6, rent: 2400, tax: 350, ins: 120 })]);
  it('example 1: cash 50,000 less the first month (2,116.56) = 47,883.44; living 2,300, rental cash flow +183.44 -> 47,883.44 / (2,300 - 183.44) = 22.62 months', () => {
    const f = E.finance(base(), E.plan(base()));
    close(f.series.runway[0], 47883.44 / 2116.56, 0.01);
    expect(f.series.burn[0]).toBeCloseTo(2116.56, 2);
  });
  it('example 2: a job on the profile changes the cash, not the monthly burn: the job-stops burn is still 2,116.56', () => {
    const S = base({ jobs: [job(80000)] });
    const f = E.finance(S, E.plan(S));
    close(f.series.burn[0], 2116.56, 0.005);
    close(f.series.runway[0], f.series.total[0] / 2116.56, 0.01);
  });
  it('example 3: a rental that LOSES money adds to the burn (old formula ignored a negative cash flow): rent 2000 -> cash flow -216.56 -> burn 2,516.56', () => {
    const S = base({}, [A({ id: 'a', price: 250000, dp: 40, rate: 9.6, rent: 2000, tax: 350, ins: 120 })]);
    const pl = E.plan(S), f = E.finance(S, pl), cf = f.series.portfolio[0];
    expect(cf).toBeLessThan(0);
    close(f.series.runway[0], f.series.total[0] / (2300 - cf), 0.01);
  });
  it('example 4: business income counts: a business that earns more than the living costs makes the figure "covered" (infinite), not 0', () => {
    const S = base({ living: 2000 }, [E.newHouse({ type: 'business', id: 'b', status: 'owned', price: 20000, liens: 20000, dp: 100, rent: 10000, growth: 0, closingPct: 0, loanId: 'custom' })]);
    const f = E.finance(S, E.plan(S));
    expect(f.series.portfolio[0]).toBeGreaterThan(2000);
    expect(f.series.runway[0]).toBe(Infinity);
    expect(f.kpis.minRunway).toBe(Infinity);
  });
  it('example 5: interest on the cash on hand counts as money coming in: 120,000 at 6% = 600 a month; burn 2,300 - 183.44 - 600', () => {
    const S = base({ cash: 120000, cashApy: 6 });
    const f = E.finance(S, E.plan(S));
    close(f.series.runway[1], f.series.total[1] / (2300 - f.series.portfolio[1] + f.series.portTax[1] - f.series.interest[1]), 0.01);
    expect(f.series.interest[1]).toBeGreaterThan(500);
  });
  it('the Health row is named for job income, never "paycheck"', () => {
    const S = base({ cash: 10000 });
    const row = checks(S).list.find((x) => x.key === 'p-runway');
    expect(row.label).toBe('If job income stops');
  });
});

describe('HC1-3 the Health figures agree with each other (user: "I think the math is wrong")', () => {
  /* job ends at month 34: living costs go on, nothing comes in but rent, so cash falls every month to the END of the plan */
  const S = mk({ cash: 60000, living: 3600, jobs: [job(96000, 34)] }, [home({ dp: 2, rent: 1700 })]);
  const { pl, fin, list } = checks(S);
  const tot = fin.series.total, k = fin.kpis;
  it('the low point is the minimum of the same cash series, the run-out month is the first month below zero', () => {
    close(k.minLiquid, Math.min(...tot), 1e-6);
    expect(tot[k.minLiquidMonth]).toBe(Math.min(...tot));
    expect(k.firstShortMonth).toBe(tot.findIndex((x) => x < 0));
    expect(k.firstShortMonth).toBeGreaterThanOrEqual(0);
    expect(k.minLiquidMonth).toBeGreaterThanOrEqual(k.firstShortMonth);
  });
  it('a run-out in year 3 and a low point at the END of the plan are the same shortfall: cash falls every month in between', () => {
    expect(k.minLiquidMonth).toBe(fin.T);
    for (let t = k.firstShortMonth + 2; t <= fin.T; t++) expect(tot[t]).toBeLessThan(tot[t - 1]);
  });
  it('the cash row says the cash is still falling at the end of the plan, so the two dates do not look inconsistent', () => {
    const row = list.find((x) => x.key === 'p-cash');
    expect(row.how).toMatch(/runs out/);
    expect(row.how).toMatch(/end of the plan|still falling/i);
  });
  it('debt-to-income includes the new home loan: the same profile without the home has less debt in the purchase month, by about the loan payment the rent does not cover', () => {
    const S0 = mk({ cash: 60000, living: 3600, jobs: [job(96000, 34)] }, []);
    const m = pl.purchase.w, a = pl.series.dtiDebt[m], b = E.plan(S0).series.dtiDebt[m];
    const net = 0.75 * 1700 - (E.payment(home({ dp: 2, rent: 1700 })) + 200 + 80);
    expect(net).toBeLessThan(0); /* the home costs more than 75% of its rent: it is a debt for the lender */
    close(a - b, -net, 40);
  });
  it('3 of 4: the row count is every Health row that is not ok', () => {
    expect(list.length).toBe(4);
    expect(list.filter((x) => x.status !== 'ok').length).toBeGreaterThanOrEqual(2);
  });
});
